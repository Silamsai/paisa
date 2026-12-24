import { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { splashWait } from '../lib/splash';

gsap.registerPlugin(useGSAP);

interface PaisaLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'w-7 h-7', icon: 16, text: 'text-base' },
  md: { box: 'w-8 h-8', icon: 18, text: 'text-lg' },
  lg: { box: 'w-10 h-10', icon: 22, text: 'text-xl' },
} as const;

/** A P like the one in the rupee sign. It draws itself once, and again on hover. */
export function PaisaLogo({ size = 'md', showWordmark = true, className = '' }: PaisaLogoProps) {
  const s = SIZE_MAP[size];
  const root = useRef<HTMLSpanElement | null>(null);

  const { contextSafe } = useGSAP(
    () => {
      gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
        // Hidden until each line starts, because its round end would show as a dot
        gsap
          .timeline({ delay: splashWait() })
          .set('.logo-line', { strokeDasharray: 1, strokeDashoffset: 1, opacity: 0 })
          .set('.logo-stem', { opacity: 1 })
          .to('.logo-stem', { strokeDashoffset: 0, duration: 0.6, ease: 'power2.inOut' })
          .set('.logo-bar', { opacity: 1 }, '-=0.1')
          .to('.logo-bar', { strokeDashoffset: 0, duration: 0.3, ease: 'power2.out' }, '<');
      });
    },
    { scope: root },
  );

  const flow = contextSafe(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.fromTo(
      '.logo-line',
      { strokeDasharray: 1, strokeDashoffset: 1, opacity: 1 },
      { strokeDashoffset: 0, duration: 0.5, ease: 'power2.inOut', stagger: 0.12, overwrite: 'auto' },
    );
  });

  return (
    <span
      ref={root}
      onPointerEnter={flow}
      className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}
    >
      <span
        className={`${s.box} rounded-lg bg-brand text-on-brand inline-flex items-center justify-center shrink-0`}
        aria-hidden="true"
      >
        <svg
          width={s.icon}
          height={s.icon}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path className="logo-line logo-stem" pathLength={1} d="M7 5H14.5C16.9853 5 19 7.01472 19 9.5C19 11.9853 16.9853 14 14.5 14H10.5V19.5" />
          <path className="logo-line logo-bar" pathLength={1} strokeWidth="2.2" d="M7 9.5H15.5" />
        </svg>
      </span>
      {showWordmark && (
        <span className={`font-display ${s.text} font-bold tracking-tight text-neutral-900`}>
          Paisa
        </span>
      )}
    </span>
  );
}
