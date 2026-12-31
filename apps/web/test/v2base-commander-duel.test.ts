import { describe, expect, it } from 'vitest';
import type { CommanderHull } from '@astera/rules/base2d';
import { BASE_SIDES, MEYDAN, fieldToWorld, sampleKm5Base, sampleShips, type BaseSide, type BattleCommander, type FieldShip, type FleetShip } from '@astera/rules/siege2d';
import { battleCues } from '../src/v2base/battleSound.js';
import { fieldFrame, fieldMoments, siegeFrame, type Frame } from '../src/v2base/battleView.js';
import { ISO, screenOf, tacticalPose, type Pose } from '../src/v2base/cameraView.js';
import { CommanderFxWatcher, commanderFallMotes, edgeMotes, heroActiveMotes, heroShockMotes, WALL_PLATES, wallBreaks, wallHeld } from '../src/v2base/commanderBattleFx.js';
import { advanceLive, beginBattle, chooseSide, confirmSide, moveShip, placeAt, scoutSession, triggerHeroAbility, type LiveRaid } from '../src/v2base/liveRaid.js';
import type { SiegeMoment } from '../src/v2base/siegeView.js';
import { FIELD } from '../src/v2base/terrain.js';
import { commitWhole } from './wholeFleet.js';

/** THE TWO COMMANDER SHIPS IN THE FIGHT (phase 14 D2): the camera keeps mine, a stronger blow reads, an ability is drawn where it landed. */
const layout = sampleKm5Base();
const FRONT = MEYDAN.depth - MEYDAN.deploy;
const SIZE = { width: 350, height: 812 }, HUD = { top: 75, bottom: 235 };

function fight(mine: BattleCommander, theirs: BattleCommander | null, over: { side?: BaseSide; fleet?: FleetShip[]; held?: FleetShip[]; at?: { x: number; y: number } } = {}): LiveRaid {
  const s = scoutSession({ raidId: 'r', layout, fleet: over.fleet ?? sampleShips('SWARM', 1, 2), commander: mine });
  chooseSide(s, over.side ?? 'S');
  confirmSide(s);
  if (over.at) { placeAt(s, over.at.x, over.at.y); moveShip(s, -1, over.at.x, over.at.y); }
  commitWhole(s);
  beginBattle(s, { seed: 5, layout, garrisons: [{ buildingId: 'h', ships: over.held ?? sampleShips('BULWARK', 1, 2) }], formation: 'STANDARD', attackerCommander: mine, ...(theirs ? { defenderCommander: theirs } : {}) });
  return s;
}
const on = (frame: Frame, pose: Pose, at: { x: number; y: number }) => screenOf({ x: frame.x - FIELD, z: frame.y - FIELD, zoom: frame.zoom, pose }, SIZE, { x: at.x - FIELD, y: 0, z: at.y - FIELD });
function inSight(at: { x: number; y: number }, why: string): void {
  expect(at.x, why).toBeGreaterThanOrEqual(24);
  expect(at.x, why).toBeLessThanOrEqual(SIZE.width - 24);
  expect(at.y, why).toBeGreaterThanOrEqual(HUD.top + 24);
  expect(at.y, why).toBeLessThanOrEqual(SIZE.height - HUD.bottom - 24);
}

describe('the camera keeps my Commander Ship in the picture', () => {
  it('as the fight opens, wherever it was put in a fleet too large for the screen', () => {
    const fleet = [...sampleShips('BULWARK', 1, 14), ...sampleShips('SWARM', 1, 14)];
    for (const side of BASE_SIDES) for (const x of [3, MEYDAN.width - 3]) {
      const s = fight({ hull: 'AKINCI', level: 1 }, null, { side, fleet, held: fleet, at: { x, y: MEYDAN.depth - 2 } });
      const u = s.battle!.field.ships.find((v) => v.commander)!;
      inSight(on(fieldFrame(s.battle!, SIZE, HUD)!, tacticalPose(side), fieldToWorld(side, u.x, u.y)), `${side} ${String(x)}`);
    }
  });
  it('and as the siege opens, whichever side it comes from', () => {
    for (const side of BASE_SIDES) {
      const s = fight({ hull: 'HISAR', level: 5 }, null, { side, held: [] });
      for (let i = 0; i < 6000 && s.battle!.phase !== 'SIEGE'; i++) advanceLive(s, 1000 / 30);
      const u = s.battle!.siege.units.find((v) => v.commander)!;
      expect(u.alive).toBe(true);
      inSight(on(siegeFrame(s.battle!, SIZE, HUD)!, ISO, u), side);
    }
  });
});

describe('a blow of the ship that beats the other', () => {
  const pair = (mine: CommanderHull, theirs: CommanderHull) => {
    const s = fight({ hull: mine, level: 2 }, { hull: theirs, level: 2 });
    const of = (team: FieldShip['team']) => s.battle!.field.ships.find((u) => u.commander && u.team === team)!.idx;
    return { s, a: of('ATTACK'), d: of('DEFENSE') };
  };
  it('is marked, from either side; the weaker one\'s and a fleet ship\'s are not', () => {
    const { s, a, d } = pair('HISAR', 'AKINCI');
    const other = s.battle!.field.ships.find((u) => !u.commander && u.team === 'DEFENSE')!.idx;
    const [strong, weak, plain] = fieldMoments(s.battle!, [{ kind: 'HIT', by: a, to: d, amount: 40 }, { kind: 'HIT', by: d, to: a, amount: 8 }, { kind: 'HIT', by: a, to: other, amount: 40 }]);
    expect(strong).toMatchObject({ kind: 'HIT', edge: true, foe: false });
    expect(weak).not.toHaveProperty('edge');
    expect(plain).not.toHaveProperty('edge');
    const back = pair('KILAVUZ', 'AKINCI');
    expect(fieldMoments(back.s.battle!, [{ kind: 'HIT', by: back.d, to: back.a, amount: 40 }])[0]).toMatchObject({ edge: true, foe: true });
  });
  it('is drawn in its side\'s colour and heard', () => {
    const hit = (foe: boolean): SiegeMoment => ({ kind: 'HIT', by: 'BULWARK', from: 0, to: 1, x0: 0, y0: 0, x1: 4, y1: 0, amount: 40, weight: 0.05, foe, edge: true });
    const ours = edgeMotes(hit(false), [0, 0, 2], [4, 0, 2]), theirs = edgeMotes(hit(true), [0, 0, 2], [4, 0, 2]);
    expect(ours.length).toBeGreaterThan(0);
    expect(ours.map((m) => m.color)).not.toEqual(theirs.map((m) => m.color));
    expect(battleCues([hit(false)], () => 0)[0]?.cue).toBe('strike');
  });
});

describe('an ability is drawn on what it struck', () => {
  /** Run until the button is open, press it, and say what the watcher tells of it. */
  function cast(s: LiveRaid): { m: SiegeMoment; before: Map<number, number> } {
    const watch = new CommanderFxWatcher();
    const levels = (): Map<number, number> => new Map(s.battle!.field.ships.map((u) => [u.idx, u.hp + u.barrier]));
    for (let i = 0; i < 3000; i++) {
      watch.observe(s.battle!);
      const before = levels();
      if (triggerHeroAbility(s)) {
        advanceLive(s, 1000 / 30 + 0.5);
        const m = watch.observe(s.battle!).find((x) => x.kind === 'HERO_ACTIVE');
        if (m) return { m, before };
      }
      advanceLive(s, 1000 / 30 + 0.5);
    }
    throw new Error('never cast');
  }
  /** Hisar with its wall just called up; `look` shows the watcher the battle, `pass` lets ticks go by for the picture alone. */
  const walled = (foes = 3) => {
    const s = fight({ hull: 'HISAR', level: 3 }, null, { held: sampleShips('BULWARK', foes, foes) });
    for (let i = 0; i < 190; i++) advanceLive(s, 1000 / 30);
    const fx = new CommanderFxWatcher();
    fx.observe(s.battle!);
    expect(triggerHeroAbility(s)).not.toBeNull();
    advanceLive(s, 1000 / 30);
    fx.observe(s.battle!);
    const u = s.battle!.field.ships.find((v) => v.commander)!, at = fieldToWorld('S', u.x, u.y);
    u.barrier = u.barrierMax;
    const drawn = [{ idx: u.idx, ship: u.ship, commander: u.commander!, team: u.team, ...at, health: 1, faded: false, h: 2 }];
    return { s, fx, u, at, drawn, look: () => fx.observe(s.battle!), pass: (n: number) => { s.battle!.tick += n; }, held: () => wallHeld(s.battle!, fx.walls, drawn, () => 0) };
  };
  it('a wall still up as the siege begins does not scatter off whichever ship has its number there', () => {
    const w = walled(1), b = w.s.battle!, rt = b.field.commanderRuntime!.ATTACK!;
    for (let i = 0; i < 9000 && b.phase === 'FIELD'; i++) {
      rt.activeLeft = 99;
      w.u.barrier = w.u.barrierMax;
      w.look();
      w.fx.takeBroken();
      expect(w.fx.walls.size).toBe(1);
      advanceLive(w.s, 1000 / 30);
    }
    expect(b.phase).toBe('SIEGE');
    w.look();
    expect(w.fx.takeBroken()).toEqual([]);
    expect(w.fx.walls.size).toBe(0);
  });
  it('Akıncı\'s four rockets all go to the one ship it struck', () => {
    const s = fight({ hull: 'AKINCI', level: 5 }, null, { held: sampleShips('BULWARK', 3, 3), at: { x: 20, y: FRONT + 1 } });
    const { m, before } = cast(s);
    const hurt = s.battle!.field.ships.filter((u) => u.team === 'DEFENSE').map((u) => ({ u, lost: before.get(u.idx)! - u.hp - u.barrier })).sort((a, b) => b.lost - a.lost)[0]!.u;
    expect(m.through).toHaveLength(1);
    const at = fieldToWorld('S', hurt.x, hurt.y);
    expect(Math.hypot(m.x1 - at.x, m.y1 - at.y)).toBeLessThan(1);
    const rockets = heroActiveMotes(m, [m.x0, m.y0, 2], [m.x1, m.y1, 2], 0).filter((x) => x.art === 'ROCKET');
    expect(rockets).toHaveLength(4);
    for (const r of rockets) expect(Math.hypot(r.to[0] - m.x1, r.to[1] - m.y1)).toBeLessThan(1);
  });
  it('Kılavuz\'s wave breaks on its mark and those round it, not round the ship', () => {
    const s = fight({ hull: 'KILAVUZ', level: 3 }, null, { held: sampleShips('BULWARK', 3, 3) });
    const { m } = cast(s);
    expect(m.through!.length).toBeGreaterThan(0);
    const armour = s.battle!.field.ships.filter((u) => u.team === 'DEFENSE' && u.shredded > 0).map((u) => fieldToWorld('S', u.x, u.y));
    for (const hit of m.through!) expect(Math.min(...armour.map((p) => Math.hypot(p.x - hit.x, p.y - hit.y)))).toBeLessThan(1);
  });
  it('Hisar\'s wall stands plate by plate before its bow, for as long as the rules hold it', () => {
    const w = walled();
    // Still going up it is drawn once, not twice.
    expect(w.held()).toEqual([]);
    w.pass(12);
    const plates = w.held();
    expect(plates).toHaveLength(WALL_PLATES);
    expect(new Set(plates.map((p) => p.mote.art))).toEqual(new Set(['PLATE']));
    // Yaw 0 looks along +y.
    for (const p of plates) expect(p.mote.from[1]).toBeGreaterThan(w.at.y);
    // No plate lies on another.
    for (const [i, a] of plates.entries()) for (const b of plates.slice(i + 1)) expect(Math.hypot(a.mote.from[0] - b.mote.from[0], a.mote.from[1] - b.mote.from[1])).toBeGreaterThan(a.mote.size[0] * 0.8);
  });
  it('a plate splits as the wall is shot at, then breaks off; what is left scatters when the wall ends', () => {
    const w = walled();
    w.pass(12);
    w.fx.takeBroken();
    w.u.barrier = w.u.barrierMax * 0.94;
    w.look();
    expect(w.fx.takeBroken().map((b) => b.how)).toEqual(['SPLIT']);
    expect(w.held().filter((p) => p.mote.art === 'SPLIT')).toHaveLength(1);
    expect(w.held()).toHaveLength(WALL_PLATES);
    w.u.barrier = w.u.barrierMax * 0.5;
    w.look();
    const gone = w.fx.takeBroken().filter((b) => b.how === 'GONE').length;
    expect(gone).toBeGreaterThan(0);
    expect(w.held()).toHaveLength(WALL_PLATES - gone);
    // The rules take it down: every plate still up flies off, once.
    w.s.battle!.field.commanderRuntime!.ATTACK!.activeLeft = 0;
    w.look();
    const down = w.fx.takeBroken();
    expect(down).toHaveLength(WALL_PLATES - gone);
    expect(new Set(down.map((b) => b.how))).toEqual(new Set(['DOWN']));
    expect(wallBreaks(down, w.drawn, () => 0).length).toBeGreaterThanOrEqual(down.length);
    expect(w.held()).toEqual([]);
    w.look();
    expect(w.fx.takeBroken()).toEqual([]);
  });
  it('none of the pictures is a growing ring or a soft disc, and none outlives 1.5 s', () => {
    const at: SiegeMoment = { kind: 'HERO_ACTIVE', by: 'HISAR', x0: 10, y0: 10, x1: 16, y1: 10, reach: 5, through: [{ x: 16, y: 10, delay: 0 }] };
    const all = [...(['AKINCI', 'HISAR', 'KILAVUZ'] as const).flatMap((by) => heroActiveMotes({ ...at, by }, [10, 10, 2], [16, 10, 2], 0)), ...heroShockMotes({ ...at, kind: 'HERO_SHOCK' }, [10, 10, 2], 0)];
    expect(all.filter((m) => ['WAVE', 'RING', 'BURST', 'DASHES', 'COUPLER', 'DUST'].includes(m.art))).toEqual([]);
    for (const m of all) expect(m.delay + m.life).toBeLessThanOrEqual(1.5);
  });
  it('a Commander Ship\'s fall is a longer one than a warship\'s, and ends in its wreck', () => {
    const motes = commanderFallMotes({ kind: 'LOSS', by: 'HUNTER', commander: true, x0: 10, y0: 10, x1: 10, y1: 10, foe: false }, [10, 10, 2.4], 0.4, 0);
    expect(motes.filter((m) => m.art === 'DEATH').length).toBe(1);
    expect(motes.filter((m) => m.art === 'BOOM').length).toBeGreaterThan(2);
    expect(motes.some((m) => m.art === 'COMET')).toBe(true);
    expect(motes.filter((m) => ['WAVE', 'RING', 'BURST'].includes(m.art))).toEqual([]);
  });
});
