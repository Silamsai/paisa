import { useState, type ReactNode } from 'react';
import { BellRing, ChevronRight, KeyRound, LogOut, Monitor, Moon, Sun, UserCircle } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import type { PhoneAlerts } from '../lib/phoneAlerts';
import { HOME_BOXES, type AppSettings } from '../lib/settings';

interface SettingsViewProps {
  settings: AppSettings;
  onChange: (change: Partial<AppSettings>) => void;
  alerts: PhoneAlerts;
  /** Lets the email jobs in api/ read this account's entries. */
  emailKey: string;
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
      <h2 className="mb-2 px-1 font-display text-sm font-semibold text-neutral-700">{title}</h2>
      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden divide-y divide-neutral-100">
        {children}
      </div>
    </section>
  );
}

function SwitchRow({
  label,
  hint,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className="disabled:opacity-60 w-full px-4 py-3 flex items-center gap-3 text-left"
    >
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium text-neutral-900">{label}</span>
        {hint && <span className="block mt-0.5 text-xs text-neutral-500">{hint}</span>}
      </span>
      <span
        aria-hidden="true"
        className={`w-11 h-6 p-0.5 rounded-full shrink-0 transition-colors ${checked ? 'bg-brand' : 'bg-neutral-100'}`}
      >
        <span
          className={`block w-5 h-5 rounded-full transition-transform ${checked ? 'translate-x-5' : ''}`}
          style={{ background: checked ? 'var(--color-on-brand)' : 'var(--color-brand)' }}
        />
      </span>
    </button>
  );
}

export function SettingsView({
  settings,
  onChange,
  alerts,
  emailKey,
  onOpenAccount,
  onSignOut,
}: SettingsViewProps) {
  const [copyResult, setCopyResult] = useState('');

  const copyEmailKey = async () => {
    try {
      await navigator.clipboard.writeText(emailKey);
      setCopyResult('Copied. Paste it into Vercel as PAISA_KEY.');
    } catch {
      setCopyResult("Couldn't copy. Allow clipboard access and try again.");
    }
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
                    ? 'border-brand bg-brand text-on-brand'
                    : 'border-neutral-200 text-neutral-600'
                }`}
              >
                <Icon className="w-5 h-5" />
                {label}
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Notifications">
        <SwitchRow
          label="Notifications on this phone"
          hint="Money and EMIs due today or late, every morning. They also show as a number on the app icon"
          checked={alerts.on}
          disabled={alerts.busy}
          onToggle={alerts.on ? alerts.turnOff : alerts.turnOn}
        />
        {alerts.on && (
          <button
            type="button"
            onClick={alerts.sendNow}
            disabled={alerts.busy}
            className="w-full px-4 py-3.5 flex items-center gap-3 text-sm font-medium text-brand disabled:opacity-60 text-left"
          >
            <BellRing className="w-5 h-5" />
            Send one now
          </button>
        )}
        {(alerts.busy || alerts.message) && (
          <p className="px-4 py-3 text-xs leading-relaxed text-neutral-600" role="status">
            {alerts.busy ? 'Please wait...' : alerts.message}
          </p>
        )}
      </Section>

      <Section title="Privacy">
        <SwitchRow
          label="Hide amounts on Home"
          hint="Shows stars instead. On Home, the eye on each box hides just that one"
          checked={settings.hiddenBoxes.length === HOME_BOXES.length}
          onToggle={() =>
            onChange({
              hiddenBoxes: settings.hiddenBoxes.length === HOME_BOXES.length ? [] : [...HOME_BOXES],
            })
          }
        />
      </Section>

      <Section title="Reminder and monthly report emails">
        <button
          type="button"
          onClick={copyEmailKey}
          className="w-full px-4 py-3.5 flex items-center gap-3 text-left"
        >
          <KeyRound className="w-5 h-5 text-neutral-500 shrink-0" />
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-medium text-neutral-900">Copy email key</span>
            <span className="block mt-0.5 text-xs text-neutral-500" role="status">
              {copyResult || 'Needed once in Vercel. Keep it secret: it opens your Paisa data.'}
            </span>
          </span>
        </button>
      </Section>

      <Section title="Account">
        <button
          type="button"
          onClick={onOpenAccount}
          className="w-full px-4 py-3.5 flex items-center gap-3 text-sm font-medium text-neutral-900 text-left"
        >
          <UserCircle className="w-5 h-5 text-neutral-500" />
          <span className="flex-1">Profile, UPI ID and reports</span>
          <ChevronRight className="w-4 h-4 text-neutral-400" />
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
