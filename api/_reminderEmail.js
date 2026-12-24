import { COLORS, emailLayout, escapeHtml } from './_emailLayout.js';
import { indiaDate, money, showDay } from './_format.js';

const amountText = (item) => (item.amount ? money(item.amount) : '');

export function describe(item) {
  if (item.direction === 'note') return item.payeeName;
  return item.direction === 'received'
    ? `${amountText(item) || 'Money'} coming from ${item.payeeName}`
    : `Send ${amountText(item) || 'money'} to ${item.payeeName}`;
}

const LABELS = { received: 'Coming to you', sent: 'To send', note: 'Note' };

export const details = (item) =>
  [item.title === item.payeeName ? '' : item.title, item.notes].filter(Boolean).join(' - ');

function textLine(item) {
  const more = details(item);
  return `- ${describe(item)}${more ? `\n  ${more}` : ''}`;
}

function htmlRow(item) {
  const incoming = item.direction === 'received';
  const small = [LABELS[item.direction], showDay(item.dueDate), details(item)]
    .filter(Boolean)
    .join(' · ');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:8px;background:#f5f5f5;border-radius:10px"><tr>
<td width="4" style="background:${incoming ? COLORS.in : COLORS.out};border-radius:10px 0 0 10px"></td>
<td style="padding:12px 14px"><div style="font-size:15px;font-weight:bold">${escapeHtml(item.payeeName)}</div>
<div style="margin-top:2px;font-size:13px;line-height:1.4;color:#525252">${escapeHtml(small)}</div></td>
<td align="right" style="padding:12px 14px;font-size:16px;font-weight:bold;white-space:nowrap;color:${incoming ? COLORS.in : COLORS.out}">${amountText(item)}</td>
</tr></table>`;
}

/** Says so on the morning after spending went over the monthly limit, otherwise returns ''. */
export function limitNotice(entries, limit, now) {
  if (!limit) return '';
  const yesterday = indiaDate(now, -1);
  const spentUntil = (lastDay) =>
    entries
      .filter(
        (e) =>
          e.status === 'completed' &&
          e.direction === 'sent' &&
          e.date.startsWith(yesterday.slice(0, 7)) &&
          e.date <= lastDay,
      )
      .reduce((sum, e) => sum + e.amount, 0);
  const spent = spentUntil(yesterday);
  if (spent <= limit || spentUntil(indiaDate(now, -2)) > limit) return '';
  return `You spent ${money(spent)} this month, which is over your ${money(limit)} limit.`;
}

/** Returns null when there is no notice and nothing is due today or tomorrow. */
export function buildReminderEmail(items, now, notice = '') {
  const today = indiaDate(now);
  const tomorrow = indiaDate(now, 1);
  const dueToday = items.filter((i) => i.dueDate === today);
  const dueTomorrow = items.filter((i) => i.dueDate === tomorrow);
  const dueCount = dueToday.length + dueTomorrow.length;
  if (dueCount === 0 && !notice) return null;

  const late = items.filter((i) => i.dueDate && i.dueDate < today);
  const sections = [
    ['Today', dueToday],
    ['Tomorrow', dueTomorrow],
    ['Late', late],
  ].filter(([, list]) => list.length > 0);

  let heading = 'You crossed your monthly limit';
  if (dueToday.length > 0) heading = `${dueToday.length} due today`;
  else if (dueTomorrow.length > 0) heading = `${dueTomorrow.length} due tomorrow`;
  const intro = [notice, dueCount > 0 && 'Here is what you asked to be reminded about.']
    .filter(Boolean)
    .join(' ');
  return {
    subject: `Paisa: ${heading}`,
    text: [
      intro,
      ...sections.map(([title, list]) => `${title}\n${list.map(textLine).join('\n')}`),
      sections.length > 0 && 'Open Paisa to mark these as done.',
    ]
      .filter(Boolean)
      .join('\n\n'),
    html: emailLayout({
      heading,
      intro,
      body: sections
        .map(
          ([title, list]) =>
            `<h2 style="margin:16px 0 8px;font-size:14px;color:${title === 'Late' ? '#b91c1c' : '#404040'}">${title}</h2>${list.map(htmlRow).join('')}`,
        )
        .join(''),
      button: sections.length > 0 ? 'Mark as done in Paisa' : 'Open Paisa',
    }),
  };
}
