import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { BankLogo } from './BankPicker';
import { PersonAvatar } from './PersonAvatar';
import { cardTotals, type CreditCard } from '../lib/cards';
import { addMonths, emiTotals, type Emi } from '../lib/emi';
import { paymentsIn, sumOf, type Owed, type OwedKind } from '../lib/owed';
import { currentMonthKey, formatDisplayDate, formatINR, formatMonth, todayIso } from '../lib/upi';
import type { NavTab, Transaction } from '../types/finance';

const FILTERS: Array<{ id: 'all' | OwedKind; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'emi', label: 'EMI' },
  { id: 'loan', label: 'Loans' },
  { id: 'card', label: 'Credit cards' },
  { id: 'debt', label: 'Debts' },
];

const EMPTY: Record<OwedKind, { text: string; button: string; tab: NavTab }> = {
  emi: { text: 'No EMIs to pay.', button: 'Add an EMI', tab: 'emi' },
  loan: { text: 'No loans to pay.', button: 'Add a loan', tab: 'emi' },
  card: { text: 'Nothing to pay on cards.', button: 'Credit cards', tab: 'cards' },
  debt: { text: 'You owe no one.', button: 'Add a debt', tab: 'debts' },
};

interface OwedCardProps {
  owed: Owed[];
  emis: Emi[];
  cards: CreditCard[];
  transactions: Transaction[];
  /** Shown instead of amounts when the user hides them. */
  hiddenText: string | null;
  onNavigate: (tab: NavTab) => void;
}

/** What must be paid back, by kind and by calendar month. */
export function OwedCard({ owed, emis, cards, transactions, hiddenText, onNavigate }: OwedCardProps) {
  const [filter, setFilter] = useState<'all' | OwedKind>('all');
  const thisMonth = currentMonthKey();
  const [month, setMonth] = useState(thisMonth);
  const today = todayIso();
  const show = (amount: number) => hiddenText ?? formatINR(amount);

  const items = owed.filter((item) => filter === 'all' || item.kind === filter);
  const rows = items.flatMap((item) => {
    const payments = paymentsIn(item, month, thisMonth);
    return payments.length > 0 ? [{ item, date: payments[0].date, amount: sumOf(payments, (p) => p.amount) }] : [];
  });
  const left = sumOf(items, (item) => item.left);

  let facts: Array<[string, number]> = [['Left to pay in all', left]];
  if (filter === 'emi' || filter === 'loan') {
    const running = emis.filter((emi) => emi.kind === filter && !emiTotals(emi).finished);
    facts = [
      ['You took', sumOf(running, (emi) => emi.loan)],
      ['Paid so far', sumOf(running, (emi) => emi.amount * emi.paid)],
      ['Left to pay', left],
    ];
  } else if (filter === 'card') {
    facts = [
      ['Card limit', sumOf(cards, (card) => card.limit)],
      ['You owe', left],
      ['Free to use', sumOf(cards, (card) => cardTotals(card, transactions).available ?? 0)],
    ];
  }

  return (
    <section aria-label="To pay back" className="bg-white border border-neutral-200 rounded-3xl p-4 sm:p-5">
      <h2 className="px-1 font-display text-base font-semibold text-neutral-900">To pay back</h2>
      <div className="mt-3 -mx-4 px-4 flex gap-1.5 overflow-x-auto no-scrollbar">
        {FILTERS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 text-neutral-600 bg-neutral-100"
            style={filter === id ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
          >
            {label}
          </button>
        ))}
      </div>

      <dl className={`mt-3 grid gap-2 ${facts.length > 1 ? 'grid-cols-3' : 'grid-cols-1'}`}>
        {facts.map(([label, amount]) => (
          <div key={label} className="min-w-0 px-3 py-2.5 rounded-xl bg-brand-soft">
            <dt className="text-[11px] text-neutral-600">{label}</dt>
            <dd
              className={`font-display font-bold text-brand tabular-nums break-words ${facts.length > 1 ? 'text-sm' : 'text-xl'}`}
            >
              {show(amount)}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMonth(addMonths(`${month}-01`, -1).slice(0, 7))}
          disabled={month <= thisMonth}
          aria-label="Earlier month"
          className="w-10 h-10 flex items-center justify-center rounded-xl text-neutral-600 bg-neutral-100 disabled:opacity-40"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <p className="text-center" role="status">
          <span className="block text-sm font-semibold text-neutral-900">{formatMonth(month)}</span>
          <span className="block text-xs text-neutral-600 tabular-nums">
            {show(sumOf(rows, (row) => row.amount))} to pay
          </span>
        </p>
        <button
          type="button"
          onClick={() => setMonth(addMonths(`${month}-01`, 1).slice(0, 7))}
          aria-label="Later month"
          className="w-10 h-10 flex items-center justify-center rounded-xl text-neutral-600 bg-neutral-100"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {rows.length > 0 && (
        <ul className="mt-2 divide-y divide-neutral-100">
          {rows.map(({ item, date, amount }) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onNavigate(item.tab)}
                className="w-full py-3 flex items-center gap-3 text-left"
              >
                {item.kind === 'debt' ? <PersonAvatar name={item.name} /> : <BankLogo name={cards.find((c) => `card-${c.id}` === item.id)?.bank ?? item.name} />}
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold text-neutral-900 truncate">{item.name}</span>
                  <span className="block text-xs text-neutral-500 truncate">{item.detail}</span>
                </span>
                <span className="text-right shrink-0">
                  <span className="block text-sm font-bold text-neutral-900 tabular-nums">{show(amount)}</span>
                  <span className={`block text-xs ${date < today ? 'text-red-700' : 'text-neutral-500'}`}>
                    {date < today ? 'Late, ' : ''}
                    {formatDisplayDate(date)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {items.length === 0 && filter !== 'all' && (
        <p className="mt-3 text-center text-xs text-neutral-500">
          {EMPTY[filter].text}{' '}
          <button
            type="button"
            onClick={() => onNavigate(EMPTY[filter].tab)}
            className="px-1 font-semibold text-brand"
          >
            {EMPTY[filter].button}
          </button>
        </p>
      )}
    </section>
  );
}
