import { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import { CategoryIcon } from './CategoryIcon';
import { LiveIcon } from './LiveIcon';
import { FILL } from '../lib/moneyColors';
import { splashWait } from '../lib/splash';
import { formatINR } from '../lib/upi';

gsap.registerPlugin(useGSAP);

const ENTRIES = [
  { name: 'Salary', category: 'Salary & Income', amount: 52000 },
  { name: 'House rent', category: 'Rent & Housing', amount: -14000 },
  { name: 'Vegetables', category: 'Groceries', amount: -640 },
  { name: 'Dinner with Asha', category: 'Food & Dining', amount: -1360 },
];

const sum = (sign: 1 | -1) =>
  ENTRIES.reduce((total, { amount }) => total + (Math.sign(amount) === sign ? Math.abs(amount) : 0), 0);
const MONEY_IN = sum(1);
const MONEY_OUT = sum(-1);

const BOXES = [
  { label: 'Money in', amount: MONEY_IN, fill: FILL.in, icon: ArrowDownLeft, move: 'in', order: 14 },
  { label: 'Money out', amount: MONEY_OUT, fill: FILL.out, icon: ArrowUpRight, move: 'out', order: 18 },
] as const;

/** An example month. Two waves flow behind it: green comes in, red goes out. */
export function SignInPreview() {
  const root = useRef<HTMLElement | null>(null);
  const balance = useRef<HTMLParagraphElement | null>(null);

  useGSAP(
    () => {
      gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
        const count = { value: 0 };
        const show = () => {
          if (balance.current) balance.current.textContent = formatINR(Math.round(count.value));
        };
        gsap
          .timeline({ delay: splashWait(), defaults: { ease: 'power3.out' } })
          .fromTo('.wave', { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.3, ease: 'power2.inOut', stagger: 0.2 })
          .from('.box', { scale: 0.85, autoAlpha: 0, duration: 0.5, ease: 'back.out(1.8)', stagger: 0.12 }, 0.4)
          .from('.entry', { x: -24, autoAlpha: 0, duration: 0.4, stagger: 0.1 }, 0.8)
          .to(count, { value: MONEY_IN - MONEY_OUT, duration: 1, ease: 'power2.out', onStart: show, onUpdate: show }, 0.7);
      });
      // Waves drift slowly afterwards, on computers only: redrawing them all the time tires a phone
      gsap.matchMedia().add('(prefers-reduced-motion: no-preference) and (pointer: fine)', () => {
        gsap.to('.wave', { y: 14, duration: 4, ease: 'sine.inOut', repeat: -1, yoyo: true, stagger: 0.8 });
      });
    },
    { scope: root },
  );

  return (
    <figure
      ref={root}
      aria-label="Example of a month in Paisa"
      className="relative w-full overflow-hidden lg:rounded-3xl px-6 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-13 lg:p-10 flex flex-col justify-center lg:border border-neutral-200"
      style={{ background: '#000000', color: '#ffffff' }}
    >
      <svg
        viewBox="0 0 600 600"
        preserveAspectRatio="none"
        fill="none"
        strokeLinecap="round"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full"
      >
        <path className="wave" pathLength={1} stroke="#22c55e" strokeWidth="64" d="M-60 150C90 10 220 40 330 110C440 180 540 170 680 40" />
        <path className="wave" pathLength={1} stroke="#f43f5e" strokeWidth="64" d="M-60 500C80 380 210 410 320 480C430 550 540 540 680 420" />
      </svg>
      <span aria-hidden="true" className="box hidden lg:block absolute left-10 bottom-4 w-12 h-12 rounded-full" style={{ background: '#f5b301' }} />

      <div className="relative w-full max-w-md mx-auto space-y-3">
        <div className="grid grid-cols-2 gap-3">
          {BOXES.map(({ label, amount, fill, icon, move, order }) => (
            <div key={label} className="box rounded-2xl p-4 shadow-xl" style={{ background: fill }}>
              <p className="flex items-center gap-1.5 text-xs font-medium">
                <LiveIcon icon={icon} move={move} order={order} loop className="w-4 h-4" />
                {label}
              </p>
              <p className="mt-1 font-display text-xl sm:text-2xl font-bold tabular-nums">{formatINR(amount)}</p>
            </div>
          ))}
        </div>
        <div className="box rounded-2xl p-4 flex items-center justify-between shadow-xl" style={{ background: FILL.balance }}>
          <div>
            <p className="text-xs font-medium">What you have left</p>
            <p ref={balance} className="mt-1 font-display text-3xl font-bold tabular-nums">
              {formatINR(MONEY_IN - MONEY_OUT)}
            </p>
          </div>
          <LiveIcon icon={Wallet} move="balance" order={22} loop className="w-10 h-10" />
        </div>
        <ul className="box max-lg:[@media(max-height:700px)]:hidden rounded-2xl px-4 py-2 shadow-xl" style={{ background: '#ffffff', color: '#000000' }}>
          {ENTRIES.map(({ name, category, amount }) => (
            <li key={name} className="entry max-lg:[&:nth-child(n+3)]:hidden py-2 flex items-center gap-3">
              <CategoryIcon category={category} />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold truncate">{name}</span>
                <span className="block text-xs">{category}</span>
              </span>
              {/* Always on white, so these don't change in dark mode */}
              <span className="text-sm font-bold tabular-nums" style={{ color: amount > 0 ? '#047857' : '#b91c1c' }}>
                {amount > 0 ? '+' : '-'}
                {formatINR(Math.abs(amount))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}
