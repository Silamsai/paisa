import {
  Banknote,
  Car,
  CircleEllipsis,
  HeartPulse,
  House,
  Laptop,
  type LucideIcon,
  Repeat,
  ShoppingBag,
  ShoppingBasket,
  Undo2,
  Users,
  Utensils,
  Zap,
} from 'lucide-react';

const STYLES: Record<string, { color: string; icon: LucideIcon }> = {
  'Food & Dining': { color: '#ea580c', icon: Utensils },
  Groceries: { color: '#15803d', icon: ShoppingBasket },
  'Rent & Housing': { color: '#4f46e5', icon: House },
  'Utilities & Bills': { color: '#b45309', icon: Zap },
  'Travel & Fuel': { color: '#0369a1', icon: Car },
  Shopping: { color: '#db2777', icon: ShoppingBag },
  'Health & Medical': { color: '#dc2626', icon: HeartPulse },
  'Family & Friends': { color: '#7c3aed', icon: Users },
  'Salary & Income': { color: '#047857', icon: Banknote },
  Freelance: { color: '#0f766e', icon: Laptop },
  Repayment: { color: '#0e7490', icon: Undo2 },
  Subscriptions: { color: '#a21caf', icon: Repeat },
};
const OTHER = { color: '#64748b', icon: CircleEllipsis };

export function categoryColor(category: string): string {
  return (STYLES[category] ?? OTHER).color;
}

export function CategoryIcon({ category }: { category: string }) {
  const { color, icon: Icon } = STYLES[category] ?? OTHER;
  return (
    <span
      aria-hidden="true"
      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
      style={{ background: color, color: '#ffffff' }}
    >
      <Icon className="w-5 h-5" />
    </span>
  );
}
