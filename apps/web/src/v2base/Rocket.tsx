import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRID, lootTaken, type ResourceAmounts, type StoredResource } from '@astera/rules/base2d';
import { siegeResult, splitCommands } from '@astera/rules/siege2d';
import { configureOpaqueTransparentBody } from '../galaxy/model.js';
import { spaceSkyCube } from '../galaxy/SpaceLighting.js';
import { RESOURCE_ART } from '../ui/assets.js';
import { ORDER, RIM_FRAGMENT, RIM_VERTEX } from './Hulls.js';
import { rimOf } from './kitModels.js';
import type { LiveRaid } from './liveRaid.js';
import {
  FLAME_TOP, ROCKET_H, SCALE, buildRocket, descentAt, iconAt, liftoffAt, lootGrowth, rocketSpot, setLegs,
} from './rocket.js';
import { holdReached, liveLoot } from './siegeView.js';
import { hullTexture, liftoffDue, shadowAt } from './rocket.js';
import { rocketMotes, type Mote } from './siegeFx.js';

/**
 * THE CARGO ROCKET IN THE RAID (owner 2026-12-04 L10 / C4; the model and numbers are `rocket.ts`). It drops in when the
 * first ship does, burns to brake, opens its legs and stands in the outer strip; each hit that takes loot sends an icon from
 * the building into it; when the battle is over it lights up and climbs out. It takes no damage and the battle never reads it.
 */
const HALF = GRID.size / 2;
const ICONS = 40;
const FLIGHT_S = 0.8;
const SAME_SOURCE_S = 0.12;
const RESOURCES: readonly StoredResource[] = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'];

const FLAME_VERTEX = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FLAME_FRAGMENT = /* glsl */`
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    float along = 1.0 - vUv.y;
    vec3 hot = vec3(1.0, 0.957, 0.847);
    vec3 warm = vec3(1.0, 0.478, 0.172);
    vec3 col = mix(hot, warm, smoothstep(0.0, 0.55, along));
    float alpha = pow(1.0 - along, 1.6);
    gl_FragColor = vec4(col, alpha * (0.88 + 0.12 * sin(uTime * 47.0)));
  }`;

const NONE: Record<string, ResourceAmounts> = {};
interface Flight { from: { x: number; y: number; h: number }; to: { x: number; y: number; h: number }; start: number }

export function Rocket({ live, speed = 1, spawn }: { live: LiveRaid; speed?: number; spawn: (motes: Mote[]) => void }) {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const textures = useLoader(THREE.TextureLoader, [RESOURCE_ART.alloy, RESOURCE_ART.crystal, RESOURCE_ART.deuterium]);

  const built = useMemo(() => {
    const owned: { dispose: () => void }[] = [];
    const rocket = buildRocket();
    const pmrem = new THREE.PMREMGenerator(gl);
    const cube = spaceSkyCube();
    const sky = pmrem.fromCubemap(cube).texture;
    cube.dispose();
    pmrem.dispose();
    owned.push(sky);
    const lit = (color: string, metalness: number, roughness: number, envMapIntensity: number) =>
      new THREE.MeshStandardMaterial({ color, metalness, roughness, envMap: sky, envMapIntensity });
    // The skin is painted (`hullTexture`); where there is no canvas the hull is a plain steel.
    const skin = hullTexture();
    const gunmetal = lit(skin ? '#ffffff' : '#6f7a88', 0.45, 0.5, 1.6);
    gunmetal.emissive = new THREE.Color('#0c1118');
    if (skin) { gunmetal.map = skin; owned.push(skin); }
    const black = lit('#0d0f12', 0.6, 0.6, 0.9);
    const neon = new THREE.MeshBasicMaterial({ color: '#4fe3ff', toneMapped: false });
    // As the hulls: a solid body kept late in the transparent queue, so the rim and the depth clear order around it.
    for (const m of [gunmetal, black, neon]) configureOpaqueTransparentBody(m);
    const screen = new THREE.Vector2(1, 1);
    const rimMaterial = new THREE.ShaderMaterial({
      vertexShader: RIM_VERTEX, fragmentShader: RIM_FRAGMENT, uniforms: { uScreen: { value: screen }, uNearer: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const flameMaterial = new THREE.ShaderMaterial({
      vertexShader: FLAME_VERTEX, fragmentShader: FLAME_FRAGMENT, uniforms: { uTime: { value: 0 } },
      transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    owned.push(gunmetal, black, neon, rimMaterial, flameMaterial, rocket.body, rocket.flame.geometry);

    // The placeholder hull gives way to the drawn one; the legs wear the black.
    rocket.root.remove(rocket.root.children[0]!);
    for (const leg of rocket.legs) for (const part of leg.children) if (part instanceof THREE.Mesh) { part.material = black; part.renderOrder = ORDER; owned.push(part.geometry as THREE.BufferGeometry); }
    const body = new THREE.InstancedMesh(rocket.body, [gunmetal, black, neon], 1);
    const rim = new THREE.InstancedMesh(rocket.body, rimMaterial, 1);
    rim.setColorAt(0, new THREE.Color(rimOf('SHIELD', 'ATTACK')));
    for (const mesh of [rim, body]) {
      mesh.setMatrixAt(0, new THREE.Matrix4());
      mesh.frustumCulled = false;
      mesh.raycast = () => undefined;
      rocket.root.add(mesh);
    }
    rim.renderOrder = ORDER - 0.1;
    body.renderOrder = ORDER;
    rocket.root.scale.setScalar(SCALE);
    rocket.root.visible = false;
    rocket.flame.material = flameMaterial;
    rocket.flame.frustumCulled = false;
    rocket.flame.renderOrder = ORDER + 0.5;

    const sprites = Array.from({ length: ICONS }, () => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true }));
      sprite.renderOrder = 8;
      sprite.visible = false;
      owned.push(sprite.material);
      return sprite;
    });
    // A hard-edged dark ellipse on the ground, so it stands on something and shows where it will land.
    const shadowMaterial = new THREE.ShaderMaterial({
      vertexShader: FLAME_VERTEX, uniforms: { uAlpha: { value: 0 } }, transparent: true, depthWrite: false, toneMapped: false,
      fragmentShader: /* glsl */`
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          gl_FragColor = vec4(0.0, 0.0, 0.0, uAlpha * step(r, 1.0) * (1.0 - 0.35 * r) * 2.0);
        }`,
    });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMaterial);
    shadow.renderOrder = 1;
    shadow.frustumCulled = false;
    shadow.visible = false;
    owned.push(shadowMaterial, shadow.geometry);
    const group = new THREE.Group();
    group.add(rocket.root, rocket.flame, shadow, ...sprites);
    return { rocket, group, sprites, screen, flameMaterial, shadow, shadowMaterial, owned };
  }, [gl]);
  useLayoutEffect(() => { built.screen.set(size.width * dpr, size.height * dpr); }, [built, size, dpr]);
  useLayoutEffect(() => () => { for (const o of built.owned) o.dispose(); }, [built]);

  const state = useRef({
    clock: 0, started: null as number | null, liftStart: null as number | null, touched: false, spot: { x: 0, y: 0 },
    tick: -1, last: NONE, sent: new Map<string, number>(), flights: new Map<number, Flight & { resource: StoredResource }>(),
  });

  useFrame(({ clock }, delta) => {
    const st = state.current;
    const { rocket, sprites } = built;
    st.clock += Math.min(delta, 0.1) * speed;
    const siege = live.siege;
    const first = splitCommands(live.drops).ships[0];
    if (!siege || !first) {
      Object.assign(st, { started: null, liftStart: null, touched: false, tick: -1, last: NONE });
      st.flights.clear();
      rocket.root.visible = false;
      rocket.flame.visible = false;
      built.shadow.visible = false;
      for (const s of sprites) s.visible = false;
      return;
    }
    if (st.started === null && siege.tick >= first.tick) {
      st.started = st.clock;
      st.spot = rocketSpot(first);
    }
    if (st.started === null) { rocket.root.visible = false; rocket.flame.visible = false; built.shadow.visible = false; return; }

    const sinceDrop = st.clock - st.started;
    const down = descentAt(sinceDrop);
    if (down.landed && !st.touched) {
      st.touched = true;
      spawn(rocketMotes('TOUCHDOWN', st.spot.x, st.spot.y));
    }
    if (liftoffDue(live) && down.landed && st.liftStart === null) {
      st.liftStart = st.clock;
      spawn(rocketMotes('LIFTOFF', st.spot.x, st.spot.y));
    }
    const up = st.liftStart === null ? null : liftoffAt(st.clock - st.liftStart);
    const pose = up ?? down;
    const gone = up?.gone === true;
    rocket.root.visible = !gone;
    setLegs(rocket, pose.legs);
    const ground = shadowAt(pose.h);
    built.shadow.visible = !gone;
    built.shadow.position.set(st.spot.x - HALF, 0.06, st.spot.y - HALF);
    built.shadow.scale.setScalar(2.6 * 0.42 * 1.4 * 2 * SCALE * ground.scale);
    built.shadowMaterial.uniforms.uAlpha!.value = ground.alpha;
    const burn = !gone && pose.burn;
    rocket.root.position.set(st.spot.x - HALF, pose.h, st.spot.y - HALF);
    rocket.flame.visible = burn;
    if (burn) {
      const length = (up ? 3.4 : 2.6) * (0.88 + 0.12 * Math.sin(clock.elapsedTime * 47));
      rocket.flame.position.set(st.spot.x - HALF, pose.h + FLAME_TOP * SCALE, st.spot.y - HALF);
      rocket.flame.scale.set(SCALE, length * SCALE, SCALE);
      built.flameMaterial.uniforms.uTime!.value = clock.elapsedTime;
    }

    // Icons: what the loot has grown by since the last step flies from its building into the rocket.
    if (live.loot && siege.tick !== st.tick) {
      st.tick = siege.tick;
      const next = lootTaken(live.loot, siegeResult(siege).destroyed).perBuilding;
      const full = live.hold !== null && holdReached(liveLoot(siege, live.loot), live.hold);
      if (down.landed && !full && st.liftStart === null) {
        for (const g of lootGrowth(st.last, next)) {
          const key = `${g.id}:${g.resource}`;
          if (st.clock - (st.sent.get(key) ?? -1) < SAME_SOURCE_S) continue;
          const b = siege.buildings.find((x) => x.id === g.id);
          const slot = sprites.findIndex((_, i) => !st.flights.has(i));
          if (!b || slot < 0) continue;
          st.sent.set(key, st.clock);
          st.flights.set(slot, { resource: g.resource, start: st.clock, from: { x: b.cx, y: b.cy, h: 1.2 }, to: { x: st.spot.x, y: st.spot.y, h: ROCKET_H * SCALE * 0.62 } });
        }
      }
      st.last = next;
    }
    for (const [slot, f] of st.flights) {
      const t = (st.clock - f.start) / FLIGHT_S;
      const sprite = sprites[slot]!;
      if (t >= 1) { sprite.visible = false; st.flights.delete(slot); continue; }
      const at = iconAt(f.from, f.to, t);
      const map = textures[RESOURCES.indexOf(f.resource)];
      if (map && sprite.material.map !== map) { sprite.material.map = map; sprite.material.needsUpdate = true; }
      sprite.position.set(at.x - HALF, at.h, at.y - HALF);
      sprite.scale.setScalar(1.7 - 0.7 * t);
      sprite.visible = true;
    }
  });

  return <primitive object={built.group} />;
}
