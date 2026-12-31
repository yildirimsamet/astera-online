import { describe, expect, it } from 'vitest';
import { FIELD_FOCUS_GAP_S, FIELD_FOCUS_MAX, sampleKm5Base, sampleShips, type FleetShip } from '@astera/rules/siege2d';
import { tapBattle } from '../src/v2base/battleTouch.js';
import { chosenRings, targetMarks } from '../src/v2base/battleView.js';
import { battlePick, fieldPick } from '../src/v2base/BattleHud.js';
import i18n from '../src/i18n/index.js';
import { refusalKey } from '../src/v2base/names.js';
import {
  FOCUS_KIN, advanceLive, beginBattle, canFocus, cardsLocked, chooseType, focusLeft, focusWait, scoutSession, shipsAt, type LiveRaid,
} from '../src/v2base/liveRaid.js';
import { commitWhole } from './wholeFleet.js';

/**
 * THE FOCUS ORDER BY TOUCH (owner 2026-12-15, docs/meydan-odak-emri-plani-2026-12-15.md W1–W3). On the field, while an
 * order is left and none was given in the last few seconds: a tap on my ship chooses it and its kind beside it, a card
 * the whole kind, a tap on a foe sends the chosen at it and its kind beside it. Otherwise nothing there takes a finger,
 * and no ring promises otherwise.
 */
const FLEET: FleetShip[] = [...sampleShips('HUNTER', 2, 3), ...sampleShips('SNIPER', 2, 2)];
const HELD = [{ buildingId: 'fh1', ships: [...sampleShips('BULWARK', 2, 3), ...sampleShips('SNIPER', 2, 2)] }];
const layout = sampleKm5Base();

function field(): LiveRaid {
  const s = scoutSession({ raidId: 'r', layout, fleet: FLEET, capsules: {} });
  commitWhole(s);
  beginBattle(s, { seed: 2, layout, garrisons: HELD, formation: 'STANDARD' });
  wait(s, 0.5);
  expect(s.battle!.phase).toBe('FIELD');
  return s;
}
const bodyOf = (s: LiveRaid, team: 'ATTACK' | 'DEFENSE', ship: string) => s.battle!.field.ships.find((u) => u.alive && u.team === team && u.ship === ship)!;
const pointOf = (s: LiveRaid, idx: number) => shipsAt(s.battle!).get(idx)!;
const tapOn = (s: LiveRaid, idx: number) => { const p = pointOf(s, idx); return tapBattle(s, p.x, p.y); };
const wait = (s: LiveRaid, seconds: number) => { for (let i = 0; i < seconds * 30; i++) advanceLive(s, 1000 / 30); };

describe('choosing on the field', () => {
  it('a tap on my ship chooses it and its kind beside it, never another kind', () => {
    const s = field();
    const hunter = bodyOf(s, 'ATTACK', 'HUNTER');
    expect(tapOn(s, hunter.idx)).toEqual({ did: 'CHOSEN' });
    expect(s.chosen).toContain(hunter.fleetIdx);
    for (const k of s.chosen) expect(s.fleet[k]!.ship).toBe('HUNTER');
    const at = pointOf(s, hunter.idx);
    for (const u of s.battle!.field.ships) {
      if (u.team !== 'ATTACK' || u.ship !== 'HUNTER' || !u.alive) continue;
      const p = pointOf(s, u.idx);
      expect(s.chosen.includes(u.fleetIdx)).toBe(Math.hypot(p.x - at.x, p.y - at.y) <= FOCUS_KIN || u.fleetIdx === hunter.fleetIdx);
    }
    expect(chosenRings(s).length).toBe(s.chosen.length);
  });

  it('a card chooses its whole kind', () => {
    const s = field();
    expect(cardsLocked(s)).toBe(false);
    chooseType(s, 'SNIPER');
    expect(s.chosen).toEqual([3, 4]);
  });
});

describe('sending the chosen at a foe', () => {
  it('a tap on a foe with ships chosen sends them at it and its kind beside it', () => {
    const s = field();
    chooseType(s, 'HUNTER');
    const foe = bodyOf(s, 'DEFENSE', 'BULWARK');
    expect(tapOn(s, foe.idx)).toEqual({ did: 'FOCUS' });
    const sent = s.commands.at(-1)!;
    expect(sent).toMatchObject({ ships: [0, 1, 2], tick: s.battle!.tick });
    expect('foes' in sent && sent.foes).toContain(foe.fleetIdx);
    if ('foes' in sent) for (const k of sent.foes) expect(HELD[0]!.ships[k]!.ship).toBe('BULWARK');
    wait(s, 0.1);
    for (const u of s.battle!.field.ships) if (u.team === 'ATTACK' && u.ship === 'HUNTER' && u.alive) expect(u.focus.length).toBeGreaterThan(0);
  });

  /** docs/gemi-zekasi-incelemesi-2026-12-22.md M3: it burned one of the three orders and no ship moved. */
  it('Repair ships take no order: alone they are refused and no order is spent, among others they stay with the fleet', () => {
    const fleet: FleetShip[] = [...sampleShips('BULWARK', 3, 6), ...sampleShips('REPAIR', 2, 2)];
    const s = scoutSession({ raidId: 'r', layout, fleet, capsules: {} });
    commitWhole(s);
    beginBattle(s, { seed: 2, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SWARM', 1, 1) }], formation: 'STANDARD' });
    wait(s, 0.5);
    chooseType(s, 'REPAIR');
    const t = i18n.getFixedT('tr');
    // The line under the cards does not send the finger at a foe that would then refuse it.
    expect(fieldPick(s, t)).toBe(t('base2.refuse.REPAIR_ORDER'));
    const foe = bodyOf(s, 'DEFENSE', 'SWARM');
    expect(tapOn(s, foe.idx)).toEqual({ did: 'NONE', why: 'REPAIR_ORDER' });
    expect(refusalKey('REPAIR_ORDER')).toBe('REPAIR_ORDER');
    expect(focusLeft(s)).toBe(FIELD_FOCUS_MAX);
    expect(s.commands).toHaveLength(1);   // the plan alone
    s.chosen = [6, 7, 0];
    expect(fieldPick(s, t), 'it names and counts the ships that go').toBe(t('base2.battle.focusChosen', { name: t('base2.ships.BULWARK'), count: 1, left: FIELD_FOCUS_MAX, max: FIELD_FOCUS_MAX }));
    expect(tapOn(s, foe.idx)).toEqual({ did: 'FOCUS' });
    expect(s.commands.at(-1)).toMatchObject({ ships: [0] });
    for (let i = 0; i < 120 * 30 && s.battle!.phase === 'FIELD'; i++) advanceLive(s, 1000 / 30);
    expect(s.battle!.phase).toBe('SIEGE');
    const cc = s.battle!.siege.buildings.find((b) => b.type === 'COMMAND_CENTER')!;
    const orders = s.commands.length;
    s.chosen = [6, 7];
    expect(tapBattle(s, cc.cx, cc.cy)).toEqual({ did: 'NONE', why: 'REPAIR_ORDER' });
    expect(s.commands).toHaveLength(orders);
    s.chosen = [0, 6];
    expect(tapBattle(s, cc.cx, cc.cy)).toEqual({ did: 'ORDER' });
    expect(s.commands.at(-1)).toMatchObject({ ships: [0], building: cc.id });
  });

  it('a tap on a foe with nothing chosen asks to choose first', () => {
    const s = field();
    expect(tapOn(s, bodyOf(s, 'DEFENSE', 'BULWARK').idx)).toEqual({ did: 'NONE', why: 'CHOOSE_FIRST' });
    expect(s.commands.filter((c) => 'foes' in c)).toEqual([]);
  });
});

describe('the chosen that die are let go (owner 2026-12-22: "SÜRÜ ×12" was still said over a card at ×0)', () => {
  const t = i18n.getFixedT('tr');
  /** Ship `k` of the fleet dies on the field, every body of it. */
  const kill = (s: LiveRaid, k: number) => { for (const u of s.battle!.field.ships) if (u.team === 'ATTACK' && u.fleetIdx === k) { u.alive = false; u.hp = 0; } };

  it('one of them lost, the line counts the ones still flying', () => {
    const s = field();
    chooseType(s, 'HUNTER');
    expect(fieldPick(s, t)).toContain('×3');
    kill(s, 0);
    wait(s, 0.1);
    expect(s.chosen).toEqual([1, 2]);
    expect(fieldPick(s, t)).toContain('×2');
  });

  it('all of them lost, nothing is chosen: the card goes dark and the line says again how to give an order', () => {
    const s = field();
    chooseType(s, 'SNIPER');
    kill(s, 3);
    kill(s, 4);
    wait(s, 0.1);
    expect(s.chosen).toEqual([]);
    expect(s.chosenType).toBeNull();
    expect(fieldPick(s, t)).toContain(`${FIELD_FOCUS_MAX}/${FIELD_FOCUS_MAX}`);
    // The tap on a foe answers instead of doing nothing in silence.
    expect(tapOn(s, bodyOf(s, 'DEFENSE', 'BULWARK').idx)).toEqual({ did: 'NONE', why: 'CHOOSE_FIRST' });
  });

  it('chosen by a tap, not a card, they are let go the same way', () => {
    const s = field();
    tapOn(s, bodyOf(s, 'ATTACK', 'SNIPER').idx);
    for (const k of [...s.chosen]) kill(s, k);
    wait(s, 0.1);
    expect(s.chosen).toEqual([]);
  });

  it('the ones that won the field are still chosen in the siege', () => {
    const s = field();
    for (const u of s.battle!.field.ships) if (u.team === 'DEFENSE') { u.alive = false; u.hp = 0; }
    chooseType(s, 'HUNTER');
    for (let i = 0; i < 300 && s.battle!.phase === 'FIELD'; i++) advanceLive(s, 1000 / 30);
    expect(s.battle!.phase).toBe('SIEGE');
    expect(s.chosen).toEqual([0, 1, 2]);
    expect(s.chosenType).toBe('HUNTER');
  });
});

describe('the orders run out and wait', () => {
  it(`after an order the field takes no finger for ${FIELD_FOCUS_GAP_S} s: no ring, cards shut, a tap does nothing`, () => {
    const s = field();
    chooseType(s, 'HUNTER');
    tapOn(s, bodyOf(s, 'DEFENSE', 'BULWARK').idx);
    expect(focusLeft(s)).toBe(FIELD_FOCUS_MAX - 1);
    expect(focusWait(s)).toBeCloseTo(FIELD_FOCUS_GAP_S, 1);
    expect(canFocus(s)).toBe(false);
    expect(chosenRings(s)).toEqual([]);
    expect(cardsLocked(s)).toBe(true);
    expect(tapOn(s, bodyOf(s, 'ATTACK', 'SNIPER').idx)).toEqual({ did: 'NONE', why: null });
    wait(s, FIELD_FOCUS_GAP_S + 0.1);
    expect(focusWait(s)).toBe(0);
    expect(canFocus(s)).toBe(s.battle!.phase === 'FIELD' && !s.battle!.field.finished);
  });

  it(`after ${FIELD_FOCUS_MAX} orders none is left`, () => {
    const s = field();
    for (let i = 0; i < FIELD_FOCUS_MAX && canFocus(s); i++) {
      chooseType(s, 'SNIPER');
      const foe = s.battle!.field.ships.find((u) => u.alive && u.team === 'DEFENSE')!;
      expect(tapOn(s, foe.idx)).toEqual({ did: 'FOCUS' });
      wait(s, FIELD_FOCUS_GAP_S + 0.1);
    }
    if (s.battle!.phase !== 'FIELD') return;
    expect(focusLeft(s)).toBe(0);
    expect(canFocus(s)).toBe(false);
    expect(cardsLocked(s)).toBe(true);
  });
});

describe('the field says what a finger does there (W3)', () => {
  const t = i18n.getFixedT('tr');

  it('the foes sent at carry a mark and lines from the ships sent, at their own height', () => {
    const s = field();
    chooseType(s, 'HUNTER');
    const foe = bodyOf(s, 'DEFENSE', 'BULWARK');
    tapOn(s, foe.idx);
    wait(s, 0.1);
    const marks = targetMarks(s);
    expect(marks.length).toBeGreaterThan(0);
    expect(marks.map((m) => m.building)).toContain(`ship:${foe.idx}`);
    for (const m of marks) expect(m.height).toBeGreaterThan(1);
    expect(marks.some((m) => m.from.length > 0)).toBe(true);
  });

  /** Owner 2026-12-31: "Odak: 3/3 yeterli". */
  it('a few words tell the orders left or the wait; a chosen ship is told what to touch', () => {
    const s = field();
    expect(fieldPick(s, t)).toBe(`Odak: ${FIELD_FOCUS_MAX}/${FIELD_FOCUS_MAX}`);
    chooseType(s, 'HUNTER');
    expect(fieldPick(s, t)).toMatch(/düşman/i);
    tapOn(s, bodyOf(s, 'DEFENSE', 'BULWARK').idx);
    expect(fieldPick(s, t)).toMatch(/^Odak: \d+ sn$/);
    s.commands.push({ tick: 0, ships: [0], foes: [0] }, { tick: 0, ships: [0], foes: [0] });
    expect(fieldPick(s, t)).toBe(`Odak: 0/${FIELD_FOCUS_MAX}`);
  });

  /** Owner's review 2026-12-28: every battle says it, a raid, practice and a chapter alike. */
  it('in the siege it says that a finger sends the chosen at a building, and nothing while none is chosen', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: [...sampleShips('BULWARK', 3, 6)], capsules: {} });
    commitWhole(s);
    beginBattle(s, { seed: 2, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SWARM', 1, 1) }], formation: 'STANDARD' });
    wait(s, 0.5);
    expect(battlePick(s, t)).toBe(fieldPick(s, t));
    for (let i = 0; i < 120 * 30 && s.battle!.phase === 'FIELD'; i++) advanceLive(s, 1000 / 30);
    expect(s.battle!.phase).toBe('SIEGE');
    s.chosen = [];
    expect(battlePick(s, t)).toBeNull();
    const own = s.battle!.siege.units.find((u) => u.alive && u.team === 'ATTACK')!;
    chooseType(s, own.ship);
    expect(battlePick(s, t)).toBe(t('base2.battle.chosen', { name: t(`base2.ships.${own.ship}`), count: s.chosen.length }));
  });
});
