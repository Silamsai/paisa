import { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { Draggable } from 'gsap/Draggable';
import { MessageCircle } from 'lucide-react';

gsap.registerPlugin(useGSAP, Draggable);

const SPOT_KEY = 'paisa_chat_spot';

/** How far the button is from the bottom right corner, from 0 to 1, so it fits any screen size. */
interface Spot {
  left: number;
  up: number;
}

function readSpot(): Spot {
  try {
    const { left, up } = JSON.parse(window.localStorage.getItem(SPOT_KEY) ?? '{}') as Partial<Spot>;
    const share = gsap.utils.clamp(0, 1);
    return { left: share(Number(left) || 0), up: share(Number(up) || 0) };
  } catch {
    return { left: 0, up: 0 };
  }
}

/** Opens the chat. It can be dragged anywhere between the header and the bottom bar, and stays there. */
export function ChatButton({ onOpen }: { onOpen: () => void }) {
  const area = useRef<HTMLDivElement | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);

  useGSAP(() => {
    const box = area.current!;
    const el = button.current!;
    let spot = readSpot();
    const roomX = () => Math.max(1, box.clientWidth - el.offsetWidth);
    const roomY = () => Math.max(1, box.clientHeight - el.offsetHeight);

    const place = () => gsap.set(el, { x: -spot.left * roomX(), y: -spot.up * roomY() });
    place();

    const [drag] = Draggable.create(el, {
      type: 'x,y',
      bounds: box,
      dragClickables: true,
      // A finger always moves a little during a tap
      minimumMovement: 6,
      zIndexBoost: false,
      cursor: 'pointer',
      activeCursor: 'grabbing',
      onDragEnd() {
        spot = { left: -this.x / roomX(), up: -this.y / roomY() };
        try {
          window.localStorage.setItem(SPOT_KEY, JSON.stringify(spot));
        } catch {
          // Storage unavailable: the place lasts until the app closes
        }
      },
    });

    const onResize = () => {
      place();
      drag.update();
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      drag.kill();
    };
  });

  return (
    <div
      ref={area}
      className="fixed z-30 pointer-events-none print:hidden left-4 right-4 top-[calc(4.25rem+env(safe-area-inset-top))] bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:left-[272px] lg:right-6 lg:top-20 lg:bottom-6"
    >
      <button
        ref={button}
        type="button"
        onClick={onOpen}
        aria-label="Chat with Paisa"
        title="Chat with Paisa. Drag to move."
        className="group absolute right-0 bottom-0 w-14 h-14 rounded-full pointer-events-auto touch-none"
      >
        {/* GSAP moves the button, so the press effect is on the inside */}
        <span className="w-full h-full rounded-full flex items-center justify-center bg-brand text-on-brand ring-2 ring-on-brand shadow-lg group-active:scale-95 transition-transform">
          <MessageCircle className="w-6 h-6" />
        </span>
      </button>
    </div>
  );
}
