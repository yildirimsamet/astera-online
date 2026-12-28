import { describe, expect, it } from 'vitest';
import {
  FIELD_FOCUS_GAP_S, FIELD_FOCUS_MAX, MEYDAN, createBattle, focusShips, formationPlaces, hashBattle, isFocusCommand, runBattle,
  sampleKm5Base, sampleShips, stepBattle, validateBattle, type BattleCommand, type BattleState, type FieldShip, type FleetShip, type FocusCommand, type Formation,
} from '../src/siege2d/index.js';

/**
 * THE FIELD'S FOCUS ORDER (owner 2026-12-15, docs/meydan-odak-emri-plani-2026-12-15.md; changes the 2026-12-06 "the fleets
 * fight the field on their own"). While the fleets fight on the field the attacker may, a few times, point a group of
 * their ships at a group of the home fleet; the rest of the time the fleet's mind fights it.
 */
const FLEET: FleetShip[] = [...sampleShips('HUNTER', 3, 4), ...sampleShips('SNIPER', 3, 3), ...sampleShips('BULWARK', 3, 2)];
const HELD = [{ buildingId: 'fh1', ships: [...sampleShips('REPAIR', 3, 2), ...sampleShips('BULWARK', 3, 3), ...sampleShips('SNIPER', 3, 2)] }];
const plan = { tick: 0 as const, side: 'S' as const, places: formationPlaces(FLEET, 'STANDARD', 'ATTACK') };
const battle = (formation: Formation = 'STANDARD'): BattleState => createBattle({ layout: sampleKm5Base(), seed: 4, fleet: FLEET, plan, held: HELD, formation });
const HUNTERS = [0, 1, 2, 3];
const REPAIRERS = [0, 1];
const second = MEYDAN.tickRate;
const focus = (tick: number, ships = HUNTERS, foes = REPAIRERS): FocusCommand => ({ tick, ships, foes });

describe('the focus order: what may be sent (R1, R2)', () => {
  const cmds = (...rest: BattleCommand[]): BattleCommand[] => [plan, ...rest];

  it('is told apart from a siege order by what it points at', () => {
    expect(isFocusCommand(focus(0))).toBe(true);
    expect(isFocusCommand({ tick: 0, ships: [0], building: 'cc' })).toBe(false);
  });

  it('takes known ships to known foes, each once, some of each', () => {
    expect(validateBattle(cmds(focus(10)), FLEET, {}, HELD)).toEqual({ ok: true });
    for (const bad of [focus(10, []), focus(10, HUNTERS, []), focus(10, [0, 0]), focus(10, HUNTERS, [1, 1]), focus(10, [99]), focus(10, HUNTERS, [-1]), focus(10, [0.5])]) {
      expect(validateBattle(cmds(bad), FLEET, {}, HELD), JSON.stringify(bad)).toMatchObject({ ok: false, code: 'BAD_FOCUS' });
    }
  });

  it(`at most ${FIELD_FOCUS_MAX} a battle, at least ${FIELD_FOCUS_GAP_S} s apart`, () => {
    const gap = FIELD_FOCUS_GAP_S * second;
    const spaced = Array.from({ length: FIELD_FOCUS_MAX }, (_, i) => focus(10 + i * gap));
    expect(validateBattle(cmds(...spaced), FLEET, {}, HELD)).toEqual({ ok: true });
    expect(validateBattle(cmds(...spaced, focus(10 + FIELD_FOCUS_MAX * gap)), FLEET, {}, HELD)).toMatchObject({ ok: false, code: 'TOO_MANY_FOCUS' });
    expect(validateBattle(cmds(focus(10), focus(10 + gap - 1)), FLEET, {}, HELD)).toMatchObject({ ok: false, code: 'FOCUS_TOO_SOON' });
  });
});

describe('the focus order on the field (R3, R4)', () => {
  const foeBodies = (b: BattleState, foes: readonly number[]) => b.field.ships.filter((u) => u.team === 'DEFENSE' && foes.includes(u.fleetIdx));

  it('the ships told shoot the group named, nearest first, the others keep their own minds', () => {
    const b = battle();
    focusShips(b, focus(0));
    let seen = 0;
    for (let i = 0; i < 12 * second && b.phase === 'FIELD'; i++) {
      stepBattle(b);
      const named = new Set(foeBodies(b, REPAIRERS).filter((u) => u.alive).map((u) => u.idx));
      if (named.size === 0) break;
      for (const u of b.field.ships) {
        if (u.team !== 'ATTACK' || !u.alive || !HUNTERS.includes(u.fleetIdx) || u.target < 0) continue;
        expect(named.has(u.target), `hunter ${u.idx} at ${u.target}`).toBe(true);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  /**
   * docs/gemi-zekasi-incelemesi-2026-12-22.md M3: sent past the foe's front, ships with a short reach held their fire 41–57 %
   * of the time with foes in it, and an order lost more than it won. The mark stays the group named; the gun does not wait.
   */
  it('on their way to the group they fire at what comes into their reach (owner 2026-12-22)', () => {
    const b = battle();
    const told = [...HUNTERS, 7, 8];
    focusShips(b, focus(0, told));
    const gap = (u: FieldShip, o: FieldShip) => Math.hypot(u.x - o.x, u.sy - o.sy) - u.radius - o.radius;
    let waits = 0, onTheWay = 0;
    while (b.phase === 'FIELD' && !b.finished) {
      stepBattle(b);
      for (const e of b.field.events) if (e.kind === 'AIM' && b.field.ships[e.by]!.focus.length > 0 && !REPAIRERS.includes(b.field.ships[e.to]!.fleetIdx)) onTheWay++;
      // Its gun left ready, its mark still far, a foe well inside its reach that no shot is on: it waited.
      for (const u of b.field.ships) {
        if (!u.alive || u.focus.length === 0 || u.cooldown > 0 || u.aiming > 0 || u.jammed > 0 || u.target < 0 || gap(u, b.field.ships[u.target]!) <= u.range + 0.5) continue;
        if (b.field.ships.some((o) => o.alive && o.team !== u.team && o.incomingDmg === 0 && o.aimedDmg === 0 && gap(u, o) <= u.range - 0.5)) waits++;
      }
    }
    expect(onTheWay).toBeGreaterThan(5);
    expect(waits).toBe(0);
  });

  it('a cloaked Assassin holds its first strike for the group it was sent at', () => {
    const fleet = sampleShips('ASSASSIN', 3, 2);
    const p = { tick: 0 as const, side: 'S' as const, places: formationPlaces(fleet, 'STANDARD', 'ATTACK') };
    const held = [{ buildingId: 'fh1', ships: [...sampleShips('BULWARK', 3, 4), ...sampleShips('SNIPER', 3, 2)] }];
    const b = createBattle({ layout: sampleKm5Base(), seed: 4, fleet, plan: p, held, formation: 'STANDARD' });
    focusShips(b, focus(0, [0, 1], [4, 5]));
    const first = new Map<number, string>();
    while (b.phase === 'FIELD' && !b.finished) {
      const cloaked = new Set(b.field.ships.filter((u) => u.team === 'ATTACK' && u.stealth > 0).map((u) => u.idx));
      stepBattle(b);
      for (const e of b.field.events) if ((e.kind === 'SHOT' || e.kind === 'AIM') && cloaked.has(e.by) && !first.has(e.by)) first.set(e.by, b.field.ships[e.to]!.ship);
    }
    expect(first.size).toBeGreaterThan(0);
    expect([...first.values()].every((ship) => ship === 'SNIPER')).toBe(true);
  });

  it('kills the named group faster than the fleet\'s mind alone', () => {
    const until = (b: BattleState) => { let t = 0; while (!b.finished && b.phase === 'FIELD' && foeBodies(b, REPAIRERS).some((u) => u.alive)) { stepBattle(b); t++; } return t; };
    // Against a Hook, whose menders stand off to one side: in the Standard line they are in the fleet's own way (v4.5).
    const told = battle('HOOK');
    focusShips(told, focus(0));
    expect(until(told)).toBeLessThan(until(battle('HOOK')));
  });

  it('once the named group is dead the ships go back to their own minds', () => {
    const b = battle();
    focusShips(b, focus(0));
    while (!b.finished && b.phase === 'FIELD' && foeBodies(b, REPAIRERS).some((u) => u.alive)) stepBattle(b);
    for (let i = 0; i < second; i++) stepBattle(b);
    for (const u of b.field.ships) if (u.team === 'ATTACK') expect(u.focus).toEqual([]);
  });

  it('an order after the field is over does nothing', () => {
    const left = runBattle({ layout: sampleKm5Base(), seed: 4, fleet: FLEET, held: HELD, formation: 'STANDARD' }, [plan], null);
    expect(left.field.finished).toBe(true);
    const late = runBattle({ layout: sampleKm5Base(), seed: 4, fleet: FLEET, held: HELD, formation: 'STANDARD' }, [plan, focus(left.field.tick + 1)], null);
    expect(hashBattle(late)).toBe(hashBattle(left));
  });
});

describe('the focus order replays (R5, R6)', () => {
  const input = { layout: sampleKm5Base(), seed: 4, fleet: FLEET, held: HELD, formation: 'STANDARD' as const };

  it('the same orders give the same battle, every time', () => {
    const cmds: BattleCommand[] = [plan, focus(5), focus(5 + FIELD_FOCUS_GAP_S * second, [4, 5, 6], [2, 3])];
    expect(hashBattle(runBattle(input, cmds, null))).toBe(hashBattle(runBattle(input, cmds, null)));
  });

  it('a battle with no focus order is the battle it always was', () => {
    const b = battle();
    while (!b.finished) stepBattle(b);
    expect(hashBattle(runBattle(input, [plan], null))).toBe(hashBattle(b));
  });
});
