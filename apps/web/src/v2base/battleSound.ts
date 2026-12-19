import type { BattleCue } from '../lib/sound.js';
import type { SiegeMoment } from './siegeView.js';

/**
 * WHAT SOUNDS WHEN IN THE RAID (owner 2026-12-05: "agresif futuristik sci-fi", not cute). VFX-style brief:
 * - What happens: each weapon fires with its own report (light blasters crack, heavy guns thump, lasers hiss, EMPs
 *   crackle), metal rings when struck, ships burst, buildings collapse in a heavy blast, the cargo rocket roars.
 * - Library: Space Combat Kit audio (VSX Games, licence confirmed by the owner 2026-11-12, already credited for its art),
 *   cut and levelled by `tools/v2-battle-audio.mjs` into `public/assets/audio/battle/`.
 * - Why: the ear tells who is firing and what just died even when the eye is on another part of the field.
 */
export interface BattleSound { cue: BattleCue; gain: number; pan: number; rate: number; /** Seconds to wait: a round's flight to where it is stopped. */ delay?: number }

/** Loudest first: when a frame is crowded the big sounds stay and the small ones go. */
const PRIORITY: readonly BattleCue[] = ['capBreaker', 'capPlasma', 'capRage', 'capBlight', 'capSmoke', 'capMend', 'boomBig', 'boomShip', 'zap', 'blast', 'strike', 'crunch', 'block', 'gunHeavy', 'beam', 'ping', 'gunLight', 'hitMetal', 'mend'];
/** At most this many voices from one frame. */
const MOST = 4;

const CAPSULE_CUE: Readonly<Record<string, { cue: BattleCue; gain: number; rate: number }>> = {
  RAGE: { cue: 'capRage', gain: 1, rate: 1 }, MEND: { cue: 'capMend', gain: 1, rate: 1 }, FIELD_MEND: { cue: 'capMend', gain: 0.7, rate: 1.12 },
  BLIGHT: { cue: 'capBlight', gain: 1, rate: 1 }, BREAKER: { cue: 'capBreaker', gain: 1, rate: 1 }, SMOKE: { cue: 'capSmoke', gain: 1, rate: 1 },
};
const LIGHT = new Set(['SWARM', 'HUNTER', 'ASSASSIN', 'GUARDIAN', 'SHREDDER']);
const HEAVY = new Set(['SNIPER', 'LANCER', 'SHIELD', 'BULWARK']);

/** What a moment sounds like, before the place spreads it: null for a moment that is silent. */
function soundOf(m: SiegeMoment): { cue: BattleCue; gain: number; rate: number; delay?: number } | null {
  switch (m.kind) {
    case 'BLOW':
      if (m.by !== undefined && LIGHT.has(m.by)) return { cue: 'gunLight', gain: 1, rate: 1 };
      if (m.by !== undefined && HEAVY.has(m.by)) return { cue: 'gunHeavy', gain: 1, rate: 1 };
      if (m.by === 'BOMBER') return { cue: 'blast', gain: 1, rate: 1 };
      if (m.by === 'EMP' || m.by === 'VORTEX') return { cue: 'zap', gain: 1, rate: 1 };
      return null;
    case 'SHOT':
      if (m.by === 'THORN') return { cue: 'beam', gain: 1, rate: 1 };
      if (m.by === 'ARC_PYLON') return { cue: 'zap', gain: 1, rate: 1 };
      return { cue: 'gunHeavy', gain: 1, rate: m.by === 'MORTAR' ? 0.8 : 1 };
    // A round landing on a ship's hull (savaş okunabilirliği R1) is heard in its gun's report: only a building rings.
    case 'HIT': return m.first === true ? { cue: 'strike', gain: 1, rate: 1 } : m.weight === undefined ? { cue: 'hitMetal', gain: 0.6, rate: 1 } : null;
    case 'BREAK': return { cue: 'crunch', gain: 1, rate: 1 };
    case 'TRAP': return { cue: m.by === 'EMP_TRAP' ? 'zap' : 'blast', gain: 1, rate: 1 };
    case 'LOSS': return { cue: 'boomShip', gain: 1, rate: 1 };
    case 'AIM': return null;
    // A barrier stops the round (R1): an energy hum (Kenney forceField), when the round reaches it.
    case 'GUARD': return { cue: 'block', gain: 1, rate: 1, ...(m.flight ? { delay: m.flight } : {}) };
    case 'SHATTER': return { cue: 'zap', gain: 1, rate: 1.35 };
    case 'RAISE': return null;
    // A glancing round (R1): a falling ping as it skips off the plate (Kenney laserSmall), not a hit's clang.
    case 'DEFLECT': return { cue: 'ping', gain: 0.8, rate: 1.15 };
    case 'SHRED': return { cue: 'crunch', gain: 0.7, rate: 1.2 };
    case 'SHRAPNEL': return { cue: 'blast', gain: 0.9, rate: 1.15 };
    case 'FALL': return m.by === 'COMMAND_CENTER' ? { cue: 'boomBig', gain: 1, rate: 0.85 } : { cue: 'boomBig', gain: 0.8, rate: 1 };
    // A mend's splash onto its neighbours is the same mend: heard once.
    case 'HEAL': return m.splash === true ? null : { cue: 'mend', gain: 0.55, rate: 1 };
    // A capsule the player threw is heard over the guns (Faz 5 step 5.8b); Plasma's sound is its bolts.
    case 'DROP': return m.by === 'PLASMA' ? null : CAPSULE_CUE[m.by ?? ''] ?? null;
    case 'BOLT': return { cue: 'capPlasma', gain: 1, rate: 1 };
    case 'HURT': case 'LAND': case 'OUT': return null;
  }
}

const frac = (v: number): number => v - Math.floor(v);

/** The sounds of one frame's moments: one per cue (the loudest), four at most, the biggest first. */
export function battleCues(moments: readonly SiegeMoment[]): BattleSound[] {
  const loudest = new Map<BattleCue, BattleSound>();
  for (const m of moments) {
    const sound = soundOf(m);
    if (!sound) continue;
    const kept = loudest.get(sound.cue);
    if (kept && kept.gain >= sound.gain) continue;
    // The screen is iso: x grows with x − y. The rate is spread by place, so repeats do not sound identical.
    const pan = Math.min(0.7, Math.max(-0.7, ((m.x0 - m.y0) / 42) * 0.7));
    const rate = sound.rate * (0.94 + 0.12 * frac(Math.sin(m.x0 * 12.9898 + m.y0 * 78.233) * 43758.5453));
    loudest.set(sound.cue, { cue: sound.cue, gain: sound.gain, pan, rate, ...(sound.delay ? { delay: sound.delay } : {}) });
  }
  return PRIORITY.flatMap((cue) => { const sound = loudest.get(cue); return sound ? [sound] : []; }).slice(0, MOST);
}
