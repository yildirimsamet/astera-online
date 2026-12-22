import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import type { BaseSide } from '@astera/rules/siege2d';
import { framesFor, neutralHatch, type FieldFrame, type FrameStage } from './battleView.js';

/**
 * THE FIELDS ON THE GROUND (meydan plan 2026-12-06; the lab's arena frame). Thin hard dashes lying on the land: the
 * chosen field, my deploy strip on it brighter, the other sides' fields dim (a tap there moves the attack). No glow.
 */
const HALF = GRID.size / 2;
const DASH = 0.9;
const GAP = 0.55;
const LOOK: Readonly<Record<FieldFrame['kind'], { width: number; color: string; opacity: number }>> = {
  CHOSEN: { width: 0.12, color: '#5fd0ff', opacity: 0.3 },
  STRIP: { width: 0.14, color: '#5fd0ff', opacity: 0.55 },
  // Where a finger may go, in our colour and wide enough for the farthest view (G-23: grey hairlines were lost on the rocks).
  OTHER: { width: 0.34, color: '#5fd0ff', opacity: 0.7 },
  // The neutral strip (owner 2026-12-09): no one lines up there; its edges dashed, hatched inside like a no-stand deck marking.
  NEUTRAL: { width: 0.12, color: '#d6e2ee', opacity: 0.42 },
};
/** The neutral strip's hatch: a line every `HATCH_STEP` tiles, thinner and quieter than its edges. */
const HATCH_STEP = 1.6;
const HATCH_WIDTH = 0.1;

/** Flat quads of dashes along each frame's edges, in scene units, just above the ground. */
function dashes(frames: readonly FieldFrame[], width: number): THREE.BufferGeometry {
  const at: number[] = [];
  for (const f of frames) {
    for (let i = 0; i < f.corners.length; i++) {
      const a = f.corners[i]!, b = f.corners[(i + 1) % f.corners.length]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
      const nx = -uy * width / 2, ny = ux * width / 2;
      for (let d = 0; d < len; d += DASH + GAP) {
        const e = Math.min(len, d + DASH);
        const x0 = a.x + ux * d - HALF, y0 = a.y + uy * d - HALF, x1 = a.x + ux * e - HALF, y1 = a.y + uy * e - HALF;
        at.push(x0 + nx, 0.06, y0 + ny, x0 - nx, 0.06, y0 - ny, x1 + nx, 0.06, y1 + ny);
        at.push(x1 + nx, 0.06, y1 + ny, x0 - nx, 0.06, y0 - ny, x1 - nx, 0.06, y1 - ny);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  return g;
}

const KINDS = ['CHOSEN', 'STRIP', 'NEUTRAL', 'OTHER'] as const satisfies readonly FieldFrame['kind'][];

/** Flat quads along each hatch line of the neutral strips. */
function hatches(frames: readonly FieldFrame[]): THREE.BufferGeometry {
  const at: number[] = [];
  for (const frame of frames) for (const [a, b] of neutralHatch(frame, HATCH_STEP)) {
    const dx = b.x - a.x, dz = b.y - a.y, len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * HATCH_WIDTH / 2, nz = (dx / len) * HATCH_WIDTH / 2;
    const ax = a.x - HALF, az = a.y - HALF, bx = b.x - HALF, bz = b.y - HALF;
    at.push(ax + nx, 0.05, az + nz, bx + nx, 0.05, bz + nz, bx - nx, 0.05, bz - nz, ax + nx, 0.05, az + nz, bx - nx, 0.05, bz - nz, ax - nx, 0.05, az - nz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  return g;
}

export function FieldFrames({ side, stage }: { side: BaseSide; stage: FrameStage }) {
  const meshes = useMemo(() => KINDS.flatMap((kind) => {
    const mine = framesFor(side, stage).filter((f) => f.kind === kind);
    if (mine.length === 0) return [];
    const look = LOOK[kind];
    const material = new THREE.MeshBasicMaterial({ color: look.color, transparent: true, opacity: look.opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const edges = { kind, geometry: dashes(mine, look.width), material };
    if (kind !== 'NEUTRAL') return [edges];
    const hatch = new THREE.MeshBasicMaterial({ color: look.color, transparent: true, opacity: look.opacity * 0.6, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    return [edges, { kind: 'HATCH', geometry: hatches(mine), material: hatch }];
  }), [side, stage]);
  useLayoutEffect(() => () => { for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); } }, [meshes]);
  return <>{meshes.map((m) => <mesh key={m.kind} geometry={m.geometry} material={m.material} renderOrder={1} frustumCulled={false} />)}</>;
}
