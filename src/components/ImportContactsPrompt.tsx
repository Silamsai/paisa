import { useState } from 'react';
import { Users } from 'lucide-react';
import { canPickContacts, pickPhoneContacts, type ImportedPerson } from '../lib/contactImport';

interface ImportContactsPromptProps {
  onImport: (people: ImportedPerson[]) => Promise<void>;
  /** Opens People, where the steps for importing everyone are. */
  onImportAll: () => void;
  onClose: () => void;
}

/** Offered once after each sign-in. The browser opens its contact list only after a tap. */
export function ImportContactsPrompt({ onImport, onImportAll, onClose }: ImportContactsPromptProps) {
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const canPick = canPickContacts();

  const handleChoose = async () => {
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
          style={{ background: '#1d4ed8', color: '#ffffff' }}
        >
          <Users className="w-7 h-7" />
        </span>
        <h2 id="import-title" className="mt-4 font-display text-lg font-semibold text-slate-900">
          Import your contacts?
        </h2>
        <p className="mt-1.5 text-sm text-slate-600">
          Bring in everyone at once from a contacts file{canPick ? ', or pick a few people from your phone' : ''}.
          Photos come too, if your contacts have them.
        </p>
        {error && (
          <p className="mt-3 text-xs font-medium text-red-700" role="alert">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={onImportAll}
          disabled={importing}
          className="mt-5 w-full py-3 text-sm font-semibold rounded-2xl disabled:opacity-60"
          style={{ background: '#1d4ed8', color: '#ffffff' }}
        >
          Import all contacts
        </button>
        {canPick && (
          <button
            type="button"
            onClick={handleChoose}
            disabled={importing}
            className="mt-2 w-full py-3 text-sm font-semibold text-slate-800 bg-slate-100 rounded-2xl disabled:opacity-60"
          >
            {importing ? 'Importing...' : 'Pick a few'}
          </button>
        )}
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
