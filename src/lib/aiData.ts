import type { Transaction } from '../types/finance';
import { openDebts } from './debts';
import { addMonths, emiTotals, type Emi } from './emi';
import { currentMonthKey, formatMonth, todayIso } from './upi';

const MONTHS = 6;
const RECENT_ENTRIES = 40;

// Already written the Indian way, because the AI puts commas in the wrong place
const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const sum = (items: Transaction[]) => items.reduce((total, t) => total + t.amount, 0);

/** EMI money still to be paid up to the end of a month, late ones included. */
function emiDueBy(emi: Emi, monthKey: string): number {
  let due = 0;
  for (let n = emi.paid; n < emi.count && addMonths(emi.firstDate, n).slice(0, 7) <= monthKey; n += 1) {
    due += emi.amount;
  }
  return due;
}

/**
 * What the AI chat is told. Totals are worked out here because AI models make mistakes with
 * long sums. Kept short to fit the free limits. Phone numbers and UPI IDs are left out.
 */
export function buildAiData(transactions: Transaction[], emis: Emi[], limit: number): string {
  const month = currentMonthKey();
  const done = transactions.filter((t) => t.status === 'completed');
  const inOut = (items: Transaction[]) => {
    const moneyIn = sum(items.filter((t) => t.direction === 'received'));
    const moneyOut = sum(items.filter((t) => t.direction === 'sent'));
    return { moneyIn, moneyOut, balance: moneyIn - moneyOut };
  };
  const line = ({ moneyIn, moneyOut, balance }: ReturnType<typeof inOut>) =>
    `in ${rupees(moneyIn)}, out ${rupees(moneyOut)}, balance ${rupees(balance)}`;

  const all = inOut(done);
  const thisMonth = inOut(done.filter((t) => t.date.startsWith(month)));
  const running = emis.filter((emi) => !emiTotals(emi).finished);
  const emiThisMonth = running.reduce((total, emi) => total + emiDueBy(emi, month), 0);
  const emiLeft = running.reduce((total, emi) => total + emiTotals(emi).left, 0);
  const debts = openDebts(transactions);
  const iOwe = sum(debts.filter((d) => d.direction === 'sent'));
  const owedToMe = sum(debts.filter((d) => d.direction === 'received'));
  const reminders = transactions.filter((t) => t.status === 'pending' && !debts.includes(t));

  const toSend = sum(reminders.filter((r) => r.direction === 'sent'));
  const freeToPlan = thisMonth.balance - emiThisMonth - iOwe - toSend;

  const byMonth = Array.from(new Set(done.map((t) => t.date.slice(0, 7))))
    .sort()
    .reverse()
    .slice(0, MONTHS)
    .map((key) => {
      const items = done.filter((t) => t.date.startsWith(key));
      const categories = new Map<string, number>();
      for (const t of items) {
        if (t.direction === 'sent') categories.set(t.category, (categories.get(t.category) ?? 0) + t.amount);
      }
      const spending = Array.from(categories)
        .sort((a, b) => b[1] - a[1])
        .map(([name, amount]) => `${name} ${rupees(amount)}`);
      return `${formatMonth(key)}: ${line(inOut(items))}. Spent on: ${spending.join(', ') || 'nothing'}`;
    });

  const recent = [...done].sort((a, b) => b.date.localeCompare(a.date)).slice(0, RECENT_ENTRIES);
  const section = (title: string, lines: string[]) => `${title}:\n${lines.join('\n') || 'none'}`;

  return [
    `Today: ${todayIso()}`,
    `This month: ${line(thisMonth)}`,
    `All time: ${line(all)}`,
    `Monthly spending limit: ${limit > 0 ? `${rupees(limit)}, ${rupees(limit - thisMonth.moneyOut)} left` : 'not set'}`,
    `EMIs still to pay this month: ${rupees(emiThisMonth)}`,
    `This month's balance after those EMIs: ${rupees(thisMonth.balance - emiThisMonth)}`,
    `FREE TO PLAN THIS MONTH: ${rupees(freeToPlan)} (EMIs due ${rupees(emiThisMonth)}, debts ${rupees(iOwe)} and reminders to send ${rupees(toSend)} are already taken off)`,
    `All-time balance after this month's EMIs: ${rupees(all.balance - emiThisMonth)}`,
    `Left to pay on all EMIs until they end: ${rupees(emiLeft)}`,
    `LEFT AFTER ALL EMIs ARE GONE (all-time balance minus every EMI, debts not taken off): ${rupees(all.balance - emiLeft)}`,
    `Debts: user owes ${rupees(iOwe)}, owed to user ${rupees(owedToMe)}`,
    `LEFT AFTER ALL EMIs AND ALSO ALL DEBTS: ${rupees(all.balance - emiLeft - iOwe + owedToMe)}`,
    section(
      'EMIs',
      running.map((emi) => {
        const t = emiTotals(emi);
        return `${emi.name}: took ${rupees(emi.loan)}, ${rupees(emi.amount)} a month, ${emi.paid} of ${emi.count} paid, ${rupees(t.left)} left, next ${t.nextDate}, last ${t.lastDate}`;
      }),
    ),
    section(
      'Debts',
      debts.map(
        (d) =>
          `${d.direction === 'sent' ? 'User owes' : 'Owed by'} ${d.payeeName} ${rupees(d.amount)}${d.dueDate ? ` by ${d.dueDate}` : ''}${d.notes ? ` (${d.notes.slice(0, 80)})` : ''}`,
      ),
    ),
    section(
      'Reminders',
      reminders
        .slice(0, 20)
        .map(
          (r) =>
            `${r.direction === 'sent' ? 'Send to' : 'Coming from'} ${r.payeeName} ${r.amount ? rupees(r.amount) : 'amount not set'}${r.dueDate ? ` on ${r.dueDate}` : ''}`,
        ),
    ),
    section('Months', byMonth),
    section(
      `Latest ${recent.length} entries`,
      recent.map(
        (t) => `${t.date} ${t.direction === 'sent' ? 'out' : 'in'} ${rupees(t.amount)} ${t.payeeName} (${t.category})`,
      ),
    ),
  ].join('\n');
}
