import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { IconTile } from './IconTile';
import { FILL } from '../lib/moneyColors';

const BUTTON = 'w-full px-4 py-3.5 flex items-center gap-3 text-left disabled:opacity-60';

/** Saves everything as one file, and puts back what is missing from such a file. */
export function BackupSection({
  onBackup,
  onRestore,
}: {
  onBackup: () => void;
  /** Gives back what happened, or '' when nothing was done. */
  onRestore: (text: string) => Promise<string>;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');

  const restore = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setResult('');
    try {
      setResult(await onRestore(await file.text()));
    } catch (error) {
      console.error('Restoring failed:', error);
      setResult(error instanceof Error && !error.message.startsWith('{') ? error.message : "Couldn't put it back. Check your internet and try again.");
    } finally {
      setBusy(false);
      // So the same file can be picked again
      if (input.current) input.current.value = '';
    }
  };

  return (
    <>
      <button type="button" onClick={onBackup} className={BUTTON}>
        <IconTile icon={Download} fill={FILL.in} />
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium text-neutral-900">Download a backup</span>
          <span className="block mt-0.5 text-xs text-neutral-500">
            All entries, people, notes, loans, cards and limits in one file. Keep it private.
          </span>
        </span>
      </button>
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className={BUTTON}>
        <IconTile icon={Upload} fill={FILL.balance} />
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium text-neutral-900">{busy ? 'Putting it back...' : 'Restore from a backup'}</span>
          <span className="block mt-0.5 text-xs text-neutral-500">
            Puts back what is missing. What you have now stays as it is.
          </span>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        aria-label="Backup file"
        className="hidden"
        onChange={(e) => restore(e.target.files?.[0])}
      />
      {result && (
        <p className="px-4 py-3 text-xs leading-relaxed text-neutral-600" role="status">
          {result}
        </p>
      )}
    </>
  );
}
