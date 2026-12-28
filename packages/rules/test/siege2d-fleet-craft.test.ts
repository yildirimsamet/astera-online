import { beforeAll, describe, expect, it } from 'vitest';
import { MEYDAN, MIND_SCENARIOS, PULSE, createField, focusField, mindScenarioField, stepField, type FieldShip, type FieldState, type FleetShip } from '../src/siege2d/index.js';
import { gapOf, rendezvous, span } from '../src/siege2d/mind/board.js';
import { measure, metricBattles, pct, type FleetMetrics } from './fleetMetrics.js';

/**
 * THE FLEET'S CRAFT (docs/savas-zekasi-plani-2026-12-16.md §6): every ship does its own job well and the fleet plays
 * as a team. The fleet gates are measured over the same 300 battles (`fleetMetrics.ts`, seeds 1–3: five fleets × two
 * formations, both ways round). The numbers are the plan's targets; a gate is never loosened to pass. One seed alone is
 * within luck of the line: v4.2 passed on seed 1 and failed two gates on seed 2 (measured 2026-12-22), so three count.
 */
let m: FleetMetrics;
beforeAll(() => { m = measure(metricBattles([1, 2, 3])); }, 300_000);

const perMinute = (n: number, seconds: number): number => n / Math.max(1e-9, seconds / 60);

describe('F1 flow: a ship commits to its choice and its nose does not shake', () => {
  // A shake is what a player sees (docs/savas-zekasi-plani-2026-12-16.md §9): the nose swings ≥ 3° one way, back, and
  // back again within 0.75 s. Mender and Guardian moves are F2's work (who mends whom, where the Guardian stands).
  // Owner 2026-12-17 (question 12): two and a half a minute (the drones' 2.2, mostly a target dying and the next one
  // turned to, is fine). Owner 2026-12-18 (question 17): a Hunter three — a fast gun picking light prey at every shot
  // and sent at divers on its back line.
  it('no kind of ship shakes its nose more than two and a half times a minute (Hunter 3)', () => {
    for (const [ship, p] of Object.entries(m.ships)) {
      if (ship === 'REPAIR' || ship === 'GUARDIAN') continue;
      expect(perMinute(p.noseShakes, p.seconds), ship).toBeLessThanOrEqual(ship === 'HUNTER' ? 3 : 2.5);
    }
  });

  // Owner 2026-12-23: not counted between a side's last two ships (fleetMetrics.ts).
  it('a ship does not dither: target A, B, then A again within 2 s at most once a minute', () => {
    for (const [ship, p] of Object.entries(m.ships)) expect(perMinute(p.pingPongs, p.seconds), ship).toBeLessThanOrEqual(1);
  });

  // Owner 2026-12-18 (question 17): a Hunter 10, for the same job as above.
  it('a ship keeps its target: at most 8 switches a minute away from one alive, in sight and not doomed (Swarm drones 12, Hunter 10)', () => {
    for (const [ship, p] of Object.entries(m.ships)) {
      expect(perMinute(p.targetSwitches, p.seconds), ship).toBeLessThanOrEqual(ship === 'SWARM' ? 12 : ship === 'HUNTER' ? 10 : 8);
    }
  });
});

const fleet = (...ships: [FleetShip['ship'], number][]): FleetShip[] => ships.map(([ship, hpLost]) => ({ ship, level: 1, hpLost }));
/** The home side: one far gun so the field does not end at once. */
const far = { fleet: fleet(['SNIPER', 0]), formation: 'STANDARD' as const, places: [{ x: 24, y: 1 }] };
const healsTo = (s: FieldState, to: number, ticks: number): number => {
  let sum = 0;
  for (let t = 0; t < ticks; t++) { stepField(s); for (const e of s.events) if (e.kind === 'HEAL' && e.to === to) sum += e.amount; }
  return sum;
};

// Where a mender stands is its side's commander's (mind/commander.ts); where its mend lands is its own, as a gun's
// turret picks a target of chance (Endless Sky): its patient when the mend can land there, else the ship in its reach
// that lacks the most. Idle while a ship it can reach is hurt is a mend lost (docs/savas-zekasi-plani-2026-12-16.md §6).
describe('F2 mend: a mender spends its mend where it can land', () => {
  /** A mender at (24, 52) and ships of its side `[ship, hit points lost, x, y]`, after its side's first thought. */
  const ready = (...ships: [FleetShip['ship'], number, number, number][]): { s: FieldState; m: FieldShip; at: (i: number) => FieldShip } => {
    const s = createField({
      seed: 1,
      attack: { fleet: [...fleet(['REPAIR', 0]), ...fleet(...ships.map(([ship, lost]): [FleetShip['ship'], number] => [ship, lost]))], places: [{ x: 24, y: 52 }, ...ships.map(([, , x, y]) => ({ x, y }))] },
      defence: far,
    });
    stepField(s); // the commander thinks on the first tick, and not again for half a second
    const m = s.ships.find((u) => u.ship === 'REPAIR')!;
    m.cooldown = 0;
    const side = s.ships.filter((u) => u.team === 'ATTACK' && u !== m);
    return { s, m, at: (i) => side[i]! };
  };
  const mendsOn = (s: FieldState): number[] => { stepField(s); return s.events.flatMap((e) => (e.kind === 'HEAL' ? [e.to] : [])); };

  it('its patient whole, it mends the ship in its reach that lacks the most, and keeps its patient', () => {
    const { s, m, at } = ready(['BULWARK', 0, 20, 48], ['BULWARK', 30, 29, 47], ['BULWARK', 80, 28, 55]);
    m.target = at(0).idx;
    expect(mendsOn(s)).toEqual([at(2).idx]);
    expect(m.target).toBe(at(0).idx);
  });

  it('on its way to a patient out of reach, it mends a hurt ship it passes', () => {
    const { s, m, at } = ready(['BULWARK', 50, 24, 28], ['BULWARK', 30, 29, 47]);
    m.target = at(0).idx;
    expect(mendsOn(s)).toEqual([at(1).idx]);
    expect(m.target).toBe(at(0).idx);
  });

  it('its patient hurt and in reach, the mend is its patient\'s, though another in reach lacks more', () => {
    const { s, m, at } = ready(['BULWARK', 20, 20, 48], ['BULWARK', 80, 29, 47]);
    m.target = at(0).idx;
    expect(mendsOn(s)).toEqual([at(0).idx]);
  });

  it('with no hurt ship in its reach it mends nothing and stays ready', () => {
    const { s, m, at } = ready(['BULWARK', 50, 24, 28], ['BULWARK', 0, 29, 47]);
    m.target = at(0).idx;
    expect(mendsOn(s)).toEqual([]);
    expect(m.cooldown).toBe(0);
  });
});

// Zero-K's overkill prevention (docs/savas-zekasi-plani-2026-12-16.md F3): each ship keeps a ledger of the blows on
// their way to it — shots in flight (`incomingDmg`) and shots being aimed (`aimedDmg`) — at what each will take off
// after armour. A gun looses no shot at a ship the ledger already finishes; an aim begun is let go only for shots in
// flight, so two guns never let each other's aims go.
describe('F3 fire: no shot spent on a ship already finished', () => {
  /** Snipers at the bottom and a Bulwark with `hp` hit points in their reach. */
  const range = (snipers: number, hp: number): { s: FieldState; guns: FieldShip[]; wall: FieldShip } => {
    const s = createField({
      seed: 1,
      attack: { fleet: fleet(...Array.from({ length: snipers }, (): [FleetShip['ship'], number] => ['SNIPER', 0])), places: Array.from({ length: snipers }, (_, i) => ({ x: 20 + 4 * i, y: 50 })) },
      defence: { fleet: fleet(['BULWARK', 0]), formation: 'STANDARD', places: [{ x: 24, y: 30 }] },
    });
    const wall = s.ships.find((u) => u.ship === 'BULWARK')!;
    wall.hp = hp;
    return { s, guns: s.ships.filter((u) => u.ship === 'SNIPER'), wall };
  };
  const stepUntil = (s: FieldState, kind: string): void => {
    for (let t = 0; t < 10 * MEYDAN.tickRate; t++) { stepField(s); if (s.events.some((e) => e.kind === kind)) return; }
    throw new Error(`no ${kind}`);
  };

  it('a blow on its way counts at what it takes off after armour: while aimed, in flight, and not once landed', () => {
    const { s, guns, wall } = range(1, 400);
    const toll = guns[0]!.hitDamage - wall.armor;
    stepUntil(s, 'AIM');
    expect(wall.aimedDmg).toBeCloseTo(toll, 9);
    expect(wall.incomingDmg).toBe(0);
    stepUntil(s, 'SHOT');
    expect(wall.aimedDmg).toBe(0);
    expect(wall.incomingDmg).toBeCloseTo(toll, 9);
    stepUntil(s, 'HIT');
    expect(wall.incomingDmg).toBeCloseTo(0, 9);
  });

  it('of two guns on a ship one blow finishes, one fires and the other holds', () => {
    const { s, wall } = range(2, 30);
    let shots = 0;
    for (let t = 0; t < 4 * MEYDAN.tickRate && wall.alive; t++) {
      stepField(s);
      shots += s.events.filter((e) => e.kind === 'SHOT' && e.to === wall.idx).length;
    }
    expect(wall.alive).toBe(false);
    expect(shots).toBe(1);
  });

  it('an aim is let go, ready to fire again, once shots in flight will finish its mark', () => {
    const { s, guns, wall } = range(1, 100);
    stepUntil(s, 'AIM');
    const gun = guns[0]!;
    s.bolts.push({ by: gun.idx, to: wall.idx, land: s.tick + 20, blow: 200, toll: 200, blocked: false, cleaveTargets: 1, cleaveRadius: 0, shred: 0, shredTicks: 0 });
    wall.incomingDmg += 200;
    stepField(s);
    expect(gun.aiming).toBe(0);
    expect(gun.cooldown).toBe(0);
    expect(wall.aimedDmg).toBe(0);
    expect(s.events.some((e) => e.kind === 'SHOT')).toBe(false);
  });

  it('a gun keeps its target while another gun\'s aim would finish it, holding its fire; it leaves it only for shots in flight', () => {
    const s = createField({
      seed: 1,
      attack: { fleet: fleet(['SNIPER', 0], ['SNIPER', 0]), places: [{ x: 20, y: 50 }, { x: 24, y: 50 }] },
      defence: { fleet: fleet(['BULWARK', 0], ['BULWARK', 0]), formation: 'STANDARD', places: [{ x: 22, y: 30 }, { x: 34, y: 30 }] },
    });
    const wall = s.ships.find((u) => u.ship === 'BULWARK')!;
    wall.hp = 30;
    const [a, b] = s.ships.filter((u) => u.ship === 'SNIPER') as [FieldShip, FieldShip];
    stepUntil(s, 'AIM');
    const aimer = a.aiming > 0 ? a : b, other = aimer === a ? b : a;
    expect(other.target).toBe(wall.idx);
    expect(other.aiming).toBe(0);
    stepField(s);
    expect(other.target).toBe(wall.idx);
  });

  it('a gun that falls mid-aim takes its aim out of the ledger', () => {
    const { s, guns, wall } = range(1, 400);
    stepUntil(s, 'AIM');
    const gun = guns[0]!;
    gun.hp = 1;
    s.bolts.push({ by: wall.idx, to: gun.idx, land: s.tick + 1, blow: 50, toll: 50, blocked: false, cleaveTargets: 1, cleaveRadius: 0, shred: 0, shredTicks: 0 });
    stepField(s); stepField(s);
    expect(gun.alive).toBe(false);
    expect(wall.aimedDmg).toBe(0);
  });
});

type Spot = [FleetShip['ship'], number, number];
/**
 * Ships stood where named (after the line-up, so they may stand close), every group already in the fight. A side's
 * ships come in the order named.
 */
const scene = (attack: readonly Spot[], defence: readonly Spot[]): { s: FieldState; a: FieldShip[]; d: FieldShip[] } => {
  const spread = (n: number, y: number) => Array.from({ length: n }, (_, i) => ({ x: 4 + 5 * i, y }));
  const s = createField({
    seed: 1,
    attack: { fleet: fleet(...attack.map(([t]): [FleetShip['ship'], number] => [t, 0])), places: spread(attack.length, 60) },
    defence: { fleet: fleet(...defence.map(([t]): [FleetShip['ship'], number] => [t, 0])), formation: 'STANDARD', places: spread(defence.length, 4) },
  });
  for (const g of s.groups) g.engaged = true;
  const a = s.ships.filter((u) => u.team === 'ATTACK'), d = s.ships.filter((u) => u.team === 'DEFENSE');
  const put = (u: FieldShip, [ship, x, y]: Spot): void => { expect(u.ship).toBe(ship); u.x = x; u.y = y; };
  a.forEach((u, i) => { put(u, attack[i]!); });
  d.forEach((u, i) => { put(u, defence[i]!); });
  return { s, a, d };
};
/** The ship a gun means to strike: its target, or the ship a taunt drew it off. */
const meant = (u: FieldShip): number => (u.drawnOff >= 0 ? u.drawnOff : u.target);

// Each ship picks the foe its own weapon does the most to, the sooner the better (docs/savas-zekasi-plani-2026-12-16.md
// §5.3–5.4; Dual Utility / IAUS: the worth of a shot there × how soon it can fire there). Front ships and drones keep to
// the foe at hand; the guns with a job weigh it: the Hunter its prey, the Shredder armour to strip, the Sniper armour it
// can reach past barriers, the Lancer a line, the Bomber, EMP and Vortex a crowd.
describe('F3 jobs: each ship picks the foe its weapon does the most to', () => {
  it('a Hunter goes for a light ship beyond its reach before a Bulwark in it', () => {
    const { s, a, d } = scene([['HUNTER', 24, 40]], [['BULWARK', 24, 33.5], ['SNIPER', 8, 26]]);
    stepField(s);
    expect(meant(a[0]!)).toBe(d[1]!.idx);
  });

  it('a Hunter does not cross the whole field for light prey while a foe is at its nose', () => {
    const { s, a, d } = scene([['HUNTER', 24, 50]], [['EMP', 24, 43.5], ['SNIPER', 24, 2]]);
    stepField(s);
    expect(meant(a[0]!)).toBe(d[0]!.idx);
  });

  it('a Hunter on another foe turns on light prey that comes into its reach, at its next shot, and holds its pick while it reloads', () => {
    const { s, a, d } = scene([['HUNTER', 24, 50]], [['EMP', 24, 43.5], ['SNIPER', 24, 2]]);
    const hunter = a[0]!;
    stepField(s);
    expect(meant(hunter)).toBe(d[0]!.idx);
    expect(hunter.cooldown).toBeGreaterThan(1);
    d[1]!.x = 15; d[1]!.y = 47;
    let turned = false;
    for (let t = 0; t < 2 * MEYDAN.tickRate && !turned; t++) {
      // its gun comes ready in this tick: the reload done, no aim held
      const ready = hunter.cooldown <= 1 && hunter.aiming === 0;
      stepField(s);
      turned = meant(hunter) === d[1]!.idx;
      if (!turned) expect(meant(hunter)).toBe(d[0]!.idx);
      else expect(ready).toBe(true);
    }
    expect(turned).toBe(true);
  });

  it('a Shredder goes for armour beyond its reach before a light ship in it', () => {
    const { s, a, d } = scene([['SHREDDER', 24, 58]], [['HUNTER', 24, 44], ['BULWARK', 24, 20]]);
    stepField(s);
    expect(meant(a[0]!)).toBe(d[1]!.idx);
  });

  it('a Shredder strips the armour its side is striking', () => {
    const { s, a, d } = scene([['SHREDDER', 24, 58], ['HUNTER', 32, 42]], [['BULWARK', 14, 37], ['BULWARK', 34, 37]]);
    a[1]!.target = d[1]!.idx;
    stepField(s);
    expect(meant(a[0]!)).toBe(d[1]!.idx);
  });

  it('a Sniper weighs the ship its shot lands on: of two Bulwarks it picks the one no Shield covers, not the Shield in the way', () => {
    const { s, a, d } = scene([['SNIPER', 24, 58]], [['SHIELD', 18, 36], ['BULWARK', 16.1, 29.1], ['BULWARK', 31.9, 29.1]]);
    d[0]!.face = Math.atan2(58 - 36, 24 - 18);
    stepField(s);
    expect(meant(a[0]!)).toBe(d[2]!.idx);
  });

  // A barrier takes a blow whole and breaks under it (`BARRIER`, OVERLOAD): a shot into it is not lost. The Sniper's taste
  // (armour, then bulk) puts a Shield before a frail ship, so a Shield's barrier swallows its shots (filo-savas-tasarim
  // 2026-12-14 §3.3, Kalkan > Nişancı).
  it('a Sniper turns on a Shield whose barrier faces it before a frail ship beside it', () => {
    const { s, a, d } = scene([['SNIPER', 24, 58]], [['SHIELD', 24, 36], ['SNIPER', 14, 38]]);
    d[0]!.face = Math.atan2(58 - 36, 0);
    stepField(s);
    expect(meant(a[0]!)).toBe(d[0]!.idx);
  });

  it('a Lancer lays its lance along a line of three before a ship alone', () => {
    const { s, a, d } = scene([['LANCER', 24, 58]], [['HUNTER', 17.99, 39.97], ['HUNTER', 30.01, 39.97], ['HUNTER', 31.59, 35.23], ['HUNTER', 33.17, 30.49]]);
    stepField(s);
    expect([d[1]!.idx, d[2]!.idx, d[3]!.idx]).toContain(meant(a[0]!));
  });

  // Plan §5.4: a line's worth is the foes on it × the Lancer's taste for armour (its pick, as the Sniper's).
  it('a Lancer weighs a line by its taste for armour: a Bulwark with a ship behind before three light ships in a row', () => {
    const { s, a, d } = scene([['LANCER', 24, 58]], [['BULWARK', 17.99, 39.97], ['HUNTER', 16.41, 35.23], ['HUNTER', 30.01, 39.97], ['HUNTER', 31.59, 35.23], ['HUNTER', 33.17, 30.49]]);
    stepField(s);
    expect(meant(a[0]!)).toBe(d[0]!.idx);
  });

  it('a Bomber throws between two ships side by side, so its burst takes both', () => {
    const { s, a, d } = scene([['BOMBER', 24, 58]], [['HUNTER', 16, 44], ['HUNTER', 31.8, 44], ['HUNTER', 35.4, 44]]);
    for (const u of d) u.speed = 0;
    let hits = -1;
    for (let t = 0; t < 8 * MEYDAN.tickRate && hits < 0; t++) {
      stepField(s);
      if (s.events.some((e) => e.kind === 'BURST' && e.by === a[0]!.idx)) hits = s.events.filter((e) => e.kind === 'HIT' && e.by === a[0]!.idx).length;
    }
    expect(hits).toBe(2);
  });

  // A shell meets a dome on its way and bursts on its edge: the dome takes it once and nothing under it is struck
  // (field.ts `release`), so a Bomber weighs the dome's one blow, as a gun weighs the barrier its bolt lands on.
  it('a Bomber throws at two ships in the open before three under a dome', () => {
    const { s, a, d } = scene([['BOMBER', 24, 58]], [['GUARDIAN', 14, 46], ['HUNTER', 12.2, 46], ['HUNTER', 15.8, 46], ['HUNTER', 32.2, 46], ['HUNTER', 35.8, 46]]);
    for (const u of d) u.speed = 0;
    for (let t = 0; t < 8 * MEYDAN.tickRate; t++) {
      stepField(s);
      const shell = s.events.find((e) => e.kind === 'SHELL' && e.by === a[0]!.idx);
      if (shell?.kind !== 'SHELL') continue;
      expect(shell.x).toBeGreaterThan(30);
      return;
    }
    throw new Error('no SHELL');
  });

  it('a Bomber throws where a ship flying at it will be when the shell lands', () => {
    const { s, a, d } = scene([['BOMBER', 24, 60]], [['HUNTER', 24, 30]]);
    for (let t = 0; t < 8 * MEYDAN.tickRate; t++) {
      stepField(s);
      const shell = s.events.find((e) => e.kind === 'SHELL' && e.by === a[0]!.idx);
      if (shell?.kind !== 'SHELL') continue;
      const mark = d[0]!, secs = shell.flight / MEYDAN.tickRate;
      expect(span(mark.vx, mark.vy)).toBeGreaterThan(1);
      expect(Math.abs(shell.x - (mark.x + mark.vx * secs))).toBeLessThan(0.5);
      expect(Math.abs(shell.y - (mark.y + mark.vy * secs))).toBeLessThan(0.5);
      return;
    }
    throw new Error('no SHELL');
  });

  it('an EMP fires on ships its pulse would jam afresh, not on ships already jammed', () => {
    const { s, a, d } = scene([['EMP', 24, 58]], [['HUNTER', 14, 42], ['HUNTER', 14, 39.8], ['HUNTER', 34, 42], ['HUNTER', 34, 39.8]]);
    d[0]!.jammed = d[1]!.jammed = PULSE.ticks;
    stepField(s);
    expect([d[2]!.idx, d[3]!.idx]).toContain(meant(a[0]!));
  });

  it('an EMP weighs a tank whose taunt and barrier its pulse would silence', () => {
    const { s, a, d } = scene([['EMP', 24, 58]], [['HUNTER', 34, 42], ['HUNTER', 34, 39.6], ['HUNTER', 14, 42], ['SHIELD', 14, 39.6]]);
    stepField(s);
    expect([d[2]!.idx, d[3]!.idx]).toContain(meant(a[0]!));
  });

  it('a Vortex counts the foes its well takes: its own reach of 3, not less', () => {
    const { s, a, d } = scene([['VORTEX', 24, 58]], [['HUNTER', 34, 42], ['HUNTER', 34, 38.5], ['HUNTER', 14, 42], ['HUNTER', 14, 39.4]]);
    stepField(s);
    expect([d[2]!.idx, d[3]!.idx]).toContain(meant(a[0]!));
  });

  it('a Vortex weighs a foe diving at its back line', () => {
    const { s, a, d } = scene([['VORTEX', 30, 58], ['SNIPER', 40, 52]], [['EMP', 20, 46], ['BULWARK', 40, 46]]);
    stepField(s);
    expect(meant(a[0]!)).toBe(d[1]!.idx);
  });
});

describe('F3 rendezvous: where a shot meets a ship holding its course', () => {
  it('solves the meeting: a ship 10 tiles off crossing at 2 tiles a second, a shell at 12.5', () => {
    const t = rendezvous({ x: 10, sy: 0 }, { x: 0, sy: 2 }, 12.5);
    expect(t).toBeCloseTo(Math.sqrt(100 / (12.5 * 12.5 - 4)), 9);
  });

  it('a ship too fast to be met is shot where it is', () => {
    expect(rendezvous({ x: 10, sy: 0 }, { x: 20, sy: 0 }, 12.5)).toBe(0);
  });
});

// The plan's gates for F3 (docs/savas-zekasi-plani-2026-12-16.md §6), over the same 100 battles.
describe('F3 gates: each ship does its own job', () => {
  it('a Hunter strikes light ships at least 80 % of its hits, while one is on the field', () => {
    expect(pct(m.hunterOnLight)).toBeGreaterThanOrEqual(80);
  });

  it('a drone strikes armour (5 and up) at most 8 % of its hits, while softer prey is on the field', () => {
    expect(pct(m.swarmOnArmour)).toBeLessThanOrEqual(8);
  });

  it('a Shredder strips armour at least 85 % of its shots, while armour is on the field', () => {
    expect(pct(m.shredOnArmour)).toBeGreaterThanOrEqual(85);
  });

  // Owner 2026-12-17 (question 4): the best a pulse or a well can take, aiming at the best centre in its reach as it
  // aims, is 3.1 (EMP, radius 2.8) and 3.6 (Vortex, radius 3); the foes move in the aim and the flight. Each gate is
  // 70 % of that best: a pulse takes a group, not a ship. Both count bodies: since a Swarm is three drones, not four, the
  // field holds fewer of them, and the engine before it with three drones takes 2.14 and 2.46.
  // Owner 2026-12-25: an EMP at 2 (it was 2.2), and NEVER LOWER: under two foes a pulse takes a ship, not a group. When this
  // turns red, mend the EMP or its aim, not the limit.
  it('an EMP pulse jams at least 2 foes afresh', () => {
    expect(m.pulseNew / Math.max(1, m.pulses)).toBeGreaterThanOrEqual(2);
  });

  // Owner 2026-12-25: 2.4 (it was 2.5).
  it('a Vortex well takes at least 2.4 foes', () => {
    expect(m.wellIn / Math.max(1, m.wells)).toBeGreaterThanOrEqual(2.4);
  });

  // Owner 2026-12-17 (question 8): 2.3 a burst is enough. A shell flies at least 0.7 s so a ship that turns sometimes
  // gets out (question 7), and its mark may fall to fire not yet aimed when it was thrown: at most 5 % strike none.
  it('a Bomber burst strikes at least 2.2 foes, and at most 5 % strike none', () => {
    expect(m.burstHits / Math.max(1, m.bursts)).toBeGreaterThanOrEqual(2.2);
    expect((100 * m.burstEmpty) / Math.max(1, m.bursts)).toBeLessThanOrEqual(5);
  });

  // Owner 2026-12-17 (question 6): the Lancer keeps its taste for armour (a Bulwark with one behind before three light
  // ships in a row); a lance still takes a line.
  it('a lance runs through at least 2 ships', () => {
    expect(m.lanceThrough / Math.max(1, m.lances)).toBeGreaterThanOrEqual(2);
  });

  it('no kind of ship wastes more than 3 % of its shots on a ship already going down', () => {
    for (const [ship, p] of Object.entries(m.ships)) if (p.shots > 0) expect((100 * p.wasted) / p.shots, ship).toBeLessThanOrEqual(3);
  });
});

// Where a ship stands (plan §5.5–5.6): slots and context steering, so a crowd does not push itself to and fro, the
// Shield stands across the long guns' lines, and nobody dies alone.
describe('F4 gates: each ship stands where its job wants it, the fleet together', () => {
  // Owner 2026-12-17 (question 14): what a player sees — the ship moving a quarter of a tile (about 2 px on a 350 px
  // phone) across the field one way and back within 0.75 s (`SWAY`), as a nose shake is counted; a drift under that
  // is not seen.
  it('no kind of ship sways across the field to and fro more than twice a minute', () => {
    for (const [ship, p] of Object.entries(m.ships)) expect(perMinute(p.sways, p.seconds), ship).toBeLessThanOrEqual(2);
  });

  it('a side’s Shields stop at least 45 % of the long guns’ shots at it', () => {
    expect(pct(m.barrierStops)).toBeGreaterThanOrEqual(45);
  });

  // Owner 2026-12-18 (question 16): no leash on the front; what is left is a front ship dying 8–12 tiles ahead in its
  // charge. Its side's last ship that fights (owner 2026-12-23) and the flankers are not counted (fleetMetrics.ts).
  // Owner 2026-12-25: 10 % (it was 8): a Swarm of three drones, not four, leaves fewer deaths to take the share of.
  it('at most 10 % of the ships that die die alone', () => {
    expect(pct(m.lonelyDeaths)).toBeLessThanOrEqual(10);
  });
});

describe('F4 crowd: a ship keeps its room from its own ships as it goes (Reynolds separation), not by being shoved', () => {
  it('three drones on one still tank stand round it side by side: none turns its way to and fro, none pushed into another', () => {
    const s = createField({
      seed: 1,
      attack: { fleet: fleet(['SWARM', 0]), places: [{ x: 24, y: 46 }] },
      defence: { fleet: fleet(['BULWARK', 0]), formation: 'STANDARD', places: [{ x: 24, y: 30 }] },
    });
    for (const g of s.groups) g.engaged = true;
    const tank = s.ships.find((u) => u.team === 'DEFENSE')!;
    tank.speed = 0;
    tank.hitDamage = 1e-6; // the tank only stands there: the drones live to show how they stand
    const drones = s.ships.filter((u) => u.team === 'ATTACK');
    expect(drones).toHaveLength(3);
    let reached = false;
    const lastX = drones.map((u) => u.x), lastSide = drones.map(() => 0), flips = drones.map(() => 0);
    let overlap = 0;
    for (let t = 0; t < 8 * MEYDAN.tickRate; t++) {
      stepField(s);
      if (t < 3 * MEYDAN.tickRate) { drones.forEach((u, i) => { lastX[i] = u.x; }); continue; }
      drones.forEach((u, i) => {
        const dx = u.x - lastX[i]!;
        const side = Math.abs(dx) > 0.01 ? Math.sign(dx) : 0;
        if (side !== 0 && lastSide[i] !== 0 && side !== lastSide[i]) flips[i]!++;
        if (side !== 0) lastSide[i] = side;
        lastX[i] = u.x;
      });
      for (let i = 0; i < drones.length; i++) for (let j = i + 1; j < drones.length; j++) {
        const p = drones[i]!, q = drones[j]!;
        if (span(p.x - q.x, p.sy - q.sy) < p.radius + q.radius - 0.02) overlap++;
      }
    }
    for (const u of drones) reached ||= u.alive && gapOf(u, tank) <= u.range;
    expect(s.finished).toBe(false);
    expect(reached).toBe(true);
    expect(Math.max(...flips)).toBeLessThanOrEqual(1);
    expect(overlap).toBe(0);
  });
});

describe('F4 screen: a Shield stands across the long fire on its side (plan §5.5)', () => {
  // Three Snipers shoot the Bulwark (they pick armour); the side's Shield stands 10 tiles off their line.
  const sniperLine = (): FieldState => createField({
    seed: 1,
    attack: { fleet: fleet(['SNIPER', 0], ['SNIPER', 0], ['SNIPER', 0]), places: [{ x: 18, y: 58 }, { x: 24, y: 58 }, { x: 30, y: 58 }] },
    defence: { fleet: fleet(['BULWARK', 0], ['SHIELD', 0]), formation: 'STANDARD', places: [{ x: 24, y: 22 }, { x: 14, y: 22 }] },
  });

  it('goes to stand across the long guns’ line to the ship they shoot, its barrier to them, and stops their shots', () => {
    const s = sniperLine();
    const bulwark = s.ships.find((u) => u.ship === 'BULWARK')!;
    bulwark.speed = 0; // it holds its ground: the scene is the Shield's
    let shots = 0, stopped = 0;
    for (let t = 0; t < 14 * MEYDAN.tickRate && !s.finished; t++) {
      bulwark.hp = bulwark.maxHp;
      stepField(s);
      if (t < 6 * MEYDAN.tickRate) continue; // its road across
      for (const e of s.events) {
        if (e.kind !== 'SHOT' || s.ships[e.by]!.team !== 'ATTACK') continue;
        shots++;
        if (s.events.some((b) => b.kind === 'BLOCK' && b.by === e.by)) stopped++;
      }
    }
    expect(shots).toBeGreaterThan(5);
    expect(stopped / shots).toBeGreaterThanOrEqual(0.6);
  });

  it('with far guns on its ship from two sides it takes the side it can cover whole, not the middle between (it covers neither)', () => {
    const s = createField({
      seed: 1,
      attack: { fleet: fleet(['SNIPER', 0], ['SNIPER', 0]), places: [{ x: 24, y: 48 }, { x: 4, y: 38 }] },
      defence: { fleet: fleet(['BULWARK', 0], ['SHIELD', 0]), formation: 'STANDARD', places: [{ x: 24, y: 22 }, { x: 30, y: 16 }] },
    });
    for (const u of s.ships) if (u.ship !== 'SHIELD') u.speed = 0; // the scene is the Shield's
    const bulwark = s.ships.find((u) => u.ship === 'BULWARK')!;
    let shots = 0, stopped = 0;
    for (let t = 0; t < 16 * MEYDAN.tickRate && !s.finished; t++) {
      bulwark.hp = bulwark.maxHp;
      stepField(s);
      if (t < 6 * MEYDAN.tickRate) continue;
      for (const e of s.events) {
        if (e.kind !== 'SHOT' || s.ships[e.by]!.team !== 'ATTACK') continue;
        shots++;
        if (s.events.some((b) => b.kind === 'BLOCK' && b.by === e.by)) stopped++;
      }
    }
    expect(shots).toBeGreaterThan(5);
    expect(stopped / shots).toBeGreaterThanOrEqual(0.45);
  });

  it('keeps screening its ship while the far guns turn their fire on it, and leaves it within a second once no far gun strikes either', () => {
    const s = sniperLine();
    const bulwark = s.ships.find((u) => u.ship === 'BULWARK')!;
    const shield = s.ships.find((u) => u.ship === 'SHIELD')!;
    bulwark.speed = 0;
    let screened = -1, dropped = 0;
    for (let t = 0; t < 12 * MEYDAN.tickRate; t++) {
      bulwark.hp = bulwark.maxHp;
      stepField(s);
      if (shield.ward === bulwark.idx && screened < 0) screened = s.tick;
      const struck = s.ships.some((f) => f.alive && f.team === 'ATTACK' && (f.target === bulwark.idx || f.target === shield.idx));
      if (screened >= 0 && struck && shield.ward !== bulwark.idx) dropped++;
    }
    expect(screened, 'takes the screen').toBeGreaterThanOrEqual(0);
    expect(dropped, 'drops it under fire').toBe(0);
    // the far guns fall back out of reach and stay there
    for (const u of s.ships) if (u.team === 'ATTACK') { u.y = MEYDAN.depth - u.radius; u.speed = 0; }
    let left = -1;
    for (let t = 0; t < 2 * MEYDAN.tickRate && left < 0; t++) {
      stepField(s);
      if (shield.ward < 0) left = t;
    }
    expect(left, 'leaves it with no far fire').toBeGreaterThanOrEqual(0);
    expect(left).toBeLessThanOrEqual(MEYDAN.tickRate);
  });

  it('a Shield the player sent at a foe goes for it: it takes no screen (the player’s word comes first)', () => {
    const s = createField({
      seed: 1,
      attack: { fleet: fleet(['BULWARK', 0], ['SHIELD', 0]), places: [{ x: 24, y: 42 }, { x: 14, y: 42 }] },
      defence: { fleet: fleet(['SNIPER', 0], ['SNIPER', 0], ['SNIPER', 0]), formation: 'STANDARD', places: [{ x: 18, y: 8 }, { x: 24, y: 8 }, { x: 30, y: 8 }] },
    });
    const shield = s.ships.find((u) => u.ship === 'SHIELD')!;
    const sent = s.ships.find((u) => u.team === 'DEFENSE' && u.fleetIdx === 0)!;
    focusField(s, [shield.fleetIdx], [sent.fleetIdx]);
    const from = gapOf(shield, sent);
    let screened = 0;
    for (let t = 0; t < 8 * MEYDAN.tickRate && !s.finished; t++) {
      stepField(s);
      if (shield.ward >= 0) screened++;
    }
    expect(screened).toBe(0);
    expect(from - gapOf(shield, sent)).toBeGreaterThan(4);
  });

  it('with no long fire on its side it charges, as before', () => {
    const s = createField({
      seed: 1,
      attack: { fleet: fleet(['BULWARK', 0]), places: [{ x: 24, y: 46 }] },
      defence: { fleet: fleet(['SHIELD', 0]), formation: 'STANDARD', places: [{ x: 24, y: 22 }] },
    });
    const shield = s.ships.find((u) => u.ship === 'SHIELD')!;
    const from = shield.sy;
    for (let t = 0; t < 3 * MEYDAN.tickRate; t++) stepField(s);
    expect(shield.sy - from).toBeGreaterThan(3);
  });
});

describe('F1 mend: what a mender shows is what it puts back', () => {
  it('a ship missing 5 hit points shows +5, not the whole mend', () => {
    const s = createField({ seed: 1, attack: { fleet: fleet(['BULWARK', 5], ['REPAIR', 0]), places: [{ x: 24, y: 45 }, { x: 24, y: 52 }] }, defence: far });
    const wall = s.ships.find((u) => u.ship === 'BULWARK')!;
    expect(healsTo(s, wall.idx, MEYDAN.tickRate * 2)).toBeCloseTo(5, 6);
    expect(wall.hp).toBeCloseTo(wall.maxHp, 6);
  });

  it('two menders on one ship missing 5 show 5 between them', () => {
    const s = createField({
      seed: 1,
      attack: { fleet: fleet(['BULWARK', 5], ['REPAIR', 0], ['REPAIR', 0]), places: [{ x: 24, y: 45 }, { x: 20, y: 52 }, { x: 28, y: 52 }] },
      defence: far,
    });
    for (const u of s.ships) if (u.ship === 'REPAIR') u.cooldown = 0;
    const wall = s.ships.find((u) => u.ship === 'BULWARK')!;
    expect(healsTo(s, wall.idx, MEYDAN.tickRate * 2)).toBeCloseTo(5, 6);
  });
});

const scenario = (id: string): FieldState => mindScenarioField(MIND_SCENARIOS.find((sc) => sc.id === id)!, 1);

describe('F2 team: menders share the hurt, the Guardian covers who is under fire, the front turns on divers', () => {
  // Owner 2026-12-17 (evening): a mender may change its patient freely; what may not happen is the school of fish — every
  // mender on one ship, then all on the next. With two or more ships hurt (below 90 %), one or a few mend one, the others
  // another. (Replaces "all on one while another would go down sooner" and "a mender changes its mind at most 4 times a minute".)
  it('with two or more menders and two or more ships hurt, the menders are not all on one: at most 5 % of the time', () => {
    expect(pct(m.healHerd)).toBeLessThanOrEqual(5);
  });

  it('a mender is never idle while a ship of its side is hurt (at most 3 % of the time)', () => {
    expect(pct(m.healIdle)).toBeLessThanOrEqual(3);
  });

  // F2 is the Guardian's choice of post (owner K2, the dome: §6 G3; owner 2026-12-17: B, the most valuable group, not
  // the fire). What its dome holds is weighed against the most a post by its side's ships could hold (those not under
  // another Guardian's dome): the shortfall is a poor choice, the road there, or a post changed too often.
  // Owner 2026-12-17 (question 10): 70 % and up.
  it('a Guardian\'s dome holds at least 70 % of the worth the best post could hold', () => {
    expect(m.guardValue / m.guardValueBest).toBeGreaterThanOrEqual(0.7);
  });

  it('a Guardian the player sent at a foe goes for it: it takes no ward', () => {
    const s = createField({
      seed: 1,
      attack: { fleet: fleet(['BULWARK', 0], ['GUARDIAN', 0]), places: [{ x: 24, y: 42 }, { x: 14, y: 42 }] },
      defence: { fleet: fleet(['SNIPER', 0], ['SNIPER', 0], ['HUNTER', 0]), formation: 'STANDARD', places: [{ x: 6, y: 8 }, { x: 24, y: 8 }, { x: 40, y: 20 }] },
    });
    const guardian = s.ships.find((u) => u.ship === 'GUARDIAN')!;
    const sent = s.ships.find((u) => u.team === 'DEFENSE' && u.fleetIdx === 0)!;
    focusField(s, [guardian.fleetIdx], [sent.fleetIdx]);
    const from = gapOf(guardian, sent);
    let warded = 0;
    for (let t = 0; t < 8 * MEYDAN.tickRate && !s.finished; t++) {
      stepField(s);
      if (guardian.ward >= 0) warded++;
    }
    expect(warded).toBe(0);
    expect(from - gapOf(guardian, sent)).toBeGreaterThan(12);
  });

  it('a Guardian changes its post (the ship it was set by still alive) at most 4 times a minute', () => {
    expect(m.wardSwitches / m.guardMinutes).toBeLessThanOrEqual(4);
  });

  it('when a diver strikes the back line, a fighter turns on it at least 60 % of the time', () => {
    expect(pct(m.peel)).toBeGreaterThanOrEqual(60);
  });

  it('menders and Guardians do not shake their noses more than twice a minute', () => {
    for (const ship of ['REPAIR', 'GUARDIAN'] as const) {
      const p = m.ships[ship]!;
      expect(perMinute(p.noseShakes, p.seconds), ship).toBeLessThanOrEqual(2);
    }
  });

  it('three menders on three hurt Bulwarks work on at least two of them', () => {
    const s = scenario('heal-share');
    let both = 0, ticks = 0;
    for (let t = 0; t < 10 * MEYDAN.tickRate && !s.finished; t++) {
      stepField(s);
      const hurt = s.ships.filter((u) => u.alive && u.team === 'ATTACK' && u.ship === 'BULWARK' && u.hp < u.maxHp);
      const menders = s.ships.filter((u) => u.alive && u.team === 'ATTACK' && u.ship === 'REPAIR');
      if (t < MEYDAN.tickRate || hurt.length < 2 || menders.length < 2) continue;
      ticks++;
      if (new Set(menders.map((h) => h.target)).size >= 2) both++;
    }
    expect(ticks).toBeGreaterThan(0);
    expect(both / ticks).toBeGreaterThanOrEqual(0.9);
  });

  it('a mender crosses the field to a hurt ship far away instead of waiting by a whole one', () => {
    const s = scenario('heal-far');
    const far = s.ships.find((u) => u.ship === 'BULWARK')!;
    let mended = false;
    for (let t = 0; t < 12 * MEYDAN.tickRate && !s.finished && !mended; t++) {
      stepField(s);
      mended = s.events.some((e) => e.kind === 'HEAL' && e.to === far.idx);
    }
    expect(mended).toBe(true);
  });

  it('when divers strike the back line, a front ship turns on a diver within 3 s of the first strike', () => {
    const s = scenario('peel');
    const diver = (i: number): boolean => s.ships[i]?.ship === 'HUNTER' || s.ships[i]?.ship === 'ASSASSIN';
    let struck = -1, turned = false;
    for (let t = 0; t < 30 * MEYDAN.tickRate && !s.finished && !turned; t++) {
      stepField(s);
      if (struck < 0 && s.events.some((e) => e.kind === 'HIT' && diver(e.by) && (s.ships[e.to]?.ship === 'SNIPER' || s.ships[e.to]?.ship === 'REPAIR'))) struck = s.tick;
      if (struck < 0) continue;
      turned = s.ships.some((u) => u.alive && u.team === 'ATTACK' && (u.ship === 'BULWARK' || u.ship === 'SWARM') && diver(u.target));
      if (s.tick - struck > 3 * MEYDAN.tickRate) break;
    }
    expect(struck).toBeGreaterThanOrEqual(0);
    expect(turned).toBe(true);
  });
});
