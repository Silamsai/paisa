import type { LucideIcon } from 'lucide-react';

/** A white icon on a small coloured square. `fill` comes from FILL in moneyColors.ts. */
export function IconTile({ icon: Icon, fill }: { icon: LucideIcon; fill: string }) {
  return (
    <span
      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
      style={{ background: fill, color: '#ffffff' }}
      aria-hidden="true"
    >
      <Icon className="w-[18px] h-[18px]" />
    </span>
  );
}
