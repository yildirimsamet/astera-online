import { Html } from '@react-three/drei';
import { useFrame, useLoader } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import * as THREE from 'three';
import type { StoredResource } from '@astera/rules/base2d';
import { SiteTag } from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import { full } from '../lib/format.js';
import { phaseOf, type SceneItem } from './baseView.js';
import { shipArt } from './kitModels.js';
import type { Machine } from './machines.js';
import { roofOf } from './spriteModel.js';
import type { SiteMark } from './siteModel.js';
import type { Raised } from './useRaised.js';

/**
 * THE BASE AT A GLANCE (docs/v2-ux-karsilastirma-2026-12-03.md; owner 2026-12-03): over each roof the one
 * mark that matters there (`siteModel`), scaled with the camera. VFX brief: a refinery at work vents its
 * furnace (Space Combat Kit smoke `sck-smoke-8x8`); it stops when the refinery is full or being raised.
 */
const SMOKE = '/assets/vfx/library/sck-smoke-8x8.webp';
const FRAMES = 64;
const NAMES = { ALLOY: 'alloy', CRYSTAL: 'crystal', DEUTERIUM: 'deuterium' } as const satisfies Record<StoredResource, string>;
/** A job's last stretch. */
const SOON_MS = 10_000;
/** drei's box sits beside the tag it holds (the tag is moved up and left of it): it must let taps through. */
const UNTOUCHED = { pointerEvents: 'none' } as const;

export interface TitleMark { item: SceneItem; name: string; level: string | null }

export function MachineLayer({ machines, marks, raised, ready, title, items, now, onCollect }: {
  machines: readonly Machine[];
  marks: ReadonlyMap<string, SiteMark>;
  /** Just reached a new level: its name stands over the roof for a moment. */
  raised: readonly Raised[];
  /** What can be raised now and is worth it: an arrow. */
  ready: ReadonlySet<string>;
  /** The chosen thing's name, over its roof. */
  title: TitleMark | null;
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
        return item && m.type === 'ALLOY_REFINERY' && m.state === 'RUNNING'
          ? <Puff key={m.id} at={[item.wx, roofOf(item) * 0.86, item.wz]} phase={phaseOf(item)} /> : null;
      })}
      {items.map((item) => {
        const up = raised.find((r) => r.id === item.id);
        const mark = marks.get(item.id);
        const named = title?.item.id === item.id ? title : null;
        if (!up && !mark && !named && !ready.has(item.id)) return null;
        return (
          <Html key={item.id} pointerEvents="none" style={UNTOUCHED} position={[item.wx, roofOf(item), item.wz]} zIndexRange={named ? [4, 3] : up ? [3, 2] : [1, 0]}>
            <div className={`v2-tag${up ? ' v2-tag--raised' : ''}`}>
              {up ? <SiteTag kind="note" text={t('base2.site.raised', { level: up.level })} />
                : (
                  <>
                    {named && <SiteTag kind="title" name={named.name} level={named.level ?? undefined} />}
                    {mark ? <Mark mark={mark} now={now} onCollect={(box) => { onCollect(item.id, box); }} />
                      : !named && ready.has(item.id) && <SiteTag kind="up" label={t('base2.site.ready')} />}
                  </>
                )}
            </div>
          </Html>
        );
      })}
    </>
  );
}

function Mark({ mark, now, onCollect }: { mark: SiteMark; now: number; onCollect: (from: DOMRect) => void }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  switch (mark.kind) {
    case 'collect':
      return (
        <div ref={box}>
          <SiteTag kind="collect" resource={NAMES[mark.resource]} fill={mark.fill} full={mark.full ? t('base2.site.full') : undefined}
            label={t('base2.site.collect', { amount: full(mark.amount), resource: t(`vocabulary.resource.${NAMES[mark.resource]}`) })}
            onPress={() => { if (box.current) onCollect(box.current.getBoundingClientRect()); }} />
        </div>
      );
    case 'blocked': return <SiteTag kind="blocked" resource={NAMES[mark.resource]} text={t('base2.site.storageFull')} />;
    case 'full': return <SiteTag kind="alert" text={t('base2.site.full')} />;
    case 'idle': return <SiteTag kind="idle" glyph={mark.what === 'SHIPYARD' ? 'rocket' : 'flask'} text={t('base2.site.idle')} />;
    case 'job': {
      const left = Math.max(0, mark.endsAt - now);
      return (
        <SiteTag kind="job" progress={mark.totalMs > 0 ? 1 - left / mark.totalMs : 0} time={countdown(left)} soon={left <= SOON_MS} art={mark.ship ? shipArt(mark.ship) : undefined}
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
    s.position.y = at[1] + age * 0.9;
    const k = 0.6 + age * 0.8;
    s.scale.set(k, k, 1);
  });
  return <sprite ref={sprite} position={at} raycast={() => undefined}><spriteMaterial map={texture} color="#5b6068" transparent opacity={0.7} depthWrite={false} /></sprite>;
}
