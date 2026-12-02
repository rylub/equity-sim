import { describe, expect, it } from 'vitest';
import { computeStages, POOL_ID } from './capTable';
import type { Scenario } from './types';

/**
 * Known-answer test against a published source, not our own reasoning:
 * Y Combinator, "Post-Money Safe User Guide", Appendix II, Example 1 ("post-money safes only"), pp. 19-20.
 *
 * Inputs from the guide:
 *  - Founders 9,250,000 shares; options outstanding 300,000 + promised 350,000 (= 650,000 granted);
 *    options available (unissued pool) 100,000. Fully diluted 10,000,000.
 *  - Investor A: $200,000 safe, $4M post-money cap.  Investor B: $800,000 safe, $8M post-money cap.
 *  - Series A: $5M new money at a $15M pre-money, with the unissued pool topped up to 10% post-closing.
 *
 * Published outputs:
 *  - Company Capitalization 11,764,705; Investor A 588,235 shares; Investor B 1,176,470 shares
 *  - Option pool increase 1,695,000 (rounded in the guide); Series A price $1.1144
 *  - New money shares 4,486,719 (Investor C 3,589,375 + B's pro rata 448,671 + others 448,673)
 *  - Post-closing fully diluted: founders 51.54%, Investor A 3.28%, options available 10.00%, total 17,946,424
 *
 * Mapping: granted options are modeled as a common holder; the 1% unissued pool is our "option pool".
 * The guide's pool increase is rounded to 1,695,000, so pool-dependent outputs are checked to ~0.01%.
 */
const ycExample1: Scenario = {
  founders: [
    { id: 'founders', name: 'Founders', shares: 9_250_000 },
    { id: 'granted', name: 'Granted + promised options', shares: 650_000 },
  ],
  initialPoolPct: 0.01, // 100,000 of 10,000,000
  seniority: 'pari-passu',
  events: [
    { id: 'A', kind: 'safe', label: 'Safe A', investor: 'Investor A', amount: 200_000, cap: 4_000_000, discount: 0 },
    { id: 'B', kind: 'safe', label: 'Safe B', investor: 'Investor B', amount: 800_000, cap: 8_000_000, discount: 0 },
    {
      id: 'seriesA',
      kind: 'priced',
      label: 'Series A',
      investor: 'Series A investors',
      amount: 5_000_000,
      preMoney: 15_000_000,
      poolTargetPct: 0.1,
      liqPrefMultiple: 1,
      participating: false,
    },
  ],
};

describe('YC Post-Money Safe User Guide, Appendix II, Example 1', () => {
  const { stages, error } = computeStages(ycExample1);
  const founding = stages[0];
  const seriesA = stages[stages.length - 1];
  const shares = (id: string) => seriesA.holders.find((h) => h.id === id)!.shares;

  it('models without errors', () => {
    expect(error).toBeNull();
  });

  it('starts at 10,000,000 fully diluted with a 100,000-share unissued pool', () => {
    expect(founding.totalShares).toBeCloseTo(10_000_000, 0);
    expect(founding.holders.find((h) => h.id === POOL_ID)!.shares).toBeCloseTo(100_000, 0);
  });

  it('converts the safes on a Company Capitalization of 11,764,705 that excludes the Series A pool increase', () => {
    expect(Math.floor(shares('A'))).toBe(588_235);
    expect(Math.floor(shares('B'))).toBe(1_176_470);
  });

  it('prices the Series A at $1.1144 per share', () => {
    expect(seriesA.pricePerShare!).toBeCloseTo(1.1144, 3);
  });

  it('issues 4,486,719 new-money shares (25% post-money), within rounding of the guide', () => {
    expect(shares('seriesA') / 4_486_719).toBeCloseTo(1, 3);
    expect(shares('seriesA') / seriesA.totalShares).toBeCloseTo(0.25, 10);
  });

  it('increases the pool by ~1,695,000 so unissued options are 10% post-closing', () => {
    expect(seriesA.poolTopUp / 1_695_000).toBeCloseTo(1, 3);
    expect(shares(POOL_ID) / seriesA.totalShares).toBeCloseTo(0.1, 10);
  });

  it('matches the published post-closing fully diluted ownership', () => {
    const pct = (id: string) => (shares(id) / seriesA.totalShares) * 100;
    expect(pct('founders')).toBeCloseTo(51.54, 1);
    expect(pct('A')).toBeCloseTo(3.28, 1);
    expect(seriesA.totalShares / 17_946_424).toBeCloseTo(1, 3);
  });
});
