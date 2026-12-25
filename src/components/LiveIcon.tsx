import { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import type { LucideIcon } from 'lucide-react';
import type { NavTab } from '../types/finance';

gsap.registerPlugin(useGSAP);

export type IconMove = NavTab | 'add' | 'signout' | 'in' | 'out' | 'balance';

type Move = (tl: gsap.core.Timeline, part: (...places: number[]) => Element[]) => void;

// Moves one part of the picture the way the real thing moves, and always ends where it began.
// `part` takes the place of a shape inside the icon. Turning points are in the icon's 24 x 24 units.
const MOVES: Record<IconMove, Move> = {
  // The plus turns
  add: (tl, part) => tl.fromTo(part(1, 2), { rotation: 0, svgOrigin: '12 12' }, { rotation: 180, duration: 0.7, ease: 'back.out(1.6)' }),
  // The door opens and shuts
  overview: (tl, part) =>
    tl
      .fromTo(part(1), { scaleX: 1, svgOrigin: '9 21' }, { scaleX: 0.35, duration: 0.4 })
      .to(part(1), { scaleX: 1, duration: 0.45, ease: 'bounce.out' }, '+=0.2'),
  // Someone is typing
  chat: (tl, part) => tl.to(part(2, 3, 4), { y: -3, duration: 0.2, stagger: { each: 0.13, repeat: 3, yoyo: true } }),
  // The glass looks around
  search: (tl, part) =>
    tl
      .to(part(1, 2), { x: -2.5, y: 1, duration: 0.3 })
      .to(part(1, 2), { x: 1.5, y: 2, duration: 0.35 })
      .to(part(1, 2), { x: 0, y: 0, duration: 0.35 }),
  // Money goes both ways
  transactions: (tl, part) =>
    tl
      .to(part(1, 2), { x: -3, duration: 0.25, repeat: 3, yoyo: true }, 0)
      .to(part(3, 4), { x: 3, duration: 0.25, repeat: 3, yoyo: true }, 0),
  // The bell rings, the clapper a little later
  pending: (tl, part) =>
    tl
      .to(part(2), { keyframes: { rotation: [0, 16, -14, 10, -7, 3, 0] }, svgOrigin: '12 2', duration: 1.1 }, 0)
      .to(part(1), { keyframes: { x: [0, -3, 3, -2, 1.5, -0.5, 0] }, duration: 1.1 }, 0.06),
  // A second person joins
  contacts: (tl, part) => tl.fromTo(part(2, 3), { x: -5, opacity: 0 }, { x: 0, opacity: 1, duration: 0.55, ease: 'back.out(2)' }),
  // The needle swings up and settles
  limit: (tl, part) =>
    tl
      .fromTo(part(1), { rotation: 0, svgOrigin: '12 14' }, { rotation: -100, duration: 0.4 })
      .to(part(1), { rotation: 25, duration: 0.6 })
      .to(part(1), { rotation: -30, duration: 0.35 })
      .to(part(1), { rotation: 0, duration: 0.5, ease: 'back.out(2)' }),
  // The clock hands go round once
  emi: (tl, part) => tl.fromTo(part(1), { rotation: 0, svgOrigin: '16 16' }, { rotation: 360, duration: 1.2 }),
  // The arrows go round
  repeat: (tl, part) => tl.fromTo(part(1, 2, 3, 4), { rotation: 0, svgOrigin: '12 12' }, { rotation: 360, duration: 1.1 }),
  // The stripe is swiped across the card
  cards: (tl, part) => tl.fromTo(part(2), { scaleX: 0, svgOrigin: '2 10' }, { scaleX: 1, duration: 0.6 }),
  // Coins are tossed over the hand
  debts: (tl, part) =>
    tl
      .to(part(4, 5), { y: -3, duration: 0.25, ease: 'power2.out', stagger: 0.15 })
      .to(part(4, 5), { y: 0, duration: 0.45, ease: 'bounce.out', stagger: 0.15 }, 0.25),
  // Keys are pressed one after another
  calculator: (tl, part) => tl.to(part(6, 5, 4, 8, 7, 10, 9, 3), { opacity: 0.1, duration: 0.12, stagger: { each: 0.1, repeat: 1, yoyo: true } }),
  // The person nods
  account: (tl, part) => tl.to(part(2), { y: 1.8, duration: 0.18, repeat: 3, yoyo: true }),
  // The gear turns by one tooth and a bit more
  settings: (tl, part) => tl.fromTo(part(1), { rotation: 0, svgOrigin: '12 12' }, { rotation: 120, duration: 1 }),
  // The pencil writes a line
  notes: (tl, part) =>
    tl
      .to(part(6), { x: -2, y: 1, duration: 0.18 })
      .to(part(6), { x: 1, y: -1, duration: 0.18, repeat: 3, yoyo: true })
      .to(part(6), { x: 0, y: 0, duration: 0.25 }),
  // Money drops in from outside and lands
  in: (tl, part) =>
    tl
      .to(part(1, 2), { x: -24, y: 24, duration: 0.4, ease: 'power2.in' })
      .set(part(1, 2), { x: 24, y: -24 })
      .to(part(1, 2), { x: 0, y: 0, duration: 0.7, ease: 'bounce.out' }),
  // Money flies away, and the next one follows
  out: (tl, part) =>
    tl
      .to(part(1, 2), { x: -2, y: 2, duration: 0.25 })
      .to(part(1, 2), { x: 24, y: -24, duration: 0.45, ease: 'power2.in' })
      .set(part(1, 2), { x: -24, y: 24 })
      .to(part(1, 2), { x: 0, y: 0, duration: 0.5, ease: 'power2.out' }),
  // The wallet opens a little and claps shut
  balance: (tl, part) =>
    tl
      .to(part(1), { y: -2.5, rotation: -8, svgOrigin: '3 5', duration: 0.35 })
      .to(part(1), { y: 0, rotation: 0, duration: 0.5, ease: 'bounce.out' }, '+=0.2'),
  // The arrow leaves through the door
  signout: (tl, part) => tl.to(part(1, 2), { x: 3, duration: 0.25, repeat: 3, yoyo: true }),
};

// Icons that already moved since the app was opened
const played = new Set<string>();

interface LiveIconProps {
  icon: LucideIcon;
  move: IconMove;
  /** Place in the menu, so the icons move one after another. */
  order?: number;
  /** Moves again every few seconds. Otherwise once, and when its button is pointed at. */
  loop?: boolean;
  /** A name of its own. Moves once after the app opens, even if its page is opened again, and then only when tapped. */
  once?: string;
  className?: string;
}

/** A menu icon whose own parts move, like the needle of the gauge. */
export function LiveIcon({ icon: Icon, move, order = 0, loop = false, once, className }: LiveIconProps) {
  const root = useRef<SVGSVGElement | null>(null);

  useGSAP(() => {
    gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
      const svg = root.current!;
      const tl = gsap.timeline({
        delay: 0.25 + order * 0.09,
        repeat: loop ? -1 : 0,
        repeatDelay: 2.5,
        onStart: () => {
          if (once) played.add(once);
        },
        defaults: { ease: 'power2.inOut' },
      });
      MOVES[move](tl, (...places) => places.map((place) => svg.children[place - 1]));
      // Every move ends where the icon began, so this shows it whole and still
      if (once && played.has(once)) tl.progress(1);

      const button = svg.closest('button, [data-live-card]');
      const event = once ? 'click' : 'pointerenter';
      const again = () => {
        if (!tl.isActive()) tl.restart();
      };
      if (!loop) button?.addEventListener(event, again);
      return () => button?.removeEventListener(event, again);
    });
  });

  return <Icon ref={root} className={className} />;
}
