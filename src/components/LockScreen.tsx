import { useEffect, useState } from 'react';
import { Delete } from 'lucide-react';
import { PaisaLogo } from './PaisaLogo';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
const KEY_STYLE =
  'w-[4.5rem] h-[4.5rem] flex items-center justify-center rounded-full text-2xl font-semibold text-neutral-900 bg-neutral-100 active:bg-neutral-200';

/** Covers the app until the right PIN is typed. */
export function LockScreen({
  pinLength,
  onUnlock,
  onSignOut,
}: {
  /** How many numbers the PIN has. It is checked after the last one. */
  pinLength: number;
  /** Returns '' when the PIN is right, or what to tell the person. */
  onUnlock: (pin: string) => Promise<string>;
  onSignOut: () => Promise<void>;
}) {
  const [pin, setPin] = useState('');
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState('');

  const press = async (digit: string) => {
    if (checking) return;
    const next = pin + digit;
    setPin(next);
    setProblem('');
    if (next.length < pinLength) return;
    setChecking(true);
    try {
      setProblem(await onUnlock(next));
    } catch (error) {
      console.error('Checking the PIN failed:', error);
      setProblem("Couldn't check the PIN. Please try again.");
    }
    setPin('');
    setChecking(false);
  };
  const erase = () => {
    if (!checking) setPin(pin.slice(0, -1));
  };

  // For computers with a keyboard
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (/^[0-9]$/.test(event.key)) void press(event.key);
      else if (event.key === 'Backspace') erase();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const signOut = () => {
    if (window.confirm('Sign out and remove the PIN? Your money details stay in your account. Sign in with Google to open them again.')) {
      void onSignOut();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lock-title"
      className="fixed inset-0 z-[70] overflow-y-auto bg-[#ffffff] print:hidden"
    >
      <div className="min-h-full px-6 py-8 flex flex-col items-center justify-center gap-6">
        <PaisaLogo size="lg" />
        <h1 id="lock-title" className="font-display text-xl font-semibold text-neutral-900">
          Enter your PIN
        </h1>
        <div role="img" aria-label={`${pin.length} of ${pinLength} numbers typed`} className="flex gap-4">
          {Array.from({ length: pinLength }, (_, index) => (
            <span
              key={index}
              className={`w-3.5 h-3.5 rounded-full border-2 border-brand ${index < pin.length ? 'bg-brand' : ''}`}
            />
          ))}
        </div>
        <p role="alert" className="min-h-5 text-sm font-medium text-red-700 text-center">
          {problem}
        </p>
        <div className="grid grid-cols-3 gap-4">
          {KEYS.map((digit) => (
            <button key={digit} type="button" onClick={() => press(digit)} className={KEY_STYLE}>
              {digit}
            </button>
          ))}
          <span />
          <button type="button" onClick={() => press('0')} className={KEY_STYLE}>
            0
          </button>
          <button
            type="button"
            onClick={erase}
            aria-label="Delete last number"
            className="w-[4.5rem] h-[4.5rem] flex items-center justify-center text-neutral-700"
          >
            <Delete className="w-6 h-6" />
          </button>
        </div>
        <button type="button" onClick={signOut} className="px-4 py-2 text-sm font-medium text-neutral-600">
          Forgot PIN? Sign out
        </button>
      </div>
    </div>
  );
}
