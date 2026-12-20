import { describe, expect, it } from 'vitest';
import { settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { advanceLive, chooseSide } from '../src/v2base/liveRaid.js';
import {
  PRACTICE_FLEET,
  TUTORIAL_STEPS,
  armySubStep,
  practiceBattle,
  practiceSession,
  tutorialFocusControl,
  tutorialOn,
  tutorialShopTab,
  tutorialStep,
  tutorialWaiting,
} from '../src/v2base/tutorial.js';
import { machinesOf } from '../src/v2base/machines.js';
import { liveScore } from '../src/v2base/siegeView.js';

/**
 * Faz 5 — CoC-style live v2 onboarding (owner 2026-12-20; DF-04, DF-10, PE-01, PE-10):
 * 6 short playable steps on the live 3D base ending with the 7-day Welcome Week showcase
 * and Day-1 box claim (+1,000 A/C + 5 Gems -> ready for KM 2).
 */
const T0 = Date.UTC(2026, 11, 20);
const start = (): BaseDoc => settleDoc(starterBase(T0), T0);
const add = (d: BaseDoc, type: 'BUILDER_DOCK' | 'BASTION' | 'SHIPYARD' | 'FLEET_HANGAR', id: string): BaseDoc =>
  ({ ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id, type, level: 1 }] } });

describe('v2 CoC-style onboarding (6 steps)', () => {
  it('is switched on and walks through TOWER -> ARMY (SHIPYARD/HANGAR/TRAIN) -> PRACTICE -> DOCK -> COLLECT -> WELCOME', () => {
    expect(tutorialOn()).toBe(true);
    expect(TUTORIAL_STEPS).toEqual(['TOWER', 'ARMY', 'PRACTICE', 'DOCK', 'COLLECT', 'WELCOME']);

    const d = start();
    // 1. TOWER
    expect(tutorialStep(d, {}, 0)).toBe('TOWER');
    expect(tutorialFocusControl('TOWER', d)).toBe('BUILD');
    expect(tutorialShopTab('TOWER', d)).toBe('DEFENSE');

    // 2. ARMY: Shipyard -> Fleet Hangar -> Train 1 Swarm
    const towered = add(d, 'BASTION', 'b1');
    expect(tutorialStep(towered, {}, 0)).toBe('ARMY');
    expect(armySubStep(towered)).toBe('SHIPYARD');
    expect(tutorialFocusControl('ARMY', towered)).toBe('BUILD');
    expect(tutorialShopTab('ARMY', towered)).toBe('ARMY');

    const withYard = add(towered, 'SHIPYARD', 'sy1');
    expect(tutorialStep(withYard, {}, 0)).toBe('ARMY');
    expect(armySubStep(withYard)).toBe('HANGAR');
    expect(tutorialFocusControl('ARMY', withYard)).toBe('BUILD');
    expect(tutorialShopTab('ARMY', withYard)).toBe('ARMY');

    const withHangar = add(withYard, 'FLEET_HANGAR', 'fh1');
    expect(tutorialStep(withHangar, {}, 0)).toBe('ARMY');
    expect(armySubStep(withHangar)).toBe('TRAIN');
    expect(tutorialFocusControl('ARMY', withHangar)).toBe('ARMY');
    expect(tutorialShopTab('ARMY', withHangar)).toBeNull();

    // Training queued OR ship ready advances straight to PRACTICE
    const training: BaseDoc = { ...withHangar, training: [{ ship: 'SWARM', paid: 50, seconds: 20, readyAt: T0 + 20_000 }] };
    expect(tutorialStep(training, {}, 0)).toBe('PRACTICE');
    expect(tutorialFocusControl('PRACTICE', training)).toBe('ATTACK');

    // 3. PRACTICE -> 4. DOCK
    expect(tutorialStep(training, { practiced: true }, 0)).toBe('DOCK');
    expect(tutorialFocusControl('DOCK', training)).toBe('BUILD');
    expect(tutorialShopTab('DOCK', training)).toBe('RESOURCES');

    // 4. DOCK -> 5. COLLECT
    const docked = add(training, 'BUILDER_DOCK', 'dock2');
    expect(tutorialStep(docked, { practiced: true }, 0)).toBe('COLLECT');
    expect(tutorialFocusControl('COLLECT', docked)).toBe('COLLECT');

    // 5. COLLECT -> 6. WELCOME
    expect(tutorialStep(docked, { practiced: true, collected: true }, 0)).toBe('WELCOME');
    expect(tutorialFocusControl('WELCOME', docked)).toBe('WELCOME');

    // 6. WELCOME box 1 claimed -> tutorial complete (null)
    expect(tutorialStep(docked, { practiced: true, collected: true }, 1)).toBeNull();
    expect(tutorialStep(docked, { practiced: true, collected: true, welcomeDone: true }, 0)).toBeNull();
  });

  it('handles out-of-order play without soft-locking, respects Skip, and never opens on KM 2+ bases', () => {
    // Player built Hangar + Shipyard + trained a Swarm before Bastion -> still asks TOWER first, then skips ARMY straight to PRACTICE.
    const backwards: BaseDoc = {
      ...add(add(start(), 'SHIPYARD', 'sy1'), 'FLEET_HANGAR', 'fh1'),
      army: [{ ship: 'SWARM', level: 1, hpLost: 0 }],
    };
    expect(tutorialStep(backwards, {}, 0)).toBe('TOWER');
    expect(tutorialStep(add(backwards, 'BASTION', 'b1'), {}, 0)).toBe('PRACTICE');

    // Skip always exits immediately
    expect(tutorialStep(start(), { skipped: true }, 0)).toBeNull();

    // Veteran KM 2+ bases never trigger onboarding
    const d = start();
    const km2: BaseDoc = {
      ...d,
      econ: { ...d.econ, buildings: d.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 2 } : b)) },
    };
    expect(tutorialStep(km2, {}, 0)).toBeNull();
  });

  it('waits while level-0 onboarding buildings finish so players never hit NO_BUILDER or NO_ROOM, and allows Step 5 collect at >= 1 stock', () => {
    const d = start();
    // Bastion still building (level 0) stays on TOWER in waiting state with no premature Shop CTA
    const buildingBastion: BaseDoc = {
      ...d,
      econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'b1', type: 'BASTION', level: 0, upgradeEndsAt: T0 + 5_000 }] },
    };
    expect(tutorialStep(buildingBastion, {}, 0)).toBe('TOWER');
    expect(tutorialWaiting('TOWER', buildingBastion)).toBe(true);
    expect(tutorialFocusControl('TOWER', buildingBastion)).toBeNull();
    expect(tutorialShopTab('TOWER', buildingBastion)).toBeNull();

    // Fleet Hangar still building (level 0) stays on ARMY WAIT rather than jumping to TRAIN (which would fail with NO_ROOM)
    const withYard = add(add(d, 'BASTION', 'b1'), 'SHIPYARD', 'sy1');
    const buildingHangar: BaseDoc = {
      ...withYard,
      econ: { ...withYard.econ, buildings: [...withYard.econ.buildings, { id: 'fh1', type: 'FLEET_HANGAR', level: 0, upgradeEndsAt: T0 + 60_000 }] },
    };
    expect(tutorialStep(buildingHangar, {}, 0)).toBe('ARMY');
    expect(armySubStep(buildingHangar)).toBe('WAIT');
    expect(tutorialWaiting('ARMY', buildingHangar)).toBe(true);
    expect(tutorialFocusControl('ARMY', buildingHangar)).toBeNull();

    // Step 5 (COLLECT): after just 2 minutes (far below 10% WORTH_A_TAP = 72 min), minFill=0 offers collect immediately
    const twoMinLater = settleDoc(starterBase(T0), T0 + 120_000);
    const normalMachines = machinesOf(twoMinLater, T0 + 120_000);
    const collectLessonMachines = machinesOf(twoMinLater, T0 + 120_000, 0);
    expect(normalMachines.find((m) => m.type === 'ALLOY_REFINERY')?.collect).toBeNull();
    expect(collectLessonMachines.find((m) => m.type === 'ALLOY_REFINERY')?.collect?.amount).toBeGreaterThanOrEqual(1);
  });
});

describe('v2 practice raid (neutral outpost)', () => {
  it('lends five Swarms and the neutral outpost falls to them: the first raid is a 3-star win', () => {
    expect(PRACTICE_FLEET.filter((s) => s.ship === 'SWARM')).toHaveLength(5);
    const s = practiceSession();
    expect(s.phase).toBe('SCOUT');
    chooseSide(s, 'W');
    practiceBattle(s);
    expect(s.phase).toBe('LIVE');
    expect(s.battle!.side).toBe('W');
    for (let i = 0; i < 400 && !s.battle!.finished; i++) advanceLive(s, 1000);
    expect(liveScore(s.siege!).stars).toBe(3);
  });
});
