import type { NavTab, Transaction } from '../types/finance';
import { cardName, cardTotals, type CreditCard } from './cards';
import { openDebts } from './debts';
import { addMonths, emiTotals, type Emi } from './emi';
import { nextDate, type Repeating } from './savedEntries';

export type OwedKind = 'emi' | 'loan' | 'card' | 'debt';

/** Anything the user has to pay back, in one shape for Home, Search, Reminders and the AI. */
export interface Owed {
  /** Also the tag of its phone notification, see api/_push.js. */
  id: string;
  kind: OwedKind;
  /** The bank or friend. */
  name: string;
  detail: string;
  left: number;
  /** The part of `left` that is not in Money out yet. */
  notCounted: number;
  /** YYYY-MM-DD, or '' when there is no date. */
  nextDate: string;
  /** Every payment still to come. */
  payments: Array<{ date: string; amount: number }>;
  tab: NavTab;
}

export function owedItems(emis: Emi[], cards: CreditCard[], transactions: Transaction[]): Owed[] {
  const items: Owed[] = [];
  for (const emi of emis) {
    const { left, finished, nextDate } = emiTotals(emi);
    if (finished) continue;
    items.push({
      id: `emi-${emi.id}`,
      kind: emi.kind,
      name: emi.name,
      detail: [emi.what, `${emi.count - emi.paid} of ${emi.count} left`].filter(Boolean).join(' · '),
      left,
      notCounted: left,
      nextDate,
      payments: Array.from({ length: emi.count - emi.paid }, (_, i) => ({
        date: addMonths(emi.firstDate, emi.paid + i),
        amount: emi.amount,
      })),
      tab: 'emi',
    });
  }
  for (const card of cards) {
    const { owed, notCounted, nextDue } = cardTotals(card, transactions);
    if (owed <= 0) continue;
    items.push({
      id: `card-${card.id}`,
      kind: 'card',
      name: cardName(card),
      detail: 'Credit card',
      left: owed,
      notCounted,
      nextDate: nextDue,
      payments: [{ date: nextDue, amount: owed }],
      tab: 'cards',
    });
  }
  for (const debt of openDebts(transactions)) {
    if (debt.direction !== 'sent') continue;
    items.push({
      id: debt.id,
      kind: 'debt',
      name: debt.payeeName,
      detail: debt.notes || 'Debt',
      left: debt.amount,
      notCounted: debt.amount,
      nextDate: debt.dueDate,
      payments: [{ date: debt.dueDate, amount: debt.amount }],
      tab: 'debts',
    });
  }
  return items.sort((a, b) => (a.nextDate || '9999').localeCompare(b.nextDate || '9999'));
}

/** Payments that fall in a month (YYYY-MM). This month also has the late ones. */
export function paymentsIn(item: Owed, month: string, thisMonth: string): Owed['payments'] {
  return item.payments.filter(
    ({ date }) => date !== '' && (date.startsWith(month) || (month === thisMonth && date < thisMonth)),
  );
}

export const sumOf = <T>(items: T[], amount: (item: T) => number) =>
  items.reduce((total, item) => total + amount(item), 0);

/** What is free to plan this month, after everything that must still be paid in it. */
export function monthPlan(transactions: Transaction[], owed: Owed[], repeating: Repeating[], month: string) {
  const done = transactions.filter((t) => t.status === 'completed' && t.date.startsWith(month));
  const balance = sumOf(done, (t) => (t.direction === 'received' ? t.amount : -t.amount));
  const due = (kinds: OwedKind[]) =>
    sumOf(
      owed.filter((item) => kinds.includes(item.kind)),
      // Card spends are already in Money out, so only the part from before the card was added is new
      (item) =>
        item.kind === 'card'
          ? paymentsIn(item, month, month).length && item.notCounted
          : sumOf(paymentsIn(item, month, month), (p) => p.amount),
    );
  const loans = due(['emi', 'loan']);
  const cards = due(['card']);
  // Debts without a date could be asked for any day
  const debts = sumOf(
    owed.filter((item) => item.kind === 'debt' && item.nextDate.slice(0, 7) <= month),
    (item) => item.left,
  );
  const debtIds = new Set(owed.map((item) => item.id));
  const reminders = sumOf(
    transactions.filter(
      (t) =>
        t.status === 'pending' &&
        t.direction === 'sent' &&
        !debtIds.has(t.id) &&
        t.dueDate.slice(0, 7) <= month,
    ),
    (t) => t.amount,
  );
  // Rent and such that Paisa adds later this month
  const repeats = sumOf(
    repeating.filter((item) => item.direction === 'sent' && nextDate(item).startsWith(month)),
    (item) => item.amount,
  );
  return { balance, loans, cards, debts, reminders, repeats, free: balance - loans - cards - debts - reminders - repeats };
}
