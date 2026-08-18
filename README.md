# Automated UPI Payment Verification & Reconciliation

This project provides a generalized backend architecture for reconciling UPI payments directly against bank transaction data. It avoids the need for a traditional payment gateway by linking incoming bank credits to user-submitted transaction references (UTRs).

## System Architecture

The core of this system is the `ReconciliationService` which runs periodically (via `node-cron`). It fetches raw bank transactions, securely normalizes them, and matches them against pending user payments using **Row-Level Locking (Pessimistic Locking)** to prevent race conditions and duplicate crediting.

### Key Features
1. **Idempotency**: Processing the same bank transaction multiple times is completely safe.
2. **Amount Verification**: The user-submitted amount is ignored. The system strictly validates the *credited bank amount* against the expected database amount.
3. **Receiving Account Verification**: Ensures the transaction hit *your* specific bank account, preventing cross-merchant replay attacks.
4. **Exponential Backoff**: If a UTR isn't found immediately (due to bank delays), the system retries with increasing delays up to 24-48 hours.
5. **Audit Logging**: Every verification attempt is logged in `payment_verification_attempts` for financial debugging.

## Project Structure

```
├── src/
│   ├── api/
│   │   └── routes.ts                # Express API routes
│   ├── db/
│   │   ├── index.ts                 # PostgreSQL connection pool and transaction utility
│   │   └── schema.sql               # Database migrations
│   ├── providers/
│   │   ├── TransactionProvider.ts   # Interface for bank integrations
│   │   └── MockProvider.ts          # Mock implementation for testing
│   ├── services/
│   │   └── ReconciliationService.ts # Core matching and row-locking logic
│   ├── types/
│   │   └── index.ts                 # TypeScript models mapping to DB schema
│   ├── index.ts                     # Main entry point (Express app)
│   └── worker.ts                    # node-cron setup
```

## Getting Started

### 1. Prerequisites
- Node.js (v18+)
- PostgreSQL Database

### 2. Database Setup
Execute the SQL script to create the necessary tables:
```bash
psql -U your_user -d your_db -f src/db/schema.sql
```

### 3. Environment Variables
Create a `.env` file in the root directory:
```env
PORT=3000
DATABASE_URL=postgres://user:password@localhost:5432/your_db
MY_BANK_ACCOUNT_NUMBER=1234567890
CRON_SCHEDULE="*/2 * * * *"
```

### 4. Running the Service
```bash
npm install
npm run dev
```
The API will start on `http://localhost:3000` and the background cron worker will begin running every 2 minutes.

## Adapting to Your Bank

Out of the box, the system uses a `MockTransactionProvider`. To connect this to your actual bank account:

1. **Implement the Provider**: Create a new class that implements the `TransactionProvider` interface.
2. **Fetch Data**: Depending on your setup, you might fetch data via:
   - A Corporate Banking REST API.
   - Banking Middleware like Setu or Decentro.
   - An internal service that parses bank emails/SMS (if using a personal account, though not recommended for production).
3. **Inject Provider**: Update `src/worker.ts` and `src/api/routes.ts` to instantiate your new provider instead of the mock.

## API Endpoints

### `POST /api/v1/payments/:id/submit`
User submits their UTR after completing the UPI payment.
```json
{
  "utr": "123456789012"
}
```

### `GET /api/v1/payments/:id/status`
Check if the payment was verified.

### `POST /internal/api/v1/reconciliation/sync`
Manually trigger the reconciliation worker (Admin only).
