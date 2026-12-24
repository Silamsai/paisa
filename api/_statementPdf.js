import { COLORS } from './_emailLayout.js';
import { money, showDay, showFullDay, showMonth } from './_format.js';
import { bold, DARK, GREY, LEFT, startPdf, WIDTH } from './_pdf.js';

const ROW = 36;
const COLUMNS = {
  date: [LEFT + 10, 50],
  details: [LEFT + 66, 166],
  category: [LEFT + 242, 92],
  paidWith: [LEFT + 340, 72],
  amount: [LEFT + 412, 93],
};

const total = (entries, direction) =>
  entries
    .filter((e) => e.status === 'completed' && e.direction === direction)
    .reduce((sum, e) => sum + e.amount, 0);

/** Every entry that was picked in History, oldest first, with a total for each month. */
export async function buildStatementPdf({ owner, filter, entries, today }) {
  const page = startPdf(`Paisa statement - ${filter}`);
  const { doc, put } = page;
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const moneyIn = total(sorted, 'received');
  const moneyOut = total(sorted, 'sent');

  page.band('Statement', filter);

  // Who, which days and when it was made
  const facts = [
    ['Name', owner || 'Paisa user'],
    ['Period', `${showFullDay(sorted[0].date)} to ${showFullDay(sorted.at(-1).date)}`],
    ['Entries', String(sorted.length)],
    ['Made on', showFullDay(today)],
  ];
  const starts = [0, 140, 350, 425];
  facts.forEach(([label, value], index) => {
    const width = (starts[index + 1] ?? WIDTH) - starts[index] - 10;
    put(label, LEFT + starts[index], page.y, width, { size: 8.5, color: GREY });
    put(value, LEFT + starts[index], page.y + 13, width, { size: 10, font: bold });
  });
  page.y += 46;

  page.boxes([
    ['Money in', money(moneyIn), COLORS.in],
    ['Money out', money(moneyOut), COLORS.out],
    ['Balance', money(moneyIn - moneyOut), COLORS.balance],
  ]);

  if (sorted.some((e) => e.status === 'pending')) {
    put('To pay and to receive are not in the totals until they are done.', LEFT, page.y - 6, WIDTH, {
      size: 8.5,
      color: GREY,
    });
    page.y += 18;
  }

  const tableHead = () => {
    doc.roundedRect(LEFT, page.y, WIDTH, 24, 6).fill('#f0f0f0');
    const style = { size: 9, font: bold, color: '#000000' };
    put('Date', COLUMNS.date[0], page.y + 6, COLUMNS.date[1], style);
    put('Details', COLUMNS.details[0], page.y + 6, COLUMNS.details[1], style);
    put('Category', COLUMNS.category[0], page.y + 6, COLUMNS.category[1], style);
    put('Paid with', COLUMNS.paidWith[0], page.y + 6, COLUMNS.paidWith[1], style);
    put('Amount', COLUMNS.amount[0], page.y + 6, COLUMNS.amount[1], { ...style, align: 'right' });
    page.y += 30;
  };

  for (const month of new Set(sorted.map((e) => e.date.slice(0, 7)))) {
    const items = sorted.filter((e) => e.date.startsWith(month));
    page.makeRoom(30 + 30 + ROW);
    put(showMonth(month), LEFT, page.y, 220, { size: 13, font: bold });
    put(
      `In ${money(total(items, 'received'))}    Out ${money(total(items, 'sent'))}`,
      LEFT + 225,
      page.y + 3,
      WIDTH - 225,
      { size: 9.5, font: bold, color: '#404040', align: 'right' },
    );
    page.y += 26;
    tableHead();

    for (const entry of items) {
      if (page.makeRoom(ROW)) tableHead();
      const incoming = entry.direction === 'received';
      const pending = entry.status === 'pending';
      const y = page.y;
      const small = [entry.title === entry.payeeName ? '' : entry.title, entry.note].filter(Boolean).join(' - ');
      // Rows with one line sit in the middle
      const nameY = small ? y : y + 6;
      put(showDay(entry.date), COLUMNS.date[0], y + 6, COLUMNS.date[1], { size: 9, color: GREY });
      put(entry.payeeName, COLUMNS.details[0], nameY, COLUMNS.details[1], { size: 9.5, font: bold });
      if (small) put(small, COLUMNS.details[0], y + 14, COLUMNS.details[1], { size: 8, color: GREY });
      put(entry.category, COLUMNS.category[0], y + 6, COLUMNS.category[1], { size: 9, color: '#404040' });
      put(pending ? '-' : entry.paidWith, COLUMNS.paidWith[0], y + 6, COLUMNS.paidWith[1], {
        size: 9,
        color: '#404040',
      });
      // A reminder can be saved without an amount
      put(entry.amount ? `${incoming ? '+' : '-'}${money(entry.amount)}` : 'Not set', COLUMNS.amount[0], pending ? y : y + 6, COLUMNS.amount[1], {
        size: 9.5,
        font: bold,
        color: pending ? GREY : incoming ? COLORS.in : DARK,
        align: 'right',
      });
      if (pending) {
        put(incoming ? 'To receive' : 'To pay', COLUMNS.amount[0], y + 14, COLUMNS.amount[1], {
          size: 8,
          color: '#b45309',
          align: 'right',
        });
      }
      doc.moveTo(LEFT, y + 29).lineTo(LEFT + WIDTH, y + 29).lineWidth(0.5).stroke('#e5e5e5');
      page.y += ROW;
    }
    page.y += 14;
  }

  return page.finish();
}
