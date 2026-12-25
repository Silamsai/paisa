import type { Transaction } from '../types/finance';
import { formatDisplayDate, formatINR } from './upi';

export const DEBT_CATEGORY = 'Debt';

export interface DebtInput {
  /** "sent" is money I must give back, "received" is money that comes back to me. */
  direction: Transaction['direction'];
  name: string;
  /** The whole debt, with the part that is already paid. */
  amount: number;
  /** Paid back before it was added here. 0 when nothing was. */
  paid: number;
  /** Optional date to give it back, YYYY-MM-DD. */
  dueDate: string;
  note: string;
  /** Also save the money as moved today. */
  movedNow: boolean;
}

/** Asks the AI chat how to clear money I owe. */
export function clearDebtQuestion({ name, left, dueDate }: { name: string; left: number; dueDate: string }): string {
  const by = dueDate ? ` by ${formatDisplayDate(dueDate)}` : '';
  return `Make a budget plan to clear my debt to ${name}. I still have to give ${formatINR(left)}${by}. Tell me how much to pay each month, when it will be cleared and where I can spend less.`;
}

/** A debt is a reminder with its own category, so Home, the bell and the emails include it. */
export function openDebts(transactions: Transaction[]): Transaction[] {
  return transactions
    .filter((t) => t.status === 'pending' && t.category === DEBT_CATEGORY)
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
}
