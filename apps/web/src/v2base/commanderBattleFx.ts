import type { CommanderHull } from '@astera/rules/base2d';
import { fieldToWorld, type BattleState } from '@astera/rules/siege2d';
import { mote, SHIP_H, type Held, type Mote } from './siegeFx.js';
import type { SiegeMoment, UnitSprite } from './siegeView.js';

/**
 * COMMANDER SHIP BATTLE VFX & EVENT WATCHER (owner 2026-12-28).
 *
 * Pure visual projection on top of the deterministic battle engine (zero engine-hash impact):
 * - Detects active ability casts (`activesUsed` increment) and Hisar Shock Body triggers (`hisarShockCd` jump)
 *   across both Meydan (`FIELD`) and Kuşatma (`SIEGE`) phases, including 2×/4× replays.
 * - Generates crisp, hard-edged sci-fi combat effects (`CLAUDE.md` §4: zero soft circular halos):
 *     1. Akıncı — Hücum Yaylımı: 4 staggered curved micro-missiles + muzzle spikes + backstep exhaust blast.
 *     2. Hisar — Kalkan Duvarı: expanding segmented ice-blue lock-in wave + hex emitter plates (paired with 3D hex wall).
 *     3. Hisar — Şok Gövdesi: kinetic shockwave ring + radial metallic shards + deck dust kick-up.
 *     4. Kılavuz — Bozucu Dalga: high-contrast violet-teal EMP shockwave + jagged radial lightning arcs.
 */

type At = readonly [number, number, number];

const HERO_COLOR: Readonly<Record<CommanderHull, string>> = {
  AKINCI: '#ffae42',
  HISAR: '#52c8ff',
  KILAVUZ: '#b48cff',
};

interface Tracked {
  actives: number;
  shockCd: number;
}

/** Tracks Commander runtime transitions frame-to-frame without mutating the battle engine. */
export class CommanderFxWatcher {
  private battle: object | null = null;
  private fieldSeen = new Map<string, Tracked>();
  private siegeSeen = new Map<string, Tracked>();

  observe(b: BattleState): SiegeMoment[] {
    if (this.battle !== b) {
      this.battle = b;
      this.fieldSeen.clear();
      this.siegeSeen.clear();
    }
    const out: SiegeMoment[] = [];
    if (b.phase !== 'SIEGE') {
      const runtime = b.field.commanderRuntime;
      const commanders = runtime ? [runtime.ATTACK, runtime.DEFENSE].filter((x): x is NonNullable<typeof x> => x !== undefined) : [];
      for (const rt of commanders) {
        const key = `${rt.team}:${String(rt.shipIdx)}`;
        const prev = this.fieldSeen.get(key);
        const ship = b.field.ships[rt.shipIdx];
        if (prev && ship?.alive) {
          const at = fieldToWorld(b.side, ship.x, ship.y);
          if (rt.activesUsed > prev.actives) {
            const foes = b.field.ships
              .filter((f) => f.alive && f.team !== rt.team)
              .map((f) => ({ p: fieldToWorld(b.side, f.x, f.y), d: Math.hypot(f.x - ship.x, f.y - ship.y) }))
              .sort((a, c) => a.d - c.d);
            const primary = foes[0]?.p ?? fieldToWorld(b.side, ship.x + Math.cos(ship.face) * 7, ship.y + Math.sin(ship.face) * 7);
            const through = foes.slice(0, 4).map((f, i) => ({ x: f.p.x, y: f.p.y, delay: 0.05 * i }));
            out.push({
              kind: 'HERO_ACTIVE',
              by: rt.hull,
              from: ship.idx,
              commander: true,
              foe: rt.team === 'DEFENSE',
              reach: rt.hull === 'KILAVUZ' ? 7.5 : rt.hull === 'HISAR' ? 5.5 : 8.8,
              x0: at.x,
              y0: at.y,
              x1: primary.x,
              y1: primary.y,
              ...(through.length > 0 ? { through } : {}),
            });
          }
          if (rt.hisarShockCd > prev.shockCd) {
            out.push({
              kind: 'HERO_SHOCK',
              by: 'HISAR',
              from: ship.idx,
              commander: true,
              foe: rt.team === 'DEFENSE',
              reach: 6.2,
              x0: at.x,
              y0: at.y,
              x1: at.x,
              y1: at.y,
            });
          }
        }
        this.fieldSeen.set(key, { actives: rt.activesUsed, shockCd: rt.hisarShockCd });
      }
      return out;
    }

    const siegeRt = b.siege.commanderRuntime;
    const siegeCommanders = siegeRt ? [siegeRt] : [];
    for (const rt of siegeCommanders) {
      const key = `S:${String(rt.unitIdx)}`;
      const prev = this.siegeSeen.get(key);
      const unit = b.siege.units[rt.unitIdx];
      if (prev && unit?.alive) {
        if (rt.activesUsed > prev.actives) {
          const targets = b.siege.buildings
            .filter((bl) => bl.alive && bl.revealed)
            .map((bl) => ({ x: bl.cx, y: bl.cy, d: Math.hypot(bl.cx - unit.x, bl.cy - unit.y) }))
            .sort((a, c) => a.d - c.d);
          const primary = targets[0] ?? { x: unit.x + Math.cos(unit.face) * 6, y: unit.y + Math.sin(unit.face) * 6 };
          const through = targets.slice(0, 4).map((tg, i) => ({ x: tg.x, y: tg.y, delay: 0.05 * i }));
          out.push({
            kind: 'HERO_ACTIVE',
            by: rt.hull,
            from: unit.idx,
            commander: true,
            foe: unit.team === 'DEFENSE',
            reach: rt.hull === 'KILAVUZ' ? 7.5 : rt.hull === 'HISAR' ? 5.5 : 8.8,
            x0: unit.x,
            y0: unit.y,
            x1: primary.x,
            y1: primary.y,
            ...(through.length > 0 ? { through } : {}),
          });
        }
        if (rt.hisarShockCd > prev.shockCd) {
          out.push({
            kind: 'HERO_SHOCK',
            by: 'HISAR',
            from: unit.idx,
            commander: true,
            foe: unit.team === 'DEFENSE',
            reach: 6.2,
            x0: unit.x,
            y0: unit.y,
            x1: unit.x,
            y1: unit.y,
          });
        }
      }
      this.siegeSeen.set(key, { actives: rt.activesUsed, shockCd: rt.hisarShockCd });
    }
    return out;
  }
}

/** Crisp hard-edged active-ability VFX motes for Akıncı, Hisar, and Kılavuz. */
export function heroActiveMotes(m: SiegeMoment, from: At, to: At, turn: number): Mote[] {
  const hull = m.by as CommanderHull | undefined;
  const color = (hull && HERO_COLOR[hull]) ?? '#8fd6ff';
  const [x0, y0, h0] = from;
  const [x1, y1, h1] = to;

  if (hull === 'AKINCI') {
    // Hücum Yaylımı: 4 staggered curved micro-missiles fanned from wing pods + backstep jet vent.
    const hits = m.through && m.through.length > 0 ? m.through : [{ x: x1, y: y1, delay: 0 }];
    const missiles: Mote[] = [];
    for (let k = 0; k < 4; k++) {
      const target = hits[k % hits.length]!;
      const side = (k % 2 === 0 ? -1 : 1) * (0.55 + (k >= 2 ? 0.35 : 0));
      const ang = Math.atan2(target.y - y0, target.x - x0);
      const launch: At = [x0 - Math.sin(ang) * side, y0 + Math.cos(ang) * side, h0 + 0.1];
      const land: At = [target.x + (k - 1.5) * 0.28, target.y + ((k % 2) - 0.5) * 0.28, h1];
      const delay = k * 0.055;
      const flight = 0.24 + k * 0.02;
      missiles.push(
        mote('SPIKES', launch, { color: '#ffe3a3', delay, life: 0.14, size: [0.45, 0.95], turn: ang + k }),
        mote('COMET', launch, {
          to: land, lob: 0.85 + (k % 2) * 0.45, color, delay, life: flight,
          size: [0.42, 0.32], wide: 2.6, reach: 'ALONG', play: false, fade: [0, 0.15],
        }),
        mote('BOOM', land, {
          color: '#ff8a2a', heat: true, cool: true, glow: 0.15, delay: delay + flight,
          life: 0.42, size: [0.95, 1.65], fade: [0, 0.25],
        }),
        mote('SPARK', land, { color: '#fff0c2', delay: delay + flight, life: 0.24, size: [0.7, 1.3], turn: turn + k }),
      );
    }
    return [
      ...missiles,
      mote('WAVE', [x0, y0, 0.12], { ground: true, color, glow: 0.55, life: 0.3, size: [0.8, 3.8], turn, fade: [0, 0.5] }),
      mote('SMOKE', [x0, y0, h0 - 0.2], {
        to: [x0, y0, h0 + 0.4], color: '#58606d', glow: 0, heat: true, life: 0.55, size: [0.7, 1.7], fade: [0.1, 0.5],
      }),
    ];
  }

  if (hull === 'HISAR') {
    // Kalkan Duvarı: hard segmented hex emitter wave + 8 lock-in armor cells snapping around Hisar's bow.
    const reach = m.reach ?? 5.5;
    const plates = Array.from({ length: 8 }, (_, k) => {
      const a = turn + (k / 8) * Math.PI * 2;
      return mote('CELL', [x0 + Math.cos(a) * 0.6, y0 + Math.sin(a) * 0.6, h0], {
        to: [x0 + Math.cos(a) * 2.2, y0 + Math.sin(a) * 2.2, h0 + 0.2],
        color: '#8fe4ff', glow: 0.55, delay: k * 0.015, life: 0.45, size: [0.35, 0.65], turn: a, spin: 1.8, play: false, fade: [0.05, 0.35],
      });
    });
    return [
      mote('RING', [x0, y0, 0.14], { ground: true, color, glow: 0.7, life: 0.42, size: [1.4, reach * 1.9], turn, fade: [0, 0.45] }),
      mote('WAVE', [x0, y0, h0], { color: '#a8ecff', glow: 0.65, life: 0.36, size: [1.2, 4.4], turn, fade: [0, 0.5] }),
      mote('SPIKES', [x0, y0, h0 + 0.1], { color: '#e6f9ff', life: 0.18, size: [1.2, 2.5], turn, fade: [0, 0.45] }),
      ...plates,
    ];
  }

  // KILAVUZ — Bozucu Dalga: crisp tactical violet-teal EMP shockwave + jagged radial lightning bolts.
  const reach = m.reach ?? 7.5;
  const bolts = Array.from({ length: 6 }, (_, k) => {
    const a = turn + (k / 6) * Math.PI * 2;
    const end: At = [x0 + Math.cos(a) * reach * 0.85, y0 + Math.sin(a) * reach * 0.85, h0 * 0.7];
    return mote('ELECTRIC', [x0, y0, h0], {
      to: end, color: k % 2 === 0 ? '#c89eff' : '#78f0d8', delay: k * 0.02, life: 0.34, size: [0.95, 0.95], reach: 'BEAM', fade: [0, 0.45],
    });
  });
  const targetArcs = (m.through ?? []).slice(0, 4).map((tg, k) =>
    mote('ARC', [tg.x, tg.y, h1 + 0.1], {
      color: '#d8beff', delay: 0.06 + k * 0.03, life: 0.55, size: [2.2, 2.4], turn: turn + k * 1.1, fade: [0.05, 0.35],
    }),
  );
  return [
    mote('WAVE', [x0, y0, 0.12], { ground: true, color, glow: 0.65, life: 0.48, size: [1.2, reach * 2], turn, fade: [0, 0.45] }),
    mote('RING', [x0, y0, 0.14], { ground: true, color: '#78f0d8', glow: 0.7, delay: 0.04, life: 0.44, size: [1.0, reach * 1.9], turn: turn + 0.5, fade: [0, 0.45] }),
    mote('SPIKES', [x0, y0, h0 + 0.15], { color: '#f0e6ff', life: 0.2, size: [1.4, 3.0], turn, fade: [0, 0.4] }),
    ...bolts,
    ...targetArcs,
  ];
}

/** Hisar passive Shock Body kinetic knockback wave (every 5 close hits). */
export function heroShockMotes(m: SiegeMoment, from: At, turn: number): Mote[] {
  const [x0, y0, h0] = from;
  const reach = m.reach ?? 6.2;
  const shards = Array.from({ length: 8 }, (_, k) => {
    const a = turn + (k / 8) * Math.PI * 2;
    return mote('SPARK', [x0 + Math.cos(a) * 0.9, y0 + Math.sin(a) * 0.9, h0], {
      to: [x0 + Math.cos(a) * (reach * 0.82), y0 + Math.sin(a) * (reach * 0.82), h0 - 0.3],
      color: '#a8e6ff', glow: 0.65, life: 0.32, size: [0.5, 0.25], turn: a, fade: [0, 0.45],
    });
  });
  return [
    mote('WAVE', [x0, y0, 0.14], { ground: true, color: '#6fd8ff', glow: 0.65, life: 0.34, size: [1.0, reach * 1.85], turn, fade: [0, 0.45] }),
    mote('RING', [x0, y0, h0 - 0.1], { color: '#dff6ff', glow: 0.6, life: 0.28, size: [1.0, reach * 1.3], turn, fade: [0, 0.5] }),
    ...shards,
  ];
}

/** Crisp active-state hull overlays while a Commander's ability window is running (zero soft halos). */
export function commanderAuraMotes(units: readonly UnitSprite[], battle: BattleState | null, now: number): Held[] {
  if (!battle) return [];
  const out: Held[] = [];
  const byIdx = new Map<number, UnitSprite>();
  for (const u of units) if (u.commander) byIdx.set(u.idx, u);
  if (byIdx.size === 0) return [];

  if (battle.phase !== 'SIEGE') {
    const runtime = battle.field.commanderRuntime;
    const commanders = runtime ? [runtime.ATTACK, runtime.DEFENSE].filter((x): x is NonNullable<typeof x> => x !== undefined) : [];
    for (const rt of commanders) {
      const u = byIdx.get(rt.shipIdx);
      if (!u || u.faded) continue;
      const h = u.h ?? SHIP_H;
      if (rt.hull === 'HISAR' && rt.activeLeft > 0) {
        out.push({
          mote: mote('COUPLER', [u.x, u.y, 0.09], {
            ground: true, color: '#52c8ff', glow: 0.4, life: 1.0, size: [4.2, 4.2], turn: now * 0.9, play: false, fade: [0.1, 0.1],
          }),
          age: (now % 1),
        });
      } else if (rt.hull === 'AKINCI' && rt.akinciHold > 0) {
        out.push({
          mote: mote('SPARK', [u.x, u.y, h + 0.15], {
            color: '#ffae42', glow: 0.7, life: 0.3, size: [0.7, 1.1], turn: now * 4, fade: [0, 0.4],
          }),
          age: now % 0.3,
        });
      }
    }
    return out;
  }

  const siegeRt = battle.siege.commanderRuntime;
  if (siegeRt) {
    const u = byIdx.get(siegeRt.unitIdx);
    if (u && !u.faded && siegeRt.hull === 'HISAR' && siegeRt.activeLeft > 0) {
      out.push({
        mote: mote('COUPLER', [u.x, u.y, 0.09], {
          ground: true, color: '#52c8ff', glow: 0.4, life: 1.0, size: [4.2, 4.2], turn: now * 0.9, play: false, fade: [0.1, 0.1],
        }),
        age: (now % 1),
      });
    }
  }
  return out;
}
