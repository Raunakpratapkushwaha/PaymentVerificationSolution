import { BankTransaction } from '../types';

export interface TransactionFetchParams {
  since: Date;
  until?: Date;
  accountNumber?: string;
}

export interface TransactionProvider {
  /**
   * Fetches raw transactions from the underlying bank API or parser service
   * and normalizes them into the standard BankTransaction format.
   */
  fetchTransactions(params: TransactionFetchParams): Promise<Partial<BankTransaction>[]>;
}
