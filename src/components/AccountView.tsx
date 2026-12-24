import { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Download, Printer, Save, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  buildReceiveQr,
  currentMonthKey,
  exportTransactionsCsv,
  formatINR,
} from '../lib/upi';
import { CashflowCard } from './CashflowCard';
import { UPI_ID_REGEX } from '../lib/validation';
import type { Transaction, UserProfile } from '../types/finance';

interface AccountViewProps {
  user: User;
  profile: UserProfile | null;
  transactions: Transaction[];
  contactCount: number;
  onSaveProfile: (details: {
    displayName: string;
    occupation: string;
    monthlyBudget: number;
    defaultUpiId: string;
  }) => Promise<void>;
  onClearData: (includeContacts: boolean) => Promise<void>;
}

function previousMonthKey(): string {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
}

export function AccountView({
  user,
  profile,
  transactions,
  contactCount,
  onSaveProfile,
  onClearData,
}: AccountViewProps) {
  const [displayName, setDisplayName] = useState(
    profile?.displayName || user.displayName || '',
  );
  const [occupation, setOccupation] = useState(profile?.occupation || '');
  const [monthlyBudget, setMonthlyBudget] = useState(
    profile?.monthlyBudget ? String(profile.monthlyBudget) : '',
  );
  const [defaultUpiId, setDefaultUpiId] = useState(profile?.defaultUpiId || '');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [clearStep, setClearStep] = useState<'idle' | 'transactions' | 'all'>('idle');
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);

  const [period, setPeriod] = useState<'this_month' | 'last_month' | 'all'>('this_month');

  useEffect(() => {
    setDisplayName(profile?.displayName || user.displayName || '');
    setOccupation(profile?.occupation || '');
    setMonthlyBudget(profile?.monthlyBudget ? String(profile.monthlyBudget) : '');
    setDefaultUpiId(profile?.defaultUpiId || '');
  }, [profile, user.displayName]);

  const cleanUpi = defaultUpiId.trim().toLowerCase();
  const isUpiValid = cleanUpi === '' || UPI_ID_REGEX.test(cleanUpi);

  const receiveQrLink = useMemo(() => {
    if (!cleanUpi || !UPI_ID_REGEX.test(cleanUpi)) return null;
    return buildReceiveQr(cleanUpi, displayName.trim() || user.displayName || 'Paisa User');
  }, [cleanUpi, displayName, user.displayName]);

  const periodKey = period === 'this_month' ? currentMonthKey() : period === 'last_month' ? previousMonthKey() : null;

  const periodTransactions = useMemo(() => {
    if (!periodKey) return transactions;
    return transactions.filter((t) => t.date.startsWith(periodKey));
  }, [transactions, periodKey]);

  const report = useMemo(() => {
    let sent = 0;
    let received = 0;
    let pendingPay = 0;
    let pendingReceive = 0;
    const categoryMap = new Map<string, { amount: number; count: number }>();
    const payeeMap = new Map<string, { amount: number; count: number }>();

    for (const tx of periodTransactions) {
      if (tx.status === 'completed') {
        if (tx.direction === 'sent') {
          sent += tx.amount;
          const cat = categoryMap.get(tx.category) || { amount: 0, count: 0 };
          cat.amount += tx.amount;
          cat.count += 1;
          categoryMap.set(tx.category, cat);

          const payee = payeeMap.get(tx.payeeName) || { amount: 0, count: 0 };
          payee.amount += tx.amount;
          payee.count += 1;
          payeeMap.set(tx.payeeName, payee);
        } else {
          received += tx.amount;
        }
      } else {
        if (tx.direction === 'sent') pendingPay += tx.amount;
        else pendingReceive += tx.amount;
      }
    }

    const categories = Array.from(categoryMap.entries())
      .map(([name, stat]) => ({
        name,
        amount: stat.amount,
        count: stat.count,
        share: sent > 0 ? Math.round((stat.amount / sent) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    const topPayees = Array.from(payeeMap.entries())
      .map(([name, stat]) => ({ name, amount: stat.amount, count: stat.count }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);

    return {
      sent,
      received,
      net: received - sent,
      pendingPay,
      pendingReceive,
      count: periodTransactions.length,
      categories,
      topPayees,
    };
  }, [periodTransactions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveMessage(null);
    if (!displayName.trim()) {
      setSaveError('Please enter your name.');
      return;
    }
    if (!isUpiValid) {
      setSaveError('UPI ID must look like name@bank (e.g. yourname@okaxis).');
      return;
    }
    const parsedBudget = monthlyBudget.trim() === '' ? 0 : Number(monthlyBudget);
    if (!Number.isFinite(parsedBudget) || parsedBudget < 0) {
      setSaveError('Monthly budget must be 0 or greater.');
      return;
    }

    setSaving(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        occupation: occupation.trim(),
        monthlyBudget: parsedBudget,
        defaultUpiId: cleanUpi,
      });
      setSaveMessage('Account details saved.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save account details.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyUpi = async () => {
    if (!cleanUpi) return;
    try {
      await navigator.clipboard.writeText(cleanUpi);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1500);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleConfirmClear = async (includeContacts: boolean) => {
    setClearing(true);
    setClearError(null);
    try {
      await onClearData(includeContacts);
      setClearStep('idle');
    } catch (err) {
      setClearError(err instanceof Error ? err.message : 'Could not clear data.');
    } finally {
      setClearing(false);
    }
  };

  const periodTitle =
    period === 'this_month'
      ? 'This month'
      : period === 'last_month'
        ? 'Last month'
        : 'All time';

  return (
    <div className="space-y-6">
      {/* Top Row: Profile Details + Receive QR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5"
        >
          <div className="flex items-center gap-4 pb-5 border-b border-slate-100">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={displayName || 'Account'}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-blue-700 text-white text-xl font-semibold flex items-center justify-center shrink-0">
                {(displayName || user.email || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-slate-900 truncate">
                {displayName || 'Your Account'}
              </h2>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {occupation ? `${occupation} · ` : ''}
                {user.email}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="acc-name"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Full name
              </label>
              <input
                id="acc-name"
                type="text"
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="acc-occupation"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                What you do (occupation / role)
              </label>
              <input
                id="acc-occupation"
                type="text"
                maxLength={80}
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                placeholder="e.g. Student, Engineer, Business Owner"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="acc-upi"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Your UPI ID (to receive money)
              </label>
              <input
                id="acc-upi"
                type="text"
                maxLength={100}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={defaultUpiId}
                onChange={(e) => setDefaultUpiId(e.target.value)}
                placeholder="e.g. yourname@okaxis"
                className={`w-full px-3 py-2 text-sm font-mono border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                  !isUpiValid ? 'border-red-400' : 'border-slate-200'
                }`}
              />
            </div>

            <div>
              <label
                htmlFor="acc-budget"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Monthly spending budget (INR)
              </label>
              <input
                id="acc-budget"
                type="number"
                inputMode="decimal"
                min="0"
                step="100"
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                placeholder="e.g. 30000"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 tabular-nums"
              />
            </div>
          </div>

          {saveError && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {saveError}
            </p>
          )}
          {saveMessage && (
            <p className="text-xs font-medium text-emerald-700" role="status">
              {saveMessage}
            </p>
          )}

          <div className="flex items-center justify-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Account Details'}
            </button>
          </div>
        </form>

        {/* Personal Receive QR */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col items-center text-center">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Your Receive QR
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Let anyone scan to pay you directly
          </p>

          <div className="qr-paper mt-4 p-4 border border-slate-200 rounded-xl bg-white">
            {receiveQrLink ? (
              <QRCodeSVG
                value={receiveQrLink}
                size={168}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#0F172A"
              />
            ) : (
              <div className="w-[168px] h-[168px] bg-slate-50 rounded-lg flex items-center justify-center px-4 text-xs text-slate-500 leading-relaxed">
                Add your UPI ID above and save to display your personal QR code.
              </div>
            )}
          </div>

          {cleanUpi && isUpiValid && (
            <button
              type="button"
              onClick={handleCopyUpi}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-mono font-medium text-blue-700 hover:text-blue-800"
            >
              {copiedUpi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedUpi ? 'Copied!' : cleanUpi}
            </button>
          )}
        </section>
      </div>

      {/* Financial Report Section */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Money Report ({periodTitle})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {report.count} {report.count === 1 ? 'entry' : 'entries'} included
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'this_month', label: 'This Month' },
                  { id: 'last_month', label: 'Last Month' },
                  { id: 'all', label: 'All Time' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    period === p.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => exportTransactionsCsv(periodTransactions)}
              disabled={periodTransactions.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              CSV Report
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
          </div>
        </div>

        {/* Summary strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-b border-slate-200">
          <div className="p-5">
            <p className="text-xs text-slate-500">Total received</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
              {formatINR(report.received)}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-slate-500">Total sent</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {formatINR(report.sent)}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-slate-500">Net balance</p>
            <p
              className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
                report.net >= 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {report.net >= 0 ? '+' : ''}
              {formatINR(report.net)}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-slate-500">Pending (pay / receive)</p>
            <p className="mt-1.5 font-mono text-sm font-semibold text-amber-700 tabular-nums">
              {formatINR(report.pendingPay)} /{' '}
              <span className="text-blue-700">{formatINR(report.pendingReceive)}</span>
            </p>
          </div>
        </div>

        {/* Breakdown tables */}
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-4 sm:p-6">
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
              Spending by category
            </h3>
            {report.categories.length === 0 ? (
              <p className="text-xs text-slate-500">No completed spending in this period.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 font-medium">Category</th>
                    <th className="py-2 font-medium text-right">Entries</th>
                    <th className="py-2 font-medium text-right">Share</th>
                    <th className="py-2 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.categories.map((c) => (
                    <tr key={c.name}>
                      <td className="py-2.5 font-medium text-slate-800">{c.name}</td>
                      <td className="py-2.5 text-right text-slate-500 font-mono tabular-nums">
                        {c.count}
                      </td>
                      <td className="py-2.5 text-right text-slate-500 font-mono tabular-nums">
                        {c.share}%
                      </td>
                      <td className="py-2.5 text-right font-medium text-slate-900 font-mono tabular-nums">
                        {formatINR(c.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="p-4 sm:p-6">
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
              Top people & places paid
            </h3>
            {report.topPayees.length === 0 ? (
              <p className="text-xs text-slate-500">No outgoing payments in this period.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 font-medium">Payee / Place</th>
                    <th className="py-2 font-medium text-right">Payments</th>
                    <th className="py-2 font-medium text-right">Total Sent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.topPayees.map((p) => (
                    <tr key={p.name}>
                      <td className="py-2.5 font-medium text-slate-800">{p.name}</td>
                      <td className="py-2.5 text-right text-slate-500 font-mono tabular-nums">
                        {p.count}
                      </td>
                      <td className="py-2.5 text-right font-medium text-slate-900 font-mono tabular-nums">
                        {formatINR(p.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </section>

      <CashflowCard transactions={transactions} />

      {/* Reset / Clear Test Data */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Reset test data
            </h2>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed tabular-nums">
              Clear saved entries to start fresh at ₹0 before tracking real money. Currently{' '}
              {transactions.length} {transactions.length === 1 ? 'transaction' : 'transactions'} and{' '}
              {contactCount} {contactCount === 1 ? 'contact' : 'contacts'}.
            </p>
          </div>
        </div>

        {clearError && (
          <p className="text-xs font-medium text-red-700" role="alert">
            {clearError}
          </p>
        )}

        {clearStep === 'idle' ? (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={transactions.length === 0 || clearing}
              onClick={() => {
                setClearError(null);
                setClearStep('transactions');
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All Transactions (Reset to ₹0)
            </button>

            <button
              type="button"
              disabled={(transactions.length === 0 && contactCount === 0) || clearing}
              onClick={() => {
                setClearError(null);
                setClearStep('all');
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Empty Entire Database
            </button>
          </div>
        ) : (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs font-medium text-red-900">
              {clearStep === 'all'
                ? 'Permanently delete all transactions and saved contacts? Your Google profile and Receive QR stay intact.'
                : 'Permanently delete all transactions and reset all balances to ₹0? Your saved contacts will be kept.'}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={clearing}
                onClick={() => setClearStep('idle')}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={() => handleConfirmClear(clearStep === 'all')}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
              >
                {clearing ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
