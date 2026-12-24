import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownLeft, ArrowUpRight, Check, Database, Pencil, Plus, X } from 'lucide-react';
import { PayAppsCard } from './PayAppsCard';
import type { PayApp } from '../lib/payApps';
import {
  currentMonthKey,
  formatCompactINR,
  formatDisplayDate,
  formatINR,
  todayIso,
} from '../lib/upi';
import type { NavTab, Transaction } from '../types/finance';

interface OverviewViewProps {
  transactions: Transaction[];
  payingWith: string | null;
  onOpenPayApp: (app: PayApp) => void;
  onEnterDetails: () => void;
  monthlyBudget: number;
  hideAmounts: boolean;
  loading: boolean;
  onNavigate: (tab: NavTab) => void;
  onOpenNewTransaction: (defaults?: Partial<Transaction>) => void;
  onUpdateBudget: (budget: number) => Promise<void>;
  onSeedSampleData: () => Promise<void>;
}

type Period = 'month' | 'last' | 'all';

const PERIODS: Array<{ id: Period; label: string }> = [
  { id: 'month', label: 'This month' },
  { id: 'last', label: 'Last month' },
  { id: 'all', label: 'Overall' },
];

const CATEGORY_BAR_COLORS = [
  'bg-blue-700',
  'bg-slate-700',
  'bg-blue-500',
  'bg-slate-500',
  'bg-amber-600',
  'bg-slate-400',
];

function lastMonthKey(): string {
  const now = new Date();
  const dt = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function OverviewView({
  transactions,
  payingWith,
  onOpenPayApp,
  onEnterDetails,
  monthlyBudget,
  hideAmounts,
  loading,
  onNavigate,
  onOpenNewTransaction,
  onUpdateBudget,
  onSeedSampleData,
}: OverviewViewProps) {
  const [period, setPeriod] = useState<Period>('month');
  const [seeding, setSeeding] = useState(false);
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudget || ''));
  const [savingBudget, setSavingBudget] = useState(false);

  const monthKey = currentMonthKey();
  const today = todayIso();
  const periodLabel = PERIODS.find((p) => p.id === period)?.label ?? '';

  // Dues and the budget don't depend on the chosen period
  const metrics = useMemo(() => {
    const totals = {
      sentThisMonth: 0,
      pendingToPay: 0,
      pendingToPayCount: 0,
      overdueCount: 0,
      pendingToReceive: 0,
      pendingToReceiveCount: 0,
    };
    for (const tx of transactions) {
      if (tx.status === 'completed') {
        if (tx.direction === 'sent' && tx.date.startsWith(monthKey)) totals.sentThisMonth += tx.amount;
      } else if (tx.direction === 'sent') {
        totals.pendingToPay += tx.amount;
        totals.pendingToPayCount += 1;
        if (tx.dueDate && tx.dueDate < today) totals.overdueCount += 1;
      } else {
        totals.pendingToReceive += tx.amount;
        totals.pendingToReceiveCount += 1;
      }
    }
    return totals;
  }, [transactions, monthKey, today]);

  const report = useMemo(() => {
    const prefix = period === 'month' ? monthKey : period === 'last' ? lastMonthKey() : '';
    let cameIn = 0;
    let goneOut = 0;
    let count = 0;
    const categories = new Map<string, number>();
    const people = new Map<
      string,
      Pick<Transaction, 'payeeName' | 'payeeUpiId' | 'contactId' | 'category'> & {
        totalSent: number;
        count: number;
        lastDate: string;
      }
    >();

    for (const tx of transactions) {
      if (tx.status !== 'completed' || !tx.date.startsWith(prefix)) continue;
      count += 1;
      if (tx.direction === 'received') {
        cameIn += tx.amount;
        continue;
      }
      goneOut += tx.amount;
      categories.set(tx.category, (categories.get(tx.category) || 0) + tx.amount);

      const key = tx.payeeName.trim().toLowerCase();
      const person = people.get(key);
      if (!person) {
        people.set(key, {
          payeeName: tx.payeeName,
          payeeUpiId: tx.payeeUpiId,
          contactId: tx.contactId,
          category: tx.category,
          totalSent: tx.amount,
          count: 1,
          lastDate: tx.date,
        });
        continue;
      }
      person.totalSent += tx.amount;
      person.count += 1;
      person.payeeUpiId ||= tx.payeeUpiId;
      person.contactId ||= tx.contactId;
      if (tx.date > person.lastDate) {
        person.lastDate = tx.date;
        person.category = tx.category;
      }
    }

    return {
      cameIn,
      goneOut,
      left: cameIn - goneOut,
      count,
      categories: Array.from(categories.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([category, amount]) => ({
          category,
          amount,
          share: goneOut > 0 ? Math.round((amount / goneOut) * 100) : 0,
        })),
      people: Array.from(people.values())
        .sort((a, b) => b.totalSent - a.totalSent)
        .slice(0, 5),
    };
  }, [transactions, period, monthKey]);

  const monthlySeries = useMemo(() => {
    const now = new Date();
    const buckets: Array<{ key: string; label: string; sent: number; received: number }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleDateString('en-IN', { month: 'short' });
      buckets.push({ key, label, sent: 0, received: 0 });
    }
    const map = new Map(buckets.map((b) => [b.key, b]));
    for (const tx of transactions) {
      if (tx.status !== 'completed') continue;
      const bucket = map.get(tx.date.slice(0, 7));
      if (!bucket) continue;
      if (tx.direction === 'sent') bucket.sent += tx.amount;
      else bucket.received += tx.amount;
    }
    return buckets;
  }, [transactions]);

  const recentActivity = useMemo(() => {
    return [...transactions]
      .sort((a, b) => (a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date)))
      .slice(0, 6);
  }, [transactions]);

  const handleSaveBudget = async () => {
    const num = Number(budgetDraft);
    if (!Number.isFinite(num) || num < 0) return;
    setSavingBudget(true);
    try {
      await onUpdateBudget(num);
      setEditingBudget(false);
    } finally {
      setSavingBudget(false);
    }
  };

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
      <div className="space-y-5 animate-pulse">
        <div className="h-52 bg-white border border-slate-200 rounded-2xl" />
        <div className="h-36 bg-white border border-slate-200 rounded-2xl" />
        <div className="h-24 bg-white border border-slate-200 rounded-2xl" />
      </div>
    );
  }

  const payCard = (
    <PayAppsCard waitingFor={payingWith} onOpenApp={onOpenPayApp} onEnterDetails={onEnterDetails} />
  );

  if (transactions.length === 0) {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-12 text-center">
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-900">
            Start tracking your money
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
            Add your first entry and your monthly report appears here.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onOpenNewTransaction()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add First Entry
            </button>
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-blue-800 border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Loading...' : 'Load Sample Data'}
            </button>
          </div>
        </div>
        {payCard}
      </div>
    );
  }

  const budgetPct =
    monthlyBudget > 0 ? Math.min(100, Math.round((metrics.sentThisMonth / monthlyBudget) * 100)) : 0;

  return (
    <div className={`${hideAmounts ? 'hide-amounts' : ''} flex flex-col gap-4 sm:gap-6`}>
      <section aria-label="Report" className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6">
        <div className="grid grid-cols-3 p-1 bg-slate-100 rounded-xl sm:max-w-sm">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={period === p.id}
              onClick={() => setPeriod(p.id)}
              className={`py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                period === p.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <ArrowDownLeft className="w-4 h-4 text-emerald-700" />
              Came in
            </p>
            <p className="mt-1 font-mono text-xl sm:text-3xl font-semibold text-emerald-700 tabular-nums break-words">
              {formatINR(report.cameIn)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <ArrowUpRight className="w-4 h-4 text-red-700" />
              Gone out
            </p>
            <p className="mt-1 font-mono text-xl sm:text-3xl font-semibold text-slate-900 tabular-nums break-words">
              {formatINR(report.goneOut)}
            </p>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100 flex items-baseline justify-between gap-3">
          <p className="text-sm font-medium text-slate-900">
            {report.left >= 0 ? 'Left over' : 'Spent more than came in'}
          </p>
          <p
            className={`font-mono text-lg font-semibold tabular-nums ${
              report.left >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {formatINR(Math.abs(report.left))}
          </p>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {report.count} {report.count === 1 ? 'entry' : 'entries'}
        </p>
      </section>

      {payCard}

      {metrics.pendingToPayCount + metrics.pendingToReceiveCount > 0 && (
        <section
          aria-label="Pending dues"
          className="grid grid-cols-2 gap-px bg-slate-200 border border-slate-200 rounded-2xl overflow-hidden"
        >
          <button type="button" onClick={() => onNavigate('pending')} className="bg-white p-4 text-left">
            <span className="block text-xs font-medium text-slate-500">You owe</span>
            <span className="block mt-1 font-mono text-lg font-semibold text-amber-700 tabular-nums">
              {formatINR(metrics.pendingToPay)}
            </span>
            <span className="block mt-0.5 text-[11px] text-slate-500">
              {metrics.pendingToPayCount} pending
              {metrics.overdueCount > 0 ? ` · ${metrics.overdueCount} late` : ''}
            </span>
          </button>
          <button type="button" onClick={() => onNavigate('pending')} className="bg-white p-4 text-left">
            <span className="block text-xs font-medium text-slate-500">Owed to you</span>
            <span className="block mt-1 font-mono text-lg font-semibold text-blue-700 tabular-nums">
              {formatINR(metrics.pendingToReceive)}
            </span>
            <span className="block mt-0.5 text-[11px] text-slate-500">
              {metrics.pendingToReceiveCount} pending
            </span>
          </button>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col">
          <div className="mb-5">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Where it went
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {periodLabel}, by category
            </p>
          </div>

          {report.categories.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-500 py-8">
              Nothing spent in this period.
            </div>
          ) : (
            <div className="space-y-4">
              {report.categories.map((item, idx) => (
                <div key={item.category}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium text-slate-800 truncate">{item.category}</span>
                    <span className="font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap shrink-0">
                      {formatINR(item.amount)} · {item.share}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${CATEGORY_BAR_COLORS[idx % CATEGORY_BAR_COLORS.length]}`}
                      style={{ width: `${Math.max(4, item.share)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Who got it
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('contacts')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              View all
            </button>
          </div>
          {report.people.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              No one paid in this period.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {report.people.map((p) => (
                <li
                  key={p.payeeName}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{p.payeeName}</p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {p.count} {p.count === 1 ? 'payment' : 'payments'} · {formatDisplayDate(p.lastDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-sm font-medium text-slate-900 tabular-nums">
                      {formatINR(p.totalSent)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenNewTransaction({
                          payeeName: p.payeeName,
                          payeeUpiId: p.payeeUpiId,
                          category: p.category,
                          contactId: p.contactId,
                        })
                      }
                      className="px-2.5 py-1 text-xs font-medium text-blue-700 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Add
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Monthly budget bar */}
      <section className="bg-white border border-slate-200 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-900">Monthly spending budget</span>
            {!editingBudget ? (
              <button
                type="button"
                onClick={() => {
                  setBudgetDraft(String(monthlyBudget || ''));
                  setEditingBudget(true);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
                {monthlyBudget > 0 ? 'Edit limit' : 'Set limit'}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="100"
                  value={budgetDraft}
                  onChange={(e) => setBudgetDraft(e.target.value)}
                  placeholder="e.g. 40000"
                  className="w-28 px-2.5 py-1 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 tabular-nums"
                />
                <button
                  type="button"
                  onClick={handleSaveBudget}
                  disabled={savingBudget}
                  aria-label="Save budget"
                  className="p-1.5 text-white bg-blue-700 hover:bg-blue-800 rounded-md"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingBudget(false)}
                  aria-label="Cancel budget edit"
                  className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
          {monthlyBudget > 0 ? (
            <>
              <div className="mt-2.5 h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    metrics.sentThisMonth > monthlyBudget ? 'bg-red-600' : 'bg-blue-700'
                  }`}
                  style={{ width: `${budgetPct}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                {formatINR(metrics.sentThisMonth)} spent of {formatINR(monthlyBudget)} ({budgetPct}%)
                {metrics.sentThisMonth > monthlyBudget
                  ? ` · Over by ${formatINR(metrics.sentThisMonth - monthlyBudget)}`
                  : ` · ${formatINR(monthlyBudget - metrics.sentThisMonth)} left`}
              </p>
            </>
          ) : (
            <p className="mt-1 text-xs text-slate-500">
              Set a monthly limit to track spending pace.
            </p>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              History
            </button>
          </div>
          <ul className="divide-y divide-slate-100">
            {recentActivity.map((tx) => (
              <li
                key={tx.id}
                className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{tx.title}</p>
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {tx.title === tx.payeeName ? '' : `${tx.payeeName} · `}
                    {tx.category} · {formatDisplayDate(tx.date)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`font-mono text-sm font-medium tabular-nums ${
                      tx.direction === 'received' ? 'text-emerald-700' : 'text-slate-900'
                    }`}
                  >
                    {tx.direction === 'received' ? '+' : '-'}
                    {formatINR(tx.amount)}
                  </p>
                  <p
                    className={`text-xs mt-0.5 ${
                      tx.status === 'pending' ? 'text-amber-700 font-medium' : 'text-slate-500'
                    }`}
                  >
                    {tx.status === 'pending'
                      ? tx.direction === 'sent'
                        ? 'Pending to pay'
                        : 'Pending to receive'
                      : 'Completed'}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Cashflow (last 6 months)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Money in and out each month
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-700" aria-hidden="true" />
                Came in
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-400" aria-hidden="true" />
                Gone out
              </span>
            </div>
          </div>

          <div className="h-[240px] w-full mt-auto">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlySeries}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                barGap={6}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  tickFormatter={(v) => formatCompactINR(Number(v))}
                />
                <Tooltip
                  cursor={{ fill: '#f1f5f9' }}
                  formatter={(value) => formatINR(Number(value))}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    boxShadow: 'none',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="received" name="Came in" fill="#1d4ed8" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="sent" name="Gone out" fill="#94a3b8" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
