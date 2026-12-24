import { useMemo, useState } from 'react';
import { CheckCircle2, Plus, QrCode, Trash2 } from 'lucide-react';
import { formatDisplayDate, formatINR, todayIso } from '../lib/upi';
import type { Transaction, UpiDraft } from '../types/finance';

interface PendingDuesViewProps {
  transactions: Transaction[];
  onOpenNew: (defaults?: Partial<Transaction>) => void;
  onSettle: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => Promise<void>;
  onStartUpiPay: (draft: Partial<UpiDraft>) => void;
}

function dueLabel(dueDate: string, today: string): { text: string; urgent: boolean } {
  if (!dueDate) return { text: 'No due date', urgent: false };
  if (dueDate < today) return { text: `Overdue · ${formatDisplayDate(dueDate)}`, urgent: true };
  if (dueDate === today) return { text: 'Due today', urgent: true };
  return { text: `Due ${formatDisplayDate(dueDate)}`, urgent: false };
}

export function PendingDuesView({
  transactions,
  onOpenNew,
  onSettle,
  onDelete,
  onStartUpiPay,
}: PendingDuesViewProps) {
  const [tab, setTab] = useState<'all' | 'pay' | 'receive' | 'overdue'>('all');
  const today = todayIso();

  const pendingItems = useMemo(() => {
    return transactions
      .filter((t) => t.status === 'pending')
      .sort((a, b) => {
        const da = a.dueDate || '9999-12-31';
        const db = b.dueDate || '9999-12-31';
        return da.localeCompare(db);
      });
  }, [transactions]);

  const summary = useMemo(() => {
    let toPay = 0;
    let toPayCount = 0;
    let toReceive = 0;
    let toReceiveCount = 0;
    let overdue = 0;

    for (const item of pendingItems) {
      if (item.direction === 'sent') {
        toPay += item.amount;
        toPayCount += 1;
      } else {
        toReceive += item.amount;
        toReceiveCount += 1;
      }
      if (item.dueDate && item.dueDate < today) overdue += 1;
    }

    return { toPay, toPayCount, toReceive, toReceiveCount, net: toReceive - toPay, overdue };
  }, [pendingItems, today]);

  const visible = useMemo(() => {
    return pendingItems.filter((item) => {
      if (tab === 'pay') return item.direction === 'sent';
      if (tab === 'receive') return item.direction === 'received';
      if (tab === 'overdue') return Boolean(item.dueDate && item.dueDate < today);
      return true;
    });
  }, [pendingItems, tab, today]);

  return (
    <div className="space-y-6">
      {/* 3-column Pending Position */}
      <section className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-slate-200 border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-white p-4 sm:p-6">
          <p className="text-xs font-medium text-slate-500">You need to pay</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold text-amber-700 tabular-nums">
            {formatINR(summary.toPay)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {summary.toPayCount} pending outgoing
          </p>
        </div>
        <div className="bg-white p-4 sm:p-6">
          <p className="text-xs font-medium text-slate-500">Coming to you</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold text-blue-700 tabular-nums">
            {formatINR(summary.toReceive)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {summary.toReceiveCount} expected incoming
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-white p-4 sm:p-6">
          <p className="text-xs font-medium text-slate-500">Net pending position</p>
          <p
            className={`mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums ${
              summary.net >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {summary.net >= 0 ? '+' : ''}
            {formatINR(summary.net)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {summary.overdue > 0 ? `${summary.overdue} overdue right now` : 'Nothing overdue'}
          </p>
        </div>
      </section>

      {/* Filter & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-full overflow-x-auto no-scrollbar flex items-center p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              { id: 'all', label: `All (${pendingItems.length})` },
              { id: 'pay', label: `To Pay (${summary.toPayCount})` },
              { id: 'receive', label: `To Receive (${summary.toReceiveCount})` },
              { id: 'overdue', label: `Overdue (${summary.overdue})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="w-full sm:w-auto grid grid-cols-2 sm:flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenNew({ status: 'pending', direction: 'sent' })}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Pending Bill
          </button>
          <button
            type="button"
            onClick={() => onOpenNew({ status: 'pending', direction: 'received' })}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Money Owed to Me
          </button>
        </div>
      </div>

      {/* Pending list */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {visible.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900">All clear here</p>
            <p className="mt-1 text-xs text-slate-500">
              No pending items match this view. Track bills to pay or money lent to friends so nothing slips through.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((item) => {
              const due = dueLabel(item.dueDate, today);
              const isOutgoing = item.direction === 'sent';
              return (
                <li
                  key={item.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                      <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                      <span
                        className={`text-xs font-medium ${
                          isOutgoing ? 'text-amber-700' : 'text-blue-700'
                        }`}
                      >
                        {isOutgoing ? 'You owe' : 'Owes you'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      {item.payeeName}
                      {item.payeeUpiId ? ` · ${item.payeeUpiId}` : ''} · {item.category}
                    </p>
                    <p
                      className={`text-xs mt-1 ${
                        due.urgent ? 'text-red-700 font-medium' : 'text-slate-500'
                      }`}
                    >
                      {due.text}
                      {item.notes ? ` · ${item.notes}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 shrink-0">
                    <span
                      className={`font-mono text-lg font-semibold tabular-nums w-full sm:w-auto sm:mr-1 ${
                        isOutgoing ? 'text-slate-900' : 'text-emerald-700'
                      }`}
                    >
                      {isOutgoing ? '' : '+'}
                      {formatINR(item.amount)}
                    </span>

                    {isOutgoing && (
                      <button
                        type="button"
                        onClick={() =>
                          onStartUpiPay({
                            payeeName: item.payeeName,
                            payeeUpiId: item.payeeUpiId,
                            amount: String(item.amount),
                            note: item.title,
                            category: item.category,
                            contactId: item.contactId,
                            pendingTransactionId: item.id,
                          })
                        }
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        Pay via UPI
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onSettle(item)}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Settled
                    </button>

                    <button
                      type="button"
                      onClick={() => onDelete(item)}
                      aria-label="Delete pending entry"
                      className="p-2 flex items-center justify-center text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
