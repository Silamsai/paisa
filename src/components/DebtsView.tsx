import { useRef, useState } from 'react';
import { Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { FormSheet } from './FormSheet';
import { PersonAvatar } from './PersonAvatar';
import { clearDebtQuestion, openDebts, type DebtInput } from '../lib/debts';
import { directionFill, FILL } from '../lib/moneyColors';
import { formatDisplayDate, formatINR, todayIso } from '../lib/upi';
import type { Contact, Transaction } from '../types/finance';

interface DebtsViewProps {
  transactions: Transaction[];
  contacts: Contact[];
  /** Opens the form with this amount, when it comes from the calculator. */
  startAmount: number;
  onAdd: (input: DebtInput) => Promise<void>;
  /** Opens the AI chat with this question. */
  onAsk: (question: string) => void;
  onPay: (debt: Transaction, amount: number) => Promise<void>;
  onEdit: (debt: Transaction) => void;
  onDelete: (debt: Transaction) => Promise<void>;
}

const INPUT =
  'w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand';

/** Money borrowed from friends or lent to them, paid back all at once or in parts. */
export function DebtsView({ transactions, contacts, startAmount, onAdd, onAsk, onPay, onEdit, onDelete }: DebtsViewProps) {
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
        style={{ background: FILL.later, color: '#ffffff' }}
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
          style={{ background: '#ffffff', color: '#000000' }}
        >
          <Plus className="w-4 h-4" />
          Add a debt
        </button>
      </section>

      {debts.length === 0 && (
        <div className="bg-white border border-neutral-200 rounded-3xl p-8 text-center">
          <p className="text-sm font-semibold text-neutral-900">No debts</p>
          <p className="mt-1 text-xs text-neutral-500">Add money you borrowed from a friend, or gave to one.</p>
        </div>
      )}

      {groups.map((group) => {
        const items = debts.filter((d) => d.direction === group.direction);
        if (items.length === 0) return null;
        return (
          <section key={group.direction}>
            <h2 className="mb-2 px-1 font-display text-sm font-semibold text-neutral-700">{group.title}</h2>
            <ul className="bg-white border border-neutral-200 rounded-3xl divide-y divide-neutral-100 overflow-hidden">
              {items.map((debt) => {
                const late = Boolean(debt.dueDate) && debt.dueDate < today;
                return (
                  <li key={debt.id} className="p-4">
                    <div className="flex items-start gap-3">
                      <PersonAvatar name={debt.payeeName} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-neutral-900 truncate">{debt.payeeName}</p>
                        <p className={`mt-0.5 text-xs ${late ? 'text-red-700' : 'text-neutral-500'}`}>
                          {debt.dueDate ? `${late ? 'Late, was due' : 'By'} ${formatDisplayDate(debt.dueDate)}` : 'No date'}
                        </p>
                        {debt.notes && <p className="mt-1 text-xs text-neutral-600 break-words">{debt.notes}</p>}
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
                        className="flex-1 sm:flex-none sm:px-6 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-xl"
                      >
                        {group.direction === 'sent' ? 'I paid back' : 'They paid back'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(debt)}
                        aria-label={`Edit debt with ${debt.payeeName}`}
                        className="p-2 flex items-center justify-center text-neutral-600 bg-neutral-100 rounded-xl"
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
                    {group.direction === 'sent' && debt.amount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onAsk(clearDebtQuestion({ name: debt.payeeName, left: debt.amount, dueDate: debt.dueDate }))
                        }
                        className="mt-2 px-3 py-2 inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-700 bg-neutral-100 rounded-xl"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Make a plan to clear this
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {adding && (
        <AddDebt contacts={contacts} startAmount={startAmount} onAdd={onAdd} onAsk={onAsk} onClose={() => setAdding(false)} />
      )}
      {paying && <PayDebt debt={paying} onPay={onPay} onClose={() => setPaying(null)} />}
    </div>
  );
}

function AddDebt({
  contacts,
  startAmount,
  onAdd,
  onAsk,
  onClose,
}: Pick<DebtsViewProps, 'contacts' | 'startAmount' | 'onAdd' | 'onAsk'> & { onClose: () => void }) {
  const [direction, setDirection] = useState<Transaction['direction']>('sent');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState(startAmount > 0 ? String(startAmount) : '');
  const [paid, setPaid] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [movedNow, setMovedNow] = useState(false);
  const planAfter = useRef(false);

  const total = Number(amount);
  const paidBefore = Number(paid);
  const left = total - paidBefore;
  const named = name.trim() !== '' && total > 0;

  const handleSave = async () => {
    const plan = planAfter.current;
    planAfter.current = false;
    await onAdd({ direction, name, amount: total, paid: paidBefore, dueDate, note, movedNow: movedNow && paidBefore === 0 });
    if (plan) onAsk(clearDebtQuestion({ name: name.trim(), left, dueDate }));
  };

  return (
    <FormSheet
      title="Add a debt"
      saveLabel="Save debt"
      onSave={handleSave}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 rounded-xl">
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
            className="py-2 text-sm font-semibold rounded-lg text-neutral-600"
            style={
              direction === value
                ? { background: directionFill(value), color: '#ffffff' }
                : undefined
            }
          >
            {label}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="debt-name" className="block mb-1 text-xs font-medium text-neutral-700">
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
          <label htmlFor="debt-amount" className="block mb-1 text-xs font-medium text-neutral-700">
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
          <label htmlFor="debt-due" className="block mb-1 text-xs font-medium text-neutral-700">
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
      {named && (
        <div>
          <label htmlFor="debt-paid-before" className="block mb-1 text-xs font-medium text-neutral-700">
            {direction === 'sent' ? 'How much you paid until now (₹, optional)' : 'How much they paid until now (₹, optional)'}
          </label>
          <input
            id="debt-paid-before"
            type="number"
            inputMode="decimal"
            min="0"
            max={(total - 0.01).toFixed(2)}
            step="0.01"
            value={paid}
            onChange={(e) => setPaid(e.target.value)}
            className={INPUT}
          />
          {paidBefore > 0 && left > 0 && (
            <p className="mt-1 text-xs text-neutral-600" role="status">
              {formatINR(left)} is left. What was paid before is not added to {direction === 'sent' ? 'Money out' : 'Money in'}.
            </p>
          )}
        </div>
      )}
      <div>
        <label htmlFor="debt-note" className="block mb-1 text-xs font-medium text-neutral-700">
          Details (optional)
        </label>
        <input
          id="debt-note"
          maxLength={320}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What it was for"
          className={INPUT}
        />
      </div>
      {/* A debt that is partly paid didn't start today */}
      {paidBefore === 0 && (
        <label className="flex items-start gap-3 text-sm text-neutral-700">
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
      )}
      {named && direction === 'sent' && (
        <button
          type="button"
          onClick={(e) => {
            const form = e.currentTarget.form;
            if (!form?.reportValidity()) return;
            planAfter.current = true;
            form.requestSubmit();
          }}
          className="px-3 py-2 inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-700 bg-neutral-100 rounded-xl"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Save and make a plan to clear this
        </button>
      )}
    </FormSheet>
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
    <FormSheet
      title={debt.direction === 'sent' ? `I paid ${debt.payeeName}` : `${debt.payeeName} paid me`}
      saveLabel="Save payment"
      onSave={() => onPay(debt, Number(amount))}
      onClose={onClose}
    >
      <div>
        <label htmlFor="debt-paid" className="block mb-1 text-xs font-medium text-neutral-700">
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
      <p className="text-sm text-neutral-600" role="status">
        {left > 0 ? `${formatINR(left)} will be left.` : 'This clears the whole debt.'} It is added to{' '}
        {debt.direction === 'sent' ? 'Money out' : 'Money in'} today.
      </p>
    </FormSheet>
  );
}
