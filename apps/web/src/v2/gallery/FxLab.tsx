import { Canvas, useFrame } from '@react-three/fiber';
import { Suspense, useRef } from 'react';
import { GRID } from '@astera/rules/base2d';
import { commanderFallMotes, edgeMotes, heroActiveMotes, heroShockMotes } from '../../v2base/commanderBattleFx.js';
import { SiegeFx, type FxHandle } from '../../v2base/SiegeFx.js';
import { LINK_ART, SHIP_H, TEAR_ART, WELL_S, cableMotes, chargeMotes, mendMotes, motesOf, ruinMotes, statusMotes, wellMotes, type Held, type Mote } from '../../v2base/siegeFx.js';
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
/** `?show=mend` (savaş okunabilirliği R2): a mend's flow, one candidate packet a column, a mend every 0.9 s like a Repair ship's. */
const PACKETS: { label: string; art: Mote['art'] }[] = [{ label: 'STREAK', art: 'STREAK' }, { label: 'PLUS', art: 'PLUS' }, { label: 'BOLT', art: 'BOLT' }, { label: 'DASHES', art: 'DASHES' }];
const mendOf = (art: Mote['art'], x: number): Mote[] => motesOf({ kind: 'HEAL', by: 'REPAIR', from: 0, to: 1, x0: x - 0.6, y0: HALF + 2.4, x1: x + 0.5, y1: HALF - 1.4 },
  (idx) => (idx === 0 ? { x: x - 0.6, y: HALF + 2.4, h: SHIP_H, yaw: Math.PI, width: 1.3 } : { x: x + 0.5, y: HALF - 1.4, h: SHIP_H, yaw: 0, width: 1.2 }))
  .map((m) => (m.reach === 'ALONG' ? { ...m, art } : m));
/** `?show=bomb`: a Bomber's fire bomb and the mark where it falls, one candidate a column (owner 2026-12-15: fire, orange/red). */
const BOMB_FIRE = LAB.bombFire, BOMB_MARK = LAB.bombMark;
const BOMBS: { label: string; body: Mote['art']; mark: Mote['art'] }[] = [
  { label: 'COMET+DASHES', body: 'COMET', mark: 'DASHES' }, { label: 'FLAME+DASHES', body: 'FLAME', mark: 'DASHES' },
  { label: 'FLAME+RING', body: 'FLAME', mark: 'RING' }, { label: 'TONGUE+SCORCH', body: 'TONGUE', mark: 'SCORCH' },
];
const bombOf = (b: (typeof BOMBS)[number], x: number): Mote[] => motesOf({ kind: 'BLOW', by: 'BOMBER', from: 0, x0: x - 3, y0: HALF + 3, x1: x, y1: HALF - 1, flight: 1.2 }, () => undefined)
  .map((m) => (m.art === 'COMET' ? { ...m, art: b.body, color: BOMB_FIRE } : m.art === 'DASHES' ? { ...m, art: b.mark, color: BOMB_MARK } : m));
/** `?show=breath`: a Sniper's rail beside the dragon skin's fire (owner 2026-12-16: "ışın değil alev"). */
const breathOf = (fire: boolean, x: number): Mote[] => motesOf({ kind: 'BLOW', by: 'SNIPER', from: 0, to: 1, x0: x - 2, y0: HALF + 4, x1: x, y1: HALF - 2, flight: 0.3 },
  (idx) => (idx === 0 ? { x: x - 2, y: HALF + 4, h: SHIP_H, yaw: Math.atan2(-2, 6), width: 1.6, ...(fire ? { fire: true } : {}) } : { x, y: HALF - 2, h: SHIP_H, yaw: 0, width: 1.6 }));
/**
 * `?show=impact` (savaş okunabilirliği R1, R6): one shot, one outcome — a round flies up the column and lands as the
 * engine tells it: a light and a heavy hull hit, a glancing round, a round a barrier stops, a Bulwark's cleave.
 */
const FLIGHT = 0.35;
const later = (motes: Mote[], by: number): Mote[] => motes.map((m) => ({ ...m, delay: m.delay + by }));
const fired = (by: SiegeMoment['by'], x: number, over: Partial<SiegeMoment> = {}): Mote[] =>
  motesOf({ kind: 'BLOW', by, from: 0, to: 1, x0: x, y0: HALF + 5, x1: x, y1: HALF, flight: FLIGHT, hurtApart: true, ...over }, () => undefined);
const landed = (kind: 'HIT' | 'DEFLECT', by: SiegeMoment['by'], x: number, over: Partial<SiegeMoment>): Mote[] =>
  later(motesOf({ kind, by, from: 0, to: 1, x0: x, y0: HALF + 5, x1: x, y1: HALF, amount: 10, ...over }, () => undefined), FLIGHT);
const IMPACTS: { label: string; at: (x: number) => Mote[] }[] = [
  { label: 'hit light (Swarm)', at: (x) => [...fired('SWARM', x), ...landed('HIT', 'SWARM', x, { weight: 0.03 })] },
  { label: 'hit heavy (Hunter)', at: (x) => [...fired('HUNTER', x), ...landed('HIT', 'HUNTER', x, { weight: 0.2 })] },
  { label: 'glance 30%', at: (x) => [...fired('SWARM', x), ...landed('DEFLECT', 'SWARM', x, { weight: 0.03, share: 0.3 })] },
  { label: 'blocked', at: (x) => [...fired('HUNTER', x, { blocked: true }), ...motesOf({ kind: 'GUARD', by: 'SHIELD', from: 0, to: 1, x0: x, y0: HALF + 5, x1: x, y1: HALF, flight: FLIGHT }, () => undefined)] },
  { label: 'cleave', at: (x) => [...fired('BULWARK', x), ...landed('HIT', 'BULWARK', x, { weight: 0.08, sweep: [{ idx: 2, x: x + 1.3, y: HALF - 0.6 }, { idx: 3, x: x - 1.2, y: HALF - 0.9 }] })] },
];
/** `?show=well` (savaş okunabilirliği R5): a Vortex well on the deck, one candidate art a column; `?show=state`: torn armour's seams and a first strike. */
const WELLS: Mote['art'][] = ['VORTEX', 'TWIRL', 'TWIST', 'WAVE'];
const wells = (now: number): Held[] => WELLS.flatMap((art, i) => wellMotes([{ x: HALF + (i - 1.5) * GAP, y: HALF, radius: 3, left: WELL_S - (now % WELL_S) }])
  .map((h) => ({ ...h, mote: { ...h.mote, art } })));
const STATES = ['torn', 'first strike', 'jammed'] as const;
const states = (now: number): Held[] => statusMotes([
  { idx: 1, ship: 'HUNTER', x: HALF - GAP, y: HALF, h: SHIP_H, health: 1, jammed: false, shredded: true },
  { idx: 3, ship: 'HUNTER', x: HALF + GAP, y: HALF, h: SHIP_H, health: 1, jammed: true },
], now);
/** `?show=tear` (R8): an Assassin's first strike, one candidate cut a column. */
const TEARS: { label: string; art: Mote['art']; size: [number, number] }[] = [
  { label: 'SLASH thin', art: 'SLASH', size: [0.5, 1.8] }, { label: 'BLADE', art: 'BLADE', size: [0.5, 1.8] },
  { label: 'CRESCENT', art: 'CRESCENT', size: [0.6, 1.6] }, { label: 'TEAR', art: 'TEAR', size: [0.5, 1.8] },
];
/** `?show=heal`: the repair field at each rate it heals, on three hulls. Picked over `spiralwhite01` and `fire-flarering`, both soft glows. */
const HEALS = [2, 3, 5] as const;
const heals = (now: number): Held[] => mendMotes(HEALS.map((rate, i) => {
  const x = HALF + (i - 1) * 7;
  return { id: i, x, y: HALF, radius: 2.5, open: now % 6, left: 6 - (now % 6), rate, hulls: [[-1.1, -0.6], [1.1, -0.2], [0, 1.3]].map(([dx = 0, dy = 0], idx) => ({ idx, ship: 'HUNTER' as const, x: x + dx, y: HALF + dy, h: SHIP_H })) };
}), now);
/** `?show=acts` (2026-12-24): what the mid and end game ships and parts do, one a column; `?show=sweep`: a Colossus's charge and beam. */
const pair = (x: number) => (idx: number) => (idx === 0 ? { x: x - 0.4, y: HALF + 3, h: SHIP_H, yaw: Math.PI, width: 1.6 } : { x: x + 0.4, y: HALF - 2.5, h: SHIP_H, yaw: 0, width: 1.6 });
const act = (kind: SiegeMoment['kind'], by: SiegeMoment['by'], over: Partial<SiegeMoment> = {}) => (x: number): Mote[] =>
  motesOf({ kind, by, from: 0, to: 1, x0: x - 0.4, y0: HALF + 3, x1: x + 0.4, y1: HALF - 2.5, flight: 0.4, ...over }, pair(x));
const ACTS: { label: string; at: (x: number) => Mote[] }[] = [
  { label: 'claw out', at: (x) => [...act('BLOW', 'HOOK', { hurtApart: true })(x), ...later(act('HOOKED', 'HOOK')(x), 0.4)] },
  { label: 'sent back', at: act('REFLECT', 'MIRROR') }, { label: 'ricochet', at: act('BOUNCE', 'SNIPER') }, { label: 'plate', at: act('PLATE', 'BULWARK') },
  { label: 'share', at: act('SHARE', 'BULWARK') }, { label: 'leap', at: act('EVADE', 'HUNTER') }, { label: 'avenger', at: act('AVENGE', 'SNIPER') },
  { label: 'well closes', at: (x) => motesOf({ kind: 'CRUSH', by: 'VORTEX', x0: x, y0: HALF, x1: x, y1: HALF }, () => undefined) },
];
/** `?show=cable`: a Hook's cable, one candidate link a column. */
const LINKS: Mote['art'][] = ['CELL', 'STREAK', 'BLADE', 'LINE'];
const cables = (now: number): Held[] => LINKS.flatMap((art, i) => cableMotes([{ by: 0, to: 1, foe: i % 2 === 1 }], pair(HALF + (i - 1.5) * GAP), now)
  .filter((h) => art !== 'LINE' || h.mote.art !== LINK_ART)
  .map((h) => (h.mote.art === LINK_ART ? { ...h, mote: { ...h.mote, art } } : h)));
/** `?show=charge`: the arc a Colossus paints before it sweeps, one candidate mark a column. */
const MARKS: Mote['art'][] = ['PULSE', 'BLADE', 'STREAK', 'TEAR'];
const chargeAt = (x: number, now: number, foe: boolean): Held[] => chargeMotes([{ idx: 0, x, y: HALF + 4, reach: 8, arc: [-Math.PI / 2 - 0.61, -Math.PI / 2 + 0.61], done: Math.min(1, (now % LOOP_S) / 1.6), foe }], now);
const charges = (now: number): Held[] => MARKS.flatMap((art, i) => chargeAt(HALF + (i - 1.5) * GAP * 2.6, now, i % 2 === 0).map((h) => ({ ...h, mote: { ...h.mote, art } })));
const sweepAt = (x: number, foe: boolean): Mote[] => motesOf({ kind: 'SWEEP', by: 'COLOSSUS', from: 0, x0: x, y0: HALF + 4, x1: x, y1: HALF - 4, reach: 8, arc: [-Math.PI / 2 - 0.61, -Math.PI / 2 + 0.61], flight: 0.8, foe }, () => undefined);
/** The beam's candidates, one a column (the second in the foe's colour). */
const BEAMS: Mote['art'][] = ['RAIL', 'PLASMA', 'BOLT'];
const params = new URLSearchParams(window.location.search);
const show = params.get('show');
/** `?show=hero&of=AKINCI|HISAR|KILAVUZ|SHOCK|FALL|EDGE` (phase 14 D2): what a Commander Ship does, the first column as the battle draws it, beside the arts it was picked over. */
const HERO_OF = params.get('of') ?? 'AKINCI';
const heroAt = (x: number): SiegeMoment => ({ kind: 'HERO_ACTIVE', by: HERO_OF, from: 0, x0: x, y0: HALF + 3.4, x1: x, y1: HALF - 3, reach: 3.4, foe: false,
  through: [{ x, y: HALF - 3, delay: 0 }, ...(HERO_OF === 'KILAVUZ' ? [{ x: x + 1.7, y: HALF - 1.6, delay: 0.04 }] : [])] });
const HERO_FROM = (x: number): [number, number, number] => [x, HALF + 3.4, SHIP_H], HERO_TO = (x: number): [number, number, number] => [x, HALF - 3, SHIP_H];
const heroMotes = (x: number): Mote[] => HERO_OF === 'SHOCK' ? heroShockMotes(heroAt(x), [x, HALF, SHIP_H], 0.4)
  : HERO_OF === 'FALL' ? commanderFallMotes(heroAt(x), [x, HALF, SHIP_H], 0.4, 0)
  : HERO_OF === 'EDGE' ? edgeMotes(heroAt(x), HERO_FROM(x), [x, HALF, SHIP_H]) : heroActiveMotes(heroAt(x), HERO_FROM(x), HERO_TO(x), 0.4)
    // Hisar's plates stay where they locked for a second, as the battle holds them.
    .flatMap((m) => (m.art === 'PLATE' && HERO_OF === 'HISAR' ? [m, { ...m, from: m.to, delay: m.delay + m.life, life: 1, size: [m.size[1], m.size[1]] as const }] : [m]));
const HERO_SWAPS: Readonly<Record<string, readonly [Mote['art'], ...Mote['art'][]]>> = {
  AKINCI: ['ROCKET', 'COMET', 'BLADE'], HISAR: ['PLATE', 'HEX', 'CELL'], KILAVUZ: ['CRAWL', 'ARC', 'SPARK'], SHOCK: ['CRACK', 'SCORCH', 'PETALS'], FALL: ['DEATH', 'BOOM', 'FLAME'], EDGE: ['STAR', 'SLASH', 'PETALS'],
};
const HEROES = (HERO_SWAPS[HERO_OF] ?? []).map((art, _, all) => ({ label: art, spawn: (x: number): Mote[] => heroMotes(x).map((m) => (m.art === all[0] ? { ...m, art } : m)) }));
const SHOW = show === 'hero' ? HEROES : show === 'impact' ? IMPACTS.map((c) => ({ label: c.label, spawn: c.at }))
  : show === 'well' ? WELLS.map((art) => ({ label: art, spawn: (): Mote[] => [] }))
  : show === 'state' ? STATES.map((label) => ({ label, spawn: (x: number): Mote[] => (label === 'first strike'
    ? motesOf({ kind: 'HIT', by: 'ASSASSIN', from: 0, to: 1, x0: x, y0: HALF + 4, x1: x, y1: HALF, amount: 73, weight: 0.05, first: true }, () => undefined) : []) }))
  : show === 'tear' ? TEARS.map((t) => ({ label: t.label, spawn: (x: number): Mote[] => motesOf({ kind: 'HIT', by: 'ASSASSIN', from: 0, to: 1, x0: x, y0: HALF + 4, x1: x, y1: HALF, amount: 73, weight: 0.05, first: true }, () => undefined)
    .map((m) => (m.art === TEAR_ART ? { ...m, art: t.art, size: t.size } : m)) }))
  : show === 'acts' ? ACTS.map((c) => ({ label: c.label, spawn: c.at }))
  : show === 'cable' ? LINKS.map((label) => ({ label, spawn: (): Mote[] => [] }))
  : show === 'charge' ? MARKS.map((label) => ({ label, spawn: (): Mote[] => [] }))
  : show === 'sweep' ? BEAMS.map((label, i) => ({ label, spawn: (x: number): Mote[] => sweepAt(HALF + (x - HALF) * 3, i === 1).map((m) => (m.art === 'RAIL' ? { ...m, art: label } : m)) }))
  : show === 'heal' ? HEALS.map((rate) => ({ label: `${String(rate)} %/s`, spawn: (): Mote[] => [] }))
  : show === 'mend' ? PACKETS.map((c) => ({ label: c.label, spawn: (x: number) => mendOf(c.art, x) }))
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
    const now = performance.now() / 1000;
    fx.current?.step(s, show === 'ruin' ? ruins(now) : show === 'well' ? wells(now) : show === 'state' ? states(now) : show === 'heal' ? heals(now) : show === 'cable' ? cables(now) : show === 'charge' ? charges(now) : undefined);
  });
  return <SiegeFx ref={fx} />;
}

/**
 * THE FX LAB (`v2-gallery.html?view=fx-lab`; review 2026-12-15 C2): a lost ship's blast, once per column with a different
 * fireball, side by side over a battle-dark floor at the battle's scale, looping. `speed=0.25` slows it down; `zoom=12`
 * is the battle's opening zoom (px a tile), `top` looks straight down as the battle does.
 * Development only; nothing here is imported by the game.
 */
export function FxLab() {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'var(--color-v2-deep)' }}>
      <Canvas orthographic dpr={[1, 2]} camera={{ position: params.has('top') ? [0, 30, 1] : [0, 30, 12], zoom: Number(params.get('zoom')) || 46, near: 0.1, far: 200 }} onCreated={({ camera }) => { camera.lookAt(0, 0, 0); }}>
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
