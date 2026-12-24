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

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function offsetDaysIso(offsetDays: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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

export function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function generateUpiRef(): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-6);
  const rand = Math.random().toString(36).toUpperCase().slice(2, 6);
  return `PF${stamp}${rand}`;
}

export const PRESERVED_QR_PARAMS = [
  'mc',
  'mode',
  'orgid',
  'purpose',
  'sign',
  'mid',
  'msid',
  'mtid',
  'tid',
  'ver',
  'url',
  'aid',
  'tr',
  'tn',
  'am',
  'mam',
  'cu',
] as const;

export interface UpiLinkParams {
  payeeUpiId: string;
  payeeName: string;
  amount?: number;
  note?: string;
  /** Only pass a genuine merchant/QR `tr` preserved from a scanned QR, never a random local ID. */
  merchantTr?: string;
  /** Original extra query parameters from a scanned QR code (mc, mode, orgid, sign, etc.). */
  extraParams?: Record<string, string>;
  /** Exact raw query string from a scanned QR when unmodified (keeps cryptographic `sign` intact). */
  rawQuery?: string;
  /** Original amount string from the scanned QR to detect if the user modified it. */
  originalAmount?: string;
  /** Original note string from the scanned QR to detect if the user modified it. */
  originalNote?: string;
}

/**
 * RFC 3986 encoder for UPI deep links:
 * - Spaces become `%20` (never `+`, which breaks super.money, BHIM & some PSPs).
 * - Preserves `@` in `pa` (some UPI apps reject `%40`).
 */
function encodeUpiValue(value: string, keepAtSign = false): string {
  const encoded = encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => '%' + ch.charCodeAt(0).toString(16).toUpperCase(),
  );
  return keepAtSign ? encoded.replace(/%40/g, '@') : encoded;
}

function sanitizeUpiText(value: string, maxLen: number): string {
  return value
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[&=?#%]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function parseRawQueryPairs(queryString: string): Array<[string, string]> {
  const pairs: Array<[string, string]> = [];
  if (!queryString) return pairs;
  for (const part of queryString.split('&')) {
    if (!part) continue;
    const eqIdx = part.indexOf('=');
    const rawKey = eqIdx === -1 ? part : part.slice(0, eqIdx);
    const rawVal = eqIdx === -1 ? '' : part.slice(eqIdx + 1);
    let key = '';
    try {
      key = decodeURIComponent(rawKey.replace(/\+/g, ' ')).trim().toLowerCase();
    } catch {
      key = rawKey.trim().toLowerCase();
    }
    if (!key) continue;
    let val = '';
    try {
      val = decodeURIComponent(rawVal.replace(/\+/g, ' ')).trim();
    } catch {
      val = rawVal.trim();
    }
    pairs.push([key, val]);
  }
  return pairs;
}

function hasValidAmountMatch(userAmount: number | undefined, originalAmount?: string): boolean {
  if (!originalAmount) return !userAmount;
  if (!userAmount || !Number.isFinite(userAmount)) return false;
  const origNum = Number(originalAmount);
  return Number.isFinite(origNum) && Math.abs(origNum - userAmount) < 0.005;
}

export function buildUpiQuery({
  payeeUpiId,
  payeeName,
  amount,
  note,
  merchantTr,
  extraParams,
  rawQuery,
  originalAmount,
  originalNote,
}: UpiLinkParams): string {
  const hasSign = Boolean(extraParams?.sign);
  const amountMatchesOriginal = hasValidAmountMatch(amount, originalAmount);
  const trimmedNote = note?.trim() || '';
  const noteMatchesOriginal = trimmedNote === (originalNote?.trim() || '');

  // If the scanned QR is cryptographically signed (e.g. dynamic recharge / merchant invoice QR)
  // and the user did not modify amount or note, keep the exact original query verbatim
  // so NPCI/PSP signature verification succeeds inside super.money, PhonePe, GPay, and Paytm.
  if (rawQuery && hasSign && amountMatchesOriginal && noteMatchesOriginal) {
    return rawQuery;
  }

  const orderedParts: string[] = [];
  const usedKeys = new Set<string>();

  const pushParam = (key: string, value: string, keepAtSign = false) => {
    if (!value || usedKeys.has(key)) return;
    usedKeys.add(key);
    orderedParts.push(`${key}=${encodeUpiValue(value, keepAtSign)}`);
  };

  pushParam('pa', payeeUpiId.trim(), true);
  pushParam('pn', sanitizeUpiText(payeeName, 80) || payeeUpiId.trim().split('@')[0]);

  if (extraParams) {
    const safeMode =
      hasSign && !amountMatchesOriginal && (extraParams.mode === '04' || extraParams.mode === '05')
        ? ''
        : extraParams.mode;

    if (extraParams.mc) pushParam('mc', extraParams.mc);
    if (extraParams.mid) pushParam('mid', extraParams.mid);
    if (extraParams.msid) pushParam('msid', extraParams.msid);
    if (extraParams.mtid) pushParam('mtid', extraParams.mtid);
    if (extraParams.tid) pushParam('tid', extraParams.tid);
    if (safeMode) pushParam('mode', safeMode);
    if (extraParams.orgid) pushParam('orgid', extraParams.orgid);
    if (extraParams.purpose) pushParam('purpose', extraParams.purpose);
    if (extraParams.ver) pushParam('ver', extraParams.ver);
    if (extraParams.url) pushParam('url', extraParams.url);
    if (extraParams.aid) pushParam('aid', extraParams.aid);
    if (extraParams.mam) pushParam('mam', extraParams.mam);
    // Only preserve genuine scanned merchant `tr`, never synthesize an unsigned local one.
    const preservedTr = merchantTr?.trim() || extraParams.tr?.trim() || '';
    if (preservedTr && !(hasSign && !amountMatchesOriginal)) {
      pushParam('tr', preservedTr.slice(0, 35));
    }
  } else if (merchantTr && merchantTr.trim()) {
    pushParam('tr', merchantTr.trim().slice(0, 35));
  }

  if (amount && Number.isFinite(amount) && amount > 0) {
    pushParam('am', amount.toFixed(2));
  }
  pushParam('cu', 'INR');

  const cleanNote = sanitizeUpiText(trimmedNote, 50);
  if (cleanNote) {
    pushParam('tn', cleanNote);
  }

  // Only keep `sign` when payload still matches the signed QR (never send a stale signature).
  if (hasSign && extraParams?.sign && amountMatchesOriginal && noteMatchesOriginal) {
    pushParam('sign', extraParams.sign);
  }

  return orderedParts.join('&');
}

export function buildUpiLinks(params: UpiLinkParams) {
  const query = buildUpiQuery(params);
  return {
    generic: `upi://pay?${query}`,
    gpay: `tez://upi/pay?${query}`,
    phonepe: `phonepe://pay?${query}`,
    paytm: `paytmmp://pay?${query}`,
  };
}

export type UpiAppId = 'gpay' | 'phonepe' | 'paytm' | 'supermoney' | 'bhim' | 'cred' | 'navi';

export interface UpiApp {
  id: UpiAppId;
  name: string;
  androidPackage: string;
  /** The app's own link scheme, where it is known. */
  scheme?: string;
}

// Browsers can't see which apps are installed, so the user picks theirs in Settings
export const UPI_APPS: UpiApp[] = [
  { id: 'gpay', name: 'GPay', scheme: 'tez', androidPackage: 'com.google.android.apps.nbu.paisa.user' },
  { id: 'phonepe', name: 'PhonePe', scheme: 'phonepe', androidPackage: 'com.phonepe.app' },
  { id: 'paytm', name: 'Paytm', scheme: 'paytmmp', androidPackage: 'net.one97.paytm' },
  { id: 'supermoney', name: 'super.money', androidPackage: 'money.super.payments' },
  { id: 'bhim', name: 'BHIM', androidPackage: 'in.org.npci.upiapp' },
  { id: 'cred', name: 'CRED', androidPackage: 'com.dreamplug.androidapp' },
  { id: 'navi', name: 'Navi', androidPackage: 'com.naviapp' },
];

/**
 * Opens a UPI app without payment details. UPI apps often decline payments to
 * personal IDs that are started by a website, so the user pastes the ID instead.
 * On Android, an app that can't be opened directly shows its Play Store page.
 * Returns null when there is no way to open the app from this device.
 */
export function buildOpenAppLink(app: UpiApp, isAndroid: boolean): string | null {
  if (isAndroid) {
    const scheme = app.scheme ? `scheme=${app.scheme};` : '';
    return `intent://#Intent;${scheme}package=${app.androidPackage};end`;
  }
  return app.scheme ? `${app.scheme}://` : null;
}

/** Opens a filled-in payment in one chosen app. */
export function buildAppPayLink(
  app: UpiApp,
  links: ReturnType<typeof buildUpiLinks>,
  isAndroid: boolean,
): string {
  if (app.id === 'gpay' || app.id === 'phonepe' || app.id === 'paytm') return links[app.id];
  if (!isAndroid) return links.generic;
  // A scanned query may hold a raw "#", which could otherwise change the target app
  const query = links.generic.slice(links.generic.indexOf('?') + 1).replace(/#/g, '%23');
  return `intent://pay?${query}#Intent;scheme=upi;package=${app.androidPackage};end`;
}

export interface ParsedUpiQr {
  /** Preserves original case from the scanned QR (important for merchant VPAs & signatures). */
  payeeUpiId: string;
  payeeName: string;
  amount: string;
  note: string;
  /** True only for shop QRs (real merchant category code or merchant ID). */
  isMerchantQr: boolean;
  /** Preserved NPCI extra fields from the original QR. */
  extraParams: Record<string, string>;
  /** Exact raw query string from the scanned QR for verbatim signed handoff. */
  rawQuery?: string;
}

export function parseUpiQrPayload(raw: string): ParsedUpiQr | null {
  const text = raw.trim();
  if (!text) return null;

  // Handle standard upi://pay?... or app-specific schemes (including upi://mandate? if encountered later)
  if (/^(upi|tez|phonepe|paytmmp):\/\/(upi\/)?pay\?/i.test(text)) {
    const queryStart = text.indexOf('?');
    if (queryStart === -1) return null;
    const rawQuery = text.slice(queryStart + 1).trim();
    const pairs = parseRawQueryPairs(rawQuery);
    const paramMap: Record<string, string> = {};
    const seenKeys = new Set<string>();
    for (const [k, v] of pairs) {
      // Reject repeated fields: with two `pa` values we could display one payee
      // while the UPI app pays the other.
      if (seenKeys.has(k)) return null;
      seenKeys.add(k);
      if (v) paramMap[k] = v;
    }

    const pa = (paramMap.pa || '').trim();
    if (!pa || !/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(pa)) {
      return null;
    }

    const pn = (paramMap.pn || '').trim();
    const amRaw = (paramMap.am || '').trim();
    const amNum = Number(amRaw);
    const amount = amRaw && Number.isFinite(amNum) && amNum > 0 ? String(amNum) : '';
    const tn = (paramMap.tn || '').trim();

    const extraParams: Record<string, string> = {};
    for (const key of PRESERVED_QR_PARAMS) {
      if (key === 'tn' || key === 'am' || key === 'cu') continue;
      if (paramMap[key]) extraParams[key] = paramMap[key];
    }

    // Personal QRs also carry mode/orgid/sign and mc=0000, so only a real
    // merchant category code or merchant ID marks a shop QR.
    const isMerchantQr = Boolean(
      (extraParams.mc && !/^0*$/.test(extraParams.mc)) ||
        extraParams.mid ||
        extraParams.msid ||
        extraParams.mtid,
    );

    return {
      payeeUpiId: pa,
      payeeName: pn || pa.split('@')[0].replace(/[._-]+/g, ' '),
      amount,
      note: tn,
      isMerchantQr,
      extraParams,
      rawQuery,
    };
  }

  // Handle bare UPI ID string (e.g. shopkeeper@okaxis)
  if (/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(text)) {
    return {
      payeeUpiId: text,
      payeeName: text.split('@')[0].replace(/[._-]+/g, ' '),
      amount: '',
      note: '',
      isMerchantQr: false,
      extraParams: {},
    };
  }

  return null;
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

  const rows = transactions.map((t) =>
    [
      t.date,
      t.title,
      t.payeeName,
      t.payeeUpiId,
      t.direction,
      t.status,
      t.amount.toFixed(2),
      t.category,
      t.paymentMethod,
      t.upiRef,
      t.dueDate,
      t.notes,
    ]
      .map(escapeCsv)
      .join(','),
  );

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
