# Automated UPI Payment Verification - Testing Guide

This guide provides the complete, step-by-step process to test the UPI reconciliation service locally.

## Prerequisites
- Node.js (v18+)
- PostgreSQL installed and running

## Step 1: Database Initialization
The service relies on PostgreSQL and uses database-level row-locking. Initialize the schema using the `schema.sql` file.

```bash
psql -U your_postgres_user -d your_database_name -f src/db/schema.sql
```

## Step 2: Environment Configuration
Create a `.env` file in the root directory to connect the application to your database and configure the expected bank account.

```env
PORT=3000
DATABASE_URL=postgres://your_postgres_user:yourpassword@localhost:5432/your_database_name
MY_BANK_ACCOUNT_NUMBER=1234567890
CRON_SCHEDULE="*/2 * * * *"
```

## Step 3: Mock Provider Configuration
Based on `src/providers/MockProvider.ts`, the mock transaction is hardcoded with specific values. Ensure you know these values for the test:
- **Amount**: `10.00`
- **Receiving Account**: `'1234567890'`
- **Type**: `'CREDIT'`

## Step 4: Start the Service
Install dependencies and start the development server.

```bash
npm install
npm run dev
```

## Step 5: Seed a Pending Payment
Since the API assumes orders are created elsewhere, manually insert a pending payment into your database that matches the expected amount from the `MockProvider` (10.00).

```sql
INSERT INTO payments (id, expected_amount, status) 
VALUES ('pay_test_01', 10.00, 'PENDING');
```

## Step 6: Simulate User UTR Submission
Simulate a user submitting their 12-digit UTR after a UPI payment. Make this POST request:

```bash
curl -X POST http://localhost:3000/api/v1/payments/pay_test_01/submit \
-H "Content-Type: application/json" \
-d '{"utr": "123456789012"}'
```

## Step 7: Trigger Reconciliation
The cron job runs every 2 minutes. To test immediately without waiting, trigger the internal admin sync endpoint:

```bash
curl -X POST http://localhost:3000/internal/api/v1/reconciliation/sync
```

## Step 8: Verify Payment Status
Check if the reconciliation service successfully matched the UTR and updated the payment status from `PENDING` to `SUCCESS` or `VERIFIED`.

```bash
curl http://localhost:3000/api/v1/payments/pay_test_01/status
```

## Step 9: Database Audit Check
Verify that the system logged the verification attempt correctly and test idempotency by running Step 7 multiple times to ensure duplicate credits are prevented.

```sql
SELECT * FROM payment_verification_attempts WHERE utr = '123456789012';