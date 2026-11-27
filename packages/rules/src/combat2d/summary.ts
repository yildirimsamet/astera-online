import { COMBAT2D_CONSTANTS, SHIP_TYPE_ORDER } from './constants.js';
import type { CombatSimState, CombatSimSummary, ShipTypeId, TeamId, TeamSummary, TypeBreakdown } from './types.js';

function makeEmptyBreakdown(type: ShipTypeId): TypeBreakdown {
  return {
    type,
    initial: 0,
    survived: 0,
    escaped: 0,
    destroyed: 0,
    kills: 0,
    damageDealt: 0,
    damageTaken: 0,
    shieldAbsorbed: 0,
    shieldBypassed: 0,
    armorBlocked: 0,
    overkillWasted: 0,
    healingDone: 0,
    empShieldBurned: 0,
    vortexControlSec: 0,
  };
}

export function summarizeCombatSim(state: CombatSimState): CombatSimSummary {
  const makeTeam = (team: TeamId): TeamSummary => {
    const ag = state.aegis[team];
    const b = makeEmptyBreakdown;
    return {
      team,
      unitsInitial: 0,
      unitsSurvived: 0,
      unitsEscaped: 0,
      unitsDestroyed: 0,
      aegisMaxShield: ag.maxShield,
      aegisRemaining: Math.round(ag.shield),
      aegisAbsorbed: Math.round(ag.absorbed),
      aegisAbsorbedWhileArmed: Math.round(ag.absorbedWhileArmed),
      aegisEmpBurned: Math.round(ag.empBurned),
      byType: {
        SHIELD: b('SHIELD'), SNIPER: b('SNIPER'), ASSASSIN: b('ASSASSIN'), SWARM: b('SWARM'),
        BOMBER: b('BOMBER'), REPAIR: b('REPAIR'), VORTEX: b('VORTEX'), EMP: b('EMP'),
        THORN: b('THORN'), HARPOON: b('HARPOON'), BASTION: b('BASTION'),
      },
    };
  };

  const teams: Record<TeamId, TeamSummary> = { A: makeTeam('A'), B: makeTeam('B') };

  for (const s of state.ships) {
    const survived = s.alive || s.escaped;
    const tm = teams[s.team];
    const row = tm.byType[s.type];

    tm.unitsInitial += 1;
    row.initial += 1;
    if (survived) {
      tm.unitsSurvived += 1;
      row.survived += 1;
      if (s.escaped) {
        tm.unitsEscaped += 1;
        row.escaped += 1;
      }
    } else {
      tm.unitsDestroyed += 1;
      row.destroyed += 1;
    }

    row.kills += s.kills;
    row.damageDealt += s.damageDealt;
    row.damageTaken += s.damageTaken;
    row.shieldAbsorbed += s.shieldAbsorbed;
    row.shieldBypassed += s.shieldBypassed;
    row.armorBlocked += s.armorBlocked;
    row.overkillWasted += s.overkillWasted;
    row.healingDone += s.healingDone;
    row.empShieldBurned += s.empShieldBurned;
    row.vortexControlSec += s.vortexControlSec;
  }

  for (const team of ['A', 'B'] as const) {
    for (const type of SHIP_TYPE_ORDER) {
      const r = teams[team].byType[type];
      r.damageDealt = Math.round(r.damageDealt);
      r.damageTaken = Math.round(r.damageTaken);
      r.shieldAbsorbed = Math.round(r.shieldAbsorbed);
      r.shieldBypassed = Math.round(r.shieldBypassed);
      r.armorBlocked = Math.round(r.armorBlocked);
      r.overkillWasted = Math.round(r.overkillWasted);
      r.healingDone = Math.round(r.healingDone);
      r.empShieldBurned = Math.round(r.empShieldBurned);
      r.vortexControlSec = +r.vortexControlSec.toFixed(1);
    }
  }

  return {
    winner: state.winner ?? 'DRAW',
    ticks: state.tick,
    durationSec: +(state.tick / COMBAT2D_CONSTANTS.tickRate).toFixed(2),
    firstShotSec: state.firstShotTick !== null ? +(state.firstShotTick / COMBAT2D_CONSTANTS.tickRate).toFixed(2) : null,
    timedOut: state.timedOut,
    overheatTriggered: state.overheatStarted,
    teams,
  };
}

/**
 * Deterministic 32-bit FNV-1a hex hash over tick, winner, Aegis, and every ship's
 * quantized physical state (used to prove B1 repeat & interleaved determinism!).
 */
export function hashSimState(state: CombatSimState): string {
  let h = 0x811c9dc5;
  const mix = (n: number) => {
    h ^= n | 0;
    h = Math.imul(h, 0x01000193);
  };
  mix(state.tick);
  mix(state.winner === 'A' ? 1 : state.winner === 'B' ? 2 : 3);
  mix(Math.round(state.aegis.A.shield * 100));
  mix(Math.round(state.aegis.B.shield * 100));
  for (const s of state.ships) {
    mix(s.alive ? 1 : 0);
    mix(s.escaped ? 1 : 0);
    mix(Math.round(s.x * 1000));
    mix(Math.round(s.y * 1000));
    mix(Math.round(s.hp * 100));
    mix(Math.round(s.shield * 100));
    mix(s.kills);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
