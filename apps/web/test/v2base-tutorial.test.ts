import { describe, expect, it } from 'vitest';
import { settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { advanceLive, chooseSide } from '../src/v2base/liveRaid.js';
import {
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
} from '../src/v2base/tutorial.js';
import { machinesOf } from '../src/v2base/machines.js';
import { liveScore } from '../src/v2base/siegeView.js';

/**
 * CoC-style NPC onboarding (owner 2026-12-20; DF-04, DF-10, PE-01, PE-10):
 * Guest sandbox base (INTRO -> TOWER -> FINISH_TOWER -> SHIPYARD -> FINISH_SHIPYARD ->
 * HANGAR -> FINISH_HANGAR -> TRAIN -> PRACTICE [auth gate]) -> Real account continuation
 * (PRACTICE 3-star raid -> DOCK -> COLLECT -> WELCOME Day 1 claim).
 */
const T0 = Date.UTC(2026, 11, 20);
const start = (): BaseDoc => settleDoc(starterBase(T0), T0);
const add = (d: BaseDoc, type: 'BUILDER_DOCK' | 'BASTION' | 'SHIPYARD' | 'FLEET_HANGAR', id: string, level = 1): BaseDoc =>
  ({ ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id, type, level, ...(level === 0 ? { upgradeEndsAt: T0 + 60_000 } : {}) }] } });

describe('v2 CoC-style NPC onboarding', () => {
  it('walks through INTRO -> TOWER/FINISH -> SHIPYARD/FINISH -> HANGAR/FINISH -> TRAIN -> PRACTICE -> DOCK -> COLLECT -> WELCOME', () => {
    expect(tutorialOn()).toBe(true);
    expect(TUTORIAL_STEPS).toEqual([
      'INTRO', 'TOWER', 'FINISH_TOWER', 'SHIPYARD', 'FINISH_SHIPYARD',
      'HANGAR', 'FINISH_HANGAR', 'TRAIN', 'PRACTICE', 'DOCK', 'COLLECT', 'WELCOME',
    ]);

    const d = start();
    // 0. INTRO on fresh base
    expect(tutorialStep(d, {}, 0)).toBe('INTRO');
    expect(tutorialFocusControl('INTRO')).toBe('INTRO');
    expect(tutorialChapter('INTRO')).toBe(1);

    // 1. TOWER -> FINISH_TOWER (gem instant finish)
    expect(tutorialStep(d, { introDone: true }, 0)).toBe('TOWER');
    expect(tutorialFocusControl('TOWER')).toBe('BUILD');
    expect(tutorialShopTab('TOWER')).toBe('DEFENSE');
    expect(tutorialBuildTarget('TOWER')).toBe('BASTION');

    const buildingBastion = add(d, 'BASTION', 'b1', 0);
    expect(tutorialStep(buildingBastion, { introDone: true }, 0)).toBe('FINISH_TOWER');
    expect(tutorialFocusControl('FINISH_TOWER')).toBe('FINISH');
    expect(tutorialFinishType('FINISH_TOWER')).toBe('BASTION');
    expect(tutorialBuildingId('FINISH_TOWER', buildingBastion)).toBe('b1');

    // 2. SHIPYARD -> FINISH_SHIPYARD
    const towered = add(d, 'BASTION', 'b1');
    expect(tutorialStep(towered, { introDone: true }, 0)).toBe('SHIPYARD');
    expect(tutorialShopTab('SHIPYARD')).toBe('ARMY');
    expect(tutorialBuildTarget('SHIPYARD')).toBe('SHIPYARD');

    const buildingYard = add(towered, 'SHIPYARD', 'sy1', 0);
    expect(tutorialStep(buildingYard, { introDone: true }, 0)).toBe('FINISH_SHIPYARD');
    expect(tutorialBuildingId('FINISH_SHIPYARD', buildingYard)).toBe('sy1');

    // 3. HANGAR -> FINISH_HANGAR (60s -> 1 gem finish)
    const withYard = add(towered, 'SHIPYARD', 'sy1');
    expect(tutorialStep(withYard, { introDone: true }, 0)).toBe('HANGAR');
    expect(tutorialBuildTarget('HANGAR')).toBe('FLEET_HANGAR');

    const buildingHangar = add(withYard, 'FLEET_HANGAR', 'fh1', 0);
    expect(tutorialStep(buildingHangar, { introDone: true }, 0)).toBe('FINISH_HANGAR');
    expect(tutorialFocusControl('FINISH_HANGAR')).toBe('FINISH');
    expect(tutorialBuildingId('FINISH_HANGAR', buildingHangar)).toBe('fh1');

    // 4. TRAIN (Swarm)
    const withHangar = add(withYard, 'FLEET_HANGAR', 'fh1');
    expect(tutorialStep(withHangar, { introDone: true }, 0)).toBe('TRAIN');
    expect(tutorialFocusControl('TRAIN')).toBe('ARMY');
    expect(tutorialShopTab('TRAIN')).toBeNull();

    // 5. PRACTICE (auth gate in sandbox -> 3-star raid on real account)
    const training: BaseDoc = { ...withHangar, training: [{ ship: 'SWARM', paid: 200, seconds: 20, readyAt: T0 + 20_000 }] };
    expect(tutorialStep(training, { introDone: true }, 0)).toBe('PRACTICE');
    expect(tutorialFocusControl('PRACTICE')).toBe('ATTACK');

    // 6. DOCK (2nd builder drone)
    expect(tutorialStep(training, { introDone: true, practiced: true }, 0)).toBe('DOCK');
    expect(tutorialFocusControl('DOCK')).toBe('BUILD');
    expect(tutorialShopTab('DOCK')).toBe('RESOURCES');
    expect(tutorialBuildTarget('DOCK')).toBe('BUILDER_DOCK');

    // 7. COLLECT
    const docked = add(training, 'BUILDER_DOCK', 'dock2');
    expect(tutorialStep(docked, { introDone: true, practiced: true }, 0)).toBe('COLLECT');
    expect(tutorialFocusControl('COLLECT')).toBe('COLLECT');
    expect(tutorialBuildingId('COLLECT', docked)).toBe('ref1');

    // 8. WELCOME -> complete
    expect(tutorialStep(docked, { introDone: true, practiced: true, collected: true }, 0)).toBe('WELCOME');
    expect(tutorialFocusControl('WELCOME')).toBe('WELCOME');
    expect(tutorialStep(docked, { introDone: true, practiced: true, collected: true }, 1)).toBeNull();
    expect(tutorialStep(docked, { introDone: true, practiced: true, collected: true, welcomeDone: true }, 0)).toBeNull();
  });

  it('handles out-of-order play without soft-locking, respects Skip, and never opens on KM 2+ bases', () => {
    const backwards: BaseDoc = {
      ...add(add(start(), 'SHIPYARD', 'sy1'), 'FLEET_HANGAR', 'fh1'),
      army: [{ ship: 'SWARM', level: 1, hpLost: 0 }],
    };
    expect(tutorialStep(backwards, {}, 0)).toBe('TOWER');
    expect(tutorialStep(add(backwards, 'BASTION', 'b1'), {}, 0)).toBe('PRACTICE');

    expect(tutorialStep(start(), { skipped: true }, 0)).toBeNull();

    const d = start();
    const km2: BaseDoc = {
      ...d,
      econ: { ...d.econ, buildings: d.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 2 } : b)) },
    };
    expect(tutorialStep(km2, {}, 0)).toBeNull();
  });

  it('allows COLLECT at >= 1 stock even after 2 minutes of play', () => {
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
