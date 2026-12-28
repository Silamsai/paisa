import { cardName, cardToContact, type CreditCard } from './cards';
import { EMI_CATEGORY, emiToContact, type Emi } from './emi';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { repeatedEntryId, repeatingToContact, toEntry, type Repeating } from './savedEntries';
import { NOTE_CATEGORY, NOTE_MAX, NOTE_PART_CATEGORY, notePartId, splitNote, type Note, type NoteInput } from './notes';
import { toBuyToContact, type Purchase, type ToBuy } from './toBuy';
import { db, handleFirestoreError, OperationType } from './firebase';
import { offsetDaysIso, todayIso } from './upi';
import {
  FIELD_LIMITS,
  sanitizeText,
  sanitizeUpiId,
  toStoredAmount,
  validateContactInput,
  validateTransactionInput,
} from './validation';
import type {
  Contact,
  ContactType,
  PaymentMethod,
  Transaction,
  TransactionDirection,
  TransactionStatus,
  UserProfile,
} from '../types/finance';

function generateDocId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profilePayload = {
      ownerId: user.uid,
      displayName: sanitizeText(user.displayName || user.email?.split('@')[0] || 'Account', FIELD_LIMITS.displayNameMax),
      email: (user.email || 'user@example.com').slice(0, FIELD_LIMITS.emailMax),
      monthlyBudget: 0,
      defaultUpiId: '',
      occupation: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profilePayload);
    return {
      ownerId: profilePayload.ownerId,
      displayName: profilePayload.displayName,
      email: profilePayload.email,
      monthlyBudget: 0,
      defaultUpiId: '',
      occupation: '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserBudget(
  uid: string,
  displayName: string,
  monthlyBudget: number,
  defaultUpiId: string,
  occupation = '',
): Promise<void> {
  const path = `users/${uid}`;
  const cleanBudget = Number.isFinite(monthlyBudget)
    ? Math.min(FIELD_LIMITS.amountMax, Math.max(0, Number(monthlyBudget.toFixed(2))))
    : 0;
  const cleanUpi = sanitizeUpiId(defaultUpiId);
  const cleanName = sanitizeText(displayName || 'Account', FIELD_LIMITS.displayNameMax);
  const cleanOccupation = sanitizeText(occupation, FIELD_LIMITS.displayNameMax);

  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanName,
      monthlyBudget: cleanBudget,
      defaultUpiId: cleanUpi,
      occupation: cleanOccupation,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface ContactInput {
  name: string;
  upiId: string;
  type: ContactType;
  category: string;
  notes: string;
}

export async function createContact(uid: string, input: ContactInput): Promise<string> {
  const validation = validateContactInput(input);
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  const contactId = generateDocId('cnt');
  const path = `users/${uid}/contacts/${contactId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'contacts', contactId), {
      ownerId: uid,
      name: sanitizeText(input.name, FIELD_LIMITS.payeeNameMax),
      upiId: sanitizeUpiId(input.upiId),
      type: input.type,
      category: sanitizeText(input.category, FIELD_LIMITS.categoryMax),
      notes: sanitizeText(input.notes, FIELD_LIMITS.notesMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return contactId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateContact(
  uid: string,
  contactId: string,
  input: ContactInput,
): Promise<void> {
  const validation = validateContactInput(input);
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  const path = `users/${uid}/contacts/${contactId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'contacts', contactId), {
      name: sanitizeText(input.name, FIELD_LIMITS.payeeNameMax),
      upiId: sanitizeUpiId(input.upiId),
      type: input.type,
      category: sanitizeText(input.category, FIELD_LIMITS.categoryMax),
      notes: sanitizeText(input.notes, FIELD_LIMITS.notesMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/** Adds the EMI to Money out and counts it as paid, both or neither. */
export async function payEmi(uid: string, emi: Emi, date: string): Promise<void> {
  const path = `users/${uid}/transactions`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid, 'transactions', generateDocId('txn')), {
    ownerId: uid,
    title: `EMI ${emi.paid + 1} of ${emi.count}`,
    payeeName: sanitizeText(emi.name, FIELD_LIMITS.payeeNameMax),
    payeeUpiId: '',
    contactId: '',
    direction: 'sent',
    status: 'completed',
    amount: toStoredAmount(emi.amount),
    category: EMI_CATEGORY,
    paymentMethod: 'bank',
    upiRef: '',
    date,
    dueDate: '',
    notes: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', uid, 'contacts', emi.id), {
    notes: emiToContact({ ...emi, paid: emi.paid + 1 }).notes,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/** Takes a bill payment off the card. Only the part Money out doesn't have yet becomes an entry. */
export async function payCard(uid: string, card: CreditCard, newToMoneyOut: number, date: string): Promise<void> {
  const path = `users/${uid}/contacts/${card.id}`;
  const batch = writeBatch(db);
  if (newToMoneyOut > 0) {
    batch.set(doc(db, 'users', uid, 'transactions', generateDocId('txn')), {
      ownerId: uid,
      title: 'Credit card bill',
      payeeName: sanitizeText(cardName(card), FIELD_LIMITS.payeeNameMax),
      payeeUpiId: '',
      contactId: '',
      direction: 'sent',
      status: 'completed',
      amount: toStoredAmount(newToMoneyOut),
      category: 'Repayment',
      paymentMethod: 'bank',
      upiRef: '',
      date,
      dueDate: '',
      notes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  batch.update(doc(db, 'users', uid, 'contacts', card.id), {
    notes: cardToContact(card).notes,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteContact(uid: string, contactId: string): Promise<void> {
  const path = `users/${uid}/contacts/${contactId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'contacts', contactId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/** Saves a new note, or changes `note`. All its pieces are saved together. */
export async function saveNote(uid: string, note: Pick<Note, 'id' | 'parts'> | null, input: NoteInput): Promise<void> {
  const id = note?.id ?? generateDocId('note');
  const path = `users/${uid}/contacts/${id}`;
  const text = input.text.trim().slice(0, NOTE_MAX);
  const title = sanitizeText(input.title || text.split('\n')[0] || 'Note', FIELD_LIMITS.payeeNameMax);
  const pieces = splitNote(text);
  const before = note?.parts ?? 0;
  const batch = writeBatch(db);
  const put = (part: number, name: string, category: string, notes: string) => {
    const ref = doc(db, 'users', uid, 'contacts', part === 1 ? id : notePartId(id, part));
    const updatedAt = serverTimestamp();
    if (part <= before) batch.update(ref, { name, notes, updatedAt });
    else batch.set(ref, { ownerId: uid, name, upiId: '', type: 'bill', category, notes, createdAt: updatedAt, updatedAt });
  };
  put(1, title, NOTE_CATEGORY, JSON.stringify({ text: pieces[0], remindOn: input.remindOn, parts: pieces.length }));
  for (let part = 2; part <= pieces.length; part += 1) {
    put(part, title, NOTE_PART_CATEGORY, JSON.stringify(pieces[part - 1]));
  }
  for (let part = pieces.length + 1; part <= before; part += 1) {
    batch.delete(doc(db, 'users', uid, 'contacts', notePartId(id, part)));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteNote(uid: string, { id, parts }: Note): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', uid, 'contacts', id));
  for (let part = 2; part <= parts; part += 1) {
    batch.delete(doc(db, 'users', uid, 'contacts', notePartId(id, part)));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/contacts/${id}`);
  }
}

// The database accepts at most 500 writes at a time
const IMPORT_BATCH = 400;

export async function importContactsBatch(
  uid: string,
  items: ContactInput[],
): Promise<number> {
  const validItems = items.filter((item) => validateContactInput(item).valid);

  const path = `users/${uid}/contacts`;
  const now = serverTimestamp();

  try {
    for (let start = 0; start < validItems.length; start += IMPORT_BATCH) {
      const batch = writeBatch(db);
      for (const input of validItems.slice(start, start + IMPORT_BATCH)) {
        batch.set(doc(db, 'users', uid, 'contacts', generateDocId('cnt')), {
          ownerId: uid,
          name: sanitizeText(input.name, FIELD_LIMITS.payeeNameMax),
          upiId: sanitizeUpiId(input.upiId),
          type: input.type,
          category: sanitizeText(input.category, FIELD_LIMITS.categoryMax),
          notes: sanitizeText(input.notes, FIELD_LIMITS.notesMax),
          createdAt: now,
          updatedAt: now,
        });
      }
      await batch.commit();
    }
    return validItems.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface TransactionInput {
  title: string;
  payeeName: string;
  payeeUpiId: string;
  contactId: string;
  direction: TransactionDirection;
  status: TransactionStatus;
  amount: number;
  category: string;
  paymentMethod: PaymentMethod;
  upiRef: string;
  date: string;
  dueDate: string;
  notes: string;
}

/** Adds a repeating entry for each of its due dates and counts them, both or neither. */
export async function addRepeated(uid: string, item: Repeating, dates: string[], savedIds: Set<string>, cardIds: string[]): Promise<void> {
  const { id: contactId, ...input } = item;
  const batch = writeBatch(db);
  for (const date of dates) {
    const id = repeatedEntryId(contactId, date);
    // Already there after restoring an older backup
    if (savedIds.has(id)) continue;
    const entry = toEntry(input, date, cardIds);
    batch.set(doc(db, 'users', uid, 'transactions', id), {
      ...entry,
      ownerId: uid,
      amount: toStoredAmount(entry.amount),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  batch.update(doc(db, 'users', uid, 'contacts', contactId), {
    notes: repeatingToContact({ ...input, done: input.done + dates.length }).notes,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/contacts/${contactId}`);
  }
}

/** Marks a thing from the To buy list as bought and adds its expense, both or neither. Returns the entry's id, or ''. */
export async function buyItem(uid: string, item: ToBuy, { price, entry }: Purchase, cardIds: string[]): Promise<string> {
  const date = todayIso();
  const entryId = entry ? generateDocId('txn') : '';
  const batch = writeBatch(db);
  if (entry) {
    const input = toEntry({ name: item.name, direction: 'sent', amount: price, ...entry }, date, cardIds);
    const validation = validateTransactionInput(input);
    if (!validation.valid) throw new Error(validation.error);
    batch.set(doc(db, 'users', uid, 'transactions', entryId), {
      ...input,
      ownerId: uid,
      amount: toStoredAmount(input.amount),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  batch.update(doc(db, 'users', uid, 'contacts', item.id), {
    notes: toBuyToContact({ ...item, price, boughtOn: date, entryId }).notes,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/contacts/${item.id}`);
  }
  return entryId;
}

/** Puts a thing back on the To buy list. Also deletes its expense, when `entryId` is given. */
export async function putBackItem(uid: string, item: ToBuy, entryId: string): Promise<void> {
  const batch = writeBatch(db);
  if (entryId) batch.delete(doc(db, 'users', uid, 'transactions', entryId));
  batch.update(doc(db, 'users', uid, 'contacts', item.id), {
    notes: toBuyToContact({ ...item, boughtOn: '', entryId: '' }).notes,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/contacts/${item.id}`);
  }
}

// The database looks up the person or card of each entry, and allows 20 lookups at a time
const RESTORE_LINKS = 15;

/** Saves items from a backup under their old ids. `items` must not be in the database now. */
export async function restoreItems(
  uid: string,
  items: {
    contacts: Array<{ id: string } & ContactInput>;
    transactions: Array<{ id: string } & TransactionInput>;
  },
): Promise<void> {
  const times = { createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
  const path = `users/${uid}`;
  try {
    // Contacts first, because entries point at them
    for (let start = 0; start < items.contacts.length; start += IMPORT_BATCH) {
      const batch = writeBatch(db);
      for (const { id, ...contact } of items.contacts.slice(start, start + IMPORT_BATCH)) {
        batch.set(doc(db, 'users', uid, 'contacts', id), { ...contact, ownerId: uid, ...times });
      }
      await batch.commit();
    }
    let batch = writeBatch(db);
    let size = 0;
    let links = new Set<string>();
    for (const { id, ...entry } of items.transactions) {
      const newLink = entry.contactId !== '' && !links.has(entry.contactId);
      if (size === IMPORT_BATCH || (newLink && links.size === RESTORE_LINKS)) {
        await batch.commit();
        batch = writeBatch(db);
        size = 0;
        links = new Set();
      }
      batch.set(doc(db, 'users', uid, 'transactions', id), { ...entry, ownerId: uid, ...times });
      size += 1;
      if (entry.contactId) links.add(entry.contactId);
    }
    if (size > 0) await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createTransaction(uid: string, input: TransactionInput): Promise<string> {
  const validation = validateTransactionInput(input);
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  const txId = generateDocId('txn');
  const path = `users/${uid}/transactions/${txId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'transactions', txId), {
      ownerId: uid,
      title: sanitizeText(input.title, FIELD_LIMITS.titleMax),
      payeeName: sanitizeText(input.payeeName, FIELD_LIMITS.payeeNameMax),
      payeeUpiId: sanitizeUpiId(input.payeeUpiId),
      contactId: input.contactId.trim(),
      direction: input.direction,
      status: input.status,
      amount: toStoredAmount(input.amount),
      category: sanitizeText(input.category, FIELD_LIMITS.categoryMax),
      paymentMethod: input.paymentMethod,
      upiRef: sanitizeText(input.upiRef, FIELD_LIMITS.upiRefMax),
      date: input.date.trim(),
      dueDate: input.dueDate.trim(),
      notes: sanitizeText(input.notes, FIELD_LIMITS.notesMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return txId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTransaction(
  uid: string,
  transactionId: string,
  input: Omit<TransactionInput, 'status'>,
  currentStatus: TransactionStatus,
): Promise<void> {
  const validation = validateTransactionInput({ ...input, status: currentStatus });
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  const path = `users/${uid}/transactions/${transactionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'transactions', transactionId), {
      title: sanitizeText(input.title, FIELD_LIMITS.titleMax),
      payeeName: sanitizeText(input.payeeName, FIELD_LIMITS.payeeNameMax),
      payeeUpiId: sanitizeUpiId(input.payeeUpiId),
      contactId: input.contactId.trim(),
      direction: input.direction,
      amount: toStoredAmount(input.amount),
      category: sanitizeText(input.category, FIELD_LIMITS.categoryMax),
      paymentMethod: input.paymentMethod,
      upiRef: sanitizeText(input.upiRef, FIELD_LIMITS.upiRefMax),
      date: input.date.trim(),
      dueDate: input.dueDate.trim(),
      notes: sanitizeText(input.notes, FIELD_LIMITS.notesMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function settlePendingTransaction(
  uid: string,
  transactionId: string,
  options: {
    addedAmount?: number;
    upiRef?: string;
    paymentMethod?: PaymentMethod;
    date?: string;
    notes?: string;
  },
): Promise<void> {
  const path = `users/${uid}/transactions/${transactionId}`;
  const entry = doc(db, 'users', uid, 'transactions', transactionId);
  try {
    // The database rules don't allow changing the amount and the status in one step
    if (options.addedAmount) {
      await updateDoc(entry, {
        amount: toStoredAmount(options.addedAmount),
        updatedAt: serverTimestamp(),
      });
    }
    await updateDoc(entry, {
      status: 'completed',
      upiRef: sanitizeText(options.upiRef || '', FIELD_LIMITS.upiRefMax),
      paymentMethod: options.paymentMethod || 'upi',
      date: options.date || todayIso(),
      dueDate: '',
      notes: sanitizeText(options.notes || '', FIELD_LIMITS.notesMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/** Takes part of a debt off what is left, and saves that part as money moved. */
export async function payPartOfDebt(uid: string, debt: Transaction, amount: number): Promise<void> {
  const path = `users/${uid}/transactions`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid, 'transactions', generateDocId('txn')), {
    ownerId: uid,
    title: 'Part of a debt',
    payeeName: debt.payeeName,
    payeeUpiId: debt.payeeUpiId,
    contactId: '',
    direction: debt.direction,
    status: 'completed',
    amount: toStoredAmount(amount),
    category: debt.category,
    paymentMethod: 'upi',
    upiRef: '',
    date: todayIso(),
    dueDate: '',
    notes: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', uid, 'transactions', debt.id), {
    amount: toStoredAmount(debt.amount - amount),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTransaction(uid: string, transactionId: string): Promise<void> {
  const path = `users/${uid}/transactions/${transactionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', transactionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function deleteCollectionForOwner(uid: string, subcollection: 'transactions' | 'contacts'): Promise<number> {
  const path = `users/${uid}/${subcollection}`;
  let totalDeleted = 0;

  try {
    while (true) {
      const q = query(
        collection(db, path),
        where('ownerId', '==', uid),
        limit(250),
      );
      const snapshot = await getDocs(q);
      if (snapshot.empty) break;

      const batch = writeBatch(db);
      for (const docSnap of snapshot.docs) {
        batch.delete(docSnap.ref);
      }
      await batch.commit();
      totalDeleted += snapshot.size;

      if (snapshot.size < 250) break;
    }
    return totalDeleted;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllUserData(
  uid: string,
  options: { includeContacts: boolean },
): Promise<{ deletedTransactions: number; deletedContacts: number }> {
  const deletedTransactions = await deleteCollectionForOwner(uid, 'transactions');
  const deletedContacts = options.includeContacts
    ? await deleteCollectionForOwner(uid, 'contacts')
    : 0;
  return { deletedTransactions, deletedContacts };
}

/**
 * Seeds a small set of realistic sample records ONLY when explicitly clicked by the user.
 * Total docs written = 10 (4 contacts + 6 transactions) in a single atomic batch.
 */
export async function seedSampleDataForUser(uid: string): Promise<void> {
  const path = `users/${uid}/transactions`;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const contacts: Array<Omit<Contact, 'createdAt' | 'updatedAt'>> = [
    {
      id: 'sample_cnt_landlord',
      ownerId: uid,
      name: 'Arjun Mehta (Landlord)',
      upiId: 'arjunmehta@okaxis',
      type: 'bill',
      category: 'Rent & Housing',
      notes: 'Monthly 2BHK apartment rent due by the 5th.',
    },
    {
      id: 'sample_cnt_priya',
      ownerId: uid,
      name: 'Priya Nair',
      upiId: 'priya.nair@okhdfcbank',
      type: 'person',
      category: 'Family & Friends',
      notes: 'Weekend trip split and shared dining.',
    },
    {
      id: 'sample_cnt_freshmart',
      ownerId: uid,
      name: 'FreshMart Groceries',
      upiId: 'freshmart@ybl',
      type: 'merchant',
      category: 'Groceries',
      notes: 'Neighborhood supermarket UPI counter.',
    },
    {
      id: 'sample_cnt_client',
      ownerId: uid,
      name: 'Kiran Studio',
      upiId: 'kiranstudio@icici',
      type: 'person',
      category: 'Freelance',
      notes: 'UI design retainer payments.',
    },
  ];

  for (const c of contacts) {
    const { id, ...rest } = c;
    batch.set(doc(db, 'users', uid, 'contacts', id), {
      ...rest,
      createdAt: now,
      updatedAt: now,
    });
  }

  const transactions: Array<Omit<Transaction, 'createdAt' | 'updatedAt'>> = [
    {
      id: 'sample_txn_salary',
      ownerId: uid,
      title: 'Monthly salary credit',
      payeeName: 'Northstar Systems',
      payeeUpiId: '',
      contactId: '',
      direction: 'received',
      status: 'completed',
      amount: 75000,
      category: 'Salary & Income',
      paymentMethod: 'bank',
      upiRef: 'NEFT2612098821',
      date: offsetDaysIso(-12),
      dueDate: '',
      notes: 'December salary deposit.',
    },
    {
      id: 'sample_txn_rent',
      ownerId: uid,
      title: 'Apartment rent',
      payeeName: 'Arjun Mehta (Landlord)',
      payeeUpiId: 'arjunmehta@okaxis',
      contactId: 'sample_cnt_landlord',
      direction: 'sent',
      status: 'completed',
      amount: 18500,
      category: 'Rent & Housing',
      paymentMethod: 'upi',
      upiRef: '435281994021',
      date: offsetDaysIso(-10),
      dueDate: '',
      notes: 'December rent via UPI.',
    },
    {
      id: 'sample_txn_groceries',
      ownerId: uid,
      title: 'Weekly grocery run',
      payeeName: 'FreshMart Groceries',
      payeeUpiId: 'freshmart@ybl',
      contactId: 'sample_cnt_freshmart',
      direction: 'sent',
      status: 'completed',
      amount: 2480,
      category: 'Groceries',
      paymentMethod: 'upi',
      upiRef: '435910283711',
      date: offsetDaysIso(-3),
      dueDate: '',
      notes: 'Vegetables, dairy, and pantry essentials.',
    },
    {
      id: 'sample_txn_dinner_pending',
      ownerId: uid,
      title: 'Shared dinner split',
      payeeName: 'Priya Nair',
      payeeUpiId: 'priya.nair@okhdfcbank',
      contactId: 'sample_cnt_priya',
      direction: 'sent',
      status: 'pending',
      amount: 1250,
      category: 'Food & Dining',
      paymentMethod: 'upi',
      upiRef: '',
      date: offsetDaysIso(-2),
      dueDate: offsetDaysIso(3),
      notes: 'Pay back half of Friday dinner bill.',
    },
    {
      id: 'sample_txn_electricity',
      ownerId: uid,
      title: 'Electricity bill',
      payeeName: 'BESCOM Power',
      payeeUpiId: 'bescom.bills@sbi',
      contactId: '',
      direction: 'sent',
      status: 'pending',
      amount: 1840,
      category: 'Utilities & Bills',
      paymentMethod: 'upi',
      upiRef: '',
      date: todayIso(),
      dueDate: offsetDaysIso(-1),
      notes: 'Overdue monthly meter bill.',
    },
    {
      id: 'sample_txn_freelance_due',
      ownerId: uid,
      title: 'Design milestone invoice #14',
      payeeName: 'Kiran Studio',
      payeeUpiId: 'kiranstudio@icici',
      contactId: 'sample_cnt_client',
      direction: 'received',
      status: 'pending',
      amount: 14000,
      category: 'Freelance',
      paymentMethod: 'upi',
      upiRef: '',
      date: offsetDaysIso(-5),
      dueDate: offsetDaysIso(5),
      notes: 'Landing page handoff payment awaiting release.',
    },
  ];

  for (const t of transactions) {
    const { id, ...rest } = t;
    batch.set(doc(db, 'users', uid, 'transactions', id), {
      ...rest,
      createdAt: now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
