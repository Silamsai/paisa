import { readTokenOwner } from './_firebase.js';
import { indiaDate } from './_format.js';
import { buildStatementPdf } from './_statementPdf.js';

const MAX_ENTRIES = 5000;

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

function readEntry(entry) {
  const amount = Number(entry?.amount);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry?.date) || Number.isNaN(Date.parse(entry.date)) || !Number.isFinite(amount)) {
    return null;
  }
  return {
    date: entry.date,
    amount,
    direction: entry.direction === 'received' ? 'received' : 'sent',
    status: entry.status === 'pending' ? 'pending' : 'completed',
    title: text(entry.title, 120),
    payeeName: text(entry.payeeName, 80),
    category: text(entry.category, 40),
    paidWith: text(entry.paidWith, 20),
    note: text(entry.note, 400),
  };
}

/** Turns the entries the app sends into a PDF. Nothing is kept. */
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const { entries, filter, owner } = req.body ?? {};
  if (!Array.isArray(entries) || entries.length === 0 || entries.length > MAX_ENTRIES) {
    return res.status(400).json({ error: 'Bad entries' });
  }
  const clean = entries.map(readEntry);
  if (clean.includes(null)) return res.status(400).json({ error: 'Bad entries' });

  try {
    if (!(await readTokenOwner((req.headers.authorization ?? '').replace(/^Bearer /, '')))) {
      return res.status(401).json({ error: 'Sign in again' });
    }
    const pdf = await buildStatementPdf({
      entries: clean,
      filter: text(filter, 80) || 'All entries',
      owner: text(owner, 80),
      today: indiaDate(new Date()),
    });
    res.setHeader('Content-Type', 'application/pdf');
    return res.status(200).send(pdf);
  } catch (error) {
    console.error('Statement failed:', error.message);
    return res.status(502).json({ error: 'Could not make the PDF' });
  }
}
