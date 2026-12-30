import { GRID, type CommanderHull } from '@astera/rules/base2d';
import { SIEGE, fieldToWorld, type BattleState, type SiegeTeam, type FieldShip, type SiegeBuilding } from '@astera/rules/siege2d';
import { mote, type Held, type Mote } from './siegeFx.js';
import type { SiegeMoment, UnitSprite } from './siegeView.js';

/**
 * WHAT A COMMANDER SHIP DOES IN THE FIGHT, DRAWN (phase 14 D2, owner 2026-12-29). Each was picked beside two others in
 * `?view=fx-lab&show=hero`; the art is the battle's own sheet (`tools/v2-siege-fx.py`, out of the shared library).
 *
 * - AKINCI, the salvo. What happens: its pods let go four rockets one after another, each on its own smoke, all at the one
 *   ship or building the rules struck. Asset: `ROCKET` (space-combat-kit `hudsprite-missileweapon`, its own top view), `TEAR`
 *   its flame, `SMOKE` its trail, `BOOM` each hit. Why: four rockets are counted, out and in (coordinator 2026-12-30: the
 *   `COMET` with a long `TEAR` read as two white wings).
 * - HISAR, the wall. What happens: armour plates slide out of the hull and lock into a honeycomb across its bow; a plate that is
 *   shot splits, then breaks off, and what is left scatters when the time is up. Asset: `PLATE` and `SPLIT` (unique-scifi-pack-v1
 *   `t-hexagon` with a bevel, split along `decalcrack-02`). Why: the ability's own icon, standing there and wearing down.
 * - HISAR, the shock (its passive). What happens: the struck hull lets the blows it took go into the deck, and the plates round it
 *   burst up. Asset: `CRACK` (`groundcracklarge01`), `STREAK` splinters, `SMOKE`. Why: weight, not light.
 * - KILAVUZ, the breaker. What happens: a charge runs down a line to its mark, walks over the hull from one side to the other
 *   and leaps to those round it, and their armour comes off in plates. Asset: `ELECTRIC` (unique-aoe-magic-v1
 *   `electricline01`), `CRAWL` (unique-magic-abilities-v2 `t-lightningflipbook01`), `SHARD` (the plate, torn). Why: the player sees
 *   which ships were opened up, and that it was armour they lost.
 * - THE FALL. What happens: three hits inside, then the reactor, then the hull comes down in burning pieces and lies there.
 *   Asset: `BOOM`, `DEATH` (our own ship-death render), `COMET`, `SCORCH`, `TONGUE`, `SMOKE`. Why: the battle's one loss
 *   that is not a warship's.
 */

type At = readonly [number, number, number];
/** The two sides' light in the fight (`siegeFx`: our fire cold, theirs warm). */
const LIGHT = { ours: '#8fd6ff', theirs: '#ff8a5a' } as const;
/** A hold on the enemy, whoever's it is: violet, as the fleet's EMP and Vortex. */
const HOLD = '#b48cff';
const FIRE = '#ff6a1a';
const HOT_METAL = '#ffd9a0';
const light = (m: SiegeMoment): string => (m.foe === true ? LIGHT.theirs : LIGHT.ours);

const frac = (v: number): number => v - Math.floor(v);
const wayOf = (from: At, to: At): number => Math.atan2(to[1] - from[1], to[0] - from[0]);

/** Splinters thrown out from a point, falling. */
const splinters = (at: At, color: string, count: number, reach: number, delay: number, turn: number): Mote[] =>
  Array.from({ length: count }, (_, i) => {
    const way = turn + (i / count) * Math.PI * 2 + Math.sin(turn * 7 + i * 5) * 0.4;
    const far = reach * (0.6 + 0.4 * frac(Math.sin(turn * 3 + i * 2.3) * 43.7));
    return mote('STREAK', at, {
      to: [at[0] + Math.cos(way) * far, at[1] + Math.sin(way) * far, Math.max(0.05, at[2] - 0.8)], color, delay, lob: 0.6,
      life: 0.34 + 0.12 * frac(i * 0.37), size: [0.24, 0.07], wide: 3.6, reach: 'ALONG', play: false, fade: [0, 0.5],
    });
  });
const fireball = (at: At, size: number, delay: number, life = 0.55): Mote[] => [
  mote('BOOM', at, { color: FIRE, heat: true, cool: true, glow: 0.1, delay, life, size: [size * 0.7, size], fade: [0, 0.25] }),
];
const soot = (at: At, size: number, delay: number, rise = 1): Mote => mote('SMOKE', at, {
  to: [at[0], at[1], at[2] + rise], color: '#2a2420', glow: 0, heat: true, delay, life: 0.75, size: [size * 0.5, size], fade: [0.2, 0.5],
});

/** The rockets leave this far apart (s), and each flies this long: long enough to be seen as a rocket. */
const RIPPLE_S = 0.1, FLIGHT_S = 0.42;
function salvo(m: SiegeMoment, from: At, to: At, turn: number): Mote[] {
  const way = wayOf(from, to), ux = Math.cos(way), uy = Math.sin(way);
  const rockets = [0, 1, 2, 3].flatMap((k): Mote[] => {
    const pod = (k % 2 === 0 ? -1 : 1) * (0.9 + (k > 1 ? 0.5 : 0)), delay = k * RIPPLE_S, lob = 0.7 + (k % 2) * 0.5;
    const gun: At = [from[0] - uy * pod + ux * 0.6, from[1] + ux * pod + uy * 0.6, from[2]];
    const hit: At = [to[0] + Math.cos(turn + k * 1.6) * 0.6, to[1] + Math.sin(turn + k * 1.6) * 0.6, to[2]];
    const round = { lob, delay, life: FLIGHT_S, reach: 'ALONG' as const, play: false, fade: [0, 0.04] as [number, number] };
    const behind = (at: At): At => [at[0] - ux * 1.15, at[1] - uy * 1.15, at[2]];
    const trail = [0.1, 0.23, 0.36, 0.49, 0.62, 0.75, 0.88].map((t) => mote('SMOKE', [
      gun[0] + (hit[0] - gun[0]) * t - ux * 0.8, gun[1] + (hit[1] - gun[1]) * t - uy * 0.8, gun[2] + (hit[2] - gun[2]) * t + lob * 4 * t * (1 - t),
    ], { color: '#aeb7c4', glow: 0, heat: true, delay: delay + FLIGHT_S * t, life: 0.5, size: [0.6, 1.05], turn: turn + k + t * 9, fade: [0.05, 0.7] }));
    return [
      mote('MUZZLE', gun, { to: [gun[0] + ux * 0.9, gun[1] + uy * 0.9, gun[2]], color: '#ffb066', delay, life: 0.09, size: [0.4, 0.5], reach: 'BEAM', play: false, fade: [0, 0.6] }),
      ...trail,
      mote('TEAR', behind(gun), { ...round, to: behind(hit), color: '#ff9a3c', size: [0.34, 0.34], wide: 3.6 }),
      mote('ROCKET', gun, { ...round, to: hit, color: '#a9b8ca', glow: 0, heat: true, size: [0.46, 0.46], wide: 3.6 }),
      ...fireball(hit, 1.6 + k * 0.25, delay + FLIGHT_S),
      ...splinters(hit, HOT_METAL, 4, 1.7, delay + FLIGHT_S, turn + k),
    ];
  });
  return [...rockets, soot([to[0], to[1], to[2] + 0.4], 2.2, FLIGHT_S + 2 * RIPPLE_S + 0.1)];
}

/**
 * Hisar's wall: plates in a honeycomb across its bow, `out` the outer row's distance; `lockS`, when the last one is in place.
 * A plate takes two blows' worth of the barrier: the first splits it, the second breaks it off.
 */
const WALL = { out: 3.7, across: 5, rows: 2, plate: 1.3, lockS: 0.3 } as const;
export const WALL_PLATES = WALL.across * WALL.rows;
interface Broke { team: SiegeTeam; idx: number; plate: number; how: 'SPLIT' | 'GONE' | 'DOWN' }
export interface Wall { idx: number; at: number; worn: number[] }
const PLATE = { ours: '#5aa2ee', theirs: '#e8674a' } as const;
const plateTone = (team: SiegeTeam): string => (team === 'DEFENSE' ? PLATE.theirs : PLATE.ours);

/** How far off its middle line and before its hull each plate stands. */
const SLOTS = Array.from({ length: WALL_PLATES }, (_, i) => {
  const k = (i % WALL.across) - (WALL.across - 1) / 2, row = Math.floor(i / WALL.across);
  return { row, side: k * 0.75 * WALL.plate, out: WALL.out - (row + (Math.abs(k) % 2) * 0.5) * 0.866 * WALL.plate };
});
/** Each plate's place before a hull that looks `way`, lying flat over the ground, a corner toward its neighbour. */
const plates = (at: At, way: number): { at: At; turn: number; delay: number }[] => SLOTS.map((s) => ({
  at: [at[0] + Math.cos(way) * s.out - Math.sin(way) * s.side, at[1] + Math.sin(way) * s.out + Math.cos(way) * s.side, at[2]],
  turn: -(way + Math.PI / 2), delay: Math.abs(s.side) * 0.045 + s.row * 0.03,
}));
const plateMote = (art: 'PLATE' | 'SPLIT', at: At, over: Partial<Mote>): Mote =>
  mote(art, at, { ground: true, glow: 0, heat: true, play: false, size: [WALL.plate * 0.97, WALL.plate * 0.97], fade: [0, 0], ...over });
/** The wall going up; once locked it stands as `wallHeld`. */
const wall = (m: SiegeMoment, from: At, to: At): Mote[] => plates(from, wayOf(from, to)).flatMap((p) => [
  plateMote('PLATE', [from[0], from[1], from[2]], { to: p.at, color: m.foe === true ? PLATE.theirs : PLATE.ours, delay: 0, life: WALL.lockS, size: [WALL.plate * 0.4, WALL.plate * 0.97], turn: p.turn }),
  mote('SPARK', p.at, { color: '#ffffff', delay: WALL.lockS - 0.06 + p.delay * 0.4, life: 0.14, size: [0.3, 0.55], turn: p.turn }),
]);
export const headingOf = (yaw: number): number => Math.atan2(Math.cos(yaw), Math.sin(yaw));
type Drawn = readonly (UnitSprite & { h: number })[];
/** Hisar's wall for as long as the rules hold it up, before the bow, each plate as whole as the shots left it. */
export function wallHeld(battle: BattleState, walls: ReadonlyMap<SiegeTeam, Wall>, drawn: Drawn, yaw: (idx: number) => number): Held[] {
  return [...walls].flatMap(([team, w]): Held[] => {
    const at = drawn.find((d) => d.idx === w.idx && d.team === team);
    if (!at || battle.tick - w.at < WALL.lockS * SIEGE.tickRate) return [];
    return plates([at.x, at.y, at.h], headingOf(yaw(at.idx))).flatMap((p, i) => (w.worn[i]! > 1 ? []
      : [{ mote: plateMote(w.worn[i] === 1 ? 'SPLIT' : 'PLATE', p.at, { color: plateTone(team), life: 1, turn: p.turn }), age: 0 }]));
  });
}
/** What a plate does as it is hit: it splits under a spark, it breaks off, or, the wall's time over, it flies apart with the rest. */
export function wallBreaks(broke: readonly Broke[], drawn: Drawn, yaw: (idx: number) => number): Mote[] {
  return broke.flatMap((b): Mote[] => {
    const ship = drawn.find((d) => d.idx === b.idx && d.team === b.team);
    if (!ship) return [];
    const way = headingOf(yaw(ship.idx)), p = plates([ship.x, ship.y, ship.h], way)[b.plate]!, a = way + SLOTS[b.plate]!.side * 0.35;
    if (b.how === 'SPLIT') return [mote('SPARK', p.at, { color: '#ffffff', life: 0.16, size: [0.5, 0.95], turn: b.plate }), ...splinters(p.at, plateTone(b.team), 3, 1.1, 0, b.plate)];
    const far = b.how === 'GONE' ? 1.1 : 1.8;
    return [
      plateMote('SPLIT', p.at, { to: [p.at[0] + Math.cos(a) * far, p.at[1] + Math.sin(a) * far, Math.max(0.1, p.at[2] - 1.6)], lob: 0.5, color: plateTone(b.team), life: 0.5, size: [WALL.plate, WALL.plate * 0.6], turn: p.turn, spin: b.plate % 2 === 0 ? 7 : -7, fade: [0, 0.45] }),
      ...splinters(p.at, HOT_METAL, 2, 1.3, 0, b.plate),
    ];
  });
}

/** How long the charge runs down the line before it is on the hulls. */
const CHARGE_S = 0.16;
function breaker(m: SiegeMoment, from: At, to: At, turn: number): Mote[] {
  const struck = m.through && m.through.length > 0 ? m.through : [{ x: to[0], y: to[1], delay: 0 }];
  const line = [0, 1, 2].map((k) => mote('ELECTRIC', from, {
    to, color: k === 1 ? '#f1e6ff' : HOLD, delay: k * 0.05, life: 0.34, size: [2.4 - k * 0.5, 2.4 - k * 0.5], reach: 'BEAM', fade: [0, 0.4],
  }));
  return [
    ...line,
    ...struck.flatMap((hit, k): Mote[] => {
      const at: At = [hit.x, hit.y, to[2]], delay = CHARGE_S + hit.delay, way = wayOf(from, at), first = k === 0;
      const pieces = first ? 6 : 3;
      return [
        // It leaps from the mark to the ones round it.
        ...(first ? [] : [mote('ELECTRIC', to, { to: at, color: HOLD, delay: CHARGE_S, life: 0.3, size: [1.4, 1.4], reach: 'BEAM', fade: [0, 0.4] })]),
        // It walks over the hull, from the side it struck to the far one, a bolt after another.
        ...[0, 1, 2, 3].map((n) => {
          const off = -1.1 + n * 0.75, size = (first ? 3.2 : 2.3) - (n % 2) * 0.4;
          return mote('CRAWL', [at[0] + Math.cos(way) * off, at[1] + Math.sin(way) * off, at[2] + 0.3], {
            color: n % 2 === 0 ? HOLD : '#f1e6ff', delay: delay + n * 0.13, life: 0.42, size: [size, size], turn: turn + k * 1.1 + n * 1.3, fade: [0, 0.25],
          });
        }),
        // Its armour comes off.
        ...Array.from({ length: pieces }, (_, n) => {
          const a = turn + k + (n / pieces) * Math.PI * 2, far = 1.9 + frac(Math.sin(a * 5) * 9.7) * 1.1;
          return mote('SHARD', [at[0], at[1], at[2] + 0.25], {
            to: [at[0] + Math.cos(a) * far, at[1] + Math.sin(a) * far, 0.2], color: n % 2 === 0 ? '#9fb0c6' : '#c4cfde', glow: 0, heat: true, lob: 1.1, delay: delay + 0.06 + n * 0.05, life: 0.6,
            size: [first ? 0.62 : 0.46, first ? 0.5 : 0.38], wide: 2.3, turn: a, spin: n % 2 === 0 ? 9 : -9, play: false, fade: [0, 0.2],
          });
        }),
        ...splinters(at, '#c9d2de', 6, 2.1, delay, turn + k * 0.9),
      ];
    }),
  ];
}

/** A Commander Ship's ability, on what the rules struck with it (`CommanderFxWatcher`). */
export function heroActiveMotes(m: SiegeMoment, from: At, to: At, turn: number): Mote[] {
  if (m.by === 'AKINCI') return salvo(m, from, to, turn);
  if (m.by === 'HISAR') return wall(m, from, to);
  return breaker(m, from, to, turn);
}

/** Hisar's shock: the deck cracks under it and the pieces fly. */
export function heroShockMotes(m: SiegeMoment, from: At, turn: number): Mote[] {
  const reach = m.reach ?? 4.2;
  const puffs = Array.from({ length: 8 }, (_, k): Mote => {
    const a = turn + k * (Math.PI / 4);
    return mote('SMOKE', [from[0] + Math.cos(a) * 1.2, from[1] + Math.sin(a) * 1.2, 0.15], {
      to: [from[0] + Math.cos(a) * reach * 0.8, from[1] + Math.sin(a) * reach * 0.8, 0.5], color: '#8d96a8', glow: 0, heat: true, turn: a, spin: 0.6,
      delay: 0.03, life: 0.7, size: [0.7, 1.7], fade: [0.04, 0.6],
    });
  });
  return [
    mote('CRACK', [from[0], from[1], 0.07], { ground: true, color: light(m), glow: 0.6, life: 1.3, size: [reach * 1.5, reach * 1.5], turn, play: false, fade: [0, 0.75] }),
    ...puffs,
    ...splinters([from[0], from[1], 0.6], HOT_METAL, 14, reach, 0, turn),
  ];
}

/**
 * The blow of the ship that beats the other (`commanderEdge`): what happens, it bites through where a common round
 * glances; asset `STAR` (vfx-graph-hits-impacts-v2 `t-star02`, a hard cross) in the striker's colour over torn plate; why,
 * the duel's right answer is seen at each blow, on both sides.
 */
export function edgeMotes(m: SiegeMoment, from: At, to: At): Mote[] {
  const way = wayOf(from, to);
  return [
    mote('STAR', [to[0], to[1], to[2] + 0.3], { color: light(m), glow: 1, life: 0.32, size: [2.7, 1.7], turn: way + Math.PI / 4, play: false, fade: [0, 0.45] }),
    ...splinters(to, light(m), 5, 1.9, 0, way),
  ];
}

/** When the reactor goes, after the hits inside it (s). */
const REACTOR_S = 0.3;
/** A Commander Ship lost; `floor`, the height its pieces come down on. */
export function commanderFallMotes(m: SiegeMoment, from: At, turn: number, floor: number): Mote[] {
  const [x, y, h] = from;
  const inside = [0, 1, 2].flatMap((k) => fireball([x + Math.cos(turn + k * 2.1) * 0.9, y + Math.sin(turn + k * 2.1) * 0.9, h + 0.2], 1.4 + k * 0.3, k * 0.1, 0.4));
  const pieces = [0, 1, 2].flatMap((k): Mote[] => {
    const a = turn + 0.6 + k * 2.1, far = 1.8 + k * 0.5, lands = REACTOR_S + 0.46 + k * 0.05;
    const down: At = [x + Math.cos(a) * far, y + Math.sin(a) * far, floor + 0.1];
    return [
      mote('COMET', [x, y, h], { to: down, color: '#ff8a3a', delay: REACTOR_S + 0.04, life: 0.42 + k * 0.05, lob: 0.9, size: [0.95 - k * 0.15, 0.6], wide: 2.1, reach: 'ALONG', play: false, fade: [0, 0.1] }),
      mote('SCORCH', [down[0], down[1], floor + 0.07], { ground: true, color: '#1c1410', glow: 0, delay: lands, life: 4, size: [2 - k * 0.3, 2 - k * 0.3], turn: a, play: false, fade: [0.02, 0.5] }),
      mote('TONGUE', [down[0], down[1], floor + 0.45], { color: '#ff9a3c', delay: lands, life: 1.1, size: [0.8, 1.1], fade: [0.1, 0.4] }),
      soot([down[0], down[1], floor + 0.5], 1.6, lands + 0.05, 1.5),
    ];
  });
  return [
    ...inside,
    mote('DEATH', [x, y, h + 0.3], { color: FIRE, heat: true, cool: true, glow: 0.1, delay: REACTOR_S, life: 1.4, size: [5.2, 5.6], fade: [0, 0.1] }),
    ...fireball([x, y, h + 0.35], 4.4, REACTOR_S + 0.08, 1.1),
    ...splinters([x, y, h], HOT_METAL, 16, 4.6, REACTOR_S, turn),
    ...splinters([x, y, h], light(m), 6, 3.4, REACTOR_S + 0.04, turn + 0.3),
    ...pieces,
    soot([x, y, h + 0.6], 3.4, REACTOR_S + 0.65, 1.8),
  ];
}

interface Spot { x: number; y: number }
const nearest = (all: readonly Spot[], to: Spot): Spot | undefined => [...all].sort((a, b) => Math.hypot(a.x - to.x, a.y - to.y) - Math.hypot(b.x - to.x, b.y - to.y))[0];
/** How far off the way `at` looks (`ahead`) a spot lies, radians. */
const bearingOf = (at: Spot, ahead: Spot, spot: Spot): number => {
  const d = Math.atan2(spot.y - at.y, spot.x - at.x) - Math.atan2(ahead.y - at.y, ahead.x - at.x);
  return Math.atan2(Math.sin(d), Math.cos(d));
};

interface Seen { actives: number; shocks: number; foes: Map<number, { level: number; torn: number; slow: number }> }

/** What a foe of the ability had before, so what it lost says it was struck: the rules tell no event of a cast. */
const foeOf = (u: FieldShip, slow: boolean): { level: number; torn: number; slow: number } => ({ level: u.hp + u.barrier, torn: u.shredTicks, slow: slow ? 1 : 0 });
const wallOf = (b: SiegeBuilding): { level: number; torn: number; slow: number } => ({ level: b.hp, torn: b.locked, slow: b.slowed });

/** Tells a Commander Ship's casts and Hisar's shocks from what changed between two frames; it touches nothing of the battle. */
export class CommanderFxWatcher {
  private battle: object | null = null;
  private seen = new Map<string, Seen>();
  /** Each side's wall that stands, or is still going up (`wallHeld`). */
  readonly walls = new Map<SiegeTeam, Wall>();
  private broken: Broke[] = [];

  observe(b: BattleState): SiegeMoment[] {
    if (this.battle !== b) { this.battle = b; this.seen.clear(); this.walls.clear(); this.broken = []; }
    return b.phase === 'SIEGE' ? this.overBase(b) : this.onField(b);
  }

  /** What broke of the walls since it was last asked. */
  takeBroken(): Broke[] {
    const out = this.broken;
    this.broken = [];
    return out;
  }

  private raise(team: SiegeTeam, idx: number, at: number): void { this.walls.set(team, { idx, at, worn: Array.from({ length: WALL_PLATES }, () => 0) }); }

  /** A wall worn down as its barrier is: the plate in the shooter's way (`bearing`, off the bow) takes the blow. */
  private wear(team: SiegeTeam, ship: { alive: boolean; barrier: number; barrierMax: number }, up: boolean, bearing: () => number): void {
    const w = this.walls.get(team);
    if (!w) return;
    const tell = (plate: number, how: Broke['how']): void => { this.broken.push({ team, idx: w.idx, plate, how }); };
    if (!up || !ship.alive || ship.barrier <= 0) {
      w.worn.forEach((n, i) => { if (n < 2) tell(i, 'DOWN'); });
      this.walls.delete(team);
      return;
    }
    const due = Math.floor((1 - ship.barrier / Math.max(1, ship.barrierMax)) * WALL_PLATES * 2);
    let worn = w.worn.reduce((n, x) => n + x, 0);
    if (worn >= due) return;
    const side = WALL.out * Math.tan(Math.max(-1, Math.min(1, bearing())));
    for (; worn < due; worn++) {
      const far = (i: number): number => (w.worn[i]! > 1 ? Infinity : Math.abs(SLOTS[i]!.side - side) + SLOTS[i]!.row * 0.8);
      const plate = SLOTS.reduce((best, _, i) => (far(i) < far(best) ? i : best), 0);
      w.worn[plate]!++;
      tell(plate, w.worn[plate] === 1 ? 'SPLIT' : 'GONE');
    }
  }

  private onField(b: BattleState): SiegeMoment[] {
    const out: SiegeMoment[] = [];
    const rts = b.field.commanderRuntime;
    for (const rt of [rts?.ATTACK, rts?.DEFENSE]) {
      const ship = rt && b.field.ships[rt.shipIdx];
      if (!rt || !ship) continue;
      const foes = b.field.ships.filter((u) => u.team !== rt.team);
      const now: Seen = { actives: rt.activesUsed, shocks: rt.hisarShockCd, foes: new Map(foes.map((u) => [u.idx, foeOf(u, rt.slowedFoes.has(u.idx))])) };
      const was = this.seen.get(rt.team);
      this.seen.set(rt.team, now);
      const world = (u: { x: number; y: number }) => fieldToWorld(b.side, u.x, u.y);
      const at = world(ship), ahead = world({ x: ship.x + Math.cos(ship.face) * 7, y: ship.y + Math.sin(ship.face) * 7 });
      this.wear(rt.team, ship, rt.activeLeft > 0, () => {
        const by = nearest(foes.filter((u) => u.alive && u.target === ship.idx).map(world), at);
        return by ? bearingOf(at, ahead, by) : 0;
      });
      if (!was || !ship.alive) continue;
      const base = { from: ship.idx, commander: true, foe: rt.team === 'DEFENSE', x0: at.x, y0: at.y } as const;
      if (rt.activesUsed > was.actives) {
        const lost = (u: FieldShip): number => (was.foes.get(u.idx)?.level ?? 0) - (u.hp + u.barrier);
        const opened = (u: FieldShip): boolean => {
          const before = was.foes.get(u.idx);
          return before !== undefined && (u.shredTicks > before.torn + 1 || (rt.slowedFoes.has(u.idx) && before.slow === 0) || (u.barrierMax > 0 && lost(u) > before.level * 0.3));
        };
        const struck = rt.hull === 'AKINCI' ? [...foes].sort((a, c) => lost(c) - lost(a)).slice(0, 1).filter((u) => lost(u) > 0)
          : rt.hull === 'HISAR' ? foes.filter((u) => u.alive && u.target === ship.idx)
          : foes.filter(opened).sort((a, c) => Math.hypot(a.x - ship.x, a.y - ship.y) - Math.hypot(c.x - ship.x, c.y - ship.y));
        if (rt.hull === 'HISAR') this.raise(rt.team, ship.idx, b.tick);
        out.push(active(rt.hull, base, ahead, struck.map(world)));
      }
      if (rt.hisarShockCd > was.shocks) out.push({ kind: 'HERO_SHOCK', by: 'HISAR', ...base, reach: 4.2, x1: at.x, y1: at.y });
    }
    return out;
  }

  private overBase(b: BattleState): SiegeMoment[] {
    const rt = b.siege.commanderRuntime, unit = rt && b.siege.units[rt.unitIdx];
    if (!rt || !unit) return [];
    const now: Seen = { actives: rt.activesUsed, shocks: rt.hisarShockCd, foes: new Map(b.siege.buildings.map((x) => [x.idx, wallOf(x)])) };
    const was = this.seen.get('SIEGE');
    this.seen.set('SIEGE', now);
    const guns = b.siege.buildings.filter((x) => x.alive && x.revealed).map((x) => ({ x: x.cx, y: x.cy })), at = { x: unit.x, y: unit.y };
    // A wall from the field goes by the ship's number there: in the siege that is another ship.
    if (!was) this.walls.clear();
    this.wear('ATTACK', unit, rt.activeLeft > 0, () => 0);
    if (!was || !unit.alive) return [];
    const base = { from: unit.idx, commander: true, foe: false, x0: unit.x, y0: unit.y } as const;
    const out: SiegeMoment[] = [];
    if (rt.activesUsed > was.actives) {
      const near = (x: SiegeBuilding): number => Math.hypot(x.cx - unit.x, x.cy - unit.y);
      const lost = (x: SiegeBuilding): number => (was.foes.get(x.idx)?.level ?? 0) - x.hp;
      const struck = rt.hull === 'AKINCI' ? [...b.siege.buildings].sort((a, c) => lost(c) - lost(a)).slice(0, 1).filter((x) => lost(x) > 0)
        : rt.hull === 'HISAR' ? b.siege.buildings.filter((x) => x.held?.by === unit.idx)
        : b.siege.buildings.filter((x) => { const before = was.foes.get(x.idx); return before !== undefined && (x.locked > before.torn + 1 || x.slowed > before.slow + 1); }).sort((a, c) => near(a) - near(c));
      const ahead = nearest(guns, at);
      if (rt.hull === 'HISAR') this.raise('ATTACK', unit.idx, b.tick);
      out.push(active(rt.hull, base, ahead ?? { x: GRID.size / 2, y: GRID.size / 2 }, struck.map((x) => ({ x: x.cx, y: x.cy }))));
    }
    if (rt.hisarShockCd > was.shocks) out.push({ kind: 'HERO_SHOCK', by: 'HISAR', ...base, reach: 4.2, x1: unit.x, y1: unit.y });
    return out;
  }
}

function active(hull: CommanderHull, base: { from: number; commander: true; foe: boolean; x0: number; y0: number }, ahead: { x: number; y: number }, struck: readonly { x: number; y: number }[]): SiegeMoment {
  const at = struck[0] ?? ahead;
  return { kind: 'HERO_ACTIVE', by: hull, ...base, x1: at.x, y1: at.y, ...(struck.length > 0 ? { through: struck.map((p, i) => ({ ...p, delay: Math.min(0.2, i * 0.04) })) } : {}) };
}
