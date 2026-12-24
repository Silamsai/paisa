import { COLORS, emailLayout, escapeHtml } from './_emailLayout.js';
import { indiaDate, money, showDay } from './_format.js';

const amountText = (item) => (item.amount ? money(item.amount) : '');

const describe = (item) =>
  item.direction === 'received'
    ? `${amountText(item) || 'Money'} coming from ${item.payeeName}`
    : `Send ${amountText(item) || 'money'} to ${item.payeeName}`;

const details = (item) =>
  [item.title === item.payeeName ? '' : item.title, item.notes].filter(Boolean).join(' - ');

function textLine(item) {
  const more = details(item);
  return `- ${describe(item)}${more ? `\n  ${more}` : ''}`;
}

function htmlRow(item) {
  const incoming = item.direction === 'received';
  const small = [incoming ? 'Coming to you' : 'To send', showDay(item.dueDate), details(item)]
    .filter(Boolean)
    .join(' · ');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:8px;background:#f8fafc;border-radius:10px"><tr>
<td width="4" style="background:${incoming ? COLORS.in : COLORS.out};border-radius:10px 0 0 10px"></td>
<td style="padding:12px 14px"><div style="font-size:15px;font-weight:bold">${escapeHtml(item.payeeName)}</div>
<div style="margin-top:2px;font-size:13px;line-height:1.4;color:#475569">${escapeHtml(small)}</div></td>
<td align="right" style="padding:12px 14px;font-size:16px;font-weight:bold;white-space:nowrap;color:${incoming ? COLORS.in : COLORS.out}">${amountText(item)}</td>
</tr></table>`;
}

/** Returns null when nothing is due today or tomorrow, so no email is sent that day. */
export function buildReminderEmail(items, now) {
  const today = indiaDate(now);
  const tomorrow = indiaDate(now, 1);
  const dueToday = items.filter((i) => i.dueDate === today);
  const dueTomorrow = items.filter((i) => i.dueDate === tomorrow);
  if (dueToday.length + dueTomorrow.length === 0) return null;

  const late = items.filter((i) => i.dueDate && i.dueDate < today);
  const sections = [
    ['Today', dueToday],
    ['Tomorrow', dueTomorrow],
    ['Late', late],
  ].filter(([, list]) => list.length > 0);

  const heading =
    dueToday.length > 0 ? `${dueToday.length} due today` : `${dueTomorrow.length} due tomorrow`;
  return {
    subject: `Paisa: ${heading}`,
    text: `${sections
      .map(([title, list]) => `${title}\n${list.map(textLine).join('\n')}`)
      .join('\n\n')}\n\nOpen Paisa to mark these as done.`,
    html: emailLayout({
      heading,
      intro: 'Here is the money you asked to be reminded about.',
      body: sections
        .map(
          ([title, list]) =>
            `<h2 style="margin:16px 0 8px;font-size:14px;color:${title === 'Late' ? '#b91c1c' : '#334155'}">${title}</h2>${list.map(htmlRow).join('')}`,
        )
        .join(''),
      button: 'Mark as done in Paisa',
    }),
  };
}
