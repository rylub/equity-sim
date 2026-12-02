import type { Holder, HolderClass, Seniority, Stage } from './types';

export interface Payout {
  id: string;
  name: string;
  cls: HolderClass;
  shares: number;
  invested: number;
  liqPref: number;
  prefPaid: number;
  commonPaid: number;
  total: number;
  /** Non-participating preferred that chose to convert to common. */
  converted: boolean;
  participating: boolean;
  estimated: boolean;
}

export interface WaterfallResult {
  exitValue: number;
  payouts: Payout[];
  /** Sum of all liquidation preferences (the "preference stack"). */
  totalPrefs: number;
}

/**
 * Holders as of a stage, plus any unconverted SAFEs estimated as converting at their cap.
 * A post-money SAFE owning amount/cap of the company: s / (T + s) = amount / cap.
 *
 * Under the YC post-money SAFE, a SAFE's liquidity claim is junior to debt, senior to
 * common, and "on par with" other SAFEs and preferred stock. Under a stacked preference
 * we therefore place unconverted SAFEs in the same tier as the most senior preferred round.
 */
export function holdersAtExit(stage: Stage): Holder[] {
  const hs = stage.holders.map((h) => ({ ...h }));
  let total = stage.totalShares;
  const preferredTiers = hs.filter((h) => h.cls === 'preferred').map((h) => h.seniority);
  const safeTier = preferredTiers.length ? Math.max(...preferredTiers) : 0;
  stage.pendingSafes.forEach((sf) => {
    const shares = sf.cap != null && sf.cap > sf.amount ? (sf.amount * total) / (sf.cap - sf.amount) : 0;
    total += shares;
    hs.push({
      id: sf.id,
      name: `${sf.investor || 'SAFE investor'} (SAFE, est.)`,
      cls: 'preferred',
      shares,
      invested: sf.amount,
      liqPref: sf.amount,
      participating: false,
      seniority: safeTier,
      estimated: true,
    });
  });
  return hs;
}

type Split = Map<string, { pref: number; common: number }>;

function distribute(hs: Holder[], exit: number, seniority: Seniority, converted: Set<string>): Split {
  const out: Split = new Map(hs.map((h) => [h.id, { pref: 0, common: 0 }]));
  let remaining = Math.max(0, exit);

  const claimants = hs.filter((h) => h.cls === 'preferred' && !converted.has(h.id) && h.liqPref > 0);
  let tiers: Holder[][];
  if (seniority === 'pari-passu') {
    tiers = [claimants];
  } else {
    const bySeniority = new Map<number, Holder[]>();
    for (const h of claimants) bySeniority.set(h.seniority, [...(bySeniority.get(h.seniority) ?? []), h]);
    tiers = [...bySeniority.entries()].sort((a, b) => b[0] - a[0]).map(([, t]) => t);
  }

  for (const tier of tiers) {
    const claim = tier.reduce((a, h) => a + h.liqPref, 0);
    if (claim <= 0) continue;
    const paid = Math.min(remaining, claim);
    for (const h of tier) out.get(h.id)!.pref = (paid * h.liqPref) / claim;
    remaining -= paid;
  }

  const sharers = hs.filter((h) => h.cls !== 'preferred' || h.participating || converted.has(h.id));
  const sharerShares = sharers.reduce((a, h) => a + h.shares, 0);
  if (sharerShares > 0 && remaining > 0) {
    for (const h of sharers) out.get(h.id)!.common = (remaining * h.shares) / sharerShares;
  }
  return out;
}

const totalOf = (split: Split, id: string) => {
  const v = split.get(id)!;
  return v.pref + v.common;
};

/**
 * Splits exit proceeds among holders. Non-participating preferred holders each pick
 * the better of taking their preference or converting to common. Candidates are tried
 * cheapest-preference-per-share first, which converges to a stable outcome.
 */
export function runWaterfall(hs: Holder[], exitValue: number, seniority: Seniority): WaterfallResult {
  const converted = new Set<string>();
  const candidates = hs.filter((h) => h.cls === 'preferred' && !h.participating && h.shares > 0);
  const eps = 1e-9 * Math.max(1, exitValue);
  let current = distribute(hs, exitValue, seniority, converted);

  for (;;) {
    const remaining = candidates
      .filter((h) => !converted.has(h.id))
      .sort((a, b) => a.liqPref / a.shares - b.liqPref / b.shares);
    let next: Split | null = null;
    for (const h of remaining) {
      const trialSet = new Set(converted).add(h.id);
      const trial = distribute(hs, exitValue, seniority, trialSet);
      if (totalOf(trial, h.id) > totalOf(current, h.id) + eps) {
        converted.add(h.id);
        next = trial;
        break;
      }
    }
    if (!next) break;
    current = next;
  }

  const payouts: Payout[] = hs.map((h) => {
    const v = current.get(h.id)!;
    return {
      id: h.id,
      name: h.name,
      cls: h.cls,
      shares: h.shares,
      invested: h.invested,
      liqPref: h.liqPref,
      prefPaid: v.pref,
      commonPaid: v.common,
      total: v.pref + v.common,
      converted: converted.has(h.id),
      participating: h.participating,
      estimated: !!h.estimated,
    };
  });

  return {
    exitValue,
    payouts,
    totalPrefs: hs.filter((h) => h.cls === 'preferred').reduce((a, h) => a + h.liqPref, 0),
  };
}

/** Log-spaced exit values between min and max (inclusive). */
export function logSpace(min: number, max: number, n: number): number[] {
  const a = Math.log10(min);
  const b = Math.log10(max);
  return Array.from({ length: n }, (_, i) => 10 ** (a + ((b - a) * i) / (n - 1)));
}

/** Each holder's total payout across a range of exit values. */
export function payoutCurve(hs: Holder[], seniority: Seniority, exits: number[]) {
  return exits.map((exit) => {
    const r = runWaterfall(hs, exit, seniority);
    return { exit, byId: Object.fromEntries(r.payouts.map((p) => [p.id, p.total])) as Record<string, number> };
  });
}
