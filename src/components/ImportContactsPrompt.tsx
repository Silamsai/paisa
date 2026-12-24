import { useState } from 'react';
import { Users } from 'lucide-react';
import { canPickContacts, pickPhoneContacts, type ImportedPerson } from '../lib/contactImport';

interface ImportContactsPromptProps {
  onImport: (people: ImportedPerson[]) => Promise<void>;
  onOpenPeople: () => void;
  onClose: () => void;
}

/** Offered once after each sign-in. The browser opens its contact list only after a tap. */
export function ImportContactsPrompt({ onImport, onOpenPeople, onClose }: ImportContactsPromptProps) {
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const canPick = canPickContacts();

  const handleChoose = async () => {
    if (!canPick) {
      onOpenPeople();
      return;
    }
    setError('');
    setImporting(true);
    try {
      const people = await pickPhoneContacts();
      if (people.length > 0) await onImport(people);
    } catch (err) {
      console.error('Contact import failed:', err);
      setError("Couldn't import your contacts. You can try again from People.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/45 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-title"
    >
      <div className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-center">
        <span
          className="mx-auto w-14 h-14 rounded-full flex items-center justify-center"
          style={{ background: 'linear-gradient(135deg, #4f46e5, #7c3aed)', color: '#ffffff' }}
        >
          <Users className="w-7 h-7" />
        </span>
        <h2 id="import-title" className="mt-4 font-display text-lg font-semibold text-slate-900">
          Import your contacts?
        </h2>
        <p className="mt-1.5 text-sm text-slate-600">
          {canPick
            ? 'Choose the people you pay or get money from. Their photos come too, if your phone has them.'
            : "This browser can't open your contacts, but you can import them from a file."}
        </p>
        {error && (
          <p className="mt-3 text-xs font-medium text-red-700" role="alert">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={handleChoose}
          disabled={importing}
          className="mt-5 w-full py-3 text-sm font-semibold rounded-2xl disabled:opacity-60"
          style={{ background: '#4f46e5', color: '#ffffff' }}
        >
          {importing ? 'Importing...' : canPick ? 'Choose contacts' : 'See how'}
        </button>
        <button
          type="button"
          onClick={onClose}
          disabled={importing}
          className="mt-2 w-full py-3 text-sm font-medium text-slate-600"
        >
          Not now
        </button>
      </div>
    </div>
  );
}
