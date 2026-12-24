import { memo, useCallback, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { CategoryIcon } from './CategoryIcon';
import { PaidWithLabel } from './PaidWith';
import { PersonAvatar } from './PersonAvatar';
import { readPaidWith } from '../lib/paidWith';
import { formatEntryDateTime, formatSignedAmount } from '../lib/upi';
import type { Transaction } from '../types/finance';

export interface EntryActions {
  onEdit: (tx: Transaction) => void;
  onSettle: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => Promise<void>;
}

/** Saved entries. Tapping one shows its details and buttons. */
export function EntryList({ entries, ...actions }: EntryActions & { entries: Transaction[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const toggle = useCallback((id: string) => setOpenId((current) => (current === id ? null : id)), []);
  return (
    <ul className="divide-y divide-neutral-100">
      {entries.map((tx) => (
        <EntryRow
          key={tx.id}
          tx={tx}
          open={openId === tx.id}
          onToggle={toggle}
          {...actions}
        />
      ))}
    </ul>
  );
}

// Rows already on the page are not drawn again when more are added below them
const EntryRow = memo(function EntryRow({
  tx,
  open,
  onToggle,
  onEdit,
  onSettle,
  onDelete,
}: EntryActions & { tx: Transaction; open: boolean; onToggle: (id: string) => void }) {
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const { paidWith, note } = readPaidWith(tx);
  // The row already shows the category when the title is just the name
  const details = [tx.title === tx.payeeName ? '' : tx.category, tx.payeeUpiId, note].filter(Boolean).join(' · ');
  const incoming = tx.direction === 'received';

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(tx);
    } finally {
      setDeleting(false);
    }
  };

  const copyRef = async () => {
    try {
      await navigator.clipboard.writeText(tx.upiRef);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Copying is not allowed here
    }
  };

  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onToggle(tx.id)}
        className="w-full px-4 py-3.5 flex items-center gap-3 text-left active:bg-neutral-50"
      >
        <PersonAvatar name={tx.payeeName} fallback={<CategoryIcon category={tx.category} />} />
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold text-neutral-900 truncate">{tx.title}</span>
          <span className="block text-xs text-neutral-500 truncate mt-0.5">
            {tx.title === tx.payeeName ? tx.category : tx.payeeName}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500 mt-1">
            {formatEntryDateTime(tx)}
            {tx.status === 'completed' && <PaidWithLabel paidWith={paidWith} />}
          </span>
        </span>
        <span className="text-right shrink-0">
          <span
            className={`block font-display text-base font-bold tabular-nums ${
              incoming ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {formatSignedAmount(tx)}
          </span>
          {tx.status === 'pending' && (
            <span className="inline-block mt-1 px-2 py-0.5 text-[11px] font-semibold text-amber-700 bg-amber-50 rounded-full">
              {incoming ? 'To receive' : 'To pay'}
            </span>
          )}
        </span>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3">
          {details && <p className="text-xs text-neutral-600 break-words">{details}</p>}
          {tx.upiRef && (
            <button
              type="button"
              onClick={copyRef}
              className="inline-flex items-center gap-1.5 text-xs text-neutral-600 break-all text-left"
            >
              Ref {tx.upiRef}
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          )}
          <div className="flex gap-2">
            {tx.status === 'pending' && (
              <button
                type="button"
                onClick={() => onSettle(tx)}
                className="flex-1 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-xl"
              >
                {incoming ? 'I got it' : 'I sent it'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onEdit(tx)}
              className="flex-1 py-2 text-xs font-semibold text-brand bg-brand-soft rounded-xl"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="flex-1 py-2 text-xs font-semibold text-red-700 bg-red-50 disabled:opacity-40 rounded-xl"
            >
              Delete
            </button>
          </div>
        </div>
      )}
    </li>
  );
});
