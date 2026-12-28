import { ArrowDownLeft, ArrowUpRight, Check, Pencil, Trash2 } from 'lucide-react';
import { CategoryIcon } from './CategoryIcon';
import { PersonAvatar } from './PersonAvatar';
import { FILL } from '../lib/moneyColors';
import { formatDisplayDate, formatINR, todayIso } from '../lib/upi';
import type { Note } from '../lib/notes';
import type { Owed } from '../lib/owed';
import { isReminderDue, shortBy, type ToBuy } from '../lib/toBuy';
import type { Transaction } from '../types/finance';

interface RemindersViewProps {
  transactions: Transaction[];
  /** EMIs, loans and card bills due today or late. */
  duePayments: Owed[];
  onOpenPayment: (item: Owed) => void;
  /** Notes with a day to be reminded. */
  notes: Note[];
  onOpenNotes: () => void;
  onNoteDone: (note: Note) => Promise<void>;
  toBuy: ToBuy[];
  /** The money that no EMI, bill or debt needs this month. */
  free: number;
  onOpenToBuy: () => void;
  /** Takes the reminder off and keeps the thing on the list. */
  onToBuyDone: (item: ToBuy) => Promise<void>;
  onOpenNew: (defaults?: Partial<Transaction>) => void;
  onEdit: (tx: Transaction) => void;
  onSettle: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => Promise<void>;
}

/** Money expected in or to be sent later. Each reminder is an entry that is still pending. */
export function RemindersView({
  transactions,
  duePayments,
  onOpenPayment,
  notes,
  onOpenNotes,
  onNoteDone,
  toBuy,
  free,
  onOpenToBuy,
  onToBuyDone,
  onOpenNew,
  onEdit,
  onSettle,
  onDelete,
}: RemindersViewProps) {
  const today = todayIso();
  const noteReminders = notes.filter((note) => note.remindOn).sort((a, b) => a.remindOn.localeCompare(b.remindOn));
  const isDue = (item: ToBuy) => isReminderDue(item, free, today);
  const buyReminders = toBuy
    .filter((item) => item.remind && !item.boughtOn)
    .sort((a, b) => Number(isDue(b)) - Number(isDue(a)) || a.remind.localeCompare(b.remind));
  const buyText = (item: ToBuy) => {
    if (item.remind !== 'money') {
      return `${item.remind < today ? 'Late, was for ' : ''}${item.remind === today ? 'Today' : formatDisplayDate(item.remind)}`;
    }
    return isDue(item) ? 'You have the money for it now' : `When you have the money, ${formatINR(shortBy(item, free))} short`;
  };
  const reminders = transactions
    .filter((t) => t.status === 'pending')
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  const total = (direction: Transaction['direction']) =>
    reminders.filter((t) => t.direction === direction).reduce((sum, t) => sum + t.amount, 0);

  const groups = [
    { title: 'Late', items: reminders.filter((t) => t.dueDate && t.dueDate < today) },
    { title: 'Today', items: reminders.filter((t) => t.dueDate === today) },
    { title: 'Coming up', items: reminders.filter((t) => t.dueDate > today) },
    { title: 'No date', items: reminders.filter((t) => !t.dueDate) },
  ].filter((group) => group.items.length > 0);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onOpenNew({ status: 'pending', direction: 'received' })}
          className="p-4 rounded-3xl text-left active:scale-[0.98] transition-transform"
          style={{ background: FILL.in, color: '#ffffff' }}
        >
          <ArrowDownLeft className="w-6 h-6" />
          <span className="block mt-2 text-sm font-semibold">Remind me: money coming</span>
          <span className="block mt-1 text-xs tabular-nums">{formatINR(total('received'))} expected</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenNew({ status: 'pending', direction: 'sent' })}
          className="p-4 rounded-3xl text-left active:scale-[0.98] transition-transform"
          style={{ background: FILL.out, color: '#ffffff' }}
        >
          <ArrowUpRight className="w-6 h-6" />
          <span className="block mt-2 text-sm font-semibold">Remind me: money to send</span>
          <span className="block mt-1 text-xs tabular-nums">{formatINR(total('sent'))} to send</span>
        </button>
      </div>

      {duePayments.length > 0 && (
        <section>
          <h2 className="mb-2 px-1 font-display text-sm font-semibold text-red-700">Loans and cards to pay</h2>
          <ul className="bg-white border border-neutral-200 rounded-3xl divide-y divide-neutral-100 overflow-hidden">
            {duePayments.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onOpenPayment(item)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-neutral-900 truncate">{item.name}</span>
                    <span className="block text-xs text-neutral-500">
                      {item.nextDate < today ? 'Late, was due' : 'Due'} {formatDisplayDate(item.nextDate)}
                    </span>
                  </span>
                  <span className="font-display text-base font-bold text-red-700 tabular-nums">
                    {formatINR(item.payments[0].amount)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {noteReminders.length > 0 && (
        <section>
          <h2 className="mb-2 px-1 font-display text-sm font-semibold text-neutral-700">Notes</h2>
          <ul className="bg-white border border-neutral-200 rounded-3xl divide-y divide-neutral-100 overflow-hidden">
            {noteReminders.map((note) => (
              <li key={note.id} className="p-4 flex items-center gap-3">
                <button type="button" onClick={onOpenNotes} className="flex-1 min-w-0 text-left">
                  <span className="block text-sm font-semibold text-neutral-900 truncate">{note.title}</span>
                  <span className={`block text-xs ${note.remindOn <= today ? 'text-red-700' : 'text-neutral-500'}`}>
                    {note.remindOn < today && 'Late, was for '}
                    {note.remindOn === today ? 'Today' : formatDisplayDate(note.remindOn)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNoteDone(note)}
                  aria-label={`${note.title} is done`}
                  className="px-4 py-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-xl"
                >
                  <Check className="w-4 h-4" />
                  Done
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {buyReminders.length > 0 && (
        <section>
          <h2 className="mb-2 px-1 font-display text-sm font-semibold text-neutral-700">To buy</h2>
          <ul className="bg-white border border-neutral-200 rounded-3xl divide-y divide-neutral-100 overflow-hidden">
            {buyReminders.map((item) => (
              <li key={item.id} className="p-4 flex items-center gap-3">
                <button type="button" onClick={onOpenToBuy} className="flex-1 min-w-0 text-left">
                  <span className="block text-sm font-semibold text-neutral-900 truncate">
                    {item.name}
                    {item.price > 0 && `, ${formatINR(item.price)}`}
                  </span>
                  <span className={`block text-xs ${isDue(item) ? 'text-red-700' : 'text-neutral-500'}`}>{buyText(item)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToBuyDone(item)}
                  aria-label={`Stop reminding me about ${item.name}`}
                  className="px-4 py-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-xl"
                >
                  <Check className="w-4 h-4" />
                  Done
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {groups.length === 0 && duePayments.length === 0 && noteReminders.length === 0 && buyReminders.length === 0 && (
        <div className="bg-white border border-neutral-200 rounded-3xl p-8 text-center">
          <p className="text-sm font-semibold text-neutral-900">No reminders</p>
          <p className="mt-1 text-xs text-neutral-500">
            Add money you&apos;re waiting for or need to send, with a date and a note.
          </p>
        </div>
      )}

      {groups.map((group) => (
        <section key={group.title}>
          <h2
            className={`mb-2 px-1 font-display text-sm font-semibold ${
              group.title === 'Late' ? 'text-red-700' : 'text-neutral-700'
            }`}
          >
            {group.title}
          </h2>
          <ul className="bg-white border border-neutral-200 rounded-3xl divide-y divide-neutral-100 overflow-hidden">
            {group.items.map((item) => {
              const incoming = item.direction === 'received';
              return (
                <li key={item.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <PersonAvatar
                      name={item.payeeName}
                      fallback={<CategoryIcon category={item.category} />}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-neutral-900 truncate">{item.payeeName}</p>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        {incoming ? 'Coming to you' : 'To send'}
                        {item.dueDate ? ` · ${formatDisplayDate(item.dueDate)}` : ''}
                      </p>
                      {item.title !== item.payeeName && (
                        <p className="mt-1 text-xs text-neutral-600 break-words">{item.title}</p>
                      )}
                      {item.notes && <p className="mt-1 text-xs text-neutral-600 break-words">{item.notes}</p>}
                    </div>
                    <p
                      className={`font-display text-base font-bold tabular-nums whitespace-nowrap ${
                        incoming ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {item.amount > 0 && formatINR(item.amount)}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSettle(item)}
                      className="flex-1 sm:flex-none sm:px-5 py-2 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-xl"
                    >
                      <Check className="w-4 h-4" />
                      {incoming ? 'I got it' : 'I sent it'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      aria-label={`Edit reminder for ${item.payeeName}`}
                      className="p-2 flex items-center justify-center text-neutral-500 bg-neutral-100 rounded-xl"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item)}
                      aria-label={`Delete reminder for ${item.payeeName}`}
                      className="p-2 flex items-center justify-center text-red-700 bg-red-50 rounded-xl"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
