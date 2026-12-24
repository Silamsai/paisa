import { useState } from 'react';
import { Delete } from 'lucide-react';
import { calculate } from '../lib/calculate';
import { FILL } from '../lib/moneyColors';
import { formatINR } from '../lib/upi';

export type MoneyTarget = 'received' | 'sent' | 'emi' | 'debts';

const KEYS = ['C', '⌫', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '-', '1', '2', '3', '+', '00', '0', '.', '='];

const TARGETS: Array<{ id: MoneyTarget; label: string; fill: string }> = [
  { id: 'received', label: 'Money in', fill: FILL.in },
  { id: 'sent', label: 'Money out', fill: FILL.out },
  { id: 'emi', label: 'EMI', fill: FILL.balance },
  { id: 'debts', label: 'Debt', fill: FILL.later },
];

export function CalculatorView({ onAdd }: { onAdd: (target: MoneyTarget, amount: number) => void }) {
  const [line, setLine] = useState('');
  const result = calculate(line);
  const amount = result === null ? 0 : Math.round(result * 100) / 100;

  const press = (key: string) => {
    if (key === 'C') setLine('');
    else if (key === '⌫') setLine(line.slice(0, -1));
    else if (key === '=') {
      if (result !== null) setLine(String(result));
    } else if (/[+×÷%]/.test(key) && (line === '' || /[-+×÷]$/.test(line))) {
      // A sign needs a number first; pressing another sign replaces the last one
      if (line.length > 1 && key !== '%') setLine(line.slice(0, -1) + key);
    } else if (key === '-' && line.endsWith('-')) return;
    else if (key === '.' && /\.\d*$/.test(line)) return;
    else if (line.length < 40) setLine(line + key);
  };

  return (
    // Fills the screen on phones, so the keys sit near the thumb
    <div className="max-w-sm mx-auto flex flex-col gap-4 min-h-[calc(100dvh-11.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] sm:min-h-[calc(100dvh-12.5rem)] lg:min-h-0">
      <div className="bg-white border border-neutral-200 rounded-3xl p-5 text-right flex-1 flex flex-col justify-end">
        <p aria-label="Sum" className="min-h-6 text-base text-neutral-500 break-all tabular-nums">
          {line || '0'}
        </p>
        <p role="status" className="mt-1 font-display text-4xl font-bold text-neutral-900 break-all tabular-nums">
          {result === null ? '0' : result.toLocaleString('en-IN', { maximumFractionDigits: 8 })}
        </p>
      </div>

      {amount > 0 && (
        <section className="bg-white border border-neutral-200 rounded-3xl p-4">
          <h2 className="text-sm font-semibold text-neutral-900">Add {formatINR(amount)} to</h2>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {TARGETS.map((target) => (
              <button
                key={target.id}
                type="button"
                onClick={() => onAdd(target.id, amount)}
                className="py-2.5 text-xs font-semibold rounded-xl whitespace-nowrap"
                style={{ background: target.fill, color: '#ffffff' }}
              >
                {target.label}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-4 gap-2">
        {KEYS.map((key) => (
          <button
            key={key}
            type="button"
            aria-label={key === '⌫' ? 'Delete last' : undefined}
            onClick={() => press(key)}
            className={`h-16 flex items-center justify-center text-xl font-semibold rounded-2xl active:scale-95 transition-transform ${
              /[\d.]/.test(key) ? 'bg-white border border-neutral-200 text-neutral-900' : `bg-brand-soft ${/[C⌫]/.test(key) ? 'text-red-700' : 'text-amber-700'}`
            }`}
            style={key === '=' ? { background: FILL.in, color: '#ffffff', boxShadow: 'none' } : undefined}
          >
            {key === '⌫' ? <Delete className="w-6 h-6" /> : key}
          </button>
        ))}
      </div>
    </div>
  );
}
