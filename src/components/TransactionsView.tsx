import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Pencil,
  Plus,
  QrCode,
  Search,
  Trash2,
} from 'lucide-react';
import { exportTransactionsCsv, formatDisplayDate, formatINR } from '../lib/upi';
import {
  CATEGORIES,
  PAYMENT_METHOD_LABELS,
  type Transaction,
  type UpiDraft,
} from '../types/finance';

interface TransactionsViewProps {
  transactions: Transaction[];
  onOpenNew: (defaults?: Partial<Transaction>) => void;
  onEdit: (tx: Transaction) => void;
  onSettle: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => Promise<void>;
  onStartUpiPay: (draft: Partial<UpiDraft>) => void;
}

export function TransactionsView({
  transactions,
  onOpenNew,
  onEdit,
  onSettle,
  onDelete,
  onStartUpiPay,
}: TransactionsViewProps) {
  const [search, setSearch] = useState('');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'sent' | 'received'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'pending'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (directionFilter !== 'all' && tx.direction !== directionFilter) return false;
        if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
        if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
        if (q) {
          const hay =
            `${tx.title} ${tx.payeeName} ${tx.payeeUpiId} ${tx.category} ${tx.upiRef} ${tx.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date)));
  }, [transactions, search, directionFilter, statusFilter, categoryFilter]);

  const totals = useMemo(() => {
    let sent = 0;
    let received = 0;
    for (const tx of filtered) {
      if (tx.direction === 'sent') sent += tx.amount;
      else received += tx.amount;
    }
    return { sent, received };
  }, [filtered]);

  const copyRef = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  const handleDelete = async (tx: Transaction) => {
    setDeletingId(tx.id);
    try {
      await onDelete(tx);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search payee, description, UPI ID, or ref..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="flex-1 lg:flex-none min-w-0 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">All categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => exportTransactionsCsv(filtered)}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={() => onOpenNew()}
              className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Entry
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="w-full sm:w-auto flex flex-col sm:flex-row gap-2">
            <div className="flex items-center p-1 bg-slate-100 rounded-lg">
              {(['all', 'sent', 'received'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setDirectionFilter(dir)}
                  className={`flex-1 sm:flex-none px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    directionFilter === dir
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {dir === 'all' ? 'All flow' : dir === 'sent' ? 'Sent' : 'Received'}
                </button>
              ))}
            </div>

            <div className="flex items-center p-1 bg-slate-100 rounded-lg">
              {(['all', 'completed', 'pending'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`flex-1 sm:flex-none px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'all' ? 'All status' : st === 'completed' ? 'Completed' : 'Pending'}
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {filtered.length} entries · Sent {formatINR(totals.sent)} · Received{' '}
            {formatINR(totals.received)}
          </p>
        </div>
      </div>

      {/* High-density ledger table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900">No matching transactions</p>
            <p className="mt-1 text-xs text-slate-500">
              Adjust your filters or add a new money entry to see it here.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setDirectionFilter('all');
                setStatusFilter('all');
                setCategoryFilter('all');
              }}
              className="mt-4 px-4 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
          <ul className="md:hidden divide-y divide-slate-100">
            {filtered.map((tx) => {
              const isOpen = openId === tx.id;
              return (
                <li key={tx.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenId(isOpen ? null : tx.id)}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left active:bg-slate-50"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-slate-900 truncate">{tx.title}</span>
                      <span className="block text-xs text-slate-500 truncate mt-0.5">
                        {tx.payeeName} · {formatDisplayDate(tx.date)}
                      </span>
                    </span>
                    <span className="text-right shrink-0">
                      <span
                        className={`block font-mono text-sm font-semibold tabular-nums ${
                          tx.direction === 'received' ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {tx.direction === 'received' ? '+' : '-'}
                        {formatINR(tx.amount)}
                      </span>
                      {tx.status === 'pending' && (
                        <span className="block text-xs font-medium text-amber-700 mt-0.5">
                          {tx.direction === 'sent' ? 'To Pay' : 'To Receive'}
                        </span>
                      )}
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 space-y-3">
                      <p className="text-xs text-slate-500 break-words">
                        {tx.category} · {PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                        {tx.payeeUpiId ? ` · ${tx.payeeUpiId}` : ''}
                        {tx.upiRef ? ` · Ref ${tx.upiRef}` : ''}
                        {tx.notes ? ` · ${tx.notes}` : ''}
                      </p>
                      <div className="flex gap-2">
                        {tx.status === 'pending' && tx.direction === 'sent' && (
                          <button
                            type="button"
                            onClick={() =>
                              onStartUpiPay({
                                payeeName: tx.payeeName,
                                payeeUpiId: tx.payeeUpiId,
                                amount: String(tx.amount),
                                note: tx.title,
                                category: tx.category,
                                contactId: tx.contactId,
                                pendingTransactionId: tx.id,
                              })
                            }
                            className="flex-1 text-xs font-medium text-white bg-blue-700 rounded-lg"
                          >
                            Pay
                          </button>
                        )}
                        {tx.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => onSettle(tx)}
                            className="flex-1 text-xs font-medium text-emerald-800 bg-emerald-50 rounded-lg"
                          >
                            Settle
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          className="flex-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(tx)}
                          disabled={deletingId === tx.id}
                          className="flex-1 text-xs font-medium text-red-700 bg-red-50 disabled:opacity-40 rounded-lg"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">Date</th>
                  <th className="py-3 px-4">Description & Payee</th>
                  <th className="py-3 px-4 whitespace-nowrap hidden md:table-cell">Category</th>
                  <th className="py-3 px-4 whitespace-nowrap hidden lg:table-cell">Method & Ref</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Amount</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap align-top">
                      {formatDisplayDate(tx.date)}
                    </td>
                    <td className="py-3 px-4 align-top max-w-[280px]">
                      <p className="font-medium text-slate-900 truncate">{tx.title}</p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {tx.payeeName}
                        {tx.payeeUpiId ? ` · ${tx.payeeUpiId}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap align-top hidden md:table-cell">
                      {tx.category}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap align-top hidden lg:table-cell">
                      <span>{PAYMENT_METHOD_LABELS[tx.paymentMethod]}</span>
                      {tx.upiRef && (
                        <button
                          type="button"
                          onClick={() => copyRef(tx.id, tx.upiRef)}
                          title="Copy reference ID"
                          className="ml-2 inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 hover:text-blue-700"
                        >
                          {tx.upiRef}
                          {copiedId === tx.id ? (
                            <Check className="w-3 h-3 text-emerald-700" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap align-top">
                      <span
                        className={`text-xs font-medium ${
                          tx.status === 'pending'
                            ? 'text-amber-700'
                            : tx.direction === 'received'
                              ? 'text-emerald-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {tx.status === 'pending'
                          ? tx.direction === 'sent'
                            ? 'To Pay'
                            : 'To Receive'
                          : tx.direction === 'received'
                            ? 'Received'
                            : 'Sent'}
                      </span>
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono text-sm font-medium tabular-nums whitespace-nowrap align-top ${
                        tx.direction === 'received' ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {tx.direction === 'received' ? '+' : '-'}
                      {formatINR(tx.amount)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap align-top">
                      <div className="inline-flex items-center gap-1">
                        {tx.status === 'pending' && tx.direction === 'sent' && (
                          <button
                            type="button"
                            onClick={() =>
                              onStartUpiPay({
                                payeeName: tx.payeeName,
                                payeeUpiId: tx.payeeUpiId,
                                amount: String(tx.amount),
                                note: tx.title,
                                category: tx.category,
                                contactId: tx.contactId,
                                pendingTransactionId: tx.id,
                              })
                            }
                            title="Pay via UPI"
                            className="p-1.5 text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                        )}
                        {tx.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => onSettle(tx)}
                            title="Mark settled"
                            className="px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                          >
                            Settle
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          title="Edit entry"
                          aria-label="Edit entry"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(tx)}
                          disabled={deletingId === tx.id}
                          title="Delete entry"
                          aria-label="Delete entry"
                          className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 disabled:opacity-40 rounded-md transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
