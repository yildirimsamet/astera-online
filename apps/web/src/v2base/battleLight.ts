import * as THREE from 'three';
import { SHIP_TYPES, type ShipType } from '@astera/rules/base2d';
import { BULK, SHIP_H, type Place } from './siegeFx.js';
import type { SiegeMoment } from './siegeView.js';

/**
 * LIGHT ON THE DECK (review 2026-12-15 D2/C7; owner: "hafif ve cihazı yormayacak ama çirkin görünmeyen"). A blast, a broken
 * barrier and a heavy hit light the deck plates under them for a moment, never a real lamp: the ground's shader reads a few
 * numbers (`BATTLE_LIGHT`) and lights its own picture and normal map with them, so raised plates catch it and seams stay dark.
 *
 * VFX brief: what, a blast's light falling from where it burst onto the plates around it for a third of a second; asset, no
 * picture, the ground's own art (`ground/deck*.webp`) lit by the shader; why, the deck answers the fight, warm for fire,
 * blue for a shield, and its size tells how heavy the blow was.
 */
export interface Flash {
  /** Tiles, and height over the ground. */
  x: number; y: number; h: number;
  /** Tiles the light reaches. */
  reach: number;
  /** Linear colour, about 0–1 a channel. */
  color: readonly [number, number, number];
  peak: number;
  /** Seconds, and seconds before it starts. */
  life: number;
  delay: number;
}

/** The lights the deck can hold at once: the shader's loop is this long. */
export const LIGHT_SLOTS = 8;

const FIRE = [1, 0.52, 0.18] as const;
const SHIELD = [0.3, 0.62, 1] as const;
const BARRIER = [0.42, 0.7, 1] as const;
/** Each capsule's light, linear (CAPSULE_ART colours); Smoke none: it is matter, not a blast. */
const CAPSULE_LIGHT: Readonly<Record<string, Flash['color']>> = {
  RAGE: [1, 0.25, 0.55], MEND: [0.3, 1, 0.5], FIELD_MEND: [0.3, 1, 0.5], PLASMA: [0.4, 0.85, 1], BLIGHT: [0.6, 0.9, 0.15], BREAKER: [1, 0.62, 0.15],
};
/** Seconds a flash takes to flare. */
const FLARE_S = 0.03;

const shipOf = (by: string | undefined): ShipType | undefined => SHIP_TYPES.find((t) => t === by);

/** What a moment lights. Only the few that matter: the crowd of ordinary shots would flicker the whole deck. */
export function flashesOf(m: SiegeMoment, place: (idx: number) => Place | undefined): Flash[] {
  const src = m.from === undefined ? undefined : place(m.from);
  const ship = shipOf(m.by);
  const bulk = ship ? BULK[ship] : 1;
  const at = (x: number, y: number, h: number, reach: number, color: Flash['color'], peak: number, life: number, delay = 0): Flash[] =>
    [{ x, y, h, reach, color, peak, life, delay }];
  switch (m.kind) {
    // Short (savaş okunabilirliği R9): the burst lights the deck and is gone, never a wash over the fight.
    case 'LOSS': return at(src?.x ?? m.x0, src?.y ?? m.y0, src?.h ?? SHIP_H, 2.5 + bulk * 2.5, FIRE, 1.2, 0.18);
    case 'FALL': {
      const cc = m.by === 'COMMAND_CENTER';
      return at(m.x0, m.y0, (m.size ?? 3) * 0.6, (m.size ?? 3) * (cc ? 3 : 2.4), FIRE, cc ? 1.8 : 1.5, cc ? 0.35 : 0.25);
    }
    case 'TRAP': return m.by === 'PULSE_SPRING' ? [] : at(m.x1, m.y1, 1.2, 5, FIRE, 1.3, 0.36);
    case 'SHATTER': return at(m.x0, m.y0, src?.h ?? SHIP_H, 2 + bulk * 2.5, SHIELD, 1.1, 0.3);
    case 'BREAK': return at(m.x0, m.y0, 1, 3.5, BARRIER, 0.9, 0.28);
    case 'BLOW': return m.by === 'BOMBER' ? at(m.x1, m.y1, 0.8, 3.5, FIRE, 1, 0.3, m.flight ?? 0) : [];
    // A capsule lights the deck where it lands (Faz 5 step 5.8b), in its own colour; a Plasma bolt as it strikes.
    case 'DROP': { const c = CAPSULE_LIGHT[m.by ?? '']; return c ? at(m.x1, m.y1, 0.6, 4, c, 1, 0.32, m.flight ?? 0) : []; }
    case 'BOLT': return at(m.x1, m.y1, 1.5, 4.5, CAPSULE_LIGHT.PLASMA!, 1.4, 0.26);
    case 'HERO_ACTIVE': {
      const c = m.by === 'HISAR' ? SHIELD : m.by === 'KILAVUZ' ? ([0.62, 0.38, 1] as const) : FIRE;
      return at(src?.x ?? m.x0, src?.y ?? m.y0, src?.h ?? SHIP_H, 7.5, c, 1.45, 0.38);
    }
    case 'HERO_SHOCK': return at(src?.x ?? m.x0, src?.y ?? m.y0, src?.h ?? SHIP_H, 6.2, SHIELD, 1.25, 0.30);
    case 'SHOT': return m.by === 'MORTAR' ? at(m.x1, m.y1, 0.8, 3.5, FIRE, 1, 0.3, m.flight ?? 0) : [];
    default: return [];
  }
}

/** How bright a flash is `age` seconds after its moment: dark until its delay, a quick flare, then a fall to nothing. */
export function powerOf(f: Flash, age: number): number {
  const t = age - f.delay;
  if (t <= 0 || t >= f.life) return 0;
  if (t < FLARE_S) return f.peak * (t / FLARE_S);
  const k = 1 - (t - FLARE_S) / (f.life - FLARE_S);
  return f.peak * k * k;
}

export interface Lit { flash: Flash; age: number }
export interface Slot { x: number; y: number; h: number; reach: number; color: readonly [number, number, number] }

/** The flashes still to burn (`kept`), and the brightest few now, their colour scaled by how bright they are (`slots`). */
export function litSlots(all: readonly Lit[]): { slots: Slot[]; kept: Lit[] } {
  const kept = all.filter((l) => l.age < l.flash.delay + l.flash.life);
  const slots = kept
    .map((l) => ({ l, p: powerOf(l.flash, l.age) }))
    .filter((s) => s.p > 0)
    .sort((a, b) => b.p - a.p)
    .slice(0, LIGHT_SLOTS)
    .map(({ l, p }) => ({ x: l.flash.x, y: l.flash.y, h: l.flash.h, reach: l.flash.reach, color: [l.flash.color[0] * p, l.flash.color[1] * p, l.flash.color[2] * p] as const }));
  return { slots, kept };
}

/**
 * What the ground's shader reads: each slot's place in the world (x, height, z) and reach in `at`, its colour in `color`;
 * `count` how many are lit. Shared, as `BASE_GRADE` is: the battle writes, the ground reads.
 */
export const BATTLE_LIGHT = {
  at: { value: Array.from({ length: LIGHT_SLOTS }, () => new THREE.Vector4()) },
  color: { value: Array.from({ length: LIGHT_SLOTS }, () => new THREE.Vector3()) },
  count: { value: 0 },
};
