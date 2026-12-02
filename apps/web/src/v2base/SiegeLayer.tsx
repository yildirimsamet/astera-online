import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRID, SHIP_TYPES, type ShipType } from '@astera/rules/base2d';
import { playSound } from '../lib/sound.js';
import { HULL_ART } from '../ui/assets.js';
import { advanceLive, type LiveRaid } from './liveRaid.js';
import { SiegeWatcher, buildingBars, unitSprites, type SiegeMoment } from './siegeView.js';

/**
 * THE LIVE SIEGE IN THE 3D BASE (notebook §10.7, step 4.7b). Runs the battle each frame and draws
 * what is on the field. VFX brief (CLAUDE.md §4):
 * 1. A defense fires: a laser streak flies from the defense to its target in 120 ms.
 *    Library: Unique Projectiles `laserbeam02` (`tracer-laserbeam.webp`). Shows who hits whom.
 * 2. A building falls: one smoke burst at it, then the kit's rubble pile stays where it stood.
 *    Library: Space Combat Kit smoke flipbook (`sck-smoke-8x8.webp`). The destruction reads on the field.
 * 3. A trap goes off: the trap shows and a small burst of the same smoke plays on it. Shows where it hid.
 * 4. A ship strikes (notebook 10.8): a short bolt flies from the ship to what it hits in 100 ms.
 *    Library: the same laserbeam, tinted the attacker's cyan and smaller. Shows which ship is breaking what.
 * 5. A building at half health or less: grey smoke rises from its roof, looping, until it falls.
 *    Library: the same smoke flipbook, light grey to read on the dark deck. Says it is about to fall (CoC's burning building).
 * The health bars over hurt buildings and ships are HUD, not effects: shown once something is hit, as in CoC.
 */
const TRACER = '/assets/vfx/library/tracer-laserbeam.webp';
const SMOKE = '/assets/vfx/library/sck-smoke-8x8.webp';
const HALF = GRID.size / 2;
const SHIP_Y = 1.1;
/** Ship sprite size in tiles: a Swarm drone is small, a Repairer or a Vortex fills a building's width. */
const SHIP_SIZE: Readonly<Record<ShipType, number>> = { SWARM: 1.4, SNIPER: 2.0, SHIELD: 2.6, BOMBER: 2.4, REPAIR: 3.0, ASSASSIN: 2.4, VORTEX: 2.8, EMP: 2.8 };
const ENEMY = new THREE.Color('#ff9a7a');
const SHOT_S = 0.12;
const BLOW_S = 0.1;
/** The attacker's bolt and bar colour; buildings and defending ships wear the hostile one. */
const ALLY = new THREE.Color('#6fe3ff');
const ALLY_BAR = new THREE.Color('#5fe08a');
const FOE_BAR = new THREE.Color('#ff6f4f');
const BAR_BACK = new THREE.Color('#0b121c');
const SMOKE_TINT = new THREE.Color('#c3c8cf');
/** A bar: the dark back and the fill, both anchored at their left end so the fill shrinks to the left. */
interface Bar { back: THREE.Sprite; fill: THREE.Sprite; width: number }
interface Plume { sprite: THREE.Sprite; texture: THREE.Texture; age: number }
const SMOKE_FRAMES = 64;

interface Effect { sprite: THREE.Sprite; age: number; life: number; moment: SiegeMoment; texture?: THREE.Texture }

const world = (x: number, y: number, h: number): THREE.Vector3 => new THREE.Vector3(x - HALF, h, y - HALF);

export function SiegeLayer({ live, speed = 1, onFrame }: {
  live: LiveRaid;
  /** A replay plays at 1×, 2× or 4×. */
  speed?: number;
  /** After each frame that moved the battle: the ticks stepped and what happened. */
  onFrame: (moments: readonly SiegeMoment[]) => void;
}) {
  const camera = useThree((s) => s.camera);
  const hulls = useLoader(THREE.TextureLoader, SHIP_TYPES.map((s) => HULL_ART[s] ?? TRACER));
  const [tracer, smoke] = useLoader(THREE.TextureLoader, [TRACER, SMOKE]);
  const art = useMemo(() => {
    const out = new Map<ShipType, THREE.Texture>();
    SHIP_TYPES.forEach((s, i) => {
      const t = hulls[i];
      if (t) { t.colorSpace = THREE.SRGBColorSpace; out.set(s, t); }
    });
    return out;
  }, [hulls]);
  const group = useRef<THREE.Group>(null);
  const ships = useRef(new Map<number, THREE.Sprite>());
  const effects = useRef<Effect[]>([]);
  const bars = useRef(new Map<string, Bar>());
  const plumes = useRef(new Map<string, Plume>());
  const watcher = useMemo(() => new SiegeWatcher(), []);

  useLayoutEffect(() => () => {
    for (const sprite of ships.current.values()) sprite.material.dispose();
    for (const e of effects.current) { e.sprite.material.dispose(); e.texture?.dispose(); }
    for (const b of bars.current.values()) { b.back.material.dispose(); b.fill.material.dispose(); }
    for (const p of plumes.current.values()) { p.sprite.material.dispose(); p.texture.dispose(); }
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
    // Thick enough to read on a phone at the base's zoom (about 4 px), as CoC's are.
    const h = 0.4;
    bar.back.scale.set(width, h, 1);
    bar.fill.scale.set(Math.max(0.001, width * health), h * 0.7, 1);
    bar.back.position.set(at.x - width / 2, at.y, at.z);
    bar.fill.position.set(at.x - width / 2, at.y, at.z);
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
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tracer, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      if (blow) sprite.material.color = ALLY;
      sprite.scale.set(blow ? 1.0 : 1.6, blow ? 0.16 : 0.22, 1);
      root.add(sprite);
      effects.current.push({ sprite, age: 0, life: blow ? BLOW_S : SHOT_S, moment: m });
      return;
    }
    const texture = smoke?.clone();
    if (texture) { texture.repeat.set(1 / 8, 1 / 8); texture.needsUpdate = true; }
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture ?? null, depthWrite: false, transparent: true }));
    const size = m.kind === 'FALL' ? 3.4 : 1.8;
    sprite.scale.set(size, size, 1);
    sprite.position.copy(world(m.x0, m.y0, size * 0.45));
    root.add(sprite);
    effects.current.push({ sprite, age: 0, life: m.kind === 'FALL' ? 0.9 : 0.6, moment: m, ...(texture ? { texture } : {}) });
  };

  useFrame((_, delta) => {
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
    const seen = new Set<number>();
    const hurt = new Set<string>();
    const smoky = new Set<string>();
    for (const u of unitSprites(siege)) {
      seen.add(u.idx);
      let sprite = ships.current.get(u.idx);
      if (!sprite) {
        sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: art.get(u.ship) ?? null, transparent: true, depthWrite: false }));
        if (u.team === 'DEFENSE') sprite.material.color = ENEMY;
        sprite.scale.set(SHIP_SIZE[u.ship], SHIP_SIZE[u.ship], 1);
        ships.current.set(u.idx, sprite);
        root.add(sprite);
      }
      sprite.position.copy(world(u.x, u.y, SHIP_Y));
      sprite.material.opacity = u.faded ? 0.45 : 1;
      if (u.health < 1) {
        const key = `u${String(u.idx)}`;
        barAt(key, world(u.x, u.y, SHIP_Y + SHIP_SIZE[u.ship] * 0.45), 1.3, u.health, u.team === 'ATTACK' ? ALLY_BAR : FOE_BAR);
        hurt.add(key);
      }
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
    }
    dropBars(hurt);
    for (const [id, p] of plumes.current) {
      if (!smoky.has(id)) { root.remove(p.sprite); p.sprite.material.dispose(); p.texture.dispose(); plumes.current.delete(id); continue; }
      p.age = (p.age + delta / 1.6) % 1;
      const frame = Math.floor(p.age * SMOKE_FRAMES);
      p.texture.offset.set((frame % 8) / 8, 1 - (Math.floor(frame / 8) + 1) / 8);
    }
    for (const [idx, sprite] of ships.current) {
      if (seen.has(idx)) continue;
      root.remove(sprite);
      sprite.material.dispose();
      ships.current.delete(idx);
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

  return <group ref={group} />;
}

/** Where a ship may not land: a faint red over every tile next to a building or wall. */
export function RedZone({ mask }: { mask: Uint8Array }) {
  const texture = useMemo(() => {
    const data = new Uint8Array(GRID.size * GRID.size * 4);
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      data.set([214, 64, 64, 70], i * 4);
    }
    const t = new THREE.DataTexture(data, GRID.size, GRID.size);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.flipY = false;
    t.needsUpdate = true;
    return t;
  }, [mask]);
  useLayoutEffect(() => () => { texture.dispose(); }, [texture]);
  return (
    <mesh position={[0, 0.02, 0]} rotation-x={-Math.PI / 2} scale={[1, -1, 1]} raycast={() => undefined}>
      <planeGeometry args={[GRID.size, GRID.size]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}
