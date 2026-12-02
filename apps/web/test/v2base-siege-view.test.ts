import { describe, expect, it } from 'vitest';
import { createSiege, sampleKm5Base, type SiegeState } from '@astera/rules/siege2d';
import { sceneItems } from '../src/v2base/baseView.js';
import { KIT_OBSTACLES } from '../src/v2base/kitModels.js';
import { SiegeWatcher, buildingBars, fieldItems, liveScore, unitSprites } from '../src/v2base/siegeView.js';

/**
 * v2 STEP 4.7b (notebook §10.7). What the live raid draws from the siege each frame: standing
 * buildings in their models, fallen ones as rubble, hidden defenses and traps only once they show
 * themselves; and the moments the effects tell (a shot, a trap, a fall).
 */
const layout = sampleKm5Base();
const fresh = (): SiegeState => createSiege({ layout, seed: 3 });
const RUBBLE = KIT_OBSTACLES.DEBRIS!.node;

describe('v2 live raid field', () => {
  it('draws the scouted base as it is before the battle', () => {
    const scout = layout.filter((i) => i.kind !== 'TRAP');
    expect(fieldItems(scout, null)).toEqual(sceneItems(scout));
  });

  it('turns a fallen building into rubble and drops a broken wall', () => {
    const s = fresh();
    const b = s.buildings.find((x) => x.revealed)!;
    b.alive = false;
    b.hp = 0;
    const wallTile = s.walls.findIndex((hp) => hp > 0);
    s.walls[wallTile] = 0;
    const items = fieldItems(layout, s);
    expect(items.find((i) => i.id === b.id)?.node).toBe(RUBBLE);
    const wallId = layout.find((i) => i.kind === 'WALL' && i.y * 42 + i.x === wallTile)!.id;
    expect(items.some((i) => i.id === wallId)).toBe(false);
  });

  it('hides an armed trap and an unrevealed defense, and shows them once they act', () => {
    const s = fresh();
    const trap = s.traps[0]!;
    const hidden = s.buildings.find((x) => !x.revealed);
    expect(fieldItems(layout, s).some((i) => i.id === trap.id)).toBe(false);
    if (hidden) expect(fieldItems(layout, s).some((i) => i.id === hidden.id)).toBe(false);
    trap.armed = false;
    if (hidden) hidden.revealed = true;
    expect(fieldItems(layout, s).some((i) => i.id === trap.id)).toBe(true);
    if (hidden) expect(fieldItems(layout, s).some((i) => i.id === hidden.id)).toBe(true);
  });
});

describe('v2 live raid moments', () => {
  it('tells a shot, a sprung trap and a fall once each, where they happen', () => {
    const s = fresh();
    s.units.push({ idx: 0, team: 'ATTACK', ship: 'SWARM', level: 1, drop: 0, x: 10, y: 11, hp: 10, maxHp: 10, alive: true, speed: 1, range: 1,
      attackTicks: 30, hitDamage: 1, splash: 0, jumper: false, prefersDefense: false, wallMult: 1, healer: false, stealth: 0, blowEffect: null, cooldown: 0, target: null });
    const w = new SiegeWatcher();
    expect(w.observe(s)).toEqual([]);
    const gun = s.buildings.find((b) => b.isDefense && b.revealed)!;
    gun.cooldown = 20;
    gun.targetIdx = 0;
    const trap = s.traps[0]!;
    trap.armed = false;
    const b = s.buildings.find((x) => !x.isDefense)!;
    b.alive = false;
    expect(w.observe(s)).toEqual([
      { kind: 'SHOT', x0: gun.cx, y0: gun.cy, x1: 10, y1: 11 },
      { kind: 'TRAP', x0: trap.cx, y0: trap.cy, x1: trap.cx, y1: trap.cy },
      { kind: 'FALL', x0: b.cx, y0: b.cy, x1: b.cx, y1: b.cy },
    ]);
    expect(w.observe(s)).toEqual([]);
  });

  it('lists the living ships with their side, place and share of health left', () => {
    const s = fresh();
    s.units.push({ idx: 0, team: 'DEFENSE', ship: 'SNIPER', level: 1, drop: 0, x: 5, y: 6, hp: 5, maxHp: 10, alive: true, speed: 1, range: 1,
      attackTicks: 30, hitDamage: 1, splash: 0, jumper: false, prefersDefense: false, wallMult: 1, healer: false, stealth: 0, blowEffect: null, cooldown: 0, target: null });
    s.units.push({ ...s.units[0]!, idx: 1, alive: false });
    expect(unitSprites(s)).toEqual([{ idx: 0, ship: 'SNIPER', team: 'DEFENSE', x: 5, y: 6, health: 0.5, faded: false }]);
  });
});

describe('v2 live raid: who hits what, and what is hurt (notebook 10.8)', () => {
  const ship = (over: Partial<SiegeState['units'][number]>): SiegeState['units'][number] => ({
    idx: 0, team: 'ATTACK', ship: 'SWARM', level: 1, drop: 0, x: 10, y: 11, hp: 10, maxHp: 10, alive: true, speed: 1, range: 1,
    attackTicks: 30, hitDamage: 1, splash: 0, jumper: false, prefersDefense: false, wallMult: 1, healer: false, stealth: 0, blowEffect: null,
    cooldown: 0, target: null, ...over,
  });

  it('tells each ship blow from the ship to what it strikes: a building, a wall tile, a ship', () => {
    const s = fresh();
    const b = s.buildings.find((x) => !x.isDefense)!;
    s.units.push(ship({ idx: 0, target: { kind: 'BUILDING', idx: b.idx } }));
    s.units.push(ship({ idx: 1, x: 4, y: 4, target: { kind: 'WALL', idx: 12 * 42 + 7 } }));
    s.units.push(ship({ idx: 2, x: 6, y: 6, team: 'DEFENSE', target: { kind: 'UNIT', idx: 0 } }));
    s.units.push(ship({ idx: 3, x: 8, y: 8, healer: true, target: { kind: 'UNIT', idx: 0 } }));
    const w = new SiegeWatcher();
    expect(w.observe(s)).toEqual([]);
    for (const u of s.units) u.cooldown = 30;
    expect(w.observe(s)).toEqual([
      { kind: 'BLOW', x0: 10, y0: 11, x1: b.cx, y1: b.cy },
      { kind: 'BLOW', x0: 4, y0: 4, x1: 7.5, y1: 12.5 },
      { kind: 'SHOT', x0: 6, y0: 6, x1: 10, y1: 11 },
    ]);
    expect(w.observe(s)).toEqual([]);
  });

  it('bars only the hurt buildings still standing, and smokes those at half health or less', () => {
    const s = fresh();
    expect(buildingBars(s)).toEqual([]);
    const [a, b, c] = s.buildings.filter((x) => x.revealed);
    a!.hp = a!.maxHp * 0.75;
    b!.hp = b!.maxHp * 0.5;
    c!.hp = 0;
    c!.alive = false;
    expect(buildingBars(s)).toEqual([
      { id: a!.id, x: a!.cx, y: a!.cy, size: a!.size, health: 0.75, smoking: false },
      { id: b!.id, x: b!.cx, y: b!.cy, size: b!.size, health: 0.5, smoking: true },
    ]);
  });
});

describe('v2 live raid score', () => {
  it('reads destruction, stars and the battle time left as the siege stands', () => {
    const s = fresh();
    expect(liveScore(s)).toEqual({ percent: 0, stars: 0, secondsLeft: 180 });
    for (const b of s.buildings.filter((x) => x.type !== 'COMMAND_CENTER').slice(0, Math.ceil(s.countedBuildings / 2))) b.alive = false;
    s.tick = 30 * 60;
    expect(liveScore(s)).toMatchObject({ stars: 1, secondsLeft: 120 });
    expect(liveScore(s).percent).toBeGreaterThanOrEqual(50);
  });
});

