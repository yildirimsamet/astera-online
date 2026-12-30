import { Html } from '@react-three/drei';
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import * as THREE from 'three';
import { GRID, RAID_BOOST_PERCENT, type StoredResource } from '@astera/rules/base2d';
import { SiteTag } from '../game-ui/index.js';
import { haptic } from '../lib/haptics.js';
import { countdown } from '../lib/time.js';
import { full } from '../lib/format.js';
import { phaseOf, type SceneItem } from './baseView.js';
import { flyResource } from './flyResource.js';
import { timeLeft } from './hudModel.js';
import { useShipArt } from './shipSkin.js';
import { noteOnce, type Machine } from './machines.js';
import { chimneysOf, roofOf, type Live } from './spriteModel.js';
import { roofMarkVisible, type SiteMark } from './siteModel.js';
import type { ClearedNow } from './useCleared.js';
import type { Raised } from './useRaised.js';
import { useRunDown } from './useRunDown.js';

/**
 * THE BASE AT A GLANCE (docs/v2-ux-karsilastirma-2026-12-03.md; owner 2026-12-03): over each roof the one
 * mark that matters there (`siteModel`), scaled with the camera. VFX briefs:
 * 1. A refinery at work vents its furnace (Space Combat Kit smoke `sck-smoke-8x8`); it stops when the
 *    refinery is full or being raised.
 * 2. A level reached: the drone's work is done, so the dust it shook loose rolls off the plate on every
 *    side (the same smoke, dust-coloured, low and wide) and a last burst of weld sparks flies off the
 *    roof (Unique Projectiles `t-impact02`, three at once); with the building's pop and its new level
 *    over it. It says: this one is finished, now.
 * 3. Debris cleared: the drone hauled it off, so only its dust rolls away (the same smoke) and what was in it is
 *    seen: its gems, counted, on their way to the bar.
 */
const SMOKE = '/assets/vfx/library/sck-smoke-8x8.webp';
const FRAMES = 64;
const NAMES = { ALLOY: 'alloy', CRYSTAL: 'crystal', DEUTERIUM: 'deuterium' } as const satisfies Record<StoredResource, string>;
/** A job's last stretch. */
const SOON_MS = 10_000;
/** drei's box sits beside the tag it holds (the tag is moved up and left of it): it must let taps through. */
const UNTOUCHED = { pointerEvents: 'none' } as const;

export function MachineLayer({ machines, marks, boosted, raised, cleared, chosen, items, live, now, onCollect, onChoose }: {
  machines: readonly Machine[];
  marks: ReadonlyMap<string, SiteMark>;
  /** The collectors a raid's boost speeds up: gears turn over them, beside any mark. */
  boosted: ReadonlySet<string>;
  /** Just reached a new level: its name stands over the roof for a moment. */
  raised: readonly Raised[];
  /** Debris just cleared: the dust of it, what it paid, and the gems on their way to the bar. */
  cleared: readonly ClearedNow[];
  /** The chosen thing: its card is open, and its mark stands before its neighbours'. */
  chosen: string | undefined;
  items: readonly SceneItem[];
  live?: ReadonlyMap<string, Live> | undefined;
  now: number;
  onCollect: (id: string, from: DOMRect) => void;
  /** The empty runway's sign: to the choice of a Commander Ship. */
  onChoose: () => void;
}) {
  const { t } = useTranslation();
  const at = new Map(items.map((i) => [i.id, i]));
  // A row of walls raised at once says its new level once, over its middle wall, not over each.
  const said = noteOnce(raised, (id) => { const i = at.get(id); return i && { x: i.wx, z: i.wz }; }, chosen);
  return (
    <>
      {machines.map((m) => {
        const item = at.get(m.id);
        return item && m.type === 'ALLOY_REFINERY' && m.state === 'RUNNING'
          ? chimneysOf(item).map((at, i) => <Puff key={`${m.id}:${String(i)}`} at={at} phase={phaseOf(item) + i * 0.7} />) : null;
      })}
      {raised.map((r) => {
        const item = at.get(r.id);
        return item ? <Done key={`${r.id}:${String(r.level)}`} item={item} since={r.at} /> : null;
      })}
      {cleared.map((c) => <Won key={c.id} cleared={c} />)}
      {items.map((item) => {
        const up = raised.find((r) => r.id === item.id && said.has(r.id));
        const mark = marks.get(item.id);
        const showMark = roofMarkVisible(mark, chosen === item.id);
        // The chosen one's name and level stand where its gears would.
        const fast = !up && chosen !== item.id && boosted.has(item.id);
        if (!up && !showMark && !fast) return null;
        return (
          <Html key={item.id} pointerEvents="none" style={UNTOUCHED} position={[item.wx, roofOf(item, live?.get(item.id)), item.wz]} zIndexRange={chosen === item.id ? [4, 3] : up ? [3, 2] : [1, 0]}>
            <div className={`v2-tag${up ? ' v2-tag--raised' : ''}`}>
              {up ? <SiteTag kind="note" text={t('base2.site.raised', { level: up.level })} />
                : showMark && mark && <Mark mark={mark} now={now} onCollect={(box) => { onCollect(item.id, box); }} onChoose={onChoose} />}
              {fast && <span className="v2-tag__boost" {...(showMark ? { 'data-beside': '' } : {})}><SiteTag kind="boost" text={t('base2.log.defence.boost', { boostPct: RAID_BOOST_PERCENT })} /></span>}
            </div>
          </Html>
        );
      })}
    </>
  );
}

/** Debris gone (handbook UI-06: burst, hover, fly to the counter): the dust rolls off, its gems spring out, hang a moment and go to the bar. */
const HOVER_MS = 650;
function Won({ cleared }: { cleared: ClearedNow }) {
  const { t } = useTranslation();
  const tag = useRef<HTMLDivElement>(null);
  const { gems, size } = cleared;
  useEffect(() => {
    if (gems === 0) return;
    const timer = window.setTimeout(() => {
      if (tag.current) { flyResource('gem', tag.current.getBoundingClientRect(), gems); haptic('tap'); }
    }, HOVER_MS);
    return () => { window.clearTimeout(timer); };
  }, [gems]);
  const wx = cleared.x + size / 2 - GRID.size / 2;
  const wz = cleared.y + size / 2 - GRID.size / 2;
  return (
    <>
      <Dust wx={wx} wz={wz} size={size} since={cleared.at} />
      <Html pointerEvents="none" style={UNTOUCHED} position={[wx, 0.6, wz]} zIndexRange={[4, 3]}>
        <div ref={tag} className="v2-tag v2-tag--raised">
          {gems > 0 ? <SiteTag kind="gain" resource="gem" amount={`+${String(gems)}`} label={t('base2.site.won', { count: gems })} />
            : <SiteTag kind="note" text={t('base2.site.cleared')} />}
        </div>
      </Html>
    </>
  );
}

function Mark({ mark, now, onCollect, onChoose }: { mark: SiteMark; now: number; onCollect: (from: DOMRect) => void; onChoose: () => void }) {
  const shipArt = useShipArt();
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const endsAt = useRunDown(mark.kind === 'job' ? mark.what : '', mark.kind === 'job' ? mark.endsAt : null);
  switch (mark.kind) {
    case 'collect':
      return (
        <div ref={box}>
          <SiteTag kind="collect" resource={NAMES[mark.resource]} full={mark.full}
            label={[t('base2.site.collect', { amount: full(mark.amount), resource: t(`vocabulary.resource.${NAMES[mark.resource]}`) }), ...(mark.full ? [t('base2.site.full')] : [])].join(', ')}
            onPress={() => { if (box.current) onCollect(box.current.getBoundingClientRect()); }} />
        </div>
      );
    case 'choose': return <SiteTag kind="choose" glyph="rocket" label={t('base2.commander.pick')} onPress={onChoose} />;
    case 'blocked': return <SiteTag kind="blocked" resource={NAMES[mark.resource]} text={t('base2.site.storageFull')} />;
    case 'full': return <SiteTag kind="alert" text={t('base2.site.full')} />;
    case 'idle': return <SiteTag kind="idle" glyph={mark.what === 'SHIPYARD' ? 'rocket' : 'flask'} text={t('base2.site.idle')} />;
    case 'job': {
      const left = Math.max(0, (endsAt ?? mark.endsAt) - now);
      return (
        <SiteTag kind="job" progress={mark.totalMs > 0 ? 1 - left / mark.totalMs : 0} time={countdown(timeLeft(left))} soon={left <= SOON_MS} art={mark.ship ? shipArt(mark.ship) : undefined}
          glyph={mark.what === 'UPGRADE' || mark.what === 'CLEAR' ? 'repair' : 'flask'}
          label={t(mark.what === 'UPGRADE' ? 'base2.site.building' : mark.what === 'CLEAR' ? 'base2.site.clearing' : 'base2.site.working')} />
      );
    }
  }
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
    const k = 0.22 + age * 0.6;
    s.position.y = at[1] + k * 0.35 + age * 0.75;
    s.scale.set(k, k, 1);
  });
  return <sprite ref={sprite} position={at} raycast={() => undefined}><spriteMaterial map={texture} color="#a3a8b2" transparent opacity={0.6} depthWrite={false} /></sprite>;
}

const SPARK = '/assets/vfx/library/impact-spark-3x3.webp';
const DONE_S = 0.9;
// Loaded with the base, not at the moment a level is reached: a late texture would miss the moment.
useLoader.preload(THREE.TextureLoader, SPARK);

/** The dust off the plate's corners the camera sees (the back is behind the building anyway), once. */
const WAYS = [[1, 1], [1, -1], [-1, 1], [1, 0], [0, 1]] as const;
function Dust({ wx, wz, size, since }: { wx: number; wz: number; size: number; since: number }) {
  const smoke = useLoader(THREE.TextureLoader, SMOKE);
  const dust = useRef<THREE.Sprite[]>([]);
  const texture = useMemo(() => sheetOf(smoke, 8), [smoke]);
  useLayoutEffect(() => () => { texture.dispose(); }, [texture]);
  useFrame(() => {
    const age = (performance.now() - since) / 1000 / DONE_S;
    // The sheet's first frames are a tight core: the dust starts already rolling.
    const f = Math.min(FRAMES - 1, 14 + Math.floor(age * (FRAMES - 14)));
    texture.offset.set((f % 8) / 8, 1 - (Math.floor(f / 8) + 1) / 8);
    dust.current.forEach((s, i) => {
      const [dx, dz] = WAYS[i] ?? [0, 0];
      const out = size * (0.5 + age * 0.3);
      s.visible = age < 1;
      s.position.set(dx * out, 0.25 + age * 0.45, dz * out);
      const k = size * (0.55 + age * 0.5);
      s.scale.set(k, k * 0.65, 1);
      s.material.opacity = (1 - age) ** 1.3;
    });
  });
  return (
    <group position={[wx, 0, wz]}>
      {WAYS.map((_, i) => (
        <sprite key={String(i)} ref={(s) => { if (s) dust.current[i] = s; }} raycast={() => undefined}>
          <spriteMaterial map={texture} color="#e6dccd" transparent depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

const sheetOf = (t: THREE.Texture, n: number): THREE.Texture => { const c = t.clone(); c.repeat.set(1 / n, 1 / n); c.needsUpdate = true; return c; };

/** A level reached: dust rolling off the plate and sparks off the roof, once. */
function Done({ item, since }: { item: SceneItem; since: number }) {
  const spark = useLoader(THREE.TextureLoader, SPARK);
  const sparks = useRef<THREE.Sprite[]>([]);
  const texture = useMemo(() => sheetOf(spark, 3), [spark]);
  useLayoutEffect(() => () => { texture.dispose(); }, [texture]);
  const roof = roofOf(item);
  useFrame(() => {
    const age = (performance.now() - since) / 1000 / DONE_S;
    const g = Math.min(8, Math.floor(age * 2.2 * 9));
    texture.offset.set((g % 3) / 3, 1 - (Math.floor(g / 3) + 1) / 3);
    sparks.current.forEach((s, i) => {
      s.visible = age < 0.45;
      // In front of the roof (towards the camera, +x +z), so the building does not hide its own sparks.
      const front = Math.min(item.w, item.h) * 0.3;
      s.position.set(front + (i - 1) * item.span * 0.22, roof * (0.7 + i * 0.1), front - (i - 1) * item.span * 0.22);
    });
  });
  return (
    <>
      <Dust wx={item.wx} wz={item.wz} size={item.span} since={since} />
      <group position={[item.wx, 0, item.wz]}>
        {[0, 1, 2].map((i) => (
          <sprite key={String(i)} ref={(s) => { if (s) sparks.current[i] = s; }} scale={1.6} renderOrder={5} raycast={() => undefined}>
            <spriteMaterial map={texture} color="#ffe2b0" blending={THREE.AdditiveBlending} transparent depthTest={false} depthWrite={false} toneMapped={false} />
          </sprite>
        ))}
      </group>
    </>
  );
}
