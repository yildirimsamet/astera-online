import type { BattleCue } from '../lib/sound.js';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { CORE_CHAIN, HIT_BANDS, heftOf, type Heft } from './siegeFx.js';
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
const PRIORITY: readonly BattleCue[] = ['capBreaker', 'capPlasma', 'capRage', 'capBlight', 'capSmoke', 'capMend', 'fieldWon', 'boomBig', 'boomHeavy', 'boomShip', 'boomLight', 'zap', 'blast', 'strike', 'hitHeavy', 'crunch', 'landHeavy', 'landLight', 'block', 'gunHeavy', 'beam', 'ping', 'gunLight', 'hitMetal', 'mend'];
/** At most this many voices from one frame. */
const MOST = 4;

const CAPSULE_CUE: Readonly<Record<string, { cue: BattleCue; gain: number; rate: number }>> = {
  RAGE: { cue: 'capRage', gain: 1, rate: 1 }, MEND: { cue: 'capMend', gain: 1, rate: 1 }, FIELD_MEND: { cue: 'capMend', gain: 0.7, rate: 1.12 },
  BLIGHT: { cue: 'capBlight', gain: 1, rate: 1 }, BREAKER: { cue: 'capBreaker', gain: 1, rate: 1 }, SMOKE: { cue: 'capSmoke', gain: 1, rate: 1 },
};
const LIGHT = new Set(['SWARM', 'HUNTER', 'ASSASSIN', 'GUARDIAN', 'SHREDDER', 'MIRROR']);
const HEAVY = new Set(['SNIPER', 'LANCER', 'SHIELD', 'BULWARK', 'HOOK']);

const LOSS_CUE: Readonly<Record<Heft, BattleCue>> = { LIGHT: 'boomLight', MIDDLE: 'boomShip', HEAVY: 'boomHeavy' };
/** The weight class of the ship a moment is about. */
const heft = (by: string | undefined): Heft => { const ship = SHIP_TYPES.find((t) => t === by); return ship ? heftOf(ship) : 'MIDDLE'; };

interface Said { cue: BattleCue; gain: number; rate: number; delay?: number }
/** The Command Center's stores going up behind its first blast (`CORE_CHAIN`). */
const CORE_TAIL: readonly Said[] = [{ cue: 'boomHeavy', gain: 0.9, rate: 0.9, delay: CORE_CHAIN[0] }, { cue: 'boomShip', gain: 1, rate: 0.8, delay: CORE_CHAIN[1] }];
/** What a moment sounds like, before the place spreads it: null for a moment that is silent. */
function soundOf(m: SiegeMoment): Said | null {
  switch (m.kind) {
    case 'BLOW':
      if (m.by !== undefined && LIGHT.has(m.by)) return { cue: 'gunLight', gain: 1, rate: 1 };
      if (m.by !== undefined && HEAVY.has(m.by)) return { cue: 'gunHeavy', gain: 1, rate: 1 };
      if (m.by === 'BOMBER') return { cue: 'blast', gain: 1, rate: 1 };
      if (m.by === 'EMP' || m.by === 'VORTEX') return { cue: 'zap', gain: 1, rate: 1 };
      return null;
    case 'SHOT':
      if (m.by === 'THORN') return { cue: 'beam', gain: 1, rate: 1 };
      if (m.by === 'ARC_PYLON') return { cue: 'zap', gain: 1, rate: 1, ...(m.flight ? { delay: m.flight } : {}) };
      return { cue: 'gunHeavy', gain: 1, rate: m.by === 'MORTAR' ? 0.8 : 1 };
    // A round landing on a ship's hull (savaş okunabilirliği R1) is heard in its gun's report; only a heavy one buckles
    // the plate aloud (owner 2026-12-22). A building rings.
    case 'HIT':
      if (m.first === true) return { cue: 'strike', gain: 1, rate: 1 };
      // The Commander Ship that beats the other is heard at each blow (phase 14 D2), lower than a first strike: it comes often.
      if (m.edge === true) return { cue: 'strike', gain: 0.6, rate: 0.82 };
      if (m.weight !== undefined && m.weight >= HIT_BANDS[1]) return { cue: 'hitHeavy', gain: 1, rate: 1 };
      return m.to === undefined ? { cue: 'hitMetal', gain: 0.6, rate: 1 } : null;
    case 'BURST': return { cue: 'blast', gain: 1, rate: 0.9 };
    case 'BREAK': return { cue: 'crunch', gain: 1, rate: 1 };
    case 'TRAP_ARM': return { cue: 'zap', gain: 0.62, rate: 1.38 };
    case 'TRAP': return { cue: m.by === 'EMP_TRAP' ? 'zap' : 'blast', gain: 1, rate: 1 };
    // By its size, and mine lower and louder than theirs: the ear tells who is losing (owner 2026-12-22).
    case 'LOSS': return m.commander === true
      ? { cue: 'boomBig', gain: 1, rate: m.foe === true ? 1.12 : 1 }
      : { cue: LOSS_CUE[heft(m.by)], gain: m.foe === true ? 0.8 : 1, rate: m.foe === true ? 1.06 : m.foe === false ? 0.9 : 1 };
    case 'HERO_ACTIVE':
      if (m.by === 'HISAR') return { cue: 'capBreaker', gain: 0.95, rate: 0.88 };
      if (m.by === 'KILAVUZ') return { cue: 'capPlasma', gain: 1, rate: 1.04 };
      return { cue: 'blast', gain: 1, rate: 1.12 };
    case 'HERO_SHOCK': return { cue: 'crunch', gain: 0.95, rate: 0.85 };
    case 'AIM':
      if (m.by === 'COLOSSUS') return { cue: 'beam', gain: 0.45, rate: 0.55 };
      if (m.by === 'EMP' || m.by === 'VORTEX') return { cue: 'zap', gain: 0.4, rate: 1.2 };
      if (m.by === 'HOOK' || m.by === 'LANCER' || m.by === 'SNIPER') return { cue: 'ping', gain: 0.42, rate: m.by === 'HOOK' ? 0.9 : 1.05 };
      if (m.by === 'BOMBER') return { cue: 'ping', gain: 0.38, rate: 0.85 };
      return null;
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
    case 'LAND': return { cue: heft(m.by) === 'HEAVY' ? 'landHeavy' : 'landLight', gain: 1, rate: 1 };
    // The mid and end game (2026-12-24): the claw crunches into plate, a shot sent back rings high, the great beam roars
    // low, a well shuts with a thud, a slug pings on, a plate clangs away, a loaded gun booms. A shared blow is only seen.
    case 'HOOKED': return { cue: 'crunch', gain: 1, rate: 0.85 };
    case 'REFLECT': return { cue: 'ping', gain: 1, rate: 0.8 };
    case 'SWEEP': return { cue: 'beam', gain: 1, rate: 0.6 };
    case 'CRUSH': return { cue: 'blast', gain: 0.9, rate: 0.75 };
    case 'BOUNCE': return { cue: 'ping', gain: 0.7, rate: 1.3 };
    case 'PLATE': return { cue: 'hitMetal', gain: 0.8, rate: 0.9 };
    case 'AVENGE': return { cue: 'gunHeavy', gain: 1, rate: 0.75 };
    case 'EVADE': return { cue: 'landLight', gain: 0.7, rate: 1.3 };
    case 'SHARE': case 'OUT': return null;
  }
}

const frac = (v: number): number => v - Math.floor(v);

/** A sound at the screen's edge comes this much from that side: placed, never in one ear alone. */
const PAN = 0.7;

/**
 * The sounds of one frame's moments: one per cue (the loudest), four at most, the biggest first. `across` tells where the
 * camera shows a ground point, −1 the screen's left edge to 1 its right: the field is seen square on, the base isometric.
 */
export function battleCues(moments: readonly SiegeMoment[], across: (x: number, y: number) => number): BattleSound[] {
  const loudest = new Map<BattleCue, BattleSound>();
  const said = moments.flatMap((m) => {
    const sound = soundOf(m);
    return sound ? [sound, ...(m.kind === 'FALL' && m.by === 'COMMAND_CENTER' ? CORE_TAIL : [])].map((one) => ({ m, sound: one })) : [];
  });
  for (const { m, sound } of said) {
    const kept = loudest.get(sound.cue);
    if (kept && kept.gain >= sound.gain) continue;
    const pan = Math.min(1, Math.max(-1, across(m.x0, m.y0))) * PAN;
    // The rate is spread by place, so repeats do not sound identical.
    const rate = sound.rate * (0.94 + 0.12 * frac(Math.sin(m.x0 * 12.9898 + m.y0 * 78.233) * 43758.5453));
    loudest.set(sound.cue, { cue: sound.cue, gain: sound.gain, pan, rate, ...(sound.delay ? { delay: sound.delay } : {}) });
  }
  return PRIORITY.flatMap((cue) => { const sound = loudest.get(cue); return sound ? [sound] : []; }).slice(0, MOST);
}
