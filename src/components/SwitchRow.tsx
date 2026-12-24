import type { LucideIcon } from 'lucide-react';
import { IconTile } from './IconTile';

/** A line of text with an on and off switch. */
export function SwitchRow({
  label,
  icon,
  fill,
  hint,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  icon?: LucideIcon;
  /** Colour behind the icon. */
  fill?: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className="disabled:opacity-60 w-full px-4 py-3 flex items-center gap-3 text-left"
    >
      {icon && fill && <IconTile icon={icon} fill={fill} />}
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium text-neutral-900">{label}</span>
        {hint && <span className="block mt-0.5 text-xs text-neutral-500">{hint}</span>}
      </span>
      <span
        aria-hidden="true"
        className="switch-track w-11 h-6 p-0.5 rounded-full shrink-0 transition-colors"
      >
        <span
          className={`block w-5 h-5 rounded-full transition-transform ${checked ? 'translate-x-5' : ''}`}
          style={{ background: checked ? '#ffffff' : '#858585' }}
        />
      </span>
    </button>
  );
}
