import { readFileSync } from 'node:fs';
import nodemailer from 'nodemailer';
import { logo } from './_emailLayout.js';

const firebase = JSON.parse(
  readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8'),
);
const DATABASE = `https://firestore.googleapis.com/v1/projects/${firebase.projectId}/databases/${firebase.firestoreDatabaseId}/documents`;

async function request(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) {
    const { message, status } = (Array.isArray(data) ? data[0] : data)?.error ?? {};
    throw new Error(`${new URL(url).hostname} said ${response.status} ${message ?? status ?? ''}`);
  }
  return data;
}

const postJson = (url, body, headers = {}) =>
  request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

const readNumber = (value) => Number(value?.doubleValue ?? value?.integerValue ?? 0);

/** The app stores 0.01 for a reminder without an amount (see src/lib/validation.ts). */
function readAmount(value) {
  const amount = readNumber(value);
  return amount === 0.01 ? 0 : amount;
}

/** Signs in with the owner's key, so it reads only what the database rules let them see. */
export async function openPaisa(refreshToken) {
  const { user_id: uid, id_token: idToken } = await postJson(
    `https://securetoken.googleapis.com/v1/token?key=${firebase.apiKey}`,
    { grant_type: 'refresh_token', refresh_token: refreshToken },
  );
  const headers = { Authorization: `Bearer ${idToken}` };

  return {
    /** Every entry, or only those with the given status. */
    async readEntries(status) {
      const equals = (field, value) => ({
        fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { stringValue: value } },
      });
      const filters = [equals('ownerId', uid), ...(status ? [equals('status', status)] : [])];
      const rows = await postJson(
        `${DATABASE}/users/${uid}:runQuery`,
        {
          structuredQuery: {
            from: [{ collectionId: 'transactions' }],
            where: { compositeFilter: { op: 'AND', filters } },
          },
        },
        headers,
      );
      return rows
        .filter((row) => row.document)
        .map(({ document: { fields } }) => ({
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
      const email = await build(await openPaisa(PAISA_KEY.trim()), new Date());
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
