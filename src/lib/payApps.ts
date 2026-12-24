export interface PayApp {
  id: string;
  name: string;
  link: string;
}

// These only open the app: no payee or amount is sent, because UPI apps refuse payments
// started by a website. No package names either, as those can open the Play Store instead.
export const PAY_APPS: PayApp[] = [
  { id: 'super', name: 'super.money', link: 'super://' },
  { id: 'gpay', name: 'GPay', link: 'tez://upi/pay' },
  { id: 'phonepe', name: 'PhonePe', link: 'phonepe://pay' },
  { id: 'paytm', name: 'Paytm', link: 'paytmmp://pay' },
];

const KEY = 'paisa_paying';
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

export interface StartedPayment {
  appName: string;
  /** The day the payment was started, YYYY-MM-DD. */
  date: string;
}

/** Saved on the device because Android may close this page while the UPI app is open. */
export function rememberPayment(payment: StartedPayment): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...payment, startedAt: Date.now() }));
  } catch {
    // Storage unavailable: the user can still tap Add
  }
}

/** Returns the started payment once, then forgets it. */
export function takeStartedPayment(): StartedPayment | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    window.localStorage.removeItem(KEY);
    const saved = JSON.parse(raw) as Partial<StartedPayment> & { startedAt?: number };
    if (typeof saved.appName !== 'string' || typeof saved.date !== 'string') return null;
    if (!saved.startedAt || Date.now() - saved.startedAt > MAX_AGE_MS) return null;
    return { appName: saved.appName, date: saved.date };
  } catch {
    return null;
  }
}
