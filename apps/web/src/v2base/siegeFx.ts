import type { ShipType } from '@astera/rules/base2d';
import type { FxArt } from './siegeFxArt.generated.js';
import type { SiegeMoment } from './siegeView.js';

/**
 * THE BATTLE'S EFFECTS (owner 2026-12-03, 7–8). VFX briefs: what happens in the world, the library picture, why.
 * - LAND: a carrier lets a ship go; it falls in on its engines and its exhaust rolls the dust outward.
 *   `whiteshockwave01` laid on the ground, `impactwhite`-like jets left out. Says: yours, here, now.
 * - SWARM: pin-prick plasma bolts (`laserbeam02`, `t-impact02`); SNIPER: a rail shot, a hair-thin line there and gone
 *   (`laserbeam06`, `t-star02`); SHIELD: a slow heavy slug that rings on the hull (`laserbeam02`, `impactring01`);
 *   BOMBER: a dropped charge (`flare02`, `explosionanimated`); ASSASSIN: a blade of light across the target (`flare01`);
 *   VORTEX: a spun field that drags at the machines (`t-vortex-1`, `stylizedtrail09`); EMP: a discharge that crawls over
 *   the metal (`electricline01`); REPAIR: a tractor beam of nanites (`laserbeam06`, `t-heal-01`).
 * - Guns: BASTION a shell with a muzzle flame (`impactflame01`); HARPOON a bolt of steel (`flare02`); MORTAR a lobbed
 *   charge (`explosionanimated`, `whiteshockwave01`); THORN a plasma lance (`laserbeam02`, `impactring01`); ARC_PYLON
 *   lightning (`electricline01`).
 * - LOSS, FALL: `explosionanimated` and its smoke, dust, a cracked floor (`groundcracklarge01`). BREAK: the barrier's
 *   charge letting go (`electricline01`, `t-impact02`). TRAP: a blast (PLASMA_MINE), a spring's shove (PULSE_SPRING), a
 *   discharge (EMP_TRAP).
 * The attacker's light is cold, the base's is warm: whose shot it is reads before what it is.
 */
export interface Mote {
  art: FxArt;
  /** Tiles and height over the ground. */
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  /** Height of its arc over the straight way. */
  lob: number;
  delay: number;
  life: number;
  /** World units, at its start and its end; `wide` times as long along its way. */
  size: readonly [number, number];
  wide: number;
  /** FACE: upright to the viewer, turned `turn`; ALONG: lies along its way; BEAM: stretched from end to end. */
  reach: 'FACE' | 'ALONG' | 'BEAM';
  turn: number;
  spin: number;
  ground: boolean;
  color: string;
  /** 1: adds its light; 0: covers what is behind. */
  glow: number;
  /** Coloured by how bright the picture is (fire), not one colour. */
  heat: boolean;
  /** PLAY its frames once over its life, or hold the first. */
  play: boolean;
  /** Parts of its life spent coming in and going out. */
  fade: readonly [number, number];
}

/** How high a ship hovers. */
export const SHIP_H = 1;
/** How long a dropped ship takes to come down. */
export const LANDING_S = 0.42;
const COLD: Readonly<Record<ShipType, string>> = {
  SWARM: '#4fd8ff', SNIPER: '#9fe9ff', SHIELD: '#3f9dff', BOMBER: '#ffb34a', REPAIR: '#62f0a0', ASSASSIN: '#c9a2ff', VORTEX: '#8f7bff', EMP: '#6df3ff',
};
const WARM: Readonly<Record<string, string>> = { BASTION: '#ff9a3c', HARPOON: '#ffd48a', MORTAR: '#ff7a2c', THORN: '#ff5a4a', ARC_PYLON: '#ffe27a' };
const HOSTILE = '#ff8a5a';
/** Room a ship takes, so its blast fits it. */
const BULK: Readonly<Record<ShipType, number>> = { SWARM: 0.8, SNIPER: 1.1, SHIELD: 1.6, BOMBER: 1.3, REPAIR: 1.6, ASSASSIN: 1.3, VORTEX: 1.5, EMP: 1.5 };

type At = readonly [number, number, number];
const mote = (art: FxArt, at: At, over: Partial<Mote>): Mote => ({
  art, from: at, to: at, lob: 0, delay: 0, life: 0.3, size: [1, 1], wide: 1, reach: 'FACE', turn: 0, spin: 0, ground: false,
  color: '#ffffff', glow: 1, heat: false, play: true, fade: [0, 0.35], ...over,
});
const spark = (at: At, color: string, size: number, delay: number, turn = 0): Mote =>
  mote('SPARK', at, { color, delay, life: 0.24, size: [size * 0.6, size], turn });
const boom = (at: At, size: number, delay: number, color = '#ff9a3c'): Mote[] => [
  mote('BOOM', [at[0], at[1], at[2] + size * 0.12], { color, heat: true, glow: 0.35, delay, life: 0.62, size: [size * 0.75, size], fade: [0, 0.25] }),
];
const dust = (at: At, size: number, delay: number, color: string, life = 0.5): Mote =>
  mote('DUST', [at[0], at[1], 0.08], { ground: true, color, glow: 0.12, delay, life, size: [size * 0.6, size], fade: [0.05, 0.5] });

const isShip = (by: string | undefined): by is ShipType => by !== undefined && Object.hasOwn(COLD, by);
/** A different turn for each, the same every time it is drawn. */
const turnOf = (x: number, y: number): number => (x * 1.7 + y * 2.9) % 6.283;

/** A ship's blow, from where it flies to what it strikes. */
function strike(by: ShipType, a: At, b: At, color: string): Mote[] {
  const turn = turnOf(b[0] + a[1], b[1] + a[0]);
  switch (by) {
    case 'SWARM': return [
      mote('BOLT', a, { to: b, color, life: 0.1, size: [0.26, 0.26], wide: 3.4, reach: 'ALONG', play: false, fade: [0, 0] }),
      spark(b, color, 1.0, 0.1, turn),
    ];
    case 'SNIPER': return [
      mote('LINE', a, { to: b, color, life: 0.2, size: [0.22, 0.04], reach: 'BEAM', play: false, fade: [0, 0.6] }),
      mote('STAR', b, { color, life: 0.18, size: [1.3, 0.3], turn, play: false, fade: [0, 0.5] }),
    ];
    case 'SHIELD': return [
      mote('BOLT', a, { to: b, color, life: 0.16, size: [0.5, 0.5], wide: 2.6, reach: 'ALONG', play: false, fade: [0, 0] }),
      mote('RING', b, { color, delay: 0.16, life: 0.26, size: [1.2, 2.2], turn, fade: [0, 0.4] }),
      spark(b, color, 1.5, 0.16, turn),
    ];
    case 'BOMBER': return [
      mote('BLADE', a, { to: b, color, life: 0.2, lob: 0.7, size: [0.3, 0.3], wide: 1.5, reach: 'ALONG', play: false, fade: [0, 0] }),
      ...boom(b, 2.4, 0.2), dust(b, 2.6, 0.2, '#8f95a0'),
    ];
    case 'ASSASSIN': return [
      mote('CRESCENT', b, { color, life: 0.2, size: [2.3, 2.6], turn, spin: 5, play: false, fade: [0, 0.6] }),
      mote('STAR', b, { color: '#ffffff', delay: 0.05, life: 0.16, size: [0.9, 0.2], turn, play: false, fade: [0, 0.5] }),
    ];
    case 'VORTEX': return [
      mote('WAVE', a, { to: b, color, life: 0.26, size: [0.5, 0.2], reach: 'BEAM', play: false, fade: [0.1, 0.5] }),
      mote('VORTEX', b, { color, delay: 0.06, life: 0.5, size: [0.6, 2.4], turn, spin: -9, play: false, fade: [0.15, 0.5] }),
    ];
    case 'EMP': return [
      mote('ELECTRIC', a, { to: b, color, life: 0.26, size: [0.9, 0.9], reach: 'BEAM', fade: [0, 0.3] }),
      mote('ELECTRIC', b, { color, delay: 0.04, life: 0.34, size: [2.2, 2.2], turn, fade: [0, 0.3] }),
      mote('RING', b, { color, delay: 0.06, life: 0.3, size: [1.4, 2.6], turn, fade: [0, 0.4] }),
    ];
    case 'REPAIR': return [spark(b, color, 0.8, 0, turn)];
  }
}

/** A gun's shot, from its muzzle to the ship it is after. */
function shot(by: string | undefined, a: At, b: At): Mote[] {
  const color = WARM[by ?? ''] ?? HOSTILE;
  const turn = turnOf(b[0], b[1]);
  switch (by) {
    case 'HARPOON': return [
      mote('BLADE', a, { to: b, color, life: 0.13, size: [0.16, 0.16], wide: 6, reach: 'ALONG', play: false, fade: [0, 0] }),
      mote('STAR', b, { color, delay: 0.13, life: 0.16, size: [0.9, 0.25], turn, play: false, fade: [0, 0.5] }),
    ];
    case 'MORTAR': return [
      mote('FLAME', a, { color, life: 0.22, size: [1.2, 1.6], turn }),
      mote('BLADE', a, { to: b, color: '#3a2a20', glow: 0, life: 0.34, lob: 4.5, size: [0.42, 0.42], wide: 1.4, reach: 'ALONG', play: false, fade: [0, 0] }),
      ...boom(b, 3.4, 0.34), dust(b, 4, 0.34, '#9a9088'),
    ];
    case 'THORN': return [
      mote('BOLT', a, { to: b, color, life: 0.17, size: [0.55, 0.55], wide: 3, reach: 'ALONG', play: false, fade: [0, 0] }),
      mote('RING', b, { color, delay: 0.17, life: 0.28, size: [1.2, 2.4], turn, fade: [0, 0.4] }),
      mote('FLAME', b, { color, delay: 0.17, life: 0.3, size: [1.4, 2.0], turn }),
    ];
    case 'ARC_PYLON': return [
      mote('ELECTRIC', a, { to: b, color, life: 0.2, size: [1.1, 1.1], reach: 'BEAM', fade: [0, 0.2] }),
      mote('ELECTRIC', b, { color, life: 0.26, size: [1.6, 1.6], turn, fade: [0, 0.3] }),
    ];
    default: return [
      mote('FLAME', a, { color, life: 0.18, size: [0.9, 1.3], turn }),
      mote('BOLT', a, { to: b, color, life: 0.13, size: [0.36, 0.36], wide: 2.6, reach: 'ALONG', play: false, fade: [0, 0] }),
      spark(b, color, 1.3, 0.13, turn),
    ];
  }
}

/** What a moment draws. `place` is where a ship is drawn (the crowd's), when it is on the field. */
export function motesOf(m: SiegeMoment, place: (idx: number) => { x: number; y: number } | undefined): Mote[] {
  const src = m.from === undefined ? undefined : place(m.from);
  const dst = m.to === undefined ? undefined : place(m.to);
  const x0 = src?.x ?? m.x0, y0 = src?.y ?? m.y0;
  const still = m.x0 === m.x1 && m.y0 === m.y1;
  const x1 = dst?.x ?? (still ? x0 : m.x1), y1 = dst?.y ?? (still ? y0 : m.y1);
  const ship = isShip(m.by) ? m.by : null;
  const bulk = ship ? BULK[ship] : 1;
  const turn = turnOf(x0, y0);
  switch (m.kind) {
    case 'BLOW': return strike(ship ?? 'SWARM', [x0, y0, SHIP_H], [x1, y1, m.to === undefined ? 0.8 : SHIP_H], COLD[ship ?? 'SWARM']);
    case 'SHOT': return ship
      ? strike(ship, [x0, y0, SHIP_H], [x1, y1, SHIP_H], HOSTILE)
      : shot(m.by, [x0, y0, m.by === 'ARC_PYLON' ? 2.2 : 1.6], [x1, y1, SHIP_H]);
    case 'HEAL': return [
      mote('LINE', [x0, y0, SHIP_H], { to: [x1, y1, SHIP_H], color: COLD.REPAIR, life: 0.4, size: [0.2, 0.1], reach: 'BEAM', play: false, fade: [0.2, 0.4] }),
      ...[0, 1].map((i) => mote('PLUS', [x1 + i * 0.5 - 0.25, y1, SHIP_H + 0.3], {
        to: [x1 + i * 0.5 - 0.25, y1, SHIP_H + 1.5], color: COLD.REPAIR, delay: i * 0.12, life: 0.6, size: [0.34, 0.5], play: false, fade: [0.15, 0.4],
      })),
    ];
    case 'LAND': return [
      mote('BLADE', [x0, y0, SHIP_H + 8], { to: [x0, y0, SHIP_H + 0.4], color: '#7fe6ff', life: LANDING_S * 0.62, size: [bulk * 0.16, bulk * 0.28], wide: 7, reach: 'ALONG', play: false, fade: [0.1, 0.4] }),
      dust([x0, y0, 0], bulk * 2.1, LANDING_S * 0.72, '#b9c4d4'),
      mote('RING', [x0, y0, 0.1], { ground: true, color: '#7fe6ff', delay: LANDING_S * 0.72, life: 0.28, size: [bulk * 0.7, bulk * 1.7], turn, fade: [0, 0.5] }),
    ];
    case 'OUT': return [dust([x0, y0, 0], bulk * 1.6, 0, '#b09a8c'), mote('RING', [x0, y0, 0.1], { ground: true, color: HOSTILE, life: 0.3, size: [bulk * 0.7, bulk * 1.7], turn, fade: [0, 0.5] })];
    case 'LOSS': return [
      ...boom([x0, y0, SHIP_H], bulk * 2.1, 0),
      mote('RING', [x0, y0, SHIP_H], { color: '#ffd9a0', life: 0.24, size: [bulk, bulk * 2], turn, fade: [0, 0.5] }),
      mote('SMOKE', [x0, y0, SHIP_H], { to: [x0, y0, SHIP_H + 1.2], color: '#4a4f59', glow: 0, heat: true, delay: 0.2, life: 0.8, size: [bulk, bulk * 1.9], fade: [0.15, 0.5] }),
    ];
    case 'FALL': {
      const size = m.size ?? 3;
      return [
        ...boom([x0, y0, size * 0.3], size * 1.7, 0),
        ...boom([x0 + size * 0.22, y0 - size * 0.18, size * 0.2], size * 1.0, 0.12, '#ffc46a'),
        ...boom([x0 - size * 0.24, y0 + size * 0.16, size * 0.2], size * 0.9, 0.2, '#ff7a2c'),
        mote('RING', [x0, y0, size * 0.35], { color: '#ffe2b4', life: 0.26, size: [size * 0.8, size * 2], turn, fade: [0, 0.5] }),
        dust([x0, y0, 0], size * 2.1, 0.05, '#a4a8b0', 0.75),
        mote('SMOKE', [x0, y0, size * 0.5], { to: [x0, y0, size * 0.5 + 2], color: '#565b64', glow: 0, heat: true, delay: 0.3, life: 1.3, size: [size, size * 1.7], fade: [0.2, 0.5] }),
        mote('CRACK', [x0, y0, 0.07], { ground: true, color: '#ff8a3a', glow: 0.5, life: 5, size: [size * 1.5, size * 1.5], turn, play: false, fade: [0, 0.85] }),
      ];
    }
    case 'BREAK': return [
      mote('ELECTRIC', [x0, y0, 0.7], { color: '#7cc4ff', life: 0.32, size: [1.6, 1.6], turn, fade: [0, 0.3] }),
      spark([x0, y0, 0.7], '#9fd6ff', 1.5, 0, turn),
      dust([x0, y0, 0], 1.5, 0.04, '#9aa4b4'),
    ];
    case 'TRAP': return m.by === 'PULSE_SPRING'
      ? [mote('RING', [x0, y0, 0.12], { ground: true, color: '#ffb05a', life: 0.34, size: [0.6, 3], turn, fade: [0, 0.4] }), dust([x0, y0, 0], 2, 0, '#b0a090')]
      : m.by === 'EMP_TRAP'
        ? [...boom([x0, y0, 0.5], 4, 0, '#ffb44a'), mote('ELECTRIC', [x0, y0, 0.6], { color: '#ffe27a', life: 0.4, size: [4, 4], turn, fade: [0, 0.3] }), dust([x0, y0, 0], 5, 0.04, '#a0988c', 0.7)]
        : [...boom([x0, y0, 0.4], 2.8, 0), dust([x0, y0, 0], 3.4, 0.03, '#a0988c', 0.6)];
    case 'HIT':
    case 'HURT': return [];
  }
}

/** How hard a moment shakes the view, 0–1. */
export function shakeOf(m: SiegeMoment): number {
  if (m.kind === 'FALL') return m.by === 'COMMAND_CENTER' ? 1 : 0.35;
  return m.kind === 'TRAP' && m.by !== 'PULSE_SPRING' ? 0.3 : 0;
}

/** Where a mote is, `t` (0–1) through its life. */
export function moteAt(m: Mote, t: number): { x: number; y: number; h: number; size: number; alpha: number } {
  const size = m.size[0] + (m.size[1] - m.size[0]) * (1 - (1 - t) * (1 - t));
  const alpha = Math.min(m.fade[0] > 0 ? Math.min(1, t / m.fade[0]) : 1, m.fade[1] > 0 ? Math.min(1, (1 - t) / m.fade[1]) : 1);
  const flies = m.reach !== 'BEAM';
  const k = flies ? t : 0.5;
  return {
    x: m.from[0] + (m.to[0] - m.from[0]) * k,
    y: m.from[1] + (m.to[1] - m.from[1]) * k,
    h: m.from[2] + (m.to[2] - m.from[2]) * k + (flies ? m.lob * 4 * t * (1 - t) : 0),
    size, alpha,
  };
}
