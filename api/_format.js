const DAY_MS = 24 * 60 * 60 * 1000;

export const money = (amount) =>
  amount.toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  });

/** Today's date in India as YYYY-MM-DD. The server itself runs on UTC. */
export function indiaDate(now, addDays = 0) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date(now.getTime() + addDays * DAY_MS),
  );
}

const show = (options) => (isoDate) =>
  new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', ...options });

export const showDay = show({ day: 'numeric', month: 'short' });
export const showFullDay = show({ day: 'numeric', month: 'short', year: 'numeric' });
export const showMonth = (monthKey) => show({ month: 'long', year: 'numeric' })(`${monthKey}-01`);

/** The same day some months later, or the last day when that month is shorter. */
export function addMonths(isoDate, months) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

/** Moves a YYYY-MM month back or forward. */
export function shiftMonth(monthKey, by) {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + by, 1)).toISOString().slice(0, 7);
}

const DAYS_TO_PAY = 18;

/** What is owed on a credit card and when. Keep in step with cardTotals in src/lib/cards.ts. */
export function cardBill(card, uses) {
  const spent = uses.reduce((sum, use) => sum + (use.direction === 'sent' ? use.amount : -use.amount), 0);
  let index = card.billsDone;
  if (card.clearSince) {
    const newDates = uses.map((use) => use.date).filter((date) => date >= card.clearSince);
    const first = newDates.sort()[0] ?? card.clearSince;
    const earliest = new Date(Date.parse(first) + DAYS_TO_PAY * DAY_MS).toISOString().slice(0, 10);
    while (addMonths(card.firstDue, index) < earliest) index += 1;
  }
  return {
    owed: Math.round((card.opening + spent - card.paid) * 100) / 100,
    dueDate: addMonths(card.firstDue, index),
  };
}
