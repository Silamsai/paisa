import type { Transaction } from '../types/finance';

export function spentInMonth(transactions: Transaction[], monthKey: string): number {
  return transactions
    .filter((t) => t.status === 'completed' && t.direction === 'sent' && t.date.startsWith(monthKey))
    .reduce((sum, t) => sum + t.amount, 0);
}

const WARNED_KEY = 'paisa_limit_warnings';

/** True only the first time each warning is asked for in a month on this device. */
export function shouldWarnOnce(monthKey: string, warning: string): boolean {
  try {
    const saved = JSON.parse(window.localStorage.getItem(WARNED_KEY) ?? '{}') as { month?: string; shown?: string[] };
    const shown = saved.month === monthKey ? (saved.shown ?? []) : [];
    if (shown.includes(warning)) return false;
    window.localStorage.setItem(WARNED_KEY, JSON.stringify({ month: monthKey, shown: [...shown, warning] }));
  } catch {
    // Storage unavailable: warn anyway
  }
  return true;
}
