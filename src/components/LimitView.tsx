import { useEffect, useState } from 'react';
import { CategoryLimits } from './CategoryLimits';
import type { LimitUse } from '../lib/categoryLimits';
import { FILL } from '../lib/moneyColors';
import { formatINR } from '../lib/upi';

interface LimitViewProps {
  /** 0 when the limit is off. */
  limit: number;
  spent: number;
  onSave: (limit: number) => Promise<void>;
  categories: LimitUse[];
  onSaveCategory: (category: string, limit: number) => Promise<void>;
}

/** Optional spending limits for each month, for everything together and for each category. */
export function LimitView({ limit, spent, onSave, categories, onSaveCategory }: LimitViewProps) {
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => setAmount(limit ? String(limit) : ''), [limit]);

  const save = async (next: number) => {
    setSaving(true);
    setError('');
    try {
      await onSave(next);
    } catch (err) {
      console.error('Saving the limit failed:', err);
      setError("Couldn't save the limit. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const left = limit - spent;
  const now = new Date();
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {limit > 0 && (
        <section
          className="rounded-3xl p-5"
          style={{
            // Green while there is room, orange from 80%, red once it is crossed
            background: left < 0 ? FILL.out : spent >= limit * 0.8 ? FILL.later : FILL.in,
            color: '#ffffff',
          }}
        >
          <p className="text-sm font-medium">{left >= 0 ? 'Left this month' : 'Over your limit by'}</p>
          <p className="mt-0.5 font-display text-3xl font-bold tabular-nums">{formatINR(Math.abs(left))}</p>
          <div className="mt-3 h-2.5 rounded-full overflow-hidden" style={{ boxShadow: 'inset 0 0 0 1px currentColor' }}>
            <div
              className="h-full rounded-full"
              style={{ width: `${Math.min(100, (spent / limit) * 100)}%`, background: 'currentColor' }}
            />
          </div>
          <p className="mt-2 text-xs tabular-nums">
            Spent {formatINR(spent)} of {formatINR(limit)}
            {left > 0 && ` · about ${formatINR(Math.floor(left / daysLeft))} a day`}
          </p>
        </section>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(Number(amount));
        }}
        className="bg-white border border-neutral-200 rounded-3xl p-5"
      >
        <h2 className="font-display text-base font-semibold text-neutral-900">
          {limit > 0 ? 'Change your limit' : 'Set a monthly limit'}
        </h2>
        <p className="mt-1 text-xs text-neutral-500">
          Paisa warns you when your Money out goes over this amount. The count starts again every month.
        </p>
        <label htmlFor="limit-amount" className="block mt-4 mb-1 text-xs font-medium text-neutral-700">
          Most you want to spend in a month (₹)
        </label>
        <input
          id="limit-amount"
          type="number"
          inputMode="decimal"
          required
          min="1"
          max="100000000"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="e.g. 20000"
          className="w-full px-3 py-2.5 text-2xl font-semibold border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand tabular-nums"
        />
        {error && (
          <p className="mt-2 text-xs font-medium text-red-700" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={saving}
          className="mt-4 w-full py-3 text-sm font-semibold rounded-2xl disabled:opacity-60"
          style={{ background: 'var(--color-brand)', color: 'var(--color-on-brand)' }}
        >
          {saving ? 'Saving...' : 'Save limit'}
        </button>
        {limit > 0 && (
          <button
            type="button"
            disabled={saving}
            onClick={() => save(0)}
            className="mt-2 w-full py-3 text-sm font-medium text-red-700"
          >
            Turn off the limit
          </button>
        )}
      </form>

      <CategoryLimits uses={categories} onSave={onSaveCategory} />
    </div>
  );
}
