import * as THREE from 'three';
import { SHIP_SIZE, type CommanderHull, type ShipType } from '@astera/rules/base2d';
import { placed, shipProfile, type SiegeUnit } from '@astera/rules/siege2d';

/**
 * HOW A SHIP LOOKS AND FLIES (owner 2026-12-05: "bir savaşı okuyabilmeliyim"). One place for how wide a hull is drawn,
 * the room it keeps, how high it cruises, where its nose and tail are, and when it flashes or shows its health.
 * Nothing here is read by the battle.
 */
/** Heroic battlefield widths (tiles) for the 3 Commander Ship 3D models — unmistakably larger than escort hulls. */
export const COMMANDER_LOOK: Readonly<Record<CommanderHull, number>> = {
  AKINCI: 3.05,
  HISAR: 3.45,
  KILAVUZ: 3.15,
};
/** How wide a ship's hull is drawn, in tiles: the battle engine's own size table, so what is drawn is what takes room. */
export const shipLook = (ship: ShipType): number => SHIP_SIZE[ship];
/** Drawn width for any unit, respecting Commander Ships' larger flagship 3D hulls. */
export const unitLook = (u: { ship: ShipType; commander?: CommanderHull | undefined }): number =>
  (u.commander ? COMMANDER_LOOK[u.commander] : SHIP_SIZE[u.ship]);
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
/** A hull hit again within this long keeps its first flash and jolt (s): under heavy fire it blinks, it does not stay white (review 2026-12-31). */
const FLASH_REST_S = 0.35;
/** When the flash shown began, now that the hull is hit `now` and last flashed `last`. */
export const flashFrom = (last: number, now: number): number => (now - last < FLASH_REST_S ? last : now);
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
 * The white piece behind a hurt ship's bar (savaş okunabilirliği R3, UI-02): the bar drops to the truth at once, the
 * piece holds what the hit took for `hold` s, then melts at `rate` bars a second, so the eye sees how much went.
 */
export const BAR_GHOST = { hold: 0.4, rate: 1.2 } as const;
/** Where the white piece ends now, from where it ended (`ghost`), the bar (`health`), the time since the last drop and the frame. */
export const barGhost = (ghost: number, health: number, sinceDrop: number, dt: number): number =>
  health >= ghost ? health : sinceDrop < BAR_GHOST.hold ? ghost : Math.max(health, ghost - BAR_GHOST.rate * dt);

/** A broken barrier's return (R3): five dashes along the bar, lit in turn as the wait passes (`back` 0 just broken, 1 raised). */
const REFILL_DASHES = 5;
const DASH_FILL = 0.7;
export const refillDashes = (back: number): { from: number; width: number; lit: number }[] => {
  const step = 1 / REFILL_DASHES;
  const out: { from: number; width: number; lit: number }[] = [];
  for (let i = 0; i < REFILL_DASHES; i++) {
    const lit = Math.min(1, Math.max(0, back * REFILL_DASHES - i));
    if (lit <= 0) break;
    out.push({ from: i * step, width: step * DASH_FILL, lit });
  }
  return out;
};

/**
 * The shadow under a flying ship: a hard dark ellipse on the deck at the ship's engine point, 0.8 of its hull wide and
 * 0.55 long, lighter the higher it flies (never under 0.42, so it reads on the dark deck). VFX brief: the ship blocks the light, so a dark ellipse lies
 * under it (what); the shader is the rocket's contact shadow, no library asset (library); on an isometric view a flying
 * ship's true spot is its shadow, as in CoC (why).
 */
export function groundShadow(ship: ShipType, h: number, commander?: CommanderHull): { width: number; length: number; alpha: number } {
  const span = commander ? COMMANDER_LOOK[commander] : shipLook(ship);
  return { width: 0.8 * span, length: 0.55 * span, alpha: Math.max(0.42, 0.62 * (1 - h / 8)) };
}

/** A shadow cut to the ship's shape (`shipShade`): how much of its picture's cell the hull's circle fills, the rest an empty edge. */
export const SHADE_ROOM = 0.9;
/**
 * How far a battle's shadow slides from under the ship for each tile it flies up: away from the scene's sun (-16, 34, 24),
 * well under half as far as the sun would send it, so the ship's true spot still reads.
 */
export const SHADE_SLIDE = { x: 0.2, z: -0.2 } as const;
/**
 * The shadow of a ship in a battle (owner 2026-12-31, instead of the ellipse of 2026-12-06): the hull's own shape, as wide
 * as the hull, `dx`, `dz` from under it. VFX brief: the hull blocks the sun and its shape lies on the ground (what); cut
 * from the hull itself, no library asset (library); it says which ship, how high and where, and sits it in the scene (why).
 */
export function castShade(ship: ShipType, h: number, commander?: CommanderHull): { size: number; dx: number; dz: number; alpha: number } {
  const span = commander ? COMMANDER_LOOK[commander] : shipLook(ship);
  return { size: span / SHADE_ROOM, dx: SHADE_SLIDE.x * h, dz: h === 0 ? 0 : SHADE_SLIDE.z * h, alpha: Math.max(0.54, 0.68 * (1 - h / 12)) };
}

/**
 * A SHIP'S LOOK IN A FIGHT (owner 2026-12-08 night): the type reads from the hull's own paint, the side from a small
 * mark over it, the shape from a border in its own colour round its silhouette; the metal is bare titanium catching the sky, not
 * paint lit white ("kontrastı sağlamak != zemini siyaha gemileri beyaza boyamak").
 */
type Side = 'ATTACK' | 'DEFENSE';
/** The hulls' metal: shiny, catching the sky's reflection; barely lit by itself. */
export const HULL_METAL = { metalness: 0.72, roughness: 0.32, selfLit: 0.08, sky: 3.6 } as const;
/** The hull's instance tint: its own paint on either side, `dim` of it (`hullDim`), flashing brighter for a sixth of a second when hit. */
export const hullTint = (_team: Side, flash: number, dim = 1): THREE.Color => new THREE.Color(dim, dim, dim).multiplyScalar(1 + 1.6 * flash);
/**
 * The hulls in battle (owner 2026-12-31, instead of R9's calmer metal of 2026-12-17, which read as grey): a hull shows
 * its own paint, `saturation` of its colour, since small and far off it loses some; a white one `white` of it, so it does
 * not outshine the fire. `battlePaint` draws them.
 */
export const BATTLE_HULL: { readonly white: number; readonly saturation: number } = { white: 0.92, saturation: 1.35 };
/** How much of its paint a hull shows: a white one a little less in battle, any hull all of it at the base. */
export const hullDim = (ship: ShipType, battle: boolean): number => (battle && WHITE_HULLS.has(ship) ? BATTLE_HULL.white : 1);
/** Each side's mark over its ships: a clean azure and a crimson, lighter so they do not jar (owner 2026-12-09 M4, 2026-12-11). */
export const TEAM_MARK = { ATTACK: '#6ba6ff', DEFENSE: '#ff6b81' } as const satisfies Record<Side, string>;
/** A Commander Ship's border: its own paint far lighter; in the paint's own tone the border and the wings ran into one blot. As the shader writes it, so sRGB. */
const COMMANDER_PAINT: Readonly<Record<CommanderHull, string>> = { AKINCI: '#ffb48a', HISAR: '#b4d8f5', KILAVUZ: '#d2b6ff' };
/** Mine in its own paint on the pad and in the fight alike (owner 2026-12-31), as every warship is; a rival's in red. The mark over it says the side. */
export const commanderBorder = (hull: CommanderHull, foe: boolean): THREE.Color =>
  (foe ? new THREE.Color(TEAM_MARK.DEFENSE) : new THREE.Color().setStyle(COMMANDER_PAINT[hull], THREE.LinearSRGBColorSpace));
/**
 * Each side's mark's shape (savaş okunabilirliği R7): mine a dot, theirs a diamond, so a side reads without its colour.
 * `reach` is the corner's distance from the middle against the dot's radius 1, the two of the same area (π = 2·reach²).
 */
export const TEAM_SHAPE = { ATTACK: { diamond: false, reach: 1 }, DEFENSE: { diamond: true, reach: Math.sqrt(Math.PI / 2) } } as const satisfies Record<Side, { diamond: boolean; reach: number }>;
/**
 * The side's tint right under a ship (`TeamBases`): it fades to nothing at `reach` of the ship's own size from its middle,
 * so a packed swarm's do not run together into a carpet; how strong it is in the middle (at 0.2 it hazed every hull's edge
 * and the fight looked out of focus, owner 2026-12-22); how far under the hull it lies, tiles.
 */
export const TEAM_TINT = { reach: 0.72, strength: 0.1, under: 0.4 } as const;
/**
 * The mark's size: this many tiles across, so it grows and shrinks with the ships as the camera comes in or goes out
 * (owner 2026-12-09 M7); about 3.8 px at a big fleet's usual 11.5 px a tile (owner 2026-12-31: at 6 it covered the nose
 * and the cockpit). It is never smaller than a dot can be seen (over the siege it hangs clear
 * of its ship), nor bigger than a dot.
 */
const MARK_TILES = 0.37;
export const MARK_MIN_PX = 3.2;
export const MARK_MAX_PX = 3.8;
/** The mark's size in CSS pixels where a tile is `pxPerTile` across (the shader does the same per mark). */
export const markPx = (pxPerTile: number): number => Math.min(MARK_MAX_PX, Math.max(MARK_MIN_PX, MARK_TILES * pxPerTile));
/** The same numbers for the shader. */
export const MARK_SIZE = { tiles: MARK_TILES, min: MARK_MIN_PX, max: MARK_MAX_PX } as const;
/** A Commander Ship's mark: one ship a side, looked for in the crowd, so far larger. */
export const COMMANDER_MARK = { tiles: 1.14, min: 6.3, max: 11.1 } as const;
/**
 * A ship's health bar (tiles; owner 2026-12-09 R4): wider and thicker than 1.1 × 0.24 so it reads, and set off the hull
 * toward the screen's top by `lift` from its middle. Seen straight down heights collapse, so a bar only raised over the
 * hull sat on its mark; standing off past the hull's edge it never covers the hull or the mark.
 */
export const SHIP_BAR = { wide: 1.5, high: 0.22, lift: (ship: ShipType): number => shipLook(ship) / 2 + 0.4 } as const;
/** Where along the hull the mark stands (`alongHull`): a little behind its middle. */
export const MARK_ALONG = -0.1;
/** Where the mark floats: just over the hull. */
export const markHeight = (height: number, ship: ShipType): number => height + shipLook(ship) * 0.75 + 0.2;
/**
 * Each hull's own colour, read off its texture (owner 2026-12-08: "texture'ı kırmızı olan geminin rengi kırmızı"),
 * lifted to a mid tone and spread where two textures share a hue, so no two types wear the same.
 */
export const HULL_COLOR = {
  // 2026-12-15 hulls: measured off their renders (white Swarm, steel Bulwark, sage Sniper, teal Shield, …).
  SWARM: '#aeb6bf', BULWARK: '#5d7f9e', SNIPER: '#7d9475', SHIELD: '#2f8fa0', REPAIR: '#c9a043', SHREDDER: '#3d8088',
  BOMBER: '#c76a35', HUNTER: '#b8393a', GUARDIAN: '#b8b2a6', ASSASSIN: '#9c2f2d', LANCER: '#b0444c', VORTEX: '#a07a48', EMP: '#8a5cd6',
  // 2026-12-24 (the owner's hulls): acid lime on graphite, ice-blue glass, gold on graphite; no other hull wears them.
  HOOK: '#b9d13c', MIRROR: '#7dbbe8', COLOSSUS: '#ffc21a',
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
/** The same border in a battle: the hull's own colour, dark (owner 2026-12-31), so it closes the shape and leaves the colour to the paint. */
export function battleOutline(ship: ShipType): THREE.Color {
  let rim = BATTLE_RIMS.get(ship);
  if (!rim) {
    const own = new THREE.Color(HULL_COLOR[ship]).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    rim = WHITE_HULLS.has(ship) ? outlineOf(ship) : new THREE.Color().setHSL(own.h, Math.min(1, own.s * 1.1), own.l * 0.6, THREE.SRGBColorSpace);
    BATTLE_RIMS.set(ship, rim);
  }
  return rim;
}
/** Asked for by every ship every frame, so worked out once a type. */
const BATTLE_RIMS = new Map<ShipType, THREE.Color>();

/**
 * A ship held where it cannot stand (owner 2026-12-27): the card's own refusing red (`.v2-drag-ghost--invalid`), its hull
 * painted over with it (past 1, as the hulls' metal is dark) and its border in it.
 */
export const BARRED = { hull: new THREE.Color('#f4666c').multiplyScalar(1.6), rim: new THREE.Color('#f4666c') } as const;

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
