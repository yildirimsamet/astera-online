import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { starterBase } from '@astera/rules/base2d';
import { keys } from '../src/api/keys.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { BattleHud, type BattleHudProps } from '../src/v2base/BattleHud.js';
import { shieldCost, shieldLine } from '../src/v2base/ownShield.js';
import { planetView } from './fixtures.js';

/**
 * AN ATTACK FROM UNDER ONE'S OWN SHIELD (owner 2026-12-22). Starting a battle with a player cuts the shield by three
 * hours. The launch sheet and the line-up say so before the press, and starting the battle asks once more.
 */
const mockApi = vi.hoisted(() => ({ v2Base: vi.fn(), v2Raids: vi.fn(() => Promise.resolve([])) }));
vi.mock('../src/api/context.js', () => ({ useApi: () => mockApi }));
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => () => undefined, describe: (e: unknown) => String(e) }));
const { BaseLaunchSheet } = await import('../src/v2base/BaseLaunchSheet.js');

const H = 3_600_000;
const NOW = Date.UTC(2026, 11, 22, 12);
const iso = (ms: number) => new Date(ms).toISOString();
afterEach(async () => { cleanup(); await i18n.changeLanguage('en'); });

describe('what a battle costs the own shield', () => {
  it('is three hours, or the whole shield when less is left, and nothing without one', () => {
    expect(shieldCost(null, NOW)).toBeNull();
    expect(shieldCost(iso(NOW - 1), NOW)).toBeNull();
    expect(shieldCost(iso(NOW + 5 * H), NOW)).toEqual({ left: 5 * H, cut: 3 * H, ends: false });
    expect(shieldCost(iso(NOW + 2 * H), NOW)).toEqual({ left: 2 * H, cut: 2 * H, ends: true });
  });
  it('is nothing when the shield is over before the fleet arrives', () => {
    expect(shieldCost(iso(NOW + H), NOW, NOW + 2 * H)).toBeNull();
    expect(shieldCost(iso(NOW + 4 * H), NOW, NOW + 2 * H), 'less than three hours will be left then').toEqual({ left: 4 * H, cut: 2 * H, ends: true });
  });
  it('is said in every language', async () => {
    for (const language of LANGUAGES) {
      await i18n.changeLanguage(language);
      for (const cost of [{ left: 5 * H, cut: 3 * H, ends: false }, { left: 2 * H, cut: 2 * H, ends: true }]) {
        const line = shieldLine(cost, i18n.t);
        expect(line).not.toContain('base2.');
        expect(line).not.toContain('{{');
        expect(line).toMatch(cost.ends ? /2/ : /3.*5|5.*3/);
      }
    }
  });
});

describe('the launch sheet', () => {
  const open = (shieldUntil: string | null, neutral = false) => {
    const start = starterBase(NOW);
    const view = { km: 3, trophies: 0, shieldUntil, guardUntil: null, empUntil: null, planetId: 'p1', version: 1, serverNow: Date.now(), doc: start };
    mockApi.v2Base.mockResolvedValue(view);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    qc.setQueryData(keys.v2Base, view);
    render(<QueryClientProvider client={qc}>
      <BaseLaunchSheet planet={planetView({ fleet: { SWARM: 3 }, fleetCombatReady: { SWARM: 3 } }, { deuterium: 500 })} neutral={neutral}
        target={{ id: 'p2', position: { x: 100, y: 0, z: 0 } }} title="Target" onLaunched={() => undefined} onClose={() => undefined} />
    </QueryClientProvider>);
    return document.querySelector('[data-own-shield]');
  };
  it('says over the send key what the battle will cost', () => {
    expect(open(iso(Date.now() + 5 * H))?.textContent).toContain('3h');
  });
  it('says nothing without a shield, nor on a neutral base, which costs none', () => {
    expect(open(null)).toBeNull();
    cleanup();
    expect(open(iso(Date.now() + 5 * H), true)).toBeNull();
  });
});

describe('the line-up', () => {
  const hud: BattleHudProps = {
    clock: null, score: null, haul: null, tray: [], selected: null, onSelect: () => undefined, word: null, hint: null, out: null,
  };
  const cost = { left: 5 * H, cut: 3 * H, ends: false };
  it('says the cost over the attack key and asks before the battle starts', () => {
    const attack = vi.fn();
    render(<BattleHud {...hud} plan={{ action: 'Attack', onAction: attack, shield: cost }} />);
    expect(document.querySelector('[data-own-shield]')?.textContent).toBe(shieldLine(cost, i18n.t));
    fireEvent.click(screen.getByRole('button', { name: 'Attack' }));
    expect(attack).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: i18n.t('base2.live.shieldNo') }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(attack).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Attack' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: i18n.t('base2.live.shieldYes') }));
    expect(attack).toHaveBeenCalledTimes(1);
  });
  it('starts at once without a shield to lose', () => {
    const attack = vi.fn();
    render(<BattleHud {...hud} plan={{ action: 'Attack', onAction: attack }} />);
    expect(document.querySelector('[data-own-shield]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Attack' }));
    expect(attack).toHaveBeenCalledTimes(1);
  });
});
