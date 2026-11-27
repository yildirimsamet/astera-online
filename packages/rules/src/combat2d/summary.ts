import { COMBAT2D_CONSTANTS, SHIP_ECONOMY, SHIP_TYPE_ORDER, resourceValue } from './constants.js';
import { shipBp } from './targeting.js';
import type {
  CombatSimState,
  CombatSimSummary,
  ResourceCost,
  ShipTypeId,
  StackSummary,
  TeamId,
  TeamSummary,
  TypeBreakdown,
} from './types.js';

function zeroRes(): ResourceCost {
  return { alloy: 0, crystal: 0, deuterium: 0, value: 0 };
}

function addUnitRes(target: ResourceCost, type: ShipTypeId, unitFraction: number): void {
  const eco = SHIP_ECONOMY[type];
  target.alloy += eco.alloy * unitFraction;
  target.crystal += eco.crystal * unitFraction;
  target.deuterium += eco.deuterium * unitFraction;
}

function finalizeRes(r: ResourceCost): ResourceCost {
  const alloy = Math.round(r.alloy);
  const crystal = Math.round(r.crystal);
  const deuterium = Math.round(r.deuterium);
  return { alloy, crystal, deuterium, value: resourceValue(alloy, crystal, deuterium) };
}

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
  const byStack: Record<string, StackSummary> = {};
  for (const st of state.stacks) {
    byStack[st.stackId] = {
      stackId: st.stackId,
      ownerId: st.ownerId,
      team: st.team,
      unitsInitial: 0,
      unitsSurvived: 0,
      unitsEscaped: 0,
      unitsDestroyed: 0,
      valueInitial: 0,
      valueSurvived: 0,
      valueLost: 0,
      retreatTriggeredSec: st.retreatTriggeredSec,
    };
  }

  const makeTeam = (team: TeamId): TeamSummary => {
    const byType = {} as Record<ShipTypeId, TypeBreakdown>;
    for (const t of SHIP_TYPE_ORDER) byType[t] = makeEmptyBreakdown(t);
    const ag = state.aegis[team];
    return {
      team,
      unitsInitial: 0,
      unitsSurvived: 0,
      unitsEscaped: 0,
      unitsDestroyed: 0,
      valueInitial: 0,
      valueSurvived: 0,
      valueLost: 0,
      resourcesInitial: zeroRes(),
      resourcesLost: zeroRes(),
      aegisMaxShield: ag.maxShield,
      aegisRemaining: Math.round(ag.shield),
      aegisAbsorbed: Math.round(ag.absorbed),
      aegisEmpBurned: Math.round(ag.empBurned),
      defenceSalvage: { THORN: 0, HARPOON: 0, BASTION: 0 },
      byType,
    };
  };

  const teams: Record<TeamId, TeamSummary> = { A: makeTeam('A'), B: makeTeam('B') };

  for (const s of state.ships) {
    const bp = shipBp(state, s);
    const unitFrac = 1 / Math.max(1, bp.spawnCount);
    const eco = SHIP_ECONOMY[s.type];
    const uVal = resourceValue(eco.alloy, eco.crystal, eco.deuterium) * unitFrac;
    const survived = s.alive || s.escaped;

    const tm = teams[s.team];
    const row = tm.byType[s.type];
    const stSum = byStack[s.stackId]!;

    tm.unitsInitial += 1;
    tm.valueInitial += uVal;
    addUnitRes(tm.resourcesInitial, s.type, unitFrac);

    stSum.unitsInitial += 1;
    stSum.valueInitial += uVal;

    row.initial += 1;
    if (survived) {
      tm.unitsSurvived += 1;
      tm.valueSurvived += uVal;
      stSum.unitsSurvived += 1;
      stSum.valueSurvived += uVal;
      row.survived += 1;
      if (s.escaped) {
        tm.unitsEscaped += 1;
        stSum.unitsEscaped += 1;
        row.escaped += 1;
      }
    } else {
      tm.unitsDestroyed += 1;
      tm.valueLost += uVal;
      addUnitRes(tm.resourcesLost, s.type, unitFrac);
      stSum.unitsDestroyed += 1;
      stSum.valueLost += uVal;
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
    const tm = teams[team];
    tm.valueInitial = Math.round(tm.valueInitial);
    tm.valueSurvived = Math.round(tm.valueSurvived);
    tm.valueLost = Math.round(tm.valueLost);
    tm.resourcesInitial = finalizeRes(tm.resourcesInitial);
    tm.resourcesLost = finalizeRes(tm.resourcesLost);
    tm.defenceSalvage = {
      THORN: Math.floor(tm.byType.THORN.destroyed * COMBAT2D_CONSTANTS.groundSalvageFrac),
      HARPOON: Math.floor(tm.byType.HARPOON.destroyed * COMBAT2D_CONSTANTS.groundSalvageFrac),
      BASTION: Math.floor(tm.byType.BASTION.destroyed * COMBAT2D_CONSTANTS.groundSalvageFrac),
    };
    for (const type of SHIP_TYPE_ORDER) {
      const r = tm.byType[type];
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

  for (const key of Object.keys(byStack)) {
    const st = byStack[key]!;
    st.valueInitial = Math.round(st.valueInitial);
    st.valueSurvived = Math.round(st.valueSurvived);
    st.valueLost = Math.round(st.valueLost);
  }

  return {
    winner: state.winner ?? 'DRAW',
    ticks: state.tick,
    durationSec: +(state.tick / COMBAT2D_CONSTANTS.tickRate).toFixed(2),
    firstShotSec: state.firstShotTick !== null ? +(state.firstShotTick / COMBAT2D_CONSTANTS.tickRate).toFixed(2) : null,
    timedOut: state.timedOut,
    overheatTriggered: state.overheatStarted,
    teams,
    byStack,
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
