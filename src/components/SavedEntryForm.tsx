import { useState } from 'react';
import { CardPicker, PaidWithPicker } from './PaidWith';
import { FormSheet } from './FormSheet';
import type { CreditCard } from '../lib/cards';
import { categoriesFor } from '../lib/entries';
import type { QuickAddInput } from '../lib/savedEntries';
import { FIELD_LIMITS } from '../lib/validation';
import type { TransactionDirection } from '../types/finance';

const INPUT =
  'w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand';
const LABEL = 'block mb-1 text-xs font-medium text-neutral-700';

export type Example = Pick<QuickAddInput, 'name' | 'direction' | 'category'>;

/** The form for one-tap buttons and for repeating entries. `children` go below the fields. */
export function SavedEntryForm({
  title,
  start,
  isNew,
  examples,
  bothWays,
  cards,
  onSave,
  onClose,
  children,
}: {
  title: string;
  start: QuickAddInput;
  isNew: boolean;
  /** Shown as buttons that fill in the name and category. */
  examples: Example[];
  /** False when only Money out makes sense. */
  bothWays: boolean;
  cards: CreditCard[];
  onSave: (input: QuickAddInput) => Promise<void>;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  const [name, setName] = useState(start.name);
  const [direction, setDirection] = useState<TransactionDirection>(start.direction);
  const [amount, setAmount] = useState(start.amount ? String(start.amount) : '');
  const [category, setCategory] = useState(start.category);
  const [paidWith, setPaidWith] = useState(start.paidWith);
  const [cardId, setCardId] = useState(start.cardId);

  const pickDirection = (next: TransactionDirection) => {
    setDirection(next);
    const options = categoriesFor(next);
    if (!options.includes(category)) setCategory(options[0]);
  };

  return (
    <FormSheet
      title={title}
      saveLabel="Save"
      missing={name.trim() ? '' : 'Type a name first.'}
      onSave={() =>
        onSave({
          name: name.trim(),
          direction,
          amount: Number(amount),
          category,
          paidWith,
          cardId: paidWith === 'Card' ? cardId : '',
        })
      }
      onClose={onClose}
    >
      {isNew && (
        <div className="flex flex-wrap gap-2">
          {examples.map((example) => (
            <button
              key={example.name}
              type="button"
              aria-pressed={name === example.name}
              onClick={() => {
                setName(example.name);
                setDirection(example.direction);
                setCategory(example.category);
              }}
              className="px-3 py-2 text-xs font-semibold rounded-full bg-neutral-100 text-neutral-700"
              style={name === example.name ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
            >
              {example.name}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label htmlFor="saved-name" className={LABEL}>
            Name
          </label>
          <input
            id="saved-name"
            maxLength={FIELD_LIMITS.payeeNameMax}
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={INPUT}
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="saved-amount" className={LABEL}>
            Amount (₹)
          </label>
          <input
            id="saved-amount"
            type="number"
            inputMode="decimal"
            required
            min="0.02"
            max={FIELD_LIMITS.amountMax}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={`${INPUT} font-semibold`}
          />
        </div>
      </div>
      {bothWays && (
        <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 rounded-xl">
          {(
            [
              ['sent', 'Money out'],
              ['received', 'Money in'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={direction === value}
              onClick={() => pickDirection(value)}
              className="py-2 text-xs font-semibold rounded-lg text-neutral-600"
              style={direction === value ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <PaidWithPicker
        label={direction === 'received' ? 'Received in' : 'Paid with'}
        value={paidWith}
        onChange={setPaidWith}
      />
      {paidWith === 'Card' && cards.length > 0 && <CardPicker cards={cards} value={cardId} onChange={setCardId} />}
      <div>
        <label htmlFor="saved-category" className={LABEL}>
          Category
        </label>
        <select id="saved-category" value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT}>
          {categoriesFor(direction).map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </div>
      {children}
    </FormSheet>
  );
}
