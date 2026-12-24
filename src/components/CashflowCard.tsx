import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCompactINR, formatINR } from '../lib/upi';
import type { Transaction } from '../types/finance';

/** Money in and out for each of the last six months. */
export function CashflowCard({ transactions }: { transactions: Transaction[] }) {
  const monthlySeries = useMemo(() => {
    const now = new Date();
    const buckets: Array<{ key: string; label: string; sent: number; received: number }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleDateString('en-IN', { month: 'short' });
      buckets.push({ key, label, sent: 0, received: 0 });
    }
    const map = new Map(buckets.map((b) => [b.key, b]));
    for (const tx of transactions) {
      if (tx.status !== 'completed') continue;
      const bucket = map.get(tx.date.slice(0, 7));
      if (!bucket) continue;
      if (tx.direction === 'sent') bucket.sent += tx.amount;
      else bucket.received += tx.amount;
    }
    return buckets;
  }, [transactions]);

  return (
    <section className="bg-white border border-neutral-200 rounded-xl p-5 sm:p-6 flex flex-col">
      <div className="flex items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="font-display text-base font-semibold text-neutral-900">
            Cashflow (last 6 months)
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Money in and out each month
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-neutral-600 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" aria-hidden="true" />
            Came in
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" aria-hidden="true" />
            Gone out
          </span>
        </div>
      </div>

      <div className="h-[240px] w-full mt-auto">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={monthlySeries}
            margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
            barGap={6}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" vertical={false} />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'currentColor', fontSize: 12 }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'currentColor', fontSize: 11 }}
              tickFormatter={(v) => formatCompactINR(Number(v))}
            />
            <Tooltip
              cursor={{ fill: 'transparent' }}
              formatter={(value) => formatINR(Number(value))}
              contentStyle={{
                borderRadius: '10px',
                border: '1px solid #e5e5e5',
                boxShadow: 'none',
                fontSize: '12px',
              }}
            />
            <Bar dataKey="received" name="Came in" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={28} />
            <Bar dataKey="sent" name="Gone out" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
