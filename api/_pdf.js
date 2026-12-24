import { readFileSync } from 'node:fs';
import PDFDocument from 'pdfkit';
import { logo } from './_emailLayout.js';

const regular = readFileSync(new URL('./_assets/Poppins-Regular.ttf', import.meta.url));
export const bold = readFileSync(new URL('./_assets/Poppins-SemiBold.ttf', import.meta.url));

export const LEFT = 40;
export const WIDTH = 515;
export const DARK = '#0f172a';
export const GREY = '#64748b';
const BOTTOM = 780;

// Poppins has English and Hindi letters only. Emoji and other scripts would print as empty boxes.
const printable = (text) =>
  text.replace(/[^\u0020-\u024f\u0900-\u097f\u2010-\u2026\u20b9]/gu, '').trim() || '(name in Paisa)';

/**
 * An A4 file in the Paisa style. `page.y` is where the next thing goes, and `put` writes one line,
 * shortened with dots when it is wider than its space.
 */
export function startPdf(title) {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    bufferPages: true,
    font: regular,
    info: { Title: title, Author: 'Paisa' },
  });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const finished = new Promise((resolve, reject) => doc.on('end', resolve).on('error', reject));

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

  const page = {
    doc,
    put,
    y: 126,

    /** Starts a new page when this much height is not left. Returns true if it did. */
    makeRoom(height) {
      if (page.y + height <= BOTTOM) return false;
      doc.addPage();
      page.y = 40;
      return true;
    },

    /** The blue band on top of the first page. */
    band(kind, heading) {
      doc.rect(0, 0, 595.28, 104).fill(doc.linearGradient(0, 0, 595, 0).stop(0, '#1d4ed8').stop(1, '#0e7490'));
      doc.save().roundedRect(LEFT, 30, 44, 44, 11).clip().image(logo, LEFT, 30, { width: 44 }).restore();
      doc.roundedRect(LEFT, 30, 44, 44, 11).lineWidth(1.2).stroke('#ffffff');
      put('Paisa', LEFT + 58, 37, 170, { size: 20, font: bold, color: '#ffffff' });
      put(kind, 270, 31, 285, { size: 10, color: '#ffffff', align: 'right' });
      // A long heading gets smaller letters instead of being cut
      let size = 18;
      while (size > 11 && doc.font(bold).fontSize(size).widthOfString(printable(heading)) > 355) size -= 1;
      put(heading, 200, 45 + (18 - size) / 2, 355, { size, font: bold, color: '#ffffff', align: 'right' });
    },

    /** Coloured boxes next to each other: [label, text, colour]. */
    boxes(items) {
      const gap = 10;
      const width = (WIDTH - gap * (items.length - 1)) / items.length;
      items.forEach(([label, text, color], index) => {
        const x = LEFT + index * (width + gap);
        doc.roundedRect(x, page.y, width, 70, 12).fill(color);
        put(label, x + 14, page.y + 13, width - 28, { size: 10, color: '#ffffff' });
        put(text, x + 14, page.y + 30, width - 28, {
          size: text.length > 12 ? 13 : 18,
          font: bold,
          color: '#ffffff',
        });
      });
      page.y += 88;
    },

    /** Adds page numbers and returns the file. */
    async finish() {
      const { count } = doc.bufferedPageRange();
      for (let index = 0; index < count; index += 1) {
        doc.switchToPage(index);
        put('Made by Paisa from the entries you saved', LEFT, 805, 300, { size: 8, color: GREY });
        put(`Page ${index + 1} of ${count}`, LEFT + 315, 805, 200, { size: 8, color: GREY, align: 'right' });
      }
      doc.end();
      await finished;
      return Buffer.concat(chunks);
    },
  };
  return page;
}
