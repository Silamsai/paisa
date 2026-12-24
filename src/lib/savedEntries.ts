import type { Contact, Transaction, TransactionDirection } from '../types/finance';
import { addMonths } from './emi';
import type { ContactInput, TransactionInput } from './firestoreService';
import { storePaidWith } from './paidWith';

/** An entry that is filled in once and used again: a one-tap button on Home. */
export interface QuickAdd {
  id: string;
  name: string;
  direction: TransactionDirection;
  amount: number;
  category: string;
  paidWith: string;
  /** The credit card it is paid with, or ''. */
  cardId: string;
}

/** An entry that is added by itself every month. */
export interface Repeating extends QuickAdd {
  /** The first date, YYYY-MM-DD. The others follow monthly. */
  firstDate: string;
  /** How many were added already. */
  done: number;
}

export type QuickAddInput = Omit<QuickAdd, 'id'>;
export type RepeatingInput = Omit<Repeating, 'id'>;

const QUICK_CATEGORY = 'Quick add';
const REPEATING_CATEGORY = 'Repeating';

// Like an EMI, both are saved as contacts because of the database rules
function toContact({ name, ...rest }: QuickAddInput, category: string): ContactInput {
  return { name, upiId: '', type: 'bill', category, notes: JSON.stringify(rest) };
}

function fromContact<T>(contact: Contact, category: string): T | null {
  if (contact.category !== category || !contact.notes.startsWith('{')) return null;
  try {
    return { ...(JSON.parse(contact.notes) as T), id: contact.id, name: contact.name };
  } catch {
    return null;
  }
}

export const quickAddToContact = (input: QuickAddInput) => toContact(input, QUICK_CATEGORY);
export const contactToQuickAdd = (contact: Contact) => fromContact<QuickAdd>(contact, QUICK_CATEGORY);

// api/_paisa.js reads the same format
export const repeatingToContact = (input: RepeatingInput) => toContact(input, REPEATING_CATEGORY);
export const contactToRepeating = (contact: Contact) => fromContact<Repeating>(contact, REPEATING_CATEGORY);

export const nextDate = ({ firstDate, done }: Pick<Repeating, 'firstDate' | 'done'>) => addMonths(firstDate, done);

/** Every date up to and including `lastDay` that was not added yet. */
export function datesToAdd(item: Repeating, lastDay: string): string[] {
  const dates: string[] = [];
  for (let count = item.done; addMonths(item.firstDate, count) <= lastDay; count += 1) {
    dates.push(addMonths(item.firstDate, count));
  }
  return dates;
}

/** The same as `item`, but starting with the first date that is not over yet. */
export function skipPastDates<T extends RepeatingInput>(item: T, today: string): T {
  let { done } = item;
  while (addMonths(item.firstDate, done) < today) done += 1;
  return { ...item, done };
}

// Always the same for one date, so two open phones can't add it twice
export const repeatedEntryId = (id: string, date: string) => `rep_${id}_${date}`;

export function toEntry(item: QuickAddInput, date: string, cardIds: string[]): TransactionInput {
  return {
    title: item.name,
    payeeName: item.name,
    payeeUpiId: '',
    // The card may be deleted by now
    contactId: item.paidWith === 'Card' && cardIds.includes(item.cardId) ? item.cardId : '',
    direction: item.direction,
    status: 'completed',
    amount: item.amount,
    category: item.category,
    ...storePaidWith(item.paidWith, ''),
    upiRef: '',
    date,
    dueDate: '',
  };
}

/** The repeating one for an entry that was just saved for its first month. */
export function repeatFrom(entry: Pick<Transaction, 'payeeName' | 'direction' | 'amount' | 'category' | 'date'>, paidWith: string, cardId: string, today: string): RepeatingInput {
  const { payeeName, direction, amount, category, date } = entry;
  return skipPastDates(
    { name: payeeName, direction, amount, category, paidWith, cardId, firstDate: date, done: 1 },
    today,
  );
}
