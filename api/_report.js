import { COLORS, emailLayout, escapeHtml } from './_emailLayout.js';
import { money, shiftMonth, showMonth } from './_format.js';

const sum = (entries) => entries.reduce((total, entry) => total + entry.amount, 0);

function totalsBy(entries, field) {
  const totals = new Map();
  for (const entry of entries) totals.set(entry[field], (totals.get(entry[field]) ?? 0) + entry.amount);
  return Array.from(totals, ([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
}

/** Adds up one month (YYYY-MM) of finished entries. */
export function buildReport(allEntries, month, monthlyBudget) {
  const done = allEntries.filter((e) => e.status === 'completed' && e.amount > 0);
  const entries = done
    .filter((e) => e.date.startsWith(month))
    .sort((a, b) => a.date.localeCompare(b.date));
  const spent = entries.filter((e) => e.direction === 'sent');
  const moneyIn = sum(entries.filter((e) => e.direction === 'received'));
  const moneyOut = sum(spent);
  const previousMonth = shiftMonth(month, -1);
  const previousOut = sum(
    done.filter((e) => e.direction === 'sent' && e.date.startsWith(previousMonth)),
  );

  const facts = [];
  if (previousOut > 0) {
    const change = moneyOut - previousOut;
    facts.push(
      change === 0
        ? `You spent the same as in ${showMonth(previousMonth)}.`
        : `You spent ${money(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than in ${showMonth(previousMonth)}.`,
    );
  }
  if (monthlyBudget > 0) {
    const left = monthlyBudget - moneyOut;
    facts.push(
      left >= 0
        ? `You stayed within your ${money(monthlyBudget)} budget, with ${money(left)} left.`
        : `You went ${money(-left)} over your ${money(monthlyBudget)} budget.`,
    );
  }

  return {
    title: showMonth(month),
    fileName: `Paisa-${month}.pdf`,
    entries,
    moneyIn,
    moneyOut,
    balance: moneyIn - moneyOut,
    facts,
    categories: totalsBy(spent, 'category'),
    people: totalsBy(spent, 'payeeName').slice(0, 5),
  };
}

export function buildReportEmail(report) {
  const subject = `Paisa: your ${report.title} report`;
  if (report.entries.length === 0) {
    const intro = `Nothing was saved in Paisa for ${report.title}, so there is no PDF this time.`;
    return {
      subject,
      text: `${intro}\n\nAdd what you spend and receive, and next month's report fills up.`,
      html: emailLayout({
        heading: `${report.title} report`,
        intro,
        body: '<p style="margin:0;font-size:15px;line-height:1.5;color:#475569">Add what you spend and receive, and next month\'s report fills up.</p>',
        button: 'Open Paisa',
      }),
    };
  }

  const boxes = [
    ['Money in', report.moneyIn, COLORS.in],
    ['Money out', report.moneyOut, COLORS.out],
    ['Balance', report.balance, COLORS.balance],
  ];
  const top = report.categories.slice(0, 3);
  const intro = 'Here is your month in short. The full report is in the attached PDF.';
  return {
    subject,
    text: [
      intro,
      boxes.map(([label, amount]) => `${label}: ${money(amount)}`).join('\n'),
      report.facts.join('\n'),
      top.length > 0 && `Where it went\n${top.map((c) => `- ${c.name}: ${money(c.amount)}`).join('\n')}`,
    ]
      .filter(Boolean)
      .join('\n\n'),
    html: emailLayout({
      heading: `Your ${report.title} report`,
      intro,
      body: `${boxes
        .map(
          ([label, amount, color]) =>
            `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:8px;background:${color};border-radius:12px"><tr><td style="padding:14px 16px;font-size:14px;color:#ffffff">${label}</td><td align="right" style="padding:14px 16px;font-size:19px;font-weight:bold;color:#ffffff">${money(amount)}</td></tr></table>`,
        )
        .join('')}
${report.facts.map((fact) => `<p style="margin:12px 0 0;font-size:14px;line-height:1.5;color:#334155">${escapeHtml(fact)}</p>`).join('')}
${
  top.length > 0
    ? `<h2 style="margin:20px 0 4px;font-size:16px">Where it went</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${top
        .map(
          (c) =>
            `<tr><td style="padding:8px 0;font-size:14px;border-bottom:1px solid #e2e8f0">${escapeHtml(c.name)}</td><td align="right" style="padding:8px 0;font-size:14px;font-weight:bold;border-bottom:1px solid #e2e8f0">${money(c.amount)}</td></tr>`,
        )
        .join('')}</table>`
    : ''
}`,
      button: 'Open Paisa',
    }),
  };
}
