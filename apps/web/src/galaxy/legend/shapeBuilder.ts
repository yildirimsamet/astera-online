import * as THREE from 'three';

/** Grows one mesh: place, normal, where in its plate a point lies (0 middle, 1 rim), which kind of part it is, its own chance. */
export class Builder {
  readonly places: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  readonly kinds: number[] = [];
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, uv: readonly [number, number, number, number], kind: number, own: number, out?: THREE.Vector3): void {
    this.triangle(a, b, c, [uv[0], uv[1], uv[2]], kind, own, out);
    this.triangle(a, c, d, [uv[0], uv[2], uv[3]], kind, own, out);
  }
  triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, uv: readonly [number, number, number], kind: number, own: number, out?: THREE.Vector3): void {
    const normal = out ?? new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    [a, b, c].forEach((point, i) => {
      this.places.push(point.x, point.y, point.z);
      this.normals.push(normal.x, normal.y, normal.z);
      this.uvs.push(uv[i]!, own);
      this.kinds.push(kind);
    });
  }
  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.places, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(this.kinds, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }
}
