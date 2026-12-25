import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  Eye,
  EyeOff,
  type LucideIcon,
  Wallet,
} from 'lucide-react';
import { CategoryIcon } from './CategoryIcon';
import { LiveIcon, type IconMove } from './LiveIcon';
import { OwedCard } from './OwedCard';
import { PayAppsCard } from './PayAppsCard';
import { QuickAddCard, type QuickAddCardProps } from './QuickAddCard';
import { SplitIcon } from './SplitIcon';
import { limitText } from './CategoryLimits';
import type { LimitUse } from '../lib/categoryLimits';
import { FILL } from '../lib/moneyColors';
import type { PayApp } from '../lib/payApps';
import type { CreditCard } from '../lib/cards';
import type { Emi } from '../lib/emi';
import type { Owed } from '../lib/owed';
import { currentMonthKey, formatINR, formatMonth, todayIso } from '../lib/upi';
import { HOME_BOXES, type HomeBox } from '../lib/settings';
import type { NavTab, Transaction } from '../types/finance';

interface OverviewViewProps {
  transactions: Transaction[];
  payingWith: string | null;
  onOpenPayApp: (app: PayApp) => void;
  onEnterDetails: () => void;
  monthlyLimit: number;
  emis: Emi[];
  cards: CreditCard[];
  owed: Owed[];
  onPlan: () => void;
  quickAdd: QuickAddCardProps;
  categoryLimits: LimitUse[];
  hiddenBoxes: HomeBox[];
  onToggleBox: (box: HomeBox) => void;
  spentThisMonth: number;
  loading: boolean;
  onNavigate: (tab: NavTab) => void;
  onOpenNewTransaction: (defaults?: Partial<Transaction>) => void;
  onSeedSampleData: () => Promise<void>;
}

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
  icon,
  move,
  order,
  hidden,
  onToggle,
}: {
  label: string;
  amount: number;
  note: string;
  background: string;
  icon: LucideIcon;
  move: IconMove;
  order: number;
  hidden: boolean;
  onToggle: () => void;
}) {
  const EyeIcon = hidden ? EyeOff : Eye;
  return (
    <div
      data-live-card
      className="relative overflow-hidden rounded-3xl px-5 py-4 sm:py-6"
      style={{ background, color: '#ffffff' }}
    >
      {/* On its own element, because GSAP moves the parts of the icon */}
      <span aria-hidden="true" className="absolute right-10 top-1/2 -translate-y-1/2 opacity-35">
        <LiveIcon icon={icon} move={move} order={order} once={`card-${move}`} className="w-24 h-24 sm:w-20 sm:h-20" />
      </span>
      {/* Above the text, which is as wide as the box and would take the taps */}
      <button
        type="button"
        onClick={onToggle}
        aria-label={`${hidden ? 'Show' : 'Hide'} ${label}`}
        className="absolute z-10 right-2 top-2 w-11 h-11 flex items-center justify-center rounded-full"
      >
        <EyeIcon className="w-5 h-5" />
      </button>
      <p className="relative text-sm font-medium">{label}</p>
      <p className="relative mt-0.5 font-display text-3xl font-bold tabular-nums break-words">
        {hidden ? STARS : formatINR(amount)}
      </p>
      <p className="relative mt-0.5 text-xs">{note}</p>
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
  cards,
  owed,
  onPlan,
  quickAdd,
  categoryLimits,
  hiddenBoxes,
  onToggleBox,
  spentThisMonth,
  loading,
  onNavigate,
  onOpenNewTransaction,
  onSeedSampleData,
}: OverviewViewProps) {
  const [period, setPeriod] = useState(currentMonthKey);
  // A month (YYYY-MM), or '' for everything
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
    const totals = { moneyIn: 0, inCount: 0, moneyOut: 0, outCount: 0 };
    const byCategory = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.status !== 'completed' || !tx.date.startsWith(period)) continue;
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
  }, [transactions, period]);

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
          <div key={k} className="h-28 bg-white border border-neutral-200 rounded-3xl" />
        ))}
      </div>
    );
  }

  const entries = (count: number) => `${count} ${count === 1 ? 'entry' : 'entries'}`;

  let outNote = entries(report.outCount);
  if (period === monthKey && monthlyLimit > 0 && !hiddenBoxes.includes('out')) {
    const left = monthlyLimit - report.moneyOut;
    outNote = left >= 0 ? `${formatINR(left)} left of your limit` : `${formatINR(-left)} over your limit`;
  }

  const quickPeriods = [
    { key: monthKey, label: 'This month' },
    { key: lastMonthKey(), label: 'Last month' },
    { key: '', label: 'Overall' },
  ];
  const otherMonths = Array.from(new Set(transactions.map((tx) => tx.date.slice(0, 7))))
    .filter((key) => !quickPeriods.some((p) => p.key === key))
    .sort()
    .reverse();
  const pickedOther = otherMonths.includes(period);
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
      <div className="flex p-1 bg-white border border-neutral-200 rounded-2xl">
        {quickPeriods.map(({ key, label }) => (
          <button
            key={label}
            type="button"
            aria-pressed={period === key}
            onClick={() => setPeriod(key)}
            className="flex-1 px-1 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap text-neutral-600"
            style={period === key ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
          >
            {label}
          </button>
        ))}
        {otherMonths.length > 0 && (
          <span
            className="relative flex-1 flex items-center justify-center text-xs font-semibold rounded-xl whitespace-nowrap text-neutral-600"
            style={pickedOther ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
          >
            {pickedOther ? formatMonth(period).replace(/(\w{3})\w* \d\d/, '$1 ') : 'Months'}
            <ChevronDown className="w-3.5 h-3.5" />
            <select
              aria-label="Pick a month"
              value={pickedOther ? period : ''}
              onChange={(e) => setPeriod(e.target.value)}
              className="absolute inset-0 w-full opacity-0"
            >
              <option value="" disabled>
                Pick a month
              </option>
              {otherMonths.map((key) => (
                <option key={key} value={key}>
                  {formatMonth(key)}
                </option>
              ))}
            </select>
          </span>
        )}
      </div>

      <section aria-label="Report" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <MoneyCard
          label="Money in"
          amount={report.moneyIn}
          note={entries(report.inCount)}
          background={FILL.in}
          icon={ArrowDownLeft}
          move="in"
          order={2}
          {...box('in')}
        />
        <MoneyCard
          label="Money out"
          amount={report.moneyOut}
          note={outNote}
          background={FILL.out}
          icon={ArrowUpRight}
          move="out"
          order={6}
          {...box('out')}
        />
        <MoneyCard
          label="Balance"
          amount={report.balance}
          note={report.balance >= 0 ? 'What you have left' : 'More went out than came in'}
          background={FILL.balance}
          icon={Wallet}
          move="balance"
          order={10}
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

      {categoryLimits
        .filter((use) => use.state !== 'ok')
        .map((use) => (
          <button
            key={use.id}
            type="button"
            onClick={() => onNavigate('limit')}
            className={`px-4 py-3 rounded-2xl text-left text-sm font-semibold ${
              use.state === 'over' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'
            }`}
          >
            {use.category}: {hiddenBoxes.includes('out') ? STARS : limitText(use)}
          </button>
        ))}

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onOpenNewTransaction({ direction: 'received' })}
          className="py-3.5 inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-2xl text-emerald-700 bg-emerald-50 border border-current/25 active:scale-[0.98] transition-transform"
        >
          <span className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: FILL.in, color: '#ffffff' }}>
            <LiveIcon icon={ArrowDownLeft} move="in" order={2} once="add-in" className="w-4 h-4" />
          </span>
          Add money in
        </button>
        <button
          type="button"
          onClick={() => onOpenNewTransaction({ direction: 'sent' })}
          className="py-3.5 inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-2xl text-red-700 bg-red-50 border border-current/25 active:scale-[0.98] transition-transform"
        >
          <span className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: FILL.out, color: '#ffffff' }}>
            <LiveIcon icon={ArrowUpRight} move="out" order={6} once="add-out" className="w-4 h-4" />
          </span>
          Add money out
        </button>
      </div>

      <QuickAddCard {...quickAdd} />

      <button
        type="button"
        onClick={onPlan}
        className="p-4 flex items-center gap-3 text-left rounded-3xl border border-neutral-200"
        style={{ background: '#000000', color: '#ffffff' }}
      >
        <SplitIcon />
        <span>
          <span className="block text-sm font-semibold">Split my money</span>
          <span className="block text-xs">See what is free this month and plan it with AI</span>
        </span>
      </button>

      <PayAppsCard waitingFor={payingWith} onOpenApp={onOpenPayApp} onEnterDetails={onEnterDetails} />

      {transactions.length === 0 && (
        <div className="bg-white border border-neutral-200 rounded-3xl p-6 text-center">
          <p className="text-sm font-semibold text-neutral-900">Nothing saved yet</p>
          <p className="mt-1 text-xs text-neutral-500">
            Add money that came in or went out, and the cards above fill up.
          </p>
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="mt-2 px-3 text-xs font-semibold text-brand disabled:opacity-60"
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
            className="p-4 rounded-2xl bg-red-50 text-left"
          >
            <span className="block text-xs font-medium text-neutral-600">You owe</span>
            <span className="block mt-0.5 font-display text-lg font-bold text-red-700 tabular-nums">
              {dueText(dues.owe, dues.oweCount)}
            </span>
            {dues.late > 0 && (
              <span className="block text-xs font-medium text-red-700">{dues.late} late</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pending')}
            className="p-4 rounded-2xl bg-emerald-50 text-left"
          >
            <span className="block text-xs font-medium text-neutral-600">Owed to you</span>
            <span className="block mt-0.5 font-display text-lg font-bold text-emerald-700 tabular-nums">
              {dueText(dues.owed, dues.owedCount)}
            </span>
          </button>
        </section>
      )}

      <OwedCard
        owed={owed}
        emis={emis}
        cards={cards}
        transactions={transactions}
        hiddenText={allHidden ? STARS : null}
        onNavigate={onNavigate}
      />

      {report.categories.length > 0 && (
        <section className="bg-white border border-neutral-200 rounded-3xl p-5">
          <h2 className="font-display text-base font-semibold text-neutral-900">Where it went</h2>
          <ul className="mt-4 space-y-4">
            {report.categories.map((item) => (
              <li key={item.category} className="flex items-center gap-3">
                <CategoryIcon category={item.category} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-neutral-900 truncate">{item.category}</span>
                    <span className="text-sm font-semibold text-neutral-900 tabular-nums whitespace-nowrap">
                      {hiddenBoxes.includes('out') ? STARS : formatINR(item.amount)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 bg-neutral-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, item.share)}%`,
                        background: 'var(--color-brand)',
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
