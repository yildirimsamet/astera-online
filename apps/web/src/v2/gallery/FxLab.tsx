import { Canvas, useFrame } from '@react-three/fiber';
import { Suspense, useRef } from 'react';
import { GRID } from '@astera/rules/base2d';
import { SiegeFx, type FxHandle } from '../../v2base/SiegeFx.js';
import { SHIP_H, motesOf, ruinMotes, tetherMotes, type Held, type Mote } from '../../v2base/siegeFx.js';
import type { SiegeMoment } from '../../v2base/siegeView.js';
import { LAB } from '../../v2base/labLook.js';

const HALF = GRID.size / 2;
const GAP = 3.4;
const LOOP_S = 2.4;


/** A ship lost over the middle of the lab, as the battle draws it. */
const loss = (x: number): Mote[] => {
  const m: SiegeMoment = { kind: 'LOSS', by: 'SHIELD', from: 0, x0: x, y0: HALF, x1: x, y1: HALF };
  return motesOf(m, () => ({ x, y: HALF, h: SHIP_H, yaw: 0, width: 1.2 }));
};

/** Each column swaps the fireball of a lost ship for one candidate (`?view=fx-lab`). */
const COLUMNS: { label: string; swap: (m: Mote) => Mote[] }[] = [
  { label: 'before', swap: (m) => (m.art === 'BOOM' ? [] : [m.art === 'DEATH' ? { ...m, cool: false, life: 1.7 } : m]) },
  { label: 'now', swap: (m) => [m] },
];

const GROUND = 0.08;
const puffs = (x: number, size: number, color: string, flat: boolean): Mote[] => Array.from({ length: 6 }, (_, k) => {
  const a = k * 1.047 + 0.3;
  const far = size * 0.45;
  return {
    art: 'SMOKE', from: [x, HALF, GROUND + 0.05], to: [x + Math.cos(a) * far, HALF + Math.sin(a) * far, GROUND + (flat ? 0.05 : 0.5)], lob: 0, delay: k * 0.015,
    life: 0.75, size: [size * 0.25, size * 0.5], wide: 1, reach: 'FACE', turn: a, spin: 0.6, ground: flat, color, glow: 0, heat: true, cool: false, play: true, fade: [0.05, 0.6],
  };
});
const flat = (art: Mote['art'], x: number, size: number, color: string): Mote => ({
  art, from: [x, HALF, GROUND], to: [x, HALF, GROUND], lob: 0, delay: 0, life: 0.5, size: [size * 0.6, size], wide: 1, reach: 'FACE', turn: 0.4, spin: 0, ground: true,
  color, glow: 0.12, heat: false, cool: false, play: true, fade: [0.05, 0.5],
});
/** `?show=dust`: a wreck's dust where it hits the floor, one candidate a column. */
const DUSTS: { label: string; at: (x: number) => Mote[] }[] = [
  { label: 'DUST ring', at: (x) => [flat('DUST', x, 2.4, LAB.dust)] },
  { label: 'RING spikes', at: (x) => [flat('RING', x, 2.4, LAB.spikes)] },
  { label: 'puffs', at: (x) => puffs(x, 2.4, LAB.smoke, false) },
  { label: 'puffs+RING', at: (x) => [...puffs(x, 2.4, LAB.smoke, false), { ...flat('RING', x, 1.8, LAB.ember), life: 0.25 }] },
];
/** `?show=ruin`: a fallen building's fire with its embers swapped, one candidate a column. */
const EMBERS: { label: string; art: Mote['art'] }[] = [{ label: 'FLAME', art: 'FLAME' }, { label: 'SPARK', art: 'SPARK' }, { label: 'TONGUE', art: 'TONGUE' }, { label: 'none', art: 'FLAME' }];
const ruins = (now: number): Held[] => EMBERS.flatMap((e, i) => ruinMotes([{ id: e.label, type: 'ALLOY_REFINERY', cx: HALF + (i - 1.5) * GAP, cy: HALF, w: 3, h: 3, alive: false }], now)
  .filter((h) => e.label !== 'none' || h.mote.art === 'SMOKE')
  .map((h) => (h.mote.art === 'FLAME' ? { ...h, mote: { ...h.mote, art: e.art } } : h)));
/** `?show=tether`: a mending link, one candidate beam a column, renewed every 0.7 s like a Repair ship's mends. */
const LINKS: { label: string; art: Mote['art'] }[] = [{ label: 'TWIST', art: 'TWIST' }, { label: 'PLASMA', art: 'PLASMA' }, { label: 'RAIL', art: 'RAIL' }, { label: 'LINE', art: 'LINE' }];
const links = (now: number): Held[] => LINKS.flatMap((l, i) => {
  const x = HALF + (i - 1.5) * GAP;
  const sway = Math.sin(now * 1.3 + i) * 0.4;
  return tetherMotes([{ from: { x: x - 0.6, y: HALF + 1.6, h: SHIP_H, yaw: Math.PI / 2, width: 1.3 }, to: { x: x + 0.5 + sway, y: HALF - 1.4, h: SHIP_H + 0.6, yaw: 0, width: 1.2 }, since: now % 0.7 }])
    .map((h) => ({ ...h, mote: { ...h.mote, art: l.art } }));
});
/** `?show=bomb`: a Bomber's fire bomb and the mark where it falls, one candidate a column (owner 2026-12-15: fire, orange/red). */
const BOMB_FIRE = '#ff7a2a', BOMB_MARK = '#ff4a26';
const BOMBS: { label: string; body: Mote['art']; mark: Mote['art'] }[] = [
  { label: 'COMET+DASHES', body: 'COMET', mark: 'DASHES' }, { label: 'FLAME+DASHES', body: 'FLAME', mark: 'DASHES' },
  { label: 'FLAME+RING', body: 'FLAME', mark: 'RING' }, { label: 'TONGUE+SCORCH', body: 'TONGUE', mark: 'SCORCH' },
];
const bombOf = (b: (typeof BOMBS)[number], x: number): Mote[] => motesOf({ kind: 'BLOW', by: 'BOMBER', from: 0, x0: x - 3, y0: HALF + 3, x1: x, y1: HALF - 1, flight: 1.2 }, () => undefined)
  .map((m) => (m.art === 'COMET' ? { ...m, art: b.body, color: BOMB_FIRE } : m.art === 'DASHES' ? { ...m, art: b.mark, color: BOMB_MARK } : m));
/** `?show=breath`: a Sniper's rail beside the dragon skin's fire (owner 2026-12-16: "ışın değil alev"). */
const breathOf = (fire: boolean, x: number): Mote[] => motesOf({ kind: 'BLOW', by: 'SNIPER', from: 0, to: 1, x0: x - 2, y0: HALF + 4, x1: x, y1: HALF - 2, flight: 0.3 },
  (idx) => (idx === 0 ? { x: x - 2, y: HALF + 4, h: SHIP_H, yaw: Math.atan2(-2, 6), width: 1.6, ...(fire ? { fire: true } : {}) } : { x, y: HALF - 2, h: SHIP_H, yaw: 0, width: 1.6 }));
const show = new URLSearchParams(window.location.search).get('show');
const SHOW = show === 'tether' ? LINKS.map((l) => ({ label: l.label, spawn: (): Mote[] => [] }))
  : show === 'ruin' ? EMBERS.map((e) => ({ label: e.label, spawn: (): Mote[] => [] }))
  : show === 'breath' ? [false, true].map((fire) => ({ label: fire ? 'dragon fire' : 'rail', spawn: (x: number) => breathOf(fire, x) }))
  : show === 'bomb' ? BOMBS.map((b) => ({ label: b.label, spawn: (x: number) => bombOf(b, x) }))
  : show === 'dust' ? DUSTS.map((d) => ({ label: d.label, spawn: d.at }))
  : COLUMNS.map((c) => ({ label: c.label, spawn: (x: number) => loss(x).flatMap(c.swap) }));

function Loop() {
  const fx = useRef<FxHandle>(null);
  const clock = useRef(LOOP_S);
  useFrame((_, dt) => {
    const s = Math.min(dt, 0.05) * (Number(new URLSearchParams(window.location.search).get('speed')) || 1);
    clock.current += s;
    if (clock.current >= LOOP_S) {
      clock.current = 0;
      SHOW.forEach((c, i) => { fx.current?.spawn(c.spawn(HALF + (i - (SHOW.length - 1) / 2) * GAP)); });
    }
    fx.current?.step(s, show === 'ruin' ? ruins(performance.now() / 1000) : show === 'tether' ? links(performance.now() / 1000) : undefined);
  });
  return <SiegeFx ref={fx} />;
}

/**
 * THE FX LAB (`v2-gallery.html?view=fx-lab`; review 2026-12-15 C2): a lost ship's blast, once per column with a different
 * fireball, side by side over a battle-dark floor at the battle's scale, looping. `speed=0.25` slows it down.
 * Development only; nothing here is imported by the game.
 */
export function FxLab() {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'var(--color-v2-deep)' }}>
      <Canvas orthographic dpr={[1, 2]} camera={{ position: [0, 30, 12], zoom: 46, near: 0.1, far: 200 }} onCreated={({ camera }) => { camera.lookAt(0, 0, 0); }}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[60, 60]} />
          <meshBasicMaterial color={LAB.floor} />
        </mesh>
        <gridHelper args={[60, 30, LAB.grid, LAB.gridFine]} position={[0, 0.01, 0]} />
        <Suspense fallback={null}><Loop /></Suspense>
      </Canvas>
      <div style={{ position: 'absolute', top: 8, left: 0, right: 0, display: 'flex', justifyContent: 'space-around', color: 'var(--color-v2-ink-2)', font: '600 10px/1.2 monospace' }}>
        {SHOW.map((c) => <span key={c.label}>{c.label}</span>)}
      </div>
    </div>
  );
}
