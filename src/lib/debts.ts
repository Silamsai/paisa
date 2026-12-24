import type { Transaction } from '../types/finance';

export const DEBT_CATEGORY = 'Debt';

export interface DebtInput {
  /** "sent" is money I must give back, "received" is money that comes back to me. */
  direction: Transaction['direction'];
  name: string;
  amount: number;
  /** Optional date to give it back, YYYY-MM-DD. */
  dueDate: string;
  note: string;
  /** Also save the money as moved today. */
  movedNow: boolean;
}

/** A debt is a reminder with its own category, so Home, the bell and the emails include it. */
export function openDebts(transactions: Transaction[]): Transaction[] {
  return transactions
    .filter((t) => t.status === 'pending' && t.category === DEBT_CATEGORY)
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
}
