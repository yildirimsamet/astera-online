import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { starterBase } from '@astera/rules/base2d';
import { keys } from '../src/api/keys.js';
import type { RaidLogEntry } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { neutralDay } from '../src/v2base/raidModel.js';
import { planetView } from './fixtures.js';

/**
 * ABANDONED BASES ARE NO FARM (owner 2026-12-22). A commander's first three hauls of a day pay in full, later ones less.
 * The launch sheet says so before the fleet leaves.
 */
const mockApi = vi.hoisted(() => ({ v2Base: vi.fn(), v2Raids: vi.fn(() => Promise.resolve([])), v2RaidLog: vi.fn() }));
vi.mock('../src/api/context.js', () => ({ useApi: () => mockApi }));
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => () => undefined, describe: (e: unknown) => String(e) }));
const { BaseLaunchSheet } = await import('../src/v2base/BaseLaunchSheet.js');

const H = 3_600_000;
afterEach(async () => { cleanup(); await i18n.changeLanguage('en'); });

const fight = (at: number, over: Partial<Pick<RaidLogEntry, 'neutral' | 'role' | 'status'>> & { alloy?: number } = {}): RaidLogEntry => {
  const iso = new Date(at).toISOString();
  return {
    id: String(at), role: over.role ?? 'ATTACKER', status: over.status ?? 'RESOLVED', missionId: 'm', planetId: 'n1', opponent: 'Outpost',
    arrivesAt: iso, orbitExpiresAt: iso, busy: false, aborted: null, resolvedAt: iso, neutral: over.neutral ?? true,
    result: { stars: 1, loot: { ALLOY: over.alloy ?? 500, CRYSTAL: 0, DEUTERIUM: 0 } },
  };
};

describe('the day of hauls from abandoned bases', () => {
  const NOW = Date.UTC(2026, 11, 22, 12);
  it('counts own fights on neutral bases that carried something home, and nothing else', () => {
    const two = [fight(NOW - H), fight(NOW - 5 * H)];
    const others = [fight(NOW - 2 * H, { alloy: 0 }), fight(NOW - 2 * H, { neutral: false }), fight(NOW - 2 * H, { role: 'DEFENDER' }), fight(NOW - 2 * H, { status: 'TURNED' })];
    expect(neutralDay([...two, ...others], NOW)).toEqual({ pct: 100, fullAt: null });
    expect(neutralDay([...two, ...others, fight(NOW - 9 * H)], NOW)).toEqual({ pct: 50, fullAt: NOW + 15 * H });
  });
});

describe('the launch sheet over an abandoned base', () => {
  const open = (log: RaidLogEntry[], neutral = true) => {
    const view = { km: 3, trophies: 0, shieldUntil: null, guardUntil: null, empUntil: null, planetId: 'p1', version: 1, serverNow: Date.now(), doc: starterBase(Date.now()) };
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    qc.setQueryData(keys.v2Base, view);
    qc.setQueryData(keys.v2RaidLog, log);
    render(<QueryClientProvider client={qc}>
      <BaseLaunchSheet planet={planetView({ fleet: { SWARM: 3 }, fleetCombatReady: { SWARM: 3 } }, { deuterium: 500 })} neutral={neutral}
        target={{ id: 'n1', position: { x: 100, y: 0, z: 0 } }} title="Target" onLaunched={() => undefined} onClose={() => undefined} />
    </QueryClientProvider>);
    return document.querySelector('[data-neutral-day]')?.textContent ?? null;
  };
  const three = () => [1, 2, 3].map((h) => fight(Date.now() - h * H));
  it('says what the next haul pays and when full hauls are back, in every language', async () => {
    for (const language of LANGUAGES) {
      await i18n.changeLanguage(language);
      const line = open(three());
      expect(line, language).toMatch(/50/);
      expect(line, language).toMatch(/2[01]/);
      expect(line).not.toMatch(/base2\.|\{\{/);
      cleanup();
    }
  });
  it('says nothing while hauls are full, nor over a player\'s base', () => {
    expect(open(three().slice(0, 2))).toBeNull();
    cleanup();
    expect(open(three(), false)).toBeNull();
  });
});
