import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, RotateCcw, Trash2, X } from 'lucide-react';
import { formatINR } from '../lib/upi';

export interface ActiveUpiAttempt {
  transactionId: string;
  payeeName: string;
  payeeUpiId: string;
  amount: number;
  refId: string;
  appName: string;
  launchedAt: number;
  wasAlreadyPending: boolean;
  category?: string;
  note?: string;
  deepLink?: string;
}

interface UpiReturnModalProps {
  attempt: ActiveUpiAttempt | null;
  onConfirmPaid: (attempt: ActiveUpiAttempt, utr: string) => Promise<void>;
  onRetry: (attempt: ActiveUpiAttempt) => Promise<void>;
  onKeepPending: () => void;
  onCancelPayment: (attempt: ActiveUpiAttempt) => Promise<void>;
}

export function UpiReturnModal({
  attempt,
  onConfirmPaid,
  onRetry,
  onKeepPending,
  onCancelPayment,
}: UpiReturnModalProps) {
  const [utr, setUtr] = useState('');
  const [busy, setBusy] = useState<'confirm' | 'retry' | 'cancel' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setUtr('');
    setError(null);
    setBusy(null);
    setCopied(false);
  }, [attempt?.transactionId]);

  if (!attempt) return null;

  const handleConfirm = async () => {
    setBusy('confirm');
    setError(null);
    try {
      await onConfirmPaid(attempt, utr.trim() || attempt.refId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm payment.');
    } finally {
      setBusy(null);
    }
  };

  const handleRetry = async () => {
    setBusy('retry');
    setError(null);
    try {
      await onRetry(attempt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reopen payment.');
    } finally {
      setBusy(null);
    }
  };

  const handleCancel = async () => {
    setBusy('cancel');
    setError(null);
    try {
      await onCancelPayment(attempt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove pending entry.');
    } finally {
      setBusy(null);
    }
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(attempt.payeeUpiId);
      setCopied(true);
    } catch {
      setError('Could not copy the UPI ID.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upi-return-title"
    >
      <div className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl max-h-[92dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 id="upi-return-title" className="font-display text-base font-semibold text-slate-900">
            Confirm UPI payment
          </h2>
          <button
            type="button"
            onClick={onKeepPending}
            aria-label="Keep pending and close"
            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <p className="text-sm text-slate-600 leading-relaxed">
              We saved this payment to <span className="font-medium text-slate-900">Pending Dues</span> when you opened {attempt.appName}. Did your payment succeed?
            </p>
            <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{attempt.payeeName}</p>
                <p className="text-xs font-mono text-slate-500 truncate mt-0.5">
                  {attempt.payeeUpiId}
                </p>
              </div>
              <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums shrink-0">
                {formatINR(attempt.amount, true)}
              </p>
            </div>
            {attempt.payeeUpiId && (
              <button
                type="button"
                onClick={handleCopyId}
                className="mt-1 text-xs font-medium text-blue-700"
              >
                {copied ? 'UPI ID copied' : 'Copy UPI ID again'}
              </button>
            )}
          </div>

          <div>
            <label
              htmlFor="return-utr"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              UTR / UPI Ref number (optional)
            </label>
            <input
              id="return-utr"
              type="text"
              maxLength={60}
              value={utr}
              onChange={(e) => setUtr(e.target.value)}
              placeholder={`Default: ${attempt.refId}`}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {error}
            </p>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleConfirm}
              disabled={busy !== null}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              {busy === 'confirm' ? 'Saving...' : 'Yes, Payment Succeeded'}
            </button>

            <button
              type="button"
              onClick={handleRetry}
              disabled={busy !== null}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-60 rounded-lg transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {busy === 'retry' ? 'Reopening...' : 'Failed? Retry in Another UPI App'}
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onKeepPending}
                disabled={busy !== null}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5" />
                Keep Pending
              </button>
              <button
                type="button"
                onClick={handleCancel}
                disabled={busy !== null}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {busy === 'cancel'
                  ? 'Removing...'
                  : attempt.wasAlreadyPending
                    ? 'Not Paid Yet'
                    : 'Failed / Cancel'}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            UPI apps do not send confirmation receipts back to web browsers, so tapping confirm above saves it immediately to your history.
          </p>
        </div>
      </div>
    </div>
  );
}
