import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { useBackToClose } from '../lib/pages';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  useBackToClose(() => setShowGuide(false), showGuide);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-brand bg-brand-soft hover:bg-brand-soft-hover rounded-lg transition-colors whitespace-nowrap shrink-0'
            : 'inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-brand bg-brand-soft hover:bg-brand-soft-hover rounded-lg transition-colors whitespace-nowrap shrink-0'
        }
      >
        {isInstallable ? <Download className="w-3.5 h-3.5" /> : <Smartphone className="w-3.5 h-3.5" />}
        Install on Phone
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-neutral-950/50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
        >
          <div className="w-full sm:max-w-sm bg-white border border-neutral-200 rounded-t-2xl sm:rounded-xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between gap-3">
              <h3 id="install-guide-title" className="font-display text-base font-semibold text-neutral-900">
                Install Paisa on your phone
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1.5 text-neutral-500 hover:bg-neutral-100 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-neutral-600 list-decimal list-inside leading-relaxed">
                <li>Open the published Paisa link in <strong className="text-neutral-900 font-medium">Safari</strong>.</li>
                <li>Tap the <strong className="text-neutral-900 font-medium">Share</strong> icon at the bottom.</li>
                <li>Tap <strong className="text-neutral-900 font-medium">Add to Home Screen</strong>, then <strong className="text-neutral-900 font-medium">Add</strong>.</li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm text-neutral-600 list-decimal list-inside leading-relaxed">
                <li>Open the published Paisa link in <strong className="text-neutral-900 font-medium">Chrome</strong> on your phone.</li>
                <li>Tap the <strong className="text-neutral-900 font-medium">three-dot menu</strong> in the top-right corner.</li>
                <li>Tap <strong className="text-neutral-900 font-medium">Install app</strong> or <strong className="text-neutral-900 font-medium">Add to Home screen</strong>.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full py-2.5 text-sm font-medium text-on-brand bg-brand hover:bg-brand-hover rounded-lg transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
