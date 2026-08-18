import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { apiRouter } from './api/routes';
import { startWorker } from './worker';
import { pool } from './db';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Mount API routes
app.use('/api/v1', apiRouter);

// Basic health check
app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ status: 'OK', db: 'Connected' });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', db: 'Disconnected' });
  }
});

// Start the server
app.listen(PORT, () => {
  console.log(`[Server] API running on http://localhost:${PORT}`);
  
  // Start the background reconciliation worker
  startWorker();
});
