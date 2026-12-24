import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { CategoryIcon } from './CategoryIcon';
import { SavedEntryForm, type Example } from './SavedEntryForm';
import type { CreditCard } from '../lib/cards';
import { FILL } from '../lib/moneyColors';
import { sumOf } from '../lib/owed';
import { nextDate, type Repeating, type RepeatingInput } from '../lib/savedEntries';
import { formatDisplayDate, formatINR, todayIso } from '../lib/upi';

interface RepeatingViewProps {
  items: Repeating[];
  cards: CreditCard[];
  /** What the last entry was paid with. */
  lastPaidWith: string;
  onSave: (id: string | null, input: RepeatingInput) => Promise<void>;
  onDelete: (item: Repeating) => Promise<void>;
}

const EXAMPLES: Example[] = [
  { name: 'Rent', direction: 'sent', category: 'Rent & Housing' },
  { name: 'Recharge', direction: 'sent', category: 'Utilities & Bills' },
  { name: 'Netflix', direction: 'sent', category: 'Subscriptions' },
  { name: 'Internet', direction: 'sent', category: 'Utilities & Bills' },
  { name: 'Salary', direction: 'received', category: 'Salary & Income' },
];

/** Entries that Paisa adds by itself every month. */
export function RepeatingView({ items, cards, lastPaidWith, onSave, onDelete }: RepeatingViewProps) {
  const [editing, setEditing] = useState<Repeating | 'new' | null>(null);
  const total = (direction: Repeating['direction']) =>
    sumOf(items.filter((item) => item.direction === direction), (item) => item.amount);
  const sorted = [...items].sort((a, b) => nextDate(a).localeCompare(nextDate(b)));

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <section className="rounded-3xl p-5" style={{ background: FILL.people, color: '#ffffff' }}>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ['In every month', total('received')],
              ['Out every month', total('sent')],
            ] as const
          ).map(([label, amount]) => (
            <div key={label} className="min-w-0">
              <p className="text-xs font-medium">{label}</p>
              <p className="mt-0.5 font-display text-2xl font-bold tabular-nums break-words">{formatINR(amount)}</p>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setEditing('new')}
          className="mt-4 w-full sm:w-auto sm:px-8 py-3 inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-2xl"
          style={{ background: '#ffffff', color: '#0f172a' }}
        >
          <Plus className="w-4 h-4" />
          Add a monthly one
        </button>
      </section>

      {items.length === 0 && (
        <div className="bg-white border border-neutral-200 rounded-3xl p-8 text-center">
          <p className="text-sm font-semibold text-neutral-900">Nothing repeats yet</p>
          <p className="mt-1 text-xs text-neutral-500">
            Add rent, recharge, Netflix or salary once. Paisa saves it on its day every month. EMIs and card bills have
            their own pages.
          </p>
        </div>
      )}

      {sorted.length > 0 && (
        <ul className="bg-white border border-neutral-200 rounded-3xl divide-y divide-neutral-100">
          {sorted.map((item) => (
            <li key={item.id} className="p-4 flex items-center gap-3">
              <CategoryIcon category={item.category} />
              <div className="flex-1 min-w-0">
                <h2 className="text-sm font-semibold text-neutral-900 truncate">{item.name}</h2>
                <p className="text-xs text-neutral-500">Next on {formatDisplayDate(nextDate(item))}</p>
                <p
                  className={`text-sm font-bold tabular-nums ${item.direction === 'received' ? 'text-emerald-700' : 'text-red-700'}`}
                >
                  {item.direction === 'received' ? '+' : '-'}
                  {formatINR(item.amount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(item)}
                aria-label={`Edit ${item.name}`}
                className="p-2.5 text-neutral-600 bg-neutral-100 rounded-xl"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(item)}
                aria-label={`Delete ${item.name}`}
                className="p-2.5 text-red-700 bg-red-50 rounded-xl"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <RepeatingForm
          item={editing === 'new' ? null : editing}
          cards={cards}
          lastPaidWith={lastPaidWith}
          onSave={onSave}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function RepeatingForm({
  item,
  cards,
  lastPaidWith,
  onSave,
  onClose,
}: {
  item: Repeating | null;
  onClose: () => void;
} & Pick<RepeatingViewProps, 'cards' | 'lastPaidWith' | 'onSave'>) {
  const today = todayIso();
  const [date, setDate] = useState(item ? nextDate(item) : today);

  return (
    <SavedEntryForm
      title={item ? 'Edit monthly entry' : 'Add a monthly entry'}
      isNew={!item}
      start={item ?? { name: '', direction: 'sent', amount: 0, category: 'Rent & Housing', paidWith: lastPaidWith, cardId: '' }}
      examples={EXAMPLES}
      bothWays
      cards={cards}
      onSave={(input) =>
        onSave(item?.id ?? null, {
          ...input,
          // Keeps a day like the 31st when the date was not changed
          ...(item && date === nextDate(item)
            ? { firstDate: item.firstDate, done: item.done }
            : { firstDate: date, done: 0 }),
        })
      }
      onClose={onClose}
    >
      <div>
        <label htmlFor="repeat-date" className="block mb-1 text-xs font-medium text-neutral-700">
          Next date
        </label>
        <input
          id="repeat-date"
          type="date"
          required
          min={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
        />
        <p className="mt-1 text-xs text-neutral-500">
          Added on this day every month. If the amount changes one month, edit that entry in History.
        </p>
      </div>
    </SavedEntryForm>
  );
}
