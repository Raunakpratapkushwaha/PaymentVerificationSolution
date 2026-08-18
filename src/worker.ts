import cron from 'node-cron';
import { ReconciliationService } from './services/ReconciliationService';
import { MockTransactionProvider } from './providers/MockProvider';

export const startWorker = () => {
  const provider = new MockTransactionProvider();
  const reconciliationService = new ReconciliationService(provider);

  // Run every 2 minutes. Configurable via env var.
  const cronSchedule = process.env.CRON_SCHEDULE || '*/2 * * * *';
  
  console.log(`[Worker] Starting reconciliation cron job with schedule: ${cronSchedule}`);
  
  cron.schedule(cronSchedule, async () => {
    try {
      await reconciliationService.runReconciliation();
    } catch (err) {
      console.error('[Worker] Fatal error during reconciliation cycle:', err);
    }
  });
};
