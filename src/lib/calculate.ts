type Operator = '+' | '-' | '×' | '÷';

/**
 * Works out a calculator line such as "200+10%". A percentage after + or - is taken from the
 * amount so far, like a phone calculator. Returns null while the line isn't complete.
 */
export function calculate(line: string): number | null {
  const tokens = line.match(/\d+\.?\d*|\.\d+|[-+×÷%]/g) ?? [];
  let position = 0;

  const readNumber = (): { value: number; percent: boolean } | null => {
    const negative = tokens[position] === '-';
    if (negative) position += 1;
    const value = Number(tokens[position]);
    if (tokens[position] === undefined || Number.isNaN(value)) return null;
    position += 1;
    const percent = tokens[position] === '%';
    if (percent) position += 1;
    return { value: negative ? -value : value, percent };
  };

  /** Multiplying and dividing come before adding. */
  const readProduct = (): { value: number; percent: boolean } | null => {
    const first = readNumber();
    if (!first) return null;
    let { value, percent } = first;
    while (tokens[position] === '×' || tokens[position] === '÷') {
      if (percent) value /= 100;
      percent = false;
      const operator = tokens[position] as Operator;
      position += 1;
      const next = readNumber();
      if (!next) return null;
      const by = next.percent ? next.value / 100 : next.value;
      value = operator === '×' ? value * by : value / by;
    }
    return { value, percent };
  };

  const first = readProduct();
  if (!first) return null;
  let total = first.percent ? first.value / 100 : first.value;
  while (position < tokens.length) {
    const operator = tokens[position];
    if (operator !== '+' && operator !== '-') return null;
    position += 1;
    const next = readProduct();
    if (!next) return null;
    const change = next.percent ? (total * next.value) / 100 : next.value;
    total += operator === '+' ? change : -change;
  }
  // Hides tiny computer rounding, such as 0.1+0.2
  return Number.isFinite(total) ? Number(total.toFixed(8)) : null;
}
