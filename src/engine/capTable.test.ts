import { describe, expect, it } from 'vitest';
import { computeStages, POOL_ID, safeConversionRatio } from './capTable';
import type { PricedEvent, RoundEvent, SafeEvent, Scenario, Stage } from './types';

const founders = (...shares: number[]) => shares.map((s, i) => ({ id: `f${i}`, name: `F${i}`, shares: s }));

const priced = (over: Partial<PricedEvent> = {}): PricedEvent => ({
  id: 'A',
  kind: 'priced',
  label: 'Series A',
  investor: 'Lead',
  amount: 2_000_000,
  preMoney: 8_000_000,
  poolTargetPct: 0,
  liqPrefMultiple: 1,
  participating: false,
  ...over,
});

const safe = (over: Partial<SafeEvent> = {}): SafeEvent => ({
  id: 'S',
  kind: 'safe',
  label: 'Pre-seed SAFE',
  investor: 'Angel',
  amount: 1_000_000,
  cap: 5_000_000,
  discount: 0,
  ...over,
});

const scenario = (events: RoundEvent[], initialPoolPct = 0, f = founders(10_000_000)): Scenario => ({
  founders: f,
  initialPoolPct,
  events,
  seniority: 'pari-passu',
});

const pct = (stage: Stage, id: string) => stage.holders.find((h) => h.id === id)!.shares / stage.totalShares;
const last = <T>(xs: T[]) => xs[xs.length - 1];

describe('founding', () => {
  it('sizes the initial option pool as a share of fully diluted', () => {
    const { stages, error } = computeStages(scenario([], 0.1, founders(6_000_000, 4_000_000)));
    expect(error).toBeNull();
    expect(pct(stages[0], POOL_ID)).toBeCloseTo(0.1, 10);
    expect(pct(stages[0], 'f0')).toBeCloseTo(0.54, 10);
    expect(pct(stages[0], 'f1')).toBeCloseTo(0.36, 10);
  });
});

describe('priced round', () => {
  it('gives new investors amount / post-money', () => {
    const { stages } = computeStages(scenario([priced()]));
    const a = last(stages);
    expect(a.pricePerShare).toBeCloseTo(0.8, 10);
    expect(pct(a, 'A')).toBeCloseTo(0.2, 10);
    expect(a.postMoney).toBe(10_000_000);
  });

  it('tops up the option pool in the pre-money (the "option pool shuffle")', () => {
    const { stages } = computeStages(scenario([priced({ poolTargetPct: 0.1 })]));
    const a = last(stages);
    expect(pct(a, POOL_ID)).toBeCloseTo(0.1, 10);
    expect(pct(a, 'A')).toBeCloseTo(0.2, 10);
    expect(pct(a, 'f0')).toBeCloseTo(0.7, 10); // founders absorb the whole pool dilution
    expect(a.pricePerShare).toBeCloseTo(0.7, 10);
  });

  it('does not shrink a pool that is already above target', () => {
    const { stages } = computeStages(scenario([priced({ poolTargetPct: 0.05 })], 0.2));
    expect(last(stages).poolTopUp).toBe(0);
    expect(pct(last(stages), POOL_ID)).toBeCloseTo(0.16, 10); // 20% diluted by 20%
  });

  it('values the company at price x shares = post-money', () => {
    const { stages } = computeStages(scenario([safe(), priced({ poolTargetPct: 0.15, preMoney: 20_000_000 })], 0.1));
    const a = last(stages);
    expect(a.pricePerShare! * a.totalShares).toBeCloseTo(a.postMoney!, 2);
  });
});

describe('SAFE conversion', () => {
  it('converts at the cap when the cap beats the round price', () => {
    const { stages } = computeStages(scenario([safe(), priced({ preMoney: 10_000_000, amount: 5_000_000 })]));
    const a = last(stages);
    expect(a.pricePerShare).toBeCloseTo(0.8, 10);
    const s = a.holders.find((h) => h.id === 'S')!;
    expect(1_000_000 / s.shares).toBeCloseTo(0.4, 10); // half the round price
    expect(pct(a, 'S')).toBeCloseTo(2.5 / 18.75, 10);
    expect(pct(a, 'A')).toBeCloseTo(1 / 3, 10);
  });

  it('uses whichever of cap or discount is better for the investor', () => {
    expect(safeConversionRatio(safe({ cap: 50_000_000, discount: 0.2 }), 10_000_000)).toBeCloseTo(0.8);
    expect(safeConversionRatio(safe({ cap: 5_000_000, discount: 0.2 }), 10_000_000)).toBeCloseTo(0.5);
    expect(safeConversionRatio(safe({ cap: null, discount: 0 }), 10_000_000)).toBe(1);
    expect(safeConversionRatio(safe({ cap: 50_000_000, discount: 0 }), 10_000_000)).toBe(1); // cap above round: no benefit
  });

  it('converts a discount-only SAFE at the discounted round price, even with a pool top-up', () => {
    const { stages } = computeStages(
      scenario([safe({ cap: null, discount: 0.2 }), priced({ poolTargetPct: 0.1, preMoney: 10_000_000, amount: 5_000_000 })], 0.05),
    );
    const a = last(stages);
    const s = a.holders.find((h) => h.id === 'S')!;
    expect(1_000_000 / s.shares).toBeCloseTo(a.pricePerShare! * 0.8, 10);
    expect(pct(a, POOL_ID)).toBeCloseTo(0.1, 10);
  });

  it('switches a capped SAFE to the round price when the round is priced below the cap', () => {
    const { stages } = computeStages(scenario([safe({ cap: 20_000_000 }), priced({ preMoney: 8_000_000 })]));
    const a = last(stages);
    const s = a.holders.find((h) => h.id === 'S')!;
    expect(1_000_000 / s.shares).toBeCloseTo(a.pricePerShare!, 10);
  });

  it('lets the Series A pool increase dilute SAFE holders (YC post-money SAFE)', () => {
    const withoutPool = last(computeStages(scenario([safe(), priced({ preMoney: 10_000_000, amount: 5_000_000 })])).stages);
    const withPool = last(computeStages(scenario([safe(), priced({ preMoney: 10_000_000, amount: 5_000_000, poolTargetPct: 0.1 })])).stages);
    // Same SAFE share count either way (the pool increase is outside the Company Capitalization)...
    expect(withPool.holders.find((h) => h.id === 'S')!.shares).toBeCloseTo(withoutPool.holders.find((h) => h.id === 'S')!.shares, 6);
    // ...so the SAFE's percentage falls when the pool grows.
    expect(pct(withPool, 'S')).toBeLessThan(pct(withoutPool, 'S'));
  });

  it('keeps a SAFE pending until a priced round', () => {
    const { stages } = computeStages(scenario([safe()]));
    expect(last(stages).pendingSafes).toHaveLength(1);
    expect(last(stages).holders.some((h) => h.id === 'S')).toBe(false);
  });

  it('gives converted SAFE holders a preference equal to their investment', () => {
    const { stages } = computeStages(scenario([safe(), priced({ liqPrefMultiple: 1 })]));
    expect(last(stages).holders.find((h) => h.id === 'S')!.liqPref).toBe(1_000_000);
  });
});

describe('validation', () => {
  it('rejects a SAFE cap not above the investment', () => {
    const r = computeStages(scenario([safe({ cap: 1_000_000 })]));
    expect(r.error?.eventId).toBe('S');
    expect(r.stages).toHaveLength(1); // founding only
  });

  it('rejects SAFEs that would own 100% or more', () => {
    const r = computeStages(scenario([safe({ cap: 1_100_000 }), priced({ preMoney: 1_000_000 })]));
    expect(r.error?.eventId).toBe('A');
  });

  it('rejects an impossible option pool target', () => {
    const r = computeStages(scenario([priced({ poolTargetPct: 0.9 })]));
    expect(r.error?.eventId).toBe('A');
  });

  it('rejects zero founder shares and no founders', () => {
    expect(computeStages(scenario([], 0, founders(0))).error).not.toBeNull();
    expect(computeStages(scenario([], 0, [])).error).not.toBeNull();
  });
});

describe('invariants', () => {
  it('ownership always sums to 100% at every stage', () => {
    const { stages } = computeStages(
      scenario(
        [
          safe(),
          safe({ id: 'S2', cap: null, discount: 0.25, amount: 250_000 }),
          priced({ id: 'seed', poolTargetPct: 0.1, preMoney: 12_000_000, amount: 3_000_000 }),
          priced({ id: 'A2', poolTargetPct: 0.12, preMoney: 48_000_000, amount: 12_000_000 }),
        ],
        0.1,
        founders(6_000_000, 4_000_000),
      ),
    );
    for (const st of stages) {
      expect(st.holders.reduce((a, h) => a + h.shares / st.totalShares, 0)).toBeCloseTo(1, 10);
    }
  });

  it('never changes an existing holder\'s share count except the pool', () => {
    const { stages } = computeStages(scenario([priced({ poolTargetPct: 0.1 }), priced({ id: 'B', poolTargetPct: 0.1 })]));
    const founderShares = stages.map((s) => s.holders.find((h) => h.id === 'f0')!.shares);
    expect(new Set(founderShares).size).toBe(1);
  });
});
