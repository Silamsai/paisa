import { readPaidWith } from './paidWith';
import type { Transaction } from '../types/finance';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

const inrPreciseFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
});

export function formatINR(amount: number, precise = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return precise ? inrPreciseFormatter.format(safe) : inrFormatter.format(safe);
}

export function formatCompactINR(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

function toIsoDate(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function offsetDaysIso(offsetDays: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  return toIsoDate(dt);
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: dt.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  });
}

/** A reminder can be saved, and marked done, without an amount. */
export function formatSignedAmount({ amount, direction }: Transaction): string {
  if (!amount) return 'No amount';
  return `${direction === 'received' ? '+' : '-'}${formatINR(amount)}`;
}

/** Adds the time it was saved, unless the entry is for another day than it was saved on. */
export function formatEntryDateTime({ date, createdAt }: Transaction): string {
  const day = formatDisplayDate(date);
  const saved = createdAt?.toDate();
  if (!saved || toIsoDate(saved) !== date) return day;
  return `${day}, ${saved.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
}

/** "December 2026" from YYYY-MM. */
export function formatMonth(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** The user's own QR code, for others to scan and pay them. */
export function buildReceiveQr(upiId: string, name: string): string {
  // Some UPI apps reject "%40" in place of "@"
  const id = encodeURIComponent(upiId).replace(/%40/g, '@');
  return `upi://pay?pa=${id}&pn=${encodeURIComponent(name)}&cu=INR`;
}

export function exportTransactionsCsv(transactions: Transaction[]): void {
  const headers = [
    'Date',
    'Description',
    'Payee / Place',
    'UPI ID',
    'Direction',
    'Status',
    'Amount (INR)',
    'Category',
    'Method',
    'UPI Ref / UTR',
    'Due Date',
    'Notes',
  ];

  const escapeCsv = (val: string | number) => {
    const raw = String(val ?? '');
    // Prefix formula-like text so spreadsheet apps treat it as plain text.
    const str = /^\s*[=+\-@]/.test(raw) ? `'${raw}` : raw;
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = transactions.map((t) => {
    const { paidWith, note } = readPaidWith(t);
    return [
      t.date,
      t.title,
      t.payeeName,
      t.payeeUpiId,
      t.direction,
      t.status,
      t.amount.toFixed(2),
      t.category,
      paidWith,
      t.upiRef,
      t.dueDate,
      note,
    ]
      .map(escapeCsv)
      .join(',');
  });

  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `paisa-ledger-${todayIso()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
