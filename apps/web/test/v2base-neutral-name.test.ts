import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { neutralNumber } from '@astera/rules/base2d';
import { Api } from '../src/api/client.js';
import i18n from '../src/i18n/index.js';
import { nameNeutrals } from '../src/i18n/neutralName.js';
import { base2 as de } from '../src/i18n/locales/de/base2.js';
import { base2 as en } from '../src/i18n/locales/en/base2.js';
import { base2 as es } from '../src/i18n/locales/es/base2.js';
import { base2 as fr } from '../src/i18n/locales/fr/base2.js';
import { base2 as ja } from '../src/i18n/locales/ja/base2.js';
import { base2 as tr } from '../src/i18n/locales/tr/base2.js';

/**
 * AN ABANDONED BASE SAYS ITS NAME IN THE PLAYER'S LANGUAGE (owner 2026-12-22, D11-1). The server stores "Neutral T1-07":
 * English in all six languages, with a code nobody can read. Every answer passes one place, so every screen says the same.
 */
afterEach(async () => { await i18n.changeLanguage('en'); });

describe('the abandoned bases\' names', () => {
  it('each has a number of its own in the galaxy, whatever its strength', () => {
    const all = [1, 2, 3].flatMap((tier) => Array.from({ length: 60 }, (_, i) => neutralNumber(`Neutral T${String(tier)}-${String(i + 1).padStart(2, '0')}`)));
    expect(new Set(all).size).toBe(180);
    expect(all.every((n) => n !== null && n > 0)).toBe(true);
    for (const other of ['Neutral T2', 'Neutral', 'Kestrel-4', 'My Neutral T1-07', '']) expect(neutralNumber(other)).toBeNull();
  });

  it('renames it anywhere in an answer and touches nothing else', async () => {
    await i18n.changeLanguage('tr');
    const n = neutralNumber('Neutral T2-03');
    expect(nameNeutrals({ planets: [{ id: 'a', name: 'Neutral T2-03', n: 4, gone: null }, { name: 'Vega' }], note: 'to Neutral T2-03 now' }))
      .toEqual({ planets: [{ id: 'a', name: `Terk edilmiş üs ${String(n)}`, n: 4, gone: null }, { name: 'Vega' }], note: 'to Neutral T2-03 now' });
    expect(nameNeutrals(null)).toBeNull();
    expect(nameNeutrals('Neutral T2-03')).toBe(`Terk edilmiş üs ${String(n)}`);
  });

  it('every answer of the server goes through it', async () => {
    await i18n.changeLanguage('de');
    const api = new Api({ fetch: () => Promise.resolve(new Response(JSON.stringify([
      { id: 'r', missionId: 'm', role: 'ATTACKER', status: 'RESOLVED', planetId: 'p', opponent: 'Neutral T1-07', arrivesAt: '', orbitExpiresAt: '', busy: false, aborted: null, result: null, resolvedAt: '' },
    ]), { headers: { 'content-type': 'application/json' } })) });
    const [row] = z.array(z.object({ opponent: z.string() })).parse(await api.v2RaidLog());
    expect(row?.opponent).toBe(`Verlassene Basis ${String(neutralNumber('Neutral T1-07'))}`);
  });

  it('six languages, the strength short beside it', () => {
    for (const l of [en, tr, de, es, fr, ja]) {
      expect(l.neutral.name).toContain('{{n}}');
      expect(l.neutral.name).not.toMatch(/neutral|T\d/i);
      expect(l.neutral.summary).toContain('{{km}}');
    }
    expect(tr.neutral.summary).toBe('KM {{km}}');
  });
});
