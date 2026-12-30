import { describe, expect, it } from 'vitest';
import type { FieldEvent } from '@astera/rules/siege2d';
import type { TFunction } from 'i18next';
import { deedsOf, newTally, storyOf, tallyField } from '../src/v2base/fieldStory.js';
import i18n from '../src/i18n/index.js';
import { momentWords } from '../src/v2base/momentWords.js';
import { storyLines } from '../src/v2base/RaidEnd.js';

/**
 * THE BATTLE'S REPORT CARD (savaş kalbi §5.3, S0.4; GF-05 / UI-07: the player learns why it went so): what did the most
 * harm, what the Shields stopped, and the moment that decided it.
 */
const ships = [
  { idx: 0, ship: 'SNIPER' as const, team: 'ATTACK' as const, fleetIdx: 0, alive: true },
  { idx: 1, ship: 'SWARM' as const, team: 'ATTACK' as const, fleetIdx: 1, alive: true },
  { idx: 2, ship: 'SHIELD' as const, team: 'ATTACK' as const, fleetIdx: 2, alive: true },
  { idx: 3, ship: 'SNIPER' as const, team: 'DEFENSE' as const, fleetIdx: 3, alive: true },
  { idx: 4, ship: 'SNIPER' as const, team: 'DEFENSE' as const, fleetIdx: 4, alive: true },
  { idx: 5, ship: 'SNIPER' as const, team: 'DEFENSE' as const, fleetIdx: 5, alive: true },
  { idx: 6, ship: 'SHIELD' as const, team: 'DEFENSE' as const, fleetIdx: 6, alive: true },
];

function run(steps: [number, FieldEvent[]][], list: Parameters<typeof tallyField>[3] = ships) {
  const t = newTally();
  const dead = new Set<number>();
  for (const [tick, events] of steps) {
    for (const e of events) if (e.kind === 'DOWN') dead.add(e.to);
    tallyField(t, tick, events, list.map((s) => ({ ...s, alive: !dead.has(s.idx) })));
  }
  return t;
}

describe('v2 battle report card', () => {
  it('tells the Commander Ship by its own name, never by the ship it borrows its moves from (phase 14)', () => {
    const list = [...ships, { idx: 7, ship: 'SHREDDER' as const, commander: 'KILAVUZ' as const, team: 'ATTACK' as const, fleetIdx: -1, alive: true }];
    const t = run([[10, [{ kind: 'HIT', by: 7, to: 3, amount: 90 }, { kind: 'DOWN', to: 3 }]], [12, [{ kind: 'HIT', by: 7, to: 4, amount: 90 }, { kind: 'DOWN', to: 4 }]]], list);
    const fallen = run([[10, [{ kind: 'HIT', by: 3, to: 7, amount: 90 }, { kind: 'DOWN', to: 7 }]]], list).downs[0];
    expect(fallen).toMatchObject({ ship: 'KILAVUZ' });
    const story = storyOf(t, 'ATTACK');
    expect(story.top).toEqual({ ship: 'KILAVUZ', amount: 180 });
    expect(story.moment).toMatchObject({ by: 'KILAVUZ' });
    expect(storyLines(story, 'ATTACK', i18n.t).join()).toContain(i18n.t('base2.commander.hulls.KILAVUZ.name'));
    expect(momentWords(story.moment!, 'ATTACK', i18n.t)).toContain(i18n.t('base2.commander.hulls.KILAVUZ.name'));
  });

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
    expect(storyOf(t, 'ATTACK').moment).toMatchObject({ tick: 420, team: 'DEFENSE', ship: 'SNIPER', lost: 3, overload: true });
  });

  it('a lone loss decides nothing; a battle with no events has an empty card', () => {
    expect(storyOf(run([[30, [{ kind: 'DOWN', to: 1 }]]]), 'ATTACK').moment).toBeNull();
    expect(storyOf(newTally(), 'ATTACK')).toEqual({ top: null, blocked: 0, deflected: 0, shrapnel: 0, moment: null });
  });

  it('losses far apart are not one moment, and a Shield lost long before does not count', () => {
    const t = run([[0, [{ kind: 'OVERLOAD', to: 2 }]], [300, [{ kind: 'DOWN', to: 0 }]], [500, [{ kind: 'DOWN', to: 1 }]]]);
    expect(storyOf(t, 'ATTACK').moment).toBeNull();
    const u = run([[0, [{ kind: 'OVERLOAD', to: 6 }]], [300, [{ kind: 'DOWN', to: 3 }, { kind: 'DOWN', to: 4 }]]]);
    expect(storyOf(u, 'ATTACK').moment).toMatchObject({ tick: 300, team: 'DEFENSE', ship: 'SNIPER', lost: 2, overload: false });
  });

  /** v5.0: harm comes by ways that are not a gun's own shot at the ship that falls. */
  const fell = (events: FieldEvent[][]) => run(events.map((e, i) => [100 + i, e]), [...ships, { idx: 7, ship: 'MIRROR', team: 'DEFENSE', fleetIdx: 7, alive: true }, { idx: 8, ship: 'LANCER', team: 'DEFENSE', fleetIdx: 8, alive: true }]).downs.map((d) => d.by);

  it('a shot a Mirror sent back is the Mirror’s', () => {
    expect(fell([[{ kind: 'REFLECT', by: 7, to: 0, flight: 3 }], [{ kind: 'HIT', by: 7, to: 0, amount: 50 }, { kind: 'DOWN', to: 0 }]])).toEqual([{ type: 'MIRROR', id: 7 }]);
  });

  it('a ship felled by the harm of the one it is tethered to was felled by who struck that one', () => {
    // 3 struck ship 1 long ago; now 8 strikes ship 0, and the share of it fells ship 1
    expect(fell([[{ kind: 'HIT', by: 3, to: 1, amount: 5 }], [{ kind: 'HIT', by: 8, to: 0, amount: 90 }, { kind: 'TETHER', from: 0, to: 1, amount: 30 }, { kind: 'DOWN', to: 1 }]])).toEqual([{ type: 'LANCER', id: 8 }]);
    // struck itself in the same instant, its own shooter is the one
    expect(fell([[{ kind: 'HIT', by: 3, to: 1, amount: 60 }, { kind: 'HIT', by: 8, to: 0, amount: 90 }, { kind: 'TETHER', from: 0, to: 1, amount: 30 }, { kind: 'DOWN', to: 1 }]])).toEqual([{ type: 'SNIPER', id: 3 }]);
  });

  it('a hit a plate swallowed fells nobody', () => {
    expect(fell([[{ kind: 'HIT', by: 8, to: 0, amount: 90 }, { kind: 'PLATE', by: 3, to: 0, left: 0 }, { kind: 'DOWN', to: 0 }]])).toEqual([{ type: 'LANCER', id: 8 }]);
  });

  it('a Swarm of three drones, all down, is one ship lost', () => {
    const drones = [1, 2, 3].map((idx) => ({ idx, ship: 'SWARM' as const, team: 'DEFENSE' as const, fleetIdx: 0, alive: true }));
    const t = run([[30, [{ kind: 'DOWN', to: 1 }]], [40, [{ kind: 'DOWN', to: 2 }]], [50, [{ kind: 'DOWN', to: 3 }]]], [ships[0]!, ...drones]);
    expect(t.downs).toHaveLength(1);
  });

  /** D2-2 (owner 2026-12-22): "The enemy lost 6 Swarm" was one Swarm of five craft, a Bulwark and a Sniper. */
  const mixed = [
    { ...ships[0]!, idx: 0, fleetIdx: 0 },
    ...[1, 2, 3, 4, 5].map((idx) => ({ idx, ship: 'SWARM' as const, team: 'DEFENSE' as const, fleetIdx: 0, alive: true })),
    { idx: 6, ship: 'SHIELD' as const, team: 'DEFENSE' as const, fleetIdx: 1, alive: true },
    { idx: 7, ship: 'SNIPER' as const, team: 'DEFENSE' as const, fleetIdx: 2, alive: true },
  ];
  const down = (...idx: number[]): FieldEvent[] => idx.map((to) => ({ kind: 'DOWN', to }));

  it('counts ships as their cards do, a Swarm once with its last craft, and names no type when several fell', () => {
    const t = run([[100, down(1, 2)], [110, down(3, 6)], [120, down(4, 5)], [130, down(7)]], mixed);
    expect(storyOf(t, 'ATTACK').moment).toMatchObject({ tick: 110, team: 'DEFENSE', ship: null, lost: 3, overload: false });
    expect(storyOf(run([[100, down(1, 2, 3, 4)], [110, down(6)]], mixed), 'ATTACK').moment, 'a Swarm still flying is not lost').toBeNull();
  });

  it('writes "ships" for a mixed loss and the type’s name for one of its own', () => {
    const t = ((key: string, v?: Record<string, unknown>) => (key.startsWith('base2.live.storyKilled') || key.startsWith('base2.live.storyLost') ? `${key} ${String(v?.count)} ${String(v?.ship)}` : key)) as unknown as TFunction;
    const line = (ship: 'SNIPER' | null) => storyLines({ top: null, blocked: 0, deflected: 0, shrapnel: 0, moment: { tick: 30, team: 'DEFENSE', ship, lost: 3, overload: false, by: null } }, 'ATTACK', t);
    expect(line(null)).toEqual(['base2.live.storyKilled 3 base2.live.storyShips']);
    expect(line('SNIPER')).toEqual(['base2.live.storyKilled 3 base2.ships.SNIPER']);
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

  it('counts a Swarm brought down as one, for whoever struck its last craft', () => {
    const five = [{ ...ships[0]!, idx: 0 }, { ...ships[1]!, idx: 9, fleetIdx: 1 }, ...[1, 2, 3, 4, 5].map((idx) => ({ idx, ship: 'SWARM' as const, team: 'DEFENSE' as const, fleetIdx: 0, alive: true }))];
    const t = run([
      [10, [{ kind: 'HIT', by: 9, to: 1, amount: 9 }, { kind: 'DOWN', to: 1 }, { kind: 'HIT', by: 9, to: 2, amount: 9 }, { kind: 'DOWN', to: 2 }]],
      [20, [3, 4, 5].flatMap((to): FieldEvent[] => [{ kind: 'HIT', by: 0, to, amount: 9 }, { kind: 'DOWN', to }])],
    ], five);
    expect(deedsOf(t, 'ATTACK').SNIPER?.kills).toBe(1);
    expect(deedsOf(t, 'ATTACK').SWARM?.kills ?? 0).toBe(0);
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
