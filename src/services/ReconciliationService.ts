import { pool, withTransaction } from '../db';
import { TransactionProvider } from '../providers/TransactionProvider';
import { BankTransaction, Payment, PaymentStatus } from '../types';

export class ReconciliationService {
  private provider: TransactionProvider;
  private myAccountNumber: string;

  constructor(provider: TransactionProvider) {
    this.provider = provider;
    this.myAccountNumber = process.env.MY_BANK_ACCOUNT_NUMBER || '1234567890';
  }

  /**
   * Main entrypoint for the background worker.
   */
  public async runReconciliation(): Promise<void> {
    console.log('[Reconciliation] Starting reconciliation cycle...');
    
    // 1. Fetch new transactions since a safe overlapping window (e.g., 2 hours ago)
    const since = new Date(Date.now() - 2 * 60 * 60 * 1000); 
    const rawTxns = await this.provider.fetchTransactions({ since });
    
    // 2. Upsert transactions safely
    await this.upsertBankTransactions(rawTxns);

    // 3. Process pending user submissions
    await this.processPendingPayments();

    console.log('[Reconciliation] Cycle complete.');
  }

  private async upsertBankTransactions(txns: Partial<BankTransaction>[]): Promise<void> {
    if (txns.length === 0) return;

    const client = await pool.connect();
    try {
      // Basic upsert query
      for (const t of txns) {
        await client.query(
          `INSERT INTO bank_transactions (id, utr, amount, type, receiving_account, transaction_timestamp)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO NOTHING`,
          [t.id, t.utr, t.amount, t.type, t.receiving_account, t.transaction_timestamp]
        );
      }
    } finally {
      client.release();
    }
  }

  private async processPendingPayments(): Promise<void> {
    // Fetch payments that are USER_SUBMITTED and ready for retry
    const client = await pool.connect();
    let payments: Payment[] = [];
    try {
      const res = await client.query(`
        SELECT * FROM payments 
        WHERE status = 'USER_SUBMITTED' 
        AND (next_reconciliation_at IS NULL OR next_reconciliation_at <= NOW())
      `);
      payments = res.rows;
    } finally {
      client.release();
    }

    for (const payment of payments) {
      try {
        await this.reconcileSinglePayment(payment.id);
      } catch (err) {
        console.error(`[Reconciliation] Error processing payment ${payment.id}:`, err);
      }
    }
  }

  private async reconcileSinglePayment(paymentId: string): Promise<void> {
    await withTransaction(async (client) => {
      // 1. Lock the payment row
      const paymentRes = await client.query(
        `SELECT * FROM payments WHERE id = $1 FOR UPDATE`,
        [paymentId]
      );
      if (paymentRes.rows.length === 0) return;
      const payment: Payment = paymentRes.rows[0];

      if (payment.status !== 'USER_SUBMITTED') {
        return; // Processed by another worker
      }

      // 2. Lock and find the matching bank transaction
      const bankTxnRes = await client.query(
        `SELECT * FROM bank_transactions WHERE utr = $1 AND type = 'CREDIT' FOR UPDATE`,
        [payment.submitted_utr]
      );

      if (bankTxnRes.rows.length === 0) {
        await this.handleUtrNotFound(client, payment);
        return;
      }

      const bankTxn: BankTransaction = bankTxnRes.rows[0];

      // 3. Validation Rules
      if (bankTxn.is_consumed && bankTxn.id !== payment.verified_bank_transaction_id) {
        await this.markManualReview(client, payment, bankTxn.id, 'DUPLICATE_CONSUMED');
        return;
      }

      if (Number(bankTxn.amount) !== Number(payment.expected_amount)) {
        await this.markMismatch(client, payment, bankTxn.id);
        return;
      }

      if (bankTxn.receiving_account !== this.myAccountNumber) {
        await this.markManualReview(client, payment, bankTxn.id, 'INVALID_ACCOUNT');
        return;
      }

      // 4. Success!
      await this.markVerified(client, payment, bankTxn.id);
    });
  }

  // --- Handlers ---

  private async handleUtrNotFound(client: any, payment: Payment) {
    const attempts = payment.reconciliation_attempts + 1;
    // Exponential backoff logic
    let nextRetryMins = 0;
    if (attempts === 1) nextRetryMins = 2;
    else if (attempts === 2) nextRetryMins = 5;
    else if (attempts === 3) nextRetryMins = 15;
    else if (attempts === 4) nextRetryMins = 60;
    else nextRetryMins = 24 * 60; // 24 hours

    const maxAttempts = 10;
    
    if (attempts > maxAttempts) {
      await client.query(
        `UPDATE payments SET status = 'FAILED', updated_at = NOW() WHERE id = $1`,
        [payment.id]
      );
    } else {
      await client.query(
        `UPDATE payments SET reconciliation_attempts = $1, next_reconciliation_at = NOW() + interval '${nextRetryMins} minutes', updated_at = NOW() WHERE id = $2`,
        [attempts, payment.id]
      );
    }

    await this.logAudit(client, payment.id, null, 'UTR_NOT_FOUND', { attempt: attempts });
  }

  private async markManualReview(client: any, payment: Payment, bankTxnId: string, reason: string) {
    await client.query(
      `UPDATE payments SET status = 'MANUAL_REVIEW', updated_at = NOW() WHERE id = $1`,
      [payment.id]
    );
    await this.logAudit(client, payment.id, bankTxnId, reason as any, {});
  }

  private async markMismatch(client: any, payment: Payment, bankTxnId: string) {
    await client.query(
      `UPDATE payments SET status = 'MISMATCH', updated_at = NOW() WHERE id = $1`,
      [payment.id]
    );
    await this.logAudit(client, payment.id, bankTxnId, 'AMOUNT_MISMATCH', {});
  }

  private async markVerified(client: any, payment: Payment, bankTxnId: string) {
    await client.query(
      `UPDATE bank_transactions SET is_consumed = TRUE WHERE id = $1`,
      [bankTxnId]
    );
    await client.query(
      `UPDATE payments SET status = 'VERIFIED', verified_bank_transaction_id = $1, updated_at = NOW() WHERE id = $2`,
      [bankTxnId, payment.id]
    );
    await this.logAudit(client, payment.id, bankTxnId, 'SUCCESS', {});
  }

  private async logAudit(client: any, paymentId: string, txnId: string | null, result: string, metadata: any) {
    await client.query(
      `INSERT INTO payment_verification_attempts (payment_id, matched_bank_transaction_id, result, metadata)
       VALUES ($1, $2, $3, $4)`,
      [paymentId, txnId, result, metadata]
    );
  }
}
