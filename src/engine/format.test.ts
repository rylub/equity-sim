import { describe, expect, it } from 'vitest';
import { fmtMoney, fmtMoneyInput, parseMoney } from './format';

describe('parseMoney', () => {
  it.each([
    ['2.5M', 2_500_000],
    ['$500k', 500_000],
    ['1,000,000', 1_000_000],
    ['1b', 1_000_000_000],
    [' 750 K ', 750_000],
    ['.5m', 500_000],
  ])('parses %s', (input, expected) => {
    expect(parseMoney(input)).toBe(expected);
  });

  it.each(['', 'abc', '1.2.3', '-5M', '5x', 'M'])('rejects %j', (input) => {
    expect(parseMoney(input)).toBeNull();
  });

  it('round-trips through the input formatter', () => {
    for (const n of [500_000, 2_500_000, 12_000_000, 1_250_000_000, 750]) {
      expect(parseMoney(fmtMoneyInput(n))).toBe(n);
    }
  });
});

describe('fmtMoney', () => {
  it('uses compact units', () => {
    expect(fmtMoney(2_500_000)).toBe('$2.5M');
    expect(fmtMoney(1_000_000_000)).toBe('$1B');
    expect(fmtMoney(48_000)).toBe('$48K');
    expect(fmtMoney(0)).toBe('$0');
  });

  // Regression: whole numbers lost their zeros ($100M rendered as "$1M") on chart axes.
  it.each([
    [10_000, '$10K'],
    [100_000_000, '$100M'],
    [10_000_000_000, '$10B'],
    [20_000_000, '$20M'],
  ])('keeps zeros in whole numbers at 0 digits: %d', (n, expected) => {
    expect(fmtMoney(n, 0)).toBe(expected);
  });
});

describe('fmtMoney (decimals)', () => {
  it('trims only fractional zeros', () => {
    expect(fmtMoney(10_500_000)).toBe('$10.5M');
    expect(fmtMoney(100_000_000)).toBe('$100M');
  });
});
