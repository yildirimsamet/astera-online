import { describe, expect, it } from 'vitest';
import { settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { advanceLive, chooseSide } from '../src/v2base/liveRaid.js';
import { PRACTICE_FLEET, practiceBattle, practiceSession, tutorialStep } from '../src/v2base/tutorial.js';
import { liveScore } from '../src/v2base/siegeView.js';

/**
 * v2 STEP 4.9 (notebook §10.7; plan §3.4, "KM 1 → KM 2" tutorial; DF-04, DF-10). Five lessons,
 * one idea each, read from the base itself so a commander who already did one skips it: the
 * second builder drone, a Bastion, collecting, a practice raid on a pirate outpost, Command
 * Center 2. It can be skipped; once done it is gone.
 */
const T0 = Date.UTC(2026, 11, 2);
const start = (): BaseDoc => settleDoc(starterBase(T0), T0);
const add = (d: BaseDoc, type: 'BUILDER_DOCK' | 'BASTION', id: string): BaseDoc =>
  ({ ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id, type, level: 1 }] } });

describe('v2 tutorial steps', () => {
  it('starts with the second drone and goes lesson by lesson', () => {
    const d = start();
    expect(tutorialStep(d, {})).toBe('DOCK');
    const docked = add(d, 'BUILDER_DOCK', 'dock2');
    expect(tutorialStep(docked, {})).toBe('TOWER');
    const towered = add(docked, 'BASTION', 'b1');
    expect(tutorialStep(towered, {})).toBe('COLLECT');
    expect(tutorialStep(towered, { collected: true })).toBe('PRACTICE');
    expect(tutorialStep(towered, { collected: true, practiced: true })).toBe('KM2');
    const km2 = { ...towered, econ: { ...towered.econ, buildings: towered.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 2 } : b)) } };
    expect(tutorialStep(km2, { collected: true, practiced: true })).toBeNull();
  });

  it('skips a lesson the base shows is learnt, and all of them once skipped or past Command Center 1', () => {
    expect(tutorialStep(add(start(), 'BASTION', 'b1'), {})).toBe('DOCK');
    expect(tutorialStep(start(), { skipped: true })).toBeNull();
    const d = start();
    const km3 = { ...d, econ: { ...d.econ, buildings: d.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 3 } : b)) } };
    expect(tutorialStep(km3, {})).toBeNull();
  });
});

describe('v2 practice raid', () => {
  it('lends five Swarms and the pirate outpost falls to them: the first raid is a win', () => {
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
