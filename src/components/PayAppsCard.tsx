import { PAY_APPS, type PayApp } from '../lib/payApps';
import { PayAppMark } from './PayAppMark';

interface PayAppsCardProps {
  /** Name of the app just opened, while waiting for the user to come back. */
  waitingFor: string | null;
  onOpenApp: (app: PayApp) => void;
  onEnterDetails: () => void;
}

/** Opens a UPI app to scan and pay there. Phones only. */
export function PayAppsCard({ waitingFor, onOpenApp, onEnterDetails }: PayAppsCardProps) {
  return (
    <section className="lg:hidden bg-white border border-neutral-200 rounded-2xl p-4">
      <h2 className="font-display text-base font-semibold text-neutral-900">Pay, then save it here</h2>
      <p className="mt-0.5 text-xs text-neutral-500">
        Scan and pay in your app. When you come back, enter the amount.
      </p>
      <div className="mt-4 grid grid-cols-4 gap-2">
        {PAY_APPS.map((app) => (
            <button
              key={app.id}
              type="button"
              aria-label={`Open ${app.name}`}
              onClick={() => onOpenApp(app)}
              className="flex flex-col items-center gap-2 active:scale-[0.97] transition-transform"
            >
              <PayAppMark name={app.name} />
              <span className="text-[11px] font-medium text-neutral-800 whitespace-nowrap">{app.name}</span>
            </button>
        ))}
      </div>
      {waitingFor && (
        <div role="status" className="mt-4 p-3 rounded-xl bg-brand-soft">
          <p className="text-xs text-neutral-700 leading-relaxed">
            If {waitingFor} didn&apos;t open, open it from your home screen. The form opens when you come back.
          </p>
          <button type="button" onClick={onEnterDetails} className="mt-1 text-xs font-semibold text-brand">
            Enter details now
          </button>
        </div>
      )}
    </section>
  );
}
