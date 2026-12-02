import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRID, SHIP_TYPES, type ShipType } from '@astera/rules/base2d';
import { playSound } from '../lib/sound.js';
import { HULL_ART } from '../ui/assets.js';
import { advanceLive, type LiveRaid } from './liveRaid.js';
import { SiegeWatcher, unitSprites, type SiegeMoment } from './siegeView.js';

/**
 * THE LIVE SIEGE IN THE 3D BASE (notebook §10.7, step 4.7b). Runs the battle each frame and draws
 * what is on the field. VFX brief (CLAUDE.md §4):
 * 1. A defense fires: a laser streak flies from the defense to its target in 120 ms.
 *    Library: Unique Projectiles `laserbeam02` (`tracer-laserbeam.webp`). Shows who hits whom.
 * 2. A building falls: one smoke burst at it, then the kit's rubble pile stays where it stood.
 *    Library: Space Combat Kit smoke flipbook (`sck-smoke-8x8.webp`). The destruction reads on the field.
 * 3. A trap goes off: the trap shows and a small burst of the same smoke plays on it. Shows where it hid.
 */
const TRACER = '/assets/vfx/library/tracer-laserbeam.webp';
const SMOKE = '/assets/vfx/library/sck-smoke-8x8.webp';
const HALF = GRID.size / 2;
const SHIP_Y = 1.1;
/** Ship sprite size in tiles: a Swarm drone is small, a Repairer or a Vortex fills a building's width. */
const SHIP_SIZE: Readonly<Record<ShipType, number>> = { SWARM: 1.4, SNIPER: 2.0, SHIELD: 2.6, BOMBER: 2.4, REPAIR: 3.0, ASSASSIN: 2.4, VORTEX: 2.8, EMP: 2.8 };
const ENEMY = new THREE.Color('#ff9a7a');
const SHOT_S = 0.12;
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
  const watcher = useMemo(() => new SiegeWatcher(), []);

  useLayoutEffect(() => () => {
    for (const sprite of ships.current.values()) sprite.material.dispose();
    for (const e of effects.current) { e.sprite.material.dispose(); e.texture?.dispose(); }
  }, []);

  const spawn = (m: SiegeMoment) => {
    const root = group.current;
    if (!root) return;
    if (m.kind === 'SHOT') {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tracer, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      sprite.scale.set(1.6, 0.22, 1);
      root.add(sprite);
      effects.current.push({ sprite, age: 0, life: SHOT_S, moment: m });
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
      else if (moments.some((m) => m.kind === 'SHOT')) playSound('weapon');
      onFrame(moments);
    }
    const seen = new Set<number>();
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
      if (e.moment.kind === 'SHOT') {
        const from = world(e.moment.x0, e.moment.y0, 1.4);
        const to = world(e.moment.x1, e.moment.y1, SHIP_Y);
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
