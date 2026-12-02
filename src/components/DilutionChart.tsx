import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Stage } from '../engine/types';
import { Term } from '../ui/glossary';
import type { ChartTheme, Series } from '../ui/theme';

interface Props {
  stages: Stage[];
  series: Series;
  theme: ChartTheme;
}

export function DilutionChart({ stages, series, theme }: Props) {
  const data = stages.map((st) => {
    const row: Record<string, number | string> = { stage: st.label };
    for (const h of st.holders) {
      const s = series.byId.get(h.id);
      if (!s) continue;
      row[s.key] = ((row[s.key] as number) ?? 0) + (h.shares / st.totalShares) * 100;
    }
    return row;
  });
  const present = series.keys.filter((k) => data.some((d) => d[k.key] != null));
  const founderIds = new Set(stages[0]?.holders.filter((h) => h.cls === 'common').map((h) => h.id));
  const founderTotal = (st: Stage) => st.holders.filter((h) => founderIds.has(h.id)).reduce((a, h) => a + h.shares, 0) / st.totalShares;
  const first = stages[0];
  const last = stages[stages.length - 1];

  return (
    <div>
      <p className="lede">
        <Term k="dilution">Dilution</Term> in one picture: founders went from <strong>{(founderTotal(first) * 100).toFixed(1)}%</strong> to{' '}
        <strong>{(founderTotal(last) * 100).toFixed(1)}%</strong> of the company. Their share count never changed. New shares were issued
        around them.
      </p>
      <div className="chart-box" style={{ height: 380 }}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={theme.grid} />
            <XAxis dataKey="stage" tick={{ fill: theme.text2, fontSize: 12 }} axisLine={{ stroke: theme.axis }} tickLine={false} />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickFormatter={(v) => `${v}%`}
              tick={{ fill: theme.text2, fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={44}
            />
            <Tooltip
              cursor={{ fill: theme.dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)' }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="tooltip">
                    <div className="tooltip-title">{label}</div>
                    {[...payload].reverse().map((p) => (
                      <div key={String(p.dataKey)} className="tooltip-row">
                        <span className="swatch" style={{ background: p.color }} />
                        <span>{p.name}</span>
                        <span className="num">{Number(p.value).toFixed(1)}%</span>
                      </div>
                    ))}
                  </div>
                ) : null
              }
            />
            <Legend
              wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
              iconType="square"
              iconSize={10}
              formatter={(value) => <span style={{ color: theme.text2 }}>{value}</span>}
            />
            {present.map((k) => (
              <Bar
                key={k.key}
                dataKey={k.key}
                name={k.name}
                stackId="own"
                fill={theme.series[k.slot]}
                stroke={theme.surface}
                strokeWidth={2}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
