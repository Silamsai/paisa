import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Eye,
  EyeOff,
  type LucideIcon,
  Wallet,
} from 'lucide-react';
import { CategoryIcon } from './CategoryIcon';
import { PayAppsCard } from './PayAppsCard';
import type { PayApp } from '../lib/payApps';
import { emiTotals, type Emi } from '../lib/emi';
import { currentMonthKey, formatDisplayDate, formatINR, todayIso } from '../lib/upi';
import { HOME_BOXES, type HomeBox } from '../lib/settings';
import type { NavTab, Transaction } from '../types/finance';

interface OverviewViewProps {
  transactions: Transaction[];
  payingWith: string | null;
  onOpenPayApp: (app: PayApp) => void;
  onEnterDetails: () => void;
  monthlyLimit: number;
  emis: Emi[];
  hiddenBoxes: HomeBox[];
  onToggleBox: (box: HomeBox) => void;
  spentThisMonth: number;
  loading: boolean;
  onNavigate: (tab: NavTab) => void;
  onOpenNewTransaction: (defaults?: Partial<Transaction>) => void;
  onSeedSampleData: () => Promise<void>;
}

type Period = 'month' | 'last' | 'all';

const PERIODS: Array<{ id: Period; label: string }> = [
  { id: 'month', label: 'This month' },
  { id: 'last', label: 'Last month' },
  { id: 'all', label: 'Overall' },
];

// White text stays readable on every shade used here, in light and dark mode
const GRADIENTS = {
  in: 'linear-gradient(120deg, #0f766e, #15803d)',
  out: 'linear-gradient(120deg, #dc2626, #db2777)',
  balance: 'linear-gradient(120deg, #1d4ed8, #0e7490)',
};

const STARS = '₹ *****';

function lastMonthKey(): string {
  const now = new Date();
  const dt = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

function MoneyCard({
  label,
  amount,
  note,
  background,
  icon: Icon,
  hidden,
  onToggle,
}: {
  label: string;
  amount: number;
  note: string;
  background: string;
  icon: LucideIcon;
  hidden: boolean;
  onToggle: () => void;
}) {
  const EyeIcon = hidden ? EyeOff : Eye;
  return (
    <div
      className="relative overflow-hidden rounded-3xl px-5 py-4 sm:py-6"
      style={{ background, color: '#ffffff' }}
    >
      <Icon
        aria-hidden="true"
        className="absolute right-10 top-1/2 -translate-y-1/2 w-24 h-24 opacity-20"
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={`${hidden ? 'Show' : 'Hide'} ${label}`}
        className="absolute right-2 top-2 w-11 h-11 flex items-center justify-center rounded-full"
      >
        <EyeIcon className="w-5 h-5" />
      </button>
      <p className="text-sm font-medium">{label}</p>
      <p className="mt-0.5 font-display text-3xl font-bold tabular-nums break-words">
        {hidden ? STARS : formatINR(amount)}
      </p>
      <p className="mt-0.5 text-xs">{note}</p>
    </div>
  );
}

export function OverviewView({
  transactions,
  payingWith,
  onOpenPayApp,
  onEnterDetails,
  monthlyLimit,
  emis,
  hiddenBoxes,
  onToggleBox,
  spentThisMonth,
  loading,
  onNavigate,
  onOpenNewTransaction,
  onSeedSampleData,
}: OverviewViewProps) {
  const [period, setPeriod] = useState<Period>('month');
  const [seeding, setSeeding] = useState(false);

  const monthKey = currentMonthKey();
  const today = todayIso();

  const dues = useMemo(() => {
    const totals = { owe: 0, oweCount: 0, late: 0, owed: 0, owedCount: 0 };
    for (const tx of transactions) {
      if (tx.status !== 'pending') continue;
      if (tx.direction === 'sent') {
        totals.owe += tx.amount;
        totals.oweCount += 1;
        if (tx.dueDate && tx.dueDate < today) totals.late += 1;
      } else {
        totals.owed += tx.amount;
        totals.owedCount += 1;
      }
    }
    return totals;
  }, [transactions, today]);

  const report = useMemo(() => {
    const prefix = period === 'month' ? monthKey : period === 'last' ? lastMonthKey() : '';
    const totals = { moneyIn: 0, inCount: 0, moneyOut: 0, outCount: 0 };
    const byCategory = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.status !== 'completed' || !tx.date.startsWith(prefix)) continue;
      if (tx.direction === 'received') {
        totals.moneyIn += tx.amount;
        totals.inCount += 1;
      } else {
        totals.moneyOut += tx.amount;
        totals.outCount += 1;
        byCategory.set(tx.category, (byCategory.get(tx.category) || 0) + tx.amount);
      }
    }
    return {
      ...totals,
      balance: totals.moneyIn - totals.moneyOut,
      categories: Array.from(byCategory, ([category, amount]) => ({
        category,
        amount,
        share: Math.round((amount / totals.moneyOut) * 100),
      }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 5),
    };
  }, [transactions, period, monthKey]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedSampleData();
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-3 animate-pulse">
        {[1, 2, 3].map((k) => (
          <div key={k} className="h-28 bg-white border border-slate-200 rounded-3xl" />
        ))}
      </div>
    );
  }

  const entries = (count: number) => `${count} ${count === 1 ? 'entry' : 'entries'}`;

  let outNote = entries(report.outCount);
  if (period === 'month' && monthlyLimit > 0 && !hiddenBoxes.includes('out')) {
    const left = monthlyLimit - report.moneyOut;
    outNote = left >= 0 ? `${formatINR(left)} left of your limit` : `${formatINR(-left)} over your limit`;
  }

  const runningEmis = emis
    .map((emi) => ({ ...emi, ...emiTotals(emi) }))
    .filter((emi) => !emi.finished)
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  const limitUsed = monthlyLimit > 0 ? spentThisMonth / monthlyLimit : 0;

  const box = (id: HomeBox) => ({ hidden: hiddenBoxes.includes(id), onToggle: () => onToggleBox(id) });
  const allHidden = hiddenBoxes.length === HOME_BOXES.length;
  // Reminders can be saved without an amount
  const dueText = (amount: number, count: number) => {
    if (allHidden) return STARS;
    return amount > 0 || count === 0 ? formatINR(amount) : `${count} ${count === 1 ? 'reminder' : 'reminders'}`;
  };

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-4">
      <div className="grid grid-cols-3 p-1 bg-white border border-slate-200 rounded-2xl">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={period === p.id}
            onClick={() => setPeriod(p.id)}
            className="py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap text-slate-600"
            style={period === p.id ? { background: '#1d4ed8', color: '#ffffff' } : undefined}
          >
            {p.label}
          </button>
        ))}
      </div>

      <section aria-label="Report" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <MoneyCard
          label="Money in"
          amount={report.moneyIn}
          note={entries(report.inCount)}
          background={GRADIENTS.in}
          icon={ArrowDownLeft}
          {...box('in')}
        />
        <MoneyCard
          label="Money out"
          amount={report.moneyOut}
          note={outNote}
          background={GRADIENTS.out}
          icon={ArrowUpRight}
          {...box('out')}
        />
        <MoneyCard
          label="Balance"
          amount={report.balance}
          note={report.balance >= 0 ? 'What you have left' : 'More went out than came in'}
          background={GRADIENTS.balance}
          icon={Wallet}
          {...box('balance')}
        />
      </section>

      {limitUsed >= 0.8 && (
        <button
          type="button"
          onClick={() => onNavigate('limit')}
          className={`p-4 rounded-2xl text-left text-sm font-semibold ${
            limitUsed > 1 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'
          }`}
        >
          {limitUsed > 1
            ? "You crossed this month's spending limit."
            : `You used ${Math.floor(limitUsed * 100)}% of this month's limit.`}
        </button>
      )}

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onOpenNewTransaction({ direction: 'received' })}
          className="py-3.5 inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-2xl bg-blue-50 text-blue-700 active:scale-[0.98] transition-transform"
        >
          <ArrowDownLeft className="w-5 h-5" />
          Add money in
        </button>
        <button
          type="button"
          onClick={() => onOpenNewTransaction({ direction: 'sent' })}
          className="py-3.5 inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-2xl bg-blue-50 text-blue-700 active:scale-[0.98] transition-transform"
        >
          <ArrowUpRight className="w-5 h-5" />
          Add money out
        </button>
      </div>

      <PayAppsCard waitingFor={payingWith} onOpenApp={onOpenPayApp} onEnterDetails={onEnterDetails} />

      {transactions.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 text-center">
          <p className="text-sm font-semibold text-slate-900">Nothing saved yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Add money that came in or went out, and the cards above fill up.
          </p>
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="mt-2 px-3 text-xs font-semibold text-blue-700 disabled:opacity-60"
          >
            {seeding ? 'Loading...' : 'Try it with sample data'}
          </button>
        </div>
      )}

      {dues.oweCount + dues.owedCount > 0 && (
        <section aria-label="Reminders" className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('pending')}
            className="p-4 rounded-2xl bg-blue-50 text-left"
          >
            <span className="block text-xs font-medium text-slate-600">You owe</span>
            <span className="block mt-0.5 font-display text-lg font-bold text-blue-700 tabular-nums">
              {dueText(dues.owe, dues.oweCount)}
            </span>
            {dues.late > 0 && (
              <span className="block text-xs font-medium text-red-700">{dues.late} late</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pending')}
            className="p-4 rounded-2xl bg-blue-50 text-left"
          >
            <span className="block text-xs font-medium text-slate-600">Owed to you</span>
            <span className="block mt-0.5 font-display text-lg font-bold text-blue-700 tabular-nums">
              {dueText(dues.owed, dues.owedCount)}
            </span>
          </button>
        </section>
      )}

      {runningEmis.length > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('emi')}
          className="p-5 bg-white border border-slate-200 rounded-3xl text-left"
        >
          <span className="flex items-baseline justify-between gap-3">
            <span className="font-display text-base font-semibold text-slate-900">EMI</span>
            <span className="text-xs text-slate-500">
              Next: {runningEmis[0].name}, {formatDisplayDate(runningEmis[0].nextDate)}
            </span>
          </span>
          <span className="mt-3 grid grid-cols-2 gap-3">
            {(
              [
                ['Every month', runningEmis.reduce((sum, emi) => sum + emi.amount, 0)],
                ['Left to pay', runningEmis.reduce((sum, emi) => sum + emi.left, 0)],
              ] as const
            ).map(([label, amount]) => (
              <span key={label} className="px-3 py-2 rounded-xl bg-blue-50">
                <span className="block text-xs text-slate-600">{label}</span>
                <span className="block font-display text-lg font-bold text-blue-700 tabular-nums">
                  {allHidden ? STARS : formatINR(amount)}
                </span>
              </span>
            ))}
          </span>
        </button>
      )}

      {report.categories.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-3xl p-5">
          <h2 className="font-display text-base font-semibold text-slate-900">Where it went</h2>
          <ul className="mt-4 space-y-4">
            {report.categories.map((item) => (
              <li key={item.category} className="flex items-center gap-3">
                <CategoryIcon category={item.category} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-slate-900 truncate">{item.category}</span>
                    <span className="text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {hiddenBoxes.includes('out') ? STARS : formatINR(item.amount)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, item.share)}%`,
                        background: '#1d4ed8',
                      }}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
