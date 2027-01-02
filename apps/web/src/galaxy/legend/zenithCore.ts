import * as THREE from 'three';
import { cageCells } from './heliosCage.js';
import { Builder } from './shapeBuilder.js';

/**
 * ZENITH CITADEL MEGASTRUCTURE (3.000 Trophies — Galaxy Legend exclusive):
 * A star-forged imperial citadel world built around a captive sapphire-gold pulsar heart:
 *  - Geodesic obsidian-and-gold armored bastion plates parted along an equatorial star-forge trench
 *    and 4 meridian canyons so the radiant core blazes through from every viewing angle.
 *  - Grand North Polar Imperial Citadel dome & needle encircled by 6 leaning golden crown towers
 *    with levitating sapphire-gold crystals, plus a South Polar emitter needle & 6 equatorial bastions.
 *  - Twin 3D hexagonal-section tilted armillary crown rings inlaid with sentinel chevrons.
 *  - Volumetric edge-weighted canyon light shafts + orbiting sentinel fleet streaks.
 */
export const ZENITH_HEART_RADIUS = 0.88;

export const ZENITH_KIND = {
  plate: 0,
  frame: 1,
  trench: 2,
  spire: 3,
  crystal: 4,
  ringGold: 5,
  ringSteel: 6,
} as const;

const chance = (index: number, salt: number): number => {
  const v = Math.sin(index * 137.5 + salt * 293.7) * 43758.5453;
  return v - Math.floor(v);
};

const between = (a: THREE.Vector3, b: THREE.Vector3, t: number): THREE.Vector3 => a.clone().lerp(b, t);

/** Decides whether a geodesic cell carries obsidian-gold armor or stays open to reveal the blazing pulsar heart. */
function isArmoredCell(centre: THREE.Vector3, index: number): boolean {
  // Always solid at the polar citadel caps (supports the North Crown & South Anchor)
  if (Math.abs(centre.y) > 0.72) return true;
  // Anchor solid armored bastion bridges right under the 6 equatorial defense citadels
  const ang = Math.atan2(centre.z, centre.x);
  const bastionZone = Math.cos((ang - Math.PI / 6) * 6.0);
  if (Math.abs(centre.y) < 0.24 && bastionZone > 0.55) return true;
  // Dramatic glowing equatorial star-forge rift between bastions
  if (Math.abs(centre.y) < 0.13) return false;
  // Crisp narrow meridian energy channels revealing the captive pulsar core
  const meridian = Math.abs(Math.sin(ang * 3.0 + centre.y * 0.4));
  if (meridian < 0.14 && Math.abs(centre.y) < 0.60) return false;
  return Math.abs(centre.y) > 0.18 || chance(index, 1) > 0.30;
}

/** Builds a stepped radial spire/tower along `up` from `foot`. */
function addSpire(
  mesh: Builder,
  foot: THREE.Vector3,
  up: THREE.Vector3,
  steps: readonly (readonly [number, number])[],
  sides: number,
  turn: number,
  kind: number,
  own: number,
): void {
  const x = new THREE.Vector3().crossVectors(up, Math.abs(up.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
  const z = new THREE.Vector3().crossVectors(x, up);
  const top = Math.max(steps[steps.length - 1]![0], 1e-4);
  const ring = ([h, w]: readonly [number, number]) => Array.from({ length: sides }, (_, k) => {
    const a = turn + (k / sides) * Math.PI * 2;
    return foot.clone().addScaledVector(up, h).addScaledVector(x, Math.cos(a) * w).addScaledVector(z, Math.sin(a) * w);
  });
  for (let i = 1; i < steps.length; i++) {
    const below = steps[i - 1]!, above = steps[i]!;
    const a = ring(below), b = ring(above);
    const t0 = below[0] / top, t1 = above[0] / top;
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides;
      if (above[1] <= 1e-4) mesh.triangle(a[k]!, b[k]!, a[next]!, [t0, t1, t0], kind, own);
      else mesh.quad(a[k]!, b[k]!, b[next]!, a[next]!, [t0, t1, t1, t0], kind, own);
    }
  }
}

/** Adds a faceted levitating star-crystal octahedron aligned along `up` at `center`. */
function addCrystal(mesh: Builder, center: THREE.Vector3, up: THREE.Vector3, r: number, h: number, own: number): void {
  const x = new THREE.Vector3().crossVectors(up, Math.abs(up.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
  const z = new THREE.Vector3().crossVectors(x, up);
  const top = center.clone().addScaledVector(up, h);
  const bot = center.clone().addScaledVector(up, -h * 0.72);
  const belt = Array.from({ length: 6 }, (_, k) => {
    const a = (k / 6) * Math.PI * 2;
    return center.clone().addScaledVector(x, Math.cos(a) * r).addScaledVector(z, Math.sin(a) * r);
  });
  for (let k = 0; k < 6; k++) {
    const next = (k + 1) % 6;
    mesh.triangle(belt[k]!, belt[next]!, top, [0.4, 0.4, 1], ZENITH_KIND.crystal, own);
    mesh.triangle(belt[next]!, belt[k]!, bot, [0.4, 0.4, 0], ZENITH_KIND.crystal, own);
  }
}

/** Adds a true 3D chamfered hexagonal-section tilted armillary ring + mounted sentinel crests. */
function addArmillaryHoop(
  mesh: Builder,
  radius: number,
  tubeW: number,
  tubeH: number,
  tiltX: number,
  tiltZ: number,
  segs: number,
  crests: number,
  simple: boolean,
): void {
  const rot = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tiltX, 0, tiltZ));
  // 6-sided chamfered profile [dr, dy, kind]
  const profile: readonly (readonly [number, number])[] = [
    [-tubeW, 0],
    [-tubeW * 0.55, tubeH],
    [tubeW * 0.55, tubeH],
    [tubeW, 0],
    [tubeW * 0.55, -tubeH],
    [-tubeW * 0.55, -tubeH],
  ];
  const profKinds = [ZENITH_KIND.ringGold, ZENITH_KIND.ringSteel, ZENITH_KIND.ringGold, ZENITH_KIND.ringGold, ZENITH_KIND.ringSteel, ZENITH_KIND.ringGold] as const;

  const pt = (ang: number, dr: number, dy: number): THREE.Vector3 =>
    new THREE.Vector3(Math.cos(ang) * (radius + dr), dy, Math.sin(ang) * (radius + dr)).applyMatrix4(rot);

  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    for (let k = 0; k < profile.length; k++) {
      const next = (k + 1) % profile.length;
      const [dr0, dy0] = profile[k]!, [dr1, dy1] = profile[next]!;
      mesh.quad(
        pt(a0, dr0, dy0),
        pt(a0, dr1, dy1),
        pt(a1, dr1, dy1),
        pt(a1, dr0, dy0),
        [0, 1, 1, 0],
        profKinds[k]!,
        i / segs,
      );
    }
  }

  // Sculpted diamond sentinel pylons + crystal tips mounted along the armillary ring
  for (let i = 0; i < crests; i++) {
    const ang = (i / crests) * Math.PI * 2;
    const radDir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)).applyMatrix4(rot).normalize();
    const foot = new THREE.Vector3(Math.cos(ang) * (radius - tubeW * 0.2), 0, Math.sin(ang) * (radius - tubeW * 0.2)).applyMatrix4(rot);
    addSpire(
      mesh,
      foot,
      radDir,
      [[0, 0.042], [0.055, 0.054], [0.115, 0.022], [0.165, 0]],
      simple ? 4 : 6,
      ang,
      ZENITH_KIND.ringGold,
      i / crests,
    );
    if (!simple) {
      addCrystal(mesh, foot.clone().addScaledVector(radDir, 0.145), radDir, 0.024, 0.042, i / crests);
    }
  }
}

export function zenithCitadelGeometry(simple = false): THREE.BufferGeometry {
  const cells = cageCells(3);
  const mesh = new Builder();
  const innerR = 0.925;
  const outerR = 0.995;

  // 1. GEODESIC ARMORED OBSIDIAN-GOLD BASTION SHELL (open along equatorial & meridian star-canyons)
  cells.forEach((cell, index) => {
    if (!isArmoredCell(cell.centre, index)) return;
    const n = cell.corners.length;
    const own = chance(index, 2);
    const lift = outerR + (own - 0.5) * 0.022;
    const middle = cell.centre.clone().multiplyScalar(lift + 0.008);
    const up = cell.centre;
    for (let i = 0; i < n; i++) {
      const a = cell.corners[i]!, b = cell.corners[(i + 1) % n]!;
      const at = (t: number, r: number) => [
        between(cell.centre, a, t).normalize().multiplyScalar(r),
        between(cell.centre, b, t).normalize().multiplyScalar(r),
      ] as const;
      const [p0, p1] = at(0.76, lift);
      const [f0, f1] = at(0.84, lift + 0.015);
      const [e0, e1] = at(0.93, lift + 0.006);
      const [s0, s1] = at(0.95, innerR);
      mesh.triangle(middle, p0, p1, [0, 1, 1], ZENITH_KIND.plate, own, up);
      if (!simple) {
        mesh.quad(p0, f0, f1, p1, [0, 1, 1, 0], ZENITH_KIND.frame, own);
        mesh.quad(f0, e0, e1, f1, [0, 1, 1, 0], ZENITH_KIND.frame, own);
      } else {
        mesh.quad(p0, e0, e1, p1, [0, 1, 1, 0], ZENITH_KIND.frame, own);
      }
      mesh.quad(e0, s0, s1, e1, [0, 1, 1, 0], ZENITH_KIND.trench, own);
    }

    // Crisp miniature fortress towers rising on armored continental cells
    if (!simple && Math.abs(cell.centre.y) < 0.72 && chance(index, 4) > 0.52) {
      const h = 0.045 + 0.075 * chance(index, 5) ** 2;
      const w = 0.022 + 0.014 * chance(index, 6);
      addSpire(
        mesh,
        cell.centre.clone().multiplyScalar(lift),
        cell.centre,
        [[0, w * 1.4], [h * 0.35, w * 1.1], [h * 0.35, w * 0.75], [h, w * 0.45], [h * 1.35, 0]],
        6,
        own * Math.PI,
        ZENITH_KIND.spire,
        own,
      );
    }
  });

  // 1b. STRUCTURAL GOLDEN DYSON CONTAINMENT RIBS spanning every geodesic edge (frames every open pulsar window!)
  if (!simple) {
    const seen = new Set<string>();
    for (const cell of cells) {
      cell.corners.forEach((a, i) => {
        const b = cell.corners[(i + 1) % cell.corners.length]!;
        const key = [a, b].map(p => p.toArray().map(v => Math.round(v * 1e3)).join()).sort().join('|');
        if (seen.has(key)) return;
        seen.add(key);
        const up = a.clone().add(b).normalize();
        const across = new THREE.Vector3().subVectors(b, a).cross(up).normalize();
        const at = (end: THREE.Vector3, wide: number, r: number) => end.clone().multiplyScalar(r).addScaledVector(across, wide);
        const wide = 0.012, top = 0.986, low = innerR - 0.01;
        mesh.quad(at(a, -wide, top), at(a, wide, top), at(b, wide, top), at(b, -wide, top), [0, 1, 1, 0], ZENITH_KIND.frame, 0, up);
        mesh.quad(at(a, wide, top), at(a, wide, low), at(b, wide, low), at(b, wide, top), [0, 1, 1, 0], ZENITH_KIND.trench, 0, across);
        mesh.quad(at(a, -wide, low), at(a, -wide, top), at(b, -wide, top), at(b, -wide, low), [1, 0, 0, 1], ZENITH_KIND.trench, 0, across.clone().negate());
      });
    }
  }

  // 2. GRAND NORTH POLAR IMPERIAL CITADEL CROWN (Sovereign dome + needle + 6 leaning crystal crown towers)
  const north = new THREE.Vector3(0, 1, 0);
  addSpire(
    mesh,
    north.clone().multiplyScalar(0.95),
    north,
    [
      [0, 0.28], [0.06, 0.27], [0.07, 0.22], [0.14, 0.20], [0.16, 0.145],
      [0.24, 0.125], [0.30, 0.075], [0.34, 0.042], [0.40, 0.052], [0.43, 0.024], [0.64, 0],
    ],
    simple ? 8 : 12,
    0,
    ZENITH_KIND.spire,
    0.5,
  );
  addCrystal(mesh, north.clone().multiplyScalar(1.56), north, 0.042, 0.088, 0.1);

  const crownTowers = 6;
  for (let i = 0; i < crownTowers; i++) {
    const a = (i / crownTowers) * Math.PI * 2;
    const lat = 0.96;
    const root = new THREE.Vector3(Math.cos(a) * Math.cos(lat), Math.sin(lat), Math.sin(a) * Math.cos(lat));
    const up = root.clone().lerp(north, 0.36).normalize();
    const great = i % 2 === 0;
    const tall = great ? 0.44 : 0.31;
    const wide = great ? 0.058 : 0.044;
    const foot = root.clone().multiplyScalar(0.94);
    addSpire(
      mesh,
      foot,
      up,
      [
        [0, wide * 1.85], [tall * 0.18, wide * 1.55], [tall * 0.22, wide * 0.95],
        [tall * 0.58, wide * 0.68], [tall * 0.64, wide * 0.92], [tall * 0.72, wide * 0.48], [tall, wide * 0.22],
      ],
      simple ? 5 : 8,
      a,
      ZENITH_KIND.spire,
      chance(i, 9),
    );
    addCrystal(mesh, foot.clone().addScaledVector(up, tall + wide * 0.9), up, wide * 0.56, wide * 1.25, chance(i, 10));
  }

  // 3. SOUTH POLAR STAR-FORGE ANCHOR SPIRE
  const south = new THREE.Vector3(0, -1, 0);
  addSpire(
    mesh,
    south.clone().multiplyScalar(0.95),
    south,
    [[0, 0.22], [0.06, 0.18], [0.14, 0.11], [0.24, 0.045], [0.42, 0]],
    simple ? 6 : 10,
    0,
    ZENITH_KIND.spire,
    0.8,
  );
  addCrystal(mesh, south.clone().multiplyScalar(1.36), south, 0.032, 0.065, 0.8);

  // 4. SIX EQUATORIAL ORBITAL DEFENSE BASTIONS spanning the glowing star-canyon
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const foot = dir.clone().multiplyScalar(0.90);
    addSpire(
      mesh,
      foot,
      dir,
      [[0, 0.095], [0.07, 0.115], [0.14, 0.072], [0.24, 0.048], [0.32, 0.018]],
      simple ? 4 : 6,
      a,
      ZENITH_KIND.spire,
      chance(i, 14),
    );
    addCrystal(mesh, foot.clone().addScaledVector(dir, 0.34), dir, 0.034, 0.068, chance(i, 15));
  }

  // 5. TWIN TILTED 3D SCULPTED ARMILLARY CROWN HOOPS
  addArmillaryHoop(mesh, 1.33, 0.042, 0.022, 0.42, 0.22, simple ? 40 : 96, 6, simple);
  addArmillaryHoop(mesh, 1.44, 0.034, 0.018, -0.46, -0.26, simple ? 40 : 96, 4, simple);

  return mesh.build();
}

/** Volumetric edge-weighted starlight shafts radiating softly from the open equatorial & meridian canyons. */
export function zenithShaftGeometry(simple = false): THREE.BufferGeometry {
  const cells = cageCells(3);
  const mesh = new Builder();
  cells.forEach((cell, index) => {
    if (isArmoredCell(cell.centre, index) || (simple && index % 2 === 1)) return;
    const n = cell.corners.length;
    const own = chance(index, 19);
    const long = 1.18 + own * 0.22;
    for (let i = 0; i < n; i++) {
      const a = cell.corners[i]!, b = cell.corners[(i + 1) % n]!;
      const at = (corner: THREE.Vector3, t: number, r: number) => between(cell.centre, corner, t).normalize().multiplyScalar(r);
      mesh.quad(at(a, 0.84, 0.88), at(b, 0.84, 0.88), at(b, 1.02, long), at(a, 1.02, long), [0, 0, 1, 1], 0, own);
    }
  });
  return mesh.build();
}

/** Orbiting imperial sentinel streaks cruising high above the Zenith Citadel (exact sovereignCity traffic pattern). */
export function zenithTrafficGeometry(simple = false): THREE.BufferGeometry {
  const count = simple ? 20 : 54;
  const places: number[] = [], axes: number[] = [], uvs: number[] = [];
  for (let i = 0; i < count; i++) {
    const lane = i % 6;
    const axis = new THREE.Vector3(chance(lane, 21) - 0.5, chance(lane, 22) * 0.85 + 0.3, chance(lane, 23) - 0.5)
      .add(new THREE.Vector3(chance(i, 24) - 0.5, chance(i, 25) - 0.5, chance(i, 26) - 0.5).multiplyScalar(0.08))
      .normalize();
    const own = chance(i, 27);
    const alt = 1.08 + (lane % 3) * 0.055 + 0.015 * chance(i, 28);
    for (const [along, side] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]] as const) {
      places.push(along, side, alt);
      axes.push(axis.x, axis.y, axis.z);
      uvs.push(along, own);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(axes, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.45);
  return geometry;
}
