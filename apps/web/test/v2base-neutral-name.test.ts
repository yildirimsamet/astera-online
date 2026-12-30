import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { neutralNumber } from '@astera/rules/base2d';
import { Api } from '../src/api/client.js';
import i18n from '../src/i18n/index.js';
import { nameNeutrals } from '../src/i18n/neutralName.js';
import { describeNotification } from '../src/lib/notifications.js';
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

  /** An abandoned base has no owner. The server fills the owner's field with a word of its own; it reads as the base (player test, 2026-12-26). */
  it('says the base where the server put a word of its own for the owner', async () => {
    await i18n.changeLanguage('tr');
    const raw = 'Neutral T1-111';
    const name = `Terk edilmiş üs ${String(neutralNumber(raw))}`;
    // The galaxy, a probe report (old ones hold plain "Neutral"), the telescope's watch, a notification, a report.
    expect(nameNeutrals([
      { name: raw, owner: 'Neutral T1' }, { targetName: raw, targetUsername: 'Neutral T1' }, { targetName: raw, targetUsername: 'Neutral' },
      { targetName: raw, ownerName: `Neutral ${raw}` }, { targetPlanetName: raw, targetUsername: 'someone' }, { opponentPlanet: raw, opponentName: 'someone' },
    ])).toEqual([
      { name, owner: name }, { targetName: name, targetUsername: name }, { targetName: name, targetUsername: name },
      { targetName: name, ownerName: name }, { targetPlanetName: name, targetUsername: name }, { opponentPlanet: name, opponentName: name },
    ]);
    // A commander keeps the name they chose, on whatever world.
    for (const kept of [{ name: raw, owner: 'Kestrel' }, { name: 'Vega', owner: 'someone' }, { targetName: 'Vega', targetUsername: 'Neutral T1' }]) {
      expect(nameNeutrals(kept)).toEqual({ ...kept, ...('name' in kept && kept.name === raw ? { name } : {}) });
    }
  });

  it('a notification says it once', async () => {
    await i18n.changeLanguage('tr');
    const payload = nameNeutrals({ targetPlanetId: 'p', targetUsername: 'someone', targetPlanetName: 'Neutral T1-111', detected: false });
    const name = `Terk edilmiş üs ${String(neutralNumber('Neutral T1-111'))}`;
    const said = describeNotification({ id: 'n', kind: 'probe_report', payload, at: new Date(0), seen: false, refId: null }, 0);
    expect(said?.split(name)).toHaveLength(2);
    expect(said).not.toMatch(/someone|gezegeni/);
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
