import { useState } from 'react';
import { Lock } from 'lucide-react';
import { FormSheet } from './FormSheet';
import { SwitchRow } from './SwitchRow';
import { PIN_MAX, PIN_MIN, type AppLock } from '../lib/appLock';
import { FILL } from '../lib/moneyColors';

function PinField({ label, value, onChange, autoFocus }: { label: string; value: string; onChange: (pin: string) => void; autoFocus?: boolean }) {
  return (
    <label className="block">
      <span className="block mb-1.5 text-sm font-medium text-neutral-700">{label}</span>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={PIN_MAX}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        className="w-full px-4 py-3 text-lg tracking-[0.5em] border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
      />
    </label>
  );
}

/** The switch for the PIN, and the forms to set it and to turn it off. */
export function AppLockSection({ lock }: { lock: AppLock }) {
  const [asking, setAsking] = useState<'on' | 'off' | null>(null);
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');

  const ask = () => {
    setPin('');
    setAgain('');
    setAsking(lock.on ? 'off' : 'on');
  };

  let missing = '';
  if (pin.length < PIN_MIN) missing = asking === 'on' ? `Type ${PIN_MIN} to ${PIN_MAX} numbers.` : 'Type your PIN.';
  else if (asking === 'on' && again !== pin) missing = "The two PINs aren't the same.";

  return (
    <>
      <SwitchRow
        label="Lock Paisa with a PIN"
        icon={Lock}
        fill={FILL.balance}
        hint="Asks for your PIN when you open Paisa. Not if you come back within 1 minute"
        checked={lock.on}
        onToggle={ask}
      />
      {asking && (
        <FormSheet
          title={asking === 'on' ? 'Set a PIN' : 'Turn off app lock'}
          saveLabel={asking === 'on' ? 'Turn on' : 'Turn off'}
          missing={missing}
          onSave={() => (asking === 'on' ? lock.turnOn(pin) : lock.turnOff(pin))}
          onClose={() => setAsking(null)}
        >
          <PinField label={asking === 'on' ? `New PIN, ${PIN_MIN} to ${PIN_MAX} numbers` : 'Your PIN'} value={pin} onChange={setPin} autoFocus />
          {asking === 'on' && (
            <>
              <PinField label="Confirm PIN" value={again} onChange={setAgain} />
              <p className="text-xs text-neutral-500">
                The PIN is only for this phone. If you forget it, sign out and sign in with Google again.
              </p>
            </>
          )}
        </FormSheet>
      )}
    </>
  );
}
