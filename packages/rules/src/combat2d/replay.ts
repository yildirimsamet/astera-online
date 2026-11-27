import { COMBAT2D_CONSTANTS } from './constants.js';
import { createCombatSim, stepCombatSim } from './engine.js';
import { summarizeCombatSim } from './summary.js';
import { shipBp } from './targeting.js';
import type {
  CombatSimConfig,
  CombatSimState,
  CombatSimSummary,
  ShipTypeId,
  SimEvent,
  TeamId,
} from './types.js';

export const REPLAY_SAMPLE_HZ = 5;
export const REPLAY_TICK_STRIDE = COMBAT2D_CONSTANTS.tickRate / REPLAY_SAMPLE_HZ; // 6 ticks = 0.2s
const BYTES_PER_SHIP = 8; // x(u16) + y(u16) + angle(u8) + hp(u8) + shield(u8) + flags(u8)

const FLAG_ALIVE = 1 << 0;
const FLAG_ESCAPED = 1 << 1;
const FLAG_STEALTHED = 1 << 2;
const FLAG_RETREATING = 1 << 3;
const FLAG_ARMOR_BROKEN = 1 << 4;
const FLAG_JAMMED = 1 << 5;
const FLAG_VORTEXED = 1 << 6;

export interface ReplayRosterEntry {
  idx: number;
  team: TeamId;
  ownerId: string;
  stackId: string;
  type: ShipTypeId;
  level: number;
  maxHp: number;
  maxShield: number;
  radius: number;
  isGround: boolean;
}

export interface ReplayKeyframe {
  tick: number;
  aegisA: number;
  aegisB: number;
  /** Base64-encoded Uint8Array (`roster.length * 8` bytes). */
  data: string;
}

/** Compact numeric event tuple: [tick, kindCode, teamBit, a, b, xQ, yQ, extra] */
export type CompactReplayEvent = [number, number, number, number, number, number, number, number];

export const REPLAY_EVENT_KIND = {
  FIRE: 1,
  SHIELD_BREAK: 2,
  AEGIS_HIT: 3,
  AEGIS_BREAK: 4,
  EMP: 5,
  VORTEX: 6,
  REVEAL: 7,
  ESCAPE: 8,
  DEATH: 9,
  OVERHEAT_START: 10,
} as const;

export interface CombatReplayV2 {
  schemaVersion: 2;
  redacted: boolean;
  sampleHz: number;
  arenaWidth: number;
  arenaHeight: number;
  aegisMaxA: number;
  aegisMaxB: number;
  roster: ReplayRosterEntry[];
  keyframes: ReplayKeyframe[];
  events: CompactReplayEvent[];
  summary: CombatSimSummary;
}

export interface SampledReplayShip {
  idx: number;
  team: TeamId;
  type: ShipTypeId;
  x: number;
  y: number;
  angle: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  alive: boolean;
  escaped: boolean;
  stealthed: boolean;
  retreating: boolean;
  armorBroken: boolean;
  jammed: boolean;
  vortexed: boolean;
  isGround: boolean;
}

export interface SampledReplayFrame {
  timeSec: number;
  aegisA: number;
  aegisB: number;
  ships: SampledReplayShip[];
}

export interface RecordReplayOptions {
  /** Mirrors live `battleReplay.ts` INSUFFICIENT_FORCE redaction rule. */
  attackerVisible?: boolean;
}

// Pure JS base64 encode/decode (works identically in Node, Chrome, Safari, Android with zero runtime deps!)
const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LUT = new Uint8Array(128);
for (let i = 0; i < B64_CHARS.length; i++) B64_LUT[B64_CHARS.charCodeAt(i)] = i;

function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i]!;
    const b1 = i + 1 < len ? bytes[i + 1]! : 0;
    const b2 = i + 2 < len ? bytes[i + 2]! : 0;
    out += B64_CHARS[b0 >> 2]!;
    out += B64_CHARS[((b0 & 3) << 4) | (b1 >> 4)]!;
    out += i + 1 < len ? B64_CHARS[((b1 & 15) << 2) | (b2 >> 6)]! : '=';
    out += i + 2 < len ? B64_CHARS[b2 & 63]! : '=';
  }
  return out;
}

function base64ToBytes(b64: string): Uint8Array {
  const len = b64.length;
  let pad = 0;
  if (len > 0 && b64[len - 1] === '=') pad++;
  if (len > 1 && b64[len - 2] === '=') pad++;
  const outLen = Math.max(0, ((len * 3) >> 2) - pad);
  const out = new Uint8Array(outLen);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const c0 = B64_LUT[b64.charCodeAt(i)]!;
    const c1 = B64_LUT[b64.charCodeAt(i + 1)]!;
    const c2 = B64_LUT[b64.charCodeAt(i + 2)]!;
    const c3 = B64_LUT[b64.charCodeAt(i + 3)]!;
    out[p++] = (c0 << 2) | (c1 >> 4);
    if (p < outLen) out[p++] = ((c1 & 15) << 4) | (c2 >> 2);
    if (p < outLen) out[p++] = ((c2 & 3) << 6) | c3;
  }
  return out;
}

function encodeKeyframe(state: CombatSimState): ReplayKeyframe {
  const n = state.ships.length;
  const buf = new Uint8Array(n * BYTES_PER_SHIP);
  for (let i = 0; i < n; i++) {
    const s = state.ships[i]!;
    const off = i * BYTES_PER_SHIP;
    const xQ = Math.max(0, Math.min(65535, Math.round(s.x * 100)));
    const yQ = Math.max(0, Math.min(65535, Math.round(s.y * 100)));
    let normAng = s.angle % (Math.PI * 2);
    if (normAng < 0) normAng += Math.PI * 2;
    const angQ = Math.round((normAng / (Math.PI * 2)) * 255) & 255;
    const hpQ = s.maxHp > 0 ? Math.max(0, Math.min(255, Math.round((s.hp / s.maxHp) * 255))) : 0;
    const shQ = s.maxShield > 0 ? Math.max(0, Math.min(255, Math.round((s.shield / s.maxShield) * 255))) : 0;
    let flags = 0;
    if (s.alive) flags |= FLAG_ALIVE;
    if (s.escaped) flags |= FLAG_ESCAPED;
    if (s.stealthed) flags |= FLAG_STEALTHED;
    if (s.isRetreating) flags |= FLAG_RETREATING;
    if (s.armorBreakTimer > 0) flags |= FLAG_ARMOR_BROKEN;
    if (s.jamTimer > 0) flags |= FLAG_JAMMED;
    if (s.vortexSlowActive > 0) flags |= FLAG_VORTEXED;

    buf[off] = xQ & 255;
    buf[off + 1] = (xQ >> 8) & 255;
    buf[off + 2] = yQ & 255;
    buf[off + 3] = (yQ >> 8) & 255;
    buf[off + 4] = angQ;
    buf[off + 5] = hpQ;
    buf[off + 6] = shQ;
    buf[off + 7] = flags;
  }
  return {
    tick: state.tick,
    aegisA: Math.round(state.aegis.A.shield),
    aegisB: Math.round(state.aegis.B.shield),
    data: bytesToBase64(buf),
  };
}

const hasFinished = (state: CombatSimState): boolean => state.finished;

function compactEvents(events: readonly SimEvent[], largeBattle: boolean): CompactReplayEvent[] {
  const out: CompactReplayEvent[] = [];
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    const side = e.kind === 'OVERHEAT_START' ? 0 : e.team === 'A' ? 0 : 1;
    switch (e.kind) {
      case 'HIT':
      case 'HEAL':
      case 'RETREAT_TRIGGER':
        break;
      case 'FIRE': {
        // In huge 200v200 battles, downsample routine FIRE tracers 1:3 to keep payload super lean!
        if (largeBattle && i % 3 !== 0) break;
        const flightPacked = (Math.max(2, Math.min(255, Math.round(e.flightTicks))) << 1) | (e.isCrit ? 1 : 0);
        out.push([
          e.tick,
          REPLAY_EVENT_KIND.FIRE,
          side,
          e.sourceIdx,
          e.targetIdx,
          Math.round(e.tx * 100),
          Math.round(e.ty * 100),
          flightPacked,
        ]);
        break;
      }
      case 'SHIELD_BREAK':
        out.push([e.tick, REPLAY_EVENT_KIND.SHIELD_BREAK, side, e.targetIdx, 0, Math.round(e.x * 100), Math.round(e.y * 100), 0]);
        break;
      case 'AEGIS_HIT':
        if (!largeBattle || e.isEmp) {
          out.push([e.tick, REPLAY_EVENT_KIND.AEGIS_HIT, side, Math.round(e.absorbed), e.isEmp ? 1 : 0, 0, 0, Math.round(e.remaining)]);
        }
        break;
      case 'AEGIS_BREAK':
        out.push([e.tick, REPLAY_EVENT_KIND.AEGIS_BREAK, side, 0, 0, 0, 0, 0]);
        break;
      case 'EMP':
        out.push([e.tick, REPLAY_EVENT_KIND.EMP, side, e.sourceIdx, 0, Math.round(e.x * 100), Math.round(e.y * 100), Math.round(e.radius * 100)]);
        break;
      case 'VORTEX':
        out.push([e.tick, REPLAY_EVENT_KIND.VORTEX, side, e.sourceIdx, 0, Math.round(e.x * 100), Math.round(e.y * 100), Math.round(e.radius * 100)]);
        break;
      case 'REVEAL':
        out.push([e.tick, REPLAY_EVENT_KIND.REVEAL, side, e.shipIdx, 0, 0, 0, 0]);
        break;
      case 'ESCAPE':
        out.push([e.tick, REPLAY_EVENT_KIND.ESCAPE, side, e.shipIdx, 0, Math.round(e.x * 100), Math.round(e.y * 100), 0]);
        break;
      case 'DEATH':
        out.push([e.tick, REPLAY_EVENT_KIND.DEATH, side, e.shipIdx, e.killerIdx, Math.round(e.x * 100), Math.round(e.y * 100), 0]);
        break;
      case 'OVERHEAT_START':
        out.push([e.tick, REPLAY_EVENT_KIND.OVERHEAT_START, 0, 0, 0, 0, 0, 0]);
        break;
      default: {
        const unknown: never = e;
        throw new Error(`replay: unhandled sim event ${JSON.stringify(unknown)}`);
      }
    }
  }
  return out;
}

/**
 * Server-authoritative Hybrid 5 Hz Keyframe + Event Stream Replay recorder (fixes B3!).
 * Runs once on the server, outputs a compact ~50-100 KB gzipped packet that plays at 60 FPS
 * on any client without cross-engine float determinism risk or shipping old engine versions.
 */
export function recordCombatReplay(
  config: CombatSimConfig,
  options: RecordReplayOptions = {},
): CombatReplayV2 {
  const attackerVisible = options.attackerVisible ?? true;
  const state = createCombatSim({ ...config, recordEvents: attackerVisible });

  const keyframes: ReplayKeyframe[] = [];
  if (attackerVisible) {
    keyframes.push(encodeKeyframe(state));
  }

  while (!state.finished) {
    stepCombatSim(state);
    // `stepCombatSim` may finish the battle; read the flag fresh rather than the loop's narrowing.
    if (attackerVisible && (state.tick % REPLAY_TICK_STRIDE === 0 || hasFinished(state))) {
      keyframes.push(encodeKeyframe(state));
    }
  }

  const summary = summarizeCombatSim(state);
  if (!attackerVisible) {
    return {
      schemaVersion: 2,
      redacted: true,
      sampleHz: REPLAY_SAMPLE_HZ,
      arenaWidth: state.arenaWidth,
      arenaHeight: state.arenaHeight,
      aegisMaxA: state.aegis.A.maxShield,
      aegisMaxB: state.aegis.B.maxShield,
      roster: [],
      keyframes: [],
      events: [],
      summary,
    };
  }

  const roster: ReplayRosterEntry[] = state.ships.map((s) => {
    const bp = shipBp(state, s);
    return {
      idx: s.idx,
      team: s.team,
      ownerId: s.ownerId,
      stackId: s.stackId,
      type: s.type,
      level: s.level,
      maxHp: s.maxHp,
      maxShield: s.maxShield,
      radius: bp.radius,
      isGround: Boolean(bp.isGround),
    };
  });

  const largeBattle = state.ships.length > COMBAT2D_CONSTANTS.largeBattleUnitThreshold;
  return {
    schemaVersion: 2,
    redacted: false,
    sampleHz: REPLAY_SAMPLE_HZ,
    arenaWidth: state.arenaWidth,
    arenaHeight: state.arenaHeight,
    aegisMaxA: state.aegis.A.maxShield,
    aegisMaxB: state.aegis.B.maxShield,
    roster,
    keyframes,
    events: compactEvents(state.events, largeBattle),
    summary,
  };
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * 60 FPS Client Interpolator: samples any timestamp (`0..durationSec`) cleanly with O(N) cost
 * and instant random-access scrubbing ("Sonuca atla" costs 0 ticks!).
 */
export function sampleReplayAtTime(replay: CombatReplayV2, timeSec: number): SampledReplayFrame {
  const clampedTime = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
  if (replay.redacted || replay.keyframes.length === 0) {
    return { timeSec: clampedTime, aegisA: 0, aegisB: 0, ships: [] };
  }

  const targetTick = clampedTime * COMBAT2D_CONSTANTS.tickRate;
  const kfs = replay.keyframes;

  let k0Idx: number;
  let k1Idx: number;
  if (targetTick <= kfs[0]!.tick) {
    k0Idx = 0;
    k1Idx = 0;
  } else if (targetTick >= kfs[kfs.length - 1]!.tick) {
    k0Idx = kfs.length - 1;
    k1Idx = kfs.length - 1;
  } else {
    // Binary search for exact bracketing keyframe pair
    let lo = 0;
    let hi = kfs.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (kfs[mid]!.tick <= targetTick) lo = mid;
      else hi = mid;
    }
    k0Idx = lo;
    k1Idx = hi;
  }

  const kf0 = kfs[k0Idx]!;
  const kf1 = kfs[k1Idx]!;
  const span = Math.max(1, kf1.tick - kf0.tick);
  const alpha = k0Idx === k1Idx ? 0 : Math.max(0, Math.min(1, (targetTick - kf0.tick) / span));

  const b0 = base64ToBytes(kf0.data);
  const b1 = k0Idx === k1Idx ? b0 : base64ToBytes(kf1.data);
  const roster = replay.roster;
  const ships: SampledReplayShip[] = [];

  for (let i = 0; i < roster.length; i++) {
    const r = roster[i]!;
    const off = i * BYTES_PER_SHIP;
    const x0 = (b0[off]! | (b0[off + 1]! << 8)) * 0.01;
    const y0 = (b0[off + 2]! | (b0[off + 3]! << 8)) * 0.01;
    const a0 = (b0[off + 4]! / 255) * Math.PI * 2;
    const hp0 = (b0[off + 5]! / 255) * r.maxHp;
    const sh0 = (b0[off + 6]! / 255) * r.maxShield;
    const f0 = b0[off + 7]!;

    const x1 = (b1[off]! | (b1[off + 1]! << 8)) * 0.01;
    const y1 = (b1[off + 2]! | (b1[off + 3]! << 8)) * 0.01;
    const a1 = (b1[off + 4]! / 255) * Math.PI * 2;
    const hp1 = (b1[off + 5]! / 255) * r.maxHp;
    const sh1 = (b1[off + 6]! / 255) * r.maxShield;
    const f1 = b1[off + 7]!;

    const alive0 = (f0 & FLAG_ALIVE) !== 0;
    const alive1 = (f1 & FLAG_ALIVE) !== 0;
    const activeFlags = alpha >= 0.5 ? f1 : f0;
    const alive = alpha >= 0.99 ? alive1 : alive0;

    ships.push({
      idx: r.idx,
      team: r.team,
      type: r.type,
      x: alive0 && alive1 ? x0 + (x1 - x0) * alpha : alive0 ? x0 : x1,
      y: alive0 && alive1 ? y0 + (y1 - y0) * alpha : alive0 ? y0 : y1,
      angle: alive0 && alive1 ? lerpAngle(a0, a1, alpha) : a0,
      hp: alive0 && alive1 ? hp0 + (hp1 - hp0) * alpha : alive ? hp0 : 0,
      maxHp: r.maxHp,
      shield: alive0 && alive1 ? sh0 + (sh1 - sh0) * alpha : alive ? sh0 : 0,
      maxShield: r.maxShield,
      alive,
      escaped: (activeFlags & FLAG_ESCAPED) !== 0,
      stealthed: (activeFlags & FLAG_STEALTHED) !== 0,
      retreating: (activeFlags & FLAG_RETREATING) !== 0,
      armorBroken: (activeFlags & FLAG_ARMOR_BROKEN) !== 0,
      jammed: (activeFlags & FLAG_JAMMED) !== 0,
      vortexed: (activeFlags & FLAG_VORTEXED) !== 0,
      isGround: r.isGround,
    });
  }

  return {
    timeSec: clampedTime,
    aegisA: kf0.aegisA + (kf1.aegisA - kf0.aegisA) * alpha,
    aegisB: kf0.aegisB + (kf1.aegisB - kf0.aegisB) * alpha,
    ships,
  };
}
