import { TriangleAlert } from 'lucide-react';
import { formatINR } from '../lib/upi';

interface LimitWarningProps {
  limit: number;
  spent: number;
  onOpenLimit: () => void;
  onClose: () => void;
}

/** Shown once a month, when Money out first goes over the limit. */
export function LimitWarning({ limit, spent, onOpenLimit, onClose }: LimitWarningProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-950/45 flex items-center justify-center p-5"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="limit-title"
    >
      <div className="w-full max-w-sm bg-white rounded-3xl p-6 text-center">
        <span
          className="mx-auto w-14 h-14 rounded-full flex items-center justify-center"
          style={{ background: '#dc2626', color: '#ffffff' }}
        >
          <TriangleAlert className="w-7 h-7" />
        </span>
        <h2 id="limit-title" className="mt-4 font-display text-lg font-semibold text-neutral-900">
          You crossed your limit
        </h2>
        <p className="mt-1.5 text-sm text-neutral-600 tabular-nums">
          You spent {formatINR(spent)} this month. Your limit is {formatINR(limit)}.
        </p>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="mt-5 w-full py-3 text-sm font-semibold rounded-2xl"
          style={{ background: '#dc2626', color: '#ffffff' }}
        >
          OK
        </button>
        <button type="button" onClick={onOpenLimit} className="mt-2 w-full py-3 text-sm font-medium text-neutral-600">
          See my limit
        </button>
      </div>
    </div>
  );
}
