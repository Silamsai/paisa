import type { CatalogCard } from './cardCatalog';

export interface CardDesign {
  from: string;
  to: string;
  /** Colour of the pattern drawn over the background. */
  accent: string;
  /** Text colour. */
  ink: string;
  pattern: number;
  /** 0 to 1, moves the pattern so cards that share one still differ. */
  shift: number;
}

export const PATTERN_COUNT = 8;

type Colors = [from: string, to: string, accent: string, ink?: string];

const DARK = '#1a1a1a';

/** Partner brands and metals, looked for in the card's name. The first match wins. */
const BY_NAME: Array<[RegExp, Colors]> = [
  [/flipkart/i, ['#0b3fae', '#1a5fd6', '#ffd21f']],
  [/amazon/i, ['#131a22', '#2c3a4b', '#ff9900']],
  [/swiggy/i, ['#a83a00', '#c84a00', '#ffd9b8']],
  [/airtel/i, ['#7d0010', '#c8102e', '#ffb3b3']],
  [/myntra/i, ['#7a1050', '#c2255c', '#ffc107']],
  [/tata neu infinity/i, ['#1b1030', '#4a1a6b', '#e0489b']],
  [/tata neu/i, ['#4a1a6b', '#8a2387', '#ffb26b']],
  [/phonepe select black/i, ['#0c0714', '#2a1740', '#8f5be8']],
  [/phonepe/i, ['#3d1580', '#5f259f', '#cbb2f5']],
  [/irctc/i, ['#0a2a5e', '#1c5298', '#ff8a3d']],
  [/bpcl/i, ['#003a70', '#0060a9', '#ffdd00']],
  [/hpcl/i, ['#00285e', '#0a4b9c', '#ff4b4b']],
  [/indianoil/i, ['#0b1f4d', '#8f3410', '#ff8a2b']],
  [/reliance/i, ['#0b2a4a', '#8c1d2f', '#f2c14e']],
  [/titan/i, ['#2a1a10', '#5b3a22', '#e3b778']],
  [/krisflyer/i, ['#0a1f44', '#14366f', '#e2b33c']],
  [/marriott/i, ['#2b1512', '#6b2a22', '#f0a080']],
  [/makemytrip/i, ['#0a3a7a', '#a3202c', '#ffd2d2']],
  [/easemytrip/i, ['#0a4a8a', '#0b6fb8', '#ff9d5c']],
  [/indigo/i, ['#10106b', '#2a2ab0', '#8fb4ff']],
  [/ixigo/i, ['#7a2a00', '#b84300', '#ffe0a8']],
  [/adani/i, ['#0b3f78', '#7a1f5c', '#5cc4a5']],
  [/manchester/i, ['#5e0008', '#a80f1c', '#ffd24a']],
  [/chennai/i, ['#f4c20d', '#ffdf57', '#0b3fae', DARK]],
  [/eazydiner/i, ['#3a0d12', '#8a1f2b', '#ffb59e']],
  [/pvr/i, ['#1a1208', '#4a3413', '#ffc72c']],
  [/samsung/i, ['#0a1330', '#1428a0', '#9db8ff']],
  [/patanjali/i, ['#0d4a26', '#1f7a3d', '#ffb347']],
  [/harley/i, ['#0d0d0d', '#333333', '#ff6a13']],
  [/taj/i, ['#2b1840', '#51307a', '#d9b86c']],
  [/scapia/i, ['#101010', '#3b2a7a', '#ff7a59']],
  [/paisabazaar|bankbazaar/i, ['#04384a', '#0b6078', '#8fe3d0']],
  [/divaa/i, ['#6b1147', '#a82668', '#ffc9de']],
  [/carbon|energie/i, ['#0c2f24', '#17614a', '#a8e6a1']],
  [/avios/i, ['#1a1030', '#45206b', '#6fd3e0']],
  [/tiger/i, ['#1c0f05', '#8a4208', '#ffb347']],
  [/millennia$/i, ['#0b2d5c', '#0f6a86', '#7fe0e0']],
  [/millennial/i, ['#3a1470', '#8b1e6b', '#ffb3d1']],
  [/diners club black|infinia|times black|bizblack|emeralde private|reserv|marquee|solitaire/i, ['#050505', '#2b2b2b', '#c9a45c']],
  [/magnus|aurum|imperio|insignia|euphoria/i, ['#1c0a10', '#4d1626', '#e0b56a']],
  [/emeralde|olympus|eterna/i, ['#04261d', '#0a5140', '#9fe0c4']],
  [/sapphiro|atlas|horizon/i, ['#071a3d', '#14469c', '#9cc9ff']],
  [/rubyx|legend/i, ['#3d0410', '#8f0f2c', '#ffa8b5']],
  [/coral/i, ['#8a2a1c', '#b8432f', '#ffd0bf']],
  [/white/i, ['#f7f7f5', '#dcdcd8', '#8a8a86', DARK]],
  [/gold/i, ['#c99a3b', '#f1d58a', '#7a5512', DARK]],
  [/platinum|titanium/i, ['#aeb4bb', '#e3e6ea', '#5d6670', DARK]],
  [/signature/i, ['#101820', '#33475b', '#c8d6e5']],
  [/black/i, ['#050505', '#303030', '#bdbdbd']],
];

/** The bank's own family of colours, for every other card. */
const BY_BANK: Record<string, string[]> = {
  'State Bank of India': ['#0a3d7c', '#1767a8', '#00796b', '#5b2a86', '#334155'],
  'HDFC Bank': ['#0b3a75', '#a3161f', '#1f2a44', '#0f5c5c', '#5a2350'],
  'ICICI Bank': ['#9a3412', '#7f1d1d', '#1e3a5f', '#4a2545'],
  'Axis Bank': ['#8a1246', '#5b0f3a', '#1f2a5a', '#0f5e63', '#73331c'],
  'Kotak Mahindra Bank': ['#b01217', '#10346b', '#4b2067', '#0e5a52'],
  'IndusInd Bank': ['#7a2020', '#1f2f55', '#64431b', '#33204f'],
  'IDFC FIRST Bank': ['#8c1d2b', '#14325c', '#5a1f4f', '#0d5a5a', '#7a4010', '#263238'],
  'American Express': ['#00558c', '#0b7a75', '#33475b', '#27408b'],
  'AU Small Finance Bank': ['#5a2a82', '#a34400', '#0f4c75', '#155e4b', '#7a1f4a'],
  'YES Bank': ['#00407a', '#a11d2a', '#0b6e6e', '#3b2a78'],
  'RBL Bank': ['#1a3c7a', '#a32035', '#0c625c', '#5d2a7a', '#7a4310'],
  'Hong Kong and Shanghai Banking Corporation': ['#a30010', '#2f2f2f', '#12405f', '#5b1530'],
  'Standard Chartered Bank': ['#0a5c36', '#0b4f8a', '#134e5e', '#2a3f7a'],
  'Federal Bank': ['#0a3a78', '#9a5a00', '#0e5c57'],
  'Bank of Baroda': ['#b03a10', '#7a2a5a', '#0f4a7a', '#14614a', '#4a2f7a'],
  'Punjab National Bank': ['#8a1538', '#8a5200', '#2a3a7a'],
  'Canara Bank': ['#005f9e', '#7a5a00', '#0c5f5a'],
  'Union Bank of India': ['#a3182a', '#11437a', '#2f6b2a'],
  'IDBI Bank': ['#00685e', '#a04a0a', '#2b3f73'],
  'Bank of India': ['#0f4c8a', '#a04a10', '#3a2a70'],
  'Indian Bank': ['#123f7c', '#a05510'],
  'DBS Bank India': ['#a3101c', '#202020', '#5b1a4a', '#0f4a6b'],
  OneCard: ['#0d0d0d'],
};

function hash(text: string): number {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.codePointAt(0)!, 16777619);
  // Similar names end up far apart
  value = Math.imul(value ^ (value >>> 15), 2246822507);
  return (value ^ (value >>> 13)) >>> 0;
}

/**
 * Paisa's own drawing for a card, always the same for the same card. The colours hint at the bank
 * or partner. It is not a copy of the bank's artwork.
 */
export function cardDesign({ bank, label }: CatalogCard): CardDesign {
  const seed = hash(`${bank}|${label}`);
  const named = BY_NAME.find(([name]) => name.test(label))?.[1];
  const family = BY_BANK[bank] ?? ['#1f2937'];
  const base = family[seed % family.length];
  const [from, to, accent, ink = '#ffffff'] = named ?? [`color-mix(in srgb, ${base} 55%, black)`, base, '#ffffff'];
  // White text needs a deep background, also where the pattern crosses it
  const end = ink === '#ffffff' ? `color-mix(in srgb, ${to} 80%, black)` : to;
  return { from, to: end, accent, ink, pattern: (seed >>> 8) % PATTERN_COUNT, shift: ((seed >>> 12) % 1000) / 1000 };
}
