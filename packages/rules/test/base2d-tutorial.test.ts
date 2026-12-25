import { describe, expect, it } from 'vitest';
import { starterBase, tutorialOver, type BaseDoc, type TutorialMarks } from '../src/base2d/index.js';

/** Past the first lessons, read off the base alone: the phone's own rule (`apps/web/src/v2base/tutorial.ts` `tutorialStep`). */
describe('the tutorial is over', () => {
  const base = (tutorial: TutorialMarks = {}, commandCenter = 1, docks = 1): BaseDoc => {
    const doc = starterBase(0);
    const buildings = doc.econ.buildings.flatMap((b) => b.type === 'COMMAND_CENTER' ? [{ ...b, level: commandCenter }]
      : Array.from({ length: docks }, (_, i) => ({ ...b, id: `dock${String(i)}` })));
    return { ...doc, econ: { ...doc.econ, buildings }, tutorial };
  };

  it('not on a new base, nor half way through the lessons', () => {
    expect(tutorialOver(starterBase(0))).toBe(false);
    expect(tutorialOver(base({ introDone: true, collected: true }))).toBe(false);
    expect(tutorialOver(base({ introDone: true, collected: true, practiced: true })), 'the second Builder Dock is a lesson').toBe(false);
    expect(tutorialOver(base({}, 1, 2)), 'a dock without the practice battle').toBe(false);
  });

  it('once it was skipped, its last lesson passed, or Command Center 2 stands', () => {
    expect(tutorialOver(base({ skipped: true }))).toBe(true);
    expect(tutorialOver(base({ welcomeDone: true }))).toBe(true);
    expect(tutorialOver(base({}, 2))).toBe(true);
  });

  it('with the practice battle fought and the second dock up: only the welcome gift is left, and its opening may be kept elsewhere', () => {
    expect(tutorialOver(base({ practiced: true }, 1, 2))).toBe(true);
  });
});
