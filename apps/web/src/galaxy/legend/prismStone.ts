import * as THREE from 'three';

/**
 * A CUT STONE THE SIZE OF A WORLD. It is described by the flat faces that bound it, and those same faces are what the shader
 * bounces light between, so the fire inside always matches the facets outside.
 */

/** How many faces the stone has; the shader walks all of them at each bounce. */
export const FACES = 80;

const chance = (index: number, salt: number): number => {
  const value = Math.sin(index * 269.5 + salt * 183.3) * 43758.5453;
  return value - Math.floor(value);
};

/** A crystal ball's cut: eighty triangles, their corners a hair off true so no two flash together. */
function cut(): readonly (readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3])[] {
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const position = ball.getAttribute('position');
  const lean = new THREE.Euler(0.31, 0, 0.17);
  const corner = (i: number): THREE.Vector3 => {
    const point = new THREE.Vector3().fromBufferAttribute(position, i);
    const own = Math.round(point.x * 50) + Math.round(point.y * 50) * 101 + Math.round(point.z * 50) * 10007;
    return point.multiplyScalar(0.965 + 0.03 * chance(own, 1)).applyEuler(lean);
  };
  const faces = Array.from({ length: position.count / 3 }, (_, i) => [corner(i * 3), corner(i * 3 + 1), corner(i * 3 + 2)] as const);
  ball.dispose();
  return faces;
}

const outward = ([a, b, c]: readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3]): THREE.Vector3 =>
  new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();

/** Each face as its outward direction (xyz) and its distance from the middle (w). */
export function stoneFaces(): readonly THREE.Vector4[] {
  return cut().map((face) => { const out = outward(face); return new THREE.Vector4(out.x, out.y, out.z, out.dot(face[0])); });
}

/** The stone's skin. uv.x is 0 in the middle of a facet and 1 on its edge. */
export function stoneGeometry(): THREE.BufferGeometry {
  const places: number[] = [], normals: number[] = [], uvs: number[] = [];
  cut().forEach((face, i) => {
    const out = outward(face);
    const middle = face.reduce((sum, corner) => sum.add(corner), new THREE.Vector3()).divideScalar(3);
    face.forEach((corner, k) => {
      for (const [point, edge] of [[middle, 0], [corner, 1], [face[(k + 1) % 3]!, 1]] as const) {
        places.push(point.x, point.y, point.z);
        normals.push(out.x, out.y, out.z);
        uvs.push(edge, chance(i, 4));
      }
    });
  });
  return shape(places, normals, uvs);
}

/** Crystals that broke through the skin: six-sided, pointed, in a few leaning families. uv.x runs from root to tip. */
export function spireGeometry(): THREE.BufferGeometry {
  const places: number[] = [], normals: number[] = [], uvs: number[] = [];
  const families = 5;
  let index = 0;
  for (let f = 0; f < families; f++) {
    const y = 0.86 - (f + 0.5) / families * 1.72, turn = f * 2.399963 + 0.7, wide = Math.sqrt(1 - y * y);
    const root = new THREE.Vector3(Math.cos(turn) * wide, y, Math.sin(turn) * wide);
    const side = new THREE.Vector3().crossVectors(root, new THREE.Vector3(0.3, 0.8, 0.5)).normalize(), other = new THREE.Vector3().crossVectors(root, side);
    const members = 4 + Math.floor(chance(f, 7) * 4);
    for (let m = 0; m < members; m++, index++) {
      const main = m === 0;
      const lean = main ? 0.05 : 0.28 + 0.3 * chance(index, 8), swing = m * 2.4 + f;
      const way = root.clone().addScaledVector(side, Math.cos(swing) * lean).addScaledVector(other, Math.sin(swing) * lean).normalize();
      const foot = root.clone().multiplyScalar(0.8).addScaledVector(side, Math.cos(swing) * lean * 0.3).addScaledVector(other, Math.sin(swing) * lean * 0.3);
      const long = main ? 0.52 + 0.14 * chance(f, 9) : 0.27 + 0.2 * chance(index, 9);
      const thick = main ? 0.07 : 0.03 + 0.026 * chance(index, 10);
      const x = new THREE.Vector3().crossVectors(way, root.x > 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize(), z = new THREE.Vector3().crossVectors(way, x);
      const at = (k: number, t: number, w: number) => foot.clone().addScaledVector(way, long * t)
        .addScaledVector(x, Math.cos(k / 6 * Math.PI * 2) * thick * w).addScaledVector(z, Math.sin(k / 6 * Math.PI * 2) * thick * w);
      const tip = foot.clone().addScaledVector(way, long).addScaledVector(x, thick * 0.3);
      const own = chance(index, 11);
      const triangle = (points: readonly (readonly [THREE.Vector3, number])[]) => {
        const [a, b, c] = points.map(([point]) => point) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
        const out = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
        for (const [point, t] of points) { places.push(point.x, point.y, point.z); normals.push(out.x, out.y, out.z); uvs.push(t, own); }
      };
      for (let k = 0; k < 6; k++) {
        const a = [at(k, 0, 1), 0] as const, b = [at(k + 1, 0, 1), 0] as const, c = [at(k + 1, 0.74, 0.94), 0.74] as const, d = [at(k, 0.74, 0.94), 0.74] as const;
        triangle([a, c, b]); triangle([a, d, c]); triangle([d, [tip, 1], c]);
      }
    }
  }
  return shape(places, normals, uvs);
}

function shape(places: number[], normals: number[], uvs: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeBoundingSphere();
  return geometry;
}
