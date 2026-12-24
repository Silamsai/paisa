import { emailJob } from './_paisa.js';
import { dueNotices, sendNotices } from './_push.js';
import { buildReminderEmail, limitNotice } from './_reminderEmail.js';

/** Every morning, as phone notifications and an email: reminders, EMIs and card bills due today or tomorrow, and a warning if the limit was crossed. */
export default emailJob(async (paisa, now) => {
  const [entries, emis, limit] = await Promise.all([
    paisa.readEntries(),
    paisa.readNextEmis(),
    paisa.readMonthlyBudget(),
  ]);
  const bills = await paisa.readCardBills(entries);
  const items = [...entries.filter((entry) => entry.status === 'pending'), ...emis, ...bills];
  const notice = limitNotice(entries, limit, now);
  const notices = dueNotices(items, now, notice);
  if (notices.length > 0) {
    try {
      await sendNotices(paisa, process.env.PAISA_KEY, notices);
    } catch (error) {
      // The email still goes out
      console.error('Phone notifications failed:', error.message);
    }
  }
  return buildReminderEmail(items, now, notice);
});
