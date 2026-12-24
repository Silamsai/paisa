import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Download } from 'lucide-react';
import { EntryList, type EntryActions } from './EntryList';
import { entryTotals, newestFirst } from '../lib/entries';
import { exportTransactionsCsv, formatINR, formatMonth } from '../lib/upi';
import { CATEGORIES, type Transaction } from '../types/finance';

const FILTERS: Array<{ id: string; label: string; color: string; shows: (tx: Transaction) => boolean }> = [
  { id: 'all', label: 'All', color: '#1d4ed8', shows: () => true },
  {
    id: 'in',
    label: 'Money in',
    color: '#0f766e',
    shows: (tx) => tx.status === 'completed' && tx.direction === 'received',
  },
  {
    id: 'out',
    label: 'Money out',
    color: '#dc2626',
    shows: (tx) => tx.status === 'completed' && tx.direction === 'sent',
  },
  { id: 'pending', label: 'Pending', color: '#b45309', shows: (tx) => tx.status === 'pending' },
];

// A month always keeps its colour, and months next to each other look different
const MONTH_COLORS = [
  'linear-gradient(120deg, #1d4ed8, #0e7490)',
  'linear-gradient(120deg, #c2410c, #b45309)',
  'linear-gradient(120deg, #0f766e, #15803d)',
  'linear-gradient(120deg, #be185d, #9d174d)',
];

function MonthCard({ monthKey, items }: { monthKey: string; items: Transaction[] }) {
  const { sent, received } = entryTotals(items);
  const totals = [
    { label: 'In', amount: received, icon: ArrowDownLeft },
    { label: 'Out', amount: sent, icon: ArrowUpRight },
  ];
  return (
    <div
      className="p-4"
      style={{ background: MONTH_COLORS[Number(monthKey.slice(5)) % MONTH_COLORS.length], color: '#ffffff' }}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-bold">{formatMonth(monthKey)}</h2>
        <p className="text-xs font-medium">
          {items.length} {items.length === 1 ? 'entry' : 'entries'}
        </p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {totals.map(({ label, amount, icon: Icon }) => (
          <p
            key={label}
            className="min-w-0 px-3 py-2 rounded-2xl"
            style={{ background: 'rgb(0 0 0 / 0.18)' }}
          >
            <span className="flex items-center gap-1 text-xs font-medium">
              <Icon className="w-3.5 h-3.5" />
              {label}
            </span>
            <span className="block font-display text-lg font-bold tabular-nums break-words">
              {formatINR(amount)}
            </span>
          </p>
        ))}
      </div>
    </div>
  );
}

/** Every saved entry, one coloured card for each month. */
export function TransactionsView({ transactions, ...actions }: EntryActions & { transactions: Transaction[] }) {
  const [filterId, setFilterId] = useState('all');
  const [category, setCategory] = useState('all');

  const filtered = useMemo(() => {
    const shows = FILTERS.find((f) => f.id === filterId)?.shows ?? (() => true);
    return transactions
      .filter((tx) => shows(tx) && (category === 'all' || tx.category === category))
      .sort(newestFirst);
  }, [transactions, filterId, category]);

  // Already sorted by date, so months come out newest first
  const months = useMemo(() => {
    const byMonth = new Map<string, Transaction[]>();
    for (const tx of filtered) {
      const key = tx.date.slice(0, 7);
      const items = byMonth.get(key);
      if (items) items.push(tx);
      else byMonth.set(key, [tx]);
    }
    return Array.from(byMonth);
  }, [filtered]);

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div role="group" aria-label="Show" className="grid grid-cols-[2fr_3fr_3fr_3fr] gap-1.5">
        {FILTERS.map((filter) => {
          const active = filterId === filter.id;
          return (
            <button
              key={filter.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilterId(filter.id)}
              className="py-2.5 text-xs font-semibold rounded-2xl whitespace-nowrap bg-white border border-slate-200 text-slate-700"
              style={active ? { background: filter.color, borderColor: filter.color, color: '#ffffff' } : undefined}
            >
              {filter.label}
            </button>
          );
        })}
      </div>

      <div className="flex gap-2">
        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="flex-1 min-w-0 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="all">All categories</option>
          {CATEGORIES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => exportTransactionsCsv(filtered)}
          disabled={filtered.length === 0}
          className="px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 disabled:opacity-50 rounded-2xl whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      {months.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-900">
            {transactions.length === 0 ? 'Nothing saved yet' : 'Nothing here'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {transactions.length === 0
              ? 'Tap + to add money that came in or went out.'
              : 'No entries match what you picked above.'}
          </p>
          {transactions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setFilterId('all');
                setCategory('all');
              }}
              className="mt-4 px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 rounded-xl"
            >
              Show all
            </button>
          )}
        </div>
      )}

      {months.map(([key, items]) => (
        <section
          key={key}
          aria-label={formatMonth(key)}
          className="bg-white border border-slate-200 rounded-3xl overflow-hidden"
        >
          <MonthCard monthKey={key} items={items} />
          <EntryList entries={items} {...actions} />
        </section>
      ))}
    </div>
  );
}
