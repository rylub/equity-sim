import type { Holder, PricedEvent, SafeEvent, Scenario, Stage } from './types';

export class ScenarioError extends Error {
  constructor(
    message: string,
    public readonly eventId: string | null = null,
  ) {
    super(message);
    this.name = 'ScenarioError';
  }
}

export const POOL_ID = 'pool';

/**
 * How a SAFE's conversion price compares to the round price.
 * 0.5 means the SAFE buys shares at half the price new investors pay.
 */
export function safeConversionRatio(safe: SafeEvent, preMoney: number): number {
  let r = 1;
  if (safe.cap != null) r = Math.min(r, safe.cap / preMoney);
  if (safe.discount > 0) r = Math.min(r, 1 - safe.discount);
  return r;
}

export const sumShares = (hs: Holder[]) => hs.reduce((a, h) => a + h.shares, 0);
const clone = (hs: Holder[]) => hs.map((h) => ({ ...h }));

export interface CapTableResult {
  stages: Stage[];
  /** If set, the stages list stops just before the event that failed. */
  error: ScenarioError | null;
}

export function computeStages(scenario: Scenario): CapTableResult {
  const stages: Stage[] = [];
  try {
    build(scenario, stages);
    return { stages, error: null };
  } catch (e) {
    if (e instanceof ScenarioError) return { stages, error: e };
    throw e;
  }
}

function validateSafe(ev: SafeEvent) {
  if (!(ev.amount > 0)) throw new ScenarioError(`${ev.label}: investment must be positive.`, ev.id);
  if (ev.cap != null && !(ev.cap > ev.amount))
    throw new ScenarioError(`${ev.label}: the post-money cap must be larger than the investment.`, ev.id);
  if (!(ev.discount >= 0 && ev.discount < 1))
    throw new ScenarioError(`${ev.label}: discount must be between 0% and 99%.`, ev.id);
}

function validatePriced(ev: PricedEvent) {
  if (!(ev.amount > 0)) throw new ScenarioError(`${ev.label}: investment must be positive.`, ev.id);
  if (!(ev.preMoney > 0)) throw new ScenarioError(`${ev.label}: pre-money valuation must be positive.`, ev.id);
  if (!(ev.poolTargetPct >= 0 && ev.poolTargetPct < 1))
    throw new ScenarioError(`${ev.label}: option pool target must be between 0% and 99%.`, ev.id);
  if (!(ev.liqPrefMultiple >= 0)) throw new ScenarioError(`${ev.label}: liquidation preference can't be negative.`, ev.id);
}

/**
 * Solves a priced round with post-money SAFEs converting, per the YC Post-Money Safe:
 *
 *  - Company Capitalization (C) = existing fully diluted shares (incl. the existing unissued pool)
 *    + all SAFE conversion shares. It EXCLUDES the new money and the pool increase for this round,
 *    so the pool increase dilutes SAFE holders along with founders.
 *  - A SAFE converting at its cap pays the Safe Price = cap / C, so it gets amount * C / cap shares.
 *  - Otherwise it converts at the round price P (less any discount): amount / (P * (1 - discount)).
 *    It takes whichever gives it more shares.
 *  - Round price P = pre-money / Spre, where Spre = C + pool increase.
 *  - The pool increase tops the unissued pool up to p of post-money fully diluted.
 *
 * With A = sum(amount / cap) over cap-converting SAFEs and D = sum(amount / (V * (1 - discount)))
 * over round-price SAFEs, the system is linear:
 *    C = (S0 + D * Spre) / (1 - A),   Spre = C + T,   T = max(0, p * g * Spre - E),  g = (V + I) / V.
 * Each SAFE's cap-vs-round choice depends on the solution, so we re-solve until the choices are stable.
 */
function solvePricedRound(S0: number, E: number, V: number, I: number, p: number, safes: SafeEvent[], ev: PricedEvent) {
  const g = (V + I) / V;
  let useCap = safes.map((sf) => sf.cap != null && safeConversionRatio(sf, V) < 1 - sf.discount);

  for (let iter = 0; iter < 20; iter++) {
    const A = safes.reduce((a, sf, i) => a + (useCap[i] ? sf.amount / sf.cap! : 0), 0);
    const D = safes.reduce((a, sf, i) => a + (useCap[i] ? 0 : sf.amount / (V * (1 - sf.discount))), 0);
    if (A + D >= 1) {
      throw new ScenarioError(
        `${ev.label}: the SAFEs converting here would own 100% or more of the company. Raise the pre-money or the SAFE caps.`,
        ev.id,
      );
    }

    let Spre = S0 / (1 - A - D);
    let topUp = 0;
    if (p > 0 && p * g * Spre > E) {
      const denom = 1 - D / (1 - A) - p * g;
      const numer = S0 / (1 - A) - E;
      if (denom <= 0 || numer <= 0) {
        throw new ScenarioError(
          `${ev.label}: the option pool target plus SAFE conversions leave nothing for existing holders. Lower the pool target.`,
          ev.id,
        );
      }
      Spre = numer / denom;
      topUp = p * g * Spre - E;
    }

    const C = Spre - topUp;
    const P = V / Spre;
    const capShares = safes.map((sf) => (sf.cap != null ? (sf.amount * C) / sf.cap : 0));
    const roundShares = safes.map((sf) => sf.amount / (P * (1 - sf.discount)));
    const nextUseCap = safes.map((_, i) => capShares[i] > roundShares[i]);

    if (nextUseCap.every((v, i) => v === useCap[i])) {
      return { Spre, topUp, safeShares: safes.map((_, i) => (useCap[i] ? capShares[i] : roundShares[i])) };
    }
    useCap = nextUseCap;
  }
  throw new ScenarioError(`${ev.label}: couldn't settle how the SAFEs convert. Try adjusting the caps or discounts.`, ev.id);
}

function build(s: Scenario, stages: Stage[]) {
  if (s.founders.length === 0) throw new ScenarioError('Add at least one founder.');
  for (const f of s.founders) {
    if (!(f.shares > 0)) throw new ScenarioError(`${f.name || 'Founder'} needs a positive number of shares.`);
  }
  const p0 = s.initialPoolPct;
  if (!(p0 >= 0 && p0 < 1)) throw new ScenarioError('Initial option pool must be between 0% and 99%.');

  const holders: Holder[] = s.founders.map((f) => ({
    id: f.id,
    name: f.name || 'Founder',
    cls: 'common',
    shares: f.shares,
    invested: 0,
    liqPref: 0,
    participating: false,
    seniority: -1,
  }));
  const founderShares = sumShares(holders);
  const pool: Holder = {
    id: POOL_ID,
    name: 'Option pool',
    cls: 'pool',
    shares: (founderShares * p0) / (1 - p0),
    invested: 0,
    liqPref: 0,
    participating: false,
    seniority: -1,
  };
  holders.push(pool);

  stages.push({
    id: 'founding',
    label: 'Founding',
    kind: 'founding',
    holders: clone(holders),
    totalShares: sumShares(holders),
    pricePerShare: null,
    preMoney: null,
    postMoney: null,
    raised: 0,
    pendingSafes: [],
    poolTopUp: 0,
  });

  let pending: SafeEvent[] = [];

  s.events.forEach((ev, idx) => {
    if (ev.kind === 'safe') {
      validateSafe(ev);
      pending = [...pending, ev];
      stages.push({
        id: ev.id,
        label: ev.label,
        kind: 'safe',
        holders: clone(holders),
        totalShares: sumShares(holders),
        pricePerShare: null,
        preMoney: null,
        postMoney: ev.cap,
        raised: ev.amount,
        pendingSafes: [...pending],
        poolTopUp: 0,
      });
      return;
    }

    validatePriced(ev);
    const V = ev.preMoney;
    const I = ev.amount;
    const p = ev.poolTargetPct;
    const S0 = sumShares(holders);
    const E = pool.shares;

    const { Spre, topUp, safeShares } = solvePricedRound(S0, E, V, I, p, pending, ev);
    const price = V / Spre;
    pool.shares += topUp;

    pending.forEach((sf, i) => {
      holders.push({
        id: sf.id,
        name: `${sf.investor || 'SAFE investor'} (SAFE)`,
        cls: 'preferred',
        shares: safeShares[i],
        invested: sf.amount,
        liqPref: sf.amount * ev.liqPrefMultiple,
        participating: ev.participating,
        seniority: idx,
      });
    });

    holders.push({
      id: ev.id,
      name: ev.investor || `${ev.label} investors`,
      cls: 'preferred',
      shares: I / price,
      invested: I,
      liqPref: I * ev.liqPrefMultiple,
      participating: ev.participating,
      seniority: idx,
    });

    stages.push({
      id: ev.id,
      label: ev.label,
      kind: 'priced',
      holders: clone(holders),
      totalShares: sumShares(holders),
      pricePerShare: price,
      preMoney: V,
      postMoney: V + I,
      raised: I,
      pendingSafes: [],
      poolTopUp: topUp,
    });
    pending = [];
  });
}
