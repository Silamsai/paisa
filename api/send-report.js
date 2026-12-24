import { indiaDate, shiftMonth } from './_format.js';
import { emailJob } from './_paisa.js';
import { buildReport, buildReportEmail } from './_report.js';
import { buildReportPdf } from './_reportPdf.js';

/** On the 1st: the month that just ended, with the full report as a PDF. */
export default emailJob(async (paisa, now) => {
  const month = shiftMonth(indiaDate(now).slice(0, 7), -1);
  const [entries, budget] = await Promise.all([paisa.readEntries(), paisa.readMonthlyBudget()]);
  const report = buildReport(entries, month, budget);
  const email = buildReportEmail(report);
  if (report.entries.length === 0) return email;
  return {
    ...email,
    attachments: [
      { filename: report.fileName, content: await buildReportPdf(report), contentType: 'application/pdf' },
    ],
  };
});
