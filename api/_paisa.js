import nodemailer from 'nodemailer';
import { logo } from './_emailLayout.js';
import { firebase, postJson, request, signInWithKey } from './_firebase.js';
import { addMonths, cardBill, indiaDate, money } from './_format.js';

const DATABASE = `https://firestore.googleapis.com/v1/projects/${firebase.projectId}/databases/${firebase.firestoreDatabaseId}/documents`;

const readNumber = (value) => Number(value?.doubleValue ?? value?.integerValue ?? 0);

/** The app stores 0.01 for a reminder without an amount (see src/lib/validation.ts). */
function readAmount(value) {
  const amount = readNumber(value);
  return amount === 0.01 ? 0 : amount;
}

/** Entries of a monthly one that are due but not saved yet. Same ids as in src/lib/savedEntries.ts. */
function dueRepeats(id, name, item, today) {
  const entries = [];
  for (let count = item.done; addMonths(item.firstDate, count) <= today; count += 1) {
    const date = addMonths(item.firstDate, count);
    entries.push({
      id: `rep_${id}_${date}`,
      contactId: item.cardId,
      title: name,
      payeeName: name,
      direction: item.direction,
      status: 'completed',
      category: item.category,
      date,
      dueDate: '',
      notes: '',
      amount: item.amount,
    });
  }
  return entries;
}

/** Signs in with the owner's key, so it reads only what the database rules let them see. */
export async function openPaisa(refreshToken) {
  const { uid, idToken } = await signInWithKey(refreshToken);
  const headers = { Authorization: `Bearer ${idToken}` };

  const readAll = async (collectionId, where = {}) => {
    const filters = Object.entries({ ownerId: uid, ...where }).map(([field, value]) => ({
      fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { stringValue: value } },
    }));
    const rows = await postJson(
      `${DATABASE}/users/${uid}:runQuery`,
      { structuredQuery: { from: [{ collectionId }], where: { compositeFilter: { op: 'AND', filters } } } },
      headers,
    );
    return rows
      .filter((row) => row.document)
      .map(({ document }) => ({ id: document.name.split('/').pop(), fields: document.fields }));
  };

  return {
    uid,

    /** All entries, also the monthly ones that the app adds the next time it opens. */
    async readEntries() {
      const [entries, repeating] = await Promise.all([
        readAll('transactions'),
        readAll('contacts', { category: 'Repeating' }),
      ]);
      const saved = entries.map(({ id, fields }) => ({
        id,
        contactId: fields.contactId?.stringValue ?? '',
        title: fields.title.stringValue,
        payeeName: fields.payeeName.stringValue,
        direction: fields.direction.stringValue,
        status: fields.status.stringValue,
        category: fields.category.stringValue,
        date: fields.date.stringValue,
        dueDate: fields.dueDate.stringValue,
        notes: fields.notes.stringValue,
        amount: readAmount(fields.amount),
      }));
      const savedIds = new Set(saved.map((entry) => entry.id));
      const today = indiaDate(new Date());
      const waiting = repeating
        .filter(({ fields }) => fields.notes.stringValue.startsWith('{'))
        .flatMap(({ id, fields }) => dueRepeats(id, fields.name.stringValue, JSON.parse(fields.notes.stringValue), today));
      return [...saved, ...waiting.filter((entry) => !savedIds.has(entry.id))];
    },

    /** The next EMI of each unfinished loan, shaped like a reminder. Saved by src/lib/emi.ts. */
    async readNextEmis() {
      const contacts = await readAll('contacts', { category: 'EMI' });
      return contacts
        .filter(({ fields }) => fields.notes.stringValue.startsWith('{'))
        .map(({ id, fields }) => ({ id, name: fields.name.stringValue, ...JSON.parse(fields.notes.stringValue) }))
        .filter((emi) => emi.paid < emi.count)
        .map((emi) => ({
          id: `emi-${emi.id}`,
          title: `EMI ${emi.paid + 1} of ${emi.count}`,
          payeeName: emi.name,
          direction: 'sent',
          amount: emi.amount,
          dueDate: addMonths(emi.firstDate, emi.paid),
          notes: '',
        }));
    },

    /** Unpaid credit card bills, shaped like a reminder. Saved by src/lib/cards.ts. */
    async readCardBills(entries) {
      const contacts = await readAll('contacts', { category: 'Credit card' });
      return contacts
        .filter(({ fields }) => fields.notes.stringValue.startsWith('{'))
        .map(({ id, fields }) => {
          const card = JSON.parse(fields.notes.stringValue);
          const uses = entries.filter((e) => e.contactId === id && e.status === 'completed');
          const { owed, dueDate } = cardBill(card, uses);
          return {
            id: `card-${id}`,
            title: 'Credit card bill',
            payeeName: [fields.name.stringValue, card.label].filter(Boolean).join(' '),
            direction: 'sent',
            amount: owed,
            dueDate,
            notes: '',
          };
        })
        .filter((bill) => bill.amount > 0);
    },

    /** Notes with a day to be reminded, shaped like a reminder. Saved by src/lib/notes.ts. */
    async readNoteReminders() {
      const contacts = await readAll('contacts', { category: 'Note' });
      return contacts
        .filter(({ fields }) => fields.notes.stringValue.startsWith('{'))
        .map(({ id, fields }) => {
          const { text, remindOn } = JSON.parse(fields.notes.stringValue);
          const title = fields.name.stringValue;
          return { id, title, payeeName: title, direction: 'note', amount: 0, dueDate: remindOn, notes: text === title ? '' : text };
        })
        .filter((note) => note.dueDate);
    },

    /**
     * Things to buy with a day to be reminded, shaped like a note. Saved by src/lib/toBuy.ts.
     * The app itself says when there is enough money for one.
     */
    async readToBuyReminders() {
      const contacts = await readAll('contacts', { category: 'To buy' });
      return contacts
        .filter(({ fields }) => fields.notes.stringValue.startsWith('{'))
        .map(({ id, fields }) => ({ id, name: fields.name.stringValue, ...JSON.parse(fields.notes.stringValue) }))
        .filter(({ remind, boughtOn }) => remind && remind !== 'money' && !boughtOn)
        .map(({ id, name, price, remind }) => ({
          id,
          title: name,
          payeeName: name,
          direction: 'note',
          amount: 0,
          dueDate: remind,
          notes: price ? `To buy, ${money(price)}` : 'To buy',
        }));
    },

    /** Phones with notifications turned on. Saved by src/lib/phoneAlerts.ts. */
    async readPhones() {
      const contacts = await readAll('contacts', { category: 'Phone alerts' });
      return contacts
        .filter(({ fields }) => fields.notes.stringValue.startsWith('{'))
        .map(({ id, fields }) => ({ id, ...JSON.parse(fields.notes.stringValue) }));
    },

    async forgetPhone(id) {
      await request(`${DATABASE}/users/${uid}/contacts/${id}`, { method: 'DELETE', headers });
    },

    async readMonthlyBudget() {
      const { fields } = await request(`${DATABASE}/users/${uid}`, { headers });
      return readNumber(fields?.monthlyBudget);
    },
  };
}

/**
 * Makes a scheduled email from vercel.json. `build` gets the owner's Paisa data and returns
 * the email, or null to send nothing. It always goes to GMAIL_USER, and all secrets live in
 * Vercel's settings.
 */
export function emailJob(build) {
  return async function handler(req, res) {
    const { CRON_SECRET, GMAIL_USER, GMAIL_APP_PASSWORD, PAISA_KEY } = process.env;
    if (!CRON_SECRET || req.headers.authorization !== `Bearer ${CRON_SECRET}`) {
      return res.status(401).json({ error: 'Not allowed' });
    }
    const missing = Object.entries({ GMAIL_USER, GMAIL_APP_PASSWORD, PAISA_KEY })
      .filter(([, value]) => !value)
      .map(([name]) => name);
    if (missing.length > 0) {
      console.error('Missing in Vercel settings:', missing.join(', '));
      return res.status(500).json({ error: 'Email is not set up yet' });
    }

    try {
      const email = await build(await openPaisa(PAISA_KEY), new Date());
      if (!email) return res.status(200).json({ sent: false, reason: 'Nothing to send today' });

      const address = GMAIL_USER.trim();
      await nodemailer
        .createTransport({
          service: 'gmail',
          // Google shows the app password in groups of four with spaces
          auth: { user: address, pass: GMAIL_APP_PASSWORD.replace(/\s/g, '') },
        })
        .sendMail({
          ...email,
          from: { name: 'Paisa', address },
          to: address,
          attachments: [
            { filename: 'paisa.png', content: logo, cid: 'logo', contentDisposition: 'inline' },
            ...(email.attachments ?? []),
          ],
        });
      return res.status(200).json({ sent: true });
    } catch (error) {
      console.error('Email failed:', error.message);
      return res.status(500).json({ error: 'Could not send the email' });
    }
  };
}
