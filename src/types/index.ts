export type PaymentStatus = 
  | 'PENDING'
  | 'USER_SUBMITTED'
  | 'VERIFYING'
  | 'VERIFIED'
  | 'FAILED'
  | 'MISMATCH'
  | 'MANUAL_REVIEW';

export interface Payment {
  id: string; // UUID
  user_id: string; // UUID
  expected_amount: number;
  status: PaymentStatus;
  submitted_utr: string | null;
  verified_bank_transaction_id: string | null;
  reconciliation_attempts: number;
  next_reconciliation_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export type TransactionType = 'CREDIT' | 'DEBIT';

export interface BankTransaction {
  id: string; // Bank's unique reference
  utr: string | null;
  amount: number;
  type: TransactionType;
  receiving_account: string;
  transaction_timestamp: Date;
  is_consumed: boolean;
  created_at: Date;
}

export interface PaymentVerificationAttempt {
  id: string;
  payment_id: string;
  attempted_at: Date;
  matched_bank_transaction_id: string | null;
  result: 'SUCCESS' | 'AMOUNT_MISMATCH' | 'UTR_NOT_FOUND' | 'DUPLICATE_CONSUMED' | 'INVALID_ACCOUNT';
  metadata: any;
}
