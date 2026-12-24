import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, Zap } from 'lucide-react';
import { SavedEntryForm, type Example } from './SavedEntryForm';
import type { CreditCard } from '../lib/cards';
import type { QuickAdd, QuickAddInput } from '../lib/savedEntries';
import { formatINR } from '../lib/upi';

export interface QuickAddCardProps {
  items: QuickAdd[];
  cards: CreditCard[];
  /** What the last entry was paid with. */
  lastPaidWith: string;
  /** Saves an entry for today. */
  onUse: (item: QuickAdd) => Promise<void>;
  onSave: (id: string | null, input: QuickAddInput) => Promise<void>;
  onDelete: (item: QuickAdd) => Promise<void>;
}

const EXAMPLES: Example[] = [
  { name: 'Tea', direction: 'sent', category: 'Food & Dining' },
  { name: 'Lunch', direction: 'sent', category: 'Food & Dining' },
  { name: 'Petrol', direction: 'sent', category: 'Travel & Fuel' },
  { name: 'Milk', direction: 'sent', category: 'Groceries' },
  { name: 'Auto', direction: 'sent', category: 'Travel & Fuel' },
];

/** Buttons on Home that save an entry in one tap. */
export function QuickAddCard({ items, cards, lastPaidWith, onUse, onSave, onDelete }: QuickAddCardProps) {
  const [changing, setChanging] = useState(false);
  const [editing, setEditing] = useState<QuickAdd | 'new' | null>(null);
  // Stops a double tap from saving it twice
  const [busyId, setBusyId] = useState('');
  const sorted = [...items].sort((a, b) => a.name.localeCompare(b.name));

  const use = async (item: QuickAdd) => {
    setBusyId(item.id);
    try {
      await Promise.all([onUse(item), new Promise((resolve) => window.setTimeout(resolve, 700))]);
    } finally {
      setBusyId('');
    }
  };

  return (
    <section aria-label="Quick add" className="bg-white border border-neutral-200 rounded-3xl p-4">
      <div className="px-1 flex items-center justify-between gap-3">
        <h2 className="font-display text-base font-semibold text-neutral-900">Quick add</h2>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => setChanging(!changing)}
            className="px-2 text-xs font-semibold text-brand"
          >
            {changing ? 'Done' : 'Change'}
          </button>
        )}
      </div>
      {items.length === 0 && (
        <p className="mt-1 px-1 text-xs text-neutral-500">
          Make buttons for things you pay often, like Tea ₹20. One tap saves it.
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {sorted.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={busyId === item.id}
            aria-label={`${changing ? 'Edit' : 'Add'} ${item.name} ${formatINR(item.amount)}`}
            onClick={() => (changing ? setEditing(item) : use(item))}
            className="max-w-full min-h-11 px-3.5 inline-flex items-center gap-2 text-sm font-semibold rounded-2xl bg-neutral-100 text-neutral-900 active:scale-[0.96] transition-transform"
          >
            {busyId === item.id ? (
              <Check className="w-4 h-4 shrink-0 text-emerald-700" />
            ) : changing ? (
              <Pencil className="w-4 h-4 shrink-0" />
            ) : (
              <Zap className="w-4 h-4 shrink-0 text-amber-700" />
            )}
            <span className="truncate">{item.name}</span>
            <span className="tabular-nums">{formatINR(item.amount)}</span>
          </button>
        ))}
        {(changing || items.length === 0) && (
          <button
            type="button"
            onClick={() => setEditing('new')}
            className="min-h-11 px-3.5 inline-flex items-center gap-2 text-sm font-semibold rounded-2xl border border-dashed border-neutral-400 text-brand"
          >
            <Plus className="w-4 h-4" />
            New button
          </button>
        )}
      </div>

      {editing && (
        <SavedEntryForm
          title={editing === 'new' ? 'New one-tap button' : 'Edit button'}
          isNew={editing === 'new'}
          start={
            editing === 'new'
              ? { name: '', direction: 'sent', amount: 0, category: 'Food & Dining', paidWith: lastPaidWith, cardId: '' }
              : editing
          }
          examples={EXAMPLES}
          bothWays={false}
          cards={cards}
          onSave={(input) => onSave(editing === 'new' ? null : editing.id, input)}
          onClose={() => setEditing(null)}
        >
          {editing !== 'new' && (
            <button
              type="button"
              onClick={async () => {
                await onDelete(editing);
                setEditing(null);
              }}
              className="py-1 inline-flex items-center gap-2 text-sm font-medium text-red-700"
            >
              <Trash2 className="w-4 h-4" />
              Delete this button
            </button>
          )}
        </SavedEntryForm>
      )}
    </section>
  );
}
