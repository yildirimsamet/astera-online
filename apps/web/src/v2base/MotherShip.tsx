import { useFrame, useLoader } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { StoredResource } from '@astera/rules/base2d';
import type { BattleVoice } from './clipSound.js';
import { ORDER } from './Hulls.js';
import type { LiveRaid } from './liveRaid.js';
import { ICON_ART, ICON_TILES } from './lootCargo.js';
import { BURN_S, HALF, MOTHER_ORDER, MOTHER_SCALE, fieldBeaten, holdPieces, landingDust, motherAt, motherSpot, motherYaw, pieceAt, type Piece } from './motherShip.js';
import { raiseMother, useMotherShipLook } from './motherShipLook.js';
import { FLAME_VERTEX } from './rocketLook.js';
import { SHADE_ROOM, SHADE_SLIDE } from './shipLook.js';
import { SHADE_CELL, shapeOf } from './shipShade.js';
import type { Mote } from './siegeFx.js';

const KINDS: readonly StoredResource[] = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'];
const MOST_PIECES = 48;

/** The pirates' mother ship over a battle: its motion, its hold and its VFX brief are `motherShip.ts`. */
export function MotherShip({ live, speed = 1, spawn, sound }: { live: LiveRaid; speed?: number; spawn: (motes: Mote[]) => void; sound: BattleVoice['sound'] }) {
  const { ship, burn } = useMotherShipLook();
  const icons = useLoader(THREE.TextureLoader, KINDS.map((k) => ICON_ART[k]));
  const built = useMemo(() => {
    const owned: { dispose: () => void }[] = [];
    const root = new THREE.Group();
    // Her own shape on the ground, as the ships' round her (owner 2026-12-31).
    const { cell, across } = shapeOf(ship);
    const shape = new THREE.DataTexture(cell, SHADE_CELL, SHADE_CELL, THREE.RedFormat);
    shape.minFilter = shape.magFilter = THREE.LinearFilter;
    shape.needsUpdate = true;
    const shadowMaterial = new THREE.ShaderMaterial({
      vertexShader: FLAME_VERTEX, uniforms: { uAlpha: { value: 0.5 }, uShape: { value: shape } }, transparent: true, depthWrite: false, toneMapped: false,
      fragmentShader: /* glsl */`
        uniform float uAlpha;
        uniform sampler2D uShape;
        varying vec2 vUv;
        void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, uAlpha * texture2D(uShape, vUv).r); }`,
    });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMaterial);
    shadow.renderOrder = MOTHER_ORDER.shadow;
    shadow.frustumCulled = false;
    shadow.raycast = () => undefined;
    root.add(shadow);
    shadow.scale.set((across * MOTHER_SCALE) / SHADE_ROOM, 1, (across * MOTHER_SCALE) / SHADE_ROOM);
    owned.push(shape, shadowMaterial, shadow.geometry);

    const quad = new THREE.PlaneGeometry(1, 1);
    owned.push(quad);
    const hold = new Map(KINDS.map((kind, i) => {
      const map = icons[i]!;
      map.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.02, depthWrite: false, toneMapped: false });
      const mesh = new THREE.InstancedMesh(quad, material, MOST_PIECES);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.raycast = () => undefined;
      root.add(mesh);
      owned.push(material, mesh);
      return [kind, mesh] as const;
    }));
    // While she waits, her depth is wiped as soon as she is drawn, as the hulls do with the ground's (`Hulls.tsx`).
    const clear = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true }));
    clear.frustumCulled = false;
    clear.renderOrder = MOTHER_ORDER.cleared;
    clear.onBeforeRender = (renderer) => { renderer.clearDepth(); };
    root.add(clear);
    owned.push(clear.geometry, clear.material);
    return { root, clear, shadow, shadowMaterial, hold, owned, at: new THREE.Vector3(), scale: new THREE.Vector3(), turn: new THREE.Quaternion(), matrix: new THREE.Matrix4() };
  }, [icons, ship]);
  useLayoutEffect(() => { ship.rotation.order = 'YXZ'; ship.scale.setScalar(MOTHER_SCALE); }, [ship]);
  useLayoutEffect(() => () => { for (const o of built.owned) o.dispose(); }, [built]);

  // Drawn under the battle until she turns to go (`MotherPose.over`).
  const low = useRef(false);
  const stand = (under: boolean): void => {
    if (low.current === under) return;
    low.current = under;
    raiseMother(ship, (MOTHER_ORDER.hull - ORDER) * (under ? 1 : -1));
    built.clear.visible = under;
    for (const mesh of built.hold.values()) mesh.renderOrder = under ? MOTHER_ORDER.hold : ORDER + 0.2;
  };
  useLayoutEffect(() => { stand(true); return () => { stand(false); }; }, [ship, built]);

  const run = useRef({ beaten: null as number | null, clock: 0, pieces: [] as Piece[], landed: new Set<number>(), burned: false });
  useFrame(({ clock, camera }, delta) => {
    const st = run.current;
    st.clock += Math.min(delta, 0.1) * speed;
    if (!fieldBeaten(live)) Object.assign(st, { beaten: null, pieces: [], landed: new Set<number>(), burned: false });
    else if (st.beaten === null) { st.beaten = st.clock; st.pieces = holdPieces(live.loot?.total ?? live.offer); }
    const t = st.beaten === null ? null : st.clock - st.beaten;
    const spot = motherSpot(live), yaw = motherYaw(live.side);
    const pose = motherAt(t, clock.elapsedTime);
    const x = spot.x - HALF - Math.sin(yaw) * pose.away, z = spot.y - HALF - Math.cos(yaw) * pose.away;
    stand(!pose.over);
    ship.visible = built.shadow.visible = !pose.gone;
    ship.position.set(x, pose.h, z);
    ship.rotation.set(pose.pitch, yaw + Math.PI * pose.turn, pose.bank);
    built.shadow.position.set(x + SHADE_SLIDE.x * pose.h, 0.06, z + SHADE_SLIDE.z * pose.h);
    built.shadow.rotation.y = yaw + Math.PI * pose.turn;
    built.shadowMaterial.uniforms.uAlpha!.value = 0.6 / (1 + pose.away * 0.3);
    burn(pose.throttle, clock.elapsedTime);
    if (t !== null && t >= BURN_S && !st.burned) { st.burned = true; sound('rocketBurn', { seconds: 2.4 }); }
    // The pieces face the viewer, as the cargo's icons do.
    built.turn.copy(camera.quaternion);
    const drawn = new Map<StoredResource, number>();
    st.pieces.forEach((p, i) => {
      const at = t === null ? null : pieceAt(p, t);
      const mesh = built.hold.get(p.kind);
      if (!at || !mesh) return;
      const n = drawn.get(p.kind) ?? 0;
      if (n >= MOST_PIECES) return;
      drawn.set(p.kind, n + 1);
      const px = spot.x - HALF + at.x, pz = spot.y - HALF + at.z;
      mesh.setMatrixAt(n, built.matrix.compose(built.at.set(px, at.h, pz), built.turn, built.scale.setScalar(ICON_TILES * 1.5)));
      if (at.landed && !st.landed.has(i)) {
        st.landed.add(i);
        spawn(landingDust(px + HALF, pz + HALF, p.spin));
        if (st.landed.size % 3 === 1) sound('loot');
      }
    });
    for (const [kind, mesh] of built.hold) { mesh.count = drawn.get(kind) ?? 0; mesh.instanceMatrix.needsUpdate = true; }
  });
  return <><primitive object={built.root} /><primitive object={ship} /></>;
}
