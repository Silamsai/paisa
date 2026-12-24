import { useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { useBackToClose } from '../lib/pages';
import { PersonAvatar } from './PersonAvatar';
import { BANK_NAMES, bankLogo } from '../lib/banks';
import { matchesSearch } from '../lib/entries';

/** The bank's logo on a white tile, or the first letter when there is no logo. */
export function BankLogo({ name }: { name: string }) {
  const logo = bankLogo(name);
  if (!logo) return <PersonAvatar name={name} />;
  return (
    <span
      className="w-10 h-10 rounded-xl border border-neutral-200 flex items-center justify-center shrink-0 overflow-hidden"
      style={{ background: '#ffffff' }}
    >
      <img src={logo} alt="" loading="lazy" className="w-8 h-8 object-contain" />
    </span>
  );
}

/** Picks a bank from the list with logos, or takes any name that is typed. */
export function BankPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  useBackToClose(() => setOpen(false), open);
  const typed = text.trim();
  const found = typed ? BANK_NAMES.filter((name) => matchesSearch(name, typed)) : BANK_NAMES;
  const isNew = typed !== '' && !BANK_NAMES.some((name) => name.toLowerCase() === typed.toLowerCase());

  const pick = (name: string) => {
    onChange(name);
    setOpen(false);
    setText('');
  };

  return (
    <div>
      <p className="mb-1 text-xs font-medium text-neutral-700">{label}</p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${label}: ${value || 'not picked'}`}
        className="w-full px-3 py-2 flex items-center gap-3 text-left border border-neutral-200 rounded-xl"
      >
        {value ? (
          <>
            <BankLogo name={value} />
            <span className="flex-1 min-w-0 text-sm font-semibold text-neutral-900 truncate">{value}</span>
          </>
        ) : (
          <span className="flex-1 py-1.5 text-sm text-neutral-500">Tap to pick</span>
        )}
        <ChevronDown className="w-4 h-4 shrink-0 text-neutral-500" />
      </button>

      {open && (
        <div
          className="sheet-backdrop fixed inset-0 z-[60] bg-neutral-950/45 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pick a bank"
        >
          <div className="sheet w-full h-[92dvh] sm:max-w-lg sm:h-[36rem] bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col">
            <div className="p-4 flex items-center gap-2 border-b border-neutral-200 shrink-0">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                <input
                  autoFocus
                  aria-label="Search banks"
                  autoComplete="off"
                  maxLength={60}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    // Enter must not save the form underneath
                    if (e.key === 'Enter') e.preventDefault();
                  }}
                  placeholder="Search bank or app"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close banks" className="p-2 text-neutral-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <ul className="flex-1 overflow-y-auto divide-y divide-neutral-100">
              {found.map((name) => (
                <li key={name}>
                  <button
                    type="button"
                    onClick={() => pick(name)}
                    className="w-full px-4 py-2.5 flex items-center gap-3 text-left text-sm font-medium text-neutral-900"
                  >
                    <BankLogo name={name} />
                    {name}
                  </button>
                </li>
              ))}
              {isNew && (
                <li>
                  <button
                    type="button"
                    onClick={() => pick(typed)}
                    className="w-full px-4 py-4 text-left text-sm font-semibold text-brand break-words"
                  >
                    Use "{typed}"
                  </button>
                </li>
              )}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
