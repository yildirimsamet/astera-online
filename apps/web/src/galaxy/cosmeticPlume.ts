import type { CosmeticStyle } from '@astera/rules';
import { BufferGeometry, Float32BufferAttribute } from 'three';

/** A narrow ignition throat, expanding plasma envelope, then a closed soft tip. */
export function plumeRadius(t: number, style: CosmeticStyle = 'aurora'): number {
  if (style === 'titan') return (.04 + .14 * Math.sin(Math.PI * Math.pow(t, .74))) * Math.pow(1 - t, .65);
  // Tempest: a tight channel the arcs can wrap. Prism: a beam that fans out as it disperses.
  if (style === 'tempest') return (.045 + .17 * Math.sin(Math.PI * Math.pow(t, .6))) * Math.pow(1 - t, .5);
  if (style === 'prism') return (.05 + .3 * Math.pow(t, .8)) * Math.pow(1 - t, .5);
  // Mach: a rocket jet with soft standing pinches where its shock diamonds sit (Helios has twelve hard chambers).
  if (style === 'mach') return (.05 + .2 * Math.sin(Math.PI * Math.pow(t, .6))) * Math.pow(1 - t, .55) * (.8 + .2 * Math.cos(t * Math.PI * 10 - .6));
  // Pulsar: a short fighter jet, fattest just behind the nozzle, a teardrop. Ion: a needle throat into a widening wake.
  if (style === 'pulsar') return (.06 + .22 * Math.sin(Math.PI * Math.pow(t, .4))) * Math.pow(1 - t, 1.1);
  if (style === 'ion') return (.025 + .3 * Math.pow(t, .75)) * Math.pow(1 - t, .5);
  // Supernova: fierce ignition flare into 4 dramatic sculpted shock-wave chambers tapering to a star-lance tip.
  if (style === 'nova') {
    const lance = (.06 + .22 * Math.sin(Math.PI * Math.pow(t, .55))) * Math.pow(1 - t, .72);
    const chambers = .64 + .36 * Math.pow(.5 + .5 * Math.cos(t * Math.PI * 8 - .5), 1.4);
    return lance * chambers;
  }
  const base = (.055 + .24 * Math.sin(Math.PI * Math.pow(t, .65))) * Math.pow(1 - t, .55);
  if (style === 'singularity') return base * .5;
  if (style === 'helios') return base * (.35 + .65 * Math.pow(.5 + .5 * Math.cos(t * Math.PI * 12), 2));
  return base;
}
export function plumeOpacity(t: number): number {
  const smooth = (x: number) => { const v = Math.max(0, Math.min(1, x)); return v * v * (3 - 2 * v); };
  return smooth(t / .07) * (1 - smooth((t - .65) / .35));
}
const PLUME_LENGTH: Partial<Record<CosmeticStyle, number>> = { titan: 1.85, singularity: 2.65, helios: 2.2, tempest: 2.4, prism: 2.6, mach: 2.5, pulsar: 1.65, ion: 3, nova: 2.65 };
/** UV.x wraps the nozzle; UV.y runs from nozzle to tail. No exposed card edges. */
export function createPlumeGeometry(style: CosmeticStyle = 'aurora'): BufferGeometry {
  const positions: number[] = [], uv: number[] = [], opacity: number[] = [], indices: number[] = [];
  const rings = style === 'titan' ? 20 : style === 'nova' ? 44 : 32;
  const sides = style === 'titan' ? 10 : style === 'nova' ? 16 : 12;
  for (const shell of [0, 1]) {
    const offset = positions.length / 3;
    for (let ring = 0; ring <= rings; ring++) {
      const t = ring / rings, radius = plumeRadius(t, style) * (shell === 0 ? 1 : style === 'nova' ? .30 : .22);
      for (let side = 0; side <= sides; side++) {
        const angle = side / sides * Math.PI * 2;
        positions.push(Math.cos(angle) * radius, Math.sin(angle) * radius, -.48 - t * (PLUME_LENGTH[style] ?? 2.35));
        uv.push(side / sides + shell * 2, t);
        opacity.push(plumeOpacity(t));
        if (ring < rings && side < sides) {
          const a = offset + ring * (sides + 1) + side, b = a + sides + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    }
  }
  if (style === 'nova') {
    // 3 sculpted supernova shock-wave corona rings encircling the lance (UV.x in 3.0..3.95, safely below Tempest's >=4.0).
    const length = PLUME_LENGTH.nova ?? 2.65;
    const haloSegs = 28;
    const shockRings = [
      { t: 0.16, rIn: 0.11, rOut: 0.30 },
      { t: 0.39, rIn: 0.13, rOut: 0.34 },
      { t: 0.64, rIn: 0.08, rOut: 0.24 },
    ] as const;
    for (const halo of shockRings) {
      const offset = positions.length / 3;
      const z = -.48 - halo.t * length;
      for (let s = 0; s <= haloSegs; s++) {
        const a = (s / haloSegs) * Math.PI * 2;
        const c = Math.cos(a), sn = Math.sin(a);
        // Inner rim (uv.x = 3.0) and outer rim (uv.x = 3.95); uv.y carries longitudinal position t
        positions.push(c * halo.rIn, sn * halo.rIn, z, c * halo.rOut, sn * halo.rOut, z - 0.04);
        uv.push(3.0, halo.t, 3.95, halo.t);
        opacity.push(plumeOpacity(halo.t), plumeOpacity(halo.t));
        if (s < haloSegs) {
          const i0 = offset + s * 2;
          indices.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
        }
      }
    }
  }
  if (style === 'tempest') {
    // A camera-facing map crackle, expanded to a bounded CSS-pixel size by the shader.
    // Shares the nozzle's draw and depth; UV.x >= 4 distinguishes it from both tube shells.
    const offset = positions.length / 3;
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      positions.push(0, 0, -.73);
      uv.push(4 + x, y);
      opacity.push(1);
    }
    indices.push(offset, offset + 1, offset + 2, offset + 2, offset + 1, offset + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('aEnvelope', new Float32BufferAttribute(opacity, 1));
  geometry.setIndex(indices);
  return geometry;
}
