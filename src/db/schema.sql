-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Table for tracking application/orders (Simplified for this generic setup)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Payments Table (This could also be merged with an Orders table depending on use case)
CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id),
    expected_amount DECIMAL(10, 2) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING', -- PENDING, USER_SUBMITTED, VERIFIED, FAILED, MISMATCH, MANUAL_REVIEW
    submitted_utr VARCHAR(255),
    verified_bank_transaction_id VARCHAR(255) UNIQUE,
    reconciliation_attempts INT DEFAULT 0,
    next_reconciliation_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Index for quickly looking up by submitted UTR
CREATE INDEX IF NOT EXISTS idx_payments_submitted_utr ON payments(submitted_utr);
-- Index for fetching payments due for reconciliation
CREATE INDEX IF NOT EXISTS idx_payments_reconciliation ON payments(status, next_reconciliation_at);

-- Bank Transactions Table (Trusted Source of Truth)
CREATE TABLE IF NOT EXISTS bank_transactions (
    id VARCHAR(255) PRIMARY KEY, -- Bank's unique reference / Transaction ID
    utr VARCHAR(255),
    amount DECIMAL(10, 2) NOT NULL,
    type VARCHAR(20) NOT NULL, -- CREDIT, DEBIT
    receiving_account VARCHAR(100), -- Ensure the payment hit your correct account
    transaction_timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
    is_consumed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Index for matching transactions to UTRs
CREATE INDEX IF NOT EXISTS idx_bank_transactions_utr ON bank_transactions(utr);

-- Audit Log Table
CREATE TABLE IF NOT EXISTS payment_verification_attempts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payment_id UUID REFERENCES payments(id),
    attempted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    matched_bank_transaction_id VARCHAR(255) REFERENCES bank_transactions(id),
    result VARCHAR(100) NOT NULL, -- SUCCESS, UTR_NOT_FOUND, AMOUNT_MISMATCH, DUPLICATE_CONSUMED
    metadata JSONB
);
