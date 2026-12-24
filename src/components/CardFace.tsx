import type { ReactNode } from 'react';
import { bankLogo } from '../lib/banks';
import type { CatalogCard } from '../lib/cardCatalog';
import { cardDesign, type CardDesign } from '../lib/cardDesign';

const range = (count: number) => Array.from({ length: count }, (_, index) => index);

/** Drawn on a 320 x 202 card. Each one uses `shift` to move, so no two cards match. */
const PATTERNS: Array<(shift: number) => ReactNode> = [
  // Waves
  (s) =>
    range(7).map((i) => (
      <path key={i} d={`M-20 ${70 + i * 20 + s * 30}C60 ${10 + i * 20 + s * 70} 150 ${170 + i * 14 - s * 60} 340 ${40 + i * 22}`} />
    )),
  // Rings from a corner
  (s) => range(8).map((i) => <circle key={i} cx={250 + s * 70} cy={20 + s * 160} r={24 + i * 24} />),
  // Slanted bands
  (s) =>
    range(4).map((i) => (
      <path key={i} d={`M${130 + s * 60 + i * 48} 220L${220 + s * 60 + i * 48} -20h${12 + i * 5}l-90 240z`} fill="currentColor" stroke="none" />
    )),
  // Two overlapping circles
  (s) => (
    <g fill="currentColor" stroke="none">
      <circle cx={225 + s * 50} cy={40 + s * 40} r={95} />
      <circle cx={300 - s * 60} cy={170 - s * 30} r={80} />
    </g>
  ),
  // Dots that grow to the right
  (s) => (
    <g fill="currentColor" stroke="none">
      {range(60).map((i) => (
        <circle key={i} cx={140 + (i % 10) * 20} cy={14 + s * 16 + Math.floor(i / 10) * 34} r={1 + (i % 10) * (0.35 + s * 0.35)} />
      ))}
    </g>
  ),
  // Chevrons
  (s) => range(6).map((i) => <path key={i} strokeWidth={5} d={`M${110 + s * 60 + i * 34} -10l70 ${90 + s * 30}l-70 ${130 - s * 30}`} />),
  // Cut facets
  (s) => (
    <g fill="currentColor" stroke="none">
      <path d={`M${150 + s * 60} 0H320V${70 + s * 40}z`} />
      <path opacity={0.6} d={`M320 ${40 + s * 40}V202H${190 - s * 50}z`} />
      <path opacity={0.4} d={`M${90 + s * 50} 0L${230 + s * 30} 202H${120 + s * 40}z`} />
    </g>
  ),
  // Fan of thin rays
  (s) => range(14).map((i) => <path key={i} d={`M${330 - s * 40} ${215 - s * 25}L${20 + i * 26 + s * 20} -10`} />),
];

function Pattern({ design }: { design: CardDesign }) {
  return (
    <svg
      viewBox="0 0 320 202"
      preserveAspectRatio="none"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      className="absolute inset-0 w-full h-full"
      style={{ color: design.accent, opacity: 0.2 }}
    >
      {PATTERNS[design.pattern](design.shift)}
    </svg>
  );
}

function Chip() {
  return (
    <svg viewBox="0 0 40 30" className="w-[12cqw] shrink-0">
      <rect x="0.5" y="0.5" width="39" height="29" rx="5" fill="#e2c275" stroke="#8a6a24" />
      <path d="M0 10h13v10H0M40 10H27v10h13M13 0v30M27 0v30" fill="none" stroke="#8a6a24" />
    </svg>
  );
}

/** Looks like a plastic card. Sizes follow the card's own width, so it fits any column. */
export function CardFace({ card, corner }: { card: CatalogCard; corner?: ReactNode }) {
  const design = cardDesign(card);
  const logo = bankLogo(card.bank);
  // The full name does not fit on a card
  const bank = card.bank.startsWith('Hong Kong') ? 'HSBC' : card.bank;
  return (
    <span
      className="card-face @container relative block w-full aspect-[1.586] overflow-hidden rounded-[7%/11%] text-left"
      style={{ background: `linear-gradient(125deg, ${design.from}, ${design.to})`, color: design.ink }}
    >
      <Pattern design={design} />
      <span className="absolute inset-0 p-[6cqw] flex flex-col justify-between">
        <span className="flex items-center gap-[3cqw]">
          {logo && (
            <span className="w-[14cqw] h-[14cqw] p-[1.5cqw] shrink-0 rounded-[3cqw]" style={{ background: '#ffffff' }}>
              <img src={logo} alt="" loading="lazy" className="w-full h-full object-contain" />
            </span>
          )}
          <span className="flex-1 min-w-0 text-[max(10px,4.6cqw)] font-medium leading-tight line-clamp-2">{bank}</span>
          {corner}
        </span>
        <span className="flex items-center gap-[3cqw]">
          <Chip />
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-[8cqw]">
            <path d="M6 9a6 6 0 0 1 0 6M10 6.5a11 11 0 0 1 0 11M14 4a16 16 0 0 1 0 16" />
          </svg>
        </span>
        <span className="block font-display text-[max(12px,6.6cqw)] font-bold leading-tight line-clamp-2">
          {card.label || 'Credit card'}
        </span>
      </span>
    </span>
  );
}
