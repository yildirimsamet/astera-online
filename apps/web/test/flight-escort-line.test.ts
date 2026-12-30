import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import i18n from '../src/i18n/index.js';
import { escortLine, flightTitle } from '../src/lib/flights.js';

/** F25: an escorted wave read "32 craft" in Fleet › In flight; the commander ship was nowhere on the list. */
describe('an escorted flight on the list', () => {
  let previous = 'en';
  beforeEach(async () => { previous = i18n.language; await i18n.changeLanguage('tr'); });
  afterEach(async () => { await i18n.changeLanguage(previous); });

  it('names the commander ship flying with it, and says nothing for a wave without one', () => {
    expect(escortLine({ admiral: { ship: 'kilavuz', level: 4 } })).toBe('+ komutan gemin · Kılavuz Sv 4');
    expect(escortLine({})).toBeNull();
  });

  it('in v2 names the ship with its fleet, and alone when nothing else came through (owner 2026-12-29)', () => {
    const admiral = { ship: 'muhafiz' as const, level: 2 };
    expect(escortLine({ admiral, fleet: { SWARM: 3 } }, true)).toBe('+ Hisar Sv 2');
    expect(escortLine({ admiral, fleet: {} }, true)).toBe('Hisar Sv 2');
    const home = { kind: 'fleet', leg: 'return', fleet: {}, targetName: 'Thistle-1' } as unknown as Parameters<typeof flightTitle>[0];
    expect(flightTitle({ ...home, admiral })).toBe('Komutan Gemin dönüyor · Thistle-1');
    expect(flightTitle(home)).toContain('roket');
  });
});
