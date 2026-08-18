import { TransactionProvider, TransactionFetchParams, BankTransaction } from './TransactionProvider';

/**
 * A mock provider useful for testing the reconciliation engine.
 * In a real scenario, this would call an API like Setu, Decentro, 
 * or an email parsing service.
 */
export class MockTransactionProvider implements TransactionProvider {
  private mockTransactions: Partial<BankTransaction>[] = [
    {
      id: 'BANK_TX_987',
      utr: '123456789012',
      amount: 500.00,
      type: 'CREDIT',
      receiving_account: '1234567890',
      transaction_timestamp: new Date(),
      is_consumed: false
    },
    // Add a mismatch amount example
    {
      id: 'BANK_TX_988',
      utr: '987654321000',
      amount: 10.00,
      type: 'CREDIT',
      receiving_account: '1234567890',
      transaction_timestamp: new Date(),
      is_consumed: false
    }
  ];

  async fetchTransactions(params: TransactionFetchParams): Promise<Partial<BankTransaction>[]> {
    console.log(`[MockProvider] Fetching transactions since ${params.since.toISOString()}`);
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // In a real system, you would filter based on 'since' and 'until' here.
    return this.mockTransactions;
  }
}
