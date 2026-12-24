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

export function PaisaLogo({ size = 'md', showWordmark = true, className = '' }: PaisaLogoProps) {
  const s = SIZE_MAP[size];

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <span
        className={`${s.box} rounded-lg bg-blue-700 text-white inline-flex items-center justify-center shrink-0`}
        aria-hidden="true"
      >
        <svg
          width={s.icon}
          height={s.icon}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M7 5H14.5C16.9853 5 19 7.01472 19 9.5C19 11.9853 16.9853 14 14.5 14H10.5V19.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M7 9.5H15.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </span>
      {showWordmark && (
        <span className={`font-display ${s.text} font-bold tracking-tight text-slate-900`}>
          Paisa
        </span>
      )}
    </span>
  );
}
