import type { Scenario } from '../engine/types';

export const uid = () => Math.random().toString(36).slice(2, 10);

export interface Preset {
  name: string;
  description: string;
  build: () => Scenario;
}

export const PRESETS: Preset[] = [
  {
    name: 'Typical path: SAFE → Seed → Series A',
    description: 'Two founders raise a pre-seed SAFE, then a priced seed and a Series A with standard 1x terms.',
    build: () => ({
      founders: [
        { id: uid(), name: 'Alex (CEO)', shares: 6_000_000 },
        { id: uid(), name: 'Sam (CTO)', shares: 4_000_000 },
      ],
      initialPoolPct: 0.1,
      seniority: 'pari-passu',
      events: [
        { id: uid(), kind: 'safe', label: 'Pre-seed SAFE', investor: 'Angels', amount: 500_000, cap: 6_000_000, discount: 0.2 },
        {
          id: uid(),
          kind: 'priced',
          label: 'Seed',
          investor: 'Seed fund',
          amount: 3_000_000,
          preMoney: 12_000_000,
          poolTargetPct: 0.1,
          liqPrefMultiple: 1,
          participating: false,
        },
        {
          id: uid(),
          kind: 'priced',
          label: 'Series A',
          investor: 'Series A lead',
          amount: 12_000_000,
          preMoney: 48_000_000,
          poolTargetPct: 0.12,
          liqPrefMultiple: 1,
          participating: false,
        },
      ],
    }),
  },
  {
    name: 'Investor-friendly terms (2x participating)',
    description: 'Same company, but the Series A asks for a 2x participating preference and a stacked seniority. Watch the founders in a modest exit.',
    build: () => {
      const s = PRESETS[0].build();
      const a = s.events[2];
      if (a.kind === 'priced') {
        a.liqPrefMultiple = 2;
        a.participating = true;
      }
      s.seniority = 'stacked';
      s.exitValue = 40_000_000;
      return s;
    },
  },
  {
    name: 'Solo founder, straight to Series A',
    description: 'One founder bootstraps, then raises a single priced round with a big option pool shuffle.',
    build: () => ({
      founders: [{ id: uid(), name: 'Jordan (founder)', shares: 8_000_000 }],
      initialPoolPct: 0,
      seniority: 'pari-passu',
      events: [
        {
          id: uid(),
          kind: 'priced',
          label: 'Series A',
          investor: 'Series A lead',
          amount: 8_000_000,
          preMoney: 32_000_000,
          poolTargetPct: 0.15,
          liqPrefMultiple: 1,
          participating: false,
        },
      ],
    }),
  },
];
