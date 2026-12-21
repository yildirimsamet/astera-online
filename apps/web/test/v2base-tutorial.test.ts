import { describe, expect, it } from 'vitest';
import { placeNew, settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { advanceLive, chooseSide, chooseType, confirmSide, focusAt, placeAt } from '../src/v2base/liveRaid.js';
import { deedsOf } from '../src/v2base/fieldStory.js';
import {
  PRACTICE_DEFENCE,
  PRACTICE_FLEET,
  TUTORIAL_STEPS,
  practiceBattle,
  practiceSession,
  tutorialBuildTarget,
  tutorialBuildingId,
  tutorialChapter,
  tutorialFinishType,
  tutorialFocusControl,
  tutorialOn,
  tutorialShopTab,
  tutorialStep,
  knownFlags,
  unsyncedMarks,
} from '../src/v2base/tutorial.js';
import { commandRequest } from '../src/api/v2Commands.js';
import { machinesOf } from '../src/v2base/machines.js';
import { liveScore } from '../src/v2base/siegeView.js';

/**
 * CoC-style NPC onboarding (owner 2026-12-21):
 * INTRO -> REFINERY -> EXTRACTOR -> TOWER -> SHIPYARD -> HANGAR -> COLLECT ->
 * TRAIN_SWARM (2x, 5s) -> TRAIN_SNIPER (1x, 3s) -> TRAIN_WAIT -> PRACTICE (auth gate -> first battle) ->
 * DOCK -> WELCOME (Day 1 claim).
 */
const T0 = Date.UTC(2026, 11, 21);
const start = (): BaseDoc => settleDoc(starterBase(T0), T0);
const add = (
  d: BaseDoc,
  type: 'ALLOY_REFINERY' | 'CRYSTAL_EXTRACTOR' | 'BUILDER_DOCK' | 'BASTION' | 'SHIPYARD' | 'FLEET_HANGAR',
  id: string,
  level = 1,
): BaseDoc =>
  ({ ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id, type, level, ...(level === 0 ? { upgradeEndsAt: T0 + 60_000 } : {}) }] } });

describe('v2 CoC-style NPC onboarding', () => {
  it('walks through REFINERY -> EXTRACTOR -> TOWER -> SHIPYARD -> HANGAR -> COLLECT -> TRAIN_SWARM -> TRAIN_SNIPER -> TRAIN_WAIT -> PRACTICE -> DOCK -> WELCOME', () => {
    expect(tutorialOn()).toBe(true);
    expect(TUTORIAL_STEPS).toEqual([
      'INTRO', 'REFINERY', 'FINISH_REFINERY', 'EXTRACTOR', 'FINISH_EXTRACTOR',
      'TOWER', 'FINISH_TOWER', 'SHIPYARD', 'FINISH_SHIPYARD',
      'HANGAR', 'FINISH_HANGAR', 'COLLECT',
      'TRAIN_SWARM', 'TRAIN_BULWARK', 'TRAIN_SNIPER', 'TRAIN_WAIT',
      'PRACTICE', 'DOCK', 'WELCOME',
    ]);

    const d = start();
    // Starter base has no pre-built refinery or extractor.
    expect(d.econ.buildings.some((b) => b.type === 'ALLOY_REFINERY')).toBe(false);
    expect(d.econ.buildings.some((b) => b.type === 'CRYSTAL_EXTRACTOR')).toBe(false);

    // 0. INTRO on fresh base
    expect(tutorialStep(d, {}, 0)).toBe('INTRO');
    expect(tutorialFocusControl('INTRO')).toBe('INTRO');
    expect(tutorialChapter('INTRO')).toBe(1);

    // 1. REFINERY -> FINISH_REFINERY
    expect(tutorialStep(d, { introDone: true }, 0)).toBe('REFINERY');
    expect(tutorialShopTab('REFINERY')).toBe('RESOURCES');
    expect(tutorialBuildTarget('REFINERY')).toBe('ALLOY_REFINERY');
    const buildingRef = add(d, 'ALLOY_REFINERY', 'ref1', 0);
    expect(tutorialStep(buildingRef, { introDone: true }, 0)).toBe('FINISH_REFINERY');
    expect(tutorialFinishType('FINISH_REFINERY')).toBe('ALLOY_REFINERY');
    expect(tutorialBuildingId('FINISH_REFINERY', buildingRef)).toBe('ref1');

    // 2. EXTRACTOR -> FINISH_EXTRACTOR
    const withRef = add(d, 'ALLOY_REFINERY', 'ref1');
    expect(tutorialStep(withRef, { introDone: true }, 0)).toBe('EXTRACTOR');
    expect(tutorialBuildTarget('EXTRACTOR')).toBe('CRYSTAL_EXTRACTOR');
    const buildingExt = add(withRef, 'CRYSTAL_EXTRACTOR', 'ext1', 0);
    expect(tutorialStep(buildingExt, { introDone: true }, 0)).toBe('FINISH_EXTRACTOR');

    // 3. TOWER -> SHIPYARD -> HANGAR
    const withExt = add(withRef, 'CRYSTAL_EXTRACTOR', 'ext1');
    expect(tutorialStep(withExt, { introDone: true }, 0)).toBe('TOWER');
    expect(tutorialShopTab('TOWER')).toBe('DEFENSE');
    const withBastion = add(withExt, 'BASTION', 'b1');
    expect(tutorialStep(withBastion, { introDone: true }, 0)).toBe('SHIPYARD');
    const withYard = add(withBastion, 'SHIPYARD', 'sy1');
    expect(tutorialStep(withYard, { introDone: true }, 0)).toBe('HANGAR');
    const withHangar = add(withYard, 'FLEET_HANGAR', 'fh1');

    // 4. COLLECT happens BEFORE training & battle
    expect(tutorialStep(withHangar, { introDone: true }, 0)).toBe('COLLECT');
    expect(tutorialFocusControl('COLLECT')).toBe('COLLECT');
    expect(tutorialBuildingId('COLLECT', withHangar)).toBe('ref1');

    // 5. TRAIN_SWARM (3x) -> TRAIN_BULWARK (1x) -> TRAIN_SNIPER (1x) -> TRAIN_WAIT -> PRACTICE
    expect(tutorialStep(withHangar, { introDone: true, collected: true }, 0)).toBe('TRAIN_SWARM');
    expect(tutorialFocusControl('TRAIN_SWARM')).toBe('ARMY');
    expect(tutorialShopTab('TRAIN_SWARM')).toBeNull();

    const twoSwarms: BaseDoc = {
      ...withHangar,
      training: [
        { ship: 'SWARM', paid: 200, seconds: 2, readyAt: T0 + 2_000 },
        { ship: 'SWARM', paid: 200, seconds: 2, readyAt: T0 + 4_000 },
      ],
    };
    expect(tutorialStep(twoSwarms, { introDone: true, collected: true }, 0)).toBe('TRAIN_SWARM');

    const threeSwarms: BaseDoc = {
      ...twoSwarms,
      training: [...twoSwarms.training, { ship: 'SWARM', paid: 200, seconds: 2, readyAt: T0 + 6_000 }],
    };
    expect(tutorialStep(threeSwarms, { introDone: true, collected: true }, 0)).toBe('TRAIN_BULWARK');

    const withBulwark: BaseDoc = {
      ...threeSwarms,
      training: [...threeSwarms.training, { ship: 'BULWARK', paid: 450, seconds: 2, readyAt: T0 + 8_000 }],
    };
    expect(tutorialStep(withBulwark, { introDone: true, collected: true }, 0)).toBe('TRAIN_SNIPER');

    const fullQueue: BaseDoc = {
      ...withBulwark,
      training: [...withBulwark.training, { ship: 'SNIPER', paid: 360, seconds: 2, readyAt: T0 + 10_000 }],
    };
    expect(tutorialStep(fullQueue, { introDone: true, collected: true }, 0)).toBe('TRAIN_WAIT');
    expect(tutorialFocusControl('TRAIN_WAIT')).toBe('WAIT');

    const readyFleet: BaseDoc = {
      ...withHangar,
      army: [
        { ship: 'SWARM', level: 1, hpLost: 0 },
        { ship: 'SWARM', level: 1, hpLost: 0 },
        { ship: 'SWARM', level: 1, hpLost: 0 },
        { ship: 'BULWARK', level: 1, hpLost: 0 },
        { ship: 'SNIPER', level: 1, hpLost: 0 },
      ],
    };
    expect(tutorialStep(readyFleet, { introDone: true, collected: true }, 0)).toBe('PRACTICE');
    expect(tutorialFocusControl('PRACTICE')).toBe('ATTACK');

    // 6. DOCK -> WELCOME -> complete
    expect(tutorialStep(readyFleet, { introDone: true, collected: true, practiced: true }, 0)).toBe('DOCK');
    const docked = add(readyFleet, 'BUILDER_DOCK', 'dock2');
    expect(tutorialStep(docked, { introDone: true, collected: true, practiced: true }, 0)).toBe('WELCOME');
    expect(tutorialStep(docked, { introDone: true, collected: true, practiced: true }, 1)).toBeNull();
    expect(tutorialStep(docked, { introDone: true, collected: true, practiced: true, welcomeDone: true }, 0)).toBeNull();
  });

  it('respects Skip and never opens on KM 2+ bases', () => {
    expect(tutorialStep(start(), { skipped: true }, 0)).toBeNull();
    const d = start();
    const km2: BaseDoc = {
      ...d,
      econ: { ...d.econ, buildings: d.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 2 } : b)) },
    };
    expect(tutorialStep(km2, {}, 0)).toBeNull();
  });

  it('reads the marks kept on the base, so a second device continues instead of replaying (owner 2026-12-21)', () => {
    const fresh = start();
    const elsewhere: BaseDoc = { ...fresh, tutorial: { introDone: true, collected: true, practiced: true, welcomeDone: true } };
    expect(knownFlags({}, elsewhere)).toEqual({ introDone: true, collected: true, practiced: true, welcomeDone: true });
    expect(tutorialStep(elsewhere, knownFlags({}, elsewhere), 0)).toBeNull();
    expect(knownFlags({ skipped: true }, { ...fresh, tutorial: { collected: true } })).toEqual({ skipped: true, collected: true });
  });

  it('sends the base only the marks it does not have yet', () => {
    const d = start();
    expect(unsyncedMarks({}, d)).toBeNull();
    expect(unsyncedMarks({ collected: true, practiced: true }, { ...d, tutorial: { collected: true } })).toEqual({ practiced: true });
    expect(unsyncedMarks({ collected: true }, { ...d, tutorial: { collected: true, practiced: true } })).toBeNull();
    expect(commandRequest({ kind: 'TUTORIAL', marks: { practiced: true } }))
      .toEqual({ method: 'POST', path: '/api/v2/base/tutorial', body: { practiced: true } });
  });

  it('seeds a newly finished refinery with collectable stock immediately for COLLECT step', () => {
    const placed = placeNew(starterBase(T0), 'ALLOY_REFINERY', 24, 16, T0);
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    const finished = settleDoc(placed.doc, T0 + 10_000);
    const collectLessonMachines = machinesOf(finished, T0 + 10_000, 0);
    expect(collectLessonMachines.find((m) => m.type === 'ALLOY_REFINERY')?.collect?.amount).toBeGreaterThanOrEqual(5);
  });
});

describe('v2 first battle (3 Swarm + 1 Bulwark + 1 Sniper vs 1 Swarm + 1 Bulwark + 1 Sniper + outpost)', () => {
  it('fights a real field battle + siege (including Swarm focus on enemy Sniper), records non-zero damage for all 3 types, and achieves a 3-star win', () => {
    expect(PRACTICE_FLEET.filter((s) => s.ship === 'SWARM')).toHaveLength(3);
    expect(PRACTICE_FLEET.filter((s) => s.ship === 'BULWARK')).toHaveLength(1);
    expect(PRACTICE_FLEET.filter((s) => s.ship === 'SNIPER')).toHaveLength(1);
    expect(PRACTICE_DEFENCE.filter((s) => s.ship === 'SWARM')).toHaveLength(1);
    expect(PRACTICE_DEFENCE.filter((s) => s.ship === 'BULWARK')).toHaveLength(1);
    expect(PRACTICE_DEFENCE.filter((s) => s.ship === 'SNIPER')).toHaveLength(1);

    const s = practiceSession();
    expect(s.phase).toBe('SCOUT');
    chooseSide(s, 'W');
    confirmSide(s);
    placeAt(s, 5, 18);
    placeAt(s, 10, 18);
    placeAt(s, 15, 18);
    chooseType(s, 'BULWARK');
    placeAt(s, 4, 21);
    chooseType(s, 'SNIPER');
    placeAt(s, 16, 22);
    practiceBattle(s);
    expect(s.phase).toBe('LIVE');
    expect(s.battle!.side).toBe('W');
    // Simulate the tutorial's own mid-field Swarm -> Enemy Sniper focus command at ~4s.
    for (let i = 0; i < 4; i++) advanceLive(s, 1000);
    chooseType(s, 'SWARM');
    const foeSniper = s.battle!.field.ships.find((u) => u.alive && u.team === 'DEFENSE' && u.ship === 'SNIPER');
    expect(foeSniper).toBeDefined();
    expect(focusAt(s, foeSniper!.idx)).toBeTruthy();

    let enteredSiegeWithSwarms = false;
    for (let i = 0; i < 400 && !s.battle!.finished; i++) {
      advanceLive(s, 1000);
      if (!enteredSiegeWithSwarms && s.battle!.phase === 'SIEGE') {
        enteredSiegeWithSwarms = s.battle!.siege.units.some((u) => u.alive && u.team === 'ATTACK' && u.ship === 'SWARM');
      }
    }
    expect(enteredSiegeWithSwarms).toBe(true);
    expect(liveScore(s.siege!).stars).toBe(3);
    const deeds = deedsOf(s.tally, 'ATTACK');
    expect(deeds.SWARM?.dealt ?? 0).toBeGreaterThan(0);
    expect(deeds.BULWARK?.dealt ?? 0).toBeGreaterThan(0);
    expect(deeds.SNIPER?.dealt ?? 0).toBeGreaterThan(0);
  });
});
