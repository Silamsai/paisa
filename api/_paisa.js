import nodemailer from 'nodemailer';
import { logo } from './_emailLayout.js';
import { firebase, postJson, request, signInWithKey } from './_firebase.js';
import { addMonths } from './_format.js';

const DATABASE = `https://firestore.googleapis.com/v1/projects/${firebase.projectId}/databases/${firebase.firestoreDatabaseId}/documents`;

const readNumber = (value) => Number(value?.doubleValue ?? value?.integerValue ?? 0);

/** The app stores 0.01 for a reminder without an amount (see src/lib/validation.ts). */
function readAmount(value) {
  const amount = readNumber(value);
  return amount === 0.01 ? 0 : amount;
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
    return rows.filter((row) => row.document).map((row) => row.document.fields);
  };

  return {
    async readEntries() {
      const entries = await readAll('transactions');
      return entries.map((fields) => ({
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
    },

    /** The next EMI of each unfinished loan, shaped like a reminder. Saved by src/lib/emi.ts. */
    async readNextEmis() {
      const contacts = await readAll('contacts', { category: 'EMI' });
      return contacts
        .filter((fields) => fields.notes.stringValue.startsWith('{'))
        .map((fields) => ({ name: fields.name.stringValue, ...JSON.parse(fields.notes.stringValue) }))
        .filter((emi) => emi.paid < emi.count)
        .map((emi) => ({
          title: `EMI ${emi.paid + 1} of ${emi.count}`,
          payeeName: emi.name,
          direction: 'sent',
          amount: emi.amount,
          dueDate: addMonths(emi.firstDate, emi.paid),
          notes: '',
        }));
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
