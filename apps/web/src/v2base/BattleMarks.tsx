import { useLoader } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { MARK_TILES, type ChosenRing, type FieldMark, type TargetMark } from './battleView.js';
import { OWN_RIM } from './kitModels.js';

/**
 * WHAT THE FINGER DID, ON THE GROUND (owner 2026-12-07; GF-03 every input answers at once, UI-15 the answer where the
 * eye already is).
 *
 * VFX briefs:
 * - Field mark. Physically: a deck marking painted in the middle of each field, crossed blades with a hand pressing on
 *   them. Assets: `battle/field-swords.webp` (Wenrexa, CC0), `battle/field-tap.webp` (Layer Lab GUI Pro). Why: it
 *   says "touch here to attack from this side" on the ground the finger has to touch; the field touched turns ours.
 * - Chosen ring. Physically: a thin hard line on the ground round the room a chosen ship takes, in our ice tone. No
 *   asset (a ring). Why: which of my ships the next order goes to, read at a glance under the ship itself.
 * - Target mark. Physically: a targeting reticle locks onto the building (drops from wide to tight in a fifth of a
 *   second), holds, then fades; thin red lines run from the ships sent to it for the first 0.8 s. Asset:
 *   `battle/target-mark.webp` (Synty Military Combat HUD "targeted"). Why: "these ships took this order", at once.
 */
const HALF = GRID.size / 2;
const SWORDS_TEX = '/assets/v2base/battle/field-swords.webp';
const TAP_TEX = '/assets/v2base/battle/field-tap.webp';
const TARGET_TEX = '/assets/v2base/battle/target-mark.webp';
const MOST_RINGS = 64;
const MOST_TARGETS = 6;
const MOST_LINES = 64;
const FOE = new THREE.Color('#ff4a3d');
const COOL = new THREE.Color('#dbe6f2');
const OURS = new THREE.Color(OWN_RIM);
/** Lying flat, its top turned away from the camera (the rig looks from +x +z). */
const FLAT = new THREE.Euler(-Math.PI / 2, Math.PI / 4, 0, 'YXZ');
const M = new THREE.Matrix4();
const AT = new THREE.Vector3();
const SIZE = new THREE.Vector3();
const TURN = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

export interface BattleMarksHandle {
  draw: (marks: { fields: readonly FieldMark[]; rings: readonly ChosenRing[]; targets: readonly TargetMark[] }, seconds: number) => void;
}

export function BattleMarks({ ref }: { ref: Ref<BattleMarksHandle> }) {
  const [swordsMap, tapMap, targetMap] = useLoader(THREE.TextureLoader, [SWORDS_TEX, TAP_TEX, TARGET_TEX]);
  const parts = useMemo(() => {
    const flatMaterial = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
    const quad = new THREE.PlaneGeometry(1, 1);
    const fields = Array.from({ length: 4 }, () => {
      const swordsMaterial = flatMaterial(swordsMap!), handMaterial = flatMaterial(tapMap!);
      const swords = new THREE.Mesh(quad, swordsMaterial);
      const hand = new THREE.Mesh(quad, handMaterial);
      for (const m of [swords, hand]) { m.rotation.copy(FLAT); m.renderOrder = 2; m.frustumCulled = false; m.visible = false; }
      return { swords, hand, swordsMaterial, handMaterial };
    });
    const ringGeometry = new THREE.RingGeometry(0.94, 1, 48, 1);
    const ringMaterial = new THREE.MeshBasicMaterial({ color: OURS, transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const rings = new THREE.InstancedMesh(ringGeometry, ringMaterial, MOST_RINGS);
    rings.count = 0;
    rings.frustumCulled = false;
    rings.renderOrder = 2;
    const targets = Array.from({ length: MOST_TARGETS }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: targetMap!, color: FOE, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
      s.visible = false;
      s.renderOrder = 5;
      return s;
    });
    const lineGeometry = new THREE.BufferGeometry();
    const linePoints = new THREE.BufferAttribute(new Float32Array(MOST_LINES * 6), 3);
    lineGeometry.setAttribute('position', linePoints);
    const lineMaterial = new THREE.LineBasicMaterial({ color: FOE, transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false });
    const lines = new THREE.LineSegments(lineGeometry, lineMaterial);
    lines.frustumCulled = false;
    lines.renderOrder = 2;
    return { quad, fields, ringGeometry, ringMaterial, rings, targets, lineGeometry, linePoints, lineMaterial, lines };
  }, [swordsMap, tapMap, targetMap]);
  useLayoutEffect(() => () => {
    parts.quad.dispose();
    for (const f of parts.fields) { f.swordsMaterial.dispose(); f.handMaterial.dispose(); }
    parts.ringGeometry.dispose(); parts.ringMaterial.dispose();
    for (const t of parts.targets) t.material.dispose();
    parts.lineGeometry.dispose(); parts.lineMaterial.dispose();
  }, [parts]);
  useImperativeHandle(ref, () => ({
    draw: ({ fields, rings, targets }, seconds) => {
      const asking = fields.some((f) => f.hot);
      parts.fields.forEach((f, i) => {
        const mark = fields[i];
        f.swords.visible = f.hand.visible = mark !== undefined;
        if (!mark) return;
        const swords = f.swordsMaterial, hand = f.handMaterial;
        swords.color.copy(mark.hot ? OURS : COOL);
        swords.opacity = mark.hot ? 0.95 : asking ? 0.25 : 0.6;
        f.swords.position.set(mark.x - HALF, 0.08, mark.y - HALF);
        f.swords.scale.setScalar(MARK_TILES);
        // The hand presses down onto the blades and lifts, once a second and a bit; each field a beat after the last.
        const beat = ((seconds + i * 0.3) % 1.2) / 1.2;
        const press = beat < 0.25 ? beat / 0.25 : beat < 0.45 ? 1 : Math.max(0, 1 - (beat - 0.45) / 0.3);
        hand.color.copy(COOL);
        hand.opacity = mark.hot || asking ? 0 : 0.85;
        const lift = (1 - press) * 1.1;
        // Down the screen is toward the camera: (+x, +z) on the ground.
        f.hand.position.set(mark.x - HALF + 1.1 + lift * 0.7, 0.09, mark.y - HALF + 1.6 + lift * 0.7);
        f.hand.scale.setScalar(MARK_TILES * 0.55 * (1 - 0.08 * press));
      });
      let n = 0;
      for (const r of rings.slice(0, MOST_RINGS)) {
        M.compose(AT.set(r.x - HALF, 0.07, r.y - HALF), TURN, SIZE.set(r.radius, r.radius, r.radius));
        parts.rings.setMatrixAt(n++, M);
      }
      parts.rings.count = n;
      parts.rings.instanceMatrix.needsUpdate = true;
      const at = parts.linePoints;
      let lineCount = 0;
      parts.targets.forEach((s, i) => {
        const t = targets[i];
        s.visible = t !== undefined;
        if (!t) return;
        // Locks on in a fifth of a second (age runs 0–1 over 2.5 s).
        const lock = Math.min(1, (t.age * 2.5) / 0.2);
        s.position.set(t.x - HALF, 1.4 + t.size * 0.45, t.y - HALF);
        s.scale.setScalar(Math.max(1.6, t.size * 0.9) * (1.5 - 0.5 * lock));
        s.material.opacity = t.age > 0.84 ? Math.max(0, (1 - t.age) / 0.16) : 1;
        for (const p of t.from) {
          if (lineCount >= MOST_LINES) break;
          at.setXYZ(lineCount * 2, p.x - HALF, 0.1, p.y - HALF);
          at.setXYZ(lineCount * 2 + 1, t.x - HALF, 0.1, t.y - HALF);
          lineCount++;
        }
      });
      at.needsUpdate = true;
      parts.lineGeometry.setDrawRange(0, lineCount * 2);
    },
  }), [parts]);
  return (
    <>
      {parts.fields.map((f, i) => <group key={i}><primitive object={f.swords} /><primitive object={f.hand} /></group>)}
      <primitive object={parts.rings} />
      {parts.targets.map((s, i) => <primitive key={i} object={s} />)}
      <primitive object={parts.lines} />
    </>
  );
}
