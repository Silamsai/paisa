import { CATEGORIES, type Transaction, type TransactionDirection } from '../types/finance';
import { readPaidWith } from './paidWith';
import { formatDisplayDate, formatMonth } from './upi';

const INCOME_CATEGORIES = ['Salary & Income', 'Freelance', 'Repayment', 'Debt', 'Family & Friends', 'Other'];
const SPENDING_CATEGORIES = CATEGORIES.filter((c) => c !== 'Salary & Income' && c !== 'Freelance');

export function categoriesFor(direction: TransactionDirection): string[] {
  return [...(direction === 'received' ? INCOME_CATEGORIES : SPENDING_CATEGORIES)];
}

/** How the newest entry was paid. */
export function lastPaidWith(transactions: Transaction[]): string {
  const latest = transactions
    .filter((t) => t.status === 'completed')
    .reduce<Transaction | null>(
      (last, t) =>
        !last || (t.createdAt?.toMillis() ?? 0) > (last.createdAt?.toMillis() ?? 0) ? t : last,
      null,
    );
  return latest ? readPaidWith(latest).paidWith : 'Other UPI';
}

/** True when every typed word is somewhere in the text. An empty search matches everything. */
export function matchesSearch(text: string, search: string): boolean {
  const lower = text.toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => lower.includes(word));
}

/** Everything about an entry that can be searched, amount and date included. */
export function entryText(tx: Transaction): string {
  return [
    tx.title,
    tx.payeeName,
    tx.payeeUpiId,
    tx.category,
    tx.upiRef,
    tx.notes,
    readPaidWith(tx).paidWith,
    tx.amount,
    tx.amount.toLocaleString('en-IN'),
    formatDisplayDate(tx.date),
    formatMonth(tx.date.slice(0, 7)),
  ].join(' ');
}

export function newestFirst(a: Transaction, b: Transaction): number {
  return (
    b.date.localeCompare(a.date) ||
    (b.createdAt?.toMillis() ?? Infinity) - (a.createdAt?.toMillis() ?? Infinity) ||
    b.id.localeCompare(a.id)
  );
}

/** Money that really moved. Pending entries are left out. */
export function entryTotals(items: Transaction[]): { sent: number; received: number } {
  const total = (direction: Transaction['direction']) =>
    items
      .filter((tx) => tx.status === 'completed' && tx.direction === direction)
      .reduce((sum, tx) => sum + tx.amount, 0);
  return { sent: total('sent'), received: total('received') };
}
