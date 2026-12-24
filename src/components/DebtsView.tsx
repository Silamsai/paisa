import { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { PersonAvatar } from './PersonAvatar';
import { openDebts, type DebtInput } from '../lib/debts';
import { formatDisplayDate, formatINR, todayIso } from '../lib/upi';
import type { Contact, Transaction } from '../types/finance';

interface DebtsViewProps {
  transactions: Transaction[];
  contacts: Contact[];
  /** Opens the form with this amount, when it comes from the calculator. */
  startAmount: number;
  onAdd: (input: DebtInput) => Promise<void>;
  onPay: (debt: Transaction, amount: number) => Promise<void>;
  onEdit: (debt: Transaction) => void;
  onDelete: (debt: Transaction) => Promise<void>;
}

const INPUT =
  'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600';

/** Money borrowed from friends or lent to them, paid back all at once or in parts. */
export function DebtsView({ transactions, contacts, startAmount, onAdd, onPay, onEdit, onDelete }: DebtsViewProps) {
  const [adding, setAdding] = useState(startAmount > 0);
  const [paying, setPaying] = useState<Transaction | null>(null);
  const debts = openDebts(transactions);
  const today = todayIso();
  const total = (direction: Transaction['direction']) =>
    debts.filter((d) => d.direction === direction).reduce((sum, d) => sum + d.amount, 0);

  const groups = [
    { direction: 'sent' as const, title: 'I have to give' },
    { direction: 'received' as const, title: 'They have to give me' },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <section
        className="rounded-3xl p-5"
        style={{ background: '#1d4ed8', color: '#ffffff' }}
      >
        <div className="grid grid-cols-2 gap-3">
          {groups.map((group) => (
            <div key={group.direction} className="min-w-0">
              <p className="text-xs font-medium">{group.title}</p>
              <p className="mt-0.5 font-display text-2xl font-bold tabular-nums break-words">
                {formatINR(total(group.direction))}
              </p>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-4 w-full sm:w-auto sm:px-8 py-3 inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-2xl"
          style={{ background: '#ffffff', color: '#1e40af' }}
        >
          <Plus className="w-4 h-4" />
          Add a debt
        </button>
      </section>

      {debts.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center">
          <p className="text-sm font-semibold text-slate-900">No debts</p>
          <p className="mt-1 text-xs text-slate-500">Add money you borrowed from a friend, or gave to one.</p>
        </div>
      )}

      {groups.map((group) => {
        const items = debts.filter((d) => d.direction === group.direction);
        if (items.length === 0) return null;
        return (
          <section key={group.direction}>
            <h2 className="mb-2 px-1 font-display text-sm font-semibold text-slate-700">{group.title}</h2>
            <ul className="bg-white border border-slate-200 rounded-3xl divide-y divide-slate-100 overflow-hidden">
              {items.map((debt) => {
                const late = Boolean(debt.dueDate) && debt.dueDate < today;
                return (
                  <li key={debt.id} className="p-4">
                    <div className="flex items-start gap-3">
                      <PersonAvatar name={debt.payeeName} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{debt.payeeName}</p>
                        <p className={`mt-0.5 text-xs ${late ? 'text-red-700' : 'text-slate-500'}`}>
                          {debt.dueDate ? `${late ? 'Late, was due' : 'By'} ${formatDisplayDate(debt.dueDate)}` : 'No date'}
                        </p>
                        {debt.notes && <p className="mt-1 text-xs text-slate-600 break-words">{debt.notes}</p>}
                      </div>
                      <p
                        className={`font-display text-base font-bold tabular-nums ${
                          group.direction === 'sent' ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {debt.amount > 0 && formatINR(debt.amount)}
                      </p>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPaying(debt)}
                        className="flex-1 sm:flex-none sm:px-6 py-2 text-xs font-semibold text-blue-700 bg-blue-50 rounded-xl"
                      >
                        {group.direction === 'sent' ? 'I paid back' : 'They paid back'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(debt)}
                        aria-label={`Edit debt with ${debt.payeeName}`}
                        className="p-2 flex items-center justify-center text-slate-600 bg-slate-100 rounded-xl"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(debt)}
                        aria-label={`Delete debt with ${debt.payeeName}`}
                        className="p-2 flex items-center justify-center text-red-700 bg-red-50 rounded-xl"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {adding && (
        <AddDebt contacts={contacts} startAmount={startAmount} onAdd={onAdd} onClose={() => setAdding(false)} />
      )}
      {paying && <PayDebt debt={paying} onPay={onPay} onClose={() => setPaying(null)} />}
    </div>
  );
}

function DebtSheet({
  title,
  saveLabel,
  onSave,
  onClose,
  children,
}: {
  title: string;
  saveLabel: string;
  onSave: () => Promise<void>;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSave();
      onClose();
    } catch (err) {
      console.error('Saving the debt failed:', err);
      setError("Couldn't save. Please try again.");
      setSaving(false);
    }
  };

  return (
    <div
      className="sheet-backdrop fixed inset-0 z-50 bg-slate-950/45 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="debt-title"
    >
      <div className="sheet w-full sm:max-w-lg sm:max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <h2 id="debt-title" className="font-display text-base font-semibold text-slate-900">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 text-slate-500 rounded-md">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="px-5 pt-4 space-y-4 overflow-y-auto">
          {children}
          {error && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {error}
            </p>
          )}
          <div className="sticky bottom-0 -mx-5 px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-white border-t border-slate-200 flex gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-700">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 text-sm font-semibold rounded-xl disabled:opacity-60"
              style={{ background: '#1d4ed8', color: '#ffffff' }}
            >
              {saving ? 'Saving...' : saveLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AddDebt({
  contacts,
  startAmount,
  onAdd,
  onClose,
}: Pick<DebtsViewProps, 'contacts' | 'startAmount' | 'onAdd'> & { onClose: () => void }) {
  const [direction, setDirection] = useState<Transaction['direction']>('sent');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState(startAmount > 0 ? String(startAmount) : '');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [movedNow, setMovedNow] = useState(false);

  return (
    <DebtSheet
      title="Add a debt"
      saveLabel="Save debt"
      onSave={() => onAdd({ direction, name, amount: Number(amount), dueDate, note, movedNow })}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
        {(
          [
            ['sent', 'I have to give'],
            ['received', 'They give me'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={direction === value}
            onClick={() => setDirection(value)}
            className="py-2 text-sm font-semibold rounded-lg text-slate-600"
            style={
              direction === value
                ? { background: '#1d4ed8', color: '#ffffff' }
                : undefined
            }
          >
            {label}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="debt-name" className="block mb-1 text-xs font-medium text-slate-700">
          Friend's name
        </label>
        <input
          id="debt-name"
          required
          maxLength={80}
          list="debt-names"
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={INPUT}
        />
        <datalist id="debt-names">
          {contacts.map((contact) => (
            <option key={contact.id} value={contact.name} />
          ))}
        </datalist>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="debt-amount" className="block mb-1 text-xs font-medium text-slate-700">
            Amount (₹)
          </label>
          <input
            id="debt-amount"
            type="number"
            inputMode="decimal"
            required
            min="1"
            max="100000000"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={INPUT}
          />
        </div>
        <div>
          <label htmlFor="debt-due" className="block mb-1 text-xs font-medium text-slate-700">
            Give back by (optional)
          </label>
          <input
            id="debt-due"
            type="date"
            min={todayIso()}
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className={INPUT}
          />
        </div>
      </div>
      <div>
        <label htmlFor="debt-note" className="block mb-1 text-xs font-medium text-slate-700">
          Details (optional)
        </label>
        <input
          id="debt-note"
          maxLength={370}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What it was for"
          className={INPUT}
        />
      </div>
      <label className="flex items-start gap-3 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={movedNow}
          onChange={(e) => setMovedNow(e.target.checked)}
          className="mt-0.5 w-5 h-5 shrink-0"
        />
        {direction === 'sent'
          ? 'I got this money today. Add it to Money in too.'
          : 'I gave this money today. Add it to Money out too.'}
      </label>
    </DebtSheet>
  );
}

function PayDebt({
  debt,
  onPay,
  onClose,
}: {
  debt: Transaction;
  onPay: DebtsViewProps['onPay'];
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(debt.amount > 0 ? String(debt.amount) : '');
  const left = Math.max(0, debt.amount - Number(amount));
  return (
    <DebtSheet
      title={debt.direction === 'sent' ? `I paid ${debt.payeeName}` : `${debt.payeeName} paid me`}
      saveLabel="Save payment"
      onSave={() => onPay(debt, Number(amount))}
      onClose={onClose}
    >
      <div>
        <label htmlFor="debt-paid" className="block mb-1 text-xs font-medium text-slate-700">
          How much (₹)
        </label>
        <input
          id="debt-paid"
          type="number"
          inputMode="decimal"
          required
          min="0.02"
          max={debt.amount > 0 ? debt.amount : undefined}
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className={`${INPUT} font-semibold`}
        />
      </div>
      <p className="text-sm text-slate-600" role="status">
        {left > 0 ? `${formatINR(left)} will be left.` : 'This clears the whole debt.'} It is added to{' '}
        {debt.direction === 'sent' ? 'Money out' : 'Money in'} today.
      </p>
    </DebtSheet>
  );
}
