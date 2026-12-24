import type { ReactNode } from 'react';
import { ChevronRight, LogOut, Monitor, Moon, Sun, UserCircle } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { UpiAppIcon } from './UpiAppIcon';
import type { AppSettings } from '../lib/settings';
import { UPI_APPS, type UpiAppId } from '../lib/upi';

interface SettingsViewProps {
  settings: AppSettings;
  onChange: (change: Partial<AppSettings>) => void;
  onOpenAccount: () => void;
  onSignOut: () => void;
}

const THEMES = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'Same as phone', icon: Monitor },
] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 font-display text-sm font-semibold text-slate-700">{title}</h2>
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
        {children}
      </div>
    </section>
  );
}

function SwitchRow({
  label,
  hint,
  icon,
  checked,
  onToggle,
}: {
  label: string;
  hint?: string;
  icon?: ReactNode;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="w-full px-4 py-3 flex items-center gap-3 text-left"
    >
      {icon}
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium text-slate-900">{label}</span>
        {hint && <span className="block mt-0.5 text-xs text-slate-500">{hint}</span>}
      </span>
      <span
        aria-hidden="true"
        className={`w-11 h-6 p-0.5 rounded-full shrink-0 transition-colors ${checked ? 'bg-blue-700' : 'bg-slate-300'}`}
      >
        <span
          className={`block w-5 h-5 rounded-full transition-transform ${checked ? 'translate-x-5' : ''}`}
          style={{ background: '#ffffff' }}
        />
      </span>
    </button>
  );
}

export function SettingsView({ settings, onChange, onOpenAccount, onSignOut }: SettingsViewProps) {
  const toggleApp = (id: UpiAppId) => {
    const next = settings.upiApps.includes(id)
      ? settings.upiApps.filter((x) => x !== id)
      : UPI_APPS.map((a) => a.id).filter((x) => x === id || settings.upiApps.includes(x));
    onChange({ upiApps: next });
  };

  return (
    <div className="max-w-xl space-y-6">
      <Section title="Appearance">
        <div role="radiogroup" aria-label="Theme" className="p-3 grid grid-cols-3 gap-2">
          {THEMES.map(({ id, label, icon: Icon }) => {
            const active = settings.theme === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange({ theme: id })}
                className={`py-3 px-1 flex flex-col items-center gap-2 text-xs font-medium rounded-xl border transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                <Icon className="w-5 h-5" />
                {label}
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Privacy">
        <SwitchRow
          label="Hide amounts on Home"
          hint="Blurs your money when others can see your screen"
          checked={settings.hideAmounts}
          onToggle={() => onChange({ hideAmounts: !settings.hideAmounts })}
        />
      </Section>

      <Section title="UPI apps on this phone">
        <p className="px-4 py-3 text-xs text-slate-500 leading-relaxed">
          Turn on the apps you use. They appear when you pay a shop.
        </p>
        {UPI_APPS.map((app) => (
          <SwitchRow
            key={app.id}
            label={app.name}
            icon={<UpiAppIcon id={app.id} />}
            checked={settings.upiApps.includes(app.id)}
            onToggle={() => toggleApp(app.id)}
          />
        ))}
      </Section>

      <Section title="Account">
        <button
          type="button"
          onClick={onOpenAccount}
          className="w-full px-4 py-3.5 flex items-center gap-3 text-sm font-medium text-slate-900 text-left"
        >
          <UserCircle className="w-5 h-5 text-slate-500" />
          <span className="flex-1">Profile, UPI ID and reports</span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full px-4 py-3.5 flex items-center gap-3 text-sm font-medium text-red-700 text-left"
        >
          <LogOut className="w-5 h-5" />
          Sign Out
        </button>
      </Section>

      <PWAInstallButton compact />
    </div>
  );
}
