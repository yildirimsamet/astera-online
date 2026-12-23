/**
 * WHERE EVERYTHING IS IN A GEM DELIVERY (owner 2026-12-23, UI-06, UI-07). A cargo pod drops onto the pad, its lid blows open and
 * the gems pour out, fall, bounce and lie still. Every place is worked out from the time alone, so the show is the same at any
 * frame rate (EN-16). Lengths are in the stage's own units: x from the pad's middle, y from its top, up is minus.
 */

/** The pod reaches the pad. */
export const DROP_MS = 420;
/** The lid blows open; from here the gems pour and the figure counts. */
export const OPEN_MS = 950;
/** The clamps rattle from here until the lid goes. */
export const RATTLE_MS = DROP_MS + 200;
/** The last gem leaves the pod this long after the first. */
const POUR_MS = 620;
/** Every gem lies still. */
export const SETTLED_MS = OPEN_MS + POUR_MS + 1_650;
/** The pad's top, an ellipse: half its width and half its depth. */
export const PAD = { rx: 104, ry: 17 } as const;
/** The pod's opening over the pad. */
export const MOUTH = 84;

const FALL_FROM = 460;
const GRAVITY = 2_100;
/** What a bounce keeps of the fall's speed, the first and the second. */
const BOUNCE = [0.32, 0.3] as const;
/** How high the gems pile up in the middle of the pad at a full pour. */
const PILE = 34;
const MOST = 58;

/** How many gems pour for a pack: a handful for the smallest, a flood for the vault (UI-08). */
export const gemsFor = (gems: number): number =>
  Math.round(Math.min(MOST, Math.max(10, 10 + 48 * (Math.log(Math.max(gems, 80) / 80) / Math.log(14_000 / 80)))));

export interface PouredGem {
  /** When it leaves the pod. */
  at: number;
  /** Its speed as it leaves, up is minus. */
  vy: number;
  /** Where it comes to rest. */
  x: number; y: number;
  /** How deep on the pad it lies (behind the pod is minus): what is drawn first. */
  ground: number;
  /** Across the opening, where it leaves. */
  from: number;
  size: number; tilt: number; roll: number; turns: number;
  /** Its flight and its two bounces (s), and what share of the way across each one covers. */
  legs: readonly [number, number, number];
  /** Its speed as each bounce begins, up. */
  ups: readonly [number, number];
}

const part = (n: number): number => n - Math.floor(n);

/** The gems of one pour, spread evenly over the pad (a low-discrepancy sequence: no two fall on one spot, and it never varies). */
export function pour(count: number): PouredGem[] {
  return Array.from({ length: count }, (_, i): PouredGem => {
    const [a, b, c, d] = [part((i + 0.5) * 0.7548776662), part((i + 0.5) * 0.5698402910), part((i + 1) * 0.3247179572), part((i + 1) * 0.4384471872)];
    const r = Math.sqrt(b);
    const x = PAD.rx * r * Math.cos(a * Math.PI * 2);
    const ground = PAD.ry * r * Math.sin(a * Math.PI * 2);
    const y = ground - PILE * (count / MOST) * (1 - r) * d;
    const vy = -(480 + 500 * c * c);
    const hit = Math.sqrt(vy * vy + 2 * GRAVITY * (MOUTH + y));
    const ups = [hit * BOUNCE[0], hit * BOUNCE[0] * BOUNCE[1]] as const;
    return {
      at: OPEN_MS + POUR_MS * (i / count), vy, x, y, ground, from: (d - 0.5) * 52, size: 21 + 9 * c, tilt: (d - 0.5) * 0.9, roll: (a - 0.5) * 9, turns: 3 + 6 * b,
      legs: [(hit - vy) / GRAVITY, (2 * ups[0]) / GRAVITY, (2 * ups[1]) / GRAVITY], ups,
    };
  });
}

export interface GemPlace { x: number; y: number; angle: number; /** 1 facing, 0 edge on: the gem tumbling. */ flip: number }

/** One gem at `ms` into the show; null while it is still in the pod. */
export function gemAt(gem: PouredGem, ms: number): GemPlace | null {
  if (ms < gem.at) return null;
  const [fall, first, second] = gem.legs;
  const all = fall + first + second;
  const t = Math.min(all, (ms - gem.at) / 1000);
  // Each bounce slows it across as well.
  const across = Math.min(t, fall) + 0.5 * Math.min(Math.max(0, t - fall), first) + 0.25 * Math.max(0, t - fall - first);
  const x = gem.from + (gem.x - gem.from) * (across / (fall + 0.5 * first + 0.25 * second));
  const hop = (up: number, s: number): number => gem.y - up * s + (GRAVITY * s * s) / 2;
  const y = t >= all ? gem.y : t < fall ? -MOUTH + gem.vy * t + (GRAVITY * t * t) / 2 : t < fall + first ? hop(gem.ups[0], t - fall) : hop(gem.ups[1], t - fall - first);
  const left = (all - t) ** 2 / all;
  return { x, y, angle: gem.tilt + gem.roll * left, flip: Math.cos(gem.turns * left) };
}

/** Where a gem is called to the counter from: where it is, or the pod's mouth for one that has not come out yet. */
export const takenFrom = (gem: PouredGem, ms: number): GemPlace | null => gemAt(gem, Math.max(ms, gem.at));

export interface PodPose { y: number; sx: number; sy: number; tilt: number; open: boolean }

/** The pod at `ms`: falling, squashed by the landing, straining at its clamps, thrown open. */
export function podAt(ms: number): PodPose {
  if (ms < DROP_MS) return { y: -FALL_FROM * (1 - (ms / DROP_MS) ** 2), sx: 0.96, sy: 1.05, tilt: 0, open: false };
  const since = ms - (ms < OPEN_MS ? DROP_MS : OPEN_MS);
  const spring = (ms < OPEN_MS ? -0.17 : 0.16) * Math.exp(-since / 95) * Math.cos(since / 48);
  const strain = ms > RATTLE_MS && ms < OPEN_MS ? (ms - RATTLE_MS) / (OPEN_MS - RATTLE_MS) : 0;
  return { y: 0, sx: 1 - spring * 0.6, sy: 1 + spring, tilt: 0.055 * strain * Math.sin(ms / 14), open: ms >= OPEN_MS };
}

/** How far the whole stage is knocked, by the landing and by the lid. */
export function knockAt(ms: number): number {
  const since = ms >= OPEN_MS ? ms - OPEN_MS : ms - DROP_MS;
  return since < 0 ? 0 : 5 * Math.exp(-since / 80) * Math.sin(since / 11);
}

/** Sent to the counter: one gem's flight, and the last one's spare start. */
const FLY_MS = 460;
const FLY_SPREAD_MS = 320;
export const FLY_LAST_MS = FLY_MS + FLY_SPREAD_MS;

/** How far gem `i` of `count` is on its way to the counter, 0 to 1: slow off the pad, then drawn in. */
export function flownAt(i: number, count: number, ms: number): number {
  const k = Math.min(1, Math.max(0, (ms - FLY_SPREAD_MS * (count > 1 ? i / (count - 1) : 0)) / FLY_MS));
  return k * k * (1.6 * k - 0.6 * k * k);
}
