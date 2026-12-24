import { memo, useState } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import { CardFace } from './CardFace';
import { CATALOG_BANKS, CATALOG_CARDS, type CatalogCard } from '../lib/cardCatalog';
import { cardName, type CreditCard } from '../lib/cards';
import { matchesSearch } from '../lib/entries';
import { useShowMore } from '../lib/showMore';

const FIELD =
  'min-w-0 px-3 py-2 text-sm bg-white border border-neutral-200 rounded-xl text-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand';

const keyOf = ({ bank, label }: CatalogCard) => `${bank}|${label}`.toLowerCase();

// Cards already on the page are not drawn again when more are added below them
const CardTile = memo(function CardTile({ card, added, onPick }: { card: CatalogCard; added: boolean; onPick: (card: CatalogCard) => void }) {
  const Mark = added ? Check : Plus;
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(card)}
        aria-label={`Add ${cardName(card)}${added ? ', already added' : ''}`}
        className="block w-full rounded-2xl active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <CardFace card={card} corner={<Mark className="w-5 h-5 shrink-0 self-start" />} />
      </button>
    </li>
  );
});

/** Every card in the list, to find one and add it without typing its name. */
export function CardCatalog({ cards, onPick }: { cards: CreditCard[]; onPick: (card: CatalogCard) => void }) {
  const [text, setText] = useState('');
  const [bank, setBank] = useState('');

  const owned = new Set(cards.map(keyOf));
  const typed = text.trim();
  const found = CATALOG_CARDS.filter(
    (card) => (!bank || card.bank === bank) && (!typed || matchesSearch(cardName(card), typed)),
  );
  const { count, endRef } = useShowMore(found.length, 12, `${typed}|${bank}`);

  return (
    <section aria-labelledby="catalog-title" className="pt-4">
      <h2 id="catalog-title" className="font-display text-lg font-semibold text-neutral-900">
        All credit cards
      </h2>
      <p className="mt-0.5 text-sm text-neutral-600">{found.length} {found.length === 1 ? 'card' : 'cards'}. Tap one you have to add it.</p>

      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none" />
          <input
            type="search"
            aria-label="Search credit cards"
            autoComplete="off"
            maxLength={60}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search card or bank"
            className={`${FIELD} w-full pl-9`}
          />
        </div>
        <select aria-label="Filter by bank" value={bank} onChange={(e) => setBank(e.target.value)} className={FIELD}>
          <option value="">All banks</option>
          {CATALOG_BANKS.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {found.length > 0 ? (
        <ul className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {found.slice(0, count).map((card) =>(
            <CardTile key={keyOf(card)} card={card} added={owned.has(keyOf(card))} onPick={onPick} />
          ))}
        </ul>
      ) : (
        <p className="mt-3 p-6 text-center text-sm text-neutral-600 bg-white border border-neutral-200 rounded-2xl">
          No card found. Use "Add a credit card" at the top to type its name.
        </p>
      )}

      <div ref={endRef} />
      <p className="mt-3 text-xs text-neutral-500">
        Banks change their cards often, so a new one may be missing. You can always type it in yourself.
      </p>
    </section>
  );
}
