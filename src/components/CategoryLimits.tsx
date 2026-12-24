import { useState } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import { CategoryIcon } from './CategoryIcon';
import { FormSheet } from './FormSheet';
import type { LimitUse } from '../lib/categoryLimits';
import { categoriesFor } from '../lib/entries';
import { formatINR } from '../lib/upi';

const INPUT =
  'w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand';
const LABEL = 'block mb-1 text-xs font-medium text-neutral-700';
const BAR = { ok: '#15803d', near: '#c2410c', over: '#dc2626' };

export function limitText({ limit, spent }: LimitUse): string {
  const left = limit - spent;
  return left >= 0 ? `${formatINR(left)} left` : `${formatINR(-left)} over`;
}

/** A limit for food, one for shopping and so on. */
export function CategoryLimits({
  uses,
  onSave,
}: {
  uses: LimitUse[];
  /** 0 removes the limit. */
  onSave: (category: string, limit: number) => Promise<void>;
}) {
  const [editing, setEditing] = useState<LimitUse | 'new' | null>(null);
  const open = categoriesFor('sent').filter((category) => !uses.some((use) => use.category === category));

  return (
    <section className="bg-white border border-neutral-200 rounded-3xl p-5">
      <h2 className="font-display text-base font-semibold text-neutral-900">Limit for each category</h2>
      <p className="mt-1 text-xs text-neutral-500">
        For example ₹5,000 for food. Paisa warns you when you get close, and again when you cross it.
      </p>
      {uses.length > 0 && (
        <ul className="mt-3 divide-y divide-neutral-100">
          {uses.map((use) => (
            <li key={use.id}>
              <button
                type="button"
                onClick={() => setEditing(use)}
                aria-label={`Change the ${use.category} limit`}
                className="w-full py-3 flex items-center gap-3 text-left"
              >
                <CategoryIcon category={use.category} />
                <span className="flex-1 min-w-0">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-neutral-900 truncate">{use.category}</span>
                    <span
                      className={`text-sm font-semibold tabular-nums whitespace-nowrap ${
                        use.state === 'over' ? 'text-red-700' : use.state === 'near' ? 'text-amber-700' : 'text-neutral-900'
                      }`}
                    >
                      {limitText(use)}
                    </span>
                  </span>
                  <span className="block mt-1.5 h-2 bg-neutral-100 rounded-full overflow-hidden">
                    <span
                      className="block h-full rounded-full"
                      style={{ width: `${Math.min(100, (use.spent / use.limit) * 100)}%`, background: BAR[use.state] }}
                    />
                  </span>
                  <span className="block mt-1 text-xs text-neutral-500 tabular-nums">
                    Spent {formatINR(use.spent)} of {formatINR(use.limit)}
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 shrink-0 text-neutral-400" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {open.length > 0 && (
        <button
          type="button"
          onClick={() => setEditing('new')}
          className="mt-3 w-full py-3 inline-flex items-center justify-center gap-2 text-sm font-semibold text-brand bg-brand-soft rounded-2xl"
        >
          <Plus className="w-4 h-4" />
          Add a category limit
        </button>
      )}

      {editing && (
        <LimitForm
          use={editing === 'new' ? null : editing}
          categories={open}
          onSave={onSave}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}

function LimitForm({
  use,
  categories,
  onSave,
  onClose,
}: {
  use: LimitUse | null;
  /** Categories without a limit. */
  categories: string[];
  onSave: (category: string, limit: number) => Promise<void>;
  onClose: () => void;
}) {
  const [category, setCategory] = useState(use?.category ?? categories[0]);
  const [amount, setAmount] = useState(use ? String(use.limit) : '');

  return (
    <FormSheet
      title={use ? `${use.category} limit` : 'New category limit'}
      saveLabel="Save limit"
      onSave={() => onSave(category, Number(amount))}
      onClose={onClose}
    >
      {!use && (
        <div>
          <label htmlFor="limit-category" className={LABEL}>
            Category
          </label>
          <select id="limit-category" value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT}>
            {categories.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label htmlFor="category-amount" className={LABEL}>
          Most you want to spend in a month (₹)
        </label>
        <input
          id="category-amount"
          type="number"
          inputMode="decimal"
          required
          min="1"
          max="100000000"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="5000"
          className={`${INPUT} font-semibold`}
        />
      </div>
      {use && (
        <button
          type="button"
          onClick={async () => {
            await onSave(use.category, 0);
            onClose();
          }}
          className="py-1 text-sm font-medium text-red-700"
        >
          Remove this limit
        </button>
      )}
    </FormSheet>
  );
}
