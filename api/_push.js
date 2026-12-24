import { createECDH, createHmac } from 'node:crypto';
import webpush from 'web-push';
import { indiaDate, money, showDay } from './_format.js';
import { describe, details } from './_reminderEmail.js';

const MAX_NOTICES = 15;
// Phones refuse messages over 4 KB once they are encrypted
const MAX_BYTES = 3000;

/** Made from PAISA_KEY, so there are no more keys to create and paste into Vercel. */
export function pushKeys(secret) {
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(createHmac('sha256', secret.trim()).update('paisa phone notifications').digest());
  return { publicKey: ecdh.getPublicKey('base64url'), privateKey: ecdh.getPrivateKey('base64url') };
}

/**
 * One notification for each thing due today or late, like the number on the bell in the app.
 * Android counts them on the app icon. The app closes them by tag once they are done.
 */
export function dueNotices(items, now, limitText = '') {
  const today = indiaDate(now);
  const due = items
    .filter((item) => item.dueDate && item.dueDate <= today)
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
    .map((item) => ({
      tag: item.id,
      title: describe(item).slice(0, 80),
      body: [item.dueDate === today ? 'Due today' : `Late, was due ${showDay(item.dueDate)}`, details(item)]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 100),
    }));
  if (limitText) due.unshift({ tag: 'limit', title: 'You crossed your monthly limit', body: limitText });
  return due;
}

/** On Mondays: what was spent last week, Monday to Sunday. Otherwise, or when nothing was spent, an empty list. */
export function weekNotice(entries, now) {
  if (new Date(`${indiaDate(now)}T00:00:00Z`).getUTCDay() !== 1) return [];
  const between = (from, to) =>
    entries.filter(
      (e) =>
        e.status === 'completed' &&
        e.direction === 'sent' &&
        e.date >= indiaDate(now, from) &&
        e.date <= indiaDate(now, to),
    );
  const sum = (list) => Math.round(list.reduce((total, e) => total + e.amount, 0));
  const week = between(-7, -1);
  const spent = sum(week);
  if (!spent) return [];

  const categories = new Map();
  for (const e of week) categories.set(e.category, (categories.get(e.category) ?? 0) + e.amount);
  const [name, amount] = [...categories].sort((a, b) => b[1] - a[1])[0];
  const before = sum(between(-14, -8));
  const change = spent - before;
  return [
    {
      tag: 'week',
      open: 'history',
      title: `You spent ${money(spent)} last week`,
      body: [
        `Mostly on ${name}, ${money(Math.round(amount))}`,
        before > 0 && change !== 0 && `${money(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than the week before`,
      ]
        .filter(Boolean)
        .join('. '),
    },
  ];
}

/** Sends to every phone where notifications were turned on. Returns how many got it. */
export async function sendNotices(paisa, secret, notices) {
  const list = notices.slice(0, MAX_NOTICES);
  while (Buffer.byteLength(JSON.stringify(list)) > MAX_BYTES) list.pop();
  const phones = await paisa.readPhones();
  const options = {
    vapidDetails: { subject: 'https://paiisaa.vercel.app', ...pushKeys(secret) },
    TTL: 24 * 60 * 60,
    urgency: 'high',
    timeout: 10000,
  };
  const results = await Promise.all(
    phones.map(async ({ id, endpoint, p256dh, auth }) => {
      try {
        await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(list), options);
        return true;
      } catch (error) {
        console.error('Phone notification failed:', error.statusCode ?? error.message);
        // The app was removed or notifications were turned off on that phone
        if (error.statusCode === 404 || error.statusCode === 410) await paisa.forgetPhone(id);
        return false;
      }
    }),
  );
  return results.filter(Boolean).length;
}
