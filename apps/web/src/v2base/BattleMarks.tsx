import { useLoader } from '@react-three/fiber';
import { memo, useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { uploadFirst } from './instanceUpload.js';
import { MARK, TRAIL, orderTrail, type ChosenRing, type FieldMark, type TargetMark } from './battleView.js';
import type { DrawnMarks } from './replayMoment.js';
import { MOST_CHOSEN } from './Fleet.js';
import { OWN_RIM } from './kitModels.js';

/**
 * WHAT THE FINGER DID, ON THE GROUND (owner 2026-12-07; GF-03 every input answers at once, UI-15 the answer where the
 * eye already is).
 *
 * VFX briefs:
 * - Field mark. Physically: three chevrons painted on the deck in the very middle of each field, pointing at the base,
 *   lit one after another from the far one in (the way the fleet would go). Asset: `battle/field-chevron.webp`
 *   (Synty Military Combat HUD arrow). Why: "attack from here, toward the base", with no words, on the ground the
 *   finger has to touch; the field touched turns ours and stops running (owner 2026-12-07: centred, no swords/hand).
 * - Chosen ring. Physically: a hard band painted on the ground round the room a chosen ship takes, in our ice tone,
 *   over a dark rim so it reads on a lit deck too (owner 2026-12-18: bolder). No asset (a ring). Why: which of my ships
 *   the next order goes to, read at a glance under the ship itself.
 * - Target lock. Physically: four corner brackets pinch onto the target (wide and turned 45° to tight and square in a
 *   fifth of a second), hold, then fade. Asset: `battle/target-lock.webp` (Space Combat Kit `targetbox2`, picked over
 *   its L-bracket `targetbox` and the Synty hex rings: the solid corners still read at phone size). Why: "this one", the
 *   RTS attack-order mark the player already knows (owner 2026-12-18: the old reticle and red lines looked ugly).
 * - A moment's fallen and what felled them (v2 growth phase 5). Physically: the corner brackets close on each ship that
 *   falls in the replay's breaking moment and stay where it went down; a painted band lies round each ship, gun or trap that
 *   felled one. Assets: `battle/fallen-mark.webp` (Space Combat Kit `targetbox`: thin corners, for the fallen lie close
 *   together and the solid ones hid them) and the chosen ring's band. Why: the brackets already say "this one" and the band
 *   "these", so the eye goes from who fell to who struck; each in its side's own colour, no light.
 * - Order trail. Physically: one line of chevrons painted on the ground from the middle of the ships sent to the
 *   target's edge, a light running along it toward the target, for the first 0.8 s. Asset: `battle/field-chevron.webp`
 *   (the fields' own arrow). Why: "these go there" as one stroke, not a web of lines, in the same arrow as the fields.
 */
const HALF = GRID.size / 2;
const CHEVRON_TEX = '/assets/v2base/battle/field-chevron.webp';
const CHEVRONS = 3;
const TARGET_TEX = '/assets/v2base/battle/target-lock.webp';
const FALLEN_TEX = '/assets/v2base/battle/fallen-mark.webp';
const MOST_TARGETS = 6;
const MOST_FALLEN = 24;
/** The brackets round a ship of the moment (tiles). */
const FALLEN_SIZE = 2.2;
const MOST_TRAIL = MOST_TARGETS * TRAIL.most;
/** The trail stands while a mark's ships are given (`LINE_TICKS` of `MARK_TICKS`, 0.8 of 2.5 s) and fades out over its last 0.2 s. */
const TRAIL_END = 0.32;
const TRAIL_FADE = 0.08;
const FOE = new THREE.Color('#ff4a3d');
const RIM = new THREE.Color('#05070a');
const COOL = new THREE.Color('#dbe6f2');
const OURS = new THREE.Color(OWN_RIM);
const M = new THREE.Matrix4();
const AT = new THREE.Vector3();
const SIZE = new THREE.Vector3();
const TURN = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

export interface BattleMarksHandle {
  draw: (marks: { fields: readonly FieldMark[]; rings: readonly ChosenRing[]; targets: readonly TargetMark[]; moment?: DrawnMarks | null }, seconds: number) => void;
}

export const BattleMarks = memo(function BattleMarks({ ref }: { ref: Ref<BattleMarksHandle> }) {
  const [chevronMap, targetMap, fallenMap] = useLoader(THREE.TextureLoader, [CHEVRON_TEX, TARGET_TEX, FALLEN_TEX]);
  const parts = useMemo(() => {
    const flatMaterial = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
    const quad = new THREE.PlaneGeometry(1, 1);
    const fields = Array.from({ length: 4 }, () => Array.from({ length: CHEVRONS }, () => {
      const material = flatMaterial(chevronMap!);
      const mesh = new THREE.Mesh(quad, material);
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      mesh.visible = false;
      return { mesh, material };
    }));
    const ringGeometry = new THREE.RingGeometry(0.84, 1, 48, 1);
    const ringMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const rings = new THREE.InstancedMesh(ringGeometry, ringMaterial, MOST_CHOSEN);
    rings.count = 0;
    rings.frustumCulled = false;
    rings.renderOrder = 3;
    // The dark rim under it, a little wider each way, so the band reads on a bright deck too.
    const rimGeometry = new THREE.RingGeometry(0.78, 1.06, 48, 1);
    const rimMaterial = new THREE.MeshBasicMaterial({ color: RIM, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const rims = new THREE.InstancedMesh(rimGeometry, rimMaterial, MOST_CHOSEN);
    rims.count = 0;
    rims.frustumCulled = false;
    rims.renderOrder = 2;
    const targets = Array.from({ length: MOST_TARGETS }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: targetMap!, color: FOE, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
      s.visible = false;
      s.renderOrder = 5;
      return s;
    });
    const fallen = Array.from({ length: MOST_FALLEN }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fallenMap!, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
      s.visible = false;
      s.renderOrder = 5;
      s.scale.setScalar(FALLEN_SIZE);
      return s;
    });
    const trail = Array.from({ length: MOST_TRAIL }, () => {
      const material = flatMaterial(chevronMap!);
      material.color.copy(OURS);
      const mesh = new THREE.Mesh(quad, material);
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.scale.setScalar(TRAIL.size);
      return { mesh, material };
    });
    return { quad, fields, ringGeometry, ringMaterial, rings, rimGeometry, rimMaterial, rims, targets, fallen, trail };
  }, [chevronMap, targetMap, fallenMap]);
  useLayoutEffect(() => () => {
    parts.quad.dispose();
    for (const f of parts.fields) for (const c of f) c.material.dispose();
    parts.ringGeometry.dispose(); parts.ringMaterial.dispose();
    parts.rimGeometry.dispose(); parts.rimMaterial.dispose();
    for (const t of [...parts.targets, ...parts.fallen]) t.material.dispose();
    for (const c of parts.trail) c.material.dispose();
  }, [parts]);
  useImperativeHandle(ref, () => ({
    draw: ({ fields, rings, targets, moment = null }, seconds) => {
      const asking = fields.some((f) => f.hot);
      parts.fields.forEach((f, i) => {
        const mark = fields[i];
        for (const c of f) c.mesh.visible = mark !== undefined;
        if (!mark) return;
        // Toward the base's middle; the picture's arrow points along its own +x.
        const dx = HALF - mark.x, dz = HALF - mark.y, d = Math.hypot(dx, dz) || 1;
        const yaw = Math.atan2(-dz / d, dx / d);
        f.forEach((c, k) => {
          const along = (k - (CHEVRONS - 1) / 2) * MARK.gap;
          c.mesh.position.set(mark.x - HALF + (dx / d) * along, 0.08, mark.y - HALF + (dz / d) * along);
          c.mesh.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ');
          c.mesh.scale.setScalar(MARK.size);
          // A light runs in from the far chevron to the near one, once every 1.1 s.
          const phase = (((seconds / 1.1 - k / CHEVRONS) % 1) + 1) % 1;
          const lit = Math.max(0, 1 - phase * 2.2);
          c.material.color.copy(mark.hot ? OURS : COOL);
          c.material.opacity = mark.hot ? 0.95 : asking ? 0.15 : 0.3 + 0.6 * lit;
        });
      });
      let n = 0;
      for (const r of [...rings.map((c) => ({ ...c, team: 'ATTACK' as const })), ...moment?.strikers ?? []].slice(0, MOST_CHOSEN)) {
        M.compose(AT.set(r.x - HALF, 0.07, r.y - HALF), TURN, SIZE.set(r.radius, r.radius, r.radius));
        parts.rings.setMatrixAt(n, M);
        parts.rings.setColorAt(n, r.team === 'ATTACK' ? OURS : FOE);
        parts.rims.setMatrixAt(n++, M);
      }
      parts.rings.count = n;
      parts.rims.count = n;
      uploadFirst(parts.rings.instanceMatrix, n);
      uploadFirst(parts.rims.instanceMatrix, n);
      if (parts.rings.instanceColor) uploadFirst(parts.rings.instanceColor, n);
      parts.fallen.forEach((s, i) => {
        const f = moment?.fallen[i];
        s.visible = f !== undefined;
        if (!f) return;
        s.position.set(f.x - HALF, f.h, f.y - HALF);
        s.material.color.copy(f.team === 'ATTACK' ? OURS : FOE);
        s.material.opacity = f.down ? 0.7 : 1;
      });
      let used = 0;
      parts.targets.forEach((s, i) => {
        const t = targets[i];
        s.visible = t !== undefined;
        if (!t) return;
        // Pinches on in a fifth of a second (age runs 0–1 over 2.5 s): wide and turned, to tight and square.
        const lock = Math.min(1, (t.age * 2.5) / 0.2);
        const ease = 1 - (1 - lock) ** 3;
        s.position.set(t.x - HALF, t.height, t.y - HALF);
        s.scale.setScalar(Math.max(1.6, t.size * 0.9) * (1.7 - 0.7 * ease));
        s.material.rotation = (Math.PI / 4) * (1 - ease);
        s.material.opacity = t.age > 0.84 ? Math.max(0, (1 - t.age) / 0.16) : 1;
        // The trail, while its ships are given: a light runs along it toward the target, once every 0.6 s.
        const { dir, points } = orderTrail(t);
        if (points.length === 0) return;
        const yaw = Math.atan2(-dir.y, dir.x);
        const fade = Math.min(1, t.age / 0.03, Math.max(0, (TRAIL_END - t.age) / TRAIL_FADE));
        points.forEach((p, k) => {
          const c = parts.trail[used++];
          if (!c) return;
          c.mesh.visible = true;
          c.mesh.position.set(p.x - HALF, 0.09, p.y - HALF);
          c.mesh.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ');
          const phase = (((seconds / 0.6 - k / points.length) % 1) + 1) % 1;
          c.material.opacity = (0.45 + 0.55 * Math.max(0, 1 - phase * 2.2)) * fade;
        });
      });
      for (let k = used; k < parts.trail.length; k++) parts.trail[k]!.mesh.visible = false;
    },
  }), [parts]);
  return (
    <>
      {parts.fields.map((f, i) => <group key={i}>{f.map((c, k) => <primitive key={k} object={c.mesh} />)}</group>)}
      <primitive object={parts.rims} />
      <primitive object={parts.rings} />
      {parts.fallen.map((s, i) => <primitive key={`f${String(i)}`} object={s} />)}
      {parts.targets.map((s, i) => <primitive key={i} object={s} />)}
      {parts.trail.map((c, i) => <primitive key={`t${String(i)}`} object={c.mesh} />)}
    </>
  );
});
