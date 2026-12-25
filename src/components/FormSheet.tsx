import { useState } from 'react';
import { X } from 'lucide-react';
import { useBackToClose } from '../lib/pages';

/** A form that slides up from the bottom on phones. Closes itself once saved. */
export function FormSheet({
  title,
  saveLabel,
  missing,
  onSave,
  onClose,
  children,
}: {
  title: string;
  saveLabel: string;
  /** What still has to be picked before saving, in words. Empty when all is there. */
  missing?: string;
  /** Can return what is wrong, in words. The form then stays open. */
  onSave: () => Promise<string | void>;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useBackToClose(onClose);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [tried, setTried] = useState(false);
  const message = (tried && missing) || error;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (missing) return;
    setSaving(true);
    setError('');
    try {
      const problem = await onSave();
      if (problem) {
        setError(problem);
        setSaving(false);
        return;
      }
      onClose();
    } catch (err) {
      console.error('Saving failed:', err);
      setError("Couldn't save. Please try again.");
      setSaving(false);
    }
  };

  return (
    <div
      className="sheet-backdrop fixed inset-0 z-50 bg-neutral-950/45 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-title"
    >
      <div className="sheet w-full sm:max-w-lg sm:max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between shrink-0">
          <h2 id="sheet-title" className="font-display text-base font-semibold text-neutral-900">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 text-neutral-500 rounded-md">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="px-5 pt-4 space-y-4 overflow-y-auto">
          {children}
          {message && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {message}
            </p>
          )}
          <div className="sticky bottom-0 -mx-5 px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-white border-t border-neutral-200 flex gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 text-sm font-semibold rounded-xl disabled:opacity-60"
              style={{ background: 'var(--color-brand)', color: 'var(--color-on-brand)' }}
            >
              {saving ? 'Saving...' : saveLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
