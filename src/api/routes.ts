import { Router, Request, Response } from 'express';
import { pool } from '../db';
import { ReconciliationService } from '../services/ReconciliationService';
import { MockTransactionProvider } from '../providers/MockProvider';

export const apiRouter = Router();

// In a real app, inject this via DI
const reconciliationService = new ReconciliationService(new MockTransactionProvider());

/**
 * Public Endpoint: User submits their UTR for a specific payment
 */
apiRouter.post('/payments/:id/submit', async (req: Request, res: Response) => {
  const paymentId = req.params.id;
  const { utr } = req.body;

  if (!utr) {
    return res.status(400).json({ error: 'UTR is required' });
  }

  try {
    const client = await pool.connect();
    try {
      // Basic validation: ensure payment exists and is PENDING or USER_SUBMITTED
      const paymentRes = await client.query('SELECT status FROM payments WHERE id = $1', [paymentId]);
      if (paymentRes.rows.length === 0) {
        return res.status(404).json({ error: 'Payment not found' });
      }

      const status = paymentRes.rows[0].status;
      if (status === 'VERIFIED') {
        return res.status(400).json({ error: 'Payment is already verified' });
      }

      await client.query(
        `UPDATE payments 
         SET status = 'USER_SUBMITTED', 
             submitted_utr = $1, 
             next_reconciliation_at = NOW(),
             reconciliation_attempts = 0,
             updated_at = NOW()
         WHERE id = $2`,
        [utr, paymentId]
      );

      res.status(200).json({ status: 'USER_SUBMITTED', message: 'Verification in progress' });
    } finally {
      client.release();
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

/**
 * Public Endpoint: Check the status of a payment
 */
apiRouter.get('/payments/:id/status', async (req: Request, res: Response) => {
  const paymentId = req.params.id;

  try {
    const client = await pool.connect();
    try {
      const paymentRes = await client.query('SELECT status FROM payments WHERE id = $1', [paymentId]);
      if (paymentRes.rows.length === 0) {
        return res.status(404).json({ error: 'Payment not found' });
      }

      res.status(200).json({ status: paymentRes.rows[0].status });
    } finally {
      client.release();
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

/**
 * Internal Endpoint: Manually trigger reconciliation cycle
 */
apiRouter.post('/internal/reconciliation/sync', async (req: Request, res: Response) => {
  // Security check: ensure this is called by an admin or internal network
  // ... authentication middleware goes here ...
  
  try {
    // Fire and forget (or await depending on timeouts)
    reconciliationService.runReconciliation().catch(console.error);
    res.status(202).json({ message: 'Reconciliation triggered' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});
