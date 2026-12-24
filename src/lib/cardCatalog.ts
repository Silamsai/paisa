/**
 * Credit cards people in India can hold, written by hand. Banks add and stop cards all the time, so
 * any other card can still be typed in. Bank names match lib/banks.ts, which gives them their logo.
 */
const CATALOG: Record<string, string[]> = {
  'State Bank of India': [
    'SimplyCLICK', 'SimplySAVE', 'Cashback', 'Prime', 'Elite', 'Aurum', 'BPCL', 'BPCL Octane', 'IRCTC RuPay',
    'IRCTC Premier', 'Miles', 'Miles Prime', 'Miles Elite', 'PhonePe Purple', 'PhonePe Select Black', 'Flipkart',
    'Reliance', 'Reliance Prime', 'Tata Neu Plus', 'Tata Neu Infinity', 'Titan', 'KrisFlyer', 'KrisFlyer Apex',
  ],
  'HDFC Bank': [
    'Millennia', 'MoneyBack+', 'Freedom', 'Regalia Gold', 'Infinia Metal', 'Diners Club Privilege',
    'Diners Club Black Metal', 'Swiggy', 'Tata Neu Plus', 'Tata Neu Infinity', 'IRCTC', 'IndianOil',
    'Marriott Bonvoy', 'PIXEL Play', 'PIXEL Go', 'Shoppers Stop', 'Harley-Davidson', 'UPI RuPay', 'BizFirst',
    'BizGrow', 'BizPower', 'BizBlack Metal',
  ],
  'ICICI Bank': [
    'Amazon Pay', 'Platinum Chip', 'Coral', 'Rubyx', 'Sapphiro', 'Emeralde', 'Emeralde Private Metal',
    'HPCL Coral', 'HPCL Super Saver', 'MakeMyTrip', 'Adani One Platinum', 'Adani One Signature', 'Expressions',
    'Manchester United Platinum', 'Manchester United Signature', 'Chennai Super Kings', 'Times Black',
  ],
  'Axis Bank': [
    'ACE', 'Flipkart', 'Airtel', 'Neo', 'My Zone', 'Cashback', 'Rewards', 'Select', 'Privilege', 'Atlas',
    'Horizon', 'Olympus', 'Magnus', 'Reserve', 'IndianOil', 'IndianOil Premium', 'Supermoney',
    'Samsung Signature', 'Samsung Infinite',
  ],
  'Kotak Mahindra Bank': [
    '811', 'League Platinum', 'Zen Signature', 'Mojo Platinum', 'Royale Signature', 'Urbane Gold', 'IndianOil',
    'Myntra', 'PVR INOX', 'IndiGo Ka-ching', 'White', 'White Reserve', 'Solitaire',
  ],
  'IndusInd Bank': [
    'Legend', 'Platinum', 'Platinum Aura Edge', 'Platinum RuPay', 'EazyDiner', 'EazyDiner Platinum', 'Tiger',
    'Nexxt', 'Pinnacle', 'Pioneer Legacy', 'Pioneer Heritage', 'Avios Visa Infinite', 'Samman',
  ],
  'IDFC FIRST Bank': [
    'Millennia', 'Classic', 'Select', 'Wealth', 'WOW!', 'Power', 'Power+', 'SWYP', 'Ashva', 'Mayura', 'Private',
  ],
  'American Express': [
    'SmartEarn', 'Membership Rewards', 'Gold', 'Platinum Travel', 'Platinum Reserve', 'Platinum',
  ],
  'AU Small Finance Bank': [
    'LIT', 'Altura', 'Altura Plus', 'Vetta', 'Zenith', 'Zenith+', 'ixigo', 'SwipeUp', 'SPONT', 'InstaPay',
  ],
  'YES Bank': ['KLICK', 'ACE', 'ELITE+', 'RESERV', 'MARQUEE', 'Paisabazaar PaisaSave', 'POP-CLUB'],
  'RBL Bank': [
    'ShopRite', 'Popcorn', 'Icon', 'Platinum Delight', 'Platinum Maxima Plus', 'World Safari', 'Insignia',
    'IndianOil', 'IndianOil XTRA', 'BankBazaar SaveMax',
  ],
  'Hong Kong and Shanghai Banking Corporation': [
    'Live+', 'Visa Platinum', 'RuPay Platinum', 'RuPay Cashback', 'TravelOne', 'Taj', 'Premier', 'Privé',
  ],
  'Standard Chartered Bank': [
    'Smart', 'DigiSmart', 'Rewards', 'Platinum Rewards', 'Super Value Titanium', 'EaseMyTrip', 'Ultimate', 'Beyond',
  ],
  'Federal Bank': ['Signet', 'Imperio', 'Celesta', 'Scapia'],
  'Bank of Baroda': [
    'Easy', 'Select', 'Premier', 'Eterna', 'Tiara', 'IRCTC', 'HPCL Energie', 'Snapdeal', 'Empower', 'Varunah',
  ],
  'Punjab National Bank': [
    'RuPay Platinum', 'RuPay Select', 'RuPay Millennial', 'Patanjali Platinum', 'Patanjali Select', 'Visa Gold',
    'Visa Signature', 'Luxura',
  ],
  'Canara Bank': ['RuPay Classic', 'RuPay Platinum', 'RuPay Select', 'Visa Classic', 'Visa Gold'],
  'Union Bank of India': ['RuPay Platinum', 'RuPay Select', 'Divaa', 'Wellness', 'UNI Carbon', 'Signature'],
  'IDBI Bank': ['Aspire Platinum', 'Imperium Platinum', 'Winnings', 'Royale Signature', 'Euphoria World'],
  'Bank of India': ['RuPay Platinum', 'RuPay Select', 'Visa Gold'],
  'Indian Bank': ['RuPay Platinum', 'RuPay Select'],
  'DBS Bank India': ['Spark 5', 'Spark 10', 'Spark 20', 'Vantage'],
  // The app and the card share one name
  OneCard: [''],
};

export interface CatalogCard {
  bank: string;
  /** Empty when the card is just called by the bank's name. */
  label: string;
}

export const CATALOG_BANKS = Object.keys(CATALOG);

export const CATALOG_CARDS: CatalogCard[] = CATALOG_BANKS.flatMap((bank) =>
  CATALOG[bank].map((label) => ({ bank, label })),
);
