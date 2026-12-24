import { useState } from 'react';
import { X } from 'lucide-react';
import { useBackToClose } from '../lib/pages';
import { BankPicker } from './BankPicker';
import { countPastDue, emiTotals, type Emi, type EmiInput } from '../lib/emi';
import { formatDisplayDate, formatINR, todayIso } from '../lib/upi';

interface EmiFormProps {
  /** The EMI being changed, or null for a new one. */
  emi: Emi | null;
  /** What a new one starts as. */
  startKind: Emi['kind'];
  startAmount: number;
  onSave: (input: EmiInput) => Promise<void>;
  onClose: () => void;
}

const INPUT =
  'w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand';

export function EmiForm({ emi, startKind, startAmount, onSave, onClose }: EmiFormProps) {
  const [kind, setKind] = useState(emi?.kind ?? startKind);
  const [what, setWhat] = useState(emi?.what ?? '');
  const [name, setName] = useState(emi?.name ?? '');
  const [loan, setLoan] = useState(emi ? String(emi.loan) : '');
  const [amount, setAmount] = useState(emi || startAmount ? String(emi?.amount ?? startAmount) : '');
  const [count, setCount] = useState(emi ? String(emi.count) : '');
  const [firstDate, setFirstDate] = useState(emi?.firstDate ?? todayIso());
  // Until it is typed, this follows how many EMI dates have passed
  const [typedPaid, setTypedPaid] = useState<string | null>(emi ? String(emi.paid) : null);
  useBackToClose(onClose);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const parts = Math.min(600, Math.max(0, Math.floor(Number(count))));
  const paid = typedPaid ?? String(firstDate ? countPastDue(firstDate, parts, todayIso()) : 0);
  const input: EmiInput = {
    kind,
    what: what.trim(),
    name: name.trim(),
    loan: Number(loan),
    amount: Number(amount),
    count: parts,
    firstDate,
    paid: Number(paid),
  };
  const ready = input.loan > 0 && input.amount > 0 && parts > 0 && firstDate !== '';
  const totals = ready ? emiTotals(input) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.name) {
      setError('Pick the bank or app first.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(input);
      onClose();
    } catch (err) {
      console.error('Saving the EMI failed:', err);
      setError("Couldn't save. Please try again.");
      setSaving(false);
    }
  };

  return (
    <div
      className="sheet-backdrop fixed inset-0 z-50 bg-neutral-950/45 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="emi-title"
    >
      <div className="sheet w-full sm:max-w-lg sm:max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between shrink-0">
          <h2 id="emi-title" className="font-display text-base font-semibold text-neutral-900">
            {kind === 'loan' ? (emi ? 'Edit loan' : 'Add a loan') : emi ? 'Edit EMI' : 'Add an EMI'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 text-neutral-500 rounded-md">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="px-5 pt-4 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 rounded-xl">
            {(
              [
                ['emi', 'EMI (phone, shopping)'],
                ['loan', 'Bank loan'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={kind === value}
                onClick={() => setKind(value)}
                className="py-2 text-xs font-semibold rounded-lg text-neutral-600"
                style={kind === value ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
              >
                {label}
              </button>
            ))}
          </div>
          <BankPicker label="Bank or app" value={name} onChange={setName} />
          <div>
            <label htmlFor="emi-what" className="block mb-1 text-xs font-medium text-neutral-700">
              What for (optional)
            </label>
            <input
              id="emi-what"
              maxLength={40}
              value={what}
              onChange={(e) => setWhat(e.target.value)}
              placeholder={kind === 'loan' ? 'e.g. Home loan' : 'e.g. Phone'}
              className={INPUT}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="emi-loan" className="block mb-1 text-xs font-medium text-neutral-700">
                How much you took (₹)
              </label>
              <input
                id="emi-loan"
                type="number"
                inputMode="decimal"
                required
                min="1"
                max="100000000"
                step="0.01"
                value={loan}
                onChange={(e) => setLoan(e.target.value)}
                placeholder="50000"
                className={INPUT}
              />
            </div>
            <div>
              <label htmlFor="emi-amount" className="block mb-1 text-xs font-medium text-neutral-700">
                You pay every month (₹)
              </label>
              <input
                id="emi-amount"
                type="number"
                inputMode="decimal"
                required
                min="1"
                max="100000000"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="4500"
                className={INPUT}
              />
            </div>
            <div>
              <label htmlFor="emi-count" className="block mb-1 text-xs font-medium text-neutral-700">
                For how many months
              </label>
              <input
                id="emi-count"
                type="number"
                inputMode="numeric"
                required
                min="1"
                max="600"
                value={count}
                onChange={(e) => setCount(e.target.value)}
                placeholder="12"
                className={INPUT}
              />
            </div>
            <div>
              <label htmlFor="emi-paid" className="block mb-1 text-xs font-medium text-neutral-700">
                Already paid
              </label>
              <input
                id="emi-paid"
                type="number"
                inputMode="numeric"
                required
                min="0"
                max={parts || undefined}
                value={paid}
                onChange={(e) => setTypedPaid(e.target.value)}
                className={INPUT}
              />
            </div>
          </div>
          <div>
            <label htmlFor="emi-first" className="block mb-1 text-xs font-medium text-neutral-700">
              First pay date
            </label>
            <input
              id="emi-first"
              type="date"
              required
              value={firstDate}
              onChange={(e) => setFirstDate(e.target.value)}
              className={INPUT}
            />
          </div>

          {totals && (
            <p className="p-3 text-xs leading-relaxed text-neutral-700 bg-brand-soft rounded-xl tabular-nums" role="status">
              You pay back <b>{formatINR(totals.total)}</b> in all
              {totals.extra > 0 && (
                <>
                  , <b>{formatINR(totals.extra)}</b> more than you took
                </>
              )}
              . The last payment is on <b>{formatDisplayDate(totals.lastDate)}</b>.
            </p>
          )}
          {error && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {error}
            </p>
          )}
          <div className="sticky bottom-0 -mx-5 px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-white border-t border-neutral-200 flex gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 text-sm font-semibold rounded-xl disabled:opacity-60"
              style={{ background: 'var(--color-brand)', color: 'var(--color-on-brand)' }}
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
