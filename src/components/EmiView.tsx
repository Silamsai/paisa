import { useState } from 'react';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { BankLogo } from './BankPicker';
import { EmiForm } from './EmiForm';
import { emiTotals, type Emi, type EmiInput } from '../lib/emi';
import { FILL } from '../lib/moneyColors';
import { formatDisplayDate, formatINR, todayIso } from '../lib/upi';

interface EmiViewProps {
  emis: Emi[];
  /** Opens the form with this monthly amount, when it comes from the calculator. */
  startAmount: number;
  onSave: (id: string | null, input: EmiInput) => Promise<void>;
  onMarkPaid: (emi: Emi) => Promise<void>;
  onDelete: (emi: Emi) => Promise<void>;
}

/** Every loan being paid back monthly, with what is paid, left and due next. */
export function EmiView({ emis, startAmount, onSave, onMarkPaid, onDelete }: EmiViewProps) {
  const [editing, setEditing] = useState<Emi | Emi['kind'] | null>(startAmount > 0 ? 'emi' : null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const today = todayIso();

  const rows = emis
    .map((emi) => ({ emi, totals: emiTotals(emi) }))
    .sort(
      (a, b) =>
        Number(a.totals.finished) - Number(b.totals.finished) ||
        a.totals.nextDate.localeCompare(b.totals.nextDate),
    );
  const running = rows.filter((row) => !row.totals.finished);
  const everyMonth = running.reduce((sum, row) => sum + row.emi.amount, 0);
  const left = running.reduce((sum, row) => sum + row.totals.left, 0);

  const run = async (emi: Emi, action: (emi: Emi) => Promise<void>) => {
    setBusyId(emi.id);
    try {
      await action(emi);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <section
        className="rounded-3xl p-5"
        style={{ background: FILL.balance, color: '#ffffff' }}
      >
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium">You pay every month</p>
            <p className="mt-0.5 font-display text-2xl font-bold tabular-nums break-words">{formatINR(everyMonth)}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium">Left to pay in all</p>
            <p className="mt-0.5 font-display text-2xl font-bold tabular-nums break-words">{formatINR(left)}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {(
            [
              ['emi', 'Add an EMI'],
              ['loan', 'Add a loan'],
            ] as const
          ).map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              onClick={() => setEditing(kind)}
              className="py-3 inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-2xl"
              style={{ background: '#ffffff', color: '#000000' }}
            >
              <Plus className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>
      </section>

      {rows.length === 0 && (
        <div className="bg-white border border-neutral-200 rounded-3xl p-8 text-center">
          <p className="text-sm font-semibold text-neutral-900">No EMIs or loans yet</p>
          <p className="mt-1 text-xs text-neutral-500">
            Add a bank loan or a phone on EMI, and Paisa works out what is left and when the next one is due.
          </p>
        </div>
      )}

      {rows.map(({ emi, totals }) => {
        const late = !totals.finished && totals.nextDate < today;
        const facts = [
          ['You took', formatINR(emi.loan)],
          ['Pay back in all', formatINR(totals.total)],
          ['Extra you pay', formatINR(Math.max(0, totals.extra))],
          ['Left to pay', formatINR(totals.left)],
          ['First payment', formatDisplayDate(emi.firstDate)],
          ['Last payment', formatDisplayDate(totals.lastDate)],
        ];
        return (
          <article key={emi.id} aria-label={emi.name} className="bg-white border border-neutral-200 rounded-3xl p-4">
            <div className="flex items-center gap-3">
              <BankLogo name={emi.name} />
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-semibold text-neutral-900 truncate">{emi.name}</h2>
                <p className={`text-xs font-medium ${late ? 'text-red-700' : 'text-neutral-500'}`}>
                  {totals.finished
                    ? 'All paid'
                    : `${late ? 'Late, was due' : 'Pay by'} ${formatDisplayDate(totals.nextDate)}`}
                </p>
              </div>
              <p className="text-right">
                <span className="block font-display text-lg font-bold text-neutral-900 tabular-nums">
                  {formatINR(emi.amount)}
                </span>
                <span className="block text-xs text-neutral-500">a month</span>
              </p>
            </div>

            <div className="mt-4 h-2.5 bg-neutral-100 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${(emi.paid / emi.count) * 100}%`, background: 'var(--color-brand)' }}
              />
            </div>
            <p className="mt-1.5 text-xs text-neutral-600 tabular-nums">
              {emi.paid} of {emi.count} paid · {emi.count - emi.paid} left{emi.what && ` · ${emi.what}`}
            </p>

            <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
              {facts.map(([label, value]) => (
                <div key={label} className="px-3 py-2 bg-neutral-50 rounded-xl">
                  <dt className="text-[11px] text-neutral-600">{label}</dt>
                  <dd className="text-sm font-semibold text-neutral-900 tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-3 flex gap-2">
              {!totals.finished && (
                <button
                  type="button"
                  disabled={busyId === emi.id}
                  onClick={() => run(emi, onMarkPaid)}
                  className="flex-1 sm:flex-none sm:px-6 py-2 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-xl disabled:opacity-60"
                >
                  <Check className="w-4 h-4" />
                  Mark month {emi.paid + 1} paid
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditing(emi)}
                aria-label={`Edit ${emi.name}`}
                className="p-2 flex items-center justify-center text-neutral-600 bg-neutral-100 rounded-xl"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={busyId === emi.id}
                onClick={() => run(emi, onDelete)}
                aria-label={`Delete ${emi.name}`}
                className="p-2 flex items-center justify-center text-red-700 bg-red-50 rounded-xl disabled:opacity-60"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </article>
        );
      })}

      {editing && (
        <EmiForm
          emi={typeof editing === 'string' ? null : editing}
          startKind={editing === 'loan' ? 'loan' : 'emi'}
          startAmount={startAmount}
          onSave={(input) => onSave(typeof editing === 'string' ? null : editing.id, input)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
