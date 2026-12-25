import { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';

gsap.registerPlugin(useGSAP);

// Three parts of one coin. `out` is the way each part moves when the coin splits.
const PARTS = [
  { d: 'M20 20V6A14 14 0 0 1 32.12 27Z', color: '#16a34a', out: [2.4, -1.4] },
  { d: 'M20 20L32.12 27A14 14 0 0 1 7.88 27Z', color: '#ea580c', out: [0, 2.8] },
  { d: 'M20 20L7.88 27A14 14 0 0 1 20 6Z', color: '#3b82f6', out: [-2.4, -1.4] },
];

// It already split since the app was opened
let played = false;

/** A coin that splits into three parts, once after the app opens and again when its button is pointed at. */
export function SplitIcon() {
  const root = useRef<SVGSVGElement | null>(null);

  useGSAP(
    () => {
      gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
        const parts = gsap.utils.toArray<SVGPathElement>('path', root.current);
        const split = gsap
          .timeline({
            delay: 0.4,
            onStart: () => {
              played = true;
            },
          })
          .fromTo(root.current, { rotation: -120, transformOrigin: '50% 50%' }, { rotation: 0, duration: 0.6, ease: 'power3.out' })
          .fromTo(
            parts,
            { x: 0, y: 0 },
            { x: (i) => PARTS[i].out[0], y: (i) => PARTS[i].out[1], duration: 0.6, ease: 'back.out(3)' },
            '-=0.2',
          );
        // Already split, the way it looks at the end
        if (played) split.progress(1);
        const button = root.current?.closest('button');
        const again = () => {
          if (!split.isActive()) split.restart();
        };
        button?.addEventListener('pointerenter', again);
        return () => button?.removeEventListener('pointerenter', again);
      });
    },
    { scope: root },
  );

  return (
    <svg ref={root} viewBox="0 0 40 40" className="w-11 h-11 shrink-0 overflow-visible" aria-hidden="true">
      {PARTS.map(({ d, color, out }) => (
        <path key={color} d={d} fill={color} transform={`translate(${out[0]} ${out[1]})`} />
      ))}
    </svg>
  );
}
