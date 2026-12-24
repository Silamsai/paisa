import { Timestamp } from 'firebase/firestore';

export type TransactionDirection = 'sent' | 'received';
export type TransactionStatus = 'completed' | 'pending';
export type PaymentMethod = 'upi' | 'bank' | 'card' | 'cash';
export type ContactType = 'person' | 'merchant' | 'bill' | 'family';

export type NavTab = 'overview' | 'search' | 'transactions' | 'pending' | 'contacts' | 'account' | 'settings' | 'limit' | 'emi' | 'repeat' | 'cards' | 'debts' | 'calculator' | 'chat' | 'notes';

export interface UserProfile {
  ownerId: string;
  displayName: string;
  email: string;
  monthlyBudget: number;
  defaultUpiId: string;
  occupation?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Contact {
  id: string;
  ownerId: string;
  name: string;
  upiId: string;
  type: ContactType;
  category: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Transaction {
  id: string;
  ownerId: string;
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
  date: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD or ''
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Rent & Housing',
  'Utilities & Bills',
  'Travel & Fuel',
  'Shopping',
  'Health & Medical',
  'Family & Friends',
  'Salary & Income',
  'Freelance',
  'Repayment',
  'Subscriptions',
  'EMI',
  'Debt',
  'Other',
] as const;

export const CONTACT_TYPE_LABELS: Record<ContactType, string> = {
  person: 'Person',
  merchant: 'Merchant',
  bill: 'Bill / Utility',
  family: 'Family',
};
