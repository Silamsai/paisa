import type { Transaction } from '../types/finance';

export function spentInMonth(transactions: Transaction[], monthKey: string): number {
  return transactions
    .filter((t) => t.status === 'completed' && t.direction === 'sent' && t.date.startsWith(monthKey))
    .reduce((sum, t) => sum + t.amount, 0);
}

const WARNED_KEY = 'paisa_limit_warned';

/** True only the first time it is asked for this month and limit on this device. */
export function shouldWarnOnce(monthKey: string, limit: number): boolean {
  const mark = `${monthKey}:${limit}`;
  try {
    if (window.localStorage.getItem(WARNED_KEY) === mark) return false;
    window.localStorage.setItem(WARNED_KEY, mark);
  } catch {
    // Storage unavailable: warn anyway
  }
  return true;
}
