import { useMemo } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtMoney, fmtPct } from '../engine/format';
import type { Seniority, Stage } from '../engine/types';
import { holdersAtExit, logSpace, payoutCurve, runWaterfall } from '../engine/waterfall';
import { Term } from '../ui/glossary';
import type { ChartTheme, Series } from '../ui/theme';
import { MoneyField } from './fields';

interface Props {
  stage: Stage;
  seniority: Seniority;
  onSeniority: (s: Seniority) => void;
  exitValue: number | undefined;
  onExitValue: (v: number) => void;
  series: Series;
  theme: ChartTheme;
}

const MIN_EXIT = 1e6;
const MAX_EXIT = 1e10;
const Y_FLOOR = 1e4;
const toSlider = (v: number) => (Math.log10(v) - 6) / 4;
const fromSlider = (t: number) => {
  const raw = 10 ** (6 + t * 4);
  const mag = 10 ** Math.floor(Math.log10(raw) - 1);
  return Math.round(raw / mag) * mag; // two significant figures
};

export function ExitView({ stage, seniority, onSeniority, exitValue, onExitValue: setExit, series, theme }: Props) {
  const holders = useMemo(() => holdersAtExit(stage), [stage]);
  const exit = exitValue ?? Math.max(MIN_EXIT, (stage.postMoney ?? 20_000_000) * 2);
  const result = useMemo(() => runWaterfall(holders, exit, seniority), [holders, exit, seniority]);

  const founders = result.payouts.filter((p) => p.cls === 'common');
  const founderTotal = founders.reduce((a, p) => a + p.total, 0);
  const totalShares = holders.reduce((a, h) => a + h.shares, 0);
  const founderPct = founders.reduce((a, p) => a + p.shares, 0) / totalShares;
  const prefShortfall = founderPct * exit - founderTotal;

  const curve = useMemo(() => {
    const pts = payoutCurve(holders, seniority, logSpace(MIN_EXIT, MAX_EXIT, 81));
    return pts.map(({ exit: x, byId }) => {
      const raw: Record<string, number> = {};
      for (const [id, v] of Object.entries(byId)) {
        const s = series.byId.get(id);
        if (s) raw[s.key] = (raw[s.key] ?? 0) + v;
      }
      // Log axis can't show $0: plot a clamped value, keep the real one for the tooltip.
      const row: Record<string, number> = { exit: x };
      for (const [k, v] of Object.entries(raw)) {
        row[k] = Math.max(Y_FLOOR, v);
        row[`raw:${k}`] = v;
      }
      return row;
    });
  }, [holders, seniority, series]);
  const curveKeys = series.keys.filter((k) => curve[0]?.[k.key] != null);

  return (
    <div>
      <div className="exit-controls">
        <div className="exit-slider">
          <label htmlFor="exit-range" className="field-label">
            Sale price (what an acquirer pays for the company)
          </label>
          <input
            id="exit-range"
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={toSlider(Math.min(Math.max(exit, MIN_EXIT), MAX_EXIT))}
            onChange={(e) => setExit(fromSlider(Number(e.target.value)))}
          />
          <div className="range-ticks">
            <span>$1M</span>
            <span>$10M</span>
            <span>$100M</span>
            <span>$1B</span>
            <span>$10B</span>
          </div>
        </div>
        <MoneyField label="Exit value" value={exit} onChange={(v) => v != null && v > 0 && setExit(v)} />
        <label className="field">
          <span className="field-label">
            <Term k="seniority" />
          </span>
          <span className="input-wrap">
            <select value={seniority} onChange={(e) => onSeniority(e.target.value as Seniority)}>
              <option value="pari-passu">Pari passu (equal)</option>
              <option value="stacked">Stacked (latest first)</option>
            </select>
          </span>
        </label>
      </div>

      <div className="tiles">
        <div className="tile hero">
          <div className="tile-label">Founders take home</div>
          <div className="tile-value">{fmtMoney(founderTotal)}</div>
          <div className="tile-sub">{fmtPct(founderTotal / exit)} of the sale, owning {fmtPct(founderPct)}</div>
        </div>
        <div className="tile">
          <div className="tile-label">
            <Term k="liqPref">Preference stack</Term>
          </div>
          <div className="tile-value">{fmtMoney(result.totalPrefs)}</div>
          <div className="tile-sub">paid before common if investors don't convert</div>
        </div>
        <div className="tile">
          <div className="tile-label">Cost of preferences to founders</div>
          <div className="tile-value">{prefShortfall > 1 ? fmtMoney(prefShortfall) : '$0'}</div>
          <div className="tile-sub">vs. a simple split by ownership</div>
        </div>
      </div>

      <h3>
        Who gets what (<Term k="waterfall">the waterfall</Term>)
      </h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Holder</th>
              <th className="num">Invested</th>
              <th>Decision</th>
              <th className="num">Payout</th>
              <th className="num">Share of sale</th>
              <th className="num">
                <Term k="moic">MOIC</Term>
              </th>
            </tr>
          </thead>
          <tbody>
            {result.payouts.map((p) => {
              const slot = series.byId.get(p.id)?.slot ?? 7;
              return (
                <tr key={p.id}>
                  <td>
                    <span className="swatch" style={{ background: theme.series[slot] }} />
                    {p.name}
                  </td>
                  <td className="num">{p.invested ? fmtMoney(p.invested) : '—'}</td>
                  <td>
                    {p.cls !== 'preferred' ? (
                      <span className="muted">Common</span>
                    ) : p.participating ? (
                      <span className="tag warn">Pref + participates</span>
                    ) : p.converted ? (
                      <span className="tag">Converted to common</span>
                    ) : (
                      <span className="tag warn">Takes {fmtMoney(p.liqPref)} pref</span>
                    )}
                  </td>
                  <td className="num">
                    <strong>{fmtMoney(p.total)}</strong>
                  </td>
                  <td className="num">
                    <span className="bar-cell">
                      <span className="mini-bar" style={{ width: `${(p.total / exit) * 100}%`, background: theme.series[slot] }} />
                    </span>
                    {fmtPct(p.total / exit)}
                  </td>
                  <td className="num">{p.invested ? `${(p.total / p.invested).toFixed(2)}x` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {holders.some((h) => h.estimated) && (
        <p className="note">Unconverted SAFEs are estimated as converting at their cap, with a 1x non-participating preference.</p>
      )}

      <h3>Payout at every possible exit</h3>
      <p className="muted small">
        Flat stretches and kinks are preferences at work: below the stack investors take almost everything, then each investor{' '}
        <Term k="conversion">converts</Term> once their percentage is worth more. Hover to read values.
      </p>
      <div className="chart-box" style={{ height: 360 }}>
        <ResponsiveContainer>
          <LineChart data={curve} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
            <CartesianGrid stroke={theme.grid} vertical={false} />
            <XAxis
              dataKey="exit"
              type="number"
              scale="log"
              domain={[MIN_EXIT, MAX_EXIT]}
              ticks={[1e6, 1e7, 1e8, 1e9, 1e10]}
              tickFormatter={(v) => fmtMoney(v, 0)}
              tick={{ fill: theme.text2, fontSize: 12 }}
              axisLine={{ stroke: theme.axis }}
              tickLine={false}
            />
            <YAxis
              scale="log"
              domain={[Y_FLOOR, MAX_EXIT]}
              ticks={[1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10]}
              tickFormatter={(v) => fmtMoney(v, 0)}
              tick={{ fill: theme.text2, fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={56}
            />
            <ReferenceLine x={Math.min(Math.max(exit, MIN_EXIT), MAX_EXIT)} stroke={theme.text2} strokeDasharray="3 3" />
            <Tooltip
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="tooltip">
                    <div className="tooltip-title">Exit at {fmtMoney(Number(label))}</div>
                    {[...payload]
                      .map((p) => ({ p, v: Number(p.payload[`raw:${String(p.dataKey)}`] ?? p.value) }))
                      .sort((a, b) => b.v - a.v)
                      .map(({ p, v }) => (
                        <div key={String(p.dataKey)} className="tooltip-row">
                          <span className="swatch" style={{ background: p.color }} />
                          <span>{p.name}</span>
                          <span className="num">{fmtMoney(v)}</span>
                        </div>
                      ))}
                  </div>
                ) : null
              }
            />
            <Legend
              wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
              iconType="plainline"
              formatter={(value) => <span style={{ color: theme.text2 }}>{value}</span>}
            />
            {curveKeys.map((k) => (
              <Line
                key={k.key}
                dataKey={k.key}
                name={k.name}
                stroke={theme.series[k.slot]}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, stroke: theme.surface, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="muted small">Log scales on both axes. Payouts below $10K are clipped to the bottom edge.</p>
    </div>
  );
}
