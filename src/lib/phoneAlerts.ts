import { useEffect, useRef, useState } from 'react';
import type { Contact } from '../types/finance';
import { createContact, deleteContact, type ContactInput } from './firestoreService';
import { FIELD_LIMITS } from './validation';

/** A phone that gets notifications. */
export interface AlertPhone {
  id: string;
  endpoint: string;
}

export const PHONE_CATEGORY = 'Phone alerts';
// The address of this phone, kept while notifications are on here
const ENDPOINT_KEY = 'paisa_alerts';

// Like an EMI, this is saved as a contact because of the database rules. api/_paisa.js reads it.
function toContact(subscription: PushSubscription): ContactInput {
  const { endpoint, keys } = subscription.toJSON();
  const notes = JSON.stringify({ endpoint, p256dh: keys?.p256dh, auth: keys?.auth });
  if (notes.length > FIELD_LIMITS.notesMax) throw new Error('This phone address is too long to save.');
  return { name: 'Phone notifications', upiId: '', type: 'bill', category: PHONE_CATEGORY, notes };
}

/** Returns null for ordinary contacts. */
export function contactToPhone(contact: Contact): AlertPhone | null {
  if (contact.category !== PHONE_CATEGORY || !contact.notes.startsWith('{')) return null;
  try {
    return { id: contact.id, endpoint: (JSON.parse(contact.notes) as AlertPhone).endpoint };
  } catch {
    return null;
  }
}

const toBase64Url = (bytes: ArrayBuffer | null | undefined) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes ?? new ArrayBuffer(0))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** Signs this phone up, or gives the sign-up it already has while the server's key is the same. */
async function subscribe(): Promise<PushSubscription> {
  const response = await fetch('/api/push');
  if (!response.ok) throw new Error(`/api/push said ${response.status}`);
  const { publicKey } = (await response.json()) as { publicKey: string };
  const { pushManager } = await navigator.serviceWorker.ready;
  const existing = await pushManager.getSubscription();
  if (existing && toBase64Url(existing.options.applicationServerKey) === publicKey) return existing;
  await existing?.unsubscribe();
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
}

const isSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export interface PhoneAlerts {
  on: boolean;
  busy: boolean;
  message: string;
  turnOn: () => Promise<void>;
  turnOff: () => Promise<void>;
  sendNow: () => Promise<void>;
}

/** Notifications on this phone. `phones` is null until the saved ones have loaded. */
export function usePhoneAlerts(
  uid: string | null,
  phones: AlertPhone[] | null,
  getIdToken: () => Promise<string>,
): PhoneAlerts {
  const [endpoint, setEndpoint] = useState(() => window.localStorage.getItem(ENDPOINT_KEY) ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const checkedFor = useRef<string | null>(null);

  const remember = (value: string) => {
    if (value) window.localStorage.setItem(ENDPOINT_KEY, value);
    else window.localStorage.removeItem(ENDPOINT_KEY);
    setEndpoint(value);
  };

  const forget = async (address: string) => {
    if (!uid) return;
    for (const phone of phones ?? []) {
      if (phone.endpoint === address) await deleteContact(uid, phone.id);
    }
  };

  const signUp = async () => {
    if (!uid) return;
    const subscription = await subscribe();
    if (endpoint && endpoint !== subscription.endpoint) await forget(endpoint);
    if (!phones?.some((phone) => phone.endpoint === subscription.endpoint)) {
      await createContact(uid, toContact(subscription));
    }
    remember(subscription.endpoint);
  };

  const sendNow = async () => {
    const response = await fetch('/api/push', {
      method: 'POST',
      headers: { Authorization: `Bearer ${await getIdToken()}` },
    });
    if (response.status === 403) throw new Error('Only the owner of this app can get notifications.');
    const { sent = 0 } = (await response.json()) as { sent?: number };
    if (!sent) throw new Error("The notification couldn't be sent. Turn this off and on again.");
    setMessage('Sent. Look at your notifications.');
  };

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    try {
      await task();
    } catch (error) {
      console.error('Phone notifications failed:', error);
      const text = error instanceof Error ? error.message : '';
      setMessage(/push service/i.test(text) ? BRAVE_HELP : text || 'That did not work. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  // Phones change their address now and then, so it is checked each time the app opens
  useEffect(() => {
    if (!uid || !phones || !endpoint || checkedFor.current === uid) return;
    checkedFor.current = uid;
    if (!isSupported() || Notification.permission !== 'granted') return;
    signUp().catch((error) => console.error('Checking phone notifications failed:', error));
  });

  return {
    on: Boolean(endpoint) && Boolean(phones?.some((phone) => phone.endpoint === endpoint)),
    busy,
    message,
    turnOn: () =>
      run(async () => {
        if (!isSupported()) throw new Error('Install Paisa on your phone first, then open it from its icon.');
        if ((await Notification.requestPermission()) !== 'granted') {
          throw new Error('Notifications are blocked. Allow them for Paisa in your phone settings.');
        }
        await signUp();
        await sendNow();
      }),
    turnOff: () =>
      run(async () => {
        await forget(endpoint);
        remember('');
        if (!isSupported()) return;
        const registration = await navigator.serviceWorker.getRegistration();
        await (await registration?.pushManager.getSubscription())?.unsubscribe();
        await closeDoneAlerts([]);
      }),
    sendNow: () => run(sendNow),
  };
}

const BRAVE_HELP =
  'Your browser blocked it. In Brave, open Settings, then Privacy, turn on "Use Google services for push messaging", and try again.';

/** Removes notifications for things that are done, and shows how many are left on the icon. */
export async function closeDoneAlerts(dueTags: string[]): Promise<void> {
  if ('setAppBadge' in navigator) {
    await (dueTags.length > 0 ? navigator.setAppBadge(dueTags.length) : navigator.clearAppBadge());
  }
  const registration = await navigator.serviceWorker?.getRegistration();
  for (const notification of (await registration?.getNotifications()) ?? []) {
    if (!dueTags.includes(notification.tag)) notification.close();
  }
}
