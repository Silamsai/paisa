import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpDown, ChartPie, Hourglass } from 'lucide-react';
import { PaisaLogo } from './PaisaLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { SignInPreview } from './SignInPreview';
import { FILL } from '../lib/moneyColors';
import { hideSplash } from '../lib/splash';

interface SignInViewProps {
  onSignIn: () => Promise<void>;
  error: string | null;
}

const FEATURES = [
  { title: 'Sent and received', text: 'Every payment, grouped by person, shop and category.', icon: ArrowUpDown, fill: FILL.in },
  { title: 'Pending dues', text: 'What you owe, kept apart from what others owe you.', icon: Hourglass, fill: FILL.later },
  { title: 'Reports and limit', text: 'See where money goes and stay under a monthly limit.', icon: ChartPie, fill: FILL.balance },
];

export function SignInView({ onSignIn, error }: SignInViewProps) {
  useEffect(hideSplash, []);

  const [signingIn, setSigningIn] = useState(false);

  const handleClick = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#ffffff] flex flex-col">
      <header className="hidden lg:flex w-full max-w-[1200px] mx-auto px-10 h-16 items-center justify-between gap-8">
        <PaisaLogo size="md" />
        <button
          type="button"
          onClick={handleClick}
          disabled={signingIn}
          className="px-4 py-2 text-sm font-medium text-on-brand bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          {signingIn ? 'Connecting...' : 'Sign In'}
        </button>
      </header>

      <main className="flex-1 w-full lg:max-w-[1200px] mx-auto lg:px-10 lg:py-16 flex lg:items-center">
        {/* On phones the picture is on top and this is a sheet over its lower edge */}
        <div className="w-full flex flex-col lg:grid lg:grid-cols-12 lg:gap-12 items-stretch">
          <div className="order-2 lg:order-1 relative z-10 -mt-7 lg:mt-0 px-6 lg:px-0 pt-7 lg:pt-0 pb-[calc(1.5rem+env(safe-area-inset-bottom))] lg:pb-0 bg-white max-lg:border-t border-neutral-200 rounded-t-[1.75rem] lg:rounded-none lg:col-span-6 flex flex-col justify-center max-lg:[&>*]:w-full max-lg:[&>*]:max-w-md max-lg:[&>*]:mx-auto">
            <div className="lg:hidden mb-4">
              <PaisaLogo size="md" />
            </div>
            <h1 className="font-display text-[1.75rem] lg:text-5xl font-bold tracking-tight text-neutral-900 leading-[1.12] [text-wrap:balance]">
              Know where every rupee goes and what stays pending.
            </h1>
            <p className="max-lg:[@media(max-height:700px)]:hidden mt-3 lg:mt-5 text-[15px] lg:text-[17px] text-neutral-600 leading-relaxed lg:max-w-xl">
              Track money sent to people and places and manage pending dues coming in or going out.
            </p>

            <div className="mt-6 lg:mt-8 flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-3">
              <button
                type="button"
                onClick={handleClick}
                disabled={signingIn}
                className="w-full lg:w-auto justify-center inline-flex items-center gap-3 px-5 py-4 lg:py-3.5 text-base lg:text-sm font-semibold max-lg:bg-brand max-lg:text-on-brand lg:text-neutral-900 lg:bg-white border border-neutral-300 lg:hover:bg-neutral-50 disabled:opacity-60 rounded-2xl lg:rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
              >
                <span className="max-lg:p-1.5 max-lg:rounded-full" style={{ background: '#ffffff' }}>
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
                </span>
                {signingIn ? 'Signing in...' : 'Continue with Google'}
                <ArrowRight className="hidden lg:block w-4 h-4 text-neutral-500" />
              </button>
              <PWAInstallButton />
            </div>

            {error && (
              <p className="mt-4 text-sm text-red-700" role="alert">
                {error}
              </p>
            )}

            <p className="lg:hidden mt-4 text-center text-xs text-neutral-600">
              New here? The same button makes your account.
            </p>

            <ul className="hidden mt-10 pt-8 border-t border-neutral-200 lg:grid grid-cols-3 gap-6">
              {FEATURES.map(({ title, text, icon: Icon, fill }) => (
                <li key={title}>
                  <span
                    aria-hidden="true"
                    className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                    style={{ background: fill, color: '#ffffff' }}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="mt-3">
                    <p className="font-display text-sm font-semibold text-neutral-900">{title}</p>
                    <p className="mt-1 text-xs text-neutral-600 leading-relaxed">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="order-1 lg:order-2 flex flex-1 lg:col-span-6 lg:min-h-[560px]">
            <SignInPreview />
          </div>
        </div>
      </main>
    </div>
  );
}
