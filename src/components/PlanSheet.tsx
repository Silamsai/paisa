import { useState } from 'react';
import { FormSheet } from './FormSheet';
import type { monthPlan } from '../lib/owed';
import { formatINR } from '../lib/upi';

const GOALS = ['Food and home', 'Savings', 'Emergency money', 'Family', 'Travel', 'Shopping and fun', 'Pay loans faster'];

/** Shows what is free this month, then asks the AI chat to split it. */
export function PlanSheet({
  plan,
  onAsk,
  onClose,
}: {
  plan: ReturnType<typeof monthPlan>;
  onAsk: (question: string) => void;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(plan.free > 0 ? String(Math.floor(plan.free)) : '');
  const [goals, setGoals] = useState(GOALS.slice(0, 3));
  const lines = (
    [
      ['Left this month', plan.balance],
      ['EMIs and loans to pay', -plan.loans],
      ['Old card bills', -plan.cards],
      ['Debts', -plan.debts],
      ['Reminders to send', -plan.reminders],
    ] as const
  ).filter(([, value], index) => index === 0 || value !== 0);

  return (
    <FormSheet
      title="Split my money"
      saveLabel="Plan it in chat"
      onSave={async () =>
        onAsk(
          `Split ${formatINR(Number(amount))} for me this month${goals.length > 0 ? ` between: ${goals.join(', ')}` : ''}. Tell me how much for each and why.`,
        )
      }
      onClose={onClose}
    >
      <dl className="p-3 space-y-1.5 text-sm bg-slate-50 rounded-xl">
        {lines.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 text-slate-700">
            <dt>{label}</dt>
            <dd className="font-medium tabular-nums">{formatINR(value)}</dd>
          </div>
        ))}
        <div className="pt-1.5 flex justify-between gap-3 font-bold text-slate-900 border-t border-slate-200">
          <dt>Free to use</dt>
          <dd className="tabular-nums">{formatINR(plan.free)}</dd>
        </div>
      </dl>
      <div>
        <label htmlFor="plan-amount" className="block mb-1 text-xs font-medium text-slate-700">
          How much to split (₹)
        </label>
        <input
          id="plan-amount"
          type="number"
          inputMode="decimal"
          required
          min="1"
          max="100000000"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-full px-3 py-2 text-sm font-semibold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>
      <div role="group" aria-label="What for">
        <p className="mb-1.5 text-xs font-medium text-slate-700">What for</p>
        <div className="flex flex-wrap gap-2">
          {GOALS.map((goal) => {
            const picked = goals.includes(goal);
            return (
              <button
                key={goal}
                type="button"
                aria-pressed={picked}
                onClick={() => setGoals(picked ? goals.filter((g) => g !== goal) : [...goals, goal])}
                className="px-3.5 py-2 text-xs font-semibold rounded-full text-slate-700 bg-slate-100"
                style={picked ? { background: '#1d4ed8', color: '#ffffff' } : undefined}
              >
                {goal}
              </button>
            );
          })}
        </div>
      </div>
    </FormSheet>
  );
}
