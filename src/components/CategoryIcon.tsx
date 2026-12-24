import {
  Banknote,
  Car,
  CircleEllipsis,
  HandCoins,
  HeartPulse,
  House,
  Landmark,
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

const ICONS: Record<string, LucideIcon> = {
  'Food & Dining': Utensils,
  Groceries: ShoppingBasket,
  'Rent & Housing': House,
  'Utilities & Bills': Zap,
  'Travel & Fuel': Car,
  Shopping: ShoppingBag,
  'Health & Medical': HeartPulse,
  'Family & Friends': Users,
  'Salary & Income': Banknote,
  Freelance: Laptop,
  Repayment: Undo2,
  EMI: Landmark,
  Debt: HandCoins,
  Subscriptions: Repeat,
};

const COLORS: Record<string, string> = {
  'Food & Dining': '#ea580c',
  Groceries: '#15803d',
  'Rent & Housing': '#1d4ed8',
  'Utilities & Bills': '#b45309',
  'Travel & Fuel': '#0369a1',
  Shopping: '#db2777',
  'Health & Medical': '#dc2626',
  'Family & Friends': '#be185d',
  'Salary & Income': '#047857',
  Freelance: '#0f766e',
  Repayment: '#0e7490',
  EMI: '#9a3412',
  Debt: '#1d4ed8',
  Subscriptions: '#a16207',
};

/** Blue like the rest of the app, or in the category's own colour for lists of entries. */
export function CategoryIcon({ category, colorful = false }: { category: string; colorful?: boolean }) {
  const Icon = ICONS[category] ?? CircleEllipsis;
  return (
    <span
      aria-hidden="true"
      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
      style={{ background: colorful ? (COLORS[category] ?? '#64748b') : '#1d4ed8', color: '#ffffff' }}
    >
      <Icon className="w-5 h-5" />
    </span>
  );
}
