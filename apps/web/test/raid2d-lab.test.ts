import { describe, expect, it } from 'vitest';
import { createSiege, hashSiege, queueDrops, sampleKm5Base, sampleKm5Garrisons, stepSiege, validateDrops } from '@astera/rules/siege2d';
import { deployMask } from '@astera/rules/base2d';
import { advanceRaid, createRaidSession, dropAt, screenToTile, selectShip, trayOf } from '../src/raid2d-lab/raidSession.js';

/**
 * v2 STEP 2.12 (plan §10.5, DF-09). The `?raid2d=1` lab's session: pick a ship from the tray,
 * tap the field to drop it, the battle clock starts at the first drop and runs at 30 ticks a
 * second, and the drops it recorded replay on a fresh siege to the very same battle (EN-21).
 */
describe('raid2d lab session', () => {
  it('shows a tray of the fleet by ship, and drops the chosen one where the field allows', () => {
    const s = createRaidSession();
    expect(trayOf(s).map((t) => [t.ship, t.left])).toEqual([['SWARM', 4], ['SNIPER', 8], ['SHIELD', 4], ['BOMBER', 3], ['REPAIR', 1], ['ASSASSIN', 3], ['VORTEX', 2], ['EMP', 2]]);
    expect(dropAt(s, 1, 1)).toEqual({ ok: false, code: 'NO_SHIP_CHOSEN' });
    selectShip(s, 'SHIELD');
    expect(dropAt(s, 1, 20)).toEqual({ ok: true });
    expect(trayOf(s).find((t) => t.ship === 'SHIELD')?.left).toBe(3);
    expect(dropAt(s, 21, 21)).toEqual({ ok: false, code: 'RED_ZONE' });
    selectShip(s, 'REPAIR');
    expect(dropAt(s, 1, 22)).toEqual({ ok: true });
    expect(dropAt(s, 1, 24)).toEqual({ ok: false, code: 'NO_SHIP_LEFT' });
  });

  it('maps a screen point to field tiles', () => {
    expect(screenToTile(100, 50, { left: 20, top: 10, tilePx: 8 })).toEqual({ x: 10, y: 5 });
  });

  it('holds the clock until the first drop, then steps 30 ticks a second', () => {
    const s = createRaidSession();
    expect(advanceRaid(s, 1000)).toBe(0);
    selectShip(s, 'SNIPER');
    dropAt(s, 1, 20);
    expect(advanceRaid(s, 100)).toBe(3);
    expect(advanceRaid(s, 10)).toBe(0);
    expect(advanceRaid(s, 30)).toBe(1);
    expect(s.siege.tick).toBe(4);
  });

  it('its recorded drops replay to the same battle', () => {
    const s = createRaidSession();
    selectShip(s, 'SHIELD'); dropAt(s, 1, 18);
    advanceRaid(s, 1000);
    selectShip(s, 'SWARM'); dropAt(s, 40.5, 20);
    advanceRaid(s, 2000);
    selectShip(s, 'BOMBER'); dropAt(s, 20, 40.5);
    while (!s.siege.finished) advanceRaid(s, 1000);
    const layout = sampleKm5Base();
    const v = validateDrops(s.drops, s.fleet, deployMask(layout));
    if (!v.ok) throw new Error(v.code);
    const replay = createSiege({ layout, garrisons: sampleKm5Garrisons(), seed: 7, reserve: s.fleet.length });
    queueDrops(replay, v.drops);
    while (!replay.finished) stepSiege(replay);
    expect(hashSiege(replay)).toBe(hashSiege(s.siege));
  });
});
