import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import type { BaseSide } from '@astera/rules/siege2d';
import { framesFor, neutralHatch, stripArmed, type FieldFrame, type FrameStage } from './battleView.js';
import type { LiveRaid } from './liveRaid.js';

/**
 * THE FIELDS ON THE GROUND (meydan plan 2026-12-06; the lab's arena frame). Thin hard dashes lying on the land: the
 * chosen field, my deploy strip on it brighter, the other sides' fields dim (a tap there moves the attack). No glow.
 *
 * VFX brief, my strip (design audit A8, 2026-12-30):
 * - What happens: the ground I line up on is painted blue, a whole line round it and small crosses over it. With a
 *   ship in hand the paint is fresh; put on the wrong ground, the line lights once and fades. It does not grow or pulse.
 * - From the library: none; flat deck paint, the kin of the hatching beside it.
 * - Why it tells this event: hatching is a no-stand marking, crosses mark ground to stand on; the two read apart at once.
 */
const HALF = GRID.size / 2;
const DASH = 0.9;
const GAP = 0.55;
const KINDS = ['CHOSEN', 'NEUTRAL', 'OTHER'] as const satisfies readonly FieldFrame['kind'][];
/** My strip's line. */
const STRIP = { width: 0.26, color: '#5fd0ff' } as const;
/** My strip's paint, at rest and with a ship in hand. */
const PAINT = { REST: { edge: 0.55, fill: 0.1, mark: 0.26 }, ARMED: { edge: 1, fill: 0.19, mark: 0.6 } } as const;
const LOOK: Readonly<Record<(typeof KINDS)[number], { width: number; color: string; opacity: number }>> = {
  CHOSEN: { width: 0.12, color: '#5fd0ff', opacity: 0.3 },
  // Where a finger may go, in our colour and wide enough for the farthest view (G-23: grey hairlines were lost on the rocks).
  OTHER: { width: 0.34, color: '#5fd0ff', opacity: 0.7 },
  // The neutral strip (owner 2026-12-09): no one lines up there; its edges dashed, hatched inside like a no-stand deck marking.
  // Quieter than my strip (design audit A8): the brightest ground on the screen was the one where nothing goes.
  NEUTRAL: { width: 0.12, color: '#d6e2ee', opacity: 0.24 },
};
/** The crosses on it, tiles apart, and their arm. */
const MARK_STEP = 6;
const MARK_ARM = 0.55;
/** The line lit once when a ship was put where none may stand: its width, how long it stands and how long it takes to go. */
const LIT = { width: 0.55, color: '#d8f4ff', stay: 0.35, fade: 0.65 } as const;
/** The neutral strip's hatch: a line every `HATCH_STEP` tiles, thinner and quieter than its edges. */
const HATCH_STEP = 1.6;
const HATCH_WIDTH = 0.1;

function flat(at: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  return g;
}

/** The whole ground of a frame, under its lines. */
function ground({ corners: [a, b, c, d] }: FieldFrame): THREE.BufferGeometry {
  return flat([a!, b!, c!, a!, c!, d!].flatMap((p) => [p.x - HALF, 0.04, p.y - HALF]));
}

/** A whole line of `width` just inside a frame's edges: outside, the screen's own edge would cut it. */
function line({ corners }: FieldFrame, width: number): THREE.BufferGeometry {
  const mx = (corners[0]!.x + corners[2]!.x) / 2, my = (corners[0]!.y + corners[2]!.y) / 2;
  const inner = corners.map((p) => ({ x: p.x - Math.sign(p.x - mx) * width, y: p.y - Math.sign(p.y - my) * width }));
  return flat(corners.flatMap((a, i) => {
    const n = (i + 1) % corners.length;
    return [a, corners[n]!, inner[n]!, a, inner[n]!, inner[i]!].flatMap((p) => [p.x - HALF, 0.07, p.y - HALF]);
  }));
}

/** Crosses over a frame's ground, square to it. */
function crosses({ corners }: FieldFrame): THREE.BufferGeometry {
  const xs = corners.map((p) => p.x), ys = corners.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const at: number[] = [];
  const bar = (x: number, y: number, w: number, h: number) => {
    for (const [dx, dy] of [[-w, -h], [w, -h], [w, h], [-w, -h], [w, h], [-w, h]] as const) at.push(x + dx - HALF, 0.05, y + dy - HALF);
  };
  const row = (from: number, to: number) => { const n = Math.floor((to - from) / MARK_STEP); return Array.from({ length: n }, (_, i) => from + (to - from - (n - 1) * MARK_STEP) / 2 + i * MARK_STEP); };
  for (const x of row(x0, x1)) for (const y of row(y0, y1)) { bar(x, y, MARK_ARM, HATCH_WIDTH / 2); bar(x, y, HATCH_WIDTH / 2, MARK_ARM); }
  return flat(at);
}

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
  return flat(at);
}

/** Flat quads along each hatch line of the neutral strips. */
function hatches(frames: readonly FieldFrame[]): THREE.BufferGeometry {
  const at: number[] = [];
  for (const frame of frames) for (const [a, b] of neutralHatch(frame, HATCH_STEP)) {
    const dx = b.x - a.x, dz = b.y - a.y, len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * HATCH_WIDTH / 2, nz = (dx / len) * HATCH_WIDTH / 2;
    const ax = a.x - HALF, az = a.y - HALF, bx = b.x - HALF, bz = b.y - HALF;
    at.push(ax + nx, 0.05, az + nz, bx + nx, 0.05, bz + nz, bx - nx, 0.05, bz - nz, ax + nx, 0.05, az + nz, bx - nx, 0.05, bz - nz, ax - nx, 0.05, az - nz);
  }
  return flat(at);
}

const painted = (color: string, opacity: number): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });

export function FieldFrames({ live, side, stage }: { live: LiveRaid; side: BaseSide; stage: FrameStage }) {
  const meshes = useMemo(() => KINDS.flatMap((kind) => {
    const mine = framesFor(side, stage).filter((f) => f.kind === kind);
    if (mine.length === 0) return [];
    const look = LOOK[kind];
    const edges = { kind, geometry: dashes(mine, look.width), material: painted(look.color, look.opacity) };
    if (kind !== 'NEUTRAL') return [edges];
    return [edges, { kind: 'HATCH', geometry: hatches(mine), material: painted(look.color, look.opacity * 0.6) }];
  }), [side, stage]);
  const strip = useMemo(() => {
    const mine = framesFor(side, stage).find((f) => f.kind === 'STRIP');
    if (!mine) return null;
    const of = (geometry: THREE.BufferGeometry, color: string) => ({ geometry, material: painted(color, 0) });
    return { fill: of(ground(mine), STRIP.color), mark: of(crosses(mine), STRIP.color), edge: of(line(mine, STRIP.width), STRIP.color), lit: of(line(mine, LIT.width), LIT.color) };
  }, [side, stage]);
  const asked = useRef(live.stripAsked ?? 0);
  const litFor = useRef(Infinity);
  useFrame((_, dt) => {
    if (!strip) return;
    const paint = stripArmed(live) ? PAINT.ARMED : PAINT.REST;
    for (const part of ['fill', 'mark', 'edge'] as const) strip[part].material.opacity = THREE.MathUtils.damp(strip[part].material.opacity, paint[part], 14, dt);
    if ((live.stripAsked ?? 0) !== asked.current) { asked.current = live.stripAsked ?? 0; litFor.current = 0; } else litFor.current += dt;
    strip.lit.material.opacity = THREE.MathUtils.clamp(1 - (litFor.current - LIT.stay) / LIT.fade, 0, 1);
  });
  useLayoutEffect(() => () => { for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); } }, [meshes]);
  useLayoutEffect(() => () => { for (const m of Object.values(strip ?? {})) { m.geometry.dispose(); m.material.dispose(); } }, [strip]);
  return (
    <>
      {meshes.map((m) => <mesh key={m.kind} geometry={m.geometry} material={m.material} renderOrder={1} frustumCulled={false} />)}
      {strip && Object.entries(strip).map(([part, m]) => <mesh key={part} geometry={m.geometry} material={m.material} renderOrder={1} frustumCulled={false} />)}
    </>
  );
}
