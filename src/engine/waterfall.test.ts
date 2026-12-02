import { describe, expect, it } from 'vitest';
import { computeStages } from './capTable';
import type { Holder, RoundEvent, Seniority } from './types';
import { holdersAtExit, logSpace, payoutCurve, runWaterfall } from './waterfall';

const founder = (shares: number): Holder => ({
  id: 'f',
  name: 'Founder',
  cls: 'common',
  shares,
  invested: 0,
  liqPref: 0,
  participating: false,
  seniority: -1,
});

const investor = (id: string, shares: number, invested: number, over: Partial<Holder> = {}): Holder => ({
  id,
  name: id,
  cls: 'preferred',
  shares,
  invested,
  liqPref: invested,
  participating: false,
  seniority: 0,
  ...over,
});

const totals = (hs: Holder[], exit: number, seniority: Seniority = 'pari-passu') =>
  Object.fromEntries(runWaterfall(hs, exit, seniority).payouts.map((p) => [p.id, p.total]));

describe('non-participating preferred (1x)', () => {
  // Founder 80%, investor 20% for $2M.
  const hs = [founder(10_000_000), investor('A', 2_500_000, 2_000_000)];

  it('takes everything when the exit is below the preference', () => {
    expect(totals(hs, 1_000_000)).toEqual({ f: 0, A: 1_000_000 });
  });

  it('takes the preference when that beats converting', () => {
    const t = totals(hs, 5_000_000);
    expect(t.A).toBeCloseTo(2_000_000);
    expect(t.f).toBeCloseTo(3_000_000);
  });

  it('converts to common when its ownership is worth more', () => {
    const r = runWaterfall(hs, 20_000_000, 'pari-passu');
    const a = r.payouts.find((p) => p.id === 'A')!;
    expect(a.converted).toBe(true);
    expect(a.total).toBeCloseTo(4_000_000);
  });

  it('is indifferent exactly at the conversion point ($10M = $2M / 20%)', () => {
    expect(totals(hs, 10_000_000).A).toBeCloseTo(2_000_000);
  });
});

describe('participating preferred', () => {
  it('double dips: preference plus pro-rata share of the rest', () => {
    const hs = [founder(10_000_000), investor('A', 2_500_000, 2_000_000, { participating: true })];
    const t = totals(hs, 20_000_000);
    expect(t.A).toBeCloseTo(2_000_000 + 0.2 * 18_000_000);
    expect(t.f).toBeCloseTo(0.8 * 18_000_000);
  });
});

describe('seniority', () => {
  const hs = [
    founder(10_000_000),
    investor('seed', 1_000_000, 1_000_000, { seniority: 0 }),
    investor('A', 1_000_000, 4_000_000, { seniority: 1 }),
  ];

  it('pari passu splits a short exit pro rata to preference', () => {
    const t = totals(hs, 2_500_000, 'pari-passu');
    expect(t.seed).toBeCloseTo(500_000);
    expect(t.A).toBeCloseTo(2_000_000);
    expect(t.f).toBe(0);
  });

  it('stacked pays the latest round first', () => {
    const t = totals(hs, 2_500_000, 'stacked');
    expect(t.A).toBeCloseTo(2_500_000);
    expect(t.seed).toBe(0);
  });
});

describe('unconverted SAFEs at exit', () => {
  it('estimates a post-money SAFE at amount / cap ownership', () => {
    const { stages } = computeStages({
      founders: [{ id: 'f', name: 'F', shares: 9_000_000 }],
      initialPoolPct: 0,
      seniority: 'pari-passu',
      events: [{ id: 'S', kind: 'safe', label: 'SAFE', investor: 'Angel', amount: 1_000_000, cap: 10_000_000, discount: 0 }],
    });
    const hs = holdersAtExit(stages[stages.length - 1]);
    const s = hs.find((h) => h.id === 'S')!;
    const total = hs.reduce((a, h) => a + h.shares, 0);
    expect(s.shares / total).toBeCloseTo(0.1, 10);
    expect(s.estimated).toBe(true);
  });

  // Regression: unconverted SAFEs were placed senior to every preferred round in stacked mode.
  // YC post-money SAFE: on par with preferred, so they share the most senior preferred tier.
  it('ranks an unconverted SAFE on par with the most senior preferred round, not above it', () => {
    const { stages } = computeStages({
      founders: [{ id: 'f', name: 'F', shares: 10_000_000 }],
      initialPoolPct: 0,
      seniority: 'stacked',
      events: [
        { id: 'seed', kind: 'priced', label: 'Seed', investor: 'Seed', amount: 2_000_000, preMoney: 8_000_000, poolTargetPct: 0, liqPrefMultiple: 1, participating: false },
        { id: 'A', kind: 'priced', label: 'A', investor: 'A', amount: 6_000_000, preMoney: 24_000_000, poolTargetPct: 0, liqPrefMultiple: 1, participating: false },
        { id: 'S', kind: 'safe', label: 'Bridge', investor: 'Bridge', amount: 2_000_000, cap: 40_000_000, discount: 0 },
      ],
    });
    const hs = holdersAtExit(stages[stages.length - 1]);
    expect(hs.find((h) => h.id === 'S')!.seniority).toBe(hs.find((h) => h.id === 'A')!.seniority);

    // $4M exit: SAFE ($2M) and Series A ($6M) share the top tier pro rata; seed gets nothing.
    const t = totals(hs, 4_000_000, 'stacked');
    expect(t.S).toBeCloseTo(1_000_000);
    expect(t.A).toBeCloseTo(3_000_000);
    expect(t.seed).toBe(0);
  });
});

// ---- Property-style checks over many generated scenarios ----

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomScenarioHolders(rand: () => number) {
  const events: RoundEvent[] = [];
  let pre = 3_000_000 + rand() * 10_000_000;
  if (rand() < 0.5) {
    events.push({ id: 'safe', kind: 'safe', label: 'SAFE', investor: 'Angel', amount: 500_000, cap: pre, discount: rand() < 0.5 ? 0.2 : 0 });
  }
  const rounds = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < rounds; i++) {
    events.push({
      id: `r${i}`,
      kind: 'priced',
      label: `Round ${i}`,
      investor: `Inv ${i}`,
      amount: pre * (0.15 + rand() * 0.3),
      preMoney: pre,
      poolTargetPct: rand() * 0.15,
      liqPrefMultiple: [1, 1, 1.5, 2][Math.floor(rand() * 4)],
      participating: rand() < 0.3,
    });
    pre *= 1.5 + rand() * 3;
  }
  const { stages, error } = computeStages({
    founders: [
      { id: 'f', name: 'F', shares: 5_000_000 },
      { id: 'g', name: 'G', shares: 3_000_000 },
    ],
    initialPoolPct: rand() * 0.15,
    events,
    seniority: rand() < 0.5 ? 'pari-passu' : 'stacked',
  });
  if (error) throw error;
  return holdersAtExit(stages[stages.length - 1]);
}

describe('waterfall invariants (200 random scenarios)', () => {
  const rand = mulberry32(42);
  const cases = Array.from({ length: 200 }, () => ({
    hs: randomScenarioHolders(rand),
    seniority: (rand() < 0.5 ? 'pari-passu' : 'stacked') as Seniority,
  }));
  const exits = logSpace(100_000, 5_000_000_000, 40);

  it('pays out exactly the exit value, never a negative amount', () => {
    for (const { hs, seniority } of cases) {
      for (const exit of exits) {
        const r = runWaterfall(hs, exit, seniority);
        const sum = r.payouts.reduce((a, p) => a + p.total, 0);
        expect(sum).toBeCloseTo(exit, 0);
        for (const p of r.payouts) expect(p.total).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('never pays common holders less when the exit gets bigger', () => {
    for (const { hs, seniority } of cases) {
      const curve = payoutCurve(hs, seniority, exits);
      for (let i = 1; i < curve.length; i++) {
        expect(curve[i].byId.f).toBeGreaterThanOrEqual(curve[i - 1].byId.f - 1e-6);
      }
    }
  });

  // Tightened: the previous bound added liqPref to the conversion value, so it could never fail.
  // A non-participating holder takes either its preference or a common payout, and the common
  // price per share can never exceed exit / fully-diluted shares (no one converts into a worse deal).
  it('never pays a non-participating holder more than max(preference, pro-rata share of the exit)', () => {
    for (const { hs, seniority } of cases) {
      const totalShares = hs.reduce((a, h) => a + h.shares, 0);
      for (const exit of exits) {
        for (const p of runWaterfall(hs, exit, seniority).payouts) {
          if (p.cls !== 'preferred' || p.participating) continue;
          const bound = p.converted ? (exit * p.shares) / totalShares : p.liqPref;
          expect(p.total).toBeLessThanOrEqual(bound * (1 + 1e-9) + 1e-6);
        }
      }
    }
  });

  it('reaches a stable outcome: no non-participating holder would gain by switching its decision', () => {
    for (const { hs, seniority } of cases) {
      for (const exit of exits) {
        const r = runWaterfall(hs, exit, seniority);
        const commonShares = hs
          .filter((h) => h.cls !== 'preferred' || h.participating || r.payouts.find((p) => p.id === h.id)!.converted)
          .reduce((a, h) => a + h.shares, 0);
        const commonPool = r.payouts.reduce((a, p) => a + p.commonPaid, 0);
        const pricePerShare = commonPool / commonShares;
        for (const p of r.payouts) {
          if (p.cls !== 'preferred' || p.participating || p.shares === 0) continue;
          if (p.converted) {
            // Staying converted must beat the preference it gave up.
            expect(p.total).toBeGreaterThanOrEqual(Math.min(p.liqPref, exit) * (1 - 1e-9) - 1e-6);
          } else {
            // Converting would add its paid preference to the pool and its shares to the count.
            const ifConverted = ((commonPool + p.prefPaid) * p.shares) / (commonShares + p.shares);
            expect(ifConverted).toBeLessThanOrEqual(p.total * (1 + 1e-9) + 1e-6);
          }
        }
        expect(Number.isFinite(pricePerShare)).toBe(true);
      }
    }
  });
});
