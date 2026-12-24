import { MEYDAN, PULSE, SHELL_RADIUS, TAUNT_RADIUS, WELL } from '@astera/rules/siege2d';
import type { LabRecord } from './fieldAiRecord.js';
import { frameAt } from './fieldAiRecord.js';

/** Two-letter Turkish codes, so every ship reads at a glance on the dev canvas. */
export const SHIP_CODE: Readonly<Record<string, string>> = {
  SWARM: 'Sü', BULWARK: 'Zı', SHIELD: 'Ka', GUARDIAN: 'Mu', HUNTER: 'Av', ASSASSIN: 'Su', REPAIR: 'Ta',
  VORTEX: 'Gi', SHREDDER: 'Aş', EMP: 'EM', BOMBER: 'Bo', LANCER: 'Mı', SNIPER: 'Ni', HOOK: 'Ka', MIRROR: 'Ay', COLOSSUS: 'Ko',
};
const TEAM_COLOUR = { ATTACK: '#38bdf8', DEFENSE: '#fb923c' } as const;

export interface LabOverlay { targets: boolean; ranges: boolean; taunts: boolean; events: boolean }
export interface LabView { scale: number; ox: number; oy: number }

export function labView(width: number, height: number): LabView {
  const scale = Math.min(width / MEYDAN.width, height / MEYDAN.depth);
  return { scale, ox: (width - MEYDAN.width * scale) / 2, oy: (height - MEYDAN.depth * scale) / 2 };
}

/** The ship under a click (field coordinates), or -1. */
export function shipAt(r: LabRecord, tick: number, fx: number, fy: number): number {
  const f = frameAt(r, tick);
  let best = -1, bestD = Infinity;
  f.ships.forEach((u, i) => {
    if (!u.alive) return;
    const d = Math.hypot(u.x - fx, u.y - fy) - r.ships[i]!.radius;
    if (d < 0.8 && d < bestD) { best = i; bestD = d; }
  });
  return best;
}

export function drawLab(ctx: CanvasRenderingContext2D, r: LabRecord, tick: number, selected: number, o: LabOverlay, width: number, height: number): void {
  const v = labView(width, height);
  const X = (x: number): number => v.ox + x * v.scale;
  const Y = (y: number): number => v.oy + y * v.scale;
  const L = (d: number): number => d * v.scale;
  const f = frameAt(r, tick);

  ctx.clearRect(0, 0, width, height);
  // the field: two deploy zones and the neutral strip
  ctx.fillStyle = '#060b18';
  ctx.fillRect(X(0), Y(0), L(MEYDAN.width), L(MEYDAN.depth));
  ctx.fillStyle = 'rgba(251,146,60,0.05)';
  ctx.fillRect(X(0), Y(0), L(MEYDAN.width), L(MEYDAN.deploy));
  ctx.fillStyle = 'rgba(56,189,248,0.05)';
  ctx.fillRect(X(0), Y(MEYDAN.depth - MEYDAN.deploy), L(MEYDAN.width), L(MEYDAN.deploy));
  ctx.strokeStyle = 'rgba(148,163,184,0.12)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= MEYDAN.width; gx += 4) { ctx.beginPath(); ctx.moveTo(X(gx), Y(0)); ctx.lineTo(X(gx), Y(MEYDAN.depth)); ctx.stroke(); }
  for (let gy = 0; gy <= MEYDAN.depth; gy += 4) { ctx.beginPath(); ctx.moveTo(X(0), Y(gy)); ctx.lineTo(X(MEYDAN.width), Y(gy)); ctx.stroke(); }

  // what happened lately: wells linger, the rest flash
  if (o.events) {
    for (let k = 0; k < WELL.ticks && tick - k >= 0; k++) {
      for (const e of frameAt(r, tick - k).events) {
        const fade = 1 - k / (e.kind === 'WELL' ? WELL.ticks : 10);
        if (fade <= 0) continue;
        if (e.kind === 'WELL') ring(ctx, X(e.x), Y(e.y), L(WELL.radius), `rgba(168,85,247,${String(0.5 * fade)})`, 2);
        else if (e.kind === 'PULSE') ring(ctx, X(e.x), Y(e.y), L(PULSE.radius), `rgba(250,204,21,${String(fade)})`, 2);
        else if (e.kind === 'BURST') ring(ctx, X(e.x), Y(e.y), L(SHELL_RADIUS), `rgba(248,113,113,${String(fade)})`, 2);
        else if (e.kind === 'SHOT' || e.kind === 'HEAL') {
          const a = f.ships[e.by], b = f.ships[e.to];
          if (!a || !b) continue;
          line(ctx, X(a.x), Y(a.y), X(b.x), Y(b.y), e.kind === 'HEAL' ? `rgba(74,222,128,${String(0.6 * fade)})` : `rgba(255,255,255,${String(0.35 * fade)})`, 1);
        } else if (e.kind === 'BLOCK') {
          const b = f.ships[e.to];
          if (b) ring(ctx, X(b.x), Y(b.y), L(r.ships[e.to]!.radius + 0.6), `rgba(125,211,252,${String(fade)})`, 2);
        }
      }
    }
  }

  // intent lines: who each ship is on
  if (o.targets) {
    f.ships.forEach((u, i) => {
      if (!u.alive) return;
      const info = r.ships[i]!;
      const t = u.target >= 0 ? f.ships[u.target] : undefined;
      if (t?.alive) {
        const ally = r.ships[u.target]!.team === info.team;
        const colour = ally ? 'rgba(74,222,128,0.55)' : info.team === 'ATTACK' ? 'rgba(56,189,248,0.28)' : 'rgba(251,146,60,0.28)';
        line(ctx, X(u.x), Y(u.y), X(t.x), Y(t.y), colour, i === selected ? 2.5 : 1);
      }
      const w = u.ward >= 0 ? f.ships[u.ward] : undefined;
      if (w?.alive) {
        ctx.setLineDash([4, 4]);
        line(ctx, X(u.x), Y(u.y), X(w.x), Y(w.y), 'rgba(96,165,250,0.8)', 1.5);
        ctx.setLineDash([]);
      }
    });
  }

  // ships
  f.ships.forEach((u, i) => {
    if (!u.alive) return;
    const info = r.ships[i]!;
    const cx = X(u.x), cy = Y(u.y), rad = Math.max(4, L(info.radius));
    if (o.taunts && info.taunts) ring(ctx, cx, cy, L(TAUNT_RADIUS), 'rgba(148,163,184,0.18)', 1);
    if (i === selected && o.ranges) {
      ring(ctx, cx, cy, L(info.range + info.radius), 'rgba(255,255,255,0.35)', 1);
      if (info.near > 0) ring(ctx, cx, cy, L(info.near + info.radius), 'rgba(255,255,255,0.18)', 1);
    }
    // a Guardian's dome (G3): a full circle at its reach, as strong as what is left
    if (info.dome > 0 && u.barrier > 0) ring(ctx, cx, cy, L(info.dome), `rgba(125,211,252,${String(0.2 + 0.5 * (u.barrier / info.barrierMax))})`, 2);
    // barrier: a 190° arc round the true nose
    else if (info.barrierMax > 0 && u.barrier > 0) {
      ctx.strokeStyle = `rgba(125,211,252,${String(0.3 + 0.6 * (u.barrier / info.barrierMax))})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, rad + 5, u.face - (95 * Math.PI) / 180, u.face + (95 * Math.PI) / 180);
      ctx.stroke();
    }
    const colour = TEAM_COLOUR[info.team];
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(u.face);
    ctx.globalAlpha = u.stealth > 0 ? 0.35 : 1;
    ctx.fillStyle = u.jammed > 0 ? '#facc15' : colour;
    ctx.beginPath();
    ctx.moveTo(rad * 1.25, 0);
    ctx.lineTo(-rad * 0.8, rad * 0.75);
    ctx.lineTo(-rad * 0.45, 0);
    ctx.lineTo(-rad * 0.8, -rad * 0.75);
    ctx.closePath();
    ctx.fill();
    if (i === selected) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.restore();
    // hit points
    const share = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = 'rgba(15,23,42,0.9)';
    ctx.fillRect(cx - rad, cy - rad - 7, rad * 2, 3);
    ctx.fillStyle = share > 0.5 ? '#4ade80' : share > 0.25 ? '#facc15' : '#f87171';
    ctx.fillRect(cx - rad, cy - rad - 7, rad * 2 * share, 3);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(SHIP_CODE[info.ship] ?? info.ship.slice(0, 2), cx, cy + rad + 11);
  });
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, width: number): void {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  ctx.stroke();
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, colour: string, width: number): void {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
