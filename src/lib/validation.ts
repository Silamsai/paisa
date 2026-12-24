import type {
  ContactType,
  PaymentMethod,
  TransactionDirection,
  TransactionStatus,
} from '../types/finance';

// Synced verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  idMax: 128,
  displayNameMax: 80,
  emailMax: 160,
  titleMax: 120,
  payeeNameMax: 80,
  upiIdMax: 100,
  categoryMax: 40,
  upiRefMax: 60,
  notesMax: 400,
  amountMax: 100000000,
} as const;

// The database rules need an amount above 0, so a reminder without one is stored as this
const NO_AMOUNT = 0.01;

export function toStoredAmount(amount: number): number {
  return amount === 0 ? NO_AMOUNT : Number(amount.toFixed(2));
}

/** Gives 0 for a reminder saved without an amount. */
export function fromStoredAmount(amount: number): number {
  return amount === NO_AMOUNT ? 0 : amount;
}

export const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function sanitizeText(value: string, maxLen: number): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

export function sanitizeUpiId(value: string): string {
  return value.trim().toLowerCase().slice(0, FIELD_LIMITS.upiIdMax);
}

export function isValidUpiId(value: string): boolean {
  const clean = value.trim();
  return clean === '' || UPI_ID_REGEX.test(clean);
}

export function isValidIsoDate(value: string): boolean {
  return ISO_DATE_REGEX.test(value.trim());
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateContactInput(input: {
  name: string;
  upiId: string;
  type: ContactType;
  category: string;
  notes: string;
}): ValidationResult {
  const name = sanitizeText(input.name, FIELD_LIMITS.payeeNameMax);
  const upiId = sanitizeUpiId(input.upiId);
  const category = sanitizeText(input.category, FIELD_LIMITS.categoryMax);

  if (!name) return { valid: false, error: 'Please enter a name for this person or place.' };
  if (upiId && !UPI_ID_REGEX.test(upiId)) {
    return { valid: false, error: 'UPI ID must look like name@bank (e.g. rohan@okaxis).' };
  }
  if (!category) return { valid: false, error: 'Please pick a category.' };
  if (input.notes.trim().length > FIELD_LIMITS.notesMax) {
    return { valid: false, error: `Notes must be ${FIELD_LIMITS.notesMax} characters or fewer.` };
  }
  return { valid: true };
}

export function validateTransactionInput(input: {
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
}): ValidationResult {
  const title = sanitizeText(input.title, FIELD_LIMITS.titleMax);
  const payeeName = sanitizeText(input.payeeName, FIELD_LIMITS.payeeNameMax);
  const payeeUpiId = sanitizeUpiId(input.payeeUpiId);
  const category = sanitizeText(input.category, FIELD_LIMITS.categoryMax);

  if (!title) return { valid: false, error: 'Please enter a short description.' };
  if (!payeeName) return { valid: false, error: 'Please enter who or where this money involves.' };
  if (payeeUpiId && !UPI_ID_REGEX.test(payeeUpiId)) {
    return { valid: false, error: 'UPI ID must look like name@bank (e.g. store@ybl).' };
  }
  if (input.contactId && !SAFE_ID_REGEX.test(input.contactId)) {
    return { valid: false, error: 'Invalid contact reference.' };
  }
  const noAmount = input.amount === 0 && input.status === 'pending';
  if (!noAmount && !(input.amount > NO_AMOUNT && input.amount <= FIELD_LIMITS.amountMax)) {
    return { valid: false, error: 'Please enter an amount, up to ₹10,00,00,000.' };
  }
  if (!category) return { valid: false, error: 'Please select a category.' };
  if (!isValidIsoDate(input.date)) {
    return { valid: false, error: 'Please choose a valid transaction date.' };
  }
  if (input.dueDate && !isValidIsoDate(input.dueDate)) {
    return { valid: false, error: 'Please choose a valid due date.' };
  }
  if (input.upiRef.trim().length > FIELD_LIMITS.upiRefMax) {
    return { valid: false, error: `UPI Ref must be ${FIELD_LIMITS.upiRefMax} characters or fewer.` };
  }
  if (input.notes.trim().length > FIELD_LIMITS.notesMax) {
    return { valid: false, error: `Notes must be ${FIELD_LIMITS.notesMax} characters or fewer.` };
  }
  return { valid: true };
}
