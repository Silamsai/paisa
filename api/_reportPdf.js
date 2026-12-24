import { readFileSync } from 'node:fs';
import PDFDocument from 'pdfkit';
import { COLORS, logo } from './_emailLayout.js';
import { money, showDay } from './_format.js';

const regular = readFileSync(new URL('./_assets/Poppins-Regular.ttf', import.meta.url));
const bold = readFileSync(new URL('./_assets/Poppins-SemiBold.ttf', import.meta.url));

const LEFT = 40;
const WIDTH = 515;
const BOTTOM = 780;
const ROW = 24;
const DARK = '#0f172a';
const GREY = '#64748b';
const BAR_COLORS = ['#4f46e5', '#db2777', '#0f766e', '#d97706', '#0284c7', '#7c3aed', '#15803d', '#64748b'];

// Poppins has English and Hindi letters only. Emoji and other scripts would print as empty boxes.
const printable = (text) =>
  text.replace(/[^\u0020-\u024f\u0900-\u097f\u2010-\u2026\u20b9]/gu, '').trim() || '(name in Paisa)';

/** Draws the monthly report on A4 pages and returns the file. */
export async function buildReportPdf(report) {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    bufferPages: true,
    font: regular,
    info: { Title: `Paisa report - ${report.title}`, Author: 'Paisa' },
  });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const finished = new Promise((resolve, reject) => doc.on('end', resolve).on('error', reject));

  /** One line of text, shortened with dots when it is wider than its space. */
  const put = (text, x, y, width, { size = 10, font = regular, color = DARK, align = 'left' } = {}) => {
    doc.font(font).fontSize(size).fillColor(color);
    let line = printable(text);
    if (doc.widthOfString(line) > width) {
      while (line && doc.widthOfString(`${line}…`) > width) line = line.slice(0, -1);
      line = `${line.trimEnd()}…`;
    }
    const offset = align === 'right' ? width - doc.widthOfString(line) : 0;
    doc.text(line, x + offset, y, { lineBreak: false });
  };

  let y = 0;
  const makeRoom = (height) => {
    if (y + height <= BOTTOM) return false;
    doc.addPage();
    y = 40;
    return true;
  };
  const heading = (text, needed) => {
    makeRoom(34 + needed);
    put(text, LEFT, y, WIDTH, { size: 14, font: bold });
    y += 30;
  };

  // Top band
  doc.rect(0, 0, 595.28, 104).fill(doc.linearGradient(0, 0, 595, 0).stop(0, '#4f46e5').stop(1, '#7c3aed'));
  doc.save().roundedRect(LEFT, 30, 44, 44, 11).clip().image(logo, LEFT, 30, { width: 44 }).restore();
  put('Paisa', LEFT + 58, 37, 200, { size: 20, font: bold, color: '#ffffff' });
  put('Monthly report', 300, 31, 255, { size: 10, color: '#ffffff', align: 'right' });
  put(report.title, 300, 45, 255, { size: 18, font: bold, color: '#ffffff', align: 'right' });

  // Three totals
  y = 126;
  [
    ['Money in', report.moneyIn, COLORS.in],
    ['Money out', report.moneyOut, COLORS.out],
    ['Balance', report.balance, COLORS.balance],
  ].forEach(([label, amount, color], index) => {
    const x = LEFT + index * 175;
    doc.roundedRect(x, y, 165, 70, 12).fill(color);
    put(label, x + 14, y + 13, 137, { size: 10, color: '#ffffff' });
    put(money(amount), x + 14, y + 30, 137, {
      size: money(amount).length > 12 ? 13 : 18,
      font: bold,
      color: '#ffffff',
    });
  });
  y += 88;

  for (const fact of report.facts) {
    put(fact, LEFT, y, WIDTH, { size: 10.5, color: '#334155' });
    y += 19;
  }
  y += 12;

  if (report.categories.length > 0) {
    heading('Where it went', 32);
    report.categories.forEach((category, index) => {
      makeRoom(32);
      const share = category.amount / report.moneyOut;
      put(category.name, LEFT, y, 280);
      put(`${money(category.amount)}  (${Math.round(share * 100)}%)`, LEFT + 285, y, 230, {
        font: bold,
        align: 'right',
      });
      doc.roundedRect(LEFT, y + 18, WIDTH, 6, 3).fill('#e2e8f0');
      doc
        .roundedRect(LEFT, y + 18, Math.max(6, WIDTH * share), 6, 3)
        .fill(BAR_COLORS[index % BAR_COLORS.length]);
      y += 32;
    });
    y += 14;

    heading('Who you paid the most', ROW);
    report.people.forEach((person, index) => {
      makeRoom(ROW);
      put(`${index + 1}.`, LEFT, y, 16);
      put(person.name, LEFT + 18, y, 322);
      put(money(person.amount), LEFT + 345, y, 170, { font: bold, align: 'right' });
      y += 21;
    });
    y += 16;
  }

  const tableHead = () => {
    doc.roundedRect(LEFT, y, WIDTH, 22, 5).fill('#eef2ff');
    const style = { size: 9, font: bold, color: '#4338ca' };
    put('Date', LEFT + 8, y + 5, 50, style);
    put('Details', LEFT + 62, y + 5, 200, style);
    put('Category', LEFT + 275, y + 5, 110, style);
    put('Amount', LEFT + 395, y + 5, 112, { ...style, align: 'right' });
    y += 28;
  };
  heading(`All entries (${report.entries.length})`, 28 + ROW);
  tableHead();
  for (const entry of report.entries) {
    if (makeRoom(ROW)) tableHead();
    const incoming = entry.direction === 'received';
    const details =
      entry.title === entry.payeeName ? entry.payeeName : `${entry.payeeName} - ${entry.title}`;
    put(showDay(entry.date), LEFT + 8, y, 50, { size: 9, color: GREY });
    put(details, LEFT + 62, y, 205, { size: 9 });
    put(entry.category, LEFT + 275, y, 115, { size: 9, color: GREY });
    put(`${incoming ? '+' : '-'}${money(entry.amount)}`, LEFT + 395, y, 112, {
      size: 9,
      font: bold,
      color: incoming ? COLORS.in : DARK,
      align: 'right',
    });
    doc.moveTo(LEFT, y + 18).lineTo(LEFT + WIDTH, y + 18).lineWidth(0.5).stroke('#e2e8f0');
    y += ROW;
  }

  const { count } = doc.bufferedPageRange();
  for (let page = 0; page < count; page += 1) {
    doc.switchToPage(page);
    put('Made by Paisa from the entries you saved', LEFT, 805, 300, { size: 8, color: GREY });
    put(`Page ${page + 1} of ${count}`, LEFT + 315, 805, 200, { size: 8, color: GREY, align: 'right' });
  }
  doc.end();
  await finished;
  return Buffer.concat(chunks);
}
