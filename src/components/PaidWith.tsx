import { Banknote, CreditCard, Landmark, Smartphone, type LucideIcon } from 'lucide-react';
import { cardName, type CreditCard as SavedCard } from '../lib/cards';
import { PAID_WITH } from '../lib/paidWith';
import { PayAppMark } from './PayAppMark';

const ICONS: Record<string, LucideIcon> = {
  Cash: Banknote,
  Card: CreditCard,
  Bank: Landmark,
  'Other UPI': Smartphone,
};

/** Small logo and name, such as PhonePe or Cash. */
export function PaidWithLabel({ paidWith }: { paidWith: string }) {
  const Icon = ICONS[paidWith];
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      {Icon ? (
        <span
          aria-hidden="true"
          className="w-4 h-4 rounded flex items-center justify-center"
          style={{ background: 'var(--color-brand)', color: 'var(--color-on-brand)' }}
        >
          <Icon className="w-3 h-3" />
        </span>
      ) : (
        <PayAppMark name={paidWith} small />
      )}
      {paidWith === 'Other UPI' ? 'UPI' : paidWith}
    </span>
  );
}

export function PaidWithPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (paidWith: string) => void;
}) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1 text-xs font-medium text-neutral-700">{label}</p>
      <div className="grid grid-cols-4 gap-1.5">
        {PAID_WITH.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={value === name}
            onClick={() => onChange(name)}
            className="min-w-0 px-1 py-2 text-[11px] font-semibold rounded-xl bg-neutral-100 text-neutral-700 whitespace-nowrap"
            style={value === name ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Which credit card it was, or '' for a debit card. */
export function CardPicker({
  cards,
  value,
  onChange,
}: {
  cards: SavedCard[];
  value: string;
  onChange: (cardId: string) => void;
}) {
  const options = [...cards.map((card) => ({ id: card.id, name: cardName(card) })), { id: '', name: 'Debit card' }];
  return (
    <div role="group" aria-label="Which card">
      <p className="mb-1 text-xs font-medium text-neutral-700">Which card</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            onClick={() => onChange(id)}
            className="max-w-full px-3 py-2 text-xs font-semibold rounded-xl bg-neutral-100 text-neutral-700 truncate"
            style={value === id ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
