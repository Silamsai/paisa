import { useState } from 'react';
import { Check, CreditCard as CardIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import { BankLogo, BankPicker } from './BankPicker';
import { CardCatalog } from './CardCatalog';
import { FormSheet } from './FormSheet';
import { cardName, cardTotals, cardUses, type CardInput, type CreditCard } from '../lib/cards';
import type { CatalogCard } from '../lib/cardCatalog';
import { newestFirst } from '../lib/entries';
import { addMonths } from '../lib/emi';
import { FILL } from '../lib/moneyColors';
import { formatDisplayDate, formatINR, formatSignedAmount, todayIso } from '../lib/upi';
import type { Transaction } from '../types/finance';

interface CardsViewProps {
  cards: CreditCard[];
  transactions: Transaction[];
  onSave: (id: string | null, input: CardInput) => Promise<void>;
  onPay: (card: CreditCard, amount: number, billDone: boolean) => Promise<void>;
  onDelete: (card: CreditCard) => Promise<void>;
  /** Opens the money out form with this card picked. */
  onUse: (card: CreditCard) => void;
}

const INPUT =
  'w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand';
const LABEL = 'block mb-1 text-xs font-medium text-neutral-700';

/** Every credit card, with what is owed on it and when to pay. */
export function CardsView({ cards, transactions, onSave, onPay, onDelete, onUse }: CardsViewProps) {
  const [editing, setEditing] = useState<CreditCard | 'new' | null>(null);
  // Bank and name of the card tapped in the list of all cards
  const [picked, setPicked] = useState<CatalogCard | null>(null);
  const [paying, setPaying] = useState<CreditCard | null>(null);
  const today = todayIso();
  const rows = cards.map((card) => ({ card, totals: cardTotals(card, transactions) }));
  const owed = rows.reduce((sum, row) => sum + Math.max(0, row.totals.owed), 0);
  const free = rows.reduce((sum, row) => sum + (row.totals.available ?? 0), 0);

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <section className="rounded-3xl p-5" style={{ background: FILL.cards, color: '#ffffff' }}>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ['You owe on cards', owed],
              ['Free to use', free],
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
          onClick={() => {
            setPicked(null);
            setEditing('new');
          }}
          className="mt-4 w-full sm:w-auto sm:px-8 py-3 inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-2xl"
          style={{ background: '#ffffff', color: '#000000' }}
        >
          <Plus className="w-4 h-4" />
          Add a credit card
        </button>
      </section>

      {rows.length === 0 && (
        <div className="bg-white border border-neutral-200 rounded-3xl p-8 text-center">
          <p className="text-sm font-semibold text-neutral-900">No credit cards yet</p>
          <p className="mt-1 text-xs text-neutral-500">
            Add one, and Paisa keeps count of what you owe and reminds you to pay.
          </p>
        </div>
      )}

      {rows.map(({ card, totals }) => {
        const late = totals.owed > 0 && totals.nextDue < today;
        const used = card.limit > 0 ? Math.min(1, Math.max(0, totals.owed / card.limit)) : 0;
        const latest = cardUses(card, transactions).sort(newestFirst).slice(0, 3);
        return (
          <article key={card.id} aria-label={cardName(card)} className="bg-white border border-neutral-200 rounded-3xl p-4">
            <div className="flex items-center gap-3">
              <BankLogo name={card.bank} />
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-semibold text-neutral-900 truncate">{cardName(card)}</h2>
                <p className={`text-xs font-medium ${late ? 'text-red-700' : 'text-neutral-500'}`}>
                  {totals.owed > 0
                    ? `${late ? 'Late, was due' : 'Pay by'} ${formatDisplayDate(totals.nextDue)}`
                    : 'Nothing to pay'}
                </p>
              </div>
              <p className="text-right">
                <span className="block font-display text-lg font-bold text-neutral-900 tabular-nums">
                  {formatINR(totals.owed)}
                </span>
                <span className="block text-xs text-neutral-500">you owe</span>
              </p>
            </div>

            {totals.available !== null && (
              <>
                <div className="mt-4 h-2.5 bg-neutral-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${used * 100}%`, background: used > 0.9 ? '#dc2626' : 'var(--color-brand)' }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-neutral-600 tabular-nums">
                  {totals.available >= 0
                    ? `${formatINR(totals.available)} free of ${formatINR(card.limit)}`
                    : `${formatINR(-totals.available)} over the ${formatINR(card.limit)} limit`}
                </p>
              </>
            )}

            {latest.length > 0 && (
              <ul className="mt-3 px-3 bg-neutral-50 rounded-xl divide-y divide-neutral-200">
                {latest.map((tx) => (
                  <li key={tx.id} className="py-2 flex justify-between gap-3 text-xs text-neutral-700">
                    <span className="min-w-0 truncate">
                      {formatDisplayDate(tx.date)} · {tx.payeeName}
                    </span>
                    <span className="font-semibold tabular-nums">{formatSignedAmount(tx).replace(/^[+-]/, '')}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => onUse(card)}
                className="flex-1 py-2 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-brand bg-brand-soft rounded-xl"
              >
                <CardIcon className="w-4 h-4" />
                I used it
              </button>
              {totals.owed > 0 && (
                <button
                  type="button"
                  onClick={() => setPaying(card)}
                  className="flex-1 py-2 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-xl"
                >
                  <Check className="w-4 h-4" />
                  Bill paid
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditing(card)}
                aria-label={`Edit ${cardName(card)}`}
                className="p-2 flex items-center justify-center text-neutral-600 bg-neutral-100 rounded-xl"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(card)}
                aria-label={`Delete ${cardName(card)}`}
                className="p-2 flex items-center justify-center text-red-700 bg-red-50 rounded-xl"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </article>
        );
      })}

      <CardCatalog
        cards={cards}
        onPick={(card) => {
          setPicked(card);
          setEditing('new');
        }}
      />

      {editing && (
        <CardForm
          picked={picked}
          card={editing === 'new' ? null : editing}
          transactions={transactions}
          onSave={(input) => onSave(editing === 'new' ? null : editing.id, input)}
          onClose={() => setEditing(null)}
        />
      )}
      {paying && (
        <PayCard card={paying} transactions={transactions} onPay={onPay} onClose={() => setPaying(null)} />
      )}
    </div>
  );
}

function CardForm({
  card,
  picked,
  transactions,
  onSave,
  onClose,
}: {
  card: CreditCard | null;
  picked: CatalogCard | null;
  transactions: Transaction[];
  onSave: (input: CardInput) => Promise<void>;
  onClose: () => void;
}) {
  const totals = card ? cardTotals(card, transactions) : null;
  const today = todayIso();
  const [bank, setBank] = useState(card?.bank ?? picked?.bank ?? '');
  const [label, setLabel] = useState(card?.label ?? picked?.label ?? '');
  const [limit, setLimit] = useState(card?.limit ? String(card.limit) : '');
  const [owed, setOwed] = useState(totals ? String(totals.owed) : '');
  const [due, setDue] = useState(totals?.nextDue ?? '');

  const save = async () => {
    const dateChanged = due !== totals?.nextDue;
    await onSave({
      bank,
      label: label.trim(),
      limit: Number(limit),
      // Correcting what is owed moves the starting amount, so the entries stay as they are
      opening: Math.round(((card?.opening ?? 0) + Number(owed) - (totals?.owed ?? 0)) * 100) / 100,
      paid: card?.paid ?? 0,
      firstDue: dateChanged ? due : card!.firstDue,
      billsDone: dateChanged ? 0 : card!.billsDone,
      clearSince: Number(owed) > 0 ? '' : card?.clearSince || today,
    });
  };

  return (
    <FormSheet
      title={card ? 'Edit card' : 'Add a credit card'}
      saveLabel="Save card"
      missing={bank ? '' : 'Pick the bank first.'}
      onSave={save}
      onClose={onClose}
    >
      <BankPicker label="Which bank" value={bank} onChange={setBank} />
      <div>
        <label htmlFor="card-label" className={LABEL}>
          Card name (optional)
        </label>
        <input
          id="card-label"
          maxLength={40}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="e.g. Millennia"
          className={INPUT}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="card-owed" className={LABEL}>
            You owe on it now (₹)
          </label>
          <input
            id="card-owed"
            type="number"
            inputMode="decimal"
            required
            min={card ? undefined : '0'}
            max="100000000"
            step="0.01"
            value={owed}
            onChange={(e) => setOwed(e.target.value)}
            placeholder="0"
            className={INPUT}
          />
        </div>
        <div>
          <label htmlFor="card-limit" className={LABEL}>
            Card limit (₹, optional)
          </label>
          <input
            id="card-limit"
            type="number"
            inputMode="decimal"
            min="0"
            max="100000000"
            step="0.01"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            className={INPUT}
          />
        </div>
      </div>
      <div>
        <label htmlFor="card-due" className={LABEL}>
          Next pay date
        </label>
        <input
          id="card-due"
          type="date"
          required
          value={due}
          onChange={(e) => setDue(e.target.value)}
          className={INPUT}
        />
        <p className="mt-1 text-xs text-neutral-500">The date on your bill. Paisa reminds you every month on this day.</p>
      </div>
    </FormSheet>
  );
}

function PayCard({
  card,
  transactions,
  onPay,
  onClose,
}: {
  card: CreditCard;
  transactions: Transaction[];
  onPay: CardsViewProps['onPay'];
  onClose: () => void;
}) {
  const { owed, notCounted, nextDue, dueIndex } = cardTotals(card, transactions);
  const [amount, setAmount] = useState(String(owed));
  const [billDone, setBillDone] = useState(true);
  const left = Math.max(0, owed - Number(amount));
  const toMoneyOut = Math.min(Number(amount), notCounted);

  return (
    <FormSheet
      title={`Pay ${cardName(card)}`}
      saveLabel="Save payment"
      onSave={() => onPay(card, Number(amount), billDone)}
      onClose={onClose}
    >
      <div>
        <label htmlFor="card-paid" className={LABEL}>
          How much you paid (₹)
        </label>
        <input
          id="card-paid"
          type="number"
          inputMode="decimal"
          required
          min="0.02"
          max={owed}
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className={`${INPUT} font-semibold`}
        />
      </div>
      {left > 0 && (
        <label className="flex items-start gap-3 text-sm text-neutral-700">
          <input
            type="checkbox"
            checked={billDone}
            onChange={(e) => setBillDone(e.target.checked)}
            className="mt-0.5 w-5 h-5 shrink-0"
          />
          <span>
            The {formatDisplayDate(nextDue)} bill is done. Remind me next on{' '}
            {formatDisplayDate(addMonths(card.firstDue, dueIndex + 1))}.
          </span>
        </label>
      )}
      <p className="p-3 text-xs leading-relaxed text-neutral-700 bg-brand-soft rounded-xl" role="status">
        {left > 0 ? `${formatINR(left)} will be left on the card. ` : 'This clears the card. '}
        {toMoneyOut > 0
          ? `${formatINR(toMoneyOut)} is added to Money out, because it was owed before you added the card.`
          : 'Money out stays the same, because your card spends are already in it.'}
      </p>
    </FormSheet>
  );
}
