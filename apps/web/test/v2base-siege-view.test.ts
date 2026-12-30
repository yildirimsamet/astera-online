import { describe, expect, it } from 'vitest';
import { applyWideHold, capTaken, lootTaken } from '@astera/rules/base2d';
import { createSiege, sampleKm5Base, siegeResult, type SiegeState } from '@astera/rules/siege2d';
import { sceneItems } from '../src/v2base/baseView.js';
import { KIT_OBSTACLES } from '../src/v2base/kitModels.js';
import { Headings, RECOIL, SiegeMotion, SiegeWatcher, buildingBars, wallBars, fieldItems, fieldKey, gunAims, holdReached, cargoFill, liveLoot, liveScore, strikeSpot, unitSprites } from '../src/v2base/siegeView.js';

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
    expect(items.find((i) => i.id === b.id)).toMatchObject({ ruin: true, node: RUBBLE, scale: Math.max(b.w, b.h) / 2 });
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
      attackTicks: 30, hitDamage: 1, splash: 0, jumper: false, prefersDefense: false, prefersShips: false, escort: false, wallMult: 1, healer: false, stealth: 0, blowEffect: null, cooldown: 0, target: null, laneX: 0, laneY: 0, pace: 1, stand: 1, aim: 0, placedFor: -1, closing: false, mends: [], ward: -1, postX: 0, postY: 0, struck: false, armor: 0, face: 0, turnRate: 6, barrier: 0, barrierMax: 0, dome: 0, down: 0, calm: 0, placeX: Number.NaN, placeY: Number.NaN, wayX: Number.NaN, wayY: Number.NaN, wayFor: -1, dropX: 0, dropY: 0, dropTick: 0, deathBlast: 0, order: -1, inWay: -1, ricochetPct: 0, plates: 0, runUpPct: 0, run: 0, tetherPct: 0, evadeAt: 0, dash: 0, avengePct: 0, grief: 0, mourned: false, hop: null, struckBy: null, sentBack: null, swept: null });
    const w = new SiegeWatcher();
    w.observe(s);
    const gun = s.buildings.find((b) => b.isDefense && b.revealed)!;
    gun.cooldown = 20;
    gun.targetIdx = 0;
    const trap = s.traps[0]!;
    trap.armed = false;
    const b = s.buildings.find((x) => !x.isDefense)!;
    b.alive = false;
    expect(w.observe(s)).toEqual([
      { kind: 'SHOT', by: gun.type, id: gun.id, to: 0, x0: gun.cx, y0: gun.cy, x1: 10, y1: 11 },
      { kind: 'TRAP', by: trap.type, x0: trap.cx, y0: trap.cy, x1: trap.cx, y1: trap.cy },
      { kind: 'FALL', size: Math.max(b.w, b.h), id: b.id, by: b.type, x0: b.cx, y0: b.cy, x1: b.cx, y1: b.cy },
    ]);
    expect(w.observe(s)).toEqual([]);
  });

  it('lists the living ships with their side, place and share of health left', () => {
    const s = fresh();
    s.units.push({ idx: 0, team: 'DEFENSE', ship: 'SNIPER', level: 1, drop: 0, x: 5, y: 6, hp: 5, maxHp: 10, alive: true, speed: 1, range: 1,
      attackTicks: 30, hitDamage: 1, splash: 0, jumper: false, prefersDefense: false, prefersShips: false, escort: false, wallMult: 1, healer: false, stealth: 0, blowEffect: null, cooldown: 0, target: null, laneX: 0, laneY: 0, pace: 1, stand: 1, aim: 0, placedFor: -1, closing: false, mends: [], ward: -1, postX: 0, postY: 0, struck: false, armor: 0, face: 0, turnRate: 6, barrier: 0, barrierMax: 0, dome: 0, down: 0, calm: 0, placeX: Number.NaN, placeY: Number.NaN, wayX: Number.NaN, wayY: Number.NaN, wayFor: -1, dropX: 0, dropY: 0, dropTick: 0, deathBlast: 0, order: -1, inWay: -1, ricochetPct: 0, plates: 0, runUpPct: 0, run: 0, tetherPct: 0, evadeAt: 0, dash: 0, avengePct: 0, grief: 0, mourned: false, hop: null, struckBy: null, sentBack: null, swept: null });
    s.units.push({ ...s.units[0]!, idx: 1, alive: false });
    expect(unitSprites(s)).toEqual([{ idx: 0, ship: 'SNIPER', team: 'DEFENSE', x: 5, y: 6, health: 0.5, faded: false }]);
  });
});

describe('v2 live raid: who hits what, and what is hurt (notebook 10.8)', () => {
  const ship = (over: Partial<SiegeState['units'][number]>): SiegeState['units'][number] => ({
    idx: 0, team: 'ATTACK', ship: 'SWARM', level: 1, drop: 0, x: 10, y: 11, hp: 10, maxHp: 10, alive: true, speed: 1, range: 1,
    attackTicks: 30, hitDamage: 1, splash: 0, jumper: false, prefersDefense: false, prefersShips: false, escort: false, wallMult: 1, healer: false, stealth: 0, blowEffect: null,
    cooldown: 0, target: null, laneX: 0, laneY: 0, pace: 1, stand: 1, aim: 0, placedFor: -1, closing: false, mends: [], ward: -1, postX: 0, postY: 0, struck: false, armor: 0, face: 0, turnRate: 6, barrier: 0, barrierMax: 0, dome: 0, down: 0, calm: 0, placeX: Number.NaN, placeY: Number.NaN, wayX: Number.NaN, wayY: Number.NaN, wayFor: -1, dropX: 0, dropY: 0, dropTick: 0, deathBlast: 0, order: -1, inWay: -1, ricochetPct: 0, plates: 0, runUpPct: 0, run: 0, tetherPct: 0, evadeAt: 0, dash: 0, avengePct: 0, grief: 0, mourned: false, hop: null, struckBy: null, sentBack: null, swept: null, ...over,
  });

  it('tells each ship blow from the ship to what it strikes: a building, a wall tile, a ship', () => {
    const s = fresh();
    const b = s.buildings.find((x) => !x.isDefense)!;
    s.units.push(ship({ idx: 0, target: { kind: 'BUILDING', idx: b.idx } }));
    s.units.push(ship({ idx: 1, x: 4, y: 4, target: { kind: 'WALL', idx: 12 * 42 + 7 } }));
    s.units.push(ship({ idx: 2, x: 6, y: 6, team: 'DEFENSE', target: { kind: 'UNIT', idx: 0 } }));
    s.units.push(ship({ idx: 3, x: 8, y: 8, healer: true, target: { kind: 'UNIT', idx: 0 } }));
    const w = new SiegeWatcher();
    w.observe(s);
    for (const u of s.units) u.cooldown = 30;
    s.units[3]!.mends = [{ to: 0, amount: 1 }];
    expect(w.observe(s)).toEqual([
      { kind: 'BLOW', by: 'SWARM', from: 0, x0: 10, y0: 11, ...strikeSpot(b, 0) },
      { kind: 'BLOW', by: 'SWARM', from: 1, x0: 4, y0: 4, x1: 7.5, y1: 12.5 },
      { kind: 'SHOT', by: 'SWARM', from: 2, to: 0, x0: 6, y0: 6, x1: 10, y1: 11 },
      { kind: 'HEAL', by: 'SWARM', from: 3, to: 0, amount: 1, weight: 0.1, pace: 1, x0: 8, y0: 8, x1: 10, y1: 11 },
    ]);
    expect(w.observe(s)).toEqual([]);
  });

  /** docs/gemi-zekasi-incelemesi-2026-12-22.md M11: it told its whole heal (+23) while it put back 14, and 8 once tired. */
  it('a heal moment tells what each ship got back, at that ship, as on the field: the first with the flow, the rest its splash', () => {
    const s = fresh();
    s.units.push(ship({ idx: 0, x: 10, y: 11, maxHp: 200 }), ship({ idx: 1, x: 12, y: 11, maxHp: 50 }), ship({ idx: 2, x: 30, y: 30 }));
    s.units.push(ship({ idx: 3, x: 8, y: 8, ship: 'REPAIR', healer: true, hitDamage: -23, target: { kind: 'UNIT', idx: 2 } }));
    const w = new SiegeWatcher();
    w.observe(s);
    s.firstDropTick = 0;
    s.tick = 100 * 30;
    s.units[3]!.cooldown = 30;
    s.units[3]!.mends = [{ to: 1, amount: 8.4 }, { to: 0, amount: 3.6 }];
    const at = { kind: 'HEAL', by: 'REPAIR', from: 3, x0: 8, y0: 8, pace: 0.35 };
    expect(w.observe(s)).toEqual([
      { ...at, to: 1, amount: 8, weight: 8.4 / 50, x1: 12, y1: 11 },
      { ...at, to: 0, amount: 4, weight: 3.6 / 200, x1: 10, y1: 11, splash: true },
    ]);
  });

  it('a turret shot a barrier stopped ends there: on the Shield that took it, or at the dome\'s edge (owner 2026-12-22)', () => {
    const s = fresh();
    const gun = s.buildings.find((b) => b.isDefense && b.revealed)!;
    s.units.push(ship({ idx: 0, x: 10, y: 11 }));
    s.units.push(ship({ idx: 1, ship: 'SHIELD', x: 12, y: 13, barrier: 90, barrierMax: 100 }));
    s.units.push(ship({ idx: 2, ship: 'GUARDIAN', x: 14, y: 15, dome: 4, barrier: 90, barrierMax: 100 }));
    const w = new SiegeWatcher();
    w.observe(s);
    const fire = (by: number, x: number, y: number) => {
      gun.cooldown = 0;
      w.observe(s);
      gun.cooldown = 20;
      gun.targetIdx = 0;
      gun.stopped = { by, x, y };
      s.units[by]!.barrier -= 10;
      return w.observe(s);
    };
    const from = { x0: gun.cx, y0: gun.cy };
    const shield = fire(1, 11.8, 12.9);
    expect(shield.find((m) => m.kind === 'SHOT')).toEqual({ kind: 'SHOT', by: gun.type, id: gun.id, to: 1, ...from, x1: 12, y1: 13, blocked: true });
    expect(shield.find((m) => m.kind === 'GUARD')).toMatchObject({ by: 'SHIELD', to: 1, ...from });
    const dome = fire(2, 13.5, 11.2);
    expect(dome.find((m) => m.kind === 'SHOT')).toEqual({ kind: 'SHOT', by: gun.type, id: gun.id, ...from, x1: 13.5, y1: 11.2, blocked: true });
    expect(dome.find((m) => m.kind === 'GUARD'), 'the dome lights where the shot met it').toMatchObject({ by: 'GUARDIAN', ...from, x1: 13.5, y1: 11.2, dome: 4 });
  });

  it('ships strike one building in different places, all on its body, each always in its own (H3)', () => {
    const b = { cx: 20, cy: 10, w: 3, h: 3 };
    const spots = Array.from({ length: 8 }, (_, i) => strikeSpot(b, i));
    for (const s of spots) expect(Math.hypot(s.x1 - 20, s.y1 - 10)).toBeLessThanOrEqual(3 * 0.34);
    for (let i = 1; i < 8; i++) expect(Math.hypot(spots[i]!.x1 - spots[i - 1]!.x1, spots[i]!.y1 - spots[i - 1]!.y1)).toBeGreaterThan(0.3);
    expect(strikeSpot(b, 3)).toEqual(spots[3]);
  });

  it('tells a ship landing, a garrison ship coming out, a ship hurt and a ship lost, once each', () => {
    const s = fresh();
    const w = new SiegeWatcher();
    expect(w.observe(s)).toEqual([]);
    s.units.push(ship({ idx: 0 }), ship({ idx: 1, team: 'DEFENSE', ship: 'SNIPER', x: 20, y: 21 }));
    expect(w.observe(s)).toEqual([
      { kind: 'LAND', by: 'SWARM', from: 0, x0: 10, y0: 11, x1: 10, y1: 11 },
      { kind: 'OUT', by: 'SNIPER', from: 1, x0: 20, y0: 21, x1: 20, y1: 21 },
    ]);
    expect(w.observe(s)).toEqual([]);
    s.units[0]!.hp = 4;
    expect(w.observe(s)).toEqual([{ kind: 'HURT', by: 'SWARM', from: 0, x0: 10, y0: 11, x1: 10, y1: 11 }]);
    s.units[0]!.hp = 0;
    s.units[0]!.alive = false;
    expect(w.observe(s)).toEqual([{ kind: 'LOSS', by: 'SWARM', from: 0, x0: 10, y0: 11, x1: 10, y1: 11, foe: false }]);
    expect(w.observe(s)).toEqual([]);
  });

  it('tells a wall piece broken, where it stood', () => {
    const s = fresh();
    const w = new SiegeWatcher();
    w.observe(s);
    const tile = s.walls.findIndex((hp) => hp > 0);
    s.walls[tile] = 0;
    expect(w.observe(s)).toEqual([{ kind: 'BREAK', x0: (tile % 42) + 0.5, y0: Math.floor(tile / 42) + 0.5, x1: (tile % 42) + 0.5, y1: Math.floor(tile / 42) + 0.5 }]);
    expect(w.observe(s)).toEqual([]);
  });

  /** Owner 2026-12-15: "Hasar alan surların can'ı gözükmüyor. Hatta gemiler surlara ateş ediyor mu o bile belli değil." */
  it('tells a wall piece struck while it stands, where it stands', () => {
    const s = fresh();
    const w = new SiegeWatcher();
    w.observe(s);
    const tile = s.walls.findIndex((hp) => hp > 0);
    s.walls[tile] = s.walls[tile]! * 0.6;
    const x = (tile % 42) + 0.5, y = Math.floor(tile / 42) + 0.5;
    expect(w.observe(s)).toEqual([{ kind: 'HIT', wall: true, x0: x, y0: y, x1: x, y1: y }]);
    expect(w.observe(s)).toEqual([]);
  });

  it('bars only the hurt wall pieces still standing, by what is left of each', () => {
    const s = fresh();
    expect(wallBars(s)).toEqual([]);
    const [a, b] = [...s.walls].flatMap((hp, i) => (hp > 0 ? [i] : [])).slice(0, 2);
    s.walls[a!] = s.wallMaxHp[a!]! * 0.4;
    s.walls[b!] = 0;
    expect(wallBars(s)).toEqual([{ tile: a, x: (a! % 42) + 0.5, y: Math.floor(a! / 42) + 0.5, health: 0.4 }]);
  });

  it('bars only the hurt buildings still standing, smokes those at half health or less, burns those at a quarter', () => {
    const s = fresh();
    expect(buildingBars(s)).toEqual([]);
    const [a, b, c, d] = s.buildings.filter((x) => x.revealed);
    a!.hp = a!.maxHp * 0.75;
    b!.hp = b!.maxHp * 0.5;
    c!.hp = 0;
    c!.alive = false;
    d!.hp = d!.maxHp * 0.25;
    expect(buildingBars(s)).toEqual([
      { id: a!.id, x: a!.cx, y: a!.cy, size: Math.max(a!.w, a!.h), health: 0.75, smoking: false, burning: false },
      { id: b!.id, x: b!.cx, y: b!.cy, size: Math.max(b!.w, b!.h), health: 0.5, smoking: true, burning: false },
      { id: d!.id, x: d!.cx, y: d!.cy, size: Math.max(d!.w, d!.h), health: 0.25, smoking: true, burning: true },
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


describe('v2 live raid: what turns and what is hit (5.7)', () => {
  const ship = (over: Partial<SiegeState['units'][number]> = {}): SiegeState['units'][number] => ({
    idx: 0, team: 'ATTACK', ship: 'SWARM', level: 1, drop: 0, x: 10, y: 10, hp: 10, maxHp: 10, alive: true, speed: 1, range: 1,
    attackTicks: 30, hitDamage: 1, splash: 0, jumper: false, prefersDefense: false, prefersShips: false, escort: false, wallMult: 1, healer: false, stealth: 0, blowEffect: null, cooldown: 0, target: null, laneX: 0, laneY: 0, pace: 1, stand: 1, aim: 0, placedFor: -1, closing: false, mends: [], ward: -1, postX: 0, postY: 0, struck: false, armor: 0, face: 0, turnRate: 6, barrier: 0, barrierMax: 0, dome: 0, down: 0, calm: 0, placeX: Number.NaN, placeY: Number.NaN, wayX: Number.NaN, wayY: Number.NaN, wayFor: -1, dropX: 0, dropY: 0, dropTick: 0, deathBlast: 0, order: -1, inWay: -1, ricochetPct: 0, plates: 0, runUpPct: 0, run: 0, tetherPct: 0, evadeAt: 0, dash: 0, avengePct: 0, grief: 0, mourned: false, hop: null, struckBy: null, sentBack: null, swept: null, ...over,
  });

  it('a ship faces the way it flies, then what it strikes, the short way round', () => {
    const s = fresh();
    const u = ship();
    s.units.push(u);
    const h = new Headings();
    s.tick++;
    h.observe(s, 1);
    u.x += 1; // +x is yaw 90° (the kit's noses point down +z)
    s.tick++;
    h.observe(s, 1);
    expect(h.yaw(0)).toBeCloseTo(Math.PI / 2, 2);
    u.target = { kind: 'BUILDING', idx: 0 };
    const b = s.buildings[0]!;
    s.tick++;
    h.observe(s, 1);
    const at = strikeSpot(b, 0);
    expect(h.yaw(0)).toBeCloseTo(Math.atan2(at.x1 - u.x, at.y1 - u.y), 2);
    // Making room beside its target it slides, and keeps its guns on it.
    u.placedFor = 0;
    u.x -= 0.3;
    s.tick++;
    h.observe(s, 1);
    expect(h.yaw(0)).toBeCloseTo(Math.atan2(at.x1 - u.x, at.y1 - u.y), 2);
  });

  it('a ship faces its target from where it is DRAWN (owner 2026-12-05)', () => {
    const s = fresh();
    const u = ship({ x: 30, y: 10, target: { kind: 'BUILDING', idx: 0 }, placedFor: 0 });
    s.units.push(u);
    const spot = strikeSpot(s.buildings[0]!, 0);
    // The battle has it far east of the spot, the crowd draws it west of the spot.
    const drawn = { x: spot.x1 - 3, y: spot.y1 + 1 };
    const h = new Headings();
    s.tick++;
    h.observe(s, 1, () => drawn);
    s.tick++;
    h.observe(s, 1, () => drawn);
    expect(Math.abs(h.yaw(0) - Math.atan2(spot.x1 - drawn.x, spot.y1 - drawn.y))).toBeLessThan(0.05);
  });

  it('a ship firing on the move faces its prey, not its motion (owner 2026-12-05)', () => {
    const s = fresh();
    const u = ship({ x: 9, y: 10, range: 1, target: { kind: 'UNIT', idx: 1 } });
    const prey = ship({ idx: 1, team: 'DEFENSE', x: 10, y: 12 });
    s.units.push(u, prey);
    const h = new Headings();
    s.tick++;
    h.observe(s, 1);
    for (let i = 0; i < 4; i++) {
      u.x += 0.2; // sliding sideways, +x
      s.tick++;
      h.observe(s, 1);
    }
    // It points at the prey, far from the +x motion (π/2).
    expect(Math.abs(h.yaw(0) - Math.atan2(prey.x - u.x, prey.y - u.y))).toBeLessThan(0.05);
    expect(h.yaw(0)).toBeLessThan(Math.PI / 2 - 0.5);
  });

  it('a Guardian flying beside the ship it guards looks the way it flies; standing, it keeps its look (owner 2026-12-22)', () => {
    const s = fresh();
    const u = ship({ ship: 'GUARDIAN', escort: true, x: 9, y: 10, range: 1.4, target: { kind: 'UNIT', idx: 1 } });
    const ward = ship({ idx: 1, x: 9, y: 12 });
    s.units.push(u, ward);
    const h = new Headings();
    s.tick++;
    h.observe(s, 1);
    for (let i = 0; i < 4; i++) { u.x += 0.2; ward.x += 0.2; s.tick++; h.observe(s, 1); }
    expect(h.yaw(0)).toBeCloseTo(Math.PI / 2, 2);
    s.tick++;
    h.observe(s, 1);
    expect(h.yaw(0)).toBeCloseTo(Math.PI / 2, 2);
  });

  it('a Repair ship standing by its patient looks at it', () => {
    const s = fresh();
    const u = ship({ ship: 'REPAIR', healer: true, x: 9, y: 10, range: 3, target: { kind: 'UNIT', idx: 1 } });
    s.units.push(u, ship({ idx: 1, x: 11, y: 10 }));
    const h = new Headings();
    for (let i = 0; i < 2; i++) { s.tick++; h.observe(s, 1); }
    expect(h.yaw(0)).toBeCloseTo(Math.PI / 2, 2);
  });

  it('keeps turning toward the target as the drawn point moves between battle steps', () => {
    const s = fresh();
    const u = ship({ x: 10, y: 10, range: 1, target: { kind: 'UNIT', idx: 1 } });
    s.units.push(u, ship({ idx: 1, team: 'DEFENSE', x: 10, y: 12 }));
    const h = new Headings();
    let drawn = { x: 10, y: 10 };
    s.tick++;
    h.observe(s, 1, () => drawn);
    drawn = { x: 12, y: 12 };
    h.observe(s, 1, (idx) => (idx === 0 ? drawn : undefined)); // same tick: the battle did not step
    expect(Math.abs(Math.abs(h.yaw(0)) - Math.PI / 2)).toBeLessThan(0.05);
  });

  it('a frame the battle did not step in leaves a flying ship on its way, not swung at its target (owner 2026-12-05: zig-zag)', () => {
    const s = fresh();
    const u = ship();
    u.target = { kind: 'BUILDING', idx: 0 };
    s.units.push(u);
    const h = new Headings();
    h.observe(s, 1 / 60);
    let most = 0;
    for (let i = 0; i < 60; i++) {
      // 30 steps a second on a 60 Hz screen: every other frame the battle stands still.
      if (i % 2 === 0) { u.x += 0.05; s.tick++; }
      h.observe(s, 1 / 60);
      if (i > 20) most = Math.max(most, Math.abs(h.yaw(0) - Math.PI / 2));
    }
    expect(most).toBeLessThan(0.02);
  });

  it('turns over time, never in one jump', () => {
    const s = fresh();
    const u = ship();
    s.units.push(u);
    const h = new Headings();
    s.tick++;
    h.observe(s, 1);
    u.y += 1;
    s.tick++;
    h.observe(s, 1);
    u.x += 1;
    s.tick++;
    h.observe(s, 0.03);
    expect(h.yaw(0)).toBeGreaterThan(0);
    expect(h.yaw(0)).toBeLessThan(Math.PI / 2 - 0.2);
  });

  it('a revealed standing defense with a target aims at it; one with none keeps its guard', () => {
    const s = fresh();
    s.units.push(ship({ x: 3, y: 4 }));
    const gun = s.buildings.find((b) => b.isDefense && b.revealed)!;
    expect(gunAims(s).size).toBe(0);
    gun.targetIdx = 0;
    expect(gunAims(s).get(gun.id)).toBeCloseTo(Math.atan2(3 - gun.cx, 4 - gun.cy), 5);
    s.units[0]!.alive = false;
    expect(gunAims(s).size).toBe(0);
  });

  it('tells each building struck since the last look', () => {
    const s = fresh();
    const w = new SiegeWatcher();
    w.observe(s);
    const b = s.buildings[0]!;
    b.hp -= 5;
    expect(w.observe(s)).toEqual([{ kind: 'HIT', id: b.id, by: b.type, x0: b.cx, y0: b.cy, x1: b.cx, y1: b.cy }]);
    expect(w.observe(s)).toEqual([]);
  });

  it('counts the loot taken as buildings break, the way the server will', () => {
    const s = fresh();
    const b = s.buildings[0]!;
    const table = { perBuilding: { [b.id]: { ALLOY: 1000 } }, total: { ALLOY: 1000, CRYSTAL: 0, DEUTERIUM: 0 }, cap: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } };
    expect(liveLoot(s, table)).toEqual({ ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 });
    b.hp = b.maxHp / 2;
    expect(liveLoot(s, table).ALLOY).toBe(lootTaken(table, siegeResult(s).destroyed).total.ALLOY);
    expect(liveLoot(s, table).ALLOY).toBe(500);
  });

  /** Owner 2026-12-04 (L10): the cargo rocket carries what its pad holds; the live count stops there. */
  it('never counts more than the cargo rocket holds', () => {
    const s = fresh();
    const b = s.buildings[0]!;
    const table = { perBuilding: { [b.id]: { ALLOY: 1000, CRYSTAL: 100 } }, total: { ALLOY: 1000, CRYSTAL: 100, DEUTERIUM: 0 }, cap: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } };
    b.hp = 0;
    expect(liveLoot(s, table, { ALLOY: 300, CRYSTAL: 300, DEUTERIUM: 20 })).toEqual({ ALLOY: 300, CRYSTAL: 100, DEUTERIUM: 0 });
  });

  it('counts Wide Hold as the server pays it: on top of what the rocket carries, not a bigger rocket (audit 2026-12-24)', () => {
    const s = fresh();
    const b = s.buildings[0]!;
    const total = { ALLOY: 1000, CRYSTAL: 101, DEUTERIUM: 0 }, hold = { ALLOY: 300, CRYSTAL: 300, DEUTERIUM: 20 };
    const table = { perBuilding: { [b.id]: { ALLOY: 1000, CRYSTAL: 101 } }, total, cap: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } };
    b.hp = 0;
    for (const level of [1, 2, 3]) {
      const tree = { WIDE_HOLD: level };
      // resolve.ts: the taken loot cut to the pad's hold, then Wide Hold on it
      const paid = applyWideHold(capTaken(lootTaken(table, siegeResult(s).destroyed), hold).total, tree);
      expect(liveLoot(s, table, hold, tree)).toEqual(paid);
      expect(paid.ALLOY).toBeGreaterThan(hold.ALLOY);
    }
  });

  it('says the rocket is full only once every resource it carries has reached its hold (owner 2026-12-17)', () => {
    const hold = { ALLOY: 300, CRYSTAL: 300, DEUTERIUM: 20 };
    expect(holdReached({ ALLOY: 299, CRYSTAL: 300, DEUTERIUM: 20 }, hold)).toBe(false);
    expect(holdReached({ ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 })).toBe(false);
    expect(holdReached({ ALLOY: 0, CRYSTAL: 300, DEUTERIUM: 0 }, hold)).toBe(false);
    expect(holdReached({ ALLOY: 300, CRYSTAL: 0, DEUTERIUM: 25 }, hold)).toBe(false);
    expect(holdReached({ ALLOY: 300, CRYSTAL: 300, DEUTERIUM: 20 }, hold)).toBe(true);
    // A resource the rocket holds none of is no room left.
    expect(holdReached({ ALLOY: 300, CRYSTAL: 300, DEUTERIUM: 0 }, { ...hold, DEUTERIUM: 0 })).toBe(true);
  });
});

describe('v2 live raid: how a building moves in battle (5.7)', () => {
  it('a gun that fires kicks its barrels back fast and eases them home', () => {
    const s = fresh();
    const bastion = fieldItems(layout, s).find((i) => i.type === 'BASTION')!;
    const m = new SiegeMotion();
    expect(m.of(s)(bastion, 1, 1000)?.recoil ?? 0).toBe(0);
    m.fired(bastion.id, 1000);
    const kick = (ms: number) => m.of(s)(bastion, 1, ms)?.recoil ?? 0;
    expect(kick(1040)).toBeGreaterThan(0.1);
    expect(kick(1040)).toBeLessThanOrEqual(RECOIL.metres);
    expect(kick(1040)).toBeGreaterThan(kick(1200));
    expect(kick(1200)).toBeGreaterThan(0);
    expect(kick(1000 + RECOIL.ms + 1)).toBe(0);
  });

  it('every gun with a turning head swings to its target; a building without one stays', () => {
    const s = fresh();
    const items = fieldItems(layout, s);
    const unit = s.units.length;
    s.units.push({ idx: unit, team: 'ATTACK', ship: 'SWARM', level: 1, drop: 0, x: 3, y: 4, hp: 10, maxHp: 10, alive: true, speed: 1, range: 1,
      attackTicks: 30, hitDamage: 1, splash: 0, jumper: false, prefersDefense: false, prefersShips: false, escort: false, wallMult: 1, healer: false, stealth: 0, blowEffect: null, cooldown: 0, target: null,
      laneX: 0, laneY: 0, pace: 1, stand: 1, aim: 0, placedFor: -1, closing: false, mends: [], ward: -1, postX: 0, postY: 0, struck: false, armor: 0, face: 0, turnRate: 6, barrier: 0, barrierMax: 0, dome: 0, down: 0, calm: 0, placeX: Number.NaN, placeY: Number.NaN, wayX: Number.NaN, wayY: Number.NaN, wayFor: -1, dropX: 0, dropY: 0, dropTick: 0, deathBlast: 0, order: -1, inWay: -1, ricochetPct: 0, plates: 0, runUpPct: 0, run: 0, tetherPct: 0, evadeAt: 0, dash: 0, avengePct: 0, grief: 0, mourned: false, hop: null, struckBy: null, sentBack: null, swept: null });
    for (const b of s.buildings) if (b.isDefense) b.targetIdx = unit;
    const m = new SiegeMotion();
    for (const type of ['BASTION', 'HARPOON', 'MORTAR', 'THORN']) {
      const gun = items.find((i) => i.type === type);
      if (gun) expect(m.of(s)(gun, 1, 0)?.heading, type).toBeDefined();
    }
    const tower = items.find((i) => i.type === 'MORTAR')!;
    expect(m.of(s)({ id: tower.id, type: 'INTERCEPT_RAMP' }, 1, 0)).toBeNull();
  });

  it('a Bastion and a Harpoon swing to their target; one struck dips and comes back', () => {
    const s = fresh();
    const items = fieldItems(layout, s);
    const bastion = items.find((i) => i.type === 'BASTION')!;
    const tower = items.find((i) => i.type === 'MORTAR')!;
    const harpoon = items.find((i) => i.type === 'HARPOON')!;
    s.units.push({ idx: 0, team: 'ATTACK', ship: 'SWARM', level: 1, drop: 0, x: 3, y: 4, hp: 10, maxHp: 10, alive: true, speed: 1, range: 1,
      attackTicks: 30, hitDamage: 1, splash: 0, jumper: false, prefersDefense: false, prefersShips: false, escort: false, wallMult: 1, healer: false, stealth: 0, blowEffect: null, cooldown: 0, target: null,
      laneX: 0, laneY: 0, pace: 1, stand: 1, aim: 0, placedFor: -1, closing: false, mends: [], ward: -1, postX: 0, postY: 0, struck: false, armor: 0, face: 0, turnRate: 6, barrier: 0, barrierMax: 0, dome: 0, down: 0, calm: 0, placeX: Number.NaN, placeY: Number.NaN, wayX: Number.NaN, wayY: Number.NaN, wayFor: -1, dropX: 0, dropY: 0, dropTick: 0, deathBlast: 0, order: -1, inWay: -1, ricochetPct: 0, plates: 0, runUpPct: 0, run: 0, tetherPct: 0, evadeAt: 0, dash: 0, avengePct: 0, grief: 0, mourned: false, hop: null, struckBy: null, sentBack: null, swept: null });
    for (const b of s.buildings) if (b.isDefense) b.targetIdx = 0;
    const m = new SiegeMotion();
    let at = null;
    for (let t = 0; t < 2; t += 0.02) at = m.of(s)(bastion, t, 0);
    const gun = s.buildings.find((b) => b.id === bastion.id)!;
    expect(at?.heading).toBeCloseTo(Math.atan2(3 - gun.cx, 4 - gun.cy), 1);
    expect(m.of(s)(harpoon, 1, 0)?.heading).toBeDefined();
    m.hit(tower.id, 1000);
    expect(m.of(s)(tower, 1, 1030)?.stretch).toBeLessThan(1);
    expect(m.of(s)(tower, 1, 1400)?.stretch).toBe(1);
  });
});

describe('v2 live raid: when the field is drawn again', () => {
  it('the field key changes with a fall, a broken wall, a sprung trap or a revealed gun, and with nothing else', () => {
    const s = fresh();
    const first = fieldKey(s);
    s.buildings[0]!.hp -= 1;
    expect(fieldKey(s)).toBe(first);
    const seen = new Set([first]);
    const next = () => { const k = fieldKey(s); expect(seen.has(k)).toBe(false); seen.add(k); };
    s.buildings[0]!.alive = false; next();
    s.walls[s.walls.findIndex((hp) => hp > 0)] = 0; next();
    s.traps[0]!.armed = false; next();
    const hidden = s.buildings.find((b) => !b.revealed);
    if (hidden) { hidden.revealed = true; next(); }
  });
});

/** The haul's rocket (owner 2026-12-17): it fills with what was taken, against all the raid could carry off. */
describe('how full the cargo rocket is', () => {
  const most = { ALLOY: 1000, CRYSTAL: 1000, DEUTERIUM: 20 };
  it('is what was taken over what could be, empty before and full at the top', () => {
    expect(cargoFill({ ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, most)).toBe(0);
    expect(cargoFill({ ALLOY: 500, CRYSTAL: 510, DEUTERIUM: 0 }, most)).toBeCloseTo(1010 / 2020, 9);
    expect(cargoFill(most, most)).toBe(1);
  });

  it('never runs past full, and a raid with nothing to take is empty', () => {
    expect(cargoFill({ ALLOY: 5000, CRYSTAL: 0, DEUTERIUM: 0 }, most)).toBe(1);
    expect(cargoFill({ ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 })).toBe(0);
  });
});
