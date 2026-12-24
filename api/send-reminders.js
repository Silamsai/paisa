import { emailJob } from './_paisa.js';
import { buildReminderEmail } from './_reminderEmail.js';

/** Every morning: what is due today or tomorrow. */
export default emailJob(async (paisa, now) =>
  buildReminderEmail(await paisa.readEntries('pending'), now),
);
