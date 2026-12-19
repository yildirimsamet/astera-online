import { describe, expect, it } from 'vitest';
import type { ShipType } from '../src/base2d/ships.js';
import { DOME, createField, focusField, MEYDAN, stepField, TAUNT_RADIUS, type FieldShip, type FieldState } from '../src/siege2d/index.js';
import { dpsOn, KEEP, sense, span, THREAT_FADE, threatSide } from '../src/siege2d/mind/board.js';
import { command } from '../src/siege2d/mind/commander.js';

/**
 * THE COMMANDER (docs/savas-zekasi-plani-2026-12-16.md §5.2): one threat picture (what each ship takes a second after
 * armour, felt at once and fading slowly) and one allocator hand out the side's jobs — who mends whom, whom each
 * Guardian covers, who turns on a diver at the back line.
 */
type Place = [ShipType, number, number, number?];
const T = MEYDAN.tickRate;

/** A field laid out by hand; `fighting`: its groups have met the foe (the commander's jobs are for the fight). */
function field(attack: readonly Place[], defence: readonly Place[], fighting = true): FieldState {
  const fleet = (list: readonly Place[]) => list.map(([ship, , , hpLost]) => ({ ship, level: 1, hpLost: hpLost ?? 0 }));
  const places = (list: readonly Place[]) => list.map(([, x, y]) => ({ x, y }));
  const s = createField({
    seed: 1,
    attack: { fleet: fleet(attack), places: places(attack) },
    defence: { fleet: fleet(defence), formation: 'STANDARD', places: places(defence) },
  });
  if (fighting) for (const g of s.groups) g.engaged = true;
  return s;
}
const of = (s: FieldState, team: FieldShip['team'], ship: ShipType): FieldShip => s.ships.find((u) => u.team === team && u.ship === ship)!;
/** Put a foe next to a ship with its gun on it (`meant`: the ship a taunt drew that gun off). */
function strike(foe: FieldShip, mark: FieldShip, meant = -1): void {
  foe.x = mark.x + mark.radius + foe.radius + 0.5;
  foe.y = mark.y;
  foe.sy = mark.sy;
  foe.target = mark.idx;
  foe.drawnOff = meant;
  foe.stealth = 0;
}

describe('the board: what a ship takes under fire', () => {
  it('a blow counts after armour (the floor gets through) and slower when jammed', () => {
    const s = field([['BULWARK', 24, 50], ['SNIPER', 30, 58]], [['SWARM', 24, 10]]);
    const drone = of(s, 'DEFENSE', 'SWARM'), wall = of(s, 'ATTACK', 'BULWARK'), gun = of(s, 'ATTACK', 'SNIPER');
    expect(dpsOn(drone, gun, T)).toBeCloseTo((drone.hitDamage * T) / drone.attackTicks, 9);
    expect(dpsOn(drone, wall, T)).toBeCloseTo((Math.max(drone.hitDamage * 0.2, drone.hitDamage - wall.armor) * T) / drone.attackTicks, 9);
    drone.jammed = 10;
    expect(dpsOn(drone, gun, T)).toBeLessThan((drone.hitDamage * T) / drone.attackTicks);
  });

  it('a ship under fire feels the threat at once; when the fire stops it fades, it does not blink out', () => {
    const s = field([['SNIPER', 24, 58]], [['HUNTER', 24, 10]]);
    const gun = of(s, 'ATTACK', 'SNIPER'), hunter = of(s, 'DEFENSE', 'HUNTER');
    strike(hunter, gun);
    command(s, 'ATTACK', T);
    const felt = dpsOn(hunter, gun, T);
    expect(gun.threat).toBeCloseTo(felt, 9);
    hunter.target = -1;
    command(s, 'ATTACK', T);
    expect(gun.threat).toBeCloseTo(felt * THREAT_FADE, 9);
    for (let i = 0; i < 2 * T; i++) command(s, 'ATTACK', T);
    expect(gun.threat).toBeGreaterThan(0);
    expect(gun.threat).toBeLessThan(felt / 2);
  });
});

describe('the board: where the danger to a ship comes from', () => {
  it('a ship\'s threat side leans to the heavier gun that can reach it, not to the nearest foe', () => {
    const s = field([['SNIPER', 24, 50]], [['ASSASSIN', 17, 50], ['SWARM', 30, 50]]);
    const w = of(s, 'ATTACK', 'SNIPER');
    const drone = s.ships.find((u) => u.team === 'DEFENSE' && u.ship === 'SWARM')!;
    for (const d of s.ships.filter((u) => u.ship === 'SWARM' && u !== drone)) d.alive = false;
    drone.x = 28.5; drone.stealth = 0; of(s, 'DEFENSE', 'ASSASSIN').stealth = 0;
    expect(threatSide(s, w, T)!.x).toBeLessThan(0);
  });

  it('it turns smoothly: two like foes either side, one a little nearer, and the side barely moves (no flip to the nearer one)', () => {
    const s = field([['SNIPER', 24, 50]], [['HUNTER', 18, 50], ['HUNTER', 30, 50]]);
    const w = of(s, 'ATTACK', 'SNIPER');
    const [l, r] = s.ships.filter((u) => u.team === 'DEFENSE');
    l!.y = 49; l!.sy = l!.y - MEYDAN.depth / 2; r!.y = 49; r!.sy = r!.y - MEYDAN.depth / 2;
    const before = threatSide(s, w, T)!;
    r!.x -= 0.2;
    const after = threatSide(s, w, T)!;
    expect(Math.abs(Math.atan2(after.sy, after.x) - Math.atan2(before.sy, before.x))).toBeLessThan(Math.PI / 6);
  });

  it('with no foe in sight there is no threat side', () => {
    const s = field([['SNIPER', 24, 50]], [['ASSASSIN', 17, 10]]);
    of(s, 'DEFENSE', 'ASSASSIN').stealth = 99;
    expect(threatSide(s, of(s, 'ATTACK', 'SNIPER'), T)).toBeUndefined();
  });
});

describe('the board: fire a taunt draws off', () => {
  it('fire a taunt draws off a ship is still aimed at that ship, though it hits the tank: the ship takes none of it', () => {
    const s = field([['SNIPER', 13, 55], ['BULWARK', 14, 52]], [['HUNTER', 24, 10]]);
    const gun = of(s, 'ATTACK', 'SNIPER'), g = of(s, 'ATTACK', 'BULWARK'), hunter = of(s, 'DEFENSE', 'HUNTER');
    strike(hunter, g, gun.idx);
    const { aimed, strikers } = sense(s, 'ATTACK', T);
    expect(gun.threat).toBe(0);
    expect(aimed.get(gun.idx)).toEqual([hunter]);
    expect(aimed.get(g.idx) ?? []).toEqual([]);
    expect(strikers.get(g.idx)).toEqual([hunter]);
  });

  it('a taunt works on every decision: a gun already on a ship turns to a tank that comes beside it, holds on it a little past the taunt\'s reach, and goes back once the tank is gone', () => {
    const s = field([['SNIPER', 20, 40], ['BULWARK', 40, 60]], [['HUNTER', 19, 33]]);
    const gun = of(s, 'ATTACK', 'SNIPER'), g = of(s, 'ATTACK', 'BULWARK'), hunter = of(s, 'DEFENSE', 'HUNTER');
    const put = (u: FieldShip, x: number, y: number): void => { u.x = x; u.y = y; u.sy = y - MEYDAN.depth / 2; };
    const beside = (d: number): void => { put(g, gun.x + d, gun.y); };
    stepField(s); stepField(s);
    expect(hunter.target).toBe(gun.idx);
    beside(TAUNT_RADIUS - 1);
    stepField(s);
    expect([hunter.target, hunter.drawnOff]).toEqual([g.idx, gun.idx]);
    beside(TAUNT_RADIUS * (1 + KEEP) - 0.3);
    stepField(s);
    expect([hunter.target, hunter.drawnOff]).toEqual([g.idx, gun.idx]);
    put(g, 40, 60);
    stepField(s);
    expect([hunter.target, hunter.drawnOff]).toEqual([gun.idx, -1]);
  });

  it('a gun not drawn yet is not taunted by a tank outside the taunt\'s reach', () => {
    const s = field([['SNIPER', 20, 40], ['BULWARK', 40, 60]], [['HUNTER', 19, 33]]);
    const gun = of(s, 'ATTACK', 'SNIPER'), g = of(s, 'ATTACK', 'BULWARK'), hunter = of(s, 'DEFENSE', 'HUNTER');
    stepField(s);
    g.x = gun.x + TAUNT_RADIUS + 0.4; g.y = gun.y; g.sy = gun.sy;
    stepField(s);
    expect([hunter.target, hunter.drawnOff]).toEqual([gun.idx, -1]);
  });

  it('a shot a taunt draws off remembers whom it was meant for; a gun on a mark of its own choosing remembers nobody', () => {
    // Hunters close on a light Sniper with a Bulwark beside it: their pick is the Sniper, the taunt draws them off
    const s = field([['SNIPER', 20, 40], ['BULWARK', 23, 40], ['SNIPER', 34, 56]], [['HUNTER', 19, 33], ['HUNTER', 22, 33]]);
    stepField(s);
    const g = of(s, 'ATTACK', 'BULWARK'), meant = s.ships.find((u) => u.ship === 'SNIPER' && u.x < 30)!;
    for (const h of s.ships.filter((u) => u.ship === 'HUNTER')) {
      expect(h.target).toBe(g.idx);
      expect(h.drawnOff).toBe(meant.idx);
    }
    for (const u of s.ships.filter((o) => o.ship === 'SNIPER')) expect(u.drawnOff).toBe(-1);
  });
});

describe('the commander\'s pace', () => {
  it('a side\'s commander thinks twice a second (plan §5.2), both sides on the same tick: a new wound waits for its next thought', () => {
    const s = field([['REPAIR', 24, 58], ['BULWARK', 20, 50], ['SNIPER', 28, 54]], [['HUNTER', 24, 6]]);
    const m = of(s, 'ATTACK', 'REPAIR'), wall = of(s, 'ATTACK', 'BULWARK'), gun = of(s, 'ATTACK', 'SNIPER');
    stepField(s);
    expect(m.target).toBe(wall.idx);
    gun.hp = gun.maxHp * 0.2;
    for (let i = 1; i < T / 2; i++) stepField(s);
    expect(m.target).toBe(wall.idx);
    stepField(s);
    expect(m.target).toBe(gun.idx);
  });
});

describe('the commander hands out the jobs', () => {
  it('with nobody hurt and nobody under fire, a mender stands by its side\'s most armoured ship', () => {
    const s = field([['REPAIR', 24, 58], ['SNIPER', 12, 58], ['BULWARK', 30, 48]], [['HUNTER', 24, 10]]);
    command(s, 'ATTACK', T);
    expect(of(s, 'ATTACK', 'REPAIR').target).toBe(of(s, 'ATTACK', 'BULWARK').idx);
  });

  it('a mender goes to a whole ship under fire (it will need mending) rather than wait by a quiet one', () => {
    const s = field([['REPAIR', 24, 58], ['SNIPER', 12, 58], ['BULWARK', 30, 48]], [['HUNTER', 24, 10]]);
    strike(of(s, 'DEFENSE', 'HUNTER'), of(s, 'ATTACK', 'SNIPER'));
    command(s, 'ATTACK', T);
    expect(of(s, 'ATTACK', 'REPAIR').target).toBe(of(s, 'ATTACK', 'SNIPER').idx);
  });

  it('menders spread over the hurt, one on each, before two mend one (owner 2026-12-17: "balık sürüsü gibi" no)', () => {
    const s = field([['REPAIR', 22, 56], ['REPAIR', 26, 56], ['BULWARK', 16, 50], ['BULWARK', 24, 50], ['BULWARK', 32, 50]], [['HUNTER', 24, 6]]);
    const [x, y, z] = s.ships.filter((u) => u.ship === 'BULWARK');
    x!.hp = x!.maxHp * 0.4; y!.hp = y!.maxHp * 0.7; z!.hp = z!.maxHp * 0.85;
    command(s, 'ATTACK', T);
    const on = s.ships.filter((u) => u.ship === 'REPAIR').map((u) => u.target);
    expect(new Set(on).size).toBe(2);
    expect(on).toContain(x!.idx);
    expect(on).toContain(y!.idx);
  });

  it('with one ship hurt, or the rest only scratched, the menders mend it together', () => {
    const s = field([['REPAIR', 22, 56], ['REPAIR', 26, 56], ['BULWARK', 16, 50], ['BULWARK', 32, 50]], [['HUNTER', 24, 6]]);
    const [x, y] = s.ships.filter((u) => u.ship === 'BULWARK');
    x!.hp = x!.maxHp * 0.4;
    command(s, 'ATTACK', T);
    expect(s.ships.filter((u) => u.ship === 'REPAIR').map((u) => u.target)).toEqual([x!.idx, x!.idx]);
    y!.hp = y!.maxHp * 0.95;
    command(s, 'ATTACK', T);
    expect(s.ships.filter((u) => u.ship === 'REPAIR').map((u) => u.target)).toEqual([x!.idx, x!.idx]);
  });

  it('a Guardian takes its post by the most valuable group of its side, not by a lone ship under fire (owner 2026-12-17: B); its guns are its own', () => {
    const s = field([['GUARDIAN', 24, 50], ['HUNTER', 34, 50], ['SNIPER', 14, 58], ['SNIPER', 16.2, 58]], [['ASSASSIN', 24, 10]]);
    strike(of(s, 'DEFENSE', 'ASSASSIN'), of(s, 'ATTACK', 'HUNTER'));
    command(s, 'ATTACK', T);
    const g = of(s, 'ATTACK', 'GUARDIAN');
    const guns = s.ships.filter((u) => u.ship === 'SNIPER');
    expect(guns.map((u) => u.idx)).toContain(g.ward);
    const w = s.ships[g.ward]!;
    for (const u of guns) expect(span(w.x + g.postX - u.x, w.sy + g.postSy - u.sy)).toBeLessThanOrEqual(DOME.radius);
    expect(g.peel).toBe(-1);
  });

  it('two Guardians cover two groups, not one twice (owner 2026-12-17: "hepsi aynı kalabalığı mı?"); with nothing left to cover the second takes no post', () => {
    const s = field([['GUARDIAN', 24, 52], ['GUARDIAN', 25, 55], ['SNIPER', 12, 58], ['SNIPER', 14.2, 58], ['SNIPER', 34, 58], ['SNIPER', 36.2, 58]], [['HUNTER', 24, 6]]);
    command(s, 'ATTACK', T);
    const [g1, g2] = s.ships.filter((u) => u.ship === 'GUARDIAN');
    const post = (g: FieldShip) => ({ x: s.ships[g.ward]!.x + g.postX, sy: s.ships[g.ward]!.sy + g.postSy });
    const p1 = post(g1!), p2 = post(g2!);
    expect(Math.sign(p1.x - 24)).not.toBe(Math.sign(p2.x - 24));
    expect(span(p1.x - p2.x, p1.sy - p2.sy)).toBeGreaterThan(2 * DOME.radius);
    const one = field([['GUARDIAN', 24, 52], ['GUARDIAN', 25, 55], ['SNIPER', 12, 58], ['SNIPER', 14.2, 58]], [['HUNTER', 24, 6]]);
    command(one, 'ATTACK', T);
    expect(one.ships.filter((u) => u.ship === 'GUARDIAN').map((u) => u.ward >= 0).sort()).toEqual([false, true]);
  });

  it('a Guardian lets go a post its ship has backed into the far end: it keeps a post only while it is one it could take', () => {
    // the Guardian at its post behind the EMP, toward its own far end, where the EMP has backed off to
    const s = field([['GUARDIAN', 24, 61.7], ['EMP', 24, 59]], [['HUNTER', 24, 6]]);
    const g = of(s, 'ATTACK', 'GUARDIAN'), emp = of(s, 'ATTACK', 'EMP');
    g.ward = emp.idx; g.postX = 0; g.postSy = emp.radius + g.radius + 0.6;
    command(s, 'ATTACK', T);
    expect(emp.sy + g.postSy).toBeLessThanOrEqual(MEYDAN.depth / 2 - g.radius - 3);
  });

  it('a Guardian keeps its post when fire falls on a ship elsewhere: it does not chase the fire (owner 2026-12-17: B)', () => {
    const s = field([['GUARDIAN', 14, 52], ['SNIPER', 13, 55], ['SHREDDER', 36, 58]], [['HUNTER', 24, 10], ['ASSASSIN', 30, 10]]);
    const g = of(s, 'ATTACK', 'GUARDIAN'), gun = of(s, 'ATTACK', 'SNIPER');
    command(s, 'ATTACK', T);
    expect(g.ward).toBe(gun.idx);
    strike(of(s, 'DEFENSE', 'ASSASSIN'), of(s, 'ATTACK', 'SHREDDER'));
    strike(of(s, 'DEFENSE', 'HUNTER'), of(s, 'ATTACK', 'SHREDDER'));
    for (let i = 0; i < 3 * T; i++) command(s, 'ATTACK', T);
    expect(g.ward).toBe(gun.idx);
  });

  it('a ship holds what it does half again as firmly as anything new (`KEEP`, measured 2026-12-17: the shake stops falling there, the herd and wasted shots keep rising past it)', () => {
    expect(KEEP).toBe(0.5);
  });

  it('a mender keeps its patient unless another is a quarter again as worth mending: menders hold more lightly than targets (a firmer hold herds them, measured 2026-12-17)', () => {
    const s = field([['REPAIR', 24, 52], ['BULWARK', 21, 50], ['BULWARK', 27, 50]], [['HUNTER', 24, 6]]);
    const [a, b] = s.ships.filter((u) => u.ship === 'BULWARK'), m = of(s, 'ATTACK', 'REPAIR');
    const hurt = (u: FieldShip, share: number): void => { u.hp = u.maxHp * (1 - share); };
    hurt(a!, 0.2);
    hurt(b!, 0.2 * 1.2);
    m.target = a!.idx;
    command(s, 'ATTACK', T);
    expect(m.target).toBe(a!.idx);
    hurt(b!, 0.2 * 1.3);
    command(s, 'ATTACK', T);
    expect(m.target).toBe(b!.idx);
  });

  it('a Guardian keeps its post unless another holds half again as much worth under its dome (plan §5.2: it must cross over to it)', () => {
    // a lone Sniper one side; the other side two ships one dome covers; the Guardian about as far from either post
    const pair = (other: ShipType): { s: FieldState; g: FieldShip; a: FieldShip } => {
      const s = field([['SNIPER', 14, 50], ['SNIPER', 34, 49], [other, 34, 51.5], ['GUARDIAN', 24, 50]], [['HUNTER', 24, 6]]);
      const g = of(s, 'ATTACK', 'GUARDIAN'), a = s.ships.find((u) => u.ship === 'SNIPER')!;
      g.ward = a.idx; g.postX = a.radius + g.radius + 0.6; g.postSy = 0;
      command(s, 'ATTACK', T);
      return { s, g, a };
    };
    // a Sniper and a tank (it draws fire itself): not half again a Sniper's worth
    const kept = pair('BULWARK');
    expect(kept.g.ward).toBe(kept.a.idx);
    // two Snipers: twice
    const moved = pair('SNIPER');
    expect(moved.g.ward).not.toBe(moved.a.idx);
  });

  it('a Shield screens a ship whose far fire its taunt already draws: the job is being done, not gone (else it runs off and the fire comes back)', () => {
    const s = field([['SHIELD', 24, 50], ['LANCER', 24, 53]], [['SNIPER', 24, 20]]);
    const shield = of(s, 'ATTACK', 'SHIELD'), lancer = of(s, 'ATTACK', 'LANCER'), gun = of(s, 'DEFENSE', 'SNIPER');
    gun.target = shield.idx;
    gun.drawnOff = lancer.idx;
    command(s, 'ATTACK', T);
    expect(shield.ward).toBe(lancer.idx);
  });

  it('a diver at the back line draws the nearest fighter; a ship under a focus order keeps to its order', () => {
    const s = field([['HUNTER', 30, 52], ['BULWARK', 20, 52], ['SNIPER', 24, 58]], [['ASSASSIN', 24, 10], ['SHIELD', 10, 10]]);
    const diver = of(s, 'DEFENSE', 'ASSASSIN'), hunter = of(s, 'ATTACK', 'HUNTER'), wall = of(s, 'ATTACK', 'BULWARK');
    strike(diver, of(s, 'ATTACK', 'SNIPER'));
    focusField(s, [hunter.fleetIdx], [of(s, 'DEFENSE', 'SHIELD').fleetIdx]);
    command(s, 'ATTACK', T);
    expect(hunter.peel).toBe(-1);
    expect(wall.peel).toBe(diver.idx);
  });

  it('peel is the front\'s job: a flanker (an Assassin, off to dive the foe\'s back line) is not called back, a front fighter is', () => {
    const s = field([['ASSASSIN', 26, 55], ['BULWARK', 20, 48], ['SNIPER', 24, 58]], [['ASSASSIN', 24, 10]]);
    const diver = of(s, 'DEFENSE', 'ASSASSIN'), own = of(s, 'ATTACK', 'ASSASSIN'), wall = of(s, 'ATTACK', 'BULWARK');
    strike(diver, of(s, 'ATTACK', 'SNIPER'));
    command(s, 'ATTACK', T);
    expect(own.peel).toBe(-1);
    expect(wall.peel).toBe(diver.idx);
  });

  it('a cloaked diver draws nobody: what cannot be seen cannot be struck', () => {
    const s = field([['HUNTER', 30, 52], ['SNIPER', 24, 58]], [['ASSASSIN', 24, 10]]);
    const diver = of(s, 'DEFENSE', 'ASSASSIN');
    strike(diver, of(s, 'ATTACK', 'SNIPER'));
    diver.stealth = 30;
    command(s, 'ATTACK', T);
    expect(of(s, 'ATTACK', 'HUNTER').peel).toBe(-1);
  });
});

describe('the Guardian\'s place', () => {
  it('a Guardian keeps station on a moving ward (Reynolds\' offset pursuit): it moves with it, never stopping and starting', () => {
    const s = field([['SNIPER', 24, 60], ['GUARDIAN', 24, 57.2]], [['BULWARK', 24, 4]]);
    const w = of(s, 'ATTACK', 'SNIPER'), g = of(s, 'ATTACK', 'GUARDIAN');
    let stops = 0, far = 0;
    for (let i = 0; i < 3 * T; i++) {
      stepField(s);
      if (i < T / 2) continue;
      if (span(w.vx, w.vy) > 0.5 && span(g.vx, g.vy) < 0.25 * g.speed) stops++;
      if (span(g.x - w.x, g.sy - w.sy) > DOME.radius) far++;
    }
    expect(g.ward).toBe(w.idx);
    expect([stops, far]).toEqual([0, 0]);
  });


  it('a Guardian marching with its group takes no ward until the group meets the foe; then it takes one at its side\'s next thought', () => {
    const s = field([['BULWARK', 24, 42], ['GUARDIAN', 24, 45], ['SNIPER', 24, 50]], [['HUNTER', 24, 6]], false);
    const g = of(s, 'ATTACK', 'GUARDIAN');
    stepField(s);
    expect(g.ward).toBe(-1);
    for (let i = 0; i < 20 * T && !s.groups[g.group]!.engaged; i++) stepField(s);
    expect(s.groups[g.group]!.engaged).toBe(true);
    for (let i = 0; i < T / 2; i++) stepField(s);
    expect(g.ward).toBeGreaterThanOrEqual(0);
  });
});
