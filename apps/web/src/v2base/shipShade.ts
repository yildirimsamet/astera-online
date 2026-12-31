import * as THREE from 'three';
import type { CommanderHull } from '@astera/rules/base2d';
import { SHADE_ROOM } from './shipLook.js';
import { isMesh } from './useKitMesh.js';

/**
 * THE SHIPS' SHAPES FROM ABOVE, for their shadows in a battle (owner 2026-12-31: a shadow is the ship's own shape, not an
 * ellipse). Each baked hull is cut once into a cell of one picture, so every shadow of a battle stays one draw of two
 * triangles; drawn on the processor, so it needs nothing back when the phone takes the GPU away.
 */
export const SHADE_CELL = 128;
/** Cells along the picture's side: both sides in a different skin for every type (32) and three Commander Ships. */
export const SHADE_CELLS = 6;

/** A hull baked nose to +z inside a circle one unit across, seen from above: 255 where it blocks the light. The nose is at the first rows. */
export function silhouette(geometry: THREE.BufferGeometry): Uint8Array {
  const cell = new Uint8Array(SHADE_CELL * SHADE_CELL);
  const p = geometry.getAttribute('position'), index = geometry.getIndex();
  const count = index ? index.count : p.count;
  const px = (v: number): number => (0.5 + v * SHADE_ROOM) * SHADE_CELL - 0.5;
  for (let t = 0; t + 2 < count; t += 3) {
    const a = index ? index.getX(t) : t, b = index ? index.getX(t + 1) : t + 1, c = index ? index.getX(t + 2) : t + 2;
    const ax = px(p.getX(a)), ay = px(-p.getZ(a)), bx = px(p.getX(b)), by = px(-p.getZ(b)), cx = px(p.getX(c)), cy = px(-p.getZ(c));
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-9) continue;
    const x1 = Math.min(SHADE_CELL - 1, Math.ceil(Math.max(ax, bx, cx))), y1 = Math.min(SHADE_CELL - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= y1; y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= x1; x++) {
      const u = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area, v = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area;
      if (u >= 0 && v >= 0 && u + v <= 1) cell[y * SHADE_CELL + x] = 255;
    }
  }
  return cell;
}

/** The shape of a ship made of several solid parts, and how wide the circle round them is (in the ship's own units). */
export function shapeOf(ship: THREE.Object3D): { cell: Uint8Array; across: number } {
  ship.updateMatrixWorld(true);
  const home = ship.matrixWorld.clone().invert(), at = new THREE.Vector3(), points: number[] = [];
  let far = 0;
  ship.traverse((part) => {
    if (!isMesh(part) || !(part.material instanceof THREE.MeshStandardMaterial)) return;
    const to = home.clone().multiply(part.matrixWorld), p = part.geometry.getAttribute('position'), index = part.geometry.getIndex();
    for (let i = 0; i < (index ? index.count : p.count); i++) {
      at.fromBufferAttribute(p, index ? index.getX(i) : i).applyMatrix4(to);
      points.push(at.x, at.y, at.z);
      far = Math.max(far, Math.hypot(at.x, at.z));
    }
  });
  const across = 2 * far || 1;
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points.map((v) => v / across)), 3));
  return { cell: silhouette(whole), across };
}

/** A Commander Ship's name in the sheet; a warship's is its side's look (`lookKey`). */
export const commanderShade = (hull: CommanderHull): string => `COMMANDER|${hull}`;

/** Each model's shape, kept past its sheet: a battle's opening makes several while its files load. */
const SHAPES = new Map<string, Uint8Array>();

export class ShadeSheet {
  private readonly pixels = new Uint8Array((SHADE_CELL * SHADE_CELLS) ** 2);
  readonly texture = new THREE.DataTexture(this.pixels, SHADE_CELL * SHADE_CELLS, SHADE_CELL * SHADE_CELLS, THREE.RedFormat);
  private readonly models = new Map<string, number>();
  private readonly names = new Map<string, number>();

  constructor() {
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = true;
    this.texture.needsUpdate = true;
  }

  /** The shape of `model`, cut the first time it is seen, worn by every one of `names`. */
  add(model: string, hull: THREE.BufferGeometry, names: readonly string[]): void {
    let cell = this.models.get(model);
    if (cell === undefined) {
      cell = this.models.size;
      if (cell >= SHADE_CELLS * SHADE_CELLS) return;
      this.models.set(model, cell);
      const shape = SHAPES.get(model) ?? silhouette(hull);
      SHAPES.set(model, shape);
      const wide = SHADE_CELL * SHADE_CELLS;
      const left = (cell % SHADE_CELLS) * SHADE_CELL, top = Math.floor(cell / SHADE_CELLS) * SHADE_CELL;
      for (let y = 0; y < SHADE_CELL; y++) this.pixels.set(shape.subarray(y * SHADE_CELL, (y + 1) * SHADE_CELL), (top + y) * wide + left);
      this.texture.needsUpdate = true;
    }
    for (const name of names) this.names.set(name, cell);
  }

  /** The cell a ship's shape is in; -1 while its hull has not loaded. */
  cellOf(name: string): number { return this.names.get(name) ?? -1; }

  dispose(): void { this.texture.dispose(); }
}
