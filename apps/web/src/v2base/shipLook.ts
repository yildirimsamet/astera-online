import * as THREE from 'three';
import { SHIP_SIZE, type ShipType } from '@astera/rules/base2d';
import { placed, shipProfile, type SiegeUnit } from '@astera/rules/siege2d';

/**
 * HOW A SHIP LOOKS AND FLIES (owner 2026-12-05: "bir savaşı okuyabilmeliyim"). One place for how wide a hull is drawn,
 * the room it keeps, how high it cruises, where its nose and tail are, and when it flashes or shows its health.
 * Nothing here is read by the battle.
 */
/** How wide a ship's hull is drawn, in tiles: the battle engine's own size table, so what is drawn is what takes room. */
export const shipLook = (ship: ShipType): number => SHIP_SIZE[ship];
/** Cruise heights (tiles): ships that fly over walls (`jumper`) high, wall-bound ships low, a wall-breaker at work lower still. */
export const HIGH = 3.4, LOW = 2.0, AT_WALL = 1.4;
/** Each ship's own layer, ±0.45, from its number: the same ship always flies at the same layer. */
export const layerOf = (idx: number): number => (((idx * 0.6180339887) % 1) - 0.5) * 0.9;
/** A ship on its way to a place or a target flies this much higher than one standing at its place (plan §3). */
export const TRANSIT_LIFT = 1.1;
export const cruiseHeight = (u: { idx: number; jumper: boolean; atWall: boolean; moving: boolean }): number =>
  (u.atWall ? AT_WALL : u.jumper ? HIGH : LOW) + layerOf(u.idx) + (u.moving ? TRANSIT_LIFT : 0);
/** Height on the field before the siege starts: matches the siege's initial transit height so ships never jump up on handoff (owner 2026-12-11). */
export const fieldHeight = (idx: number, ship: ShipType): number =>
  cruiseHeight({ idx, jumper: shipProfile(ship, 1).jumper, atWall: false, moving: true });
/** The height a ship is drawn at: the siege's cruise height once it has an engine unit there, else its field height. */
export const flightHeight = (u: { idx: number; ship: ShipType }, engine?: SiegeUnit): number => engine
  ? cruiseHeight({ idx: u.idx, jumper: engine.jumper, atWall: engine.target?.kind === 'WALL', moving: inTransit(engine) })
  : fieldHeight(u.idx, u.ship);
/** On its way: not yet in its place for the target it has, or more than 0.05 tiles from the place it claimed. */
export const inTransit = (u: SiegeUnit): boolean => !placed(u) || (Number.isFinite(u.placeX) && Math.hypot(u.x - u.placeX, u.y - u.placeY) > 0.05);
/** The height a ship has `seconds` on from `h`, reaching `want`: 95 % of the way in 0.45 s, going up or down. */
export const easeHeight = (h: number, want: number, seconds: number): number => h + (want - h) * (1 - Math.exp((-3 * seconds) / 0.45));
/** A small bob, as the hulls always had. */
export const bobOf = (idx: number, seconds: number): number => Math.sin(seconds * 1.9 + idx * 1.7) * 0.1 + Math.sin(seconds * 3.1 + idx * 4.3) * 0.04;
/** Where a hull's nose and tail are: `along` = +0.42 nose, −0.45 tail, of its drawn width, along its yaw (0 points +y, π/2 points +x). */
export const alongHull = (x: number, y: number, yaw: number, width: number, along: number): { x: number; y: number } =>
  ({ x: x + Math.sin(yaw) * width * along, y: y + Math.cos(yaw) * width * along });
/** 1 at the moment of a hit, 0 a sixth of a second later. */
export const flashOf = (sinceHit: number): number => Math.max(0, 1 - sinceHit / 0.15);
/**
 * How far a hit ship is jolted sideways, tiles, `sinceHit` s after the blow (review 2026-12-15 C1; GF-03): the struck
 * hull kicks, swings back smaller twice and settles in 0.18 s, so the eye finds which ship took it.
 */
const KNOCK_S = 0.18;
export const knockOf = (sinceHit: number): number => {
  if (sinceHit <= 0 || sinceHit >= KNOCK_S) return 0;
  const k = sinceHit / KNOCK_S;
  return 0.12 * (1 - k) * (1 - k) * Math.sin(k * Math.PI * 3);
};
/**
 * How long a hurt ship's bar stays after a hit (s), and the health under which it stays for good (review B2, UI-02,
 * GF-15: forty bars at once drowned the fight; a bar says "just hit" or "about to go").
 */
export const BAR_HOLD_S = 2.5;
export const BAR_LOW = 0.35;
/** A hurt ship carries a bar just after it is hit (`sinceHit` s ago) or while it is near its end. */
export const barShown = (health: number, sinceHit: number): boolean => health < 0.999 && (sinceHit < BAR_HOLD_S || health < BAR_LOW);

/**
 * The shadow under a flying ship: a hard dark ellipse on the deck at the ship's engine point, 0.8 of its hull wide and
 * 0.55 long, lighter the higher it flies (never under 0.42, so it reads on the dark deck). VFX brief: the ship blocks the light, so a dark ellipse lies
 * under it (what); the shader is the rocket's contact shadow, no library asset (library); on an isometric view a flying
 * ship's true spot is its shadow, as in CoC (why).
 */
export function groundShadow(ship: ShipType, h: number): { width: number; length: number; alpha: number } {
  return { width: 0.8 * shipLook(ship), length: 0.55 * shipLook(ship), alpha: Math.max(0.42, 0.62 * (1 - h / 8)) };
}

/**
 * A SHIP'S LOOK IN A FIGHT (owner 2026-12-08 night): the type reads from the hull's own paint, the side from a small
 * mark over it, the shape from a border in its own colour round its silhouette; the metal is bare titanium catching the sky, not
 * paint lit white ("kontrastı sağlamak != zemini siyaha gemileri beyaza boyamak").
 */
type Side = 'ATTACK' | 'DEFENSE';
/** The hulls' metal: shiny, catching the sky's reflection; barely lit by itself. */
export const HULL_METAL = { metalness: 0.72, roughness: 0.32, selfLit: 0.08, sky: 3.6 } as const;
/** The hull's instance tint: its own paint on either side, flashing brighter for a sixth of a second when hit. */
export const hullTint = (_team: Side, flash: number): THREE.Color => new THREE.Color(1, 1, 1).multiplyScalar(1 + 1.6 * flash);
/** Each side's mark over its ships: a clean azure and a crimson, lighter so they do not jar (owner 2026-12-09 M4, 2026-12-11). */
export const TEAM_MARK = { ATTACK: '#6ba6ff', DEFENSE: '#ff6b81' } as const satisfies Record<Side, string>;
/**
 * The mark's size: this many tiles across, so it grows and shrinks with the ships as the camera comes in or goes out
 * (owner 2026-12-09 M7); about 6.9 px at a big fleet's usual 11.5 px a tile, a little under the old fixed 8 (M4). It is
 * never smaller than a dot can be seen, nor bigger than a dot.
 */
const MARK_TILES = 0.6;
export const MARK_MIN_PX = 3;
export const MARK_MAX_PX = 6;
/** The mark's size in CSS pixels where a tile is `pxPerTile` across (the shader does the same per mark). */
export const markPx = (pxPerTile: number): number => Math.min(MARK_MAX_PX, Math.max(MARK_MIN_PX, MARK_TILES * pxPerTile));
/** The same numbers for the shader. */
export const MARK_SIZE = { tiles: MARK_TILES, min: MARK_MIN_PX, max: MARK_MAX_PX } as const;
/**
 * A ship's health bar (tiles; owner 2026-12-09 R4): wider and thicker than 1.1 × 0.24 so it reads, and set off the hull
 * toward the screen's top by `lift` from its middle. Seen straight down heights collapse, so a bar only raised over the
 * hull sat on its mark; standing off past the hull's edge it never covers the hull or the mark.
 */
export const SHIP_BAR = { wide: 1.5, high: 0.22, lift: (ship: ShipType): number => shipLook(ship) / 2 + 0.4 } as const;
/** Where the mark floats: just over the hull. */
export const markHeight = (height: number, ship: ShipType): number => height + shipLook(ship) * 0.75 + 0.2;
/**
 * Each hull's own colour, read off its texture (owner 2026-12-08: "texture'ı kırmızı olan geminin rengi kırmızı"),
 * lifted to a mid tone and spread where two textures share a hue, so no two types wear the same.
 */
export const HULL_COLOR = {
  // 2026-12-15 hulls: measured off their renders (white Swarm, steel Bulwark, sage Sniper, teal Shield, …).
  SWARM: '#aeb6bf', BULWARK: '#5d7f9e', SNIPER: '#7d9475', SHIELD: '#2f8fa0', REPAIR: '#c9a043', SHREDDER: '#3d8088',
  BOMBER: '#c76a35', HUNTER: '#b8393a', GUARDIAN: '#b8b2a6', ASSASSIN: '#9c2f2d', LANCER: '#b0444c', VORTEX: '#9a82d0', EMP: '#3b74d0',
} as const satisfies Record<ShipType, string>;
/** The border round a ship, CSS pixels (owner 2026-12-08: a quarter thinner than 1.4, then a device pixel thinner). */
export const OUTLINE_PX = 0.7;
/** The white hulls, bordered in black (owner 2026-12-15: "Beyaz gemilerin outline rengi siyah olmalı"). */
const WHITE_HULLS: ReadonlySet<ShipType> = new Set(['SWARM', 'GUARDIAN']);
const BLACK_RIM = '#0c0f13';
/** The border round a ship: its own colour a tone lighter, black round a white hull; either side (whose it is, the mark says). */
export function outlineOf(ship: ShipType): THREE.Color {
  return WHITE_HULLS.has(ship) ? new THREE.Color().setStyle(BLACK_RIM, THREE.SRGBColorSpace) : rimOf(HULL_COLOR[ship]);
}

/** A border's colour: this colour a tone lighter (a ship's, a building's). */
export function rimOf(hex: string): THREE.Color {
  // A tone as the eye sees it: in sRGB, not in the renderer's linear working space.
  const own = new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  return new THREE.Color().setHSL(own.h, own.s, Math.min(0.85, own.l + 0.14), THREE.SRGBColorSpace);
}

/**
 * A SHIP IN STEALTH (owner 2026-12-09 M2, boosted 2026-12-14 for top-down readability): translucent ghost interior
 * plus bright shimmering Fresnel edges in the ship's side colour so stealth units read clearly by eye without looking
 * solid.
 */
export const CLOAK_LOOK = {
  /** Subtle interior ghost fill so flat top-facing plates remain readable from the isometric camera. */
  core: 0.24,
  /** Broad Fresnel falloff exponent (lower = wider, clearer silhouette rim). */
  rimPower: 1.6,
  /** Additive brightness multiplier on grazing silhouette edges. */
  rimGain: 1.2,
  /** White-hot highlight blend along the outer silhouette rim. */
  rimHot: 0.35,
  /** Shimmer wave centre and amplitude (stays >= 0.56 so the cloak never vanishes). */
  waveBase: 0.78,
  waveAmp: 0.22,
  waveRate: 6.0,
} as const;
export const cloakTint = (team: Side): THREE.Color => new THREE.Color(TEAM_MARK[team]);
/** `time`: seconds, shared with whoever draws it, so the wave runs. */
export function cloakMaterial(time: { value: number } = { value: 0 }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uTime: time },
    vertexShader: /* glsl */`
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vTint;
      void main() {
        vec4 local = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          local = instanceMatrix * local;
          n = mat3(instanceMatrix) * n;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vTint = instanceColor;
        #else
          vTint = vec3(1.0);
        #endif
        vec4 mv = modelViewMatrix * local;
        vN = normalize(normalMatrix * n);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vTint;
      void main() {
        float edge = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), ${CLOAK_LOOK.rimPower.toFixed(2)});
        float wave = ${CLOAK_LOOK.waveBase.toFixed(2)} + ${CLOAK_LOOK.waveAmp.toFixed(2)} * sin(uTime * ${CLOAK_LOOK.waveRate.toFixed(2)} + gl_FragCoord.y * 0.06);
        vec3 tone = mix(vTint, vec3(1.0), edge * ${CLOAK_LOOK.rimHot.toFixed(2)});
        float energy = (${CLOAK_LOOK.core.toFixed(2)} + edge * ${CLOAK_LOOK.rimGain.toFixed(2)}) * wave;
        gl_FragColor = vec4(tone * energy, 1.0);
      }`,
  });
}
