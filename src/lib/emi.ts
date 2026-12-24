import type { Contact } from '../types/finance';
import type { ContactInput } from './firestoreService';

/** A loan paid back in equal monthly parts. */
export interface Emi {
  id: string;
  /** The app or bank the loan is from. */
  name: string;
  loan: number;
  /** Paid every month. */
  amount: number;
  count: number;
  /** Date of the first EMI, YYYY-MM-DD. */
  firstDate: string;
  paid: number;
}

export type EmiInput = Omit<Emi, 'id'>;

export const EMI_CATEGORY = 'EMI';

/** The same day some months later, or the last day when that month is shorter. */
export function addMonths(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

/** How many EMI dates are already behind us. */
export function countPastDue(firstDate: string, count: number, today: string): number {
  let past = 0;
  while (past < count && addMonths(firstDate, past) < today) past += 1;
  return past;
}

export function emiTotals(emi: EmiInput) {
  const total = emi.amount * emi.count;
  return {
    total,
    /** Interest and charges. */
    extra: total - emi.loan,
    left: emi.amount * (emi.count - emi.paid),
    finished: emi.paid >= emi.count,
    nextDate: addMonths(emi.firstDate, emi.paid),
    lastDate: addMonths(emi.firstDate, emi.count - 1),
  };
}

export function emisDue(emis: Emi[], today: string): Emi[] {
  return emis.filter((emi) => {
    const { finished, nextDate } = emiTotals(emi);
    return !finished && nextDate <= today;
  });
}

// The database rules only allow contacts and transactions, so an EMI is a contact of type "bill"
// with its numbers in the notes. api/_paisa.js reads the same format.
export function emiToContact({ name, loan, amount, count, firstDate, paid }: EmiInput): ContactInput {
  return {
    name,
    upiId: '',
    type: 'bill',
    category: EMI_CATEGORY,
    notes: JSON.stringify({ loan, amount, count, firstDate, paid }),
  };
}

/** Returns null for ordinary contacts. */
export function contactToEmi(contact: Contact): Emi | null {
  if (contact.category !== EMI_CATEGORY || !contact.notes.startsWith('{')) return null;
  try {
    return { id: contact.id, name: contact.name, ...(JSON.parse(contact.notes) as Omit<Emi, 'id' | 'name'>) };
  } catch {
    return null;
  }
}
