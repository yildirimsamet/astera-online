import { describe, expect, it } from 'vitest';
import type { FieldEvent } from '@astera/rules/siege2d';
import { newTally, storyOf, tallyField } from '../src/v2base/fieldStory.js';

/**
 * THE BATTLE'S REPORT CARD (savaş kalbi §5.3, S0.4; GF-05 / UI-07: the player learns why it went so): what did the most
 * harm, what the Shields stopped, and the moment that decided it.
 */
const ships = [
  { idx: 0, ship: 'SNIPER' as const, team: 'ATTACK' as const },
  { idx: 1, ship: 'SWARM' as const, team: 'ATTACK' as const },
  { idx: 2, ship: 'SHIELD' as const, team: 'ATTACK' as const },
  { idx: 3, ship: 'SNIPER' as const, team: 'DEFENSE' as const },
  { idx: 4, ship: 'SNIPER' as const, team: 'DEFENSE' as const },
  { idx: 5, ship: 'SNIPER' as const, team: 'DEFENSE' as const },
  { idx: 6, ship: 'SHIELD' as const, team: 'DEFENSE' as const },
];

function run(steps: [number, FieldEvent[]][]) {
  const t = newTally();
  for (const [tick, events] of steps) tallyField(t, tick, events, ships);
  return t;
}

describe('v2 battle report card', () => {
  it('names the ship type that did a side the most harm, with how much', () => {
    const t = run([
      [10, [{ kind: 'HIT', by: 0, to: 3, amount: 40 }, { kind: 'HIT', by: 1, to: 3, amount: 25 }]],
      [20, [{ kind: 'HIT', by: 1, to: 4, amount: 30 }, { kind: 'HIT', by: 3, to: 0, amount: 90 }]],
    ]);
    expect(storyOf(t, 'ATTACK').top).toEqual({ ship: 'SWARM', amount: 55 });
    expect(storyOf(t, 'DEFENSE').top).toEqual({ ship: 'SNIPER', amount: 90 });
  });

  it('counts the shots a side\'s Shields stopped', () => {
    const t = run([[5, [{ kind: 'BLOCK', by: 3, to: 2, meant: 0, flight: 4 }, { kind: 'BLOCK', by: 4, to: 2, meant: 1, flight: 4 }, { kind: 'BLOCK', by: 0, to: 6, meant: 3, flight: 4 }]]]);
    expect(storyOf(t, 'ATTACK').blocked).toBe(2);
    expect(storyOf(t, 'DEFENSE').blocked).toBe(1);
  });

  it('the deciding moment is the 3 seconds a side lost the most, with a Shield down just before it told', () => {
    const t = run([
      [30, [{ kind: 'DOWN', to: 1 }]],
      [400, [{ kind: 'OVERLOAD', to: 6 }]],
      [420, [{ kind: 'DOWN', to: 3 }]],
      [450, [{ kind: 'DOWN', to: 4 }]],
      [500, [{ kind: 'DOWN', to: 5 }]],
    ]);
    expect(storyOf(t, 'ATTACK').moment).toEqual({ tick: 420, team: 'DEFENSE', ship: 'SNIPER', lost: 3, overload: true });
  });

  it('a lone loss decides nothing; a battle with no events has an empty card', () => {
    expect(storyOf(run([[30, [{ kind: 'DOWN', to: 1 }]]]), 'ATTACK').moment).toBeNull();
    expect(storyOf(newTally(), 'ATTACK')).toEqual({ top: null, blocked: 0, moment: null });
  });

  it('losses far apart are not one moment, and a Shield lost long before does not count', () => {
    const t = run([[0, [{ kind: 'OVERLOAD', to: 2 }]], [300, [{ kind: 'DOWN', to: 0 }]], [500, [{ kind: 'DOWN', to: 1 }]]]);
    expect(storyOf(t, 'ATTACK').moment).toBeNull();
    const u = run([[0, [{ kind: 'OVERLOAD', to: 6 }]], [300, [{ kind: 'DOWN', to: 3 }, { kind: 'DOWN', to: 4 }]]]);
    expect(storyOf(u, 'ATTACK').moment).toEqual({ tick: 300, team: 'DEFENSE', ship: 'SNIPER', lost: 2, overload: false });
  });
});
