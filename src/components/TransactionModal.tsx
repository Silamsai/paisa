import { useEffect, useState, type CSSProperties } from 'react';
import { ArrowDownLeft, ArrowUpRight, ChevronDown, X } from 'lucide-react';
import { PaidWithPicker } from './PaidWith';
import { cardName, type CreditCard } from '../lib/cards';
import { readPaidWith, storePaidWith } from '../lib/paidWith';
import { directionFill, FILL } from '../lib/moneyColors';
import { formatINR, offsetDaysIso, todayIso } from '../lib/upi';
import {
  CATEGORIES,
  type Contact,
  type PaymentMethod,
  type Transaction,
  type TransactionDirection,
  type TransactionStatus,
} from '../types/finance';
import type { TransactionInput } from '../lib/firestoreService';

const INCOME_CATEGORIES = ['Salary & Income', 'Freelance', 'Repayment', 'Debt', 'Family & Friends', 'Other'];
const SPENDING_CATEGORIES = CATEGORIES.filter((c) => c !== 'Salary & Income' && c !== 'Freelance');

function categoriesFor(direction: TransactionDirection): string[] {
  return [...(direction === 'received' ? INCOME_CATEGORIES : SPENDING_CATEGORIES)];
}

function lastPaidWith(transactions: Transaction[]): string {
  const latest = transactions
    .filter((t) => t.status === 'completed')
    .reduce<Transaction | null>(
      (last, t) =>
        !last || (t.createdAt?.toMillis() ?? 0) > (last.createdAt?.toMillis() ?? 0) ? t : last,
      null,
    );
  return latest ? readPaidWith(latest).paidWith : 'Other UPI';
}

interface TransactionModalProps {
  open: boolean;
  mode: 'create' | 'edit' | 'settle';
  initial?: Partial<Transaction>;
  contacts: Contact[];
  cards: CreditCard[];
  /** Past entries, used to suggest names and their usual category. */
  transactions: Transaction[];
  onClose: () => void;
  onSaveCreate: (input: TransactionInput) => Promise<void>;
  onSaveEdit: (
    id: string,
    input: Omit<TransactionInput, 'status'>,
    currentStatus: TransactionStatus,
  ) => Promise<void>;
  onConfirmSettle: (
    id: string,
    options: {
      /** For a reminder saved without an amount. 0 when there is nothing to add. */
      addedAmount: number;
      upiRef: string; paymentMethod: PaymentMethod; date: string; notes: string },
  ) => Promise<void>;
}

export function TransactionModal({
  open,
  mode,
  initial,
  contacts,
  cards,
  transactions,
  onClose,
  onSaveCreate,
  onSaveEdit,
  onConfirmSettle,
}: TransactionModalProps) {
  const [title, setTitle] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [payeeUpiId, setPayeeUpiId] = useState('');
  const [contactId, setContactId] = useState('');
  // The credit card it was paid with, or '' for a debit card and everything else
  const [cardId, setCardId] = useState('');
  const [direction, setDirection] = useState<TransactionDirection>('sent');
  const [status, setStatus] = useState<TransactionStatus>('completed');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('Food & Dining');
  const [paidWith, setPaidWith] = useState('Other UPI');
  const [upiRef, setUpiRef] = useState('');
  const [date, setDate] = useState(todayIso());
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showMore, setShowMore] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(initial?.title || '');
    setPayeeName(initial?.payeeName || '');
    setPayeeUpiId(initial?.payeeUpiId || '');
    const savedCard = cards.some((card) => card.id === initial?.contactId);
    setCardId(savedCard ? initial!.contactId! : '');
    setContactId(savedCard ? '' : initial?.contactId || '');
    setDirection(initial?.direction || 'sent');
    setStatus(initial?.status || 'completed');
    setAmount(initial?.amount ? String(initial.amount) : '');
    setCategory(initial?.category || (initial?.direction === 'received' ? 'Salary & Income' : 'Food & Dining'));
    const saved = readPaidWith({
      paymentMethod: initial?.paymentMethod || 'upi',
      notes: initial?.notes || '',
    });
    // A new entry starts with whatever was used last
    const isNew = mode === 'settle' || (mode === 'create' && !initial?.notes && !initial?.paymentMethod);
    setPaidWith(isNew ? lastPaidWith(transactions) : saved.paidWith);
    setUpiRef(initial?.upiRef || '');
    setDate(mode === 'settle' ? todayIso() : initial?.date || todayIso());
    setDueDate(initial?.dueDate || (mode === 'create' && initial?.status === 'pending' ? offsetDaysIso(1) : ''));
    setNotes(saved.note);
    setShowMore(mode === 'edit' && initial?.status !== 'pending');
    setError(null);
    // Only when the form opens, so new data arriving doesn't reset what is being typed
  }, [open, mode, initial]);

  if (!open) return null;

  // A pending entry is a reminder for its due date
  const isReminder = status === 'pending';

  // Only days still to come, but a late reminder may keep its old date when edited
  const today = todayIso();
  const earliestReminder = !isReminder
    ? undefined
    : initial?.dueDate && initial.dueDate < today
      ? initial.dueDate
      : today;
  const settleWithoutAmount = mode === 'settle' && !initial?.amount;

  const names = Array.from(
    new Map(
      [...contacts.map((c) => c.name), ...transactions.map((t) => t.payeeName)].map(
        (name) => [name.trim().toLowerCase(), name.trim()] as const,
      ),
    ).values(),
  );

  const handleNameChange = (name: string) => {
    setPayeeName(name);
    const key = name.trim().toLowerCase();
    const contact = contacts.find((c) => c.name.trim().toLowerCase() === key);
    if (contact) {
      setContactId(contact.id);
      setPayeeUpiId(contact.upiId);
    } else if (contactId) {
      setContactId('');
      setPayeeUpiId('');
    }
    // Use the category from the latest entry with this person or place
    const latest = transactions
      .filter((t) => t.direction === direction && t.payeeName.trim().toLowerCase() === key)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (latest) setCategory(latest.category);
    else if (contact && direction === 'sent') setCategory(contact.category);
  };

  const handleDirectionChange = (next: TransactionDirection) => {
    setDirection(next);
    const options = categoriesFor(next);
    if (!options.includes(category)) setCategory(options[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // The description is optional, so fall back to who the money involved
    const savedTitle = title.trim() || payeeName;
    const payment = 
      isReminder && mode !== 'settle'
        ? { paymentMethod: 'upi' as const, notes }
        : storePaidWith(paidWith, notes);
    const linkedTo = paidWith === 'Card' && !isReminder && cardId ? cardId : contactId;
    setError(null);
    setSaving(true);
    try {
      if (mode === 'settle' && initial?.id) {
        await onConfirmSettle(initial.id, {
          addedAmount: settleWithoutAmount ? Number(amount) : 0,
          upiRef,
          ...payment,
          date,
        });
      } else if (mode === 'edit' && initial?.id && initial.status) {
        await onSaveEdit(
          initial.id,
          {
            title: savedTitle,
            payeeName,
            payeeUpiId,
            contactId: linkedTo,
            direction,
            amount: Number(amount),
            category,
            ...payment,
            upiRef,
            date,
            dueDate: status === 'pending' ? dueDate : '',
          },
          initial.status,
        );
      } else {
        await onSaveCreate({
          title: savedTitle,
          payeeName,
          payeeUpiId,
          contactId: linkedTo,
          direction,
          status,
          amount: Number(amount),
          category,
          ...payment,
          upiRef,
          date,
          dueDate: status === 'pending' ? dueDate : '',
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save entry.');
    } finally {
      setSaving(false);
    }
  };

  // Older entries may hold a category that isn't offered for this direction
  const categoryOptions = categoriesFor(direction);
  if (category && !categoryOptions.includes(category)) categoryOptions.push(category);

  const heading =
    mode === 'settle'
      ? initial?.direction === 'received'
        ? 'Money received'
        : 'Money sent'
      : mode === 'edit'
        ? isReminder
          ? 'Edit reminder'
          : 'Edit entry'
        : isReminder
          ? 'New reminder'
          : direction === 'received'
          ? 'Add money in'
          : 'Add money out';

  const incoming = (mode === 'settle' ? initial?.direction : direction) === 'received';
  const fill = incoming ? FILL.in : FILL.out;
  const HeadingIcon = incoming ? ArrowDownLeft : ArrowUpRight;

  return (
    <div
      className="sheet-backdrop fixed inset-0 z-50 bg-neutral-950/45 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div
        className="money-form sheet w-full sm:max-w-lg bg-white border border-neutral-200 rounded-t-2xl sm:rounded-xl overflow-hidden sm:max-h-[92dvh] flex flex-col"
        style={{ '--accent': incoming ? '#15803d' : '#dc2626' } as CSSProperties}
      >
        <div
          className="px-6 py-4 flex items-center justify-between gap-4 shrink-0"
          style={{ background: fill, color: '#ffffff' }}
        >
          <h2 id="tx-modal-title" className="flex items-center gap-2.5 font-display text-lg font-semibold">
            <HeadingIcon className="w-5 h-5" aria-hidden="true" />
            {heading}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 flex items-center justify-center hover:bg-black/15 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-5 pt-5 sm:px-6 space-y-4 overflow-y-auto">
          {mode === 'settle' ? (
            <>
              <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-lg">
                <p className="text-sm font-medium text-neutral-900">{initial?.title}</p>
                <p className="text-xs text-neutral-600 mt-0.5">
                  {initial?.payeeName}
                  {initial?.amount ? ` · ${formatINR(initial.amount)}` : ''}
                </p>
              </div>
              {settleWithoutAmount && (
                <div>
                  <label htmlFor="tx-settle-amount" className="block text-xs font-medium text-neutral-700 mb-1">
                    How much was it? (₹, optional)
                  </label>
                  <input
                    id="tx-settle-amount"
                    type="number"
                    inputMode="decimal"
                    min="0.02"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0"
                    className={`w-full px-3 py-2.5 text-2xl font-mono font-semibold ${incoming ? 'text-emerald-700' : 'text-red-700'} border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand tabular-nums`}
                  />
                </div>
              )}
              <PaidWithPicker
                label={initial?.direction === 'received' ? 'Received in' : 'Paid with'}
                value={paidWith}
                onChange={setPaidWith}
              />
              <div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  UPI Ref / UTR (optional)
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={upiRef}
                  onChange={(e) => setUpiRef(e.target.value)}
                  placeholder="12-digit UTR number"
                  className="w-full px-3 py-2 text-sm font-mono border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Notes</label>
                <input
                  type="text"
                  maxLength={370}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional settlement note"
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 p-1 bg-neutral-100 rounded-lg">
                {(['received', 'sent'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={direction === d}
                    onClick={() => handleDirectionChange(d)}
                    className="px-3 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap text-neutral-600"
                    style={
                      direction === d
                        ? { background: directionFill(d), color: '#ffffff' }
                        : undefined
                    }
                  >
                    {isReminder
                      ? d === 'sent'
                        ? 'To send'
                        : 'Coming to me'
                      : d === 'sent'
                        ? 'Money out'
                        : 'Money in'}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="tx-amount" className="block text-xs font-medium text-neutral-700 mb-1">
                  {isReminder ? 'Amount (₹), optional' : 'Amount (₹)'}
                </label>
                <input
                  id="tx-amount"
                  type="number"
                  inputMode="decimal"
                  required={!isReminder}
                  min="0.02"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className={`w-full px-3 py-2.5 text-2xl font-mono font-semibold ${incoming ? 'text-emerald-700' : 'text-red-700'} border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand tabular-nums`}
                />
              </div>

              <div>
                <label htmlFor="tx-name" className="block text-xs font-medium text-neutral-700 mb-1">
                  {isReminder
                    ? direction === 'sent'
                      ? 'Send to'
                      : 'Coming from'
                    : direction === 'sent'
                      ? 'Paid to'
                      : 'Came from'}
                </label>
                <input
                  id="tx-name"
                  type="text"
                  required
                  maxLength={80}
                  list="tx-names"
                  autoComplete="off"
                  value={payeeName}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Person or shop name"
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
                />
                <datalist id="tx-names">
                  {names.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              {!isReminder && (
                <PaidWithPicker
                  label={direction === 'received' ? 'Received in' : 'Paid with'}
                  value={paidWith}
                  onChange={setPaidWith}
                />
              )}

              {!isReminder && paidWith === 'Card' && cards.length > 0 && (
                <div role="group" aria-label="Which card">
                  <p className="mb-1 text-xs font-medium text-neutral-700">Which card</p>
                  <div className="flex flex-wrap gap-1.5">
                    {[...cards.map((card) => ({ id: card.id, name: cardName(card) })), { id: '', name: 'Debit card' }].map(
                      ({ id, name }) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={cardId === id}
                          onClick={() => setCardId(id)}
                          className="max-w-full px-3 py-2 text-xs font-semibold rounded-xl bg-neutral-100 text-neutral-700 truncate"
                          style={cardId === id ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
                        >
                          {name}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-neutral-700 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0">
                  <label htmlFor="tx-date" className="block text-xs font-medium text-neutral-700 mb-1">
                    {isReminder ? 'Remind me on' : 'Date'}
                  </label>
                  <input
                    id="tx-date"
                    type="date"
                    min={earliestReminder}
                    required={!isReminder || mode === 'create'}
                    value={isReminder ? dueDate : date}
                    onChange={(e) => (isReminder ? setDueDate : setDate)(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="tx-notes" className="block text-xs font-medium text-neutral-700 mb-1">Note (optional)</label>
                <input
                  id="tx-notes"
                  type="text"
                  maxLength={370}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Type anything to remember"
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>

              <button
                type="button"
                aria-expanded={showMore}
                onClick={() => setShowMore((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-brand"
              >
                <ChevronDown className={`w-4 h-4 transition-transform ${showMore ? 'rotate-180' : ''}`} />
                {showMore ? 'Fewer details' : 'More details'}
              </button>

              {showMore && (
                <>
                  <div className="flex items-center p-1 bg-neutral-100 rounded-lg">
                    {(['completed', 'pending'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        disabled={mode === 'edit'}
                        onClick={() => {
                          setStatus(s);
                          if (s === 'pending' && !dueDate) setDueDate(offsetDaysIso(1));
                        }}
                        className="flex-1 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap text-neutral-600 disabled:opacity-60"
                        style={status === s ? { background: s === 'pending' ? FILL.later : fill, color: '#ffffff' } : undefined}
                      >
                        {s === 'completed' ? 'Already done' : 'Remind me later'}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">Description (optional)</label>
                    <input
                      type="text"
                      maxLength={120}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Monthly rent, Groceries, Freelance invoice"
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
                    />
                  </div>

                  <div>
                    {!isReminder && (
                      <div>
                        <label className="block text-xs font-medium text-neutral-700 mb-1">
                          UPI Ref / UTR (optional)
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={upiRef}
                          onChange={(e) => setUpiRef(e.target.value)}
                          placeholder="Reference number"
                          className="w-full px-3 py-2 text-sm font-mono border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      UPI ID (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={payeeUpiId}
                      onChange={(e) => setPayeeUpiId(e.target.value)}
                      placeholder="name@okaxis"
                      className="w-full px-3 py-2 text-sm font-mono border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
                    />
                  </div>

                </>
              )}
            </>
          )}

          {error && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {error}
            </p>
          )}

          <div className="sticky bottom-0 -mx-5 sm:-mx-6 px-5 sm:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-white border-t border-neutral-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 sm:flex-none px-5 py-2.5 text-sm font-semibold disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
              style={{ background: fill, color: '#ffffff' }}
            >
              {saving
                ? 'Saving...'
                : mode === 'settle'
                  ? 'Save'
                  : mode === 'edit'
                    ? 'Save Changes'
                    : isReminder
                      ? 'Save Reminder'
                      : 'Save Entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
