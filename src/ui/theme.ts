import { useSyncExternalStore } from 'react';
import type { Scenario } from '../engine/types';
import { POOL_ID } from '../engine/capTable';

// Validated categorical palette (fixed order, never cycled). Dark mode is its own selected steps.
const SERIES_LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const SERIES_DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

const query = '(prefers-color-scheme: dark)';
const THEME_KEY = 'equity-sim:theme';

export type ThemePref = 'system' | 'light' | 'dark';

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

let pref: ThemePref = readPref();
const listeners = new Set<() => void>();

function applyPref() {
  if (pref === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = pref;
}
applyPref();

export function setThemePref(next: ThemePref) {
  pref = next;
  try {
    if (next === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, next);
  } catch {
    /* storage unavailable */
  }
  applyPref();
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  const mq = matchMedia(query);
  mq.addEventListener('change', cb);
  listeners.add(cb);
  return () => {
    mq.removeEventListener('change', cb);
    listeners.delete(cb);
  };
};

export const useThemePref = () => useSyncExternalStore(subscribe, () => pref);

export function useChartTheme() {
  const dark = useSyncExternalStore(subscribe, () => pref === 'dark' || (pref === 'system' && matchMedia(query).matches));
  return dark
    ? { dark, series: SERIES_DARK, surface: '#191919', grid: '#303030', axis: '#474747', text: '#efefef', text2: '#9c9c9c' }
    : { dark, series: SERIES_LIGHT, surface: '#ffffff', grid: '#e7e7e7', axis: '#c2c2c2', text: '#191919', text2: '#666666' };
}

export type ChartTheme = ReturnType<typeof useChartTheme>;

export interface SeriesSlot {
  key: string;
  name: string;
  slot: number;
}

export const OTHER_KEY = '__other';

/**
 * Stable series assignment: color follows the holder (founders, pool, then each round in order),
 * never its rank. Past eight holders, the tail folds into "Other investors".
 */
export function buildSeries(s: Scenario) {
  const ordered: { id: string; name: string }[] = [
    ...s.founders.map((f) => ({ id: f.id, name: f.name || 'Founder' })),
    { id: POOL_ID, name: 'Option pool' },
    ...s.events.map((e) => ({ id: e.id, name: e.kind === 'safe' ? `${e.investor || 'SAFE investor'} (SAFE)` : e.investor || e.label })),
  ];
  const fold = ordered.length > 8;
  const byId = new Map<string, SeriesSlot>();
  ordered.forEach((h, i) => {
    if (fold && i >= 7) byId.set(h.id, { key: OTHER_KEY, name: 'Other investors', slot: 7 });
    else byId.set(h.id, { key: h.id, name: h.name, slot: i });
  });
  const keys: SeriesSlot[] = [];
  for (const v of byId.values()) if (!keys.some((k) => k.key === v.key)) keys.push(v);
  return { byId, keys };
}

export type Series = ReturnType<typeof buildSeries>;
