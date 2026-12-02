import type { Scenario } from '../engine/types';
import { PRESETS } from './presets';

const STORAGE_KEY = 'equity-sim:v1';
const HASH_PREFIX = '#s=';

export function encodeScenario(s: Scenario): string {
  const bytes = new TextEncoder().encode(JSON.stringify(s));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeScenario(encoded: string): Scenario | null {
  try {
    const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return isScenario(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Shallow structural check so a bad link or stale storage can't crash the app. */
export function isScenario(x: unknown): x is Scenario {
  if (typeof x !== 'object' || x === null) return false;
  const s = x as Record<string, unknown>;
  return (
    Array.isArray(s.founders) &&
    s.founders.every((f) => typeof f?.id === 'string' && typeof f?.shares === 'number') &&
    typeof s.initialPoolPct === 'number' &&
    (s.seniority === 'pari-passu' || s.seniority === 'stacked') &&
    (s.exitValue === undefined || (typeof s.exitValue === 'number' && s.exitValue > 0)) &&
    Array.isArray(s.events) &&
    s.events.every((e) => typeof e?.id === 'string' && (e?.kind === 'safe' || e?.kind === 'priced') && typeof e?.amount === 'number')
  );
}

export function loadInitialScenario(): Scenario {
  if (location.hash.startsWith(HASH_PREFIX)) {
    const fromHash = decodeScenario(location.hash.slice(HASH_PREFIX.length));
    if (fromHash) return fromHash;
  }
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed: unknown = JSON.parse(stored);
      if (isScenario(parsed)) return parsed;
    }
  } catch {
    /* ignore unavailable or corrupt storage */
  }
  return PRESETS[0].build();
}

export function saveScenario(s: Scenario) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* storage may be unavailable (private mode) */
  }
  history.replaceState(null, '', HASH_PREFIX + encodeScenario(s));
}
