import { describe, expect, it } from 'vitest';
import type { FieldEvent } from '@astera/rules/siege2d';
import type { TFunction } from 'i18next';
import { deedsOf, newTally, storyOf, tallyField } from '../src/v2base/fieldStory.js';
import { storyLines } from '../src/v2base/RaidEnd.js';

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
    const t = run([[5, [{ kind: 'BLOCK', by: 3, to: 2, meant: 0, flight: 4, x: 0, y: 0 }, { kind: 'BLOCK', by: 4, to: 2, meant: 1, flight: 4, x: 0, y: 0 }, { kind: 'BLOCK', by: 0, to: 6, meant: 3, flight: 4, x: 0, y: 0 }]]]);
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
    expect(storyOf(newTally(), 'ATTACK')).toEqual({ top: null, blocked: 0, deflected: 0, shrapnel: 0, moment: null });
  });

  it('losses far apart are not one moment, and a Shield lost long before does not count', () => {
    const t = run([[0, [{ kind: 'OVERLOAD', to: 2 }]], [300, [{ kind: 'DOWN', to: 0 }]], [500, [{ kind: 'DOWN', to: 1 }]]]);
    expect(storyOf(t, 'ATTACK').moment).toBeNull();
    const u = run([[0, [{ kind: 'OVERLOAD', to: 6 }]], [300, [{ kind: 'DOWN', to: 3 }, { kind: 'DOWN', to: 4 }]]]);
    expect(storyOf(u, 'ATTACK').moment).toEqual({ tick: 300, team: 'DEFENSE', ship: 'SNIPER', lost: 2, overload: false });
  });

  it('adds what a side’s armour shrugged off and how much its shrapnel did (Faz 4)', () => {
    const t = run([
      [10, [{ kind: 'DEFLECT', by: 3, to: 0, absorbed: 12.4 }, { kind: 'DEFLECT', by: 4, to: 0, absorbed: 8 }, { kind: 'DEFLECT', by: 0, to: 3, absorbed: 5 }]],
      [20, [{ kind: 'HIT', by: 1, to: 3, amount: 22 }, { kind: 'HIT', by: 1, to: 4, amount: 22 }, { kind: 'SHRAPNEL', by: 1, x: 10, y: 30, radius: 6 }]],
      [30, [{ kind: 'HIT', by: 1, to: 5, amount: 9 }]],
    ]);
    expect(storyOf(t, 'ATTACK')).toMatchObject({ deflected: 20, shrapnel: 44 });
    expect(storyOf(t, 'DEFENSE')).toMatchObject({ deflected: 5, shrapnel: 0 });
  });

  it('the card says the armour and shrapnel lines only when they happened', () => {
    const t = ((key: string, v?: Record<string, unknown>) => `${key}:${JSON.stringify(v ?? {})}`) as unknown as TFunction;
    const lines = storyLines({ top: null, blocked: 0, deflected: 1234, shrapnel: 56, moment: null }, 'ATTACK', t);
    expect(lines).toEqual(['base2.live.storyDeflected:{"amount":"1,234"}', 'base2.live.storyShrapnel:{"amount":"56"}']);
    expect(storyLines({ top: null, blocked: 0, deflected: 0, shrapnel: 0, moment: null }, 'ATTACK', t)).toEqual([]);
  });
});


/**
 * EACH SHIP'S PART (owner 2026-12-17: "hangi gemi ne yaptı, ne kadar vurdu, ne kadar heal attı"): what each ship type of a
 * side did on the field — the harm it did and took, what it mended, the rounds its barriers stopped, what its armour
 * shrugged off, and the ships it finished.
 */
describe('v2 battle report: each ship type\'s part', () => {
  it('adds the harm a type did and the harm it took', () => {
    const t = run([[10, [{ kind: 'HIT', by: 0, to: 3, amount: 40 }, { kind: 'HIT', by: 0, to: 4, amount: 10 }, { kind: 'HIT', by: 3, to: 1, amount: 25 }]]]);
    expect(deedsOf(t, 'ATTACK').SNIPER).toMatchObject({ dealt: 50, taken: 0 });
    expect(deedsOf(t, 'ATTACK').SWARM).toMatchObject({ dealt: 0, taken: 25 });
    expect(deedsOf(t, 'DEFENSE').SNIPER).toMatchObject({ dealt: 25, taken: 50 });
  });

  it('adds what a type mended, the rounds its barriers stopped and the harm its armour shrugged off', () => {
    const t = run([[5, [
      { kind: 'HEAL', by: 2, to: 0, amount: 12 }, { kind: 'HEAL', by: 2, to: 1, amount: 8 },
      { kind: 'BLOCK', by: 3, to: 2, meant: 0, flight: 4, x: 0, y: 0 }, { kind: 'DEFLECT', by: 3, to: 2, absorbed: 9 },
    ]]]);
    expect(deedsOf(t, 'ATTACK').SHIELD).toMatchObject({ healed: 20, blocked: 1, absorbed: 9 });
  });

  it('gives a ship\'s fall to the type that struck it last; one that fell to nothing is no one\'s', () => {
    const t = run([
      [10, [{ kind: 'HIT', by: 1, to: 3, amount: 5 }]],
      [11, [{ kind: 'HIT', by: 0, to: 3, amount: 50 }, { kind: 'DOWN', to: 3 }]],
      [12, [{ kind: 'DOWN', to: 4 }]],
    ]);
    expect(deedsOf(t, 'ATTACK').SNIPER?.kills).toBe(1);
    expect(deedsOf(t, 'ATTACK').SWARM?.kills ?? 0).toBe(0);
  });
});
