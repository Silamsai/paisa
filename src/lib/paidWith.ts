import type { PaymentMethod, Transaction } from '../types/finance';
import { PAY_APPS } from './payApps';

const METHODS: Record<string, PaymentMethod> = {
  Cash: 'cash',
  Card: 'card',
  Bank: 'bank',
  'Other UPI': 'upi',
};

/** Everything that can be picked for how money was paid or received. */
export const PAID_WITH = [...PAY_APPS.map((app) => app.name), ...Object.keys(METHODS)];

// The database only knows UPI, bank, card and cash, so the app name is kept at the start of the note
const APP_NOTE = new RegExp(
  `^Paid with (${PAY_APPS.map((app) => app.name.replace('.', '\\.')).join('|')})(?: · |\\s|$)`,
);

type StoredPayment = Pick<Transaction, 'paymentMethod' | 'notes'>;

/** Splits a saved entry into how it was paid and the note the user typed. */
export function readPaidWith({ paymentMethod, notes }: StoredPayment): { paidWith: string; note: string } {
  const app = paymentMethod === 'upi' ? notes.match(APP_NOTE) : null;
  if (app) return { paidWith: app[1], note: notes.slice(app[0].length).trim() };
  const method = Object.keys(METHODS).find((name) => METHODS[name] === paymentMethod);
  return { paidWith: method ?? 'Other UPI', note: notes };
}

export function storePaidWith(paidWith: string, note: string): StoredPayment {
  const method = METHODS[paidWith];
  if (method) return { paymentMethod: method, notes: note };
  return { paymentMethod: 'upi', notes: [`Paid with ${paidWith}`, note.trim()].filter(Boolean).join(' · ') };
}
