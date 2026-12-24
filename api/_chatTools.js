/**
 * What the AI can fill in for the person. It only prepares them: src/lib/aiActions.ts checks each
 * one, and the app saves it after the person says yes.
 */
const CATEGORIES = [
  'Food & Dining', 'Groceries', 'Rent & Housing', 'Utilities & Bills', 'Travel & Fuel', 'Shopping',
  'Health & Medical', 'Family & Friends', 'Salary & Income', 'Freelance', 'Repayment', 'Subscriptions', 'Other',
];
const PAGES = [
  'overview', 'search', 'transactions', 'pending', 'notes', 'contacts', 'account', 'settings', 'limit', 'emi', 'repeat',
  'cards', 'debts', 'calculator',
];

const text = (description) => ({ type: 'string', description });
const number = (description) => ({ type: 'number', description });
const pick = (options, description) => ({ type: 'string', enum: options, ...(description && { description }) });
const day = (description) => text(`${description}, YYYY-MM-DD`);

const tool = (name, description, properties, optional = []) => ({
  type: 'function',
  function: {
    name,
    description,
    parameters: {
      type: 'object',
      properties,
      required: Object.keys(properties).filter((key) => !optional.includes(key)),
    },
  },
});

export const TOOLS = [
  tool(
    'add_emi',
    'A phone or shopping EMI, or a bank loan',
    {
      kind: pick(['emi', 'loan']),
      bank: text('Bank or app it is from'),
      what: text('What it is for, like Phone'),
      loan: number('Total amount taken'),
      amount: number('Paid every month'),
      count: number('Months in all'),
      paid: number('Months already paid, 0 if none'),
      nextDate: day('Next payment'),
    },
    ['what'],
  ),
  tool(
    'add_card',
    'A credit card. Never ask for the card number, CVV or PIN',
    {
      bank: text('Bank name only'),
      label: text('Card name, like Millennia'),
      limit: number('Credit limit'),
      owed: number('Owed on it now, 0 if nothing'),
      payDate: day('Next bill payment'),
    },
    ['label', 'limit'],
  ),
  tool(
    'add_entry',
    'Money that already came in or went out',
    {
      direction: pick(['in', 'out']),
      who: text('Person, shop or place'),
      amount: number('Rupees'),
      category: pick(CATEGORIES),
      date: day('When. Today if not said'),
      method: pick(['upi', 'bank', 'card', 'cash'], 'upi if not said'),
      card: text('Which credit card was used'),
      note: text('Extra words'),
    },
    ['card', 'note', 'method'],
  ),
  tool(
    'add_reminder',
    'Money to send or that will come later',
    {
      direction: pick(['in', 'out']),
      who: text('Person, shop or bill'),
      amount: number('Rupees'),
      date: day('When to remind'),
      note: text('Extra words'),
    },
    ['amount', 'note'],
  ),
  tool(
    'add_note',
    'A note, or a reminder that is not about money',
    { title: text('Short title'), text: text('The note'), remindOn: day('When to remind') },
    ['text', 'remindOn'],
  ),
  tool(
    'add_debt',
    'Money borrowed from or lent to a person',
    {
      direction: pick(['i_owe', 'they_owe']),
      name: text('Person'),
      amount: number('Rupees'),
      date: day('When it is given back'),
      note: text('Extra words'),
      movedNow: { type: 'boolean', description: 'True only if the money was handed over today' },
    },
    ['date', 'note', 'movedNow'],
  ),
  tool('add_person', 'Save a person or shop', { name: text('Name'), upiId: text('Like name@bank') }, ['upiId']),
  tool('set_limit', 'Monthly spending limit', { amount: number('Rupees, 0 turns it off') }),
  tool('pay_emi', "Mark the next payment of a saved EMI or loan as paid today", { name: text('Its bank or what it is for') }),
  tool(
    'finish_reminder',
    'Mark a saved money reminder or debt as fully done today',
    { name: text('Person or bill'), amount: number('Only if it was saved without an amount') },
    ['amount'],
  ),
  tool('open_page', 'Open a page of the app', { page: pick(PAGES) }),
];

const RESULTS = {
  waiting: 'Shown to the person. Not saved yet.',
  saved: 'The person said yes. Saved.',
  cancelled: 'Not saved.',
  problem: 'Not shown, because something was missing or wrong. The person was asked about it.',
};

export const isAction = (action) =>
  TOOLS.some((t) => t.function.name === action?.name) &&
  typeof action.args === 'object' &&
  action.args !== null &&
  JSON.stringify(action.args).length <= 4000 &&
  action.status in RESULTS;

/** One message from the app as the AI knows it: what it filled in comes with what happened to it. */
export function toModelMessages({ role, content, actions = [] }, index) {
  if (actions.length === 0) return [{ role, content }];
  const id = (place) => `call_${index}_${place}`;
  return [
    {
      role,
      content,
      tool_calls: actions.map(({ name, args }, place) => ({
        id: id(place),
        type: 'function',
        function: { name, arguments: JSON.stringify(args) },
      })),
    },
    ...actions.map(({ status }, place) => ({ role: 'tool', tool_call_id: id(place), content: RESULTS[status] })),
  ];
}

export const readActions = (calls = []) =>
  calls.slice(0, 8).map(({ function: { name, arguments: args } }) => ({ name, args: JSON.parse(args || '{}') }));
