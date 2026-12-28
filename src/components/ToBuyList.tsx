import { useState } from 'react';
import { Bell, Check, Pencil, Plus, ReceiptText, Trash2, Undo2 } from 'lucide-react';
import { FormSheet } from './FormSheet';
import { CardPicker, PaidWithPicker } from './PaidWith';
import { SwitchRow } from './SwitchRow';
import type { CreditCard } from '../lib/cards';
import { categoriesFor } from '../lib/entries';
import { FILL } from '../lib/moneyColors';
import { useShowMore } from '../lib/showMore';
import { byChanged, isReminderDue, shortBy, type Purchase, type ToBuy, type ToBuyInput } from '../lib/toBuy';
import { formatDisplayDate, formatINR, offsetDaysIso, todayIso } from '../lib/upi';
import { FIELD_LIMITS } from '../lib/validation';

export interface ToBuyListProps {
  items: ToBuy[];
  cards: CreditCard[];
  lastPaidWith: string;
  /** Left this month, and the part of it that no EMI, bill or debt still needs. */
  money: { balance: number; free: number };
  onSave: (item: ToBuy | null, input: ToBuyInput) => Promise<void>;
  onDelete: (item: ToBuy) => Promise<void>;
  onBuy: (item: ToBuy, purchase: Purchase) => Promise<void>;
  /** Moves a bought thing back to the list. */
  onPutBack: (item: ToBuy) => Promise<void>;
}

const INPUT =
  'w-full min-w-0 px-3 py-2 text-sm bg-white border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand';
const LABEL = 'block mb-1 text-xs font-medium text-neutral-700';
const ICON_BUTTON = 'w-10 h-10 flex items-center justify-center shrink-0 text-neutral-500 disabled:opacity-50';
const EMPTY: ToBuyInput = { name: '', price: 0, need: true, remind: '' };

const REMIND = [
  ['', 'No reminder'],
  ['money', 'When I have the money'],
  ['day', 'On a day'],
] as const;

/** What still has to be filled in, in words, or ''. */
function missingIn({ name, price, remind }: ToBuyInput): string {
  if (!name.trim()) return 'Type what you want to buy.';
  if (remind === 'money' && !price) return 'Type the price, so Paisa knows when you have enough.';
  if (remind === 'day') return 'Pick the day to remind you.';
  return '';
}

/** Name, price, need or want, and the reminder. While its day is not picked, `remind` is 'day'. */
function Fields({
  id,
  start,
  onChange,
}: {
  id: string;
  start: ToBuyInput;
  onChange: (input: ToBuyInput) => void;
}) {
  const [name, setName] = useState(start.name);
  const [price, setPrice] = useState(start.price ? String(start.price) : '');
  const [need, setNeed] = useState(start.need);
  const [remindBy, setRemindBy] = useState(start.remind === '' || start.remind === 'money' ? start.remind : 'day');
  const [day, setDay] = useState(remindBy === 'day' ? start.remind : offsetDaysIso(1));
  const remindOf = (by: string, on: string) => (by === 'day' ? on || 'day' : by);
  const tell = (change: Partial<ToBuyInput>) =>
    onChange({ name, price: Number(price), need, remind: remindOf(remindBy, day), ...change });

  return (
    <>
      <div className="grid grid-cols-[1fr_7.5rem] gap-3">
        <div className="min-w-0">
          <label htmlFor={`${id}-name`} className={LABEL}>
            What to buy
          </label>
          <input
            id={`${id}-name`}
            required
            maxLength={FIELD_LIMITS.payeeNameMax}
            autoComplete="off"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              tell({ name: e.target.value });
            }}
            placeholder="e.g. Kettle"
            className={INPUT}
          />
        </div>
        <div className="min-w-0">
          <label htmlFor={`${id}-price`} className={LABEL}>
            Price (₹)
          </label>
          <input
            id={`${id}-price`}
            type="number"
            inputMode="decimal"
            min="0"
            max={FIELD_LIMITS.amountMax}
            step="0.01"
            value={price}
            onChange={(e) => {
              setPrice(e.target.value);
              tell({ price: Number(e.target.value) });
            }}
            placeholder="If known"
            className={INPUT}
          />
        </div>
      </div>
      <div role="group" aria-label="Need or want" className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 rounded-xl">
        {[true, false].map((value) => (
          <button
            key={String(value)}
            type="button"
            aria-pressed={need === value}
            onClick={() => {
              setNeed(value);
              tell({ need: value });
            }}
            className="py-2 text-xs font-semibold rounded-lg text-neutral-600"
            style={need === value ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
          >
            {value ? 'I need it' : 'I want it'}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Remind me">
        <p className={LABEL}>Remind me</p>
        <div className="grid grid-cols-3 gap-1.5">
          {REMIND.map(([value, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={remindBy === value}
              onClick={() => {
                setRemindBy(value);
                tell({ remind: remindOf(value, day) });
              }}
              className="px-1 py-2 text-xs font-semibold rounded-xl bg-neutral-100 text-neutral-700"
              style={remindBy === value ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
            >
              {label}
            </button>
          ))}
        </div>
        {remindBy === 'day' && (
          <input
            type="date"
            aria-label="Day to remind me"
            value={day}
            onChange={(e) => {
              setDay(e.target.value);
              tell({ remind: remindOf('day', e.target.value) });
            }}
            className={`${INPUT} mt-2`}
          />
        )}
      </div>
    </>
  );
}

function AddForm({ onSave }: { onSave: (input: ToBuyInput) => Promise<void> }) {
  const [input, setInput] = useState(EMPTY);
  // Goes up after each one that is added, so the fields start empty
  const [round, setRound] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const missing = missingIn(input);
    if (missing) return setError(missing);
    setSaving(true);
    setError('');
    try {
      await onSave(input);
      setInput({ ...EMPTY, need: input.need });
      setRound(round + 1);
    } catch (err) {
      console.error('Adding to the To buy list failed:', err);
      setError("Couldn't save. Please try again.");
    }
    setSaving(false);
  };

  return (
    <form onSubmit={add} className="p-4 space-y-3 bg-white border border-neutral-200 rounded-3xl">
      <Fields key={round} id="buy-new" start={input} onChange={setInput} />
      {error && (
        <p role="alert" className="text-xs font-medium text-red-700">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={saving}
        className="w-full py-2.5 flex items-center justify-center gap-2 text-sm font-semibold bg-brand text-on-brand rounded-xl disabled:opacity-60"
      >
        <Plus className="w-4 h-4" />
        {saving ? 'Saving...' : 'Add to list'}
      </button>
    </form>
  );
}

function EditForm({ item, onSave, onClose }: { item: ToBuy; onSave: (input: ToBuyInput) => Promise<void>; onClose: () => void }) {
  const [input, setInput] = useState<ToBuyInput>(item);
  return (
    <FormSheet
      title="Change"
      saveLabel="Save"
      missing={missingIn(input)}
      onSave={() => onSave(input)}
      onClose={onClose}
    >
      <Fields id="buy-edit" start={item} onChange={setInput} />
    </FormSheet>
  );
}

function BuyForm({
  item,
  cards,
  lastPaidWith,
  free,
  onBuy,
  onClose,
}: {
  item: ToBuy;
  cards: CreditCard[];
  lastPaidWith: string;
  free: number;
  onBuy: (purchase: Purchase) => Promise<void>;
  onClose: () => void;
}) {
  const [price, setPrice] = useState(item.price ? String(item.price) : '');
  const [addEntry, setAddEntry] = useState(true);
  const [category, setCategory] = useState('Shopping');
  const [paidWith, setPaidWith] = useState(lastPaidWith);
  const [cardId, setCardId] = useState('');

  return (
    <FormSheet
      title={`Bought: ${item.name}`}
      saveLabel={addEntry ? 'Save and add expense' : 'Mark as bought'}
      missing={addEntry && !(Number(price) >= 0.02) ? 'Type what it cost.' : ''}
      onSave={() =>
        onBuy({
          price: Number(price),
          entry: addEntry ? { category, paidWith, cardId: paidWith === 'Card' ? cardId : '' } : null,
        })
      }
      onClose={onClose}
    >
      <div>
        <label htmlFor="bought-price" className={LABEL}>
          What it cost (₹)
        </label>
        <input
          id="bought-price"
          type="number"
          inputMode="decimal"
          min="0"
          max={FIELD_LIMITS.amountMax}
          step="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className={`${INPUT} font-semibold`}
        />
        <p className="mt-1.5 text-xs text-neutral-600 tabular-nums">
          {formatINR(free)} free to use now. After this, {formatINR(free - Number(price))}.
        </p>
      </div>
      <div className="border border-neutral-200 rounded-2xl">
        <SwitchRow
          label="Add to my expenses"
          icon={ReceiptText}
          fill={FILL.out}
          hint="Turn off if you already added it"
          checked={addEntry}
          onToggle={() => setAddEntry(!addEntry)}
        />
      </div>
      {addEntry && (
        <>
          <PaidWithPicker label="Paid with" value={paidWith} onChange={setPaidWith} />
          {paidWith === 'Card' && cards.length > 0 && <CardPicker cards={cards} value={cardId} onChange={setCardId} />}
          <div>
            <label htmlFor="bought-category" className={LABEL}>
              Category
            </label>
            <select id="bought-category" value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT}>
              {categoriesFor('sent').map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </div>
        </>
      )}
    </FormSheet>
  );
}

/** Things to buy, with their prices. Ticking one can also add the expense. */
export function ToBuyList({ items, cards, lastPaidWith, money, onSave, onDelete, onBuy, onPutBack }: ToBuyListProps) {
  const [editing, setEditing] = useState<ToBuy | null>(null);
  const [buying, setBuying] = useState<ToBuy | null>(null);

  const sorted = [...items].sort(byChanged);
  const waiting = sorted.filter((item) => !item.boughtOn);
  const bought = sorted.filter((item) => item.boughtOn);
  const { count, endRef } = useShowMore(bought.length, 25);
  const total = waiting.reduce((sum, item) => sum + item.price, 0);
  const needs = waiting.filter((item) => item.need).reduce((sum, item) => sum + item.price, 0);
  const kept = money.balance - money.free;
  const today = todayIso();
  const noPrice = waiting.filter((item) => !item.price).length;
  const groups = [
    { title: 'Need', list: waiting.filter((item) => item.need) },
    { title: 'Want', list: waiting.filter((item) => !item.need) },
  ].filter(({ list }) => list.length > 0);

  return (
    <div className="space-y-4">
      <AddForm onSave={(input) => onSave(null, input)} />

      {waiting.length === 0 ? (
        <div className="bg-white border border-neutral-200 rounded-3xl p-8 text-center">
          <p className="text-sm font-semibold text-neutral-900">Nothing to buy</p>
          <p className="mt-1 text-xs text-neutral-500">Add a thing and its price. Tick it when you buy it, and Paisa can add the expense.</p>
        </div>
      ) : (
        <div className="p-5 rounded-3xl" style={{ background: FILL.balance, color: '#ffffff' }}>
          <p className="text-xs">
            {waiting.length} {waiting.length === 1 ? 'thing' : 'things'} to buy
          </p>
          <p className="mt-0.5 font-display text-2xl font-semibold tabular-nums">{formatINR(total)}</p>
          {noPrice > 0 && <p className="mt-0.5 text-xs">{noPrice} without a price yet</p>}
          <div className="mt-3 pt-3 border-t border-white/30">
            <p className="flex justify-between gap-3 text-sm font-semibold tabular-nums">
              <span>Free to use this month</span>
              <span>{formatINR(money.free)}</span>
            </p>
            {kept > 0 && (
              <p className="mt-0.5 text-xs tabular-nums">
                {formatINR(money.balance)} left, {formatINR(kept)} kept for EMIs, bills and debts
              </p>
            )}
            {total > 0 && (
              <p className="mt-1 text-xs">
                {total <= money.free
                  ? 'Enough for everything on the list.'
                  : needs > 0 && needs <= money.free
                    ? 'Enough for all you need, but not for everything.'
                    : 'Not enough for everything yet.'}
              </p>
            )}
          </div>
        </div>
      )}

      {groups.map(({ title, list }) => (
        <section key={title}>
          <h2 className="mb-2 px-1 font-display text-sm font-semibold text-neutral-700">{title}</h2>
          <ul className="bg-white border border-neutral-200 rounded-2xl divide-y divide-neutral-100">
            {list.map((item) => (
              <li key={item.id} className="pl-2 pr-1 py-1.5 flex items-center">
                <button
                  type="button"
                  onClick={() => setBuying(item)}
                  aria-label={`I bought ${item.name}`}
                  className="w-10 h-10 flex items-center justify-center shrink-0"
                >
                  <span className="w-6 h-6 rounded-lg border-2 border-brand" />
                </button>
                <span className="flex-1 min-w-0 px-1">
                  <span className="block text-sm font-medium text-neutral-900 break-words">{item.name}</span>
                  <span className="block text-xs text-neutral-500 tabular-nums">
                    {item.price ? formatINR(item.price) : 'No price yet'}
                    {item.price > 0 &&
                      (shortBy(item, money.free) <= 0 ? (
                        <span className="font-semibold text-emerald-700"> · You can buy it now</span>
                      ) : (
                        <span className="text-amber-800"> · {formatINR(shortBy(item, money.free))} short</span>
                      ))}
                  </span>
                  {item.remind && (
                    <span
                      className={`mt-0.5 flex items-center gap-1 text-xs ${
                        isReminderDue(item, money.free, today) ? 'font-semibold text-red-700' : 'text-neutral-500'
                      }`}
                    >
                      <Bell className="w-3.5 h-3.5 shrink-0" />
                      {item.remind === 'money' ? 'When I have the money' : item.remind === today ? 'Today' : formatDisplayDate(item.remind)}
                    </span>
                  )}
                </span>
                <button type="button" onClick={() => setEditing(item)} aria-label={`Change ${item.name}`} className={ICON_BUTTON}>
                  <Pencil className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => onDelete(item)} aria-label={`Delete ${item.name}`} className={ICON_BUTTON}>
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {bought.length > 0 && (
        <section>
          <h2 className="mb-2 px-1 font-display text-sm font-semibold text-neutral-700">Bought</h2>
          <ul className="bg-white border border-neutral-200 rounded-2xl divide-y divide-neutral-100">
            {bought.slice(0, count).map((item) => (
              <li key={item.id} className="pl-2 pr-1 py-1.5 flex items-center">
                <span className="w-10 h-10 flex items-center justify-center shrink-0 text-emerald-700">
                  <Check className="w-5 h-5" />
                </span>
                <span className="flex-1 min-w-0 px-1">
                  <span className="block text-sm text-neutral-600 line-through break-words">{item.name}</span>
                  <span className="block text-xs text-neutral-500 tabular-nums">
                    {[item.price && formatINR(item.price), formatDisplayDate(item.boughtOn)].filter(Boolean).join(', ')}
                  </span>
                </span>
                <button type="button" onClick={() => onPutBack(item)} aria-label={`Put ${item.name} back on the list`} className={ICON_BUTTON}>
                  <Undo2 className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => onDelete(item)} aria-label={`Delete ${item.name}`} className={ICON_BUTTON}>
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
          <div ref={endRef} />
        </section>
      )}

      {editing && <EditForm item={editing} onSave={(input) => onSave(editing, input)} onClose={() => setEditing(null)} />}
      {buying && (
        <BuyForm
          item={buying}
          cards={cards}
          lastPaidWith={lastPaidWith}
          free={money.free}
          onBuy={(purchase) => onBuy(buying, purchase)}
          onClose={() => setBuying(null)}
        />
      )}
    </div>
  );
}
