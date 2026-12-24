import type { Transaction } from '../types/finance';
import { readPaidWith } from './paidWith';

/** Asks api/statement.js for a PDF of these entries and saves it on the device. */
export async function downloadStatement(
  picked: Transaction[],
  filter: string,
  owner: string,
  getIdToken: () => Promise<string>,
): Promise<void> {
  const entries = [...picked].sort((a, b) => a.date.localeCompare(b.date));
  const response = await fetch('/api/statement', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await getIdToken()}` },
    body: JSON.stringify({
      filter,
      owner,
      entries: entries.map((tx) => {
        const { paidWith, note } = readPaidWith(tx);
        return {
          title: tx.title,
          payeeName: tx.payeeName,
          category: tx.category,
          direction: tx.direction,
          status: tx.status,
          amount: tx.amount,
          date: tx.date,
          paidWith: tx.status === 'completed' ? paidWith : '',
          note,
        };
      }),
    }),
  });
  if (!response.ok) throw new Error(`/api/statement said ${response.status}`);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `Paisa-statement-${entries[0].date}-to-${entries.at(-1)?.date}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Some phones start saving a moment after the click
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}
