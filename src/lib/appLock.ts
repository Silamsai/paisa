import { useCallback, useEffect, useState } from 'react';

/** The PIN for opening Paisa on this device. Only a scrambled copy of it is saved. */
interface SavedLock {
  salt: string;
  hash: string;
  /** How many numbers the PIN has. Missing in older locks, which all have 4. */
  length?: number;
  /** Wrong PINs since the last right one. */
  wrong: number;
  /** No more tries before this time. */
  waitUntil: number;
}

export const PIN_MIN = 4;
export const PIN_MAX = 6;
/** Coming back within this time doesn't ask for the PIN. */
const OPEN_FOR_MS = 60_000;
const TRIES = 5;
const WAIT_MS = 30_000;

const LOCK_KEY = 'paisa_lock';
const LAST_USED_KEY = 'paisa_last_used';

function readLock(): SavedLock | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(LOCK_KEY) || 'null') as SavedLock | null;
    return saved?.hash && saved.salt ? saved : null;
  } catch {
    return null;
  }
}

const writeLock = (lock: SavedLock) => window.localStorage.setItem(LOCK_KEY, JSON.stringify(lock));

function markUsed() {
  try {
    window.localStorage.setItem(LAST_USED_KEY, String(Date.now()));
  } catch {
    // Storage is full: the PIN is asked sooner
  }
}

function isAwayTooLong(): boolean {
  const away = Date.now() - Number(window.localStorage.getItem(LAST_USED_KEY));
  // Below 0 when the phone's clock was turned back
  return !(away >= 0 && away < OPEN_FOR_MS);
}

async function hashPin(pin: string, salt: string): Promise<string> {
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', text.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations: 200_000 },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Returns '' when the PIN is right, or what to tell the person. */
async function checkPin(pin: string): Promise<string> {
  const lock = readLock();
  if (!lock) return '';
  // Never longer than the full wait, also when the clock was changed
  const wait = Math.min(lock.waitUntil - Date.now(), WAIT_MS);
  if (wait > 0) return `Too many wrong tries. Wait ${Math.ceil(wait / 1000)} seconds.`;
  if ((await hashPin(pin, lock.salt)) === lock.hash) {
    if (lock.wrong > 0) writeLock({ ...lock, wrong: 0, waitUntil: 0 });
    return '';
  }
  const wrong = lock.wrong + 1;
  const mustWait = wrong % TRIES === 0;
  writeLock({ ...lock, wrong, waitUntil: mustWait ? Date.now() + WAIT_MS : 0 });
  return mustWait ? `Too many wrong tries. Wait ${WAIT_MS / 1000} seconds.` : 'Wrong PIN. Try again.';
}

export interface AppLock {
  on: boolean;
  locked: boolean;
  /** How many numbers the PIN has. */
  pinLength: number;
  turnOn: (pin: string) => Promise<void>;
  /** Like `unlock`, but also stops asking from now on. */
  turnOff: (pin: string) => Promise<string>;
  /** Returns '' when the PIN is right, or what to tell the person. */
  unlock: (pin: string) => Promise<string>;
  /** Forgets the PIN, for signing out. */
  remove: () => void;
}

export function useAppLock(): AppLock {
  const [on, setOn] = useState(() => readLock() !== null);
  const [locked, setLocked] = useState(() => readLock() !== null && isAwayTooLong());

  useEffect(() => {
    if (!on || locked) return;
    // Either the app was in use until now, or it comes back from being away
    const look = () => {
      if (isAwayTooLong()) setLocked(true);
      else markUsed();
    };
    const onChange = () => {
      if (document.visibilityState === 'visible') look();
      else markUsed();
    };
    // Phones can close an app without telling it, so the time is also saved while it is open
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') look();
    }, 5_000);
    if (document.visibilityState === 'visible') look();
    document.addEventListener('visibilitychange', onChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onChange);
    };
  }, [on, locked]);

  const turnOn = async (pin: string) => {
    const salt = crypto.randomUUID();
    writeLock({ salt, hash: await hashPin(pin, salt), length: pin.length, wrong: 0, waitUntil: 0 });
    markUsed();
    setOn(true);
  };

  const remove = useCallback(() => {
    window.localStorage.removeItem(LOCK_KEY);
    window.localStorage.removeItem(LAST_USED_KEY);
    setOn(false);
    setLocked(false);
  }, []);

  const turnOff = async (pin: string) => {
    const problem = await checkPin(pin);
    if (!problem) remove();
    return problem;
  };

  const unlock = async (pin: string) => {
    const problem = await checkPin(pin);
    if (!problem) {
      markUsed();
      setLocked(false);
    }
    return problem;
  };

  const pinLength = readLock()?.length ?? PIN_MIN;

  return { on, locked, pinLength, turnOn, turnOff, unlock, remove };
}
