import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type Ref } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRID } from '@astera/rules/base2d';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { atHeight } from './cameraView.js';
import type { Point } from './CameraRig.js';
import { LAYER } from './Ground.js';
import { landFile } from './landFiles.js';
import { chimeRate, facing, followSpring, landMotes, newTraffic, pulse, stepTraffic, takeCar, toyAt, type Car, type LandHands, type Spring, type Toy } from './landLife.js';
import { DISHES, DRILLS, HULLS, LAND, PANELS, SHARDS, heightAt, roadLine, type MoonLand, type Mover } from './moonLand.js';
import { paintedMaterial } from './landPaint.js';
import { LAND_ROADS } from './moonRoads.generated.js';
import { AfterOpening } from './sceneReady.js';
import { SiegeFx, type FxHandle } from './SiegeFx.js';
import { isMesh, meshopt } from './useKitMesh.js';

/**
 * WHAT IS BUILT ROUND THE BASE, ALIVE (owner 2026-12-25: "arabalar hareket etse, etkileşime geçebilsek; bir kaç tane
 * tıklamalı sürüklemeli şey"). Trucks drive the roads: a tap hurries one with a honk, a drag takes it along its road and
 * lets it run. Crystals ring, each its own note, and the ring runs through the others; dragged across they are a harp.
 * The solar wings turn after the finger, the dish looks where it points, the mine's screw spins up, the dead ship groans.
 * All of it is play (`landLife.ts`): nothing is won. Every answer moves, sounds and is felt at once (handbook GF-01, GF-04).
 */
const HALF = GRID.size / 2;
/** A finger's thickness on the glass: a tap may miss by this much, a drag that takes hold by less (it would rob the camera). */
const FINGER_PX = { tap: 24, grip: 12 } as const;
const LINES = LAND_ROADS.map(roadLine);
/** The scene's own sun (−16, 34, 24) lays a truck's shadow on its road. */
const SUN_LAID = new THREE.Matrix4().set(1, 16 / 34, 0, 0, 0, 0, 0, 0.03, 0, -24 / 34, 1, 0, 0, 0, 0, 1);
const WRECK = { x: 34, y: -0.7, z: 34 } as const;
const SCREW = { idle: 1.1, kick: 15, most: 26, rest: 0.8 } as const;
/** How long the dish keeps looking where it was pointed (s). */
const DISH_STAYS = 6;

interface Leaning { rest: Mover; turn: Spring; lean: Spring; want: { turn: number; lean: number } }
const leaning = (rest: Mover): Leaning => ({ rest, turn: { x: rest.turn, v: 0 }, lean: { x: rest.lean, v: 0 }, want: { turn: rest.turn, lean: rest.lean } });
/** One of the land's many things, `hop` its bounce, `was` its last speed. */
interface Driving { car: Car; hop: Spring; pitch: number; was: number; puff: number }

/** A shape read out of the file's packed numbers (they hold only −1 to 1) and set where its node stands. */
function unpacked(packed: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const a = packed.getAttribute(name), out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  g.setIndex(packed.index);
  return g.applyMatrix4(matrix);
}

export function LandLife({ land, still, ref }: { land: MoonLand; still: boolean; ref: Ref<LandHands> }) {
  const gltf = useLoader(GLTFLoader, landFile('colony.glb'), meshopt);
  const paint = useLoader(THREE.TextureLoader, landFile('colony.webp'));
  const get = useThree((s) => s.get);
  const fx = useRef<FxHandle>(null);
  const ground = useMemo(() => (x: number, z: number): number => (Math.max(Math.abs(x), Math.abs(z)) < LAND.wall ? LAND.level : heightAt(land, x, z)), [land]);

  const drawn = useMemo(() => {
    const material = paintedMaterial(paint);
    const shade = new THREE.MeshBasicMaterial({ color: '#141b27' });
    gltf.scene.updateMatrixWorld(true);
    const shapes = new Map<string, THREE.BufferGeometry>();
    gltf.scene.traverse((o) => { if (isMesh(o)) shapes.set(o.name, unpacked(o.geometry, o.matrixWorld)); });
    const all: THREE.InstancedMesh[] = [];
    const draw = (node: string, count: number, m: THREE.Material = material): THREE.InstancedMesh => {
      const shape = shapes.get(node);
      if (!shape) throw new Error(`the land has no ${node}`);
      const im = new THREE.InstancedMesh(shape, m, count);
      im.renderOrder = LAYER.stands;
      im.raycast = () => undefined;
      im.frustumCulled = false;
      all.push(im);
      return im;
    };
    const sides = draw('side', 4), stands = draw('colony', 1), at = new THREE.Matrix4();
    for (let q = 0; q < 4; q++) sides.setMatrixAt(q, at.makeRotationY((q * Math.PI) / 2));
    stands.setMatrixAt(0, at.identity());
    const cars = newTraffic(LINES), of = (kind: Car['kind']) => cars.filter((c) => c.kind === kind).length;
    return {
      all, shapes, material, shade, cars,
      truck: draw('truck', of('truck')), scout: draw('scout', of('scout')), truckShade: draw('truck', of('truck'), shade), scoutShade: draw('scout', of('scout'), shade),
      panel: draw('panel', PANELS.length), dish: draw('dish', DISHES.length), drill: draw('drill', DRILLS.length), hull: draw('hull', HULLS.length),
      shards: [draw('shard_0', Math.ceil(SHARDS.length / 2)), draw('shard_1', Math.floor(SHARDS.length / 2))] as const,
    };
  }, [gltf, paint]);
  useLayoutEffect(() => () => {
    for (const im of drawn.all) im.dispose();
    for (const g of drawn.shapes.values()) g.dispose();
    drawn.material.map?.dispose();
    drawn.material.dispose();
    drawn.shade.dispose();
  }, [drawn]);

  // Everything's state, kept outside React: it changes every frame.
  const s = useMemo(() => ({
    now: 0,
    driving: drawn.cars.map((car): Driving => ({ car, hop: { x: 0, v: 0 }, pitch: 0, was: car.speed, puff: 0 })),
    panels: PANELS.map(leaning), dishes: DISHES.map(leaning), plate: { x: 0, v: 0 },
    dishTill: 0, spin: { angle: 0, speed: 0, held: false, chips: 0 },
    shards: SHARDS.map((d) => ({ at: -99, loud: 0, y: ground(d.x, d.z) })),
    /** What is still to come of an answer: a wave through the crystals, a wing after its neighbour. */
    later: [] as { at: number; run: () => void }[],
    /** Where everything was when the finger came down. */
    then: [] as Toy[],
    taken: null as { toy: Toy; at: Point; off: number; bumped: boolean; last: number } | null,
    placed: false,
  }), [drawn, ground]);

  const m = useMemo(() => ({ at: new THREE.Matrix4(), turn: new THREE.Matrix4(), quat: new THREE.Quaternion(), euler: new THREE.Euler(), pos: new THREE.Vector3(), size: new THREE.Vector3(), tint: new THREE.Color() }), []);

  const spray = useMemo(() => (kind: Parameters<typeof landMotes>[0], x: number, h: number, z: number, big = 1): void => {
    fx.current?.spawn(landMotes(kind, [x + HALF, z + HALF, h], s.now * 13.7, big));
  }, [s]);
  const soon = useMemo(() => (seconds: number, run: () => void): void => { s.later.push({ at: s.now + seconds, run }); }, [s]);

  /** The ground a finger is over, at the land's own height there. */
  const under = useMemo(() => (at: Point, height?: number): { x: number; z: number } => {
    let p = { wx: at.wx, wz: at.wz };
    for (let i = 0; i < 3; i++) p = atHeight(at, height ?? ground(p.wx, p.wz), at.eye);
    return { x: p.wx, z: p.wz };
  }, [ground]);

  const toys = useMemo(() => (): Toy[] => [
    ...s.driving.map(({ car }, i): Toy => { const p = LINES[car.road]!.at(car.at); return { kind: 'car', i, x: p.x, y: ground(p.x, p.z) + 0.6, z: p.z, r: car.kind === 'truck' ? 1.1 : 0.8 }; }),
    ...SHARDS.map((d, i): Toy => ({ kind: 'shard', i, x: d.x + Math.cos(d.turn) * d.lean * d.scale * 0.5, y: s.shards[i]!.y + d.scale * 0.5, z: d.z - Math.sin(d.turn) * d.lean * d.scale * 0.5, r: d.scale * 0.36 })),
    ...PANELS.map((d, i): Toy => ({ kind: 'panel', i, x: d.x, y: d.y, z: d.z, r: 1.15 })),
    ...DISHES.map((d, i): Toy => ({ kind: 'dish', i, x: d.x, y: d.y + 0.4, z: d.z, r: 1.8 })),
    ...DRILLS.map((d, i): Toy => ({ kind: 'drill', i, x: d.x, y: d.y - 0.6, z: d.z, r: 2.4 })),
    { kind: 'wreck', i: 0, ...WRECK, r: 3.2 },
  ], [s, ground]);

  const doing = useMemo(() => {
    /** Tiles a finger is thick where it touches. */
    const thick = (at: Point, px: number): number => {
      const { camera, size } = get();
      const away = Math.hypot(at.eye.x - at.wx, at.eye.y, at.eye.z - at.wz);
      return camera instanceof THREE.PerspectiveCamera ? (px * 2 * away * Math.tan((camera.fov * Math.PI) / 360)) / size.height : 1;
    };
    const pan = (at: Point): number => (at.sx / Math.max(1, get().size.width)) * 1.2 - 0.6;
    const ring = (i: number, at: Point, wave: boolean): void => {
      const from = SHARDS[i]!;
      const strike = (k: number, loud: number): void => {
        const shard = s.shards[k]!, d = SHARDS[k]!;
        if (loud < shard.loud * pulse(s.now - shard.at)) return;
        shard.at = s.now;
        shard.loud = loud;
        if (loud > 0.3) playSound('chime', { rate: chimeRate(d.scale), gain: loud, pan: pan(at) });
        if (loud > 0.9) spray('SHARDS', d.x, s.shards[k]!.y + d.scale * 0.8, d.z, 0.5 + d.scale * 0.2);
      };
      strike(i, 1);
      if (!wave) return;
      SHARDS.forEach((d, k) => {
        const far = Math.hypot(d.x - from.x, d.z - from.z);
        if (k !== i) soon(0.06 + far * 0.075, () => { strike(k, 0.6 * Math.exp(-far / 5)); });
      });
    };
    const hurry = (i: number, at: Point): void => {
      const { car, hop } = s.driving[i]!, p = LINES[car.road]!.at(car.at);
      car.boost = 1.6;
      hop.v = 3.4;
      playSound('honk', { rate: car.kind === 'truck' ? 0.92 : 1.3, pan: pan(at) });
      haptic('tap');
      spray('DUST', p.x, ground(p.x, p.z) + 0.1, p.z);
    };
    const flap = (i: number, at: Point): void => {
      playSound('lever', { rate: 1.25, gain: 0.6, pan: pan(at) });
      haptic('tap');
      PANELS.forEach((d, k) => { soon(Math.hypot(d.x - PANELS[i]!.x, d.z - PANELS[i]!.z) * 0.05, () => { s.panels[k]!.lean.v -= 5; }); });
    };
    const nod = (at: Point): void => {
      for (const d of s.dishes) { d.lean.v += 4; spray('SHARDS', d.rest.x + Math.sin(d.turn.x) * 1.2, d.rest.y + 1.3, d.rest.z + Math.cos(d.turn.x) * 1.2, 0.7); }
      playSound('ping', { rate: 0.7, gain: 1, pan: pan(at) });
      haptic('tap');
    };
    const bore = (at: Point): void => {
      s.spin.speed = Math.min(SCREW.most, s.spin.speed + SCREW.kick);
      playSound('mining', { pan: pan(at) });
      haptic('rumble');
    };
    const groan = (at: Point): void => {
      s.plate.v += 5;
      playSound('crunch', { rate: 0.6, gain: 0.7, pan: pan(at) });
      haptic('thunk');
      for (const [k, x, y, z] of [[0, 34.4, 0.1, 34.5], [1, 35.2, -0.2, 34.6], [2, 32.6, -0.1, 33.0]] as const) soon(0.12 + k * 0.17, () => {
        if (k === 0) playSound('arc', { rate: 1.2, gain: 0.7, pan: pan(at) });
        spray('SPARKS', x, y, z, 1.1);
      });
    };
    const kick = (at: Point): void => {
      const p = under(at);
      if (Math.max(Math.abs(p.x), Math.abs(p.z)) < LAND.deck + 0.5) return;
      spray('DUST', p.x, ground(p.x, p.z) + 0.1, p.z, 1.3);
      playSound('landLight', { rate: 1.25, gain: 0.35, pan: pan(at) });
      haptic('tap');
    };
    const point = (list: Leaning[], at: Point, low: number, high: number): void => {
      const p = under(at);
      for (const d of list) {
        const dx = p.x - d.rest.x, dz = p.z - d.rest.z;
        d.want.turn = facing(d.turn.x, Math.atan2(dx, dz));
        d.want.lean = Math.min(high, Math.max(low, Math.hypot(dx, dz) * 0.13));
      }
    };
    const rest = (d: Leaning): void => { d.want.turn = facing(d.turn.x, d.rest.turn); d.want.lean = d.rest.lean; };

    const hands: LandHands = {
      press: (at) => {
        s.then = toys();
        const toy = toyAt(s.then, at, thick(at, FINGER_PX.grip));
        if (toy?.kind === 'car') s.driving[toy.i]!.hop.v = -1.6; // it gives under the finger at once
      },
      tap: (at) => {
        const toy = toyAt(s.then, at, thick(at, FINGER_PX.tap));
        switch (toy?.kind) {
          case 'car': hurry(toy.i, at); break;
          case 'shard': ring(toy.i, at, true); haptic('commit'); break;
          case 'panel': flap(toy.i, at); break;
          case 'dish': nod(at); break;
          case 'drill': bore(at); break;
          case 'wreck': groan(at); break;
          case undefined: kick(at);
        }
      },
      grip: (at) => { const toy = toyAt(s.then, at, thick(at, FINGER_PX.grip)); return toy !== null && toy.kind !== 'wreck'; },
      grab: (at) => {
        const toy = toyAt(s.then, at, thick(at, FINGER_PX.grip));
        if (!toy) return;
        s.taken = { toy, at, off: 0, bumped: false, last: -1 };
        haptic('tap');
        if (toy.kind === 'car') {
          const { car, hop } = s.driving[toy.i]!, p = under(at, ground(toy.x, toy.z));
          // Taken where the finger took it, it does not leap under the finger's middle.
          s.taken.off = car.at - LINES[car.road]!.near(p.x, p.z, car.at, 6);
          car.held = true;
          hop.v = 2;
          playSound('tick', { rate: 0.8, pan: pan(at) });
        } else if (toy.kind === 'panel' || toy.kind === 'dish') playSound('lever', { rate: 1.3, gain: 0.5, pan: pan(at) });
        else if (toy.kind === 'drill') { s.spin.held = true; playSound('mining', { pan: pan(at) }); }
        hands.drag(at);
      },
      drag: (at) => {
        const t = s.taken;
        if (!t) return;
        t.at = at;
        if (t.toy.kind === 'panel') point(s.panels, at, 0.12, 0.95);
        else if (t.toy.kind === 'dish') { point(s.dishes, at, 0.2, 1.1); for (const d of s.dishes) d.want.lean = 1.25 - d.want.lean; }
        else if (t.toy.kind === 'shard') {
          const over = toyAt(toys().filter((x) => x.kind === 'shard'), at, thick(at, FINGER_PX.grip));
          if (over && over.i !== t.last) { t.last = over.i; ring(over.i, at, false); haptic('tap'); }
          if (!over) t.last = -1;
        }
      },
      drop: () => {
        const t = s.taken;
        s.taken = null;
        if (!t) return;
        if (t.toy.kind === 'car') {
          const { car, hop } = s.driving[t.toy.i]!;
          car.held = false;
          hop.v = -1.5;
          haptic('tap');
          if (Math.abs(car.speed) > car.cruise * 1.5) playSound('honk', { rate: car.kind === 'truck' ? 0.92 : 1.3, pan: pan(t.at) });
        } else if (t.toy.kind === 'panel') s.panels.forEach((d, i) => { soon(0.35 + i * 0.09, () => { rest(d); if (i % 2 === 0) playSound('tick', { rate: 1.1 + i * 0.05, gain: 0.6 }); }); });
        else if (t.toy.kind === 'dish') { s.dishTill = s.now + DISH_STAYS; nod(t.at); }
        else if (t.toy.kind === 'drill') s.spin.held = false;
      },
    };
    return { hands, rest, pan };
  }, [s, get, toys, ground, under, spray, soon]);
  useImperativeHandle(ref, () => doing.hands, [doing]);

  useFrame(({ clock }, delta) => {
    if (still && s.placed) return;
    const dt = Math.min(delta, 0.1), t = s.taken;
    s.now = clock.elapsedTime;
    if (s.later.length > 0) {
      const due = s.later.filter((l) => l.at <= s.now);
      s.later = s.later.filter((l) => l.at > s.now);
      for (const l of due) l.run();
    }
    // The road: the one under the finger goes with it, the rest drive.
    if (!still) {
      if (t?.toy.kind === 'car') {
        const { car } = s.driving[t.toy.i]!, line = LINES[car.road]!, here = line.at(car.at), p = under(t.at, ground(here.x, here.z));
        const want = line.near(p.x, p.z, car.at, 9) + t.off;
        const bumped = takeCar(drawn.cars, car, LINES, car.at + (want - car.at) * (1 - Math.exp(-22 * dt)), dt) && Math.abs(want - car.at) > 1;
        if (bumped && !t.bumped) { playSound('hitMetal', { rate: 0.7, gain: 0.9, pan: doing.pan(t.at) }); playSound('honk', { rate: 1.05 }); haptic('thunk'); }
        t.bumped = bumped;
      }
      stepTraffic(drawn.cars, LINES, dt);
    }
    const count = { truck: 0, scout: 0 };
    for (const d of s.driving) {
      const { car, hop } = d, i = count[car.kind]++, p = LINES[car.road]!.at(car.at);
      followSpring(hop, car.held ? 0.16 : 0, 190, 13, dt);
      d.pitch += (Math.min(0.13, Math.max(-0.13, ((d.was - car.speed) / Math.max(dt, 1e-3)) * 0.012)) - d.pitch) * (1 - Math.exp(-9 * dt));
      d.was = car.speed;
      const y = ground(p.x, p.z), rough = Math.sin(car.at * 5.1) * 0.012;
      if (Math.abs(car.speed) > car.cruise * 1.7 && s.now > d.puff) {
        d.puff = s.now + 0.11;
        spray('DUST', p.x - Math.sin(p.heading) * 1.1, y + 0.1, p.z - Math.cos(p.heading) * 1.1, 0.6);
      }
      m.at.compose(m.pos.set(p.x, y + Math.max(0, hop.x) + rough, p.z), m.quat.setFromEuler(m.euler.set(d.pitch, p.heading, rough * 1.5, 'YXZ')), m.size.set(1, 1 + Math.max(-0.12, Math.min(0.12, hop.v * 0.03)), 1));
      drawn[car.kind].setMatrixAt(i, m.at);
      m.turn.makeRotationY(p.heading);
      drawn[car.kind === 'truck' ? 'truckShade' : 'scoutShade'].setMatrixAt(i, m.at.makeTranslation(p.x, y, p.z).multiply(SUN_LAID).multiply(m.turn));
    }
    // The wings and the dish after the finger; the dish, left alone, sweeps the sky slowly.
    if (t?.toy.kind !== 'dish' && s.now > s.dishTill) for (const d of s.dishes) { doing.rest(d); d.want.turn += Math.sin(s.now * 0.16) * 0.7; }
    const lean = (list: Leaning[], im: THREE.InstancedMesh, up: 1 | -1): void => {
      list.forEach((d, i) => {
        followSpring(d.turn, d.want.turn, 34, 7, dt);
        followSpring(d.lean, d.want.lean, 46, 7, dt);
        m.at.compose(m.pos.set(d.rest.x, d.rest.y, d.rest.z), m.quat.setFromEuler(m.euler.set(d.lean.x * up, d.turn.x, 0, 'YXZ')), m.size.setScalar(d.rest.scale));
        im.setMatrixAt(i, m.at);
      });
    };
    lean(s.panels, drawn.panel, 1);
    lean(s.dishes, drawn.dish, -1);
    // The screw: spun up by a hand, it runs down by itself; at speed it bites and throws ore.
    const spin = s.spin;
    spin.speed += ((spin.held ? SCREW.most : SCREW.idle) - spin.speed) * (1 - Math.exp(-(spin.held ? 2.4 : SCREW.rest) * dt));
    spin.angle += spin.speed * dt;
    const work = Math.max(0, spin.speed - 4) / SCREW.most;
    DRILLS.forEach((d, i) => { drawn.drill.setMatrixAt(i, m.at.makeRotationY(spin.angle).setPosition(d.x, d.y - work * 0.4 + Math.sin(s.now * 41) * 0.03 * work, d.z)); });
    if (work > 0 && s.now > spin.chips) {
      spin.chips = s.now + 0.13;
      for (const d of DRILLS) spray(Math.floor(s.now * 8) % 3 === 0 ? 'DUST' : 'CHIPS', d.x, ground(d.x, d.z) + 0.35, d.z, 0.7 + work);
      if (spin.held) playSound('mining', { rate: 0.9 + work * 0.4 });
    }
    followSpring(s.plate, 0, 120, 4, dt);
    HULLS.forEach((d, i) => { drawn.hull.setMatrixAt(i, m.at.compose(m.pos.set(d.x, d.y + Math.abs(s.plate.x) * 0.4, d.z), m.quat.setFromEuler(m.euler.set(d.lean + s.plate.x, d.turn, 0, 'YXZ')), m.size.setScalar(d.scale))); });
    // A struck crystal flares and shivers; between, the cluster breathes.
    SHARDS.forEach((d, i) => {
      const shard = s.shards[i]!, im = drawn.shards[(i % 2) as 0 | 1], k = i >> 1, lit = shard.loud * pulse(s.now - shard.at), shiver = Math.sin(s.now * 55 + i) * 0.035 * lit;
      m.at.compose(m.pos.set(d.x, shard.y, d.z), m.quat.setFromEuler(m.euler.set(shiver, d.turn, -d.lean + shiver, 'YXZ')), m.size.set(d.scale, d.scale * (1 + 0.05 * lit), d.scale));
      im.setMatrixAt(k, m.at);
      const glow = 1 + 0.10 * Math.sin(s.now * 0.9 + i * 1.7) + 2.4 * lit;
      im.setColorAt(k, m.tint.setRGB(glow * (1 + 1.5 * lit), glow, glow));
    });
    for (const im of drawn.all) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    fx.current?.step(dt);
    s.placed = true;
  });
  return (
    <>
      {drawn.all.map((im) => <primitive key={im.uuid} object={im} />)}
      {!still && <AfterOpening><SiegeFx ref={fx} /></AfterOpening>}
    </>
  );
}
