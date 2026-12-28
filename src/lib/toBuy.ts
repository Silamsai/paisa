import type { Contact } from '../types/finance';
import type { ContactInput } from './firestoreService';

/** Something the person wants to buy, from the To buy list in Notepad. */
export interface ToBuy {
  id: string;
  name: string;
  /** 0 when it isn't known yet. For a bought thing, what it cost. */
  price: number;
  /** A need, not just a want. */
  need: boolean;
  /** The day to be reminded, YYYY-MM-DD, 'money' for when there is enough money, or '' for none. */
  remind: string;
  /** The day it was bought, YYYY-MM-DD, or '' while it is still to buy. */
  boughtOn: string;
  /** The entry in History that was added when it was bought, or ''. */
  entryId: string;
  /** When it was last changed. Newer ones are bigger. */
  changed: number;
}

export type ToBuyInput = Pick<ToBuy, 'name' | 'price' | 'need' | 'remind'>;

/** How it was bought. Without `entry`, nothing is added to History. */
export interface Purchase {
  price: number;
  entry: { category: string; paidWith: string; cardId: string } | null;
}

const TO_BUY_CATEGORY = 'To buy';

// Like an EMI, it is saved as a contact because of the database rules. api/_paisa.js reads the reminder.
export function toBuyToContact({ name, price, need, remind, boughtOn, entryId }: Omit<ToBuy, 'id' | 'changed'>): ContactInput {
  return {
    name,
    upiId: '',
    type: 'bill',
    category: TO_BUY_CATEGORY,
    notes: JSON.stringify({ price, need, remind, boughtOn, entryId }),
  };
}

export function contactToToBuy(contact: Contact): ToBuy | null {
  if (contact.category !== TO_BUY_CATEGORY || !contact.notes.startsWith('{')) return null;
  try {
    // Older ones were saved without a reminder
    const { price, need, remind = '', boughtOn, entryId } = JSON.parse(contact.notes) as ToBuy;
    // Without a time for a moment while it is being saved, so that one is the newest
    const changed = contact.updatedAt?.toMillis() ?? Infinity;
    return { id: contact.id, name: contact.name, price, need, remind, boughtOn, entryId, changed };
  } catch {
    return null;
  }
}

/** What is missing for the price. 0 or less when it can be bought from the money that is free. */
export const shortBy = ({ price }: ToBuy, free: number) => Math.round((price - free) * 100) / 100;

/** Its day has come, or there is enough money now. */
export function isReminderDue(item: ToBuy, free: number, today: string): boolean {
  if (item.boughtOn || !item.remind) return false;
  return item.remind === 'money' ? item.price > 0 && shortBy(item, free) <= 0 : item.remind <= today;
}

/** The newest first. */
export const byChanged = (a: ToBuy, b: ToBuy) => (a.changed === b.changed ? 0 : b.changed - a.changed);
