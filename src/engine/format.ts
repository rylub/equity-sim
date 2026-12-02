export function fmtMoney(n: number, digits = 2): string {
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  const trim = (x: number) => {
    const s = x.toFixed(digits);
    return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
  };
  if (a >= 1e9) return `${sign}$${trim(a / 1e9)}B`;
  if (a >= 1e6) return `${sign}$${trim(a / 1e6)}M`;
  if (a >= 1e3) return `${sign}$${trim(a / 1e3)}K`;
  return `${sign}$${a.toFixed(a < 10 && a % 1 !== 0 ? 2 : 0)}`;
}

/** Compact editable form, e.g. 2500000 -> "2.5M". */
export function fmtMoneyInput(n: number): string {
  return fmtMoney(n, 3).replace('$', '');
}

export function fmtPct(x: number, digits = 1): string {
  return `${(x * 100).toFixed(digits)}%`;
}

export function fmtShares(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function fmtPrice(n: number): string {
  return `$${n < 1 ? n.toFixed(4) : n.toFixed(2)}`;
}

/** Parses "2.5M", "$500k", "1,000,000", "1b". Returns null if invalid. */
export function parseMoney(input: string): number | null {
  const s = input.trim().replace(/[$,\s]/g, '');
  const m = /^(\d*\.?\d+)([kmb])?$/i.exec(s);
  if (!m) return null;
  const mult = { k: 1e3, m: 1e6, b: 1e9 }[(m[2] ?? '').toLowerCase() as 'k' | 'm' | 'b'] ?? 1;
  return Number(m[1]) * mult;
}
