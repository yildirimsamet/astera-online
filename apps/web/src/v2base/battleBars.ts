import * as THREE from 'three';
import { SHIP_BAR } from './shipLook.js';

/**
 * EVERY HEALTH BAR OF A BATTLE IN ONE DRAW (owner 2026-12-31: a crowded battle spent 152 of its 354 draws on them, two or
 * three sprites a ship). Each bar is up to three flat pieces that face the camera: the dark back, what the last hits
 * took (white, R3) and the fill, all from the same left end. All the backs come first, then the white pieces, then the
 * fills, as their draw orders had it.
 */
export interface BarItem {
  /** The bar's middle in the world. */
  x: number; y: number; z: number;
  width: number;
  /** 0–1: what is left, and where the white piece ends. */
  health: number; ghost: number;
  color: THREE.Color;
}

/** Two full fleets, each ship with its barrier's bar, and what is struck in the base. */
export const MOST_BARS = 640;
const BACK = new THREE.Color('#0b121c'), GHOST = new THREE.Color('#f2f6fa');
const BACK_ALPHA = 0.85;
/** The fill's thickness against the back's. */
const FILL = 0.7;

export class BarSheet {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly at = this.attribute(3);
  /** From the middle to the left end, how long, how thick. */
  private readonly size = this.attribute(3);
  private readonly color = this.attribute(4);
  private count = 0;

  constructor() {
    const quad = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(quad.getIndex());
    geometry.setAttribute('position', quad.getAttribute('position'));
    geometry.setAttribute('aAt', this.at);
    geometry.setAttribute('aSize', this.size);
    geometry.setAttribute('aColor', this.color);
    geometry.instanceCount = 0;
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: /* glsl */`
        attribute vec3 aAt;
        attribute vec3 aSize;
        attribute vec4 aColor;
        varying vec4 vColor;
        void main() {
          vColor = aColor;
          vec4 seen = modelViewMatrix * vec4(aAt, 1.0);
          seen.xy += vec2(aSize.x + position.x * aSize.y, position.y * aSize.z);
          gl_Position = projectionMatrix * seen;
        }`,
      fragmentShader: /* glsl */`
        varying vec4 vColor;
        void main() {
          gl_FragColor = vColor;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 11;
    this.mesh.raycast = () => undefined;
  }

  draw(bars: readonly BarItem[]): void {
    const shown = bars.length > MOST_BARS ? bars.slice(0, MOST_BARS) : bars;
    this.count = 0;
    for (const b of shown) this.piece(b, b.width, SHIP_BAR.high, BACK, BACK_ALPHA);
    for (const b of shown) if (b.ghost > b.health + 1e-3) this.piece(b, b.width * b.ghost, SHIP_BAR.high * FILL, GHOST, 1);
    for (const b of shown) this.piece(b, Math.max(0.001, b.width * b.health), SHIP_BAR.high * FILL, b.color, 1);
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count === 0) return;
    for (const a of [this.at, this.size, this.color]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  private piece(b: BarItem, long: number, high: number, color: THREE.Color, alpha: number): void {
    this.at.setXYZ(this.count, b.x, b.y, b.z);
    this.size.setXYZ(this.count, -b.width / 2, long, high);
    this.color.setXYZW(this.count, color.r, color.g, color.b, alpha);
    this.count++;
  }

  private attribute(size: number): THREE.InstancedBufferAttribute {
    return new THREE.InstancedBufferAttribute(new Float32Array(MOST_BARS * 3 * size), size).setUsage(THREE.DynamicDrawUsage);
  }
}
