import { useEffect, useMemo, useState } from 'react';
import { CapTableView } from './components/CapTableView';
import { DilutionChart } from './components/DilutionChart';
import { ExitView } from './components/ExitView';
import { LearnView } from './components/LearnView';
import { ScenarioEditor } from './components/ScenarioEditor';
import { computeStages } from './engine/capTable';
import type { Scenario } from './engine/types';
import { loadInitialScenario, saveScenario } from './state/persist';
import { PRESETS } from './state/presets';
import { buildSeries, setThemePref, useChartTheme, useThemePref, type ThemePref } from './ui/theme';

type Tab = 'table' | 'dilution' | 'exit' | 'learn';
const TABS: { id: Tab; label: string }[] = [
  { id: 'table', label: 'Cap table' },
  { id: 'dilution', label: 'Dilution' },
  { id: 'exit', label: 'Exit payouts' },
  { id: 'learn', label: 'Learn' },
];

export default function App() {
  const [scenario, setScenario] = useState<Scenario>(loadInitialScenario);
  const [tab, setTab] = useState<Tab>('table');
  const [copied, setCopied] = useState(false);
  const theme = useChartTheme();
  const themePref = useThemePref();

  useEffect(() => saveScenario(scenario), [scenario]);

  const { stages, error } = useMemo(() => computeStages(scenario), [scenario]);
  const series = useMemo(() => buildSeries(scenario), [scenario]);
  const lastStage = stages[stages.length - 1];

  const copyLink = async () => {
    await navigator.clipboard.writeText(location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>Equity Sim</h1>
          <p className="tagline">Model funding rounds and see what everyone's equity is actually worth at exit.</p>
        </div>
        <div className="topbar-actions">
          <select
            aria-label="Load an example scenario"
            value=""
            onChange={(e) => {
              const p = PRESETS[Number(e.target.value)];
              if (p) setScenario(p.build());
            }}
          >
            <option value="" disabled>
              Load an example…
            </option>
            {PRESETS.map((p, i) => (
              <option key={p.name} value={i} title={p.description}>
                {p.name}
              </option>
            ))}
          </select>
          <button className="ghost-btn" onClick={copyLink}>
            {copied ? 'Link copied ✓' : 'Copy share link'}
          </button>
          <select aria-label="Color theme" value={themePref} onChange={(e) => setThemePref(e.target.value as ThemePref)}>
            <option value="system">System theme</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </div>
      </header>

      <main className="layout">
        <aside className="editor" aria-label="Scenario">
          <ScenarioEditor scenario={scenario} onChange={setScenario} errorEventId={error?.eventId ?? null} />
        </aside>

        <section className="results" aria-label="Results">
          <nav
            className="tabs"
            role="tablist"
            aria-label="Results views"
            onKeyDown={(e) => {
              // Use the focused tab, not React state, so fast key presses can't act on a stale value.
              const focusedId = (e.target as HTMLElement).id.replace(/^tab-/, '');
              const i = Math.max(0, TABS.findIndex((t) => t.id === focusedId));
              const next =
                e.key === 'ArrowRight' ? (i + 1) % TABS.length
                : e.key === 'ArrowLeft' ? (i - 1 + TABS.length) % TABS.length
                : e.key === 'Home' ? 0
                : e.key === 'End' ? TABS.length - 1
                : null;
              if (next == null) return;
              e.preventDefault();
              setTab(TABS[next].id);
              document.getElementById(`tab-${TABS[next].id}`)?.focus();
            }}
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                id={`tab-${t.id}`}
                role="tab"
                aria-selected={tab === t.id}
                aria-controls="tab-panel"
                tabIndex={tab === t.id ? 0 : -1}
                className={`tab ${tab === t.id ? 'active' : ''}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </nav>

          {error && (
            <div className="alert" role="alert">
              <strong>Can't model this yet:</strong> {error.message}
              {stages.length > 0 && <span className="muted"> Showing results up to the last valid round.</span>}
            </div>
          )}

          <div className="tab-body" id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {stages.length === 0 ? (
              <p className="muted">Fix the founder details to see results.</p>
            ) : tab === 'table' ? (
              <CapTableView stages={stages} series={series} theme={theme} />
            ) : tab === 'dilution' ? (
              <DilutionChart stages={stages} series={series} theme={theme} />
            ) : tab === 'exit' ? (
              <ExitView
                stage={lastStage}
                seniority={scenario.seniority}
                onSeniority={(seniority) => setScenario({ ...scenario, seniority })}
                exitValue={scenario.exitValue}
                onExitValue={(exitValue) => setScenario((s) => ({ ...s, exitValue }))}
                series={series}
                theme={theme}
              />
            ) : (
              <LearnView />
            )}
          </div>
        </section>
      </main>

      <footer className="footer">Educational tool with simplified assumptions (see Learn). Not legal or investment advice.</footer>
    </div>
  );
}
