import { seededFrom } from '@astera/rules';

/**
 * A GALAXY AS STARS (owner 2026-12-03, 5). A thin disc one unit across its radius: a round core, two arms wound
 * about it, loose stars between, and a few pink nurseries along the arms. `seed` is which galaxy.
 */
export interface SpiralStars { position: Float32Array; color: Float32Array; size: Float32Array }

/** Two great arms and two fainter ones between them. */
const ARMS = [1, 0.4, 1, 0.4] as const;
/** How far an arm has turned by the rim. */
const WIND = Math.PI * 1.9;
const CORE = [1, 0.72, 0.4] as const;
const ARM = [0.3, 0.5, 1] as const;
const OLD = [1, 0.62, 0.36] as const;
const NURSERY = [1, 0.22, 0.5] as const;
/** The gas an arm's stars are born from: wide, faint. */
const GAS = { share: 0.09, size: 15, bright: 0.05 } as const;

export function spiralStars(count: number, seed: number): SpiralStars {
  const rng = seededFrom('spiral-galaxy', seed);
  const bell = () => (rng() + rng() + rng() - 1.5) / 1.5;
  const position = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  const size = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const kind = rng();
    let r: number, turn: number, tint: readonly [number, number, number], bright: number, big: number;
    if (kind < 0.25) {
      r = 0.26 * Math.abs(bell()) * (0.3 + 0.7 * rng());
      turn = rng() * Math.PI * 2;
      tint = CORE;
      bright = 0.28 + 0.42 * rng();
      big = 0.7 + 0.6 * rng();
    } else if (kind < 0.84) {
      const arm = Math.floor(rng() * ARMS.length);
      const along = 0.07 + 0.91 * Math.pow(rng(), 0.8);
      r = along;
      const gas = kind < 0.25 + GAS.share;
      const spread = (0.2 + 0.5 * (1 - along)) * bell() * (gas ? 0.7 : 1);
      turn = (arm / ARMS.length) * Math.PI * 2 + WIND * Math.sqrt(along) + spread;
      const nursery = rng() < 0.09 && along > 0.2;
      tint = nursery ? NURSERY : rng() < 0.25 ? OLD : ARM;
      bright = (gas ? GAS.bright : nursery ? 0.75 : 0.2 + 0.5 * rng()) * (1 - 0.4 * along) * ARMS[arm]!;
      big = gas ? GAS.size * (0.6 + 0.6 * rng()) : nursery ? 1.7 : 0.6 + 1.1 * rng() * rng();
    } else {
      r = Math.sqrt(rng());
      turn = rng() * Math.PI * 2;
      tint = rng() < 0.5 ? OLD : ARM;
      bright = 0.1 + 0.25 * rng();
      big = 0.6;
    }
    r = Math.min(1, r);
    position[i * 3] = r * Math.cos(turn);
    position[i * 3 + 1] = bell() * (0.02 + 0.13 * Math.exp(-r * 9));
    position[i * 3 + 2] = r * Math.sin(turn);
    for (let c = 0; c < 3; c++) color[i * 3 + c] = tint[c]! * bright;
    size[i] = big;
  }
  return { position, color, size };
}

/** Faint galaxies nobody lives in, all round and far beyond the others: the universe goes on. */
export const FAR_GALAXIES = { count: 46, near: 1300 } as const;
export interface FarGalaxy { position: readonly [number, number, number]; radius: number; tilt: number; turn: number }
export function farGalaxies(): FarGalaxy[] {
  const rng = seededFrom('far-galaxies', 1);
  return Array.from({ length: FAR_GALAXIES.count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / FAR_GALAXIES.count;
    const across = Math.sqrt(1 - y * y);
    const turn = i * Math.PI * (3 - Math.sqrt(5)) + rng();
    const away = FAR_GALAXIES.near * (1 + 0.5 * rng());
    return { position: [across * Math.cos(turn) * away, y * away, across * Math.sin(turn) * away] as const, radius: 34 + 90 * rng() * rng(), tilt: (rng() - 0.5) * 2.2, turn: rng() * Math.PI * 2 };
  });
}
