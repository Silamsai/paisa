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
import {
  ArrowUpRight,
  AtSign,
  Check,
  Clock,
  Database,
  Pencil,
  Plus,
  QrCode,
  ScanLine,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  currentMonthKey,
  formatCompactINR,
  formatDisplayDate,
  formatINR,
  todayIso,
} from '../lib/upi';
import type { Contact, NavTab, Transaction, UpiDraft } from '../types/finance';

interface OverviewViewProps {
  transactions: Transaction[];
  contacts: Contact[];
  monthlyBudget: number;
  hideAmounts: boolean;
  loading: boolean;
  onNavigate: (tab: NavTab) => void;
  onOpenNewTransaction: (defaults?: Partial<Transaction>) => void;
  onStartUpiPay: (draft: Partial<UpiDraft>) => void;
  onUpdateBudget: (budget: number) => Promise<void>;
  onSeedSampleData: () => Promise<void>;
}

const CATEGORY_BAR_COLORS = [
  'bg-blue-700',
  'bg-slate-700',
  'bg-blue-500',
  'bg-slate-500',
  'bg-amber-600',
  'bg-slate-400',
];

export function OverviewView({
  transactions,
  contacts,
  monthlyBudget,
  hideAmounts,
  loading,
  onNavigate,
  onOpenNewTransaction,
  onStartUpiPay,
  onUpdateBudget,
  onSeedSampleData,
}: OverviewViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudget || ''));
  const [savingBudget, setSavingBudget] = useState(false);

  const monthKey = currentMonthKey();
  const today = todayIso();

  const metrics = useMemo(() => {
    let sentThisMonth = 0;
    let receivedThisMonth = 0;
    let totalSentAll = 0;
    let totalReceivedAll = 0;
    let pendingToPay = 0;
    let pendingToPayCount = 0;
    let overdueCount = 0;
    let pendingToReceive = 0;
    let pendingToReceiveCount = 0;

    for (const tx of transactions) {
      if (tx.status === 'completed') {
        if (tx.direction === 'sent') {
          totalSentAll += tx.amount;
          if (tx.date.startsWith(monthKey)) sentThisMonth += tx.amount;
        } else {
          totalReceivedAll += tx.amount;
          if (tx.date.startsWith(monthKey)) receivedThisMonth += tx.amount;
        }
      } else {
        if (tx.direction === 'sent') {
          pendingToPay += tx.amount;
          pendingToPayCount += 1;
          if (tx.dueDate && tx.dueDate < today) overdueCount += 1;
        } else {
          pendingToReceive += tx.amount;
          pendingToReceiveCount += 1;
        }
      }
    }

    return {
      sentThisMonth,
      receivedThisMonth,
      totalSentAll,
      totalReceivedAll,
      pendingToPay,
      pendingToPayCount,
      overdueCount,
      pendingToReceive,
      pendingToReceiveCount,
      netThisMonth: receivedThisMonth - sentThisMonth,
    };
  }, [transactions, monthKey, today]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    const matchedContacts = contacts
      .filter((c) => `${c.name} ${c.upiId} ${c.notes}`.toLowerCase().includes(q))
      .slice(0, 4);
    const matchedTx = transactions
      .filter((t) =>
        `${t.title} ${t.payeeName} ${t.payeeUpiId} ${t.category} ${t.upiRef}`
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 4);
    return { contacts: matchedContacts, transactions: matchedTx };
  }, [searchQuery, contacts, transactions]);

  const quickPeople = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ name: string; upiId: string; contactId: string; category: string }> = [];
    for (const c of contacts) {
      const k = c.name.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      list.push({ name: c.name, upiId: c.upiId, contactId: c.id, category: c.category });
      if (list.length >= 8) break;
    }
    if (list.length < 8) {
      for (const tx of transactions) {
        if (tx.direction !== 'sent') continue;
        const k = tx.payeeName.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        list.push({
          name: tx.payeeName,
          upiId: tx.payeeUpiId,
          contactId: tx.contactId,
          category: tx.category,
        });
        if (list.length >= 8) break;
      }
    }
    return list;
  }, [contacts, transactions]);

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

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    for (const tx of transactions) {
      if (tx.status !== 'completed' || tx.direction !== 'sent') continue;
      total += tx.amount;
      map.set(tx.category, (map.get(tx.category) || 0) + tx.amount);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([category, amount]) => ({
        category,
        amount,
        share: total > 0 ? Math.round((amount / total) * 100) : 0,
      }));
  }, [transactions]);

  const topPayees = useMemo(() => {
    const map = new Map<
      string,
      {
        payeeName: string;
        payeeUpiId: string;
        contactId: string;
        totalSent: number;
        count: number;
        lastDate: string;
        category: string;
      }
    >();
    for (const tx of transactions) {
      if (tx.direction !== 'sent' || tx.status !== 'completed') continue;
      const key = tx.payeeName.toLowerCase();
      const prev = map.get(key);
      if (prev) {
        prev.totalSent += tx.amount;
        prev.count += 1;
        if (tx.date > prev.lastDate) prev.lastDate = tx.date;
        if (!prev.payeeUpiId && tx.payeeUpiId) prev.payeeUpiId = tx.payeeUpiId;
        if (!prev.contactId && tx.contactId) prev.contactId = tx.contactId;
      } else {
        map.set(key, {
          payeeName: tx.payeeName,
          payeeUpiId: tx.payeeUpiId,
          contactId: tx.contactId,
          totalSent: tx.amount,
          count: 1,
          lastDate: tx.date,
          category: tx.category,
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.totalSent - a.totalSent)
      .slice(0, 5);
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

  const quickActionsBar = (
    <div className="space-y-4">
      {/* Global app search bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search contacts, UPI ID, or payments..."
          className="w-full h-12 pl-11 pr-10 text-sm bg-white border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {searchResults && (
          <div className="absolute inset-x-0 top-14 z-30 bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden divide-y divide-slate-100">
            {searchResults.contacts.length === 0 && searchResults.transactions.length === 0 ? (
              <p className="p-4 text-xs text-slate-500 text-center">
                No contacts or transactions match &ldquo;{searchQuery}&rdquo;
              </p>
            ) : (
              <>
                {searchResults.contacts.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      onStartUpiPay({
                        payeeName: c.name,
                        payeeUpiId: c.upiId,
                        category: c.category,
                        contactId: c.id,
                        mode: 'pay',
                      });
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/70 text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{c.name}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {c.upiId || 'Saved contact'}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-blue-700 shrink-0">Pay UPI</span>
                  </button>
                ))}
                {searchResults.transactions.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      onNavigate(t.status === 'pending' ? 'pending' : 'transactions');
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{t.title}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {t.payeeName} · {formatDisplayDate(t.date)}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0">
                      {t.direction === 'received' ? '+' : '-'}
                      {formatINR(t.amount)}
                    </span>
                  </button>
                ))}
              </>
            )}
          </div>
        )}
      </div>

      {/* PhonePe / Paytm-style Quick Action Grid */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
        <div className="grid grid-cols-4 gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => onStartUpiPay({ mode: 'scan' })}
            className="flex flex-col items-center gap-2 py-2 px-1 rounded-xl hover:bg-slate-50 active:scale-[0.97] transition-all"
          >
            <span className="w-12 h-12 rounded-2xl bg-blue-700 text-white flex items-center justify-center">
              <ScanLine className="w-5 h-5" />
            </span>
            <span className="text-[11px] sm:text-xs font-medium text-slate-800 text-center leading-tight">
              Scan & Pay
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('contacts')}
            className="flex flex-col items-center gap-2 py-2 px-1 rounded-xl hover:bg-slate-50 active:scale-[0.97] transition-all"
          >
            <span className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </span>
            <span className="text-[11px] sm:text-xs font-medium text-slate-800 text-center leading-tight">
              To Contact
            </span>
          </button>

          <button
            type="button"
            onClick={() => onStartUpiPay({ mode: 'pay' })}
            className="flex flex-col items-center gap-2 py-2 px-1 rounded-xl hover:bg-slate-50 active:scale-[0.97] transition-all"
          >
            <span className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <AtSign className="w-5 h-5" />
            </span>
            <span className="text-[11px] sm:text-xs font-medium text-slate-800 text-center leading-tight">
              To UPI ID
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('pending')}
            className="flex flex-col items-center gap-2 py-2 px-1 rounded-xl hover:bg-slate-50 active:scale-[0.97] transition-all"
          >
            <span className="relative w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <Clock className="w-5 h-5" />
              {metrics.pendingToPayCount + metrics.pendingToReceiveCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center">
                  {metrics.pendingToPayCount + metrics.pendingToReceiveCount}
                </span>
              )}
            </span>
            <span className="text-[11px] sm:text-xs font-medium text-slate-800 text-center leading-tight">
              Pending
            </span>
          </button>
        </div>

        {/* Horizontal Quick Pay People Strip */}
        {quickPeople.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100">
            <p className="text-xs font-medium text-slate-500 mb-3">Quick pay people</p>
            <div className="flex items-start gap-4 overflow-x-auto no-scrollbar pb-1">
              {quickPeople.map((person) => (
                <button
                  key={person.name}
                  type="button"
                  onClick={() =>
                    onStartUpiPay({
                      payeeName: person.name,
                      payeeUpiId: person.upiId,
                      category: person.category,
                      contactId: person.contactId,
                      mode: 'pay',
                    })
                  }
                  className="flex flex-col items-center gap-1.5 min-w-[60px] max-w-[68px] shrink-0 active:scale-[0.96] transition-transform"
                >
                  <span className="w-11 h-11 rounded-full bg-slate-100 border border-slate-200 text-slate-800 font-display text-sm font-semibold flex items-center justify-center">
                    {person.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="text-[11px] text-slate-700 truncate w-full text-center">
                    {person.name.split(' ')[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );

  if (loading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-12 bg-white border border-slate-200 rounded-2xl" />
        <div className="h-28 bg-white border border-slate-200 rounded-2xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="h-24 bg-white border border-slate-200 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (transactions.length === 0) {
    return (
      <div className="space-y-5">
        {quickActionsBar}
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center max-w-2xl mx-auto">
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-900">
            Start tracking your money
          </h2>
          <p className="mt-2.5 text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
            Scan any UPI QR code, log your first payment, or load sample entries to preview charts and pending dues right away.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onOpenNewTransaction()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Log First Entry
            </button>
            <button
              type="button"
              onClick={() => onStartUpiPay({ mode: 'scan' })}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <QrCode className="w-4 h-4" />
              Scan & Pay
            </button>
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-blue-800 border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Loading...' : 'Load Sample Data'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const budgetPct =
    monthlyBudget > 0 ? Math.min(100, Math.round((metrics.sentThisMonth / monthlyBudget) * 100)) : 0;

  return (
    <div className={`${hideAmounts ? 'hide-amounts' : ''} flex flex-col gap-5 sm:gap-6`}>
      {quickActionsBar}

      {/* 2x2 mobile / 4-col desktop KPI grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
        <div className="bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Sent (month)</p>
          <p className="mt-1.5 font-mono text-lg sm:text-2xl font-semibold text-slate-900 tabular-nums">
            {formatINR(metrics.sentThisMonth)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            Total {formatCompactINR(metrics.totalSentAll)}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Received</p>
          <p className="mt-1.5 font-mono text-lg sm:text-2xl font-semibold text-emerald-700 tabular-nums">
            {formatINR(metrics.receivedThisMonth)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            Net {metrics.netThisMonth >= 0 ? '+' : ''}
            {formatCompactINR(metrics.netThisMonth)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('pending')}
          className="bg-white p-4 sm:p-5 text-left hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">To pay</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </div>
          <p className="mt-1.5 font-mono text-lg sm:text-2xl font-semibold text-amber-700 tabular-nums">
            {formatINR(metrics.pendingToPay)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {metrics.pendingToPayCount} pending
            {metrics.overdueCount > 0 ? ` · ${metrics.overdueCount} late` : ''}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pending')}
          className="bg-white p-4 sm:p-5 text-left hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">To receive</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </div>
          <p className="mt-1.5 font-mono text-lg sm:text-2xl font-semibold text-blue-700 tabular-nums">
            {formatINR(metrics.pendingToReceive)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {metrics.pendingToReceiveCount} expected
          </p>
        </button>
      </section>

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

      {/* Main Analytics Row */}
      <div className="order-1 lg:order-none grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Cashflow (last 6 months)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Completed money sent vs received
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-700" aria-hidden="true" />
                Received
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-400" aria-hidden="true" />
                Sent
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
                <Bar dataKey="received" name="Received" fill="#1d4ed8" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="sent" name="Sent" fill="#94a3b8" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col">
          <div className="mb-5">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Where money went
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Completed spending by category
            </p>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-500 py-8">
              No completed outgoing entries yet.
            </div>
          ) : (
            <div className="space-y-4">
              {categoryBreakdown.map((item, idx) => (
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
      </div>

      {/* Bottom Row: Top Recipients + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Top people & places
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('contacts')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              View all
            </button>
          </div>
          {topPayees.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              Once you send money, your most-paid recipients will appear here.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {topPayees.map((p) => (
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
                        onStartUpiPay({
                          payeeName: p.payeeName,
                          payeeUpiId: p.payeeUpiId,
                          category: p.category,
                          contactId: p.contactId,
                          mode: 'pay',
                        })
                      }
                      className="px-2.5 py-1 text-xs font-medium text-blue-700 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Pay
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="order-first lg:order-none lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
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
                    {tx.payeeName} · {tx.category} · {formatDisplayDate(tx.date)}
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
      </div>
    </div>
  );
}
