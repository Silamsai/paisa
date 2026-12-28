import { useState, type ReactNode } from 'react';
import { BellRing, ChevronRight, EyeOff, KeyRound, LogOut, MessageCircle, Mic, Monitor, Moon, Sun, Trash2, UserCircle } from 'lucide-react';
import { AppLockSection } from './AppLockSection';
import { BackupSection } from './BackupSection';
import { IconTile } from './IconTile';
import { PWAInstallButton } from './PWAInstallButton';
import { SwitchRow } from './SwitchRow';
import type { AppLock } from '../lib/appLock';
import { FILL } from '../lib/moneyColors';
import type { PhoneAlerts } from '../lib/phoneAlerts';
import { HOME_BOXES, type AppSettings } from '../lib/settings';
import { VOICE_LANGUAGES } from '../lib/voice';

interface SettingsViewProps {
  settings: AppSettings;
  onChange: (change: Partial<AppSettings>) => void;
  alerts: PhoneAlerts;
  lock: AppLock;
  onDeleteChats: () => void;
  /** Lets the email jobs in api/ read this account's entries. */
  emailKey: string;
  onOpenAccount: () => void;
  onSignOut: () => void;
  onBackup: () => void;
  onRestore: (text: string) => Promise<string>;
}

const THEMES = [
  { id: 'light', label: 'Light', icon: Sun, fill: FILL.later },
  { id: 'dark', label: 'Dark', icon: Moon, fill: FILL.cards },
  { id: 'system', label: 'Same as phone', icon: Monitor, fill: FILL.balance },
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

export function SettingsView({
  settings,
  onChange,
  alerts,
  lock,
  onDeleteChats,
  emailKey,
  onOpenAccount,
  onSignOut,
  onBackup,
  onRestore,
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
          {THEMES.map(({ id, label, icon, fill }) => {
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
                <IconTile icon={icon} fill={fill} />
                {label}
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Notifications">
        <SwitchRow
          label="Notifications on this phone"
          icon={BellRing}
          fill={FILL.out}
          hint="Money, notes and EMIs due today or late, every morning, and what you spent last week on Mondays. They also show as a number on the app icon"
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

      <Section title="Chat">
        <SwitchRow
          label="Show the chat button on Home"
          icon={MessageCircle}
          fill={FILL.balance}
          hint="Chat with Paisa always stays in the menu"
          checked={settings.chatButton}
          onToggle={() => onChange({ chatButton: !settings.chatButton })}
        />
        <label className="px-4 py-3 flex flex-wrap items-center gap-3">
          <IconTile icon={Mic} fill={FILL.cards} />
          <span className="flex-1 text-sm font-medium text-neutral-900">Voice language</span>
          <select
            value={settings.voiceLang}
            onChange={(e) => onChange({ voiceLang: e.target.value })}
            className="px-3 py-2 text-sm bg-white border border-neutral-200 rounded-lg"
          >
            {VOICE_LANGUAGES.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={onDeleteChats}
          className="w-full px-4 py-3 flex items-center gap-3 text-left"
        >
          <IconTile icon={Trash2} fill={FILL.out} />
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-medium text-neutral-900">Delete all chats</span>
            <span className="block mt-0.5 text-xs text-neutral-500">Your chats stay on this phone until you delete them</span>
          </span>
        </button>
      </Section>

      <Section title="App lock">
        <AppLockSection lock={lock} />
      </Section>

      <Section title="Privacy">
        <SwitchRow
          label="Hide amounts on Home"
          icon={EyeOff}
          fill={FILL.cards}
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
          <IconTile icon={KeyRound} fill={FILL.later} />
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-medium text-neutral-900">Copy email key</span>
            <span className="block mt-0.5 text-xs text-neutral-500" role="status">
              {copyResult || 'Needed once in Vercel. Keep it secret: it opens your Paisa data.'}
            </span>
          </span>
        </button>
      </Section>

      <Section title="Backup">
        <BackupSection onBackup={onBackup} onRestore={onRestore} />
      </Section>

      <Section title="Account">
        <button
          type="button"
          onClick={onOpenAccount}
          className="w-full px-4 py-3.5 flex items-center gap-3 text-sm font-medium text-neutral-900 text-left"
        >
          <IconTile icon={UserCircle} fill={FILL.people} />
          <span className="flex-1">Profile, UPI ID and reports</span>
          <ChevronRight className="w-4 h-4 text-neutral-400" />
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full px-4 py-3.5 flex items-center gap-3 text-sm font-medium text-red-700 text-left"
        >
          <IconTile icon={LogOut} fill={FILL.out} />
          Sign Out
        </button>
      </Section>

      <PWAInstallButton compact />
    </div>
  );
}
