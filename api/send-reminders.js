import { emailJob } from './_paisa.js';
import { buildReminderEmail, limitNotice } from './_reminderEmail.js';

/** Every morning: reminders and EMIs due today or tomorrow, and a warning if the limit was crossed. */
export default emailJob(async (paisa, now) => {
  const [entries, emis, limit] = await Promise.all([
    paisa.readEntries(),
    paisa.readNextEmis(),
    paisa.readMonthlyBudget(),
  ]);
  const pending = entries.filter((entry) => entry.status === 'pending');
  return buildReminderEmail([...pending, ...emis], now, limitNotice(entries, limit, now));
});
