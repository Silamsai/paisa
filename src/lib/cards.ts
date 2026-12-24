import type { Contact, Transaction } from '../types/finance';
import { addMonths } from './emi';
import type { ContactInput } from './firestoreService';

/**
 * A credit card. Each spend is an ordinary entry whose contactId is the card, so it is in Money out
 * from the day it was spent, and editing or deleting it changes what is owed.
 */
export interface CreditCard {
  id: string;
  bank: string;
  /** Such as "Millennia". Can be empty. */
  label: string;
  /** 0 when it was not filled in. */
  limit: number;
  /** Owed when the card was added. This is not in Money out until it is paid. */
  opening: number;
  /** Every bill payment so far. */
  paid: number;
  /** The first pay date, YYYY-MM-DD. The others follow monthly. */
  firstDue: string;
  billsDone: number;
  /** The day nothing was owed any more, or '' while something still is. */
  clearSince: string;
}

export type CardInput = Omit<CreditCard, 'id'>;

const CARD_CATEGORY = 'Credit card';

// Banks give at least this long to pay, so newer spends are in the next bill
const DAYS_TO_PAY = 18;

export function cardName({ bank, label }: Pick<CreditCard, 'bank' | 'label'>): string {
  return [bank, label].filter(Boolean).join(' ');
}

// Like an EMI, this is saved as a contact because of the database rules. api/_paisa.js reads it.
export function cardToContact({ bank, label, limit, opening, paid, firstDue, billsDone, clearSince }: CardInput): ContactInput {
  return {
    name: bank,
    upiId: '',
    type: 'bill',
    category: CARD_CATEGORY,
    notes: JSON.stringify({ label, limit, opening, paid, firstDue, billsDone, clearSince }),
  };
}

/** Returns null for ordinary contacts. */
export function contactToCard(contact: Contact): CreditCard | null {
  if (contact.category !== CARD_CATEGORY || !contact.notes.startsWith('{')) return null;
  try {
    return {
      id: contact.id,
      bank: contact.name,
      ...(JSON.parse(contact.notes) as Omit<CreditCard, 'id' | 'bank'>),
    };
  } catch {
    return null;
  }
}

const roundMoney = (amount: number) => Math.round(amount * 100) / 100;

export function cardUses(card: CreditCard, transactions: Transaction[]): Transaction[] {
  return transactions.filter((tx) => tx.contactId === card.id && tx.status === 'completed');
}

// Keep in step with cardBill in api/_format.js, which the reminders use
export function cardTotals(card: CreditCard, transactions: Transaction[]) {
  const uses = cardUses(card, transactions);
  const spent = uses.reduce((sum, tx) => sum + (tx.direction === 'sent' ? tx.amount : -tx.amount), 0);
  const owed = roundMoney(card.opening + spent - card.paid);

  let dueIndex = card.billsDone;
  if (card.clearSince) {
    const newDates = uses.map((tx) => tx.date).filter((date) => date >= card.clearSince);
    const first = newDates.sort()[0] ?? card.clearSince;
    const earliest = new Date(Date.parse(first) + DAYS_TO_PAY * 86400000).toISOString().slice(0, 10);
    while (addMonths(card.firstDue, dueIndex) < earliest) dueIndex += 1;
  }
  return {
    owed,
    /** The part of what is owed that Money out doesn't have yet. */
    notCounted: roundMoney(Math.min(Math.max(0, owed), Math.max(0, card.opening - card.paid))),
    available: card.limit > 0 ? roundMoney(card.limit - owed) : null,
    dueIndex,
    nextDue: addMonths(card.firstDue, dueIndex),
  };
}

/** The card after paying `amount`. `billDone` moves the pay date to the next month. */
export function afterCardPayment(
  card: CreditCard,
  transactions: Transaction[],
  amount: number,
  billDone: boolean,
  today: string,
): CreditCard {
  const { owed, dueIndex } = cardTotals(card, transactions);
  return {
    ...card,
    paid: roundMoney(card.paid + amount),
    billsDone: dueIndex + (billDone ? 1 : 0),
    clearSince: amount >= owed ? today : '',
  };
}
