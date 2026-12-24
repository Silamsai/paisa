import { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  QrCode,
  ScanLine,
  Share2,
  Smartphone,
} from 'lucide-react';
import { QrScannerPanel } from './QrScannerPanel';
import {
  buildUpiLinks,
  formatINR,
  generateUpiRef,
  parseUpiQrPayload,
  todayIso,
  type ParsedUpiQr,
} from '../lib/upi';
import { UPI_ID_REGEX } from '../lib/validation';
import { CATEGORIES, type Contact, type UpiDraft } from '../types/finance';

interface UpiPayViewProps {
  contacts: Contact[];
  draft: UpiDraft | null;
  onClearDraft: () => void;
  onRecordCompleted: (payload: {
    title: string;
    payeeName: string;
    payeeUpiId: string;
    contactId: string;
    amount: number;
    category: string;
    upiRef: string;
    saveContact: boolean;
    pendingTransactionId?: string;
  }) => Promise<void>;
  onSavePending: (payload: {
    title: string;
    payeeName: string;
    payeeUpiId: string;
    contactId: string;
    amount: number;
    category: string;
    saveContact: boolean;
  }) => Promise<string | null>;
  onInitiateUpiLaunch: (payload: {
    title: string;
    payeeName: string;
    payeeUpiId: string;
    contactId: string;
    amount: number;
    category: string;
    refId: string;
    note: string;
    saveContact: boolean;
    pendingTransactionId?: string;
    appName: string;
    deepLink: string;
    skipDeepLink?: boolean;
  }) => Promise<string | null>;
}

export function UpiPayView({
  contacts,
  draft,
  onClearDraft,
  onRecordCompleted,
  onSavePending,
  onInitiateUpiLaunch,
}: UpiPayViewProps) {
  const [mode, setMode] = useState<'pay' | 'scan'>('pay');
  const [selectedContactId, setSelectedContactId] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [payeeUpiId, setPayeeUpiId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState<string>('Family & Friends');
  const [refId, setRefId] = useState(() => generateUpiRef());
  const [utrInput, setUtrInput] = useState('');
  const [saveContact, setSaveContact] = useState(false);
  const [pendingTxId, setPendingTxId] = useState<string | undefined>(undefined);
  const [scannedQr, setScannedQr] = useState<ParsedUpiQr | null>(null);
  // Phone layout: known payee shown as a card, extras and QR tucked away
  const [payeeKnown, setPayeeKnown] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const qrWrapperRef = useRef<HTMLDivElement | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!draft) return;
    const restoredQr = draft.rawQrPayload ? parseUpiQrPayload(draft.rawQrPayload) : null;
    setMode(draft.mode === 'scan' ? 'scan' : 'pay');
    setSelectedContactId(draft.contactId || '');
    setPayeeName(draft.payeeName || restoredQr?.payeeName || '');
    setPayeeUpiId(restoredQr?.payeeUpiId || draft.payeeUpiId || '');
    setAmount(draft.amount || restoredQr?.amount || '');
    setNote(draft.note || restoredQr?.note || '');
    setCategory(draft.category || 'Family & Friends');
    setPendingTxId(draft.pendingTransactionId);
    setPayeeKnown(Boolean((draft.payeeName || restoredQr?.payeeName) && (restoredQr?.payeeUpiId || draft.payeeUpiId)));
    setScannedQr(restoredQr);
    setRefId(generateUpiRef());
    setUtrInput('');
    setError(null);
    setSuccessMsg(null);
    onClearDraft();
  }, [draft, onClearDraft]);

  const handleSelectContact = (contactId: string) => {
    setSelectedContactId(contactId);
    setPendingTxId(undefined);
    setScannedQr(null);
    const found = contacts.find((c) => c.id === contactId);
    if (found) {
      setPayeeName(found.name);
      setPayeeUpiId(found.upiId);
      setCategory(found.category);
      setPayeeKnown(Boolean(found.upiId));
      setSaveContact(false);
    }
  };

  const parsedAmount = Number(amount);
  const rawUpi = payeeUpiId.trim();
  const cleanUpi = rawUpi.toLowerCase();
  const isUpiValid =
    rawUpi.length > 0 &&
    (UPI_ID_REGEX.test(rawUpi) ||
      Boolean(scannedQr && /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(rawUpi)));
  const isAmountValid = Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= 100000000;
  const showPayeeCard = payeeKnown && isUpiValid && payeeName.trim().length > 0;
  const isReady = payeeName.trim().length > 0 && isUpiValid && isAmountValid;

  const isSignedQrModified = Boolean(
    scannedQr?.extraParams.sign &&
      scannedQr.amount &&
      isAmountValid &&
      Math.abs(Number(scannedQr.amount) - parsedAmount) >= 0.005,
  );

  const links = useMemo(() => {
    if (!isReady) return null;
    const preserveQr = Boolean(scannedQr && rawUpi === scannedQr.payeeUpiId);
    return buildUpiLinks({
      payeeUpiId: rawUpi,
      payeeName: payeeName.trim(),
      amount: parsedAmount,
      note: note.trim(),
      extraParams: preserveQr ? scannedQr?.extraParams : undefined,
      rawQuery: preserveQr ? scannedQr?.rawQuery : undefined,
      originalAmount: preserveQr ? scannedQr?.amount : undefined,
      originalNote: preserveQr ? scannedQr?.note : undefined,
    });
  }, [isReady, rawUpi, payeeName, parsedAmount, note, scannedQr]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard API unavailable
    }
  };

  const resetForm = () => {
    setSelectedContactId('');
    setPayeeName('');
    setPayeeUpiId('');
    setAmount('');
    setNote('');
    setUtrInput('');
    setPendingTxId(undefined);
    setScannedQr(null);
    setSaveContact(false);
    setPayeeKnown(false);
    setRefId(generateUpiRef());
  };

  const handleRecordPaid = async () => {
    setError(null);
    setSuccessMsg(null);
    if (!payeeName.trim()) {
      setError('Enter who you are paying.');
      return;
    }
    if (!isAmountValid) {
      setError('Enter a valid amount greater than ₹0.');
      return;
    }
    if (cleanUpi && !UPI_ID_REGEX.test(cleanUpi)) {
      setError('UPI ID must look like name@bank (e.g. rohan@okaxis).');
      return;
    }
    setSubmitting(true);
    try {
      await onRecordCompleted({
        title: note.trim() || `UPI payment to ${payeeName.trim()}`,
        payeeName: payeeName.trim(),
        payeeUpiId: cleanUpi,
        contactId: selectedContactId,
        amount: parsedAmount,
        category,
        upiRef: utrInput.trim() || refId,
        saveContact: saveContact && !selectedContactId && Boolean(cleanUpi),
        pendingTransactionId: pendingTxId,
      });
      setSuccessMsg(
        pendingTxId
          ? `Settled pending due of ${formatINR(parsedAmount)} to ${payeeName.trim()}.`
          : `Recorded payment of ${formatINR(parsedAmount)} to ${payeeName.trim()}.`,
      );
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAsPending = async () => {
    setError(null);
    setSuccessMsg(null);
    if (!payeeName.trim() || !isAmountValid) {
      setError('Enter recipient name and valid amount first.');
      return;
    }
    if (cleanUpi && !UPI_ID_REGEX.test(cleanUpi)) {
      setError('UPI ID must look like name@bank (e.g. rohan@okaxis).');
      return;
    }
    setSubmitting(true);
    try {
      await onSavePending({
        title: note.trim() || `Pending UPI to ${payeeName.trim()}`,
        payeeName: payeeName.trim(),
        payeeUpiId: cleanUpi,
        contactId: selectedContactId,
        amount: parsedAmount,
        category,
        saveContact: saveContact && !selectedContactId && Boolean(cleanUpi),
      });
      setSuccessMsg(`Saved ${formatINR(parsedAmount)} to ${payeeName.trim()} in Pending Dues.`);
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save pending entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLaunchApp = async (
    appName: string,
    deepLink: string,
    skipDeepLink = false,
  ) => {
    setError(null);
    setSuccessMsg(null);
    if (!isReady) {
      setError('Enter a payee name, valid UPI ID, and amount first.');
      return;
    }
    setSubmitting(true);
    try {
      const createdId = await onInitiateUpiLaunch({
        title: note.trim() || `UPI payment to ${payeeName.trim()}`,
        payeeName: payeeName.trim(),
        payeeUpiId: cleanUpi,
        contactId: selectedContactId,
        amount: parsedAmount,
        category,
        refId,
        note: note.trim(),
        saveContact: saveContact && !selectedContactId && Boolean(cleanUpi),
        pendingTransactionId: pendingTxId,
        appName,
        deepLink,
        skipDeepLink,
      });
      if (skipDeepLink) {
        if (createdId) setPendingTxId(createdId);
      } else {
        setSuccessMsg(
          `Saved ${formatINR(parsedAmount)} as Pending and opened ${appName}. Confirm when you return.`,
        );
        resetForm();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not launch UPI app.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyAndPaySafely = async () => {
    if (!isReady || !links) {
      setError('Enter a payee name, valid UPI ID, and amount first.');
      return;
    }
    try {
      await navigator.clipboard.writeText(rawUpi);
      setCopiedKey('safe');
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard may be unavailable; continue saving pending entry
    }
    await handleLaunchApp('your UPI app', links.generic, true);
    setSuccessMsg(
      `Copied ${rawUpi} and saved ${formatINR(parsedAmount)} as Pending. Open Paytm, PhonePe, GPay, or super.money, paste the UPI ID to pay, then confirm when you return.`,
    );
  };

  const handleShareQrImage = async () => {
    if (!isReady || !links) {
      setError('Enter a payee name, valid UPI ID, and amount first.');
      return;
    }
    const svgEl = qrWrapperRef.current?.querySelector('svg');
    if (!svgEl) {
      setError('QR code is not ready yet.');
      return;
    }

    setError(null);
    try {
      const svgMarkup = new XMLSerializer().serializeToString(svgEl);
      const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
      const svgUrl = URL.createObjectURL(svgBlob);

      const pngBlob = await new Promise<Blob>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const size = 600;
          const pad = 48;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(svgUrl);
            reject(new Error('Canvas unavailable'));
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, size, size);
          ctx.drawImage(img, pad, pad, size - pad * 2, size - pad * 2);
          URL.revokeObjectURL(svgUrl);
          canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Could not export QR image'));
          }, 'image/png');
        };
        img.onerror = () => {
          URL.revokeObjectURL(svgUrl);
          reject(new Error('Could not render QR image'));
        };
        img.src = svgUrl;
      });

      const fileSlug = payeeName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'upi';
      const file = new File([pngBlob], `paisa-qr-${fileSlug}.png`, { type: 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await handleLaunchApp('QR scan', links.generic, true);
        await navigator.share({
          files: [file],
          title: `Pay ${payeeName.trim()} ${formatINR(parsedAmount)}`,
        });
        setSuccessMsg(
          `Saved ${formatINR(parsedAmount)} as Pending. Select your UPI app to scan & pay, then confirm when you return.`,
        );
        return;
      }

      // Desktop / browsers without file-share: download PNG for Scan from Gallery
      const dlUrl = URL.createObjectURL(pngBlob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(dlUrl);
      await handleLaunchApp('QR gallery scan', links.generic, true);
      setSuccessMsg(
        `QR saved as ${file.name} and recorded as Pending. Open Paytm, PhonePe, GPay, or super.money → Scan from Gallery.`,
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError('Could not share QR image. Try Copy UPI ID & Pay Safely instead.');
    }
  };

  const handleScannedQr = (parsed: ParsedUpiQr) => {
    setSelectedContactId('');
    setPendingTxId(undefined);
    setScannedQr(parsed);
    setPayeeKnown(true);
    setPayeeName(parsed.payeeName);
    setPayeeUpiId(parsed.payeeUpiId);
    setAmount(parsed.amount || '');
    setNote(parsed.note || '');
    setRefId(generateUpiRef());
    setError(null);
    setSuccessMsg(
      parsed.amount
        ? `Scanned ${parsed.payeeName} (${parsed.payeeUpiId}) for ${formatINR(Number(parsed.amount))}.${parsed.isMerchantQr ? ' Merchant QR details preserved.' : ''} Tap your UPI app to pay.`
        : `Scanned ${parsed.payeeName} (${parsed.payeeUpiId}).${parsed.isMerchantQr ? ' Merchant QR details preserved.' : ''} Enter the amount and tap your UPI app to pay.`,
    );
    setMode('pay');
  };

  const recordButtons = (
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
            <button
              type="button"
              onClick={handleRecordPaid}
              disabled={submitting}
              className="justify-center inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              {pendingTxId ? "I've Paid — Settle Due" : "I've Paid — Record It"}
            </button>

            {!pendingTxId && (
              <button
                type="button"
                onClick={handleSaveAsPending}
                disabled={submitting}
                className="justify-center inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Clock className="w-4 h-4" />
                Save as Pending
              </button>
            )}
          </div>
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Mode switcher: Enter UPI / Generate QR vs Scan & Pay */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:w-auto flex items-center p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setMode('scan')}
            className={`flex-1 sm:flex-none justify-center inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'scan'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5" />
            Scan & Pay
          </button>
          <button
            type="button"
            onClick={() => setMode('pay')}
            className={`flex-1 sm:flex-none justify-center inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'pay'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            Enter UPI / QR
          </button>
        </div>
      </div>

      {mode === 'scan' ? (
        <div className="max-w-2xl">
          <QrScannerPanel onScanned={handleScannedQr} />
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Left: Payment Details */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {pendingTxId ? 'Pay pending due via UPI' : 'Create UPI payment'}
            </h2>
            <p className="hidden sm:block mt-1 text-xs text-slate-500 leading-relaxed">
              Generate a pre-filled NPCI UPI QR code and mobile app link, pay safely in GPay, PhonePe, Paytm, or BHIM, then confirm to log it in your ledger.
            </p>
          </div>

          {showPayeeCard && (
            <div className="lg:hidden flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="w-11 h-11 rounded-full bg-blue-700 text-white font-display font-semibold flex items-center justify-center shrink-0">
                {payeeName.trim().slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 truncate">{payeeName.trim()}</p>
                <p className="text-xs font-mono text-slate-600 break-all">{rawUpi}</p>
              </div>
              <button
                type="button"
                onClick={() => setPayeeKnown(false)}
                className="px-2 text-xs font-medium text-blue-700 shrink-0"
              >
                Change
              </button>
            </div>
          )}

          {contacts.length > 0 && (
            <div className={showPayeeCard ? 'hidden lg:block' : ''}>
              <label
                htmlFor="upi-contact-select"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Pick a saved person or place
              </label>
              <select
                id="upi-contact-select"
                value={selectedContactId}
                onChange={(e) => handleSelectContact(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">Enter someone new...</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.upiId ? ` (${c.upiId})` : ' (No UPI ID)'}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={`${showPayeeCard ? 'hidden lg:grid' : 'grid'} grid-cols-1 sm:grid-cols-2 gap-4`}>
            <div>
              <label
                htmlFor="upi-payee-name"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Payee name
              </label>
              <input
                id="upi-payee-name"
                type="text"
                maxLength={80}
                value={payeeName}
                onChange={(e) => setPayeeName(e.target.value)}
                placeholder="e.g. Priya Nair"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="upi-id-input"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                UPI ID (VPA)
              </label>
              <input
                id="upi-id-input"
                type="text"
                maxLength={100}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={payeeUpiId}
                onChange={(e) => {
                  const next = e.target.value;
                  setPayeeUpiId(next);
                  if (scannedQr && next.trim() !== scannedQr.payeeUpiId) {
                    setScannedQr(null);
                  }
                }}
                placeholder="e.g. priya.nair@okhdfcbank"
                className={`w-full px-3 py-2 text-sm font-mono border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                  rawUpi && !isUpiValid ? 'border-red-400' : 'border-slate-200'
                }`}
              />
              {rawUpi && !isUpiValid && (
                <p className="mt-1 text-xs text-red-700">Use format name@bank</p>
              )}
              {scannedQr?.isMerchantQr && rawUpi === scannedQr.payeeUpiId && (
                <p className="mt-1 text-[11px] text-blue-700">
                  Merchant QR details preserved for super.money, PhonePe, GPay &amp; Paytm.
                </p>
              )}
              {isSignedQrModified && (
                <p className="mt-1 text-[11px] text-amber-700">
                  Amount changed from the original signed QR (₹{scannedQr?.amount}). Some apps may decline modified invoice QRs.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="upi-amount"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Amount (INR)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xl lg:text-sm text-slate-500 font-mono">
                  ₹
                </span>
                <input
                  id="upi-amount"
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full pl-9 lg:pl-7 pr-3 py-3 lg:py-2 text-sm max-lg:!text-3xl font-mono font-medium border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 tabular-nums"
                />
              </div>
              <div className="mt-2 grid grid-cols-5 lg:flex lg:flex-wrap gap-1.5">
                {[100, 250, 500, 1000, 2000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(String(preset))}
                    className="px-1 lg:px-2.5 py-1 text-xs font-mono text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors tabular-nums"
                  >
                    ₹{preset}
                  </button>
                ))}
              </div>
            </div>

            <div className={showDetails ? '' : 'hidden lg:block'}>
              <label
                htmlFor="upi-category"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Category
              </label>
              <select
                id="upi-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            aria-expanded={showDetails}
            onClick={() => setShowDetails((v) => !v)}
            className="lg:hidden text-xs font-medium text-blue-700"
          >
            {showDetails ? 'Hide details' : 'Add note, category or UTR'}
          </button>

          <div className={`${showDetails ? 'grid' : 'hidden lg:grid'} grid-cols-1 sm:grid-cols-2 gap-4`}>
            <div>
              <label
                htmlFor="upi-note"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Payment note / purpose
              </label>
              <input
                id="upi-note"
                type="text"
                maxLength={60}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Dinner split or rent"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="upi-utr"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                UTR / Ref after paying (optional)
              </label>
              <input
                id="upi-utr"
                type="text"
                maxLength={60}
                value={utrInput}
                onChange={(e) => setUtrInput(e.target.value)}
                placeholder={`Default: ${refId}`}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {!selectedContactId && cleanUpi && isUpiValid && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={saveContact}
                onChange={(e) => setSaveContact(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              Save {payeeName.trim() || 'this payee'} to People & Places for faster payments later
            </label>
          )}

          {error && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {error}
            </p>
          )}
          {successMsg && (
            <p className="text-xs font-medium text-emerald-700" role="status">
              {successMsg}
            </p>
          )}

          <div className="hidden lg:block pt-4 border-t border-slate-200">{recordButtons}</div>
        </section>

        {/* Right: Live Scannable QR & Deep Links */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 sm:p-6 flex flex-col items-center text-center">
          <p className={`${showQr ? '' : 'hidden lg:block'} text-xs font-medium text-slate-500`}>
            Scan with any UPI app
          </p>

          <div
            ref={qrWrapperRef}
            className={`${showQr ? 'flex' : 'hidden lg:flex'} mt-4 p-5 bg-white border border-slate-200 rounded-xl items-center justify-center`}
          >
            {links ? (
              <QRCodeSVG
                value={links.generic}
                size={204}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#0F172A"
              />
            ) : (
              <div className="w-[204px] h-[204px] bg-slate-50 rounded-lg flex flex-col items-center justify-center px-4">
                <Smartphone className="w-8 h-8 text-slate-300 mb-3" />
                <p className="text-xs text-slate-500 leading-relaxed">
                  Enter a payee name, valid UPI ID, and amount to generate your scannable QR code.
                </p>
              </div>
            )}
          </div>

          {!links && (
            <p className="lg:hidden text-sm text-slate-500">
              Enter a payee, UPI ID and amount to see your payment options.
            </p>
          )}

          <div className="hidden lg:block mt-4">
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {isAmountValid ? formatINR(parsedAmount, true) : '₹0.00'}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {payeeName.trim() || 'Recipient'}
              {rawUpi ? ` · ${rawUpi}` : ''}
            </p>
          </div>

          {links && (
            <div className={`${showQr ? 'mt-4' : ''} w-full lg:mt-6 space-y-3`}>
              {/* Recommended flow: avoids NPCI browser deep-link blocks */}
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCopyAndPaySafely}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3.5 lg:py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
                >
                  {copiedKey === 'safe' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedKey === 'safe' ? 'Copied — Paste in UPI App' : 'Copy UPI ID & Pay Safely'}
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleShareQrImage}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-60 rounded-lg transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share / Save QR for Gallery Scan
                </button>
                <button
                  type="button"
                  aria-expanded={showQr}
                  onClick={() => setShowQr((v) => !v)}
                  className="lg:hidden w-full text-xs font-medium text-slate-600"
                >
                  {showQr ? 'Hide QR code' : 'Show QR code (for another phone to scan)'}
                </button>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="text-[11px] font-medium text-slate-500">
                  Direct app link (works best for merchant QRs)
                </p>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleLaunchApp('your UPI app', links.generic)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors"
                >
                  {submitting ? 'Saving & Opening...' : 'Open Default UPI App'}
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleLaunchApp('GPay', links.gpay)}
                    className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors text-center whitespace-nowrap"
                  >
                    GPay
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleLaunchApp('PhonePe', links.phonepe)}
                    className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors text-center whitespace-nowrap"
                  >
                    PhonePe
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleLaunchApp('Paytm', links.paytm)}
                    className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors text-center whitespace-nowrap"
                  >
                    Paytm
                  </button>
                </div>

                <div className="pt-1 flex items-center justify-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={() => handleCopy('upi', rawUpi)}
                    className="inline-flex items-center gap-1.5 text-blue-700 hover:text-blue-800 font-medium"
                  >
                    {copiedKey === 'upi' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'upi' ? 'UPI ID copied' : 'Copy UPI ID'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy('link', links.generic)}
                    className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 font-medium"
                  >
                    {copiedKey === 'link' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'link' ? 'Link copied' : 'Copy UPI Link'}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="lg:hidden w-full mt-5 pt-4 border-t border-slate-200">{recordButtons}</div>

          <p className="mt-5 pt-4 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed text-left">
            <strong className="text-slate-700 font-medium">Why direct links can fail after PIN:</strong>{' '}
            NPCI blocks browser-launched deep links to personal UPI IDs for security. Use <strong className="text-slate-700 font-medium">Copy UPI ID &amp; Pay Safely</strong> or <strong className="text-slate-700 font-medium">Share / Save QR</strong> inside Paytm, PhonePe, GPay, or super.money — Paisa saves it as Pending and asks to confirm when you return ({todayIso()}).
          </p>
        </section>
      </div>
      )}
    </div>
  );
}
