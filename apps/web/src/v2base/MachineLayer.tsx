import { Html } from '@react-three/drei';
import { useFrame, useLoader } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import * as THREE from 'three';
import { SiteTag } from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import { full } from '../lib/format.js';
import { phaseOf, type SceneItem } from './baseView.js';
import { KIT_FX } from './kitModels.js';
import type { Machine } from './machines.js';
import type { Raised } from './useRaised.js';
import { useKitMesh } from './useKitMesh.js';

/**
 * THE MACHINES AT WORK (notebook 5.5; owner 2026-12-02: "çalışıyor mu, dolu mu, durdu mu — ilk
 * bakışta belli olmalı"). VFX brief:
 * 1. Refinery: it pumps (`workMotion`) and its stack puffs; both stop when it is full or being raised.
 *    Space Combat Kit smoke (`sck-smoke-8x8`).
 * 2. Extractor: the crystal it draws floats over its mouth, growing as it fills; still when full.
 *    Synty `env-floating-crystal-01`, in the crystal's own blue.
 * 3. Drill: the bit turns and plunges while it draws. Synty `prop-drill-02`.
 * 4. A level reached: the building pops up and settles (`popStretch`) and its new level rises over the
 *    roof with the rank-up sound. The slab, the model and the words only: nothing burns or explodes there.
 * Over the roof, a `SiteTag`: what a press would collect, "full", or a job and its clock.
 */
const SMOKE = '/assets/vfx/library/sck-smoke-8x8.webp';
const FRAMES = 64;
const moving = (m: Machine): boolean => m.state === 'RUNNING';

export function MachineLayer({ machines, raised, items, now, onCollect }: {
  machines: readonly Machine[];
  /** Just reached a new level: its name stands over the roof for a moment. */
  raised: readonly Raised[];
  items: readonly SceneItem[];
  now: number;
  onCollect: (id: string, from: DOMRect) => void;
}) {
  const { t } = useTranslation();
  const at = new Map(items.map((i) => [i.id, i]));
  return (
    <>
      {machines.map((m) => {
        const item = at.get(m.id);
        if (!item) return null;
        const up = raised.some((r) => r.id === m.id);
        return (
          <group key={m.id} position={[item.wx, 0, item.wz]}>
            {m.type === 'ALLOY_REFINERY' && moving(m) && <Puff at={[-0.2, 1.9, -0.5]} phase={phaseOf(item)} />}
            {m.type === 'CRYSTAL_EXTRACTOR' && <Extractor on={moving(m)} fill={m.fill} phase={phaseOf(item)} />}
            {m.type === 'DEUTERIUM_DRILL' && <Drill on={moving(m)} phase={phaseOf(item)} />}
            {!up && <Tag machine={m} height={item.size * 0.9 + 0.4} now={now} onCollect={onCollect} />}
          </group>
        );
      })}
      {raised.map((r) => {
        const item = at.get(r.id);
        return item ? (
          <Html key={`${r.id}:${String(r.level)}`} position={[item.wx, item.size * 0.9 + 0.4, item.wz]} zIndexRange={[2, 1]}>
            <div className="v2-tag v2-tag--raised"><SiteTag kind="note" text={t('base2.site.raised', { level: r.level })} /></div>
          </Html>
        ) : null;
      })}
    </>
  );
}

function Tag({ machine: m, height, now, onCollect }: { machine: Machine; height: number; now: number; onCollect: (id: string, from: DOMRect) => void }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  if (m.state === 'BUILDING' || (m.state === 'WORKING' && m.endsAt > now)) {
    const left = Math.max(0, m.endsAt - now);
    return (
      <Html position={[0, height, 0]} zIndexRange={[1, 0]}>
        <div className="v2-tag"><SiteTag kind="job" progress={m.totalMs > 0 ? 1 - left / m.totalMs : 0} time={countdown(left)}
          label={t(m.state === 'BUILDING' ? 'base2.site.building' : 'base2.site.working')} /></div>
      </Html>
    );
  }
  if (!m.collect) {
    if (m.state !== 'FULL') return null;
    return <Html position={[0, height, 0]} zIndexRange={[1, 0]}><div className="v2-tag"><SiteTag kind="note" text={t('base2.site.full')} /></div></Html>;
  }
  const { resource, amount } = m.collect;
  const names = { ALLOY: 'alloy', CRYSTAL: 'crystal', DEUTERIUM: 'deuterium' } as const;
  return (
    <Html position={[0, height, 0]} zIndexRange={[1, 0]}>
      <div ref={box} className="v2-tag">
        <SiteTag kind="collect" resource={names[resource]} full={m.state === 'FULL' ? t('base2.site.full') : undefined}
          label={t('base2.site.collect', { amount: full(amount), resource: t(`vocabulary.resource.${names[resource]}`) })}
          onPress={() => { if (box.current) onCollect(m.id, box.current.getBoundingClientRect()); }} />
      </div>
    </Html>
  );
}

function Part({ node, scale, paint }: { node: string; scale: number; paint?: THREE.Material }) {
  const kit = useKitMesh(node);
  if (!kit) return null;
  return (
    <group scale={scale}>
      <mesh geometry={kit.mesh.geometry} material={paint ?? kit.material} matrixAutoUpdate={false} matrix={kit.mesh.matrixWorld} raycast={() => undefined} />
    </group>
  );
}

/** The crystal's own blue (`--gk-crystal`): cut facets, no glow. */
const CRYSTAL = new THREE.MeshStandardMaterial({ color: '#7fd0ff', roughness: 0.25, metalness: 0.1, flatShading: true });

function Extractor({ on, fill, phase }: { on: boolean; fill: number; phase: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = clock.elapsedTime + phase;
    g.position.y = 2.9 + (on ? Math.sin(t * 1.8) * 0.12 : 0);
    if (on) g.rotation.y = t * 0.9;
  });
  return <group ref={ref}><Part node={KIT_FX.CRYSTAL.node} scale={0.45 + fill * 0.55} paint={CRYSTAL} /></group>;
}

function Drill({ on, phase }: { on: boolean; phase: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g || !on) return;
    const t = clock.elapsedTime + phase;
    g.rotation.y = t * 5;
    g.position.y = 0.15 + Math.abs(Math.sin(t * 1.6)) * 0.3;
  });
  return <group ref={ref} position={[0.9, 0.15, 0.9]}><Part node={KIT_FX.DRILL.node} scale={0.8} /></group>;
}

/** The stack's puff: the smoke flipbook, rising and starting again. */
function Puff({ at, phase }: { at: [number, number, number]; phase: number }) {
  const source = useLoader(THREE.TextureLoader, SMOKE);
  const sprite = useRef<THREE.Sprite>(null);
  const texture = useMemo(() => {
    const t = source.clone();
    t.repeat.set(1 / 8, 1 / 8);
    t.needsUpdate = true;
    return t;
  }, [source]);
  useLayoutEffect(() => () => { texture.dispose(); }, [texture]);
  useFrame(({ clock }) => {
    const s = sprite.current;
    if (!s) return;
    const age = ((clock.elapsedTime + phase) / 2.2) % 1;
    const frame = Math.floor(age * FRAMES);
    texture.offset.set((frame % 8) / 8, 1 - (Math.floor(frame / 8) + 1) / 8);
    s.position.y = at[1] + age * 0.9;
    const k = 0.7 + age * 0.8;
    s.scale.set(k, k, 1);
  });
  return <sprite ref={sprite} position={at} raycast={() => undefined}><spriteMaterial map={texture} color="#5b6068" transparent opacity={0.75} depthWrite={false} /></sprite>;
}
