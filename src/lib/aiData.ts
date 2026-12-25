import type { Transaction } from '../types/finance';
import { openDebts } from './debts';
import { cardName, cardTotals, type CreditCard } from './cards';
import { emiTotals, type Emi } from './emi';
import { monthPlan, owedItems, sumOf } from './owed';
import { limitUses, type CategoryLimit } from './categoryLimits';
import type { Note } from './notes';
import { nextDate, type Repeating } from './savedEntries';
import { currentMonthKey, formatMonth, todayIso } from './upi';

const MONTHS = 6;
const RECENT_ENTRIES = 40;

// Already written the Indian way, because the AI puts commas in the wrong place
const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const sum = (items: Transaction[]) => items.reduce((total, t) => total + t.amount, 0);

/**
 * What the AI chat is told. Totals are worked out here because AI models make mistakes with
 * long sums. Kept short to fit the free limits. Phone numbers and UPI IDs are left out.
 */
export function buildAiData({
  transactions,
  emis,
  cards,
  notes,
  repeating,
  categoryLimits,
  limit,
}: {
  transactions: Transaction[];
  emis: Emi[];
  cards: CreditCard[];
  notes: Note[];
  repeating: Repeating[];
  categoryLimits: CategoryLimit[];
  limit: number;
}): string {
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
  const owed = owedItems(emis, cards, transactions);
  const plan = monthPlan(transactions, owed, repeating, month);
  const cardOwed = sumOf(owed.filter((item) => item.kind === 'card'), (item) => item.left);
  const cardNotCounted = sumOf(owed.filter((item) => item.kind === 'card'), (item) => item.notCounted);
  const emiLeft = running.reduce((total, emi) => total + emiTotals(emi).left, 0);
  const debts = openDebts(transactions);
  const iOwe = sum(debts.filter((d) => d.direction === 'sent'));
  const owedToMe = sum(debts.filter((d) => d.direction === 'received'));
  const reminders = transactions.filter((t) => t.status === 'pending' && !debts.includes(t));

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
    `Today: ${todayIso()}, ${new Date().toLocaleDateString('en-IN', { weekday: 'long' })}`,
    `This month: ${line(thisMonth)}`,
    `All time: ${line(all)}`,
    `Monthly spending limit: ${limit > 0 ? `${rupees(limit)}, ${rupees(limit - thisMonth.moneyOut)} left` : 'not set'}`,
    `EMIs and loans still to pay this month: ${rupees(plan.loans)}`,
    `This month's balance after those: ${rupees(thisMonth.balance - plan.loans)}`,
    `FREE TO PLAN THIS MONTH: ${rupees(plan.free)} (EMIs and loans ${rupees(plan.loans)}, card bills not counted yet ${rupees(plan.cards)}, debts ${rupees(plan.debts)}, reminders to send ${rupees(plan.reminders)} and monthly ones still to come ${rupees(plan.repeats)} are already taken off)`,
    `Free this month before any debts are paid: ${rupees(plan.free + plan.debts)}`,
    `All-time balance after this month's EMIs and loans: ${rupees(all.balance - plan.loans)}`,
    `Left to pay on all EMIs and loans until they end: ${rupees(emiLeft)}`,
    `LEFT AFTER ALL EMIs ARE GONE (all-time balance minus every EMI, debts not taken off): ${rupees(all.balance - emiLeft)}`,
    `Credit cards: user owes ${rupees(cardOwed)} in all. Card spends are already in Money out, so only ${rupees(cardNotCounted)} of it is still to be taken off the balance`,
    `Debts: user owes ${rupees(iOwe)}, owed to user ${rupees(owedToMe)}`,
    `LEFT AFTER ALL EMIs AND ALSO ALL DEBTS AND CARDS: ${rupees(all.balance - emiLeft - cardNotCounted - iOwe + owedToMe)}`,
    section(
      'EMIs and loans',
      running.map((emi) => {
        const t = emiTotals(emi);
        return `${emi.kind === 'loan' ? 'Loan' : 'EMI'} ${emi.name}${emi.what ? ` (${emi.what})` : ''}: took ${rupees(emi.loan)}, ${rupees(emi.amount)} a month, ${emi.paid} of ${emi.count} paid, ${rupees(t.left)} left, next ${t.nextDate}, last ${t.lastDate}`;
      }),
    ),
    section(
      'Credit cards',
      cards.map((card) => {
        const t = cardTotals(card, transactions);
        const limitText = t.available === null ? '' : `, limit ${rupees(card.limit)}, ${rupees(t.available)} free to use`;
        return `${cardName(card)}: owes ${rupees(t.owed)}${limitText}${t.owed > 0 ? `, pay by ${t.nextDue}` : ''}`;
      }),
    ),
    section(
      'Added by itself every month',
      repeating.map(
        (r) => `${r.name} ${r.direction === 'sent' ? 'out' : 'in'} ${rupees(r.amount)} (${r.category}), next ${nextDate(r)}`,
      ),
    ),
    section(
      'Limits for categories this month',
      limitUses(categoryLimits, transactions, month).map((l) => {
        const left = l.limit - l.spent;
        return `${l.category}: spent ${rupees(l.spent)} of ${rupees(l.limit)}, ${left < 0 ? `${rupees(-left)} over` : `${rupees(left)} left`}`;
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
    section(
      'Notes',
      notes
        .slice(0, 15)
        .map((n) => `${n.title}: ${n.text.replace(/\s+/g, ' ').slice(0, 100)}${n.remindOn ? ` (remind on ${n.remindOn})` : ''}`),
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
