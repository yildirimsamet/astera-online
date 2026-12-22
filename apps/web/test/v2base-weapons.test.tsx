import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE_WEAPONS } from '@astera/rules/base2d';
import { createSiege, sampleKm5Base, sampleShips } from '@astera/rules/siege2d';
import i18n from '../src/i18n/index.js';
import { compact } from '../src/lib/format.js';
import { ApiError } from '../src/api/client.js';
import type { NotificationView } from '../src/api/schemas.js';
import { empStormStart } from '../src/galaxy/empSchedule.js';
import { describeError } from '../src/i18n/errors.js';
import { describeNotification } from '../src/lib/notifications.js';
import { beginBattle, scoutSession } from '../src/v2base/liveRaid.js';
import { replaySession } from '../src/v2base/replay.js';
import { infoOf } from '../src/v2base/infoModel.js';
import { KIT_MODELS } from '../src/v2base/kitModels.js';
import { SHOP_TABS } from '../src/v2base/shopModel.js';
import { fieldItems } from '../src/v2base/siegeView.js';
import { wallLinks, wallPosts } from '../src/v2base/wallModel.js';
import { WeaponsSheet } from '../src/v2base/WeaponsSheet.js';
import { planetView } from './fixtures.js';

/**
 * v2 G7b (owner 2026-12-03). The Weapons Workshop on the base: sold with the army, its card says what each level
 * makes, its sheet makes the weapons; and a battle over a base an EMP holds is drawn as it is fought.
 */
afterEach(cleanup);
const T0 = Date.UTC(2026, 11, 3);

describe('the weapons workshop on the base', () => {
  it('is hidden from the army shop while strategic weapons are off, while keeping its model, name and card intact', () => {
    expect(SHOP_TABS.ARMY).not.toContain('WEAPONS_WORKSHOP');
    expect(infoOf('COMMAND_CENTER', 5).unlocks.some((u) => u.kind === 'BUILDING' && u.type === 'WEAPONS_WORKSHOP')).toBe(false);
    expect(KIT_MODELS.WEAPONS_WORKSHOP[0]?.node).toBe('WEAPONS_WORKSHOP');
    expect(i18n.t('base2.items.WEAPONS_WORKSHOP')).not.toContain('base2.');
  });

  it('its card says which weapon each level brings', () => {
    expect(infoOf('WEAPONS_WORKSHOP', 1).notes).toEqual([
      { key: 'makesBomb', params: { bomb: 1 } }, { key: 'makesBomb', level: 2, params: { bomb: 2 } },
      { key: 'makesStar', level: 3 }, { key: 'makesBomb', level: 4, params: { bomb: 3 } }, { key: 'secondStar', level: 4 },
    ]);
    expect(infoOf('WEAPONS_WORKSHOP', 4).notes).toContainEqual({ key: 'secondStar' });
  });
});

describe('the weapons sheet', () => {
  const held = { alloy: 9_000_000, crystal: 9_000_000, deuterium: 90_000 };
  const open = (level: number, over: Parameters<typeof planetView>[0] = {}, purse = held) => {
    const onBuild = vi.fn();
    render(<WeaponsSheet level={level} planet={planetView(over)} held={purse} now={T0} pending={false} onBuild={onBuild} onClose={() => undefined} />);
    return onBuild;
  };
  const choose = (name: RegExp) => { fireEvent.click(screen.getByRole('radio', { name })); };
  const build = () => document.querySelector<HTMLButtonElement>('[data-act] button')!;

  it('shows a weapon with its price in the base’s own money, its effect and its stock', () => {
    open(4);
    const bomb = BASE_WEAPONS.RADIATION_BOMB_L1;
    expect(screen.getByText(compact(bomb.cost.alloy))).toBeInTheDocument();
    expect(document.querySelector('[data-weapon="RADIATION_BOMB_L1"]')).not.toBeNull();
    expect(document.body.textContent).toContain(i18n.t('base2.weapons.bombEffect'));
    expect(document.body.textContent).toContain('20%');
    choose(/Death Star/);
    expect(document.body.textContent).toContain(i18n.t('base2.weapons.starEffect', { minutes: 15 }));
    expect(screen.getByText(compact(BASE_WEAPONS.DEATH_STAR.cost.alloy))).toBeInTheDocument();
  });

  it('makes one at the end of the hold', () => {
    const onBuild = open(4);
    fireEvent.keyDown(build(), { key: 'Enter' });
    fireEvent.keyDown(build(), { key: 'Enter' });
    expect(onBuild).toHaveBeenCalledWith('RADIATION_BOMB_L1');
    choose(/Death Star/);
    fireEvent.keyDown(build(), { key: 'Enter' });
    fireEvent.keyDown(build(), { key: 'Enter' });
    expect(onBuild).toHaveBeenLastCalledWith('DEATH_STAR');
  });

  it('a weapon a higher workshop makes says so, a price short says so, and a full stock cannot be ordered', () => {
    open(1);
    choose(/2/);
    expect(document.body.textContent).toContain(i18n.t('base2.weapons.needs', { level: 2 }));
    expect(build()).toBeDisabled();
    cleanup();
    open(1, {}, { alloy: 10, crystal: 10, deuterium: 0 });
    expect(build()).toBeDisabled();
    cleanup();
    open(1, { radiationBombs: [{ id: 'a', level: 1, status: 'READY', readyAt: null, remainingSeconds: 0 }] });
    expect(document.querySelector('[data-act]')).toBeNull();
    expect(document.body.textContent).toContain(i18n.t('planet.radiationBomb.ready'));
  });

  it('one under way shows its time', () => {
    open(4, { deathStars: [{ id: 'd', status: 'BUILDING', readyAt: new Date(T0 + 3_600_000), remainingSeconds: 0 }] });
    choose(/Death Star/);
    expect(document.body.textContent).toContain('1h 00m');
    // The second one may still be ordered.
    expect(document.querySelector('[data-act]')).not.toBeNull();
  });
});

describe('what the weapons did, told', () => {
  const notice = (kind: string, payload: unknown): NotificationView => ({ id: 'n', kind, seen: false, at: new Date(0), payload });
  it('a bomb says how many ships it wounded, a Death Star how long the base is silent', () => {
    expect(describeNotification(notice('radiation_bomb_result', { level: 2, outcome: 'HIT', targetKind: 'PLANET', targetName: 'Asterion', wounded: 3 }), 0))
      .toContain(i18n.t('base2.weapons.hit', { count: 3 }));
    expect(describeNotification(notice('death_star_result', { outcome: 'FIRST_STRIKE', targetPlanetId: 'p', silentMinutes: 15 }), 0))
      .toBe(i18n.t('base2.weapons.starHit', { minutes: 15 }));
  });

  it('a base’s refusals read in the player’s words', () => {
    expect(describeError(new ApiError('TARGET_SHIELDED', 'raw', 409, {}))).toBe(i18n.t('base2.refuse.TARGET_SHIELDED'));
    expect(describeError(new ApiError('UNDER_ATTACK', 'raw', 409, {}))).toBe(i18n.t('base2.refuse.UNDER_ATTACK'));
    expect(describeError(new ApiError('STRATEGIC_DISABLED', 'raw', 403, {}))).toBe(i18n.t('errors.STRATEGIC_DISABLED'));
    expect(describeError(new ApiError('STRATEGIC_DISABLED', 'raw', 403, {}))).not.toBe(i18n.t('errors.unknown'));
  });

  it('its EMP on the galaxy begins with its own hit', () => {
    expect(empStormStart(T0 + 15 * 60_000, 15) - T0).toBe(empStormStart(T0 + 60 * 60_000) - T0);
  });
});

describe('a battle over a base an EMP has silenced', () => {
  const layout = sampleKm5Base();
  const wallCount = layout.filter((i) => i.kind === 'WALL').length;

  it('its posts stand dark, their field dead between them, from the scout to the end', () => {
    for (const siege of [null, createSiege({ layout, seed: 3, silenced: true })]) {
      const items = fieldItems(layout, siege, true);
      expect(items.filter((i) => i.kind === 'WALL')).toHaveLength(wallCount);
      expect(wallLinks(items).length).toBeGreaterThan(0);
      expect(wallLinks(items).every((l) => l.dark)).toBe(true);
      expect(wallPosts(items).size).toBeGreaterThan(0);
    }
    expect(wallLinks(fieldItems(layout, null)).some((l) => l.dark)).toBe(false);
  });

  it('is fought on the phone as the server fights it: silent', () => {
    const fleet = sampleShips('SWARM', 1, 1);
    const s = scoutSession({ raidId: 'r', layout, fleet, silenced: true });
    expect(s.silenced).toBe(true);
    beginBattle(s, { seed: 1, layout, garrisons: [], formation: 'STANDARD', silenced: true });
    expect(s.siege!.buildings.filter((b) => b.isDefense).every((b) => b.locked > 0)).toBe(true);
    const played = replaySession({ raidId: 'r', seed: 1, layout, garrisons: [], formation: 'STANDARD', fleet, commands: [], silenced: true });
    expect(played.silenced).toBe(true);
    expect(played.siege!.buildings.filter((b) => b.isDefense).every((b) => b.locked > 0)).toBe(true);
    const open = scoutSession({ raidId: 'r', layout, fleet });
    beginBattle(open, { seed: 1, layout, garrisons: [], formation: 'STANDARD' });
    expect(open.siege!.buildings.filter((b) => b.isDefense).some((b) => b.locked === 0)).toBe(true);
  });
});
