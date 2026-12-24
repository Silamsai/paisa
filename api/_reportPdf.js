import { COLORS } from './_emailLayout.js';
import { money, showDay } from './_format.js';
import { bold, DARK, GREY, LEFT, startPdf, WIDTH } from './_pdf.js';

const ROW = 24;
const BAR_COLORS = ['#ea580c', '#db2777', '#0f766e', '#d97706', '#0284c7', '#dc2626', '#15803d', '#64748b'];

/** Draws the monthly report on A4 pages and returns the file. */
export async function buildReportPdf(report) {
  const page = startPdf(`Paisa report - ${report.title}`);
  const { doc, put } = page;
  const heading = (text, needed) => {
    page.makeRoom(34 + needed);
    put(text, LEFT, page.y, WIDTH, { size: 14, font: bold });
    page.y += 30;
  };

  page.band('Monthly report', report.title);
  page.boxes([
    ['Money in', money(report.moneyIn), COLORS.in],
    ['Money out', money(report.moneyOut), COLORS.out],
    ['Balance', money(report.balance), COLORS.balance],
  ]);

  for (const fact of report.facts) {
    put(fact, LEFT, page.y, WIDTH, { size: 10.5, color: '#334155' });
    page.y += 19;
  }
  page.y += 12;

  if (report.categories.length > 0) {
    heading('Where it went', 32);
    report.categories.forEach((category, index) => {
      page.makeRoom(32);
      const share = category.amount / report.moneyOut;
      put(category.name, LEFT, page.y, 280);
      put(`${money(category.amount)}  (${Math.round(share * 100)}%)`, LEFT + 285, page.y, 230, {
        font: bold,
        align: 'right',
      });
      doc.roundedRect(LEFT, page.y + 18, WIDTH, 6, 3).fill('#e2e8f0');
      doc
        .roundedRect(LEFT, page.y + 18, Math.max(6, WIDTH * share), 6, 3)
        .fill(BAR_COLORS[index % BAR_COLORS.length]);
      page.y += 32;
    });
    page.y += 14;

    heading('Who you paid the most', ROW);
    report.people.forEach((person, index) => {
      page.makeRoom(ROW);
      put(`${index + 1}.`, LEFT, page.y, 16);
      put(person.name, LEFT + 18, page.y, 322);
      put(money(person.amount), LEFT + 345, page.y, 170, { font: bold, align: 'right' });
      page.y += 21;
    });
    page.y += 16;
  }

  const tableHead = () => {
    doc.roundedRect(LEFT, page.y, WIDTH, 22, 5).fill('#eff6ff');
    const style = { size: 9, font: bold, color: '#1d4ed8' };
    put('Date', LEFT + 8, page.y + 5, 50, style);
    put('Details', LEFT + 62, page.y + 5, 200, style);
    put('Category', LEFT + 275, page.y + 5, 110, style);
    put('Amount', LEFT + 395, page.y + 5, 112, { ...style, align: 'right' });
    page.y += 28;
  };
  heading(`All entries (${report.entries.length})`, 28 + ROW);
  tableHead();
  for (const entry of report.entries) {
    if (page.makeRoom(ROW)) tableHead();
    const incoming = entry.direction === 'received';
    const details =
      entry.title === entry.payeeName ? entry.payeeName : `${entry.payeeName} - ${entry.title}`;
    put(showDay(entry.date), LEFT + 8, page.y, 50, { size: 9, color: GREY });
    put(details, LEFT + 62, page.y, 205, { size: 9 });
    put(entry.category, LEFT + 275, page.y, 115, { size: 9, color: GREY });
    put(`${incoming ? '+' : '-'}${money(entry.amount)}`, LEFT + 395, page.y, 112, {
      size: 9,
      font: bold,
      color: incoming ? COLORS.in : DARK,
      align: 'right',
    });
    doc.moveTo(LEFT, page.y + 18).lineTo(LEFT + WIDTH, page.y + 18).lineWidth(0.5).stroke('#e2e8f0');
    page.y += ROW;
  }

  return page.finish();
}
