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
export const showMonth = (monthKey) => show({ month: 'long', year: 'numeric' })(`${monthKey}-01`);

/** Moves a YYYY-MM month back or forward. */
export function shiftMonth(monthKey, by) {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + by, 1)).toISOString().slice(0, 7);
}
