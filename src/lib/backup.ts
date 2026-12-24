import type { Contact, Transaction, UserProfile } from '../types/finance';
import type { ContactPhotos } from './contactPhotos';
import { PHONE_CATEGORY } from './phoneAlerts';
import { contactToRepeating, repeatingToContact, skipPastDates } from './savedEntries';
import { FIELD_LIMITS, isValidIsoDate, isValidUpiId, SAFE_ID_REGEX, toStoredAmount } from './validation';

type SavedContact = Pick<Contact, 'id' | 'name' | 'upiId' | 'type' | 'category' | 'notes'>;
type SavedTransaction = Omit<Transaction, 'ownerId' | 'createdAt' | 'updatedAt'>;
type SavedProfile = Pick<UserProfile, 'monthlyBudget' | 'defaultUpiId'>;

export interface Backup {
  app: 'paisa';
  version: 1;
  savedOn: string;
  profile: SavedProfile;
  /** People, EMIs, cards, notes, limits and everything else kept as contacts. */
  contacts: SavedContact[];
  transactions: SavedTransaction[];
  photos: ContactPhotos;
}

// Leaves out who owns it and the save times, which the database fills in again
const pickContact = ({ id, name, upiId, type, category, notes }: SavedContact): SavedContact => ({
  id, name, upiId, type, category, notes,
});

const pickTransaction = (t: SavedTransaction): SavedTransaction => ({
  id: t.id,
  title: t.title,
  payeeName: t.payeeName,
  payeeUpiId: t.payeeUpiId,
  contactId: t.contactId,
  direction: t.direction,
  status: t.status,
  amount: t.amount,
  category: t.category,
  paymentMethod: t.paymentMethod,
  upiRef: t.upiRef,
  date: t.date,
  dueDate: t.dueDate,
  notes: t.notes,
});

export function makeBackup(
  savedOn: string,
  profile: UserProfile | null,
  contacts: Contact[],
  transactions: Transaction[],
  photos: ContactPhotos,
): Backup {
  return {
    app: 'paisa',
    version: 1,
    savedOn,
    profile: { monthlyBudget: profile?.monthlyBudget ?? 0, defaultUpiId: profile?.defaultUpiId ?? '' },
    // Where to send notifications belongs to one phone, and must stay secret
    contacts: contacts.filter((c) => c.category !== PHONE_CATEGORY).map(pickContact),
    transactions: transactions.map(pickTransaction),
    photos,
  };
}

const isText = (value: unknown, max: number, min = 0): value is string =>
  typeof value === 'string' && value.length >= min && value.length <= max;
const isId = (value: unknown) => isText(value, FIELD_LIMITS.idMax, 1) && SAFE_ID_REGEX.test(value);
const isUpi = (value: unknown) => isText(value, FIELD_LIMITS.upiIdMax) && isValidUpiId(value);
const isDay = (value: unknown) => isText(value, 10) && isValidIsoDate(value);

// The same checks as firestore.rules, because one bad item would stop the whole restore
const isContact = (c: SavedContact) =>
  isId(c?.id) &&
  isText(c.name, FIELD_LIMITS.payeeNameMax, 1) &&
  isUpi(c.upiId) &&
  ['person', 'merchant', 'bill', 'family'].includes(c.type) &&
  isText(c.category, FIELD_LIMITS.categoryMax, 1) &&
  c.category !== PHONE_CATEGORY &&
  isText(c.notes, FIELD_LIMITS.notesMax);

const isTransaction = (t: SavedTransaction) =>
  isId(t?.id) &&
  isText(t.title, FIELD_LIMITS.titleMax, 1) &&
  isText(t.payeeName, FIELD_LIMITS.payeeNameMax, 1) &&
  isUpi(t.payeeUpiId) &&
  (t.contactId === '' || isId(t.contactId)) &&
  ['sent', 'received'].includes(t.direction) &&
  ['completed', 'pending'].includes(t.status) &&
  Number.isFinite(t.amount) &&
  t.amount >= 0 &&
  t.amount <= FIELD_LIMITS.amountMax &&
  isText(t.category, FIELD_LIMITS.categoryMax, 1) &&
  ['upi', 'bank', 'card', 'cash'].includes(t.paymentMethod) &&
  isText(t.upiRef, FIELD_LIMITS.upiRefMax) &&
  isDay(t.date) &&
  (t.dueDate === '' || isDay(t.dueDate)) &&
  isText(t.notes, FIELD_LIMITS.notesMax);

/** Reads a backup file. Throws with words for the person when it isn't one. */
export function readBackup(text: string): Backup {
  let file: Partial<Backup> | null = null;
  try {
    file = JSON.parse(text) as Partial<Backup>;
  } catch {
    // Not a backup
  }
  if (file?.app !== 'paisa' || !Array.isArray(file.contacts) || !Array.isArray(file.transactions)) {
    throw new Error("This isn't a Paisa backup file. Its name starts with Paisa-backup.");
  }
  if (file.version !== 1) throw new Error('This backup is from a newer Paisa. Update the app first.');
  const photos = Object.entries(file.photos ?? {}).filter(
    ([, photo]) => typeof photo === 'string' && photo.startsWith('data:image/'),
  );
  const limit = file.profile?.monthlyBudget;
  const upi = file.profile?.defaultUpiId;
  return {
    app: 'paisa',
    version: 1,
    savedOn: isDay(file.savedOn) ? file.savedOn! : '',
    profile: {
      monthlyBudget: Number.isFinite(limit) && limit! > 0 && limit! <= FIELD_LIMITS.amountMax ? limit! : 0,
      defaultUpiId: isUpi(upi) ? upi! : '',
    },
    contacts: file.contacts.filter(isContact).map(pickContact),
    transactions: file.transactions.filter(isTransaction).map(pickTransaction),
    photos: Object.fromEntries(photos),
  };
}

/** What is in the backup but not in Paisa any more, ready to be saved. */
export function missingItems(backup: Backup, contacts: Contact[], transactions: Transaction[], today: string) {
  const contactIds = new Set(contacts.map((c) => c.id));
  const entryIds = new Set(transactions.map((t) => t.id));
  const missingContacts = backup.contacts
    .filter((c) => !contactIds.has(c.id))
    .map((c) => {
      // Months that passed since are not added in one go
      const repeating = contactToRepeating({ ...c, ownerId: '' });
      if (!repeating) return c;
      const { id: _, ...input } = repeating;
      return { ...c, notes: repeatingToContact(skipPastDates(input, today)).notes };
    });
  for (const { id } of missingContacts) contactIds.add(id);
  return {
    contacts: missingContacts,
    transactions: backup.transactions
      .filter((t) => !entryIds.has(t.id))
      // The person or card may be gone from the backup too
      .map((t) => ({ ...t, amount: toStoredAmount(t.amount), contactId: contactIds.has(t.contactId) ? t.contactId : '' })),
  };
}
