import { readTokenOwner } from './_firebase.js';
import { openPaisa } from './_paisa.js';
import { dueNotices, pushKeys, sendNotices } from './_push.js';

/** GET gives the public key a phone needs to sign up. POST sends the owner what is due right now. */
export default async function handler(req, res) {
  const { PAISA_KEY } = process.env;
  if (!PAISA_KEY) return res.status(501).json({ error: 'Notifications are not set up yet' });
  if (req.method === 'GET') return res.status(200).json({ publicKey: pushKeys(PAISA_KEY).publicKey });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use GET or POST' });

  try {
    const uid = await readTokenOwner((req.headers.authorization ?? '').replace(/^Bearer /, ''));
    if (!uid) return res.status(401).json({ error: 'Sign in again' });
    const paisa = await openPaisa(PAISA_KEY);
    if (uid !== paisa.uid) return res.status(403).json({ error: 'Not allowed' });

    const [entries, emis, notes, toBuy] = await Promise.all([
      paisa.readEntries(),
      paisa.readNextEmis(),
      paisa.readNoteReminders(),
      paisa.readToBuyReminders(),
    ]);
    const bills = await paisa.readCardBills(entries);
    const pending = entries.filter((e) => e.status === 'pending');
    const notices = dueNotices([...pending, ...emis, ...bills, ...notes, ...toBuy], new Date());
    const sent = await sendNotices(
      paisa,
      PAISA_KEY,
      notices.length > 0
        ? notices
        : [{ tag: 'test', title: 'Notifications are on', body: 'Nothing is due right now.' }],
    );
    return res.status(200).json({ sent });
  } catch (error) {
    console.error('Phone notification failed:', error.message);
    return res.status(502).json({ error: 'Could not send' });
  }
}
