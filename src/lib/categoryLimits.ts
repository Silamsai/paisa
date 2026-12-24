import type { Contact, Transaction } from '../types/finance';
import type { ContactInput } from './firestoreService';

/** The most to spend on one category in a month. */
export interface CategoryLimit {
  id: string;
  category: string;
  limit: number;
}

/** A limit with what was spent in the month. */
export interface LimitUse extends CategoryLimit {
  spent: number;
  state: 'ok' | 'near' | 'over';
}

const LIMIT_CATEGORY = 'Category limit';
const NEAR = 0.8;

// Like an EMI, this is saved as a contact because of the database rules
export const limitToContact = ({ category, limit }: Omit<CategoryLimit, 'id'>): ContactInput => ({
  name: category,
  upiId: '',
  type: 'bill',
  category: LIMIT_CATEGORY,
  notes: JSON.stringify({ limit }),
});

export function contactToLimit(contact: Contact): CategoryLimit | null {
  if (contact.category !== LIMIT_CATEGORY || !contact.notes.startsWith('{')) return null;
  try {
    return { id: contact.id, category: contact.name, limit: (JSON.parse(contact.notes) as { limit: number }).limit };
  } catch {
    return null;
  }
}

/** The fullest limit first. */
export function limitUses(limits: CategoryLimit[], transactions: Transaction[], month: string): LimitUse[] {
  const spent = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.status !== 'completed' || tx.direction !== 'sent' || !tx.date.startsWith(month)) continue;
    spent.set(tx.category, (spent.get(tx.category) ?? 0) + tx.amount);
  }
  return limits
    .map((item) => {
      const amount = spent.get(item.category) ?? 0;
      const state: LimitUse['state'] = amount > item.limit ? 'over' : amount >= item.limit * NEAR ? 'near' : 'ok';
      return { ...item, spent: amount, state };
    })
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit);
}
