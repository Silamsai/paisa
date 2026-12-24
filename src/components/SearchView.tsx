import { useMemo, useState } from 'react';
import { CalendarClock, ChevronRight, CreditCard as CardIcon, Search, X, type LucideIcon } from 'lucide-react';
import { EntryList, type EntryActions } from './EntryList';
import { PersonAvatar } from './PersonAvatar';
import { personKey } from '../lib/contactPhotos';
import { entryText, entryTotals, matchesSearch, newestFirst } from '../lib/entries';
import type { Owed } from '../lib/owed';
import { formatINR } from '../lib/upi';
import type { Contact, NavTab, Transaction } from '../types/finance';

interface SearchViewProps extends EntryActions {
  transactions: Transaction[];
  contacts: Contact[];
  owed: Owed[];
  pages: Array<{ id: NavTab; label: string; icon: LucideIcon }>;
  onNavigate: (tab: NavTab) => void;
}

const MAX_ENTRIES = 50;
const MAX_PEOPLE = 6;

const CARD = 'bg-white border border-neutral-200 rounded-3xl overflow-hidden';
const HEADING = 'mb-2 px-1 font-display text-sm font-semibold text-neutral-700';

/** Finds entries, people, EMIs and pages from one box. */
export function SearchView({ transactions, contacts, owed, pages, onNavigate, ...actions }: SearchViewProps) {
  const [text, setText] = useState('');
  const search = text.trim();

  const recentPeople = useMemo(() => {
    const names = new Map<string, string>();
    for (const tx of [...transactions].sort(newestFirst)) {
      const key = personKey(tx.payeeName);
      if (key && !names.has(key)) names.set(key, tx.payeeName);
      if (names.size === MAX_PEOPLE) break;
    }
    return Array.from(names.values());
  }, [transactions]);

  const entries = useMemo(
    () => (search ? transactions.filter((tx) => matchesSearch(entryText(tx), search)).sort(newestFirst) : []),
    [transactions, search],
  );
  const found = <T,>(items: T[], toText: (item: T) => string) =>
    search ? items.filter((item) => matchesSearch(toText(item), search)) : [];
  const people = found(contacts, (c) => `${c.name} ${c.upiId} ${c.notes} ${c.category}`);
  const foundPayments = found(
    // Debts are already among the entries
    owed.filter((item) => item.kind !== 'debt'),
    (item) => `${item.name} ${item.detail} ${item.kind}`,
  );
  const foundPages = search ? found(pages, (page) => page.label) : pages;
  const totals = entryTotals(entries);
  const nothing = search && !entries.length && !people.length && !foundPayments.length && !foundPages.length;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="relative">
        <Search className="w-5 h-5 text-brand absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoFocus
          autoComplete="off"
          aria-label="Search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Closes the phone keyboard so the results can be seen
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          placeholder="Name, amount, note, PhonePe..."
          className="w-full h-13 pl-12 pr-12 bg-white border border-neutral-200 rounded-2xl text-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand"
        />
        {text && (
          <button
            type="button"
            onClick={() => setText('')}
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-neutral-500"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {!search && recentPeople.length > 0 && (
        <section>
          <h2 className={HEADING}>Recent people and places</h2>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {recentPeople.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setText(name)}
                className="min-w-0 px-2 py-3 flex flex-col items-center gap-1.5 bg-white border border-neutral-200 rounded-2xl"
              >
                <PersonAvatar name={name} />
                <span className="w-full text-center text-xs font-medium text-neutral-700 truncate">{name}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {nothing && (
        <div className={`${CARD} p-10 text-center`} role="status">
          <p className="text-sm font-semibold text-neutral-900 break-words">Nothing found for "{search}"</p>
          <p className="mt-1 text-xs text-neutral-500">Try part of a name, or an amount like 500.</p>
        </div>
      )}

      {people.length > 0 && (
        <section>
          <h2 className={HEADING}>People</h2>
          <ul className={`${CARD} divide-y divide-neutral-100`}>
            {people.slice(0, MAX_PEOPLE).map((contact) => {
              const { sent, received } = entryTotals(
                transactions.filter((tx) => personKey(tx.payeeName) === personKey(contact.name)),
              );
              return (
                <li key={contact.id}>
                  <button
                    type="button"
                    onClick={() => setText(contact.name)}
                    className="w-full px-4 py-3 flex items-center gap-3 text-left"
                  >
                    <PersonAvatar name={contact.name} />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-neutral-900 truncate">{contact.name}</span>
                      <span className="block mt-0.5 text-xs text-neutral-500 tabular-nums">
                        You sent {formatINR(sent)}, got {formatINR(received)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {foundPayments.length > 0 && (
        <section>
          <h2 className={HEADING}>To pay back</h2>
          <ul className={`${CARD} divide-y divide-neutral-100`}>
            {foundPayments.map((item) => (
              <li key={item.id}>
                <PageButton
                  icon={item.kind === 'card' ? CardIcon : CalendarClock}
                  label={`${item.name}, ${formatINR(item.left)} left`}
                  onClick={() => onNavigate(item.tab)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {entries.length > 0 && (
        <section>
          <div className="mb-2 px-1 flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 className="font-display text-sm font-semibold text-neutral-700">
              {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
            </h2>
            <p className="flex gap-3 text-xs font-semibold tabular-nums">
              <span className="text-emerald-700">In {formatINR(totals.received)}</span>
              <span className="text-red-700">Out {formatINR(totals.sent)}</span>
            </p>
          </div>
          <div className={CARD}>
            <EntryList entries={entries.slice(0, MAX_ENTRIES)} {...actions} />
          </div>
          {entries.length > MAX_ENTRIES && (
            <p className="mt-2 px-1 text-xs text-neutral-500">
              Showing the newest {MAX_ENTRIES}. Type more to narrow it down.
            </p>
          )}
        </section>
      )}

      {foundPages.length > 0 && (
        <section>
          <h2 className={HEADING}>Open</h2>
          <div className={`${CARD} divide-y divide-neutral-100`}>
            {foundPages.map((page) => (
              <PageButton key={page.id} icon={page.icon} label={page.label} onClick={() => onNavigate(page.id)} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function PageButton({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="w-full px-4 py-3 flex items-center gap-3 text-left">
      <Icon className="w-5 h-5 shrink-0 text-brand" />
      <span className="flex-1 min-w-0 text-sm font-medium text-neutral-900 truncate">{label}</span>
      <ChevronRight className="w-4 h-4 shrink-0 text-neutral-400" />
    </button>
  );
}
