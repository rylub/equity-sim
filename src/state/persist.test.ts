import { describe, expect, it } from 'vitest';
import { decodeScenario, encodeScenario, isScenario } from './persist';
import { PRESETS } from './presets';

describe('share links', () => {
  it('round-trips every preset through the URL encoding', () => {
    for (const p of PRESETS) {
      const s = p.build();
      expect(decodeScenario(encodeScenario(s))).toEqual(s);
    }
  });

  it('survives non-ASCII names', () => {
    const s = PRESETS[0].build();
    s.founders[0].name = 'Zoë — 创始人 🚀';
    expect(decodeScenario(encodeScenario(s))).toEqual(s);
  });

  it('produces URL-safe output', () => {
    expect(encodeScenario(PRESETS[0].build())).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it.each(['', 'not-base64!!', btoa('{"hello":1}'), btoa('[]')])('rejects garbage %j', (input) => {
    expect(decodeScenario(input)).toBeNull();
  });

  it('keeps the exit value in the share link', () => {
    const s = { ...PRESETS[1].build(), exitValue: 40_000_000 };
    expect(decodeScenario(encodeScenario(s))?.exitValue).toBe(40_000_000);
  });

  it('rejects a non-positive or non-numeric exit value', () => {
    expect(isScenario({ ...PRESETS[0].build(), exitValue: -5 })).toBe(false);
    expect(isScenario({ ...PRESETS[0].build(), exitValue: '40M' })).toBe(false);
  });

  it('rejects scenarios with malformed events', () => {
    const s = PRESETS[0].build() as unknown as { events: unknown[] };
    s.events.push({ id: 'x', kind: 'convertible-note', amount: 1 });
    expect(isScenario(s)).toBe(false);
  });
});
