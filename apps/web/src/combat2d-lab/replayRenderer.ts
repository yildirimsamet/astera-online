import {
  COMBAT2D_CONSTANTS,
  REPLAY_EVENT_KIND,
  getAegisGeometry,
  type CombatReplayV2,
  type SampledReplayFrame,
  type SampledReplayShip,
  type ShipTypeId,
  type TeamId,
} from '@astera/rules/combat2d';

export interface ReplayCamera {
  zoom: number;
  panX: number;
  panY: number;
}

const SHIP_ACCENT: Record<ShipTypeId, string> = {
  SHIELD: '#38bdf8',
  SNIPER: '#67e8f9',
  ASSASSIN: '#c084fc',
  SWARM: '#facc15',
  BOMBER: '#fb923c',
  REPAIR: '#34d399',
  VORTEX: '#818cf8',
  EMP: '#22d3ee',
  THORN: '#f59e0b',
  HARPOON: '#f43f5e',
  BASTION: '#94a3b8',
};

const TEAM_FILL: Record<TeamId, string> = {
  A: '#1d4ed8',
  B: '#be123c',
};


export interface RenderTransform {
  portrait: boolean;
  scale: number;
  offsetX: number;
  offsetY: number;
  arenaW: number;
  arenaH: number;
  toScreen: (wx: number, wy: number) => { x: number; y: number };
  toAngle: (wa: number) => number;
}

/**
 * Computes responsive coordinate mapping:
 * - Landscape (`w >= h * 0.92`): Horizontal (Team A left → Team B right)
 * - Portrait (`350px` mobile): Vertical 90° rotation (Team A bottom → Team B top)
 */
export function computeReplayTransform(
  canvasW: number,
  canvasH: number,
  arenaW: number,
  arenaH: number,
  camera: ReplayCamera,
): RenderTransform {
  const portrait = canvasH > canvasW * 1.08;
  const padX = portrait ? 10 : 16;
  const padY = portrait ? 12 : 16;
  const effW = Math.max(40, canvasW - padX * 2);
  const effH = Math.max(40, canvasH - padY * 2);

  // In portrait mode, world X maps vertically (bottom->top) and world Y maps horizontally!
  const worldSpanX = portrait ? arenaH : arenaW;
  const worldSpanY = portrait ? arenaW : arenaH;
  const baseScale = Math.min(effW / worldSpanX, effH / worldSpanY);
  const scale = baseScale * camera.zoom;

  const drawW = worldSpanX * scale;
  const drawH = worldSpanY * scale;
  const offsetX = (canvasW - drawW) * 0.5 + camera.panX;
  const offsetY = (canvasH - drawH) * 0.5 + camera.panY;

  const toScreen = (wx: number, wy: number) =>
    portrait
      ? { x: offsetX + wy * scale, y: offsetY + (arenaW - wx) * scale }
      : { x: offsetX + wx * scale, y: offsetY + wy * scale };

  const toAngle = (wa: number) => (portrait ? -wa - Math.PI * 0.5 : wa);

  return { portrait, scale, offsetX, offsetY, arenaW, arenaH, toScreen, toAngle };
}

function drawGridAndBounds(ctx: CanvasRenderingContext2D, tf: RenderTransform): void {
  const tl = tf.toScreen(0, 0);
  const br = tf.toScreen(tf.arenaW, tf.arenaH);
  const minX = Math.min(tl.x, br.x);
  const minY = Math.min(tl.y, br.y);
  const boxW = Math.abs(br.x - tl.x);
  const boxH = Math.abs(br.y - tl.y);

  ctx.fillStyle = '#070d1b';
  ctx.fillRect(minX, minY, boxW, boxH);

  // Subtle tactical 3-corridor dividers (ÜST / MRK / ALT)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 5]);
  for (const frac of [1 / 3, 2 / 3]) {
    const p0 = tf.toScreen(0, tf.arenaH * frac);
    const p1 = tf.toScreen(tf.arenaW, tf.arenaH * frac);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  }
  // Centerline
  const c0 = tf.toScreen(tf.arenaW * 0.5, 0);
  const c1 = tf.toScreen(tf.arenaW * 0.5, tf.arenaH);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.beginPath();
  ctx.moveTo(c0.x, c0.y);
  ctx.lineTo(c1.x, c1.y);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(minX, minY, boxW, boxH);
}

/**
 * Crisp segmented crystalline Planetary Aegis Dome (NO blurry radial glow per VFX brief!).
 */
function drawAegisDome(
  ctx: CanvasRenderingContext2D,
  tf: RenderTransform,
  team: TeamId,
  shield: number,
  maxShield: number,
  hitFlash: boolean,
): void {
  if (maxShield <= 0 || shield <= 0) return;
  const geom = getAegisGeometry(team, tf.arenaW, tf.arenaH);
  const ratio = Math.max(0, Math.min(1, shield / maxShield));
  const segs = 28;
  const pts: { x: number; y: number }[] = [];

  for (let i = 0; i <= segs; i++) {
    const theta = -Math.PI * 0.5 + (i / segs) * Math.PI;
    const wx = team === 'A' ? geom.cx + Math.cos(theta) * geom.rx : geom.cx - Math.cos(theta) * geom.rx;
    const wy = geom.cy + Math.sin(theta) * geom.ry;
    if (wy >= 0 && wy <= tf.arenaH && wx >= 0 && wx <= tf.arenaW) {
      pts.push(tf.toScreen(wx, wy));
    }
  }
  if (pts.length < 2) return;

  // Inner subtle tint (flat crisp fill, zero blur)
  ctx.save();
  ctx.beginPath();
  const baseA = tf.toScreen(team === 'A' ? 0 : tf.arenaW, 0);
  const baseB = tf.toScreen(team === 'A' ? 0 : tf.arenaW, tf.arenaH);
  ctx.moveTo(baseA.x, baseA.y);
  for (const pt of pts) ctx.lineTo(pt.x, pt.y);
  ctx.lineTo(baseB.x, baseB.y);
  ctx.closePath();
  ctx.fillStyle = hitFlash
    ? 'rgba(103, 232, 249, 0.22)'
    : `rgba(34, 211, 238, ${(0.05 + ratio * 0.08).toFixed(3)})`;
  ctx.fill();

  // Sharp crystalline segmented energy shell
  ctx.beginPath();
  ctx.moveTo(pts[0]!.x, pts[0]!.y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]!.x, pts[i]!.y);
  ctx.strokeStyle = hitFlash ? '#e0f2fe' : '#22d3ee';
  ctx.lineWidth = hitFlash ? 2.6 : 1.9;
  ctx.stroke();

  // Secondary inner facet ticks (structural energy lattice)
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.5)';
  ctx.lineWidth = 1;
  for (let i = 2; i < pts.length - 1; i += 3) {
    const p = pts[i]!;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawShip(
  ctx: CanvasRenderingContext2D,
  tf: RenderTransform,
  ship: SampledReplayShip,
  radiusWorld: number,
  compactLod: boolean,
): void {
  if (!ship.alive) return;
  const p = tf.toScreen(ship.x, ship.y);
  const r = Math.max(compactLod ? 2.1 : 3.2, radiusWorld * tf.scale);
  const ang = tf.toAngle(ship.angle);
  const fill = TEAM_FILL[ship.team];
  const stroke = SHIP_ACCENT[ship.type];

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ang);
  if (ship.stealthed) ctx.globalAlpha = 0.42;

  if (ship.isGround) {
    // Fixed planetary turret base (octagonal steel pad)
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const gx = Math.cos(a) * r * 1.1;
      const gy = Math.sin(a) * r * 1.1;
      if (k === 0) ctx.moveTo(gx, gy);
      else ctx.lineTo(gx, gy);
    }
    ctx.closePath();
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = compactLod ? 1 : 1.4;
    ctx.stroke();

    // Distinct rotating weapon barrels per turret type
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    if (ship.type === 'HARPOON') {
      ctx.fillRect(-r * 0.3, -r * 0.28, r * 1.65, r * 0.56);
      ctx.strokeRect(-r * 0.3, -r * 0.28, r * 1.65, r * 0.56);
    } else if (ship.type === 'THORN') {
      ctx.fillRect(0, -r * 0.48, r * 1.15, r * 0.24);
      ctx.fillRect(0, r * 0.24, r * 1.15, r * 0.24);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // BASTION heavy bunker
      ctx.fillRect(-r * 0.5, -r * 0.65, r * 1.25, r * 1.3);
      ctx.strokeRect(-r * 0.5, -r * 0.65, r * 1.25, r * 1.3);
    }
  } else if (ship.type === 'SWARM') {
    ctx.beginPath();
    ctx.moveTo(r * 1.25, 0);
    ctx.lineTo(-r * 0.9, -r * 0.8);
    ctx.lineTo(-r * 0.45, 0);
    ctx.lineTo(-r * 0.9, r * 0.8);
    ctx.closePath();
    ctx.fillStyle = stroke;
    ctx.fill();
  } else if (ship.type === 'SHIELD') {
    ctx.beginPath();
    ctx.moveTo(r * 1.1, -r * 0.5);
    ctx.lineTo(r * 1.1, r * 0.5);
    ctx.lineTo(-r * 0.6, r * 0.95);
    ctx.lineTo(-r * 1.0, 0);
    ctx.lineTo(-r * 0.6, -r * 0.95);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = compactLod ? 1 : 1.4;
    ctx.stroke();
  } else if (ship.type === 'REPAIR') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    if (!compactLod) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, 0);
      ctx.lineTo(r * 0.45, 0);
      ctx.moveTo(0, -r * 0.45);
      ctx.lineTo(0, r * 0.45);
      ctx.stroke();
    }
  } else {
    // Crisp tactical chevron for SNIPER / ASSASSIN / BOMBER / VORTEX / EMP
    ctx.beginPath();
    ctx.moveTo(r * 1.25, 0);
    ctx.lineTo(-r * 0.95, -r * 0.85);
    ctx.lineTo(-r * 0.5, 0);
    ctx.lineTo(-r * 0.95, r * 0.85);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = compactLod ? 0.9 : 1.35;
    ctx.stroke();
  }

  // Directional front shield arc (SHIELD / BASTION)
  if (ship.shield > 0 && ship.maxShield > 0) {
    const arcHalf = ship.type === 'BASTION' ? (110 * Math.PI) / 180 : (100 * Math.PI) / 180;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.38, -arcHalf, arcHalf);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = compactLod ? 1.2 : 1.9;
    ctx.stroke();
  }

  // EMP armor-break indicator (crisp amber bracket, zero blur)
  if (ship.armorBroken && !compactLod) {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-r * 1.25, -r * 1.25, r * 2.5, r * 2.5);
  }

  ctx.restore();

  // Micro HP bar for damaged non-drone units
  if (!compactLod && ship.type !== 'SWARM' && ship.hp < ship.maxHp * 0.98) {
    const bw = Math.max(12, r * 2.1);
    const bx = p.x - bw * 0.5;
    const by = p.y - r - 5;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(bx, by, bw, 2.5);
    ctx.fillStyle = ship.team === 'A' ? '#38bdf8' : '#fb7185';
    ctx.fillRect(bx, by, bw * Math.max(0, ship.hp / ship.maxHp), 2.5);
  }
}

function drawRecentEvents(
  ctx: CanvasRenderingContext2D,
  tf: RenderTransform,
  replay: CombatReplayV2,
  frame: SampledReplayFrame,
): { aegisHitA: boolean; aegisHitB: boolean } {
  const curTick = frame.timeSec * COMBAT2D_CONSTANTS.tickRate;
  let aegisHitA = false;
  let aegisHitB = false;

  for (const ev of replay.events) {
    const ageTicks = curTick - ev[0];
    if (ageTicks < 0 || ageTicks > 48) continue;
    const kind = ev[1];
    const team: TeamId = ev[2] === 0 ? 'A' : 'B';

    if (kind === REPLAY_EVENT_KIND.AEGIS_HIT && ageTicks <= 7) {
      if (team === 'A') aegisHitA = true;
      else aegisHitB = true;
    } else if (kind === REPLAY_EVENT_KIND.FIRE) {
      const flightTicks = Math.max(4, ev[7] >> 1);
      if (ageTicks > flightTicks + 2) continue;
      const isCrit = (ev[7] & 1) === 1;
      const src = frame.ships[ev[3]];
      if (!src) continue;
      const p0 = tf.toScreen(src.x, src.y);
      const p1 = tf.toScreen(ev[5] * 0.01, ev[6] * 0.01);
      const prog = Math.max(0, Math.min(1, ageTicks / flightTicks));
      const tail = Math.max(0, prog - (src.type === 'SNIPER' || src.type === 'HARPOON' ? 0.45 : 0.28));
      const hx = p0.x + (p1.x - p0.x) * prog;
      const hy = p0.y + (p1.y - p0.y) * prog;
      const tx = p0.x + (p1.x - p0.x) * tail;
      const ty = p0.y + (p1.y - p0.y) * tail;
      const fade = ageTicks > flightTicks ? Math.max(0, 1 - (ageTicks - flightTicks) / 2) : 1;

      if (src.type === 'EMP' || src.type === 'VORTEX' || src.type === 'BOMBER') {
        const orbColor = src.type === 'EMP' ? '#22d3ee' : src.type === 'VORTEX' ? '#818cf8' : '#fb923c';
        ctx.strokeStyle = orbColor;
        ctx.globalAlpha = 0.65 * fade;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();
        ctx.globalAlpha = 0.95 * fade;
        ctx.fillStyle = orbColor;
        ctx.beginPath();
        ctx.arc(hx, hy, src.type === 'EMP' ? 3.2 : 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        ctx.strokeStyle =
          team === 'A'
            ? `rgba(125, 211, 252, ${(0.88 * fade).toFixed(2)})`
            : `rgba(253, 164, 175, ${(0.88 * fade).toFixed(2)})`;
        ctx.lineWidth = isCrit ? 2.2 : src.type === 'SNIPER' || src.type === 'HARPOON' ? 1.7 : 1.2;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();
      }
    } else if (kind === REPLAY_EVENT_KIND.EMP && ageTicks <= 14) {
      const alpha = Math.max(0, 1 - ageTicks / 14);
      const c = tf.toScreen(ev[5] * 0.01, ev[6] * 0.01);
      const rPx = (ev[7] * 0.01) * tf.scale * (0.4 + 0.6 * (ageTicks / 14));
      ctx.strokeStyle = `rgba(34, 211, 238, ${(alpha * 0.9).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      // Crisp octagonal EMP shockwave (not soft glow!)
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const px = c.x + Math.cos(a) * rPx;
        const py = c.y + Math.sin(a) * rPx;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    } else if (kind === REPLAY_EVENT_KIND.VORTEX && ageTicks <= 24) {
      const alpha = Math.max(0, 1 - ageTicks / 24);
      const c = tf.toScreen(ev[5] * 0.01, ev[6] * 0.01);
      const rPx = (ev[7] * 0.01) * tf.scale;
      ctx.strokeStyle = `rgba(129, 140, 248, ${(alpha * 0.7).toFixed(2)})`;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, rPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (kind === REPLAY_EVENT_KIND.DEATH && ageTicks <= 10) {
      const c = tf.toScreen(ev[5] * 0.01, ev[6] * 0.01);
      const sz = 4 + ageTicks * 0.9;
      ctx.strokeStyle = `rgba(251, 146, 60, ${(1 - ageTicks / 10).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(c.x - sz, c.y - sz);
      ctx.lineTo(c.x + sz, c.y + sz);
      ctx.moveTo(c.x + sz, c.y - sz);
      ctx.lineTo(c.x - sz, c.y + sz);
      ctx.stroke();
    }
  }
  return { aegisHitA, aegisHitB };
}

export function renderCombat2DReplayFrame(
  canvas: HTMLCanvasElement,
  replay: CombatReplayV2,
  frame: SampledReplayFrame,
  camera: ReplayCamera,
): RenderTransform {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = Math.max(1, canvas.clientWidth);
  const cssH = Math.max(1, canvas.clientHeight);
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  const tf = computeReplayTransform(cssW, cssH, replay.arenaWidth, replay.arenaHeight, camera);
  if (!ctx) return tf;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#040812';
  ctx.fillRect(0, 0, cssW, cssH);

  drawGridAndBounds(ctx, tf);
  const { aegisHitA, aegisHitB } = drawRecentEvents(ctx, tf, replay, frame);

  drawAegisDome(ctx, tf, 'A', frame.aegisA, replay.aegisMaxA, aegisHitA);
  drawAegisDome(ctx, tf, 'B', frame.aegisB, replay.aegisMaxB, aegisHitB);

  const compactLod = replay.roster.length > 100 || tf.scale < 18;
  for (let i = 0; i < frame.ships.length; i++) {
    const s = frame.ships[i]!;
    const rWorld = replay.roster[i]?.radius ?? 0.3;
    drawShip(ctx, tf, s, rWorld, compactLod);
  }

  ctx.restore();
  return tf;
}
