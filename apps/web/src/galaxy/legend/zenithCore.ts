import * as THREE from 'three';

/**
 * ZENITH CITADEL (3.000 Trophies — Galaxy Legend exclusive, never sold).
 * Procedural faceted obsidian-gold citadel core + twin solid-gold orbital diadem rings with 6 raised beacon pylons.
 * Zero external textures: every bevel, seam and crown facet is built once and shared across all galaxy views.
 */

function mergeGeometry(places: number[], normals: number[], uvs: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeBoundingSphere();
  return geometry;
}

const pushTri = (
  places: number[], normals: number[], uvs: number[],
  a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3,
  uvA: readonly [number, number], uvB: readonly [number, number], uvC: readonly [number, number],
): void => {
  const out = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
  for (const [p, uv] of [[a, uvA], [b, uvB], [c, uvC]] as const) {
    places.push(p.x, p.y, p.z);
    normals.push(out.x, out.y, out.z);
    uvs.push(uv[0], uv[1]);
  }
};

/**
 * Faceted armored world: an icosahedron subdivided to 80 (low) or 320 (full) flat plates,
 * where `uv.x` runs 0 at the plate center to 1 at the recessed golden energy seam.
 */
export function zenithCoreGeometry(simple: boolean): THREE.BufferGeometry {
  const ico = new THREE.IcosahedronGeometry(0.96, simple ? 1 : 2);
  const pos = ico.getAttribute('position');
  const places: number[] = [], normals: number[] = [], uvs: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(pos, i);
    const b = new THREE.Vector3().fromBufferAttribute(pos, i + 1);
    const c = new THREE.Vector3().fromBufferAttribute(pos, i + 2);
    const mid = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3);
    // Subtle armored dome lift at each plate center so every facet catches studio key light cleanly.
    const lift = mid.clone().normalize().multiplyScalar(0.995);
    const lat = Math.abs(mid.y);
    const corners = [a, b, c] as const;
    for (let k = 0; k < 3; k++) {
      const p1 = corners[k]!, p2 = corners[(k + 1) % 3]!;
      pushTri(places, normals, uvs, lift, p1, p2, [0, lat], [1, lat], [1, lat]);
    }
  }
  ico.dispose();
  return mergeGeometry(places, normals, uvs);
}

/**
 * Sovereign Diadem: two inclined precision hexagonal-section gold orbital rings plus 6 diamond monolith pylons
 * spaced evenly around the primary ring. `uv.x` marks gold hull (0) vs sapphire beacon inlay (1).
 */
export function zenithCrownGeometry(simple: boolean): THREE.BufferGeometry {
  const places: number[] = [], normals: number[] = [], uvs: number[] = [];
  const segs = simple ? 32 : 72;

  const addBand = (radius: number, halfW: number, halfH: number, tilt: THREE.Euler, kind: number): void => {
    const q = new THREE.Quaternion().setFromEuler(tilt);
    const profile: readonly (readonly [number, number])[] = [
      [radius - halfW, 0],
      [radius, halfH],
      [radius + halfW, 0],
      [radius, -halfH],
    ];
    const pt = (angle: number, r: number, y: number): THREE.Vector3 =>
      new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r).applyQuaternion(q);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      for (let k = 0; k < profile.length; k++) {
        const [r0, y0] = profile[k]!;
        const [r1, y1] = profile[(k + 1) % profile.length]!;
        const p00 = pt(a0, r0, y0), p01 = pt(a0, r1, y1);
        const p10 = pt(a1, r0, y0), p11 = pt(a1, r1, y1);
        const bandUv = k === 1 || k === 2 ? 0.15 : 0.0;
        pushTri(places, normals, uvs, p00, p10, p11, [bandUv, kind], [bandUv, kind], [bandUv, kind]);
        pushTri(places, normals, uvs, p00, p11, p01, [bandUv, kind], [bandUv, kind], [bandUv, kind]);
      }
    }
  };

  const mainTilt = new THREE.Euler(0.32, 0, -0.22);
  const innerTilt = new THREE.Euler(-0.46, 0.4, 0.34);
  addBand(1.38, 0.075, 0.042, mainTilt, 0);
  addBand(1.22, 0.036, 0.024, innerTilt, 0.5);

  // 6 sculpted golden monolith pylons with bright sapphire crest tips around the main diadem.
  const qMain = new THREE.Quaternion().setFromEuler(mainTilt);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const rad = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const tan = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
    const up = new THREE.Vector3(0, 1, 0);
    const center = rad.clone().multiplyScalar(1.38);
    const toWorld = (v: THREE.Vector3): THREE.Vector3 => v.clone().applyQuaternion(qMain);
    const top = toWorld(center.clone().addScaledVector(up, 0.19).addScaledVector(rad, 0.03));
    const bot = toWorld(center.clone().addScaledVector(up, -0.17).addScaledVector(rad, 0.02));
    const ringPts = [
      toWorld(center.clone().addScaledVector(rad, 0.11)),
      toWorld(center.clone().addScaledVector(tan, 0.065)),
      toWorld(center.clone().addScaledVector(rad, -0.07)),
      toWorld(center.clone().addScaledVector(tan, -0.065)),
    ];
    for (let k = 0; k < 4; k++) {
      const a = ringPts[k]!, b = ringPts[(k + 1) % 4]!;
      pushTri(places, normals, uvs, a, b, top, [0.2, 1], [0.2, 1], [1.0, 1]);
      pushTri(places, normals, uvs, b, a, bot, [0.2, 1], [0.2, 1], [0.8, 1]);
    }
  }

  return mergeGeometry(places, normals, uvs);
}
