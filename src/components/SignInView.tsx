import { useState } from 'react';
import { ArrowRight, QrCode } from 'lucide-react';
import { PaisaLogo } from './PaisaLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface SignInViewProps {
  onSignIn: () => Promise<void>;
  error: string | null;
}

const HERO_IMAGE = '/src/assets/images/signin_finance_desk_1798093020053.jpg';

export function SignInView({ onSignIn, error }: SignInViewProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleClick = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f6fa] flex flex-col">
      <header className="w-full max-w-[1200px] mx-auto px-6 sm:px-10 h-16 flex items-center justify-between gap-8">
        <PaisaLogo size="md" />
        <button
          type="button"
          onClick={handleClick}
          disabled={signingIn}
          className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          {signingIn ? 'Connecting...' : 'Sign In'}
        </button>
      </header>

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-6 sm:px-10 py-6 lg:py-16 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance]">
              Know where every rupee goes and what stays pending.
            </h1>
            <p className="mt-5 text-base sm:text-[17px] text-slate-600 leading-relaxed max-w-xl">
              Track money sent to people and places, manage pending dues coming in or going out, and launch UPI payments with pre-filled QR codes and app deep links.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleClick}
                disabled={signingIn}
                className="w-full sm:w-auto justify-center inline-flex items-center gap-3 px-5 py-3.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                {signingIn ? 'Signing in...' : 'Continue with Google'}
                <ArrowRight className="w-4 h-4 text-slate-500" />
              </button>
              <PWAInstallButton />
            </div>

            {error && (
              <p className="mt-4 text-sm text-red-700" role="alert">
                {error}
              </p>
            )}

            <div className="mt-10 pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <p className="font-display text-sm font-semibold text-slate-900">
                  Sent & Received
                </p>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Full ledger grouped by person, merchant, and category.
                </p>
              </div>
              <div>
                <p className="font-display text-sm font-semibold text-slate-900">
                  Pending Dues
                </p>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Separate money you owe from money owed back to you.
                </p>
              </div>
              <div>
                <p className="font-display text-sm font-semibold text-slate-900">
                  UPI QR & Links
                </p>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Scan or open GPay, PhonePe, and Paytm with exact amounts.
                </p>
              </div>
            </div>
          </div>

          <div className="hidden sm:flex lg:col-span-6">
            <div className="relative w-full min-h-[320px] lg:min-h-[460px] rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
              {!imgFailed ? (
                <img
                  src={HERO_IMAGE}
                  alt="Minimal slate desk with a smartphone ledger display, silver pen, and white notebook"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-blue-950 flex flex-col items-center justify-center p-8 text-white">
                  <QrCode className="w-12 h-12 text-blue-300 mb-4" />
                  <p className="font-display text-lg font-semibold">Paisa Ledger</p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-6 sm:p-8">
                <p className="text-xs font-medium text-blue-200">
                  How UPI works here
                </p>
                <p className="mt-1 text-sm text-white/95 max-w-md leading-relaxed">
                  Generate a standard NPCI QR or deep link from any contact or pending bill, pay securely in your UPI app, then confirm the reference ID right in your ledger.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
