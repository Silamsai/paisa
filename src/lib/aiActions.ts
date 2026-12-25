import { findBank } from './banks';
import { cardName, type CardInput, type CreditCard } from './cards';
import type { DebtInput } from './debts';
import { addMonths, emiTotals, type Emi, type EmiInput } from './emi';
import { matchesSearch } from './entries';
import type { ContactInput, TransactionInput } from './firestoreService';
import { NOTE_MAX, type NoteInput } from './notes';
import { formatDisplayDate, formatINR, todayIso } from './upi';
import { FIELD_LIMITS, isValidUpiId } from './validation';
import { CATEGORIES, type NavTab, type PaymentMethod, type Transaction } from '../types/finance';

/** Something the AI filled in. Its names and details are listed in api/_chatTools.js. */
export interface AiAction {
  name: string;
  args: Record<string, unknown>;
}

/** What the person sees before saying yes. */
export interface ActionCard {
  title: string;
  rows: Array<[label: string, value: string]>;
}

export type CheckedAction =
  | (ActionCard & { save: () => Promise<void> })
  | { open: NavTab }
  /** Asks the person for what is missing or wrong. */
  | { problem: string };

/** The saved things an action can be about. */
export interface ActionData {
  emis: Emi[];
  cards: CreditCard[];
  transactions: Transaction[];
}

export interface ActionSavers {
  saveEmi: (input: EmiInput) => Promise<void>;
  saveCard: (input: CardInput) => Promise<void>;
  saveEntry: (input: TransactionInput) => Promise<void>;
  saveNote: (input: NoteInput) => Promise<void>;
  saveDebt: (input: DebtInput) => Promise<void>;
  savePerson: (input: ContactInput) => Promise<void>;
  saveLimit: (amount: number) => Promise<void>;
  payEmi: (emi: Emi) => Promise<void>;
  finish: (reminder: Transaction, addedAmount: number) => Promise<void>;
}

const PAGES: NavTab[] = [
  'overview', 'search', 'transactions', 'pending', 'notes', 'contacts', 'account', 'settings', 'limit', 'emi', 'repeat', 'cards', 'debts', 'calculator',
];
const METHODS: Record<PaymentMethod, string> = { upi: 'UPI', bank: 'Bank', card: 'Card', cash: 'Cash' };

/** Stops the check with a question for the person. */
class Problem extends Error {}
const ask = (question: string): never => {
  throw new Problem(question);
};

const readText = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) : '';

/** Null when it isn't an amount from 0 up to the most Paisa can save. */
function readMoney(value: unknown): number | null {
  const amount = typeof value === 'string' && value.trim() ? Number(value.replace(/[₹,\s]/g, '')) : value;
  if (typeof amount !== 'number' || !(amount >= 0 && amount <= FIELD_LIMITS.amountMax)) return null;
  return Math.round(amount * 100) / 100;
}

/** '' when it isn't a real date. */
function readDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : '';
}

/** The only saved thing with that name, or a question when it isn't clear which one. */
function findOne<T>(items: T[], name: string, words: (item: T) => string, what: string): T {
  const found = name ? items.filter((item) => matchesSearch(words(item), name)) : [];
  if (found.length === 0) ask(`I couldn't find ${what}${name ? ` called "${name}"` : ''}. What is its name in Paisa?`);
  if (found.length > 1) {
    ask(`I found ${found.length}: ${found.slice(0, 4).map(words).join(', ')}. Please do this one on its page, so the right one is picked.`);
  }
  return found[0];
}

function check({ name, args }: AiAction, { emis, cards, transactions }: ActionData, savers: ActionSavers): CheckedAction {
  const today = todayIso();
  const need = (value: unknown, question: string) => readMoney(value) || ask(question);
  const who = (value: unknown, question: string) => readText(value, FIELD_LIMITS.payeeNameMax) || ask(question);
  const note = readText(args.note, FIELD_LIMITS.notesMax);
  const noteRow: ActionCard['rows'] = note ? [['Note', note]] : [];

  switch (name) {
    case 'add_emi': {
      const kind = args.kind === 'loan' ? 'loan' : 'emi';
      const bank = findBank(who(args.bank, 'Which bank or app is it from?'));
      const loan = need(args.loan, 'How much did you take in all?');
      const amount = need(args.amount, 'How much do you pay every month?');
      const count = Math.floor(Number(args.count));
      if (!(count >= 1 && count <= 600)) ask('For how many months is it?');
      const paid = Math.floor(Number(args.paid));
      if (!(paid >= 0 && paid < count)) ask(`How many of the ${count} payments are already paid?`);
      const nextDate = readDate(args.nextDate) || ask('When is the next payment?');
      const input: EmiInput = {
        kind,
        what: readText(args.what, 40),
        name: bank,
        loan,
        amount,
        count,
        paid,
        firstDate: addMonths(nextDate, -paid),
      };
      return {
        title: kind === 'loan' ? 'Add loan' : 'Add EMI',
        rows: [
          ['From', bank],
          ...(input.what ? ([['For', input.what]] as ActionCard['rows']) : []),
          ['You took', formatINR(loan)],
          ['Every month', formatINR(amount)],
          ['Paid', `${paid} of ${count} months`],
          ['Next payment', formatDisplayDate(emiTotals(input).nextDate)],
          ['Still to pay', formatINR(emiTotals(input).left)],
        ],
        save: () => savers.saveEmi(input),
      };
    }

    case 'add_card': {
      const bank = findBank(who(args.bank, 'Which bank is the card from?'));
      const label = readText(args.label, 40);
      const limit = readMoney(args.limit) ?? 0;
      const owed = readMoney(args.owed) ?? ask('How much do you owe on the card now? Say 0 if nothing.');
      const payDate = readDate(args.payDate) || ask('When is the next bill to be paid?');
      return {
        title: 'Add credit card',
        rows: [
          ['Card', cardName({ bank, label })],
          ['Limit', limit ? formatINR(limit) : 'Not set'],
          ['You owe now', formatINR(owed)],
          ['Pay by', formatDisplayDate(payDate)],
        ],
        save: () =>
          savers.saveCard({ bank, label, limit, opening: owed, paid: 0, firstDue: payDate, billsDone: 0, clearSince: owed > 0 ? '' : today }),
      };
    }

    case 'add_entry':
    case 'add_reminder': {
      const later = name === 'add_reminder';
      if (args.direction !== 'in' && args.direction !== 'out') ask('Is this money coming in or going out?');
      const incoming = args.direction === 'in';
      const person = who(args.who, incoming ? 'Who is the money from?' : 'Who is the money for?');
      const amount = later ? (readMoney(args.amount) ?? 0) : need(args.amount, 'How much is it?');
      const date = readDate(args.date) || ask(later ? 'On which day should I remind you?' : 'On which day was it?');
      if (!later && date > today) ask('That day has not come yet. Should I make it a reminder instead?');
      const category = CATEGORIES.find((c) => c === args.category) ?? 'Other';
      const method = (Object.keys(METHODS) as PaymentMethod[]).find((m) => m === args.method) ?? 'upi';
      const cardWords = readText(args.card, 80);
      const usesCard = !later && method === 'card' && cards.length > 0;
      // A debit card isn't saved in Paisa, so the question allows for that
      if (usesCard && !cardWords && cards.length > 1) ask('Which credit card did you use? If it was a debit card, say bank.');
      const card = usesCard ? (cardWords ? findOne(cards, cardWords, cardName, 'a credit card') : cards[0]) : null;
      return {
        title: later ? 'Add reminder' : incoming ? 'Add money in' : 'Add money out',
        rows: [
          [incoming ? 'From' : 'To', person],
          ['Amount', amount ? formatINR(amount) : 'Not set'],
          [later ? 'Remind on' : 'Date', formatDisplayDate(date)],
          ...(later ? [] : ([['Category', category], ['Paid with', card ? cardName(card) : METHODS[method]]] as ActionCard['rows'])),
          ...noteRow,
        ],
        save: () =>
          savers.saveEntry({
            title: person,
            payeeName: person,
            payeeUpiId: '',
            contactId: card?.id ?? '',
            direction: incoming ? 'received' : 'sent',
            status: later ? 'pending' : 'completed',
            amount,
            category: later ? 'Other' : category,
            paymentMethod: later ? 'upi' : method,
            upiRef: '',
            date: later ? today : date,
            dueDate: later ? date : '',
            notes: note,
          }),
      };
    }

    case 'add_note': {
      const text = typeof args.text === 'string' ? args.text.trim().slice(0, NOTE_MAX) : '';
      const title = readText(args.title, FIELD_LIMITS.payeeNameMax) || readText(text, 40) || ask('What should the note say?');
      const remindOn = readDate(args.remindOn);
      if (args.remindOn && !remindOn) ask('On which day should I remind you?');
      return {
        title: remindOn ? 'Add note with reminder' : 'Add note',
        rows: [
          ['Title', title],
          ...(text && text !== title ? ([['Note', text]] as ActionCard['rows']) : []),
          ...(remindOn ? ([['Remind on', formatDisplayDate(remindOn)]] as ActionCard['rows']) : []),
        ],
        save: () => savers.saveNote({ title, text: text === title ? '' : text, remindOn }),
      };
    }

    case 'add_debt': {
      if (args.direction !== 'i_owe' && args.direction !== 'they_owe') ask('Do you owe this money, or do they owe you?');
      const iOwe = args.direction === 'i_owe';
      const person = who(args.name, 'Who is it with?');
      const amount = need(args.amount, 'How much is it?');
      const dueDate = readDate(args.date);
      const movedNow = args.movedNow === true;
      return {
        title: iOwe ? 'Add money you owe' : 'Add money owed to you',
        rows: [
          [iOwe ? 'You owe' : 'Owed by', person],
          ['Amount', formatINR(amount)],
          ['Give back by', dueDate ? formatDisplayDate(dueDate) : 'No date'],
          ...(movedNow ? ([['Also saved', iOwe ? 'Money in today' : 'Money out today']] as ActionCard['rows']) : []),
          ...noteRow,
        ],
        save: () => savers.saveDebt({ direction: iOwe ? 'sent' : 'received', name: person, amount, paid: 0, dueDate, note, movedNow }),
      };
    }

    case 'add_person': {
      const person = who(args.name, 'What is the name?');
      const upiId = readText(args.upiId, FIELD_LIMITS.upiIdMax).toLowerCase();
      if (!isValidUpiId(upiId)) ask('That UPI ID looks wrong. It should be like name@bank. What is it?');
      return {
        title: 'Add person',
        rows: [['Name', person], ...(upiId ? ([['UPI ID', upiId]] as ActionCard['rows']) : [])],
        save: () => savers.savePerson({ name: person, upiId, type: 'person', category: 'Other', notes: '' }),
      };
    }

    case 'set_limit': {
      const amount = readMoney(args.amount) ?? ask('What should the monthly limit be?');
      return {
        title: amount > 0 ? 'Set monthly limit' : 'Turn off monthly limit',
        rows: amount > 0 ? [['Limit', formatINR(amount)]] : [],
        save: () => savers.saveLimit(amount),
      };
    }

    case 'pay_emi': {
      const running = emis.filter((emi) => !emiTotals(emi).finished);
      const emi = findOne(running, readText(args.name, 80), (e) => [e.name, e.what].filter(Boolean).join(' '), 'an EMI or loan');
      return {
        title: 'Mark EMI as paid',
        rows: [
          ['To', [emi.name, emi.what].filter(Boolean).join(' · ')],
          ['Payment', `${emi.paid + 1} of ${emi.count}`],
          ['Added to Money out', formatINR(emi.amount)],
        ],
        save: () => savers.payEmi(emi),
      };
    }

    case 'finish_reminder': {
      const pending = transactions.filter((t) => t.status === 'pending');
      const words = (t: Transaction) => (t.title === t.payeeName ? t.payeeName : `${t.payeeName} ${t.title}`);
      const reminder = findOne(pending, readText(args.name, 80), words, 'a reminder');
      const added = reminder.amount > 0 ? 0 : need(args.amount, `How much was it for ${reminder.payeeName}?`);
      return {
        title: 'Mark as done',
        rows: [
          [reminder.direction === 'sent' ? 'Sent to' : 'Got from', reminder.payeeName],
          ['Amount', formatINR(reminder.amount || added)],
        ],
        save: () => savers.finish(reminder, added),
      };
    }

    case 'open_page':
      return { open: PAGES.find((page) => page === args.page) ?? ask('Which page should I open?') };

    default:
      return ask("I can't do that yet.");
  }
}

/** Makes sure what the AI filled in can be saved. Nothing is saved until `save` is called. */
export function checkAction(action: AiAction, data: ActionData, savers: ActionSavers): CheckedAction {
  try {
    return check(action, data, savers);
  } catch (error) {
    if (error instanceof Problem) return { problem: error.message };
    throw error;
  }
}
