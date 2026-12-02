import type { PricedEvent, RoundEvent, SafeEvent, Scenario } from '../engine/types';
import { uid } from '../state/presets';
import { Term } from '../ui/glossary';
import { fmtPct } from '../engine/format';
import { MoneyField, PctField, TextField } from './fields';

interface Props {
  scenario: Scenario;
  onChange: (s: Scenario) => void;
  errorEventId: string | null;
}

export function ScenarioEditor({ scenario, onChange, errorEventId }: Props) {
  const set = (patch: Partial<Scenario>) => onChange({ ...scenario, ...patch });
  const setEvent = (id: string, patch: Partial<SafeEvent> | Partial<PricedEvent>) =>
    set({ events: scenario.events.map((e) => (e.id === id ? ({ ...e, ...patch } as RoundEvent) : e)) });
  const move = (i: number, d: -1 | 1) => {
    const events = [...scenario.events];
    [events[i], events[i + d]] = [events[i + d], events[i]];
    set({ events });
  };
  const founderTotal = scenario.founders.reduce((a, f) => a + f.shares, 0);
  const pricedCount =scenario.events.filter((e) => e.kind === 'priced').length;
  const nextLabel = ['Seed', 'Series A', 'Series B', 'Series C', 'Series D'][pricedCount] ?? `Round ${pricedCount + 1}`;

  return (
    <div className="editor-inner">
      <section className="card">
        <h2>Founders</h2>
        {/* A visual grid, not an ARIA table: every input and button carries its own label. */}
        <div className="founder-grid">
          <div className="founder-row founder-head" aria-hidden="true">
            <span>Name</span>
            <span>Shares</span>
            <span className="num">Owns</span>
            <span />
          </div>
          {scenario.founders.map((f, i) => {
            const fd = founderTotal / (1 - Math.min(Math.max(scenario.initialPoolPct, 0), 0.99));
            return (
              <div className="founder-row" key={f.id}>
                <span className="input-wrap">
                  <input
                    aria-label={`Founder ${i + 1} name`}
                    value={f.name}
                    onChange={(e) => set({ founders: scenario.founders.map((x) => (x.id === f.id ? { ...x, name: e.target.value } : x)) })}
                  />
                </span>
                <span className="input-wrap">
                  <input
                    aria-label={`${f.name || `Founder ${i + 1}`} shares`}
                    type="number"
                    min={0}
                    step={100_000}
                    value={Math.round(f.shares)}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (Number.isFinite(n))
                        set({ founders: scenario.founders.map((x) => (x.id === f.id ? { ...x, shares: Math.max(0, n) } : x)) });
                    }}
                  />
                </span>
                <span className="num muted" aria-label={`owns ${fd > 0 ? fmtPct(f.shares / fd) : 'nothing'} at founding`}>
                  {fd > 0 ? fmtPct(f.shares / fd) : '—'}
                </span>
                <button
                  className="icon-btn"
                  aria-label={`Remove ${f.name || `founder ${i + 1}`}`}
                  disabled={scenario.founders.length === 1}
                  onClick={() => set({ founders: scenario.founders.filter((x) => x.id !== f.id) })}
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
        <button
          className="ghost-btn"
          onClick={() =>
            set({ founders: [...scenario.founders, { id: uid(), name: `Founder ${scenario.founders.length + 1}`, shares: 2_000_000 }] })
          }
        >
          + Add founder
        </button>
        <PctField
          label={<Term k="optionPool">Initial option pool</Term>}
          value={scenario.initialPoolPct}
          onChange={(initialPoolPct) => set({ initialPoolPct })}
          hint="Share of the company reserved for employees at founding."
        />
      </section>

      <h2 className="section-title">Funding rounds</h2>
      {scenario.events.length === 0 && <p className="muted">No rounds yet. Add a SAFE or a priced round.</p>}

      {scenario.events.map((ev, i) => (
        <section key={ev.id} className={`card round ${ev.kind} ${errorEventId === ev.id ? 'has-error' : ''}`}>
          <header className="round-head">
            <span className={`badge ${ev.kind}`}>{ev.kind === 'safe' ? 'SAFE' : 'Priced'}</span>
            <input
              className="round-title"
              aria-label="Round name"
              value={ev.label}
              onChange={(e) => setEvent(ev.id, { label: e.target.value })}
            />
            <div className="round-actions">
              <button className="icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                ↑
              </button>
              <button className="icon-btn" aria-label="Move down" disabled={i === scenario.events.length - 1} onClick={() => move(i, 1)}>
                ↓
              </button>
              <button className="icon-btn" aria-label={`Delete ${ev.label}`} onClick={() => set({ events: scenario.events.filter((x) => x.id !== ev.id) })}>
                ✕
              </button>
            </div>
          </header>

          <div className="grid2">
            <TextField label="Investor" value={ev.investor} onChange={(investor) => setEvent(ev.id, { investor })} />
            <MoneyField label="Investment" value={ev.amount} onChange={(amount) => setEvent(ev.id, { amount: amount ?? 0 })} />

            {ev.kind === 'safe' ? (
              <>
                <MoneyField
                  label={<Term k="cap">Post-money cap</Term>}
                  value={ev.cap}
                  allowEmpty
                  onChange={(cap) => setEvent(ev.id, { cap })}
                />
                <PctField label={<Term k="discount">Discount</Term>} value={ev.discount} onChange={(discount) => setEvent(ev.id, { discount })} />
              </>
            ) : (
              <>
                <MoneyField label={<Term k="preMoney">Pre-money</Term>} value={ev.preMoney} onChange={(preMoney) => setEvent(ev.id, { preMoney: preMoney ?? 0 })} />
                <PctField
                  label={<Term k="optionPool">Pool target (post)</Term>}
                  value={ev.poolTargetPct}
                  onChange={(poolTargetPct) => setEvent(ev.id, { poolTargetPct })}
                />
                <label className="field">
                  <span className="field-label">
                    <Term k="liqPref">Liq. preference</Term>
                  </span>
                  <span className="input-wrap">
                    <select value={ev.liqPrefMultiple} onChange={(e) => setEvent(ev.id, { liqPrefMultiple: Number(e.target.value) })}>
                      {[1, 1.5, 2, 3].map((m) => (
                        <option key={m} value={m}>
                          {m}x
                        </option>
                      ))}
                    </select>
                  </span>
                </label>
                <label className="field checkbox">
                  <input type="checkbox" checked={ev.participating} onChange={(e) => setEvent(ev.id, { participating: e.target.checked })} />
                  <span>
                    <Term k="participating">Participating</Term>
                  </span>
                </label>
              </>
            )}
          </div>
        </section>
      ))}

      <div className="add-row">
        <button
          className="ghost-btn"
          onClick={() =>
            set({
              events: [
                ...scenario.events,
                { id: uid(), kind: 'safe', label: 'SAFE', investor: 'Angel investor', amount: 250_000, cap: 8_000_000, discount: 0 },
              ],
            })
          }
        >
          + Add SAFE
        </button>
        <button
          className="primary-btn"
          onClick={() => {
            const lastPost = [...scenario.events].reverse().find((e): e is PricedEvent => e.kind === 'priced');
            const preMoney = lastPost ? (lastPost.preMoney + lastPost.amount) * 3 : 10_000_000;
            set({
              events: [
                ...scenario.events,
                {
                  id: uid(),
                  kind: 'priced',
                  label: nextLabel,
                  investor: `${nextLabel} lead`,
                  amount: Math.round(preMoney / 4 / 100_000) * 100_000,
                  preMoney,
                  poolTargetPct: 0.1,
                  liqPrefMultiple: 1,
                  participating: false,
                },
              ],
            });
          }}
        >
          + Add priced round
        </button>
      </div>
    </div>
  );
}
