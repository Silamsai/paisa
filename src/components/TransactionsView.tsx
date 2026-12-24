import { memo, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, FileDown } from 'lucide-react';
import { EntryList, type EntryActions } from './EntryList';
import { entryTotals, newestFirst } from '../lib/entries';
import { useShowMore } from '../lib/showMore';
import { formatINR, formatMonth } from '../lib/upi';
import { CATEGORIES, type Transaction } from '../types/finance';

const FILTERS: Array<{ id: string; label: string; color: string; shows: (tx: Transaction) => boolean }> = [
  { id: 'all', label: 'All', color: 'var(--color-brand)', shows: () => true },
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

const SELECT =
  'min-w-0 px-3 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand';

// A month always keeps its colour, and months next to each other look different
const MONTH_COLORS = [
  'linear-gradient(120deg, #1d4ed8, #0e7490)',
  'linear-gradient(120deg, #c2410c, #b45309)',
  'linear-gradient(120deg, #0f766e, #15803d)',
  'linear-gradient(120deg, #be185d, #9d174d)',
];

const MonthCard = memo(function MonthCard({ monthKey, items }: { monthKey: string; items: Transaction[] }) {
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
});

/** Every saved entry, one card for each month. */
export function TransactionsView({
  transactions,
  onExportPdf,
  ...actions
}: EntryActions & {
  transactions: Transaction[];
  /** `filter` says in words what was picked. */
  onExportPdf: (entries: Transaction[], filter: string) => Promise<void>;
}) {
  const [exporting, setExporting] = useState(false);
  const [month, setMonth] = useState('all');
  const [filterId, setFilterId] = useState('all');
  const [category, setCategory] = useState('all');

  const filtered = useMemo(() => {
    const shows = FILTERS.find((f) => f.id === filterId)?.shows ?? (() => true);
    return transactions
      .filter((tx) => shows(tx) && (category === 'all' || tx.category === category) && (month === 'all' || tx.date.startsWith(month)))
      .sort(newestFirst);
  }, [transactions, filterId, category, month]);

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

  const { count, endRef } = useShowMore(filtered.length, 20, `${filterId}|${category}|${month}`);
  // The month cards still add up everything, only the rows below them come in parts
  const shownMonths = useMemo(() => {
    let left = count;
    const shown: Array<{ key: string; items: Transaction[]; rows: Transaction[] }> = [];
    for (const [key, items] of months) {
      if (left <= 0) break;
      shown.push({ key, items, rows: items.slice(0, left) });
      left -= items.length;
    }
    return shown;
  }, [months, count]);

  const allMonths = useMemo(
    () => Array.from(new Set(transactions.map((tx) => tx.date.slice(0, 7)))).sort().reverse(),
    [transactions],
  );

  const handleExport = async () => {
    setExporting(true);
    const filter = [
      FILTERS.find((f) => f.id === filterId && f.id !== 'all')?.label ?? 'All entries',
      category !== 'all' && category,
      month !== 'all' && formatMonth(month),
    ];
    try {
      await onExportPdf(filtered, filter.filter(Boolean).join(', '));
    } finally {
      setExporting(false);
    }
  };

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
              className="py-2.5 text-xs font-semibold rounded-2xl whitespace-nowrap bg-white border border-neutral-200 text-neutral-700"
              style={active ? { background: filter.color, borderColor: filter.color, color: filter.id === 'all' ? 'var(--color-on-brand)' : '#ffffff' } : undefined}
            >
              {filter.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <select
          aria-label="Filter by month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className={SELECT}
        >
          <option value="all">All months</option>
          {allMonths.map((key) => (
            <option key={key} value={key}>
              {/* "Nov 2026", the full name does not fit on a phone */}
              {formatMonth(key).replace(/^(\w{3})\w*/, '$1')}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className={SELECT}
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
          onClick={handleExport}
          disabled={filtered.length === 0 || exporting}
          className="col-span-2 py-3 inline-flex items-center justify-center gap-2 text-sm font-semibold text-brand bg-brand-soft disabled:opacity-50 rounded-2xl"
        >
          <FileDown className="w-4 h-4" />
          {exporting ? 'Making your PDF...' : 'Export PDF'}
        </button>
      </div>

      {months.length === 0 && (
        <div className="bg-white border border-neutral-200 rounded-3xl p-10 text-center">
          <p className="text-sm font-semibold text-neutral-900">
            {transactions.length === 0 ? 'Nothing saved yet' : 'Nothing here'}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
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
                setMonth('all');
              }}
              className="mt-4 px-4 py-2 text-xs font-semibold text-brand bg-brand-soft rounded-xl"
            >
              Show all
            </button>
          )}
        </div>
      )}

      {shownMonths.map(({ key, items, rows }) => (
        <section
          key={key}
          aria-label={formatMonth(key)}
          className="bg-white border border-neutral-200 rounded-3xl overflow-hidden"
        >
          <MonthCard monthKey={key} items={items} />
          <EntryList entries={rows} {...actions} />
        </section>
      ))}
      <div ref={endRef} />
    </div>
  );
}
