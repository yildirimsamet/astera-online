import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type Ref } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRID, SHIP_TYPES, type ShipType } from '@astera/rules/base2d';
import { playSound } from '../lib/sound.js';
import { advanceLive, type LiveRaid } from './liveRaid.js';
import { MARK } from './FlatMarks.js';
import { FLAT, LAYER } from './Ground.js';
import { KIT_OBSTACLES, KIT_SHIPS } from './kitModels.js';
import { Headings, SiegeWatcher, buildingBars, unitSprites, type SiegeMoment, type SiegeMotion, type UnitSprite } from './siegeView.js';
import { ATLAS, isMesh, meshopt, useKitMesh } from './useKitMesh.js';

/**
 * THE LIVE SIEGE IN THE 3D BASE (notebook §10.7, step 4.7b; 5.7). Runs the battle each frame and draws
 * what is on the field. VFX brief (CLAUDE.md §4):
 * 1. A defense fires: an orange bolt flies from the defense to its target in 120 ms.
 *    Library: Unique Projectiles `laserbeam02` (`tracer-laserbeam.webp`). Shows who hits whom.
 * 2. A building falls: dust rolls up and pieces of it fly off in the moon's low pull, then the rubble
 *    pile stays. Library: Space Combat Kit smoke (`sck-smoke-8x8.webp`), Synty `env-rubble-pile-01`.
 * 3. A trap goes off: the trap shows and a small burst of the same dust plays on it. Shows where it hid.
 * 4. A ship strikes: a short blue bolt flies from the ship to what it hits in 100 ms; what it hit dips
 *    (`SiegeMotion`). Library: the same laserbeam, smaller. Shows which ship is breaking what.
 * 5. A building at half health or less: dark smoke rises from its roof, looping, until it falls.
 *    Library: the same smoke. Says it is about to fall.
 * 6. A building at a quarter of its health or less is burning: flames lick out of its roof under the
 *    smoke, looping, until it falls. Library: `flame-3-6x6.webp` (the fire flipbook the fleet's burning
 *    ships use). Says one more hit and it is gone.
 * The ships are Synty POLYGON Sci-Fi Space models (`fleet-kit.glb`), nose first, hovering over their
 * shadows; defending ships wear a warm tint. Health bars are HUD: shown once something is hit.
 */
const TRACER = '/assets/vfx/library/tracer-laserbeam.webp';
const SMOKE = '/assets/vfx/library/sck-smoke-8x8.webp';
const FIRE = '/assets/vfx/library/flame-3-6x6.webp';
const FIRE_FRAMES = 36;
const HALF = GRID.size / 2;
const SHIP_Y = 1.5;
const FLEET = '/assets/v2base/fleet-kit.glb';
/** More than a full army's bodies of one kind (a Swarm is five drones). */
const MOST = 260;
const CHUNKS = 60;
const CHUNK_S = 1.1;
/** Ship size in tiles: a Swarm drone is small, a Repairer or a Vortex fills a building's width. */
const SHIP_SIZE: Readonly<Record<ShipType, number>> = { SWARM: 1.4, SNIPER: 2.0, SHIELD: 2.6, BOMBER: 2.4, REPAIR: 3.0, ASSASSIN: 2.4, VORTEX: 2.8, EMP: 2.8 };
const ENEMY = '#ff8f6a';
const SHOT_S = 0.12;
const BLOW_S = 0.1;
/** The attacker's bolt and bar colour; buildings and defending ships wear the hostile one. */
const ALLY = new THREE.Color('#1f9dff');
const FOE = new THREE.Color('#ff5a1f');
const ALLY_BAR = new THREE.Color('#5fe08a');
const FOE_BAR = new THREE.Color('#ff6f4f');
const BAR_BACK = new THREE.Color('#0b121c');
const SMOKE_TINT = new THREE.Color('#4a4f59');
const DUST_TINT = new THREE.Color('#7b8089');
/** A bar: the dark back and the fill, both anchored at their left end so the fill shrinks to the left. */
interface Bar { back: THREE.Sprite; fill: THREE.Sprite; width: number }
interface Plume { sprite: THREE.Sprite; texture: THREE.Texture; age: number }
const SMOKE_FRAMES = 64;

interface Effect { sprite: THREE.Sprite; age: number; life: number; moment: SiegeMoment; texture?: THREE.Texture }

/** A ship's shadow: the darker of itself and the ground, so a swarm's shadows on one spot never pile up into a hole. */
const SHADE = { color: '#262a33', transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation } as const;

/** A ship's plating: the kit's paint lifted off the dark ground, its edges turned from the eye catching a cold light. */
function hullMaterial(map: THREE.Texture, color: string): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, color, flatShading: true, roughness: 0.38, metalness: 0.1, emissive: color, emissiveMap: map, emissiveIntensity: 0.14 });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.2);
      outgoingLight = mix(vec3(dot(outgoingLight, vec3(0.3, 0.59, 0.11))), outgoingLight, 0.72);
      outgoingLight = pow(outgoingLight * 1.75, vec3(1.15)) + vec3(0.42, 0.58, 0.82) * rim * 0.45;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'hull';
  return m;
}

const world = (x: number, y: number, h: number): THREE.Vector3 => new THREE.Vector3(x - HALF, h, y - HALF);

export function SiegeLayer({ live, motion, speed = 1, onFrame }: {
  live: LiveRaid;
  /** Told of every hit, so what is struck dips. */
  motion: SiegeMotion;
  /** A replay plays at 1×, 2× or 4×. */
  speed?: number;
  /** After each frame that moved the battle: the ticks stepped and what happened. */
  onFrame: (moments: readonly SiegeMoment[]) => void;
}) {
  const camera = useThree((s) => s.camera);
  const [tracer, smoke] = useLoader(THREE.TextureLoader, [TRACER, SMOKE]);
  const group = useRef<THREE.Group>(null);
  const headings = useMemo(() => new Headings(), []);
  const fleet = useRef<FleetHandle>(null);
  const chunks = useRef<ChunksHandle>(null);
  const effects = useRef<Effect[]>([]);
  const bars = useRef(new Map<string, Bar>());
  const plumes = useRef(new Map<string, Plume>());
  const fire = useLoader(THREE.TextureLoader, FIRE);
  const fires = useRef(new Map<string, Plume>());
  const watcher = useMemo(() => new SiegeWatcher(), []);

  useLayoutEffect(() => () => {
    for (const e of effects.current) { e.sprite.material.dispose(); e.texture?.dispose(); }
    for (const b of bars.current.values()) { b.back.material.dispose(); b.fill.material.dispose(); }
    for (const p of [...plumes.current.values(), ...fires.current.values()]) { p.sprite.material.dispose(); p.texture.dispose(); }
  }, []);

  /** A bar's two sprites, kept by key, placed at `at` and filled to `health`; drawn over everything near it. */
  const barAt = (key: string, at: THREE.Vector3, width: number, health: number, color: THREE.Color) => {
    const root = group.current;
    if (!root) return;
    let bar = bars.current.get(key);
    if (!bar) {
      const make = (c: THREE.Color, order: number) => {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ color: c, depthTest: false, depthWrite: false, transparent: true }));
        sp.center.set(0, 0.5);
        sp.renderOrder = order;
        root.add(sp);
        return sp;
      };
      bar = { back: make(BAR_BACK, 10), fill: make(color, 11), width };
      bar.back.material.opacity = 0.85;
      bars.current.set(key, bar);
    }
    // Thick enough to read on a phone at the base's zoom (about 4 px).
    const h = 0.4;
    bar.back.scale.set(width, h, 1);
    bar.fill.scale.set(Math.max(0.001, width * health), h * 0.7, 1);
    // Half its width to the left as the (never turning) camera sees it.
    const left = width / 2 * Math.SQRT1_2;
    bar.back.position.set(at.x - left, at.y, at.z + left);
    bar.fill.position.copy(bar.back.position);
  };
  const dropBars = (keep: ReadonlySet<string>) => {
    for (const [key, bar] of bars.current) {
      if (keep.has(key)) continue;
      group.current?.remove(bar.back, bar.fill);
      bar.back.material.dispose();
      bar.fill.material.dispose();
      bars.current.delete(key);
    }
  };

  const spawn = (m: SiegeMoment) => {
    const root = group.current;
    if (!root) return;
    if (m.kind === 'SHOT' || m.kind === 'BLOW') {
      const blow = m.kind === 'BLOW';
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tracer, color: blow ? ALLY : FOE, depthWrite: false, transparent: true, toneMapped: false }));
      sprite.scale.set(blow ? 1.1 : 1.8, blow ? 0.24 : 0.34, 1);
      root.add(sprite);
      effects.current.push({ sprite, age: 0, life: blow ? BLOW_S : SHOT_S, moment: m });
      return;
    }
    if (m.kind === 'HIT') { if (m.id) motion.hit(m.id, performance.now()); return; }
    if (m.kind === 'FALL') chunks.current?.burst(m.x0 - HALF, m.y0 - HALF);
    const texture = smoke?.clone();
    if (texture) { texture.repeat.set(1 / 8, 1 / 8); texture.needsUpdate = true; }
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture ?? null, color: DUST_TINT, depthWrite: false, transparent: true }));
    const size = m.kind === 'FALL' ? 3.4 : 1.8;
    sprite.scale.set(size, size, 1);
    sprite.position.copy(world(m.x0, m.y0, size * 0.45));
    root.add(sprite);
    effects.current.push({ sprite, age: 0, life: m.kind === 'FALL' ? 0.9 : 0.6, moment: m, ...(texture ? { texture } : {}) });
  };

  useFrame(({ clock }, delta) => {
    const siege = live.siege;
    const root = group.current;
    if (!siege || !root) return;
    const steps = advanceLive(live, Math.min(delta, 0.25) * 1000 * speed);
    if (steps > 0) {
      const moments = watcher.observe(siege);
      for (const m of moments) spawn(m);
      if (moments.some((m) => m.kind === 'FALL' || m.kind === 'TRAP')) playSound('impact');
      else if (moments.some((m) => m.kind === 'SHOT' || m.kind === 'BLOW')) playSound('weapon');
      onFrame(moments);
    }
    const hurt = new Set<string>();
    const smoky = new Set<string>();
    const burning = new Set<string>();
    headings.observe(siege, delta * speed);
    const units = unitSprites(siege);
    fleet.current?.draw(units, headings, clock.elapsedTime);
    for (const u of units) {
      if (u.health >= 1) continue;
      const key = `u${String(u.idx)}`;
      barAt(key, world(u.x, u.y, SHIP_Y + SHIP_SIZE[u.ship] * 0.45), 1.3, u.health, u.team === 'ATTACK' ? ALLY_BAR : FOE_BAR);
      hurt.add(key);
    }
    for (const b of buildingBars(siege)) {
      const key = `b${b.id}`;
      barAt(key, world(b.x, b.y, b.size * 0.95 + 0.4), Math.max(1.8, b.size * 0.85), b.health, FOE_BAR);
      hurt.add(key);
      if (b.smoking && smoke && !plumes.current.has(b.id)) {
        const texture = smoke.clone();
        texture.repeat.set(1 / 8, 1 / 8);
        texture.needsUpdate = true;
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: SMOKE_TINT, depthWrite: false, transparent: true, opacity: 0.85 }));
        const size = b.size * 0.95;
        sprite.scale.set(size, size * 1.4, 1);
        // Rising out of the roof: the plume's foot sits on the model's top.
        sprite.position.copy(world(b.x, b.y, b.size * 0.55 + size * 0.55));
        root.add(sprite);
        plumes.current.set(b.id, { sprite, texture, age: (b.x * 7 + b.y * 3) % 1 });
      }
      smoky.add(b.id);
      if (b.burning && !fires.current.has(b.id)) {
        const texture = fire.clone();
        texture.repeat.set(1 / 6, 1 / 6);
        texture.needsUpdate = true;
        // Drawn over the building's own picture (it stands at the same depth), like the bar.
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true, toneMapped: false }));
        sprite.renderOrder = 4;
        const size = b.size * 0.7;
        sprite.scale.set(size, size * 1.25, 1);
        // Out of the roof, under the plume that rises above it.
        sprite.position.copy(world(b.x, b.y, b.size * 0.5 + size * 0.35));
        root.add(sprite);
        fires.current.set(b.id, { sprite, texture, age: (b.x * 3 + b.y * 7) % 1 });
      }
      if (b.burning) burning.add(b.id);
    }
    dropBars(hurt);
    for (const [id, p] of plumes.current) {
      if (!smoky.has(id)) { root.remove(p.sprite); p.sprite.material.dispose(); p.texture.dispose(); plumes.current.delete(id); continue; }
      p.age = (p.age + delta / 1.6) % 1;
      const frame = Math.floor(p.age * SMOKE_FRAMES);
      p.texture.offset.set((frame % 8) / 8, 1 - (Math.floor(frame / 8) + 1) / 8);
    }
    for (const [id, p] of fires.current) {
      if (!burning.has(id)) { root.remove(p.sprite); p.sprite.material.dispose(); p.texture.dispose(); fires.current.delete(id); continue; }
      p.age = (p.age + delta / 0.9) % 1;
      const frame = Math.floor(p.age * FIRE_FRAMES);
      p.texture.offset.set((frame % 6) / 6, 1 - (Math.floor(frame / 6) + 1) / 6);
    }
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    effects.current = effects.current.filter((e) => {
      e.age += delta;
      const t = Math.min(1, e.age / e.life);
      if (e.moment.kind === 'SHOT' || e.moment.kind === 'BLOW') {
        const from = world(e.moment.x0, e.moment.y0, e.moment.kind === 'BLOW' ? SHIP_Y : 1.4);
        const to = world(e.moment.x1, e.moment.y1, e.moment.kind === 'BLOW' ? 0.8 : SHIP_Y);
        e.sprite.position.lerpVectors(from, to, t);
        a.copy(from).project(camera);
        b.copy(to).project(camera);
        e.sprite.material.rotation = Math.atan2(b.y - a.y, b.x - a.x);
      } else if (e.texture) {
        const frame = Math.min(SMOKE_FRAMES - 1, Math.floor(t * SMOKE_FRAMES));
        e.texture.offset.set((frame % 8) / 8, 1 - (Math.floor(frame / 8) + 1) / 8);
      }
      if (e.age < e.life) return true;
      root.remove(e.sprite);
      e.sprite.material.dispose();
      e.texture?.dispose();
      return false;
    });
  });

  return (
    <>
      <group ref={group} />
      <Fleet ref={fleet} />
      <Chunks ref={chunks} />
    </>
  );
}

export interface FleetHandle { draw: (units: readonly UnitSprite[], headings: { yaw: (idx: number) => number }, seconds: number) => void }
interface ChunksHandle { burst: (x: number, z: number) => void }

const PLACE = new THREE.Matrix4();
const AT = new THREE.Vector3();
const TURN = new THREE.Quaternion();
const LEAN = new THREE.Euler();
const SIZE = new THREE.Vector3();

/**
 * Drawn `by` world units nearer the camera than it stands. A painting stands up as one plane through its
 * footprint's middle, so a parked ship on the back half of its hangar's pad would be hidden by the pad;
 * pulled nearer by less than a building's depth it beats its own pad and still hides behind the next building.
 */
function drawNearer<M extends THREE.Material>(material: M, by: number): M {
  if (by === 0) return material;
  const kind = material.customProgramCacheKey();
  const before = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, gl) => {
    before(shader, gl);
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>',
      `#include <project_vertex>\n  mvPosition.z += ${by.toFixed(2)};\n  gl_Position = projectionMatrix * mvPosition;`);
  };
  material.customProgramCacheKey = () => `${kind}:nearer:${by.toFixed(2)}`;
  return material;
}

/**
 * Every ship on the field: one instanced draw for each type and side, and one for their shadows.
 * `lift` is how high they hover, `scale` their size against a flying ship's (parked ships sit low and small),
 * `largest` the most tiles any one may span (a parked ship fits its circle), `nearer` how far they are drawn
 * towards the camera (`drawNearer`).
 */
export function Fleet({ ref, lift = SHIP_Y, scale = 1, largest = Infinity, nearer = 0 }: {
  ref: Ref<FleetHandle>; lift?: number; scale?: number; largest?: number; nearer?: number;
}) {
  const gltf = useLoader(GLTFLoader, FLEET, meshopt);
  const atlas = useLoader(THREE.TextureLoader, ATLAS.space);
  const kinds = useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    atlas.colorSpace = THREE.SRGBColorSpace;
    const paint = (color: string) => drawNearer(hullMaterial(atlas, color), nearer);
    const side = { ATTACK: paint('#ffffff'), DEFENSE: paint(ENEMY) } as const;
    return SHIP_TYPES.flatMap((ship) => {
      const mesh = gltf.scene.getObjectByName(KIT_SHIPS[ship].node);
      if (!mesh || !isMesh(mesh)) return [];
      // The kit's pivots sit off the hull: stand each ship's middle on its place (a parked one on its circle).
      mesh.geometry.computeBoundingBox();
      const middle = (mesh.geometry.boundingBox ?? new THREE.Box3()).getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
      const base = new THREE.Matrix4().makeTranslation(-middle.x, 0, -middle.z).multiply(mesh.matrixWorld);
      return (['ATTACK', 'DEFENSE'] as const).map((team) => {
        const im = new THREE.InstancedMesh(mesh.geometry, side[team], MOST);
        im.count = 0;
        im.frustumCulled = false;
        im.raycast = () => undefined;
        return { key: `${ship}:${team}`, base, im };
      });
    });
  }, [gltf, atlas, nearer]);
  const shade = useRef<THREE.InstancedMesh>(null);
  const shadeMaterial = useMemo(() => drawNearer(new THREE.MeshBasicMaterial(SHADE), nearer), [nearer]);
  useLayoutEffect(() => () => { shadeMaterial.dispose(); }, [shadeMaterial]);
  useLayoutEffect(() => () => { for (const k of kinds) k.im.dispose(); }, [kinds]);
  useImperativeHandle(ref, () => ({
    draw: (units, headings, seconds) => {
      const count = new Map<string, number>();
      const byKey = new Map(kinds.map((k) => [k.key, k]));
      let n = 0;
      for (const u of units) {
        const kind = byKey.get(`${u.ship}:${u.team}`);
        const i = count.get(`${u.ship}:${u.team}`) ?? 0;
        if (!kind || i >= MOST) continue;
        const size = Math.min(SHIP_SIZE[u.ship] * scale, largest) * (u.faded ? 0.85 : 1);
        const bob = Math.sin(seconds * 2.4 + u.idx * 1.7) * 0.1 * scale;
        TURN.setFromEuler(LEAN.set(0, headings.yaw(u.idx), Math.sin(seconds * 1.6 + u.idx) * 0.06));
        PLACE.compose(AT.set(u.x - HALF, lift + bob, u.y - HALF), TURN, SIZE.set(size, size, size)).multiply(kind.base);
        kind.im.setMatrixAt(i, PLACE);
        count.set(kind.key, i + 1);
        if (shade.current && n < MOST) {
          PLACE.makeRotationX(-Math.PI / 2).scale(SIZE.set(size * 0.34, size * 0.34, 1)).setPosition(u.x - HALF + lift / 3, 0.06, u.y - HALF - lift / 3.75);
          shade.current.setMatrixAt(n++, PLACE);
        }
      }
      for (const k of kinds) { k.im.count = count.get(k.key) ?? 0; k.im.instanceMatrix.needsUpdate = true; }
      if (shade.current) { shade.current.count = n; shade.current.instanceMatrix.needsUpdate = true; }
    },
  }), [kinds]);
  return (
    <>
      {kinds.map((k) => <primitive key={k.key} object={k.im} />)}
      <instancedMesh ref={shade} args={[undefined, undefined, MOST]} count={0} frustumCulled={false} raycast={() => undefined}>
        <circleGeometry args={[1, 14]} />
        <primitive object={shadeMaterial} attach="material" />
      </instancedMesh>
    </>
  );
}

/** Pieces of a fallen building: thrown up and out, falling slowly, gone where they land. */
function Chunks({ ref }: { ref: Ref<ChunksHandle> }) {
  const kit = useKitMesh(KIT_OBSTACLES.DEBRIS?.node ?? '');
  const im = useRef<THREE.InstancedMesh>(null);
  const flying = useRef<{ x: number; z: number; vx: number; vy: number; vz: number; spin: number; size: number; age: number }[]>([]);
  useImperativeHandle(ref, () => ({
    burst: (x, z) => {
      for (let i = 0; i < 8; i++) {
        const way = (i / 8) * Math.PI * 2 + x;
        const out = 1.6 + ((i * 37) % 10) / 6;
        flying.current.push({ x, z, vx: Math.cos(way) * out, vz: Math.sin(way) * out, vy: 4 + ((i * 53) % 10) / 4, spin: 3 + i, size: 0.3 + ((i * 29) % 10) / 40, age: 0 });
      }
      flying.current = flying.current.slice(-CHUNKS);
    },
  }), []);
  useFrame((_, delta) => {
    const mesh = im.current;
    if (!mesh || !kit) return;
    flying.current = flying.current.filter((c) => { c.age += delta; return c.age < CHUNK_S; });
    flying.current.forEach((c, i) => {
      const t = c.age;
      TURN.setFromEuler(LEAN.set(c.spin * t, c.spin * t * 0.7, 0));
      PLACE.compose(AT.set(c.x + c.vx * t, Math.max(0.05, 0.8 + c.vy * t - 4.6 * t * t), c.z + c.vz * t), TURN, SIZE.set(c.size, c.size, c.size)).multiply(kit.mesh.matrixWorld);
      mesh.setMatrixAt(i, PLACE);
    });
    mesh.count = flying.current.length;
    mesh.instanceMatrix.needsUpdate = true;
  });
  if (!kit) return null;
  return <instancedMesh ref={im} args={[kit.mesh.geometry, kit.material, CHUNKS]} count={0} frustumCulled={false} raycast={() => undefined} />;
}

const ZONE_VERTEX = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const ZONE_FRAGMENT = /* glsl */`
  uniform sampler2D uMask;
  uniform vec3 uColor;
  varying vec2 vUv;
  float on(vec2 tile) { return texture2D(uMask, (tile + 0.5) / ${GRID.size.toFixed(1)}).a; }
  void main() {
    vec2 at = vUv * ${GRID.size.toFixed(1)};
    vec2 tile = floor(at);
    if (on(tile) < 0.5) discard;
    vec2 f = at - tile;
    float edge = 1.0;
    if (on(tile + vec2(1.0, 0.0)) < 0.5) edge = min(edge, 1.0 - f.x);
    if (on(tile - vec2(1.0, 0.0)) < 0.5) edge = min(edge, f.x);
    if (on(tile + vec2(0.0, 1.0)) < 0.5) edge = min(edge, 1.0 - f.y);
    if (on(tile - vec2(0.0, 1.0)) < 0.5) edge = min(edge, f.y);
    float w = fwidth(at.x) + fwidth(at.y);
    float line = 1.0 - smoothstep(0.14, 0.14 + w, edge);
    gl_FragColor = vec4(uColor, mix(0.16, 0.9, line));
    #include <colorspace_fragment>
  }`;

/** Where a ship may not land: red on the ground under every tile next to a building or wall, its border drawn. */
export function RedZone({ mask }: { mask: Uint8Array }) {
  const texture = useMemo(() => {
    const data = new Uint8Array(GRID.size * GRID.size * 4);
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      data.set([255, 255, 255, 255], i * 4);
    }
    const t = new THREE.DataTexture(data, GRID.size, GRID.size);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.flipY = false;
    t.needsUpdate = true;
    return t;
  }, [mask]);
  useLayoutEffect(() => () => { texture.dispose(); }, [texture]);
  const uniforms = useMemo(() => ({ uMask: { value: texture }, uColor: { value: new THREE.Color(MARK.bad) } }), [texture]);
  return (
    <mesh rotation-x={-Math.PI / 2} scale={[1, -1, 1]} renderOrder={LAYER.reach} raycast={() => undefined}>
      <planeGeometry args={[GRID.size, GRID.size]} />
      <shaderMaterial {...FLAT} vertexShader={ZONE_VERTEX} fragmentShader={ZONE_FRAGMENT} uniforms={uniforms} />
    </mesh>
  );
}
