export type HolderClass = 'common' | 'pool' | 'preferred';

export interface Founder {
  id: string;
  name: string;
  shares: number;
}

/** A post-money SAFE. Converts at the next priced round. */
export interface SafeEvent {
  id: string;
  kind: 'safe';
  label: string;
  investor: string;
  amount: number;
  /** Post-money valuation cap in dollars, or null for an uncapped SAFE. */
  cap: number | null;
  /** Discount to the round price, 0..1 (0 = no discount). */
  discount: number;
}

/** A priced equity round (Seed, Series A, ...) issuing preferred stock. */
export interface PricedEvent {
  id: string;
  kind: 'priced';
  label: string;
  investor: string;
  amount: number;
  preMoney: number;
  /** Target size of the option pool as a fraction of post-money fully diluted (0..1). */
  poolTargetPct: number;
  liqPrefMultiple: number;
  participating: boolean;
}

export type RoundEvent = SafeEvent | PricedEvent;

/** pari-passu: all preferred share pro rata. stacked: latest round is paid first. */
export type Seniority = 'pari-passu' | 'stacked';

export interface Scenario {
  founders: Founder[];
  /** Option pool created at founding, as a fraction of fully diluted (0..1). */
  initialPoolPct: number;
  events: RoundEvent[];
  seniority: Seniority;
  /** Sale price shown on the Exit tab. Saved so share links reproduce the same view. */
  exitValue?: number;
}

export interface Holder {
  id: string;
  name: string;
  cls: HolderClass;
  shares: number;
  invested: number;
  /** Dollar amount of liquidation preference (invested x multiple). */
  liqPref: number;
  participating: boolean;
  /** Higher = more senior under a stacked preference. */
  seniority: number;
  /** True for SAFEs that have not converted yet and are estimated at their cap. */
  estimated?: boolean;
}

export interface Stage {
  id: string;
  label: string;
  kind: 'founding' | 'safe' | 'priced';
  holders: Holder[];
  totalShares: number;
  pricePerShare: number | null;
  preMoney: number | null;
  postMoney: number | null;
  raised: number;
  /** SAFEs signed but not yet converted as of this stage. */
  pendingSafes: SafeEvent[];
  poolTopUp: number;
}
