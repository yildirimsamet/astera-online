import type { SiegeState } from '@astera/rules/siege2d';

/**
 * Draws the `?raid2d=1` lab (v2 step 2.12) — a flat vector prototype; the base's real look is an
 * owner decision before Faz 4. VFX brief (CLAUDE.md §4):
 * 1. A defense fires: a thin tracer from the defense to the ship for 4 frames and a one-frame
 *    white core on the ship. Asset: none (vector line). Shows which defense hits whom (DI-02).
 * 2. A trap goes off: 8 short radial shrapnel strokes at the trap for 6 frames — no growing halo.
 *    Asset: none. Shows where the hidden trap was and how far it reached.
 * 3. A building falls: a dark rubble square with crack strokes that stays. Asset: none.
 *    Destruction % reads on the field.
 */
export interface FieldView { left: number; top: number; tilePx: number }
interface Flash { kind: 'TRACER' | 'BLAST'; x0: number; y0: number; x1: number; y1: number; frames: number }

const N = 42;
const BUILD_MIN = 3, BUILD_MAX = 38;
const COLORS: Record<string, string> = {
  COMMAND_CENTER: '#d9b45a', ALLOY_STORAGE: '#c9833c', CRYSTAL_STORAGE: '#5bb6d8', DEUTERIUM_STORAGE: '#7a6ad8',
  ALLOY_REFINERY: '#a86a32', CRYSTAL_EXTRACTOR: '#3f8fb0', DEUTERIUM_DRILL: '#5b4fb0',
  BASTION: '#d0534f', HARPOON: '#e07a4a', MORTAR: '#b8463f', THORN: '#c75fa0', ARC_PYLON: '#e0d04a',
  REPAIR_YARD: '#8b6ad0', CLAN_HANGAR: '#6a7ad0', SHIPYARD: '#6f8a9a', FLEET_HANGAR: '#56707e', RESEARCH_LAB: '#7d97a6', BUILDER_DOCK: '#8f9aa3',
};
const SHIP_COLOR: Record<string, string> = {
  SWARM: '#9ef0ff', BULWARK: '#d6a460', SNIPER: '#b6ffb0', SHIELD: '#7fb8ff', REPAIR: '#d0ffd8', SHREDDER: '#ff8a65',
  BOMBER: '#ffd27f', HUNTER: '#ffcf5c', GUARDIAN: '#5ce0c8', ASSASSIN: '#e3a6ff', LANCER: '#a49eff', VORTEX: '#ffa6c9', EMP: '#fff59e',
};

export class RaidRenderer {
  private flashes: Flash[] = [];
  private lastCooldown: number[] = [];
  private lastArmed: boolean[] = [];

  /** Notes what changed since the last frame (shots, blasts) for the short-lived effects. */
  observe(s: SiegeState): void {
    for (const b of s.buildings) {
      const prev = this.lastCooldown[b.idx] ?? 0;
      if (b.isDefense && b.cooldown > prev && b.targetIdx >= 0) {
        const u = s.units[b.targetIdx];
        if (u) this.flashes.push({ kind: 'TRACER', x0: b.cx, y0: b.cy, x1: u.x, y1: u.y, frames: 4 });
      }
      this.lastCooldown[b.idx] = b.cooldown;
    }
    for (const t of s.traps) {
      if ((this.lastArmed[t.idx] ?? true) && !t.armed) this.flashes.push({ kind: 'BLAST', x0: t.cx, y0: t.cy, x1: t.cx, y1: t.cy, frames: 6 });
      this.lastArmed[t.idx] = t.armed;
    }
  }

  draw(ctx: CanvasRenderingContext2D, s: SiegeState, v: FieldView, redZone: Uint8Array | null): void {
    const T = v.tilePx;
    const X = (x: number): number => v.left + x * T;
    const Y = (y: number): number => v.top + y * T;
    ctx.fillStyle = '#060b16';
    ctx.fillRect(X(0), Y(0), N * T, N * T);
    ctx.fillStyle = '#0d1a2c';
    ctx.fillRect(X(BUILD_MIN), Y(BUILD_MIN), (BUILD_MAX - BUILD_MIN + 1) * T, (BUILD_MAX - BUILD_MIN + 1) * T);
    if (redZone) {
      ctx.fillStyle = 'rgba(214, 64, 64, 0.16)';
      for (let i = 0; i < redZone.length; i++) if (redZone[i]) ctx.fillRect(X(i % N), Y(Math.floor(i / N)), T, T);
    }
    for (let i = 0; i < s.walls.length; i++) {
      if (s.wallMaxHp[i]! <= 0) continue;
      const alive = s.walls[i]! > 0;
      ctx.fillStyle = alive ? '#8fa3b8' : '#26303c';
      ctx.fillRect(X(i % N) + 1, Y(Math.floor(i / N)) + 1, T - 2, T - 2);
    }
    for (const b of s.buildings) {
      const x = X(b.x) + 1, y = Y(b.y) + 1, w = b.w * T - 2, h = b.h * T - 2;
      if (!b.revealed && b.alive) continue;
      if (!b.alive) {
        ctx.fillStyle = '#1a1f27';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#3a4350';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.2, y + w * 0.3); ctx.lineTo(x + w * 0.55, y + w * 0.5); ctx.lineTo(x + w * 0.4, y + w * 0.85);
        ctx.moveTo(x + w * 0.7, y + w * 0.15); ctx.lineTo(x + w * 0.6, y + w * 0.45);
        ctx.stroke();
        continue;
      }
      ctx.fillStyle = COLORS[b.type] ?? '#7a8a99';
      ctx.fillRect(x, y, w, h);
      if (b.locked > 0 || b.slowed > 0) {
        ctx.strokeStyle = b.locked > 0 ? '#fff59e' : '#ffa6c9';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, w - 2, w - 2);
      }
      if (b.hp < b.maxHp) {
        ctx.fillStyle = '#000000aa';
        ctx.fillRect(x, y - 4, w, 3);
        ctx.fillStyle = b.hp / b.maxHp > 0.5 ? '#6fe08a' : b.hp / b.maxHp > 0.25 ? '#e0c04a' : '#e05a4a';
        ctx.fillRect(x, y - 4, (w * b.hp) / b.maxHp, 3);
      }
    }
    for (const u of s.units) {
      if (!u.alive) continue;
      const r = Math.max(2, Math.min(T * 0.6, 1.5 + Math.sqrt(u.maxHp) / 6));
      ctx.fillStyle = u.team === 'ATTACK' ? (SHIP_COLOR[u.ship] ?? '#ffffff') : '#ff8a5a';
      ctx.globalAlpha = u.stealth > 0 ? 0.45 : 1;
      ctx.beginPath();
      ctx.arc(X(u.x), Y(u.y), r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (u.team === 'DEFENSE') { ctx.strokeStyle = '#2a0f06'; ctx.lineWidth = 1; ctx.stroke(); }
    }
    for (const f of this.flashes) {
      if (f.kind === 'TRACER') {
        ctx.strokeStyle = '#ffe6b0';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(X(f.x0), Y(f.y0)); ctx.lineTo(X(f.x1), Y(f.y1)); ctx.stroke();
        if (f.frames === 4) { ctx.fillStyle = '#ffffff'; ctx.fillRect(X(f.x1) - 1.5, Y(f.y1) - 1.5, 3, 3); }
      } else {
        ctx.strokeStyle = '#ffb35a';
        ctx.lineWidth = 1.5;
        const reach = (7 - f.frames) * T * 0.45;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          ctx.moveTo(X(f.x0) + Math.cos(a) * reach * 0.6, Y(f.y0) + Math.sin(a) * reach * 0.6);
          ctx.lineTo(X(f.x0) + Math.cos(a) * reach, Y(f.y0) + Math.sin(a) * reach);
        }
        ctx.stroke();
      }
      f.frames--;
    }
    this.flashes = this.flashes.filter((f) => f.frames > 0);
  }
}
