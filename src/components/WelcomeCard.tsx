import { useEffect, useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { SwitchRow } from './SwitchRow';
import { PaisaLogo } from './PaisaLogo';
import { FILL } from '../lib/moneyColors';
import { splashWait } from '../lib/splash';

gsap.registerPlugin(useGSAP);

const QUOTES = [
  { text: 'Beware of little expenses. A small leak will sink a great ship.', by: 'Benjamin Franklin', fill: FILL.in },
  { text: 'Drop by drop, the ocean fills.', by: 'Indian saying', fill: FILL.balance },
  { text: 'Money is a good servant but a bad master.', by: 'Old saying', fill: FILL.later },
  { text: 'Cut your coat according to your cloth.', by: 'Old saying', fill: FILL.cards },
];
const QUOTE_MS = 5000;

interface WelcomeCardProps {
  name: string;
  chatButton: boolean;
  onChatButton: (show: boolean) => void;
  onContinue: () => void;
}

/** Shown once on each device, before Home. */
export function WelcomeCard({ name, chatButton, onChatButton, onContinue }: WelcomeCardProps) {
  const root = useRef<HTMLDivElement | null>(null);
  const [index, setIndex] = useState(0);

  // Restarts after a tap, so a quote picked by hand stays its full time
  useEffect(() => {
    const timer = window.setTimeout(() => setIndex((index + 1) % QUOTES.length), QUOTE_MS);
    return () => window.clearTimeout(timer);
  }, [index]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useGSAP(
    () => {
      gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.welcome-part', { y: 18, autoAlpha: 0, duration: 0.45, ease: 'power3.out', stagger: 0.09, delay: splashWait() });
      });
    },
    { scope: root },
  );

  return (
    <div
      ref={root}
      className="fixed inset-0 z-50 overflow-y-auto bg-white"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
    >
      <div className="min-h-full max-w-md mx-auto px-5 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col justify-center gap-5">
        <div className="welcome-part">
          <PaisaLogo size="md" />
          <h1 id="welcome-title" className="mt-5 font-display text-2xl font-bold text-neutral-900 break-words">
            Welcome{name ? `, ${name}` : ''}
          </h1>
          <p className="mt-1 text-sm text-neutral-600">Save what comes in and what goes out. Paisa does the adding.</p>
        </div>

        <button
          type="button"
          aria-label="Next quote"
          aria-describedby="welcome-quote"
          onClick={() => setIndex((index + 1) % QUOTES.length)}
          className="welcome-part relative block w-full overflow-hidden rounded-3xl text-left"
          style={{ color: '#ffffff' }}
        >
          {/* All in one place, so the card is as tall as the longest quote and never jumps */}
          <span className="grid">
            {QUOTES.map((quote, place) => (
              <span
                key={quote.text}
                id={place === index ? 'welcome-quote' : undefined}
                aria-hidden={place !== index}
                className={`[grid-area:1/1] p-6 pb-12 flex flex-col transition-opacity duration-500 ${place === index ? '' : 'opacity-0'}`}
                style={{ background: quote.fill }}
              >
                {/* The old words leave before the new ones come, so they never lie over each other */}
                <span className={`flex-1 flex flex-col justify-between gap-6 transition-opacity ${place === index ? 'duration-300 delay-300' : 'duration-150 opacity-0'}`}>
                  <span className="font-display text-2xl font-bold leading-snug text-balance">{quote.text}</span>
                  <span className="text-sm font-medium">{quote.by}</span>
                </span>
              </span>
            ))}
          </span>
          <span className="absolute left-6 bottom-6 flex gap-1.5" aria-hidden="true">
            {QUOTES.map((quote, place) => (
              <span
                key={quote.text}
                className="w-5 h-1 rounded-full transition-opacity"
                style={{ background: '#ffffff', opacity: place === index ? 1 : 0.4 }}
              />
            ))}
          </span>
        </button>

        <div className="welcome-part border border-neutral-200 rounded-2xl overflow-hidden">
          <SwitchRow
            label="Show the chat button on Home"
            hint="It sits at the bottom right and answers questions about your money. You can turn it off later in Chat with Paisa"
            checked={chatButton}
            onToggle={() => onChatButton(!chatButton)}
          />
        </div>

        <button
          type="button"
          autoFocus
          onClick={onContinue}
          className="welcome-part w-full py-3.5 text-base font-semibold bg-brand text-on-brand rounded-2xl"
        >
          Continue
        </button>
      </div>
    </div>
  );
}
