import { useState } from 'react';
import { Bell, Check, NotebookPen, Pencil, Plus, Trash2 } from 'lucide-react';
import { FormSheet } from './FormSheet';
import { ToBuyList, type ToBuyListProps } from './ToBuyList';
import { FILL } from '../lib/moneyColors';
import { NOTE_MAX, type Note, type NoteInput } from '../lib/notes';
import { formatDisplayDate, offsetDaysIso, todayIso } from '../lib/upi';
import { FIELD_LIMITS } from '../lib/validation';

export type NotepadTab = 'notes' | 'buy';

interface NotesViewProps {
  notes: Note[];
  onSave: (note: Note | null, input: NoteInput) => Promise<void>;
  onDelete: (note: Note) => Promise<void>;
  /** Takes the reminder off and keeps the note. */
  onReminded: (note: Note) => Promise<void>;
  toBuy: ToBuyListProps;
  tab: NotepadTab;
  onTab: (tab: NotepadTab) => void;
}

const INPUT =
  'w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand';
const LABEL = 'block mb-1 text-xs font-medium text-neutral-700';

/** The notepad, with the To buy list. A note with a day also shows in Reminders and on the bell. */
export function NotesView({ toBuy, tab, onTab, ...notes }: NotesViewProps) {
  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div role="group" aria-label="Show" className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 rounded-xl">
        {(
          [
            ['notes', 'Notes'],
            ['buy', 'To buy'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => onTab(value)}
            className="py-2.5 text-sm font-semibold rounded-lg text-neutral-600"
            style={tab === value ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'notes' ? <NoteList {...notes} /> : <ToBuyList {...toBuy} />}
    </div>
  );
}

function NoteList({ notes, onSave, onDelete, onReminded }: Omit<NotesViewProps, 'toBuy' | 'tab' | 'onTab'>) {
  const [editing, setEditing] = useState<Note | 'new' | null>(null);
  const today = todayIso();

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => setEditing('new')}
        className="w-full p-5 flex items-center gap-4 rounded-3xl text-left active:scale-[0.98] transition-transform"
        style={{ background: FILL.balance, color: '#ffffff' }}
      >
        <NotebookPen className="w-8 h-8 shrink-0" />
        <span className="flex-1 min-w-0">
          <span className="block font-display text-base font-semibold">Write a note</span>
          <span className="block mt-0.5 text-xs">Pick a day too, and Paisa reminds you</span>
        </span>
        <Plus className="w-6 h-6 shrink-0" />
      </button>

      {notes.length === 0 && (
        <div className="bg-white border border-neutral-200 rounded-3xl p-8 text-center">
          <p className="text-sm font-semibold text-neutral-900">No notes yet</p>
          <p className="mt-1 text-xs text-neutral-500">Things to ask, ideas, bills to check. Anything you want to keep.</p>
        </div>
      )}

      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {notes.map((note) => {
          const due = note.remindOn !== '' && note.remindOn <= today;
          return (
            <li key={note.id} className="min-w-0 p-4 bg-white border border-neutral-200 rounded-3xl flex flex-col">
              <h2 className="text-base font-semibold text-neutral-900 break-words">{note.title}</h2>
              {note.text && (
                <p className="mt-1 text-sm text-neutral-600 whitespace-pre-wrap break-words line-clamp-6">{note.text}</p>
              )}
              {note.remindOn && (
                <p className={`mt-3 flex items-center gap-1.5 text-xs font-semibold ${due ? 'text-red-700' : 'text-neutral-700'}`}>
                  <Bell className="w-4 h-4" />
                  {note.remindOn === today ? 'Today' : formatDisplayDate(note.remindOn)}
                  {note.remindOn < today && ', late'}
                </p>
              )}
              <div className="mt-auto pt-3 flex items-center gap-2">
                {due && (
                  <button
                    type="button"
                    onClick={() => onReminded(note)}
                    className="flex-1 py-2 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-xl"
                  >
                    <Check className="w-4 h-4" />
                    Done
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditing(note)}
                  aria-label={`Open ${note.title}`}
                  className="flex-1 py-2 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-neutral-700 bg-neutral-100 rounded-xl"
                >
                  <Pencil className="w-4 h-4" />
                  Open
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(note)}
                  aria-label={`Delete ${note.title}`}
                  className="p-2 flex items-center justify-center text-red-700 bg-red-50 rounded-xl"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {editing && (
        <NoteForm
          note={editing === 'new' ? null : editing}
          onSave={(input) => onSave(editing === 'new' ? null : editing, input)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function NoteForm({
  note,
  onSave,
  onClose,
}: {
  note: Note | null;
  onSave: (input: NoteInput) => Promise<void>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(note?.title ?? '');
  const [text, setText] = useState(note?.text ?? '');
  const [remindOn, setRemindOn] = useState(note?.remindOn ?? '');
  const days = [
    { label: 'No reminder', date: '' },
    { label: 'Today', date: todayIso() },
    { label: 'Tomorrow', date: offsetDaysIso(1) },
    { label: 'In a week', date: offsetDaysIso(7) },
  ];

  return (
    <FormSheet
      title={note ? 'Note' : 'New note'}
      saveLabel="Save note"
      missing={title.trim() || text.trim() ? '' : 'Write something first.'}
      onSave={() => onSave({ title, text, remindOn })}
      onClose={onClose}
    >
      <div>
        <label htmlFor="note-title" className={LABEL}>
          Title
        </label>
        <input
          id="note-title"
          autoFocus={!note}
          maxLength={FIELD_LIMITS.payeeNameMax}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Call the bank"
          className={INPUT}
        />
      </div>
      <div>
        <label htmlFor="note-text" className={LABEL}>
          Note
        </label>
        <textarea
          id="note-text"
          rows={6}
          maxLength={NOTE_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={`${INPUT} resize-y`}
        />
      </div>
      <fieldset>
        <legend className={LABEL}>Remind me</legend>
        <div className="grid grid-cols-2 gap-2">
          {days.map(({ label, date }) => (
            <button
              key={label}
              type="button"
              aria-pressed={remindOn === date}
              onClick={() => setRemindOn(date)}
              className="py-2 text-xs font-semibold rounded-xl border border-neutral-200 text-neutral-700"
              style={remindOn === date ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
            >
              {label}
            </button>
          ))}
        </div>
        <label htmlFor="note-day" className={`${LABEL} mt-3`}>
          Or pick a day
        </label>
        <input
          id="note-day"
          type="date"
          value={remindOn}
          onChange={(e) => setRemindOn(e.target.value)}
          className={INPUT}
        />
      </fieldset>
    </FormSheet>
  );
}
