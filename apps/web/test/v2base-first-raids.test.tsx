import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { starterBase } from '@astera/rules/base2d';
import { keys } from '../src/api/keys.js';
import { baseViewSchema } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { durationPrecise } from '../src/lib/time.js';
import { planetView } from './fixtures.js';

/**
 * THE FIRST RAIDS FLY FAST (owner 2026-12-26). While a commander has quick raids left, the sheet over an abandoned base
 * says one minute there and two until home, how many are left, and offers no other speed.
 */
const mockApi = vi.hoisted(() => ({ v2Base: vi.fn(), v2Raids: vi.fn(() => Promise.resolve([])), v2RaidLog: vi.fn() }));
vi.mock('../src/api/context.js', () => ({ useApi: () => mockApi }));
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => () => undefined, describe: (e: unknown) => String(e) }));
const { BaseLaunchSheet } = await import('../src/v2base/BaseLaunchSheet.js');

afterEach(async () => { cleanup(); await i18n.changeLanguage('en'); });

const base = (over: object = {}) => ({ km: 1, trophies: 0, shieldUntil: null, guardUntil: null, empUntil: null, planetId: 'p1', version: 1, serverNow: Date.now(), doc: starterBase(Date.now()), ...over });
const open = (over: object, neutral = true) => {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queries.setQueryData(keys.v2Base, base(over));
  queries.setQueryData(keys.v2RaidLog, []);
  render(<QueryClientProvider client={queries}>
    <BaseLaunchSheet planet={planetView({ fleet: { SWARM: 3 }, fleetCombatReady: { SWARM: 3 } }, { deuterium: 500 })} neutral={neutral}
      target={{ id: 'n1', position: { x: 2500, y: 0, z: 0 } }} title="Target" onLaunched={() => undefined} onClose={() => undefined} />
  </QueryClientProvider>);
  // An abandoned base's name is in the reader's language, a planet's is not: neither is marked English here.
  expect(document.querySelector('.gk-sheet__title')).not.toHaveAttribute('lang');
  return { note: document.querySelector('[data-quick-raid]')?.textContent ?? null, text: document.body.textContent, paces: document.querySelector('[data-pace-throttle]') };
};

describe('the launch sheet of a quick raid', () => {
  it('says one minute, how many are left, and offers no other speed, in every language', async () => {
    for (const language of LANGUAGES) {
      await i18n.changeLanguage(language);
      const { note, text, paces } = open({ quickRaids: 2 });
      expect(note, language).toMatch(/3.*1.*2|3.*2.*1/);
      expect(note, language).not.toMatch(/firstRaids|\{\{/);
      expect(text).toContain(durationPrecise(1));
      expect(paces).toBeNull();
      cleanup();
    }
  });
  it('fits 350 px in every language: the note on one line, the words on a ship card clear of its count keys', async () => {
    for (const language of LANGUAGES) {
      await i18n.changeLanguage(language);
      expect(open({ quickRaids: 2 }).note?.length, language).toBeLessThanOrEqual(57);
      for (const word of ['dps', 'heal', 'hp', 'speed', 'fuel'] as const) expect(i18n.t(`base2.launch.card.${word}`).length, `${language} ${word}`).toBeLessThanOrEqual(10);
      cleanup();
    }
  });
  it('calls a raid "baskın" in Turkish, as the rest of the base game does', async () => {
    await i18n.changeLanguage('tr');
    expect(open({ quickRaids: 2 }).note).toContain('ilk 3 baskının 1 dakikada varır');
  });
  it('is the usual flight once they are used up, from a server that sends no count, and over a player\'s base', () => {
    for (const [over, neutral] of [[{ quickRaids: 0 }, true], [{}, true], [{ quickRaids: 3 }, false]] as const) {
      const { note, text, paces } = open(over, neutral);
      expect(note).toBeNull();
      expect(text).not.toContain(durationPrecise(1));
      expect(paces).not.toBeNull();
      cleanup();
    }
  });
  it('reads the count from the base, and a server without it too', () => {
    const wire = JSON.parse(JSON.stringify(base())) as object;
    expect(baseViewSchema.parse({ ...wire, quickRaids: 2 }).quickRaids).toBe(2);
    expect(baseViewSchema.parse(wire).quickRaids).toBeUndefined();
    expect(baseViewSchema.safeParse({ ...wire, quickRaids: 4 }).success).toBe(false);
  });
});
