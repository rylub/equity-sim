import { useEffect, useState, type ReactNode } from 'react';
import { fmtMoney, fmtPct, fmtPrice, fmtShares } from '../engine/format';
import type { Stage } from '../engine/types';
import { Term } from '../ui/glossary';
import type { ChartTheme, Series } from '../ui/theme';

interface Props {
  stages: Stage[];
  series: Series;
  theme: ChartTheme;
}

export function CapTableView({ stages, series, theme }: Props) {
  const [idx, setIdx] = useState(stages.length - 1);
  useEffect(() => setIdx((i) => Math.min(i, stages.length - 1)), [stages.length]);
  const stage = stages[Math.min(idx, stages.length - 1)];
  const prev = idx > 0 ? stages[idx - 1] : null;
  const prevPct = (id: string) => {
    const h = prev?.holders.find((x) => x.id === id);
    return h ? h.shares / prev!.totalShares : null;
  };

  return (
    <div>
      <div className="pills" role="tablist" aria-label="Stage">
        {stages.map((s, i) => (
          <button key={s.id} role="tab" aria-selected={i === idx} className={`pill ${i === idx ? 'active' : ''}`} onClick={() => setIdx(i)}>
            {s.label}
          </button>
        ))}
      </div>

      <div className="tiles">
        {stage.kind === 'priced' ? (
          <>
            <Tile label={<Term k="preMoney">Pre-money</Term>} value={fmtMoney(stage.preMoney!)} />
            <Tile label="Raised" value={fmtMoney(stage.raised)} />
            <Tile label={<Term k="postMoney">Post-money</Term>} value={fmtMoney(stage.postMoney!)} />
            <Tile label={<Term k="pricePerShare">Price / share</Term>} value={fmtPrice(stage.pricePerShare!)} />
          </>
        ) : stage.kind === 'safe' ? (
          <>
            <Tile label="Raised on SAFE" value={fmtMoney(stage.raised)} />
            <Tile label={<Term k="cap">Cap</Term>} value={stage.postMoney ? fmtMoney(stage.postMoney) : 'Uncapped'} />
            <Tile label="Shares issued" value="None yet" />
          </>
        ) : (
          <>
            <Tile label={<Term k="fullyDiluted">Fully diluted shares</Term>} value={fmtShares(stage.totalShares)} />
            <Tile label="Founders" value={String(stage.holders.filter((h) => h.cls === 'common').length)} />
          </>
        )}
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Holder</th>
              <th className="num">Shares</th>
              <th className="num">Ownership</th>
              <th className="num">Change</th>
            </tr>
          </thead>
          <tbody>
            {stage.holders.map((h) => {
              const pct = h.shares / stage.totalShares;
              const before = prevPct(h.id);
              const delta = before == null ? null : pct - before;
              const slot = series.byId.get(h.id)?.slot ?? 7;
              return (
                <tr key={h.id}>
                  <td>
                    <span className="swatch" style={{ background: theme.series[slot] }} />
                    {h.name}
                    {h.cls === 'preferred' && <span className="tag">preferred</span>}
                  </td>
                  <td className="num">{fmtShares(h.shares)}</td>
                  <td className="num">
                    <span className="bar-cell">
                      <span className="mini-bar" style={{ width: `${pct * 100}%`, background: theme.series[slot] }} />
                    </span>
                    {fmtPct(pct, 2)}
                  </td>
                  <td className={`num ${delta != null && delta < -1e-9 ? 'neg' : ''}`}>
                    {delta == null ? <span className="tag new">new</span> : Math.abs(delta) < 1e-9 ? '—' : `${delta > 0 ? '+' : ''}${(delta * 100).toFixed(2)} pts`}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td>Total</td>
              <td className="num">{fmtShares(stage.totalShares)}</td>
              <td className="num">100%</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      {stage.pendingSafes.length > 0 && (
        <p className="note">
          <strong>Unconverted SAFEs:</strong>{' '}
          {stage.pendingSafes.map((s) => `${s.investor} ${fmtMoney(s.amount)}${s.cap ? ` @ ${fmtMoney(s.cap)} cap` : ''}`).join(', ')}. They
          become shares at the next priced round. A post-money SAFE will own about amount ÷ cap of the company then.
        </p>
      )}
      {stage.kind === 'priced' && stage.poolTopUp > 0 && (
        <p className="note">
          The <Term k="optionPool">option pool</Term> grew by {fmtShares(stage.poolTopUp)} shares before the new money came in, so existing
          holders (not the new investor) paid for it.
        </p>
      )}
    </div>
  );
}

function Tile({ label, value }: { label: ReactNode; value: string }) {
  return (
    <div className="tile">
      <div className="tile-label">{label}</div>
      <div className="tile-value">{value}</div>
    </div>
  );
}
