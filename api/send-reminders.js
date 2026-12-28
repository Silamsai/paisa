import { emailJob } from './_paisa.js';
import { dueNotices, sendNotices, weekNotice } from './_push.js';
import { buildReminderEmail, limitNotice } from './_reminderEmail.js';

/** Every morning, as phone notifications and an email: reminders, notes, things to buy, EMIs and card bills due today or tomorrow, and a warning if the limit was crossed. On Mondays the phone also gets last week's spending. */
export default emailJob(async (paisa, now) => {
  const [entries, emis, notes, toBuy, limit] = await Promise.all([
    paisa.readEntries(),
    paisa.readNextEmis(),
    paisa.readNoteReminders(),
    paisa.readToBuyReminders(),
    paisa.readMonthlyBudget(),
  ]);
  const bills = await paisa.readCardBills(entries);
  const items = [...entries.filter((entry) => entry.status === 'pending'), ...emis, ...bills, ...notes, ...toBuy];
  const notice = limitNotice(entries, limit, now);
  const notices = [...weekNotice(entries, now), ...dueNotices(items, now, notice)];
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
