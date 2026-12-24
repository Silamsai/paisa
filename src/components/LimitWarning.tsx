import { TriangleAlert } from 'lucide-react';
import { useBackToClose } from '../lib/pages';

export interface LimitNews {
  /** False when it is only getting close. */
  over: boolean;
  title: string;
  lines: string[];
}

interface LimitWarningProps {
  news: LimitNews;
  onOpenLimit: () => void;
  onClose: () => void;
}

/** Shown once a month for each limit that is close, and once when it is crossed. */
export function LimitWarning({ news, onOpenLimit, onClose }: LimitWarningProps) {
  useBackToClose(onClose);
  const color = news.over ? '#dc2626' : '#c2410c';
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
          style={{ background: color, color: '#ffffff' }}
        >
          <TriangleAlert className="w-7 h-7" />
        </span>
        <h2 id="limit-title" className="mt-4 font-display text-lg font-semibold text-neutral-900">
          {news.title}
        </h2>
        {news.lines.map((line) => (
          <p key={line} className="mt-1.5 text-sm text-neutral-600 tabular-nums">
            {line}
          </p>
        ))}
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="mt-5 w-full py-3 text-sm font-semibold rounded-2xl"
          style={{ background: color, color: '#ffffff' }}
        >
          OK
        </button>
        <button type="button" onClick={onOpenLimit} className="mt-2 w-full py-3 text-sm font-medium text-neutral-600">
          See my limits
        </button>
      </div>
    </div>
  );
}
