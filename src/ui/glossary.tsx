import type { ReactNode } from 'react';

export const GLOSSARY = {
  preMoney: {
    term: 'Pre-money valuation',
    text: 'What investors say the company is worth right before their money goes in. It sets the price per share.',
  },
  postMoney: {
    term: 'Post-money valuation',
    text: 'Pre-money plus the new investment. New investors own investment ÷ post-money.',
  },
  safe: {
    term: 'SAFE',
    text: 'Simple Agreement for Future Equity. Money now, shares later: it converts into stock at the next priced round, usually at a better price than new investors pay.',
  },
  cap: {
    term: 'Valuation cap',
    text: 'The most a SAFE will convert at. With a post-money SAFE, $500K on a $5M cap buys roughly 10% of the company before the next round.',
  },
  discount: {
    term: 'Discount',
    text: 'A SAFE alternative to a cap: convert at, say, 20% below the next round\'s price. When both exist, the investor gets whichever is better.',
  },
  pricePerShare: {
    term: 'Price per share',
    text: 'Pre-money valuation ÷ fully diluted shares before the round (including any pool top-up and converting SAFEs).',
  },
  fullyDiluted: {
    term: 'Fully diluted',
    text: 'Counts every share that exists or could exist: issued stock, the whole option pool, and converted SAFEs.',
  },
  optionPool: {
    term: 'Option pool',
    text: 'Shares set aside for future employees. Investors usually require it be topped up before their round, so the dilution falls on existing holders (the "option pool shuffle").',
  },
  dilution: {
    term: 'Dilution',
    text: 'Your share count stays the same but new shares are issued, so your percentage goes down. Fine if the company is worth more.',
  },
  liqPref: {
    term: 'Liquidation preference',
    text: 'Investors get their money back (times the multiple) before common holders see a dollar. 1x is standard; 2x+ is investor-friendly.',
  },
  participating: {
    term: 'Participating preferred',
    text: 'The "double dip": take the preference AND share in what\'s left. Non-participating investors must choose one: the preference or converting to common.',
  },
  seniority: {
    term: 'Seniority',
    text: 'Who gets paid first. Pari passu: all preferred share equally. Stacked: the latest round is paid in full before earlier rounds.',
  },
  conversion: {
    term: 'Converting to common',
    text: 'A non-participating investor gives up the preference to take their ownership % of the exit. They do this once that\'s worth more.',
  },
  moic: {
    term: 'MOIC',
    text: 'Multiple on invested capital: payout ÷ amount invested. 3.0x means $3 back for every $1 in.',
  },
  waterfall: {
    term: 'Exit waterfall',
    text: 'The order money flows in a sale: preferences first (by seniority), then everything left is split by ownership.',
  },
} as const;

export type GlossaryKey = keyof typeof GLOSSARY;

/** Inline term with a hover/focus definition. */
export function Term({ k, children }: { k: GlossaryKey; children?: ReactNode }) {
  const g = GLOSSARY[k];
  return (
    <span className="term" tabIndex={0} aria-label={`${g.term}: ${g.text}`}>
      {children ?? g.term}
      <span className="term-tip" role="tooltip">
        <strong>{g.term}.</strong> {g.text}
      </span>
    </span>
  );
}
