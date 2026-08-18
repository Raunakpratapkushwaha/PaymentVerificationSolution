import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

// Define a PostgreSQL connection pool
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

/**
 * Utility to run a query within a database transaction.
 * This is crucial for row-level locking (SELECT ... FOR UPDATE).
 */
export const withTransaction = async <T>(
  callback: (client: import('pg').PoolClient) => Promise<T>
): Promise<T> => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
