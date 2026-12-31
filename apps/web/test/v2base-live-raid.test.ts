import { describe, expect, it } from 'vitest';
import {
  BASE_SIDES, MEYDAN, battleResult, fieldToWorld, formationPlaces, inDeployZone, runBattle, sampleKm5Base, sampleKm5Garrisons, sampleShips, validatePlan,
  type FleetShip,
} from '@astera/rules/siege2d';
import { battleViewSchema, scoutViewSchema } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { battleSprites } from '../src/v2base/battleView.js';
import { scoutHud } from '../src/v2base/BattleHud.js';
import { moveNumbers } from '../src/v2base/renumber.js';
import { OPENING_MS, anyPlaced, commitPlan, numbersAtStart, openBattle, shipsAt,
  advanceLive, beginBattle, cancelSide, capsuleTrayOf, cardsLocked, checkpointFailed, chooseFormation, chooseShips, chooseSide, confirmSide, scoutLeft, chooseType, commitRefused, drawnAt, endBattle,
  fleetTray, holdOver, moveChosen, moveShip, orderAt, placeAt, quitsEarly, roomOf, scoutSession, takeFieldEvents, scoutTray, selectCapsule, takeOutbox, tapShip, throwAt, type LiveRaid,
} from '../src/v2base/liveRaid.js';
import { commitWhole } from './wholeFleet.js';

/**
 * THE LIVE RAID ON THE PHONE (meydan plan 2026-12-06). Scouting the base the attacker picks a side and lines its
 * fleet up on that side's field (a formation, then any ship dragged); "attack" sends the plan, and the server's
 * answer (the seed, the whole base, the defender's formation) starts the battle the server will fight again.
 * In the siege ships or whole types are told to strike a building; capsules go on the field or the base.
 */
const FLEET: FleetShip[] = [...sampleShips('SWARM', 1, 2), ...sampleShips('SNIPER', 1, 2), ...sampleShips('SHIELD', 1, 1)];
const layout = sampleKm5Base();
function scouted(fleet = FLEET): LiveRaid {
  return scoutSession({ raidId: 'r1', layout: layout.filter((i) => i.kind !== 'TRAP'), fleet, capsules: { RAGE: 1 } });
}
function battle(s: LiveRaid, held = sampleKm5Garrisons()): void {
  beginBattle(s, { seed: 11, layout, garrisons: held, formation: 'STANDARD' });
}
/** Run the live battle until `done` says so (or it ends). */
function until(s: LiveRaid, done: (s: LiveRaid) => boolean): void {
  for (let i = 0; i < 6000 && !done(s) && !s.battle?.finished; i++) advanceLive(s, 1000 / 30);
}

describe('v2 live raid: the plan (owner 2026-12-07: touch the field, then line the fleet up by hand)', () => {
  const FRONT = MEYDAN.depth - MEYDAN.deploy;
  /** Lining up on `side`, nothing placed yet. */
  function lining(side: 'N' | 'E' | 'S' | 'W' = 'S'): LiveRaid {
    const s = scouted();
    chooseSide(s, side);
    confirmSide(s);
    return s;
  }
  it('starts with no field chosen and no ship placed', () => {
    const s = scouted();
    expect(s.phase).toBe('SCOUT');
    expect(s.step).toBe('SIDE');
    expect(s.asking).toBe(false);
    expect(s.places).toEqual(FLEET.map(() => null));
    expect(scoutTray(s).map((c) => c.left)).toEqual([2, 2, 1]);
  });
  it('a field touched is asked about: no takes it back, yes goes on to the line-up, where the side holds', () => {
    const s = scouted();
    chooseSide(s, 'N');
    expect(s).toMatchObject({ side: 'N', asking: true, step: 'SIDE' });
    cancelSide(s);
    expect(s.asking).toBe(false);
    chooseSide(s, 'E');
    confirmSide(s);
    expect(s).toMatchObject({ side: 'E', asking: false, step: 'FORM' });
    chooseSide(s, 'W');
    expect(s.side).toBe('E');
    commitWhole(s);
    commitRefused(s);
    expect(s.step).toBe('FORM');
  });
  it('each step has its time: 60 s to look and choose the field, then 90 s to line up (owner 2026-12-09); at zero the next step comes', () => {
    const s = scouted();
    expect(scoutLeft(s, 0)).toEqual({ seconds: 60, due: false });
    expect(scoutLeft(s, 59_400)).toEqual({ seconds: 1, due: false });
    expect(scoutLeft(s, 60_000)).toEqual({ seconds: 0, due: true });
    confirmSide(s, 12_000);
    expect(scoutLeft(s, 12_000)).toEqual({ seconds: 90, due: false });
    expect(scoutLeft(s, 101_400)).toEqual({ seconds: 1, due: false });
    expect(scoutLeft(s, 102_000)).toEqual({ seconds: 0, due: true });
  });
  /** Owner 2026-12-09: a finished type does not pass the card on; the player taps the next card by hand. */
  it('lining up, the first card is chosen; each tap puts one of its ships under the finger; a finished type leaves no card in hand', () => {
    const s = lining();
    expect(s.chosenType).toBe('SWARM');
    expect(placeAt(s, 10, FRONT + 3)).toBe(0);
    expect(s.places[0]).toEqual({ x: 10, y: FRONT + 3 });
    expect(placeAt(s, 22, FRONT + 3)).toBe(1);
    expect(s.chosenType).toBeNull();
    expect(placeAt(s, 30, FRONT + 3), 'no card, no ship').toBeNull();
    expect(scoutTray(s).map((c) => c.left)).toEqual([0, 2, 1]);
    chooseType(s, 'SWARM');
    expect(s.chosenType, 'a finished card cannot be taken').toBeNull();
    chooseType(s, 'SHIELD');
    expect(placeAt(s, 30, FRONT + 6)).toBe(4);
    expect(s.chosenType).toBeNull();
    chooseType(s, 'SNIPER');
    expect(s.chosenType).toBe('SNIPER');
  });

  it('with ships left and no card in hand, the line asks for a card; with none left, the fleet is lined up', () => {
    const s = lining();
    const t = i18n.getFixedT('en');
    const on = { yes: () => undefined, no: () => undefined, attack: null };
    placeAt(s, 10, FRONT + 3); placeAt(s, 22, FRONT + 3);
    expect(scoutHud(s, t, on).pickText).toBe(t('base2.battle.pickCard'));
    expect(t('base2.battle.pickCard')).not.toBe('base2.battle.pickCard');
    chooseType(s, 'SNIPER'); placeAt(s, 30, FRONT + 3); placeAt(s, 36, FRONT + 3);
    chooseType(s, 'SHIELD'); placeAt(s, 42, FRONT + 6);
    expect(scoutHud(s, t, on).pickText).toBe(t('base2.battle.allPlaced'));
  });
  it('a taken spot puts the ship at the nearest free one close by; never outside the strip, never with none left', () => {
    const s = lining();
    placeAt(s, 10, FRONT + 3);
    const k = placeAt(s, 10, FRONT + 3)!;
    const a = s.places[0]!, b = s.places[k]!;
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(2 * 0.99 * roomOf('SWARM')); // `placeFits`: two Swarms stand clear of each other.
    expect(Math.hypot(b.x - 10, b.y - (FRONT + 3))).toBeLessThanOrEqual(4.25); // Close by: the free-spot search steps 0.25 tiles.
    expect(placeAt(s, 20, 5)).toBeNull();
    for (const p of s.places) if (p) expect(inDeployZone('ATTACK', p.x, p.y)).toBe(true);
    placeAt(s, 30, FRONT + 3); placeAt(s, 34, FRONT + 3); placeAt(s, 38, FRONT + 3);
    expect(placeAt(s, 44, FRONT + 3)).toBeNull();
  });
  it('a tap on a placed ship chooses it; again, its whole type; again on one of them, that one alone', () => {
    const s = lining();
    placeAt(s, 10, FRONT + 3);
    placeAt(s, 22, FRONT + 3);
    tapShip(s, 0);
    expect(s.chosen).toEqual([0]);
    tapShip(s, 0);
    expect(s.chosen).toEqual([0, 1]);
    tapShip(s, 1);
    expect(s.chosen).toEqual([1]);
    tapShip(s, 0);
    expect(s.chosen).toEqual([0]);
  });
  it('the chosen group is dragged together in its shape; where one of them cannot go, none moves', () => {
    const s = lining();
    placeAt(s, 10, FRONT + 3);
    placeAt(s, 22, FRONT + 3);
    tapShip(s, 0);
    tapShip(s, 0);
    expect(moveChosen(s, 0, 12, FRONT + 4)).toBe(true);
    expect(s.places.slice(0, 2)).toEqual([{ x: 12, y: FRONT + 4 }, { x: 24, y: FRONT + 4 }]);
    expect(moveChosen(s, 0, 36, FRONT + 4)).toBe(false);
    expect(s.places.slice(0, 2)).toEqual([{ x: 12, y: FRONT + 4 }, { x: 24, y: FRONT + 4 }]);
    // A ship not chosen is dragged alone.
    tapShip(s, 0);
    expect(moveChosen(s, 1, 30, FRONT + 8)).toBe(true);
    expect(s.places.slice(0, 2)).toEqual([{ x: 12, y: FRONT + 4 }, { x: 30, y: FRONT + 8 }]);
  });
  /** Owner 2026-12-27: dragged over other ships, the ship looked stuck; it must stay under the finger and warn in red. */
  it('dragged where it cannot stand, the ship is held under the finger, off its place, until it can or is let go', () => {
    const s = lining();
    placeAt(s, 10, FRONT + 3);
    placeAt(s, 22, FRONT + 3);
    expect(moveChosen(s, 0, 21.5, FRONT + 3)).toBe(false);
    expect(s.dragged).toEqual([{ k: 0, x: 21.5, y: FRONT + 3 }]);
    expect(s.places[0], 'where it goes back to').toEqual({ x: 10, y: FRONT + 3 });
    expect(moveChosen(s, 0, 34, FRONT + 3), 'past the other ship').toBe(true);
    expect(s.dragged).toBeNull();
    expect(s.places[0]).toEqual({ x: 34, y: FRONT + 3 });
    // Off the strip, a whole chosen group, in its shape.
    tapShip(s, 0);
    tapShip(s, 0);
    expect(moveChosen(s, 0, 34, 2)).toBe(false);
    expect(s.dragged).toEqual([{ k: 0, x: 34, y: 2 }, { k: 1, x: 22, y: 2 }]);
    commitWhole(s);
    expect(s.dragged, 'the time ran out with the ship in the hand').toBeNull();
    expect(moveChosen(s, 0, 34, 2)).toBe(false);
    expect(s.dragged).toBeNull();
  });
  /** Owner 2026-12-31: a card's ship stuck to the ships already placed; it is carried as a placed one is. */
  it('a card dragged over a placed ship stays under the finger, in red there and free again past it', () => {
    const s = lining();
    placeAt(s, 22, FRONT + 3);
    holdOver(s, 'SWARM', { x: 21.5, y: FRONT + 3 });
    expect(s.held).toEqual({ ship: 'SWARM', x: 21.5, y: FRONT + 3, ok: false });
    holdOver(s, 'SWARM', { x: 34, y: FRONT + 3 });
    expect(s.held).toEqual({ ship: 'SWARM', x: 34, y: FRONT + 3, ok: true });
  });
  it('a ship dragged goes where it is put inside the strip, never onto another or out of it', () => {
    const s = lining();
    s.places = formationPlaces(FLEET, 'STANDARD', 'ATTACK');
    const spot = { x: 3, y: MEYDAN.depth - 2 };
    expect(moveShip(s, 2, spot.x, spot.y)).toBe(true);
    expect(s.places[2]).toEqual(spot);
    const other = s.places[3]!;
    expect(moveShip(s, 2, other.x + 0.1, other.y)).toBe(false);
    expect(moveShip(s, 2, 20, 5)).toBe(false);
    expect(s.places[2]).toEqual(spot);
  });
  /** Owner 2026-12-31: "Saldıra bastığımda yere ne kadar filo koyduysam sadece onlar savaşa girer. Yerde hiç gemim yoksa Saldır'a basamam." */
  it('attack takes only what stands on the field; a ship left on its card is sent as kept back', () => {
    const s = lining('E');
    expect(anyPlaced(s)).toBe(false);
    expect(commitPlan(s), 'nothing on the ground, nothing sent').toBeNull();
    expect(s.phase).toBe('SCOUT');
    chooseType(s, 'SNIPER');
    placeAt(s, 24, FRONT + 6);
    const at = s.places[2];
    expect(commitPlan(s)).toEqual({ tick: 0, side: 'E', places: [null, null, at, null, null] });
    expect(commitPlan(s)).toBeNull();
    battle(s, []);
    expect(new Set(s.battle!.field.ships.map((u) => u.fleetIdx))).toEqual(new Set([2]));
    expect(fleetTray(s).map((c) => [c.ship, c.alive, c.total])).toEqual(expect.arrayContaining([['SWARM', 0, 2], ['SNIPER', 1, 2], ['SHIELD', 0, 1]]));
  });
  it('refused, the ships left on their cards are still there', () => {
    const s = lining();
    chooseType(s, 'SHIELD');
    placeAt(s, 24, FRONT + 6);
    commitPlan(s);
    commitRefused(s);
    expect(scoutTray(s).map((c) => c.left)).toEqual(expect.arrayContaining([2, 2, 0]));
  });
  it('the battle numbers only what fights: what is remembered of a ship by its number moves with it, the home fleet too', () => {
    const s = lining();
    s.defence = { fleet: sampleShips('SNIPER', 1, 2), formation: 'STANDARD' };
    chooseType(s, 'SNIPER');
    placeAt(s, 24, FRONT + 6);
    const before = new Map(battleSprites(s).map((u) => [u.idx, `${u.team} ${u.ship} ${u.x.toFixed(1)} ${u.y.toFixed(1)}`]));
    commitPlan(s);
    battle(s, [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 2) }]);
    moveNumbers(before, numbersAtStart(s)!);
    expect(before.size).toBe(3);
    for (const u of battleSprites(s)) expect(before.get(u.idx)).toBe(`${u.team} ${u.ship} ${u.x.toFixed(1)} ${u.y.toFixed(1)}`);
    const whole = scouted();
    commitWhole(whole);
    battle(whole, []);
    expect(numbersAtStart(whole), 'everything came: every number stays').toBeNull();
  });
  it('a formation still lines the fleet up whole (kept for later; not shown)', () => {
    const s = scouted();
    chooseFormation(s, 'FORTRESS');
    expect(s.places).toEqual(formationPlaces(FLEET, 'FORTRESS', 'ATTACK'));
  });
});

describe('v2 live raid: the battle', () => {
  it('fights once the server answers: the field, then the siege, as the server will fight it', () => {
    const s = scouted();
    commitWhole(s);
    const held = [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 1) }];
    battle(s, held);
    expect(s.phase).toBe('LIVE');
    until(s, (x) => x.battle!.phase === 'SIEGE');
    const order = orderAt(s, 'cc', [0, 1]);
    expect(order).toMatchObject({ ships: [0, 1], building: 'cc' });
    until(s, () => false);
    const end = endBattle(s);
    expect(end.endTick).toBeUndefined();
    const server = runBattle({ layout, seed: 11, fleet: FLEET, held, formation: 'STANDARD' }, s.commands, null);
    expect(battleResult(s.battle!)).toEqual(battleResult(server));
  });
  /**
   * Owner 2026-12-09 (M8, answered: "Meydan savaşında gri"): once the field fight starts the ship cards cannot be taken
   * (there is nothing on the field to send them at); from the siege on they choose again, to send ships at buildings.
   */
  it('the ship cards are shut on the field once it takes no focus order, open while lining up and from the siege on', () => {
    const s = scouted();
    expect(cardsLocked(s)).toBe(false);
    commitWhole(s);
    battle(s, []);
    expect(s.battle!.phase).toBe('FIELD');
    // A focus order can be given on the field (owner 2026-12-15): the cards stay open until they are spent.
    expect(cardsLocked(s)).toBe(false);
    s.commands.push(...[0, 1, 2].map((tick) => ({ tick, ships: [0], foes: [0] })));
    expect(cardsLocked(s)).toBe(true);
    chooseType(s, 'SNIPER');
    expect(s.chosenType, 'a shut card is not taken').toBeNull();
    until(s, (x) => x.battle!.phase === 'SIEGE');
    expect(cardsLocked(s)).toBe(false);
    chooseType(s, 'SNIPER');
    expect(s.chosenType).toBe('SNIPER');
  });
  it('orders go to the ships chosen, or every living ship of the type chosen; not to a fallen building', () => {
    const s = scouted();
    commitWhole(s);
    battle(s, []);
    until(s, (x) => x.battle!.phase === 'SIEGE');
    chooseType(s, 'SNIPER');
    expect(s.chosen).toEqual([2, 3]);
    chooseShips(s, [4]);
    expect(s.chosen).toEqual([4]);
    expect(orderAt(s, 'nope')).toBeNull();
    expect(orderAt(s, 'cc')).toMatchObject({ ships: [4], building: 'cc' });
    expect(fleetTray(s).find((t) => t.ship === 'SNIPER')).toMatchObject({ alive: 2, total: 2 });
  });
  it('the ships chosen while lining up stay chosen into the battle; the card in hand does not', () => {
    const s = scouted();
    chooseSide(s, 'S');
    confirmSide(s);
    placeAt(s, 10, MEYDAN.depth - 4);
    placeAt(s, 20, MEYDAN.depth - 4);
    tapShip(s, 0);
    tapShip(s, 0);
    chooseType(s, 'SNIPER');
    expect(s.chosenType).toBe('SNIPER');
    commitWhole(s);
    battle(s, []);
    expect(s).toMatchObject({ chosen: [0, 1], chosenType: null });
  });
  it('in the battle too: a tap chooses one ship, again its whole living type, again on one of them that one alone', () => {
    const s = scouted();
    commitWhole(s);
    battle(s, []);
    until(s, (x) => x.battle!.phase === 'SIEGE');
    tapShip(s, 2);
    expect(s).toMatchObject({ chosen: [2], chosenType: null });
    tapShip(s, 2);
    expect(s).toMatchObject({ chosen: [2, 3], chosenType: 'SNIPER' });
    tapShip(s, 3);
    expect(s).toMatchObject({ chosen: [3], chosenType: null });
  });
  it('a capsule goes on the chosen field while the fleets fight there, never elsewhere, as many as were brought', () => {
    const s = scouted();
    commitWhole(s);
    battle(s);
    selectCapsule(s, 'RAGE');
    const north = fieldToWorld('N', 20, 15);
    expect(throwAt(s, north.x, north.y)).toMatchObject({ ok: false, code: 'BAD_POSITION' });
    expect(throwAt(s, 20, 20)).toMatchObject({ ok: false, code: 'FIELD_FIRST' });
    const mine = fieldToWorld('S', 20, MEYDAN.depth - 4);
    expect(throwAt(s, mine.x, mine.y)).toMatchObject({ ok: true });
    expect(capsuleTrayOf(s)).toEqual([{ capsule: 'RAGE', left: 0 }]);
    expect(throwAt(s, mine.x, mine.y)).toMatchObject({ ok: false, code: 'NO_CAPSULE_LEFT' });
  });
  it('what the server has not heard goes in the next checkpoint, once', () => {
    const s = scouted();
    commitWhole(s);
    battle(s, []);
    until(s, (x) => x.battle!.phase === 'SIEGE');
    orderAt(s, 'cc', [0]);
    expect(takeOutbox(s)).toHaveLength(1);
    expect(takeOutbox(s)).toEqual([]);
  });
  it('ends where the attacker gave up, with what the server has not heard yet', () => {
    const s = scouted();
    commitWhole(s);
    battle(s);
    for (let i = 0; i < 20; i++) advanceLive(s, 1000 / 30);
    const end = endBattle(s);
    expect(end.endTick).toBe(20);
    expect(s.battle!.finished).toBe(true);
    expect(s.phase).toBe('OVER');
  });
  it('ending in the first 30 s without a star is an early quit; later, or a star taken, is not (owner 2026-12-08)', () => {
    // A Shield against a Shield: nobody falls, nothing is taken for the first 30 s.
    const s = scoutSession({ raidId: 'r', layout, fleet: sampleShips('SHIELD', 1, 1) });
    commitWhole(s);
    battle(s, [{ buildingId: 'fh1', ships: sampleShips('SHIELD', 1, 1) }]);
    expect(quitsEarly(s)).toBe(true);
    for (let i = 0; i < 899; i++) advanceLive(s, 1000 / 30);
    expect(quitsEarly(s)).toBe(true);
    advanceLive(s, 1000 / 30);
    expect(quitsEarly(s)).toBe(false);
    expect(quitsEarly(scouted()), 'no battle yet: nothing to quit').toBe(false);
  });
  it('a full fleet spread by hand so the rest has no room still sends a plan the server takes (R2 S3)', () => {
    const fleet = sampleShips('SWARM', 1, 48);
    const s = scoutSession({ raidId: 'r', layout, fleet });
    chooseSide(s, 'S');
    confirmSide(s);
    // Two rows of twelve Swarms a third and two thirds back: one thin row fits between them, not the twenty-four left.
    const top = MEYDAN.depth - MEYDAN.deploy;
    for (let i = 0; i < 12; i++) { s.places[i] = { x: 2.2 + i * 3.9, y: top + MEYDAN.deploy / 3 + 0.5 }; s.places[i + 12] = { x: 2.2 + i * 3.9, y: top + (MEYDAN.deploy * 2) / 3 - 0.5 }; }
    const plan = commitWhole(s)!;
    expect(validatePlan({ side: plan.side, places: plan.places }, fleet)).toBeNull();
  });
  it('the battle plays out to the end when the attacker does not give up: no end tick', () => {
    const s = scouted();
    commitWhole(s);
    battle(s);
    for (let i = 0; i < 20; i++) advanceLive(s, 1000 / 30);
    expect(endBattle(s, false).endTick).toBeUndefined();
    expect(s.phase).toBe('OVER');
  });
  it('a checkpoint that does not get through is never a surrender: a lost line sends again, a settled battle is read', () => {
    const s = scouted();
    commitWhole(s);
    battle(s, []);
    until(s, (x) => x.battle!.phase === 'SIEGE');
    orderAt(s, 'cc', [0]);
    const sent = takeOutbox(s);
    expect(sent).toHaveLength(1);
    expect(checkpointFailed(s, sent, 'NETWORK')).toBe('RETRY');
    expect(takeOutbox(s), 'the same order goes again').toEqual(sent);
    expect(checkpointFailed(s, sent, 'UNREACHABLE')).toBe('RETRY');
    expect(takeOutbox(s)).toEqual(sent);
    expect(checkpointFailed(s, sent, 'NOT_ACTIVE')).toBe('SETTLED');
    expect(takeOutbox(s)).toEqual([]);
    expect(checkpointFailed(s, [], 'BAD_COMMANDS')).toBe('PLAY_OUT');
  });
  it('a live battle keeps to the wall clock: time lost in a hitch or a hidden tab is caught up, without its effects', () => {
    const s = scouted();
    commitWhole(s);
    beginBattle(s, { seed: 11, layout, garrisons: [], formation: 'STANDARD', startedAt: 50_000 });
    advanceLive(s, 16, 50_000 + 1000);
    advanceLive(s, 16, 50_000 + 1000);
    expect(s.battle!.tick, 'a second in: 30 ticks, whatever the frames were').toBe(30);
    takeFieldEvents(s);
    for (let i = 0; i < 40; i++) advanceLive(s, 16, 50_000 + 21_000);
    expect(s.battle!.tick, '20 s away, caught up').toBe(630);
    expect(takeFieldEvents(s), 'the time away is not replayed as effects').toEqual([]);
    advanceLive(s, 16, 50_000 + 21_100);
    expect(s.battle!.tick).toBe(633);
  });
  /** Owner 2026-12-22: pressing attack froze the picture, then the ships had jumped off the places they were set on. */
  it('opens with every ship standing where it was set: the first step is worked out at once, the clock runs after OPENING_MS', () => {
    for (const startedAt of [50_000, undefined]) {
      const s = scouted();
      commitWhole(s);
      beginBattle(s, { seed: 11, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 2) }], formation: 'STANDARD', ...(startedAt === undefined ? {} : { startedAt }) });
      const set = new Map([...shipsAt(s.battle!)].map(([idx, p]) => [idx, { ...p }]));
      openBattle(s);
      expect(s.battle!.tick, 'the fleets\' first thought, the dearest step, is behind it').toBe(1);
      const standing = () => { for (const [idx, p] of shipsAt(s.battle!)) expect(drawnAt(s, { idx, ...p })).toEqual(set.get(idx)); };
      standing();
      // A frame that froze for most of the opening catches nothing up.
      advanceLive(s, OPENING_MS - 50, 50_000 + OPENING_MS - 50);
      expect(s.battle!.tick).toBe(1);
      standing();
      advanceLive(s, 1050, 50_000 + OPENING_MS + 1000);
      expect(s.battle!.tick, 'a second after the opening').toBe(30);
    }
  });
  it('the field\'s effects are taken once: none again after the field is over (R2 F2)', () => {
    const s = scouted();
    commitWhole(s);
    battle(s, [{ buildingId: 'fh1', ships: sampleShips('SWARM', 1, 1) }]);
    until(s, (x) => x.battle!.phase !== 'FIELD');
    // The field's last ticks are its last shots landing (since v4.0.2): what they did is waiting to be taken.
    expect(s.battle!.finished, 'the fleet goes on to the siege').toBe(false);
    expect(takeFieldEvents(s).length, 'the field ended on a fight').toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) advanceLive(s, 1000 / 30);
    expect(takeFieldEvents(s)).toEqual([]);
  });
  it('every side gives the same kind of battle', () => {
    for (const side of BASE_SIDES) {
      const s = scouted();
      chooseSide(s, side);
      commitWhole(s);
      battle(s, []);
      until(s, (x) => x.battle!.phase === 'SIEGE');
      expect(s.battle!.side).toBe(side);
    }
  });
});

describe('v2 live raid wire', () => {
  const raid = { id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'SCOUTING', planetId: 'p1', opponent: 'Vega', arrivesAt: '2026-12-02T12:01:00.000Z',
    orbitExpiresAt: '2026-12-02T12:06:00.000Z', busy: false, aborted: null, result: null, fleet: FLEET };
  it('reads the scouted base and the battle the commit opens, with every kind of layout item', () => {
    const scout = scoutViewSchema.parse({ ...raid, base: { layout: layout.filter((i) => i.kind !== 'TRAP'), loot: { ALLOY: 1, CRYSTAL: 2, DEUTERIUM: 0 } } });
    expect(scout.base?.layout.length).toBe(layout.filter((i) => i.kind !== 'TRAP').length);
    const fight = battleViewSchema.parse({ ...raid, status: 'ACTIVE', seed: 11, base: { layout, garrisons: sampleKm5Garrisons(), formation: 'PINCER', loot: { perBuilding: { a: { ALLOY: 5 } }, total: { ALLOY: 5, CRYSTAL: 0, DEUTERIUM: 0 }, cap: { ALLOY: 9, CRYSTAL: 9, DEUTERIUM: 9 } } } });
    expect(fight.base.layout).toEqual(layout);
    expect(fight.base.formation).toBe('PINCER');
    expect(scoutViewSchema.parse({ ...raid, status: 'TURNED' }).base).toBeUndefined();
  });

  it('refuses a layout item of a type the game does not have', () => {
    expect(() => battleViewSchema.parse({ ...raid, seed: 1, base: { layout: [{ id: 'x', kind: 'BUILDING', type: 'DEATH_STAR', x: 1, y: 1, level: 1 }], garrisons: [], loot: { perBuilding: {}, total: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, cap: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } } } })).toThrow();
  });
});

describe('smooth motion between battle steps (owner 2026-12-05)', () => {
  function live(): LiveRaid {
    const s = scouted();
    commitWhole(s);
    battle(s);
    return s;
  }
  it('remembers where every ship stood before each step, in base tiles', () => {
    const s = live();
    advanceLive(s, 100);
    const u = s.battle!.field.ships[0]!;
    const now = fieldToWorld('S', u.x, u.y);
    advanceLive(s, 1000 / 30);
    expect(s.before.get(0)!.x).toBeCloseTo(now.x, 9);
    expect(s.before.get(0)!.y).toBeCloseTo(now.y, 9);
  });
  it('draws halfway between the last two positions at half a step', () => {
    const s = live();
    advanceLive(s, 200);
    advanceLive(s, 1000 / 30 + 1000 / 60);
    const was = s.before.get(0)!;
    const at = { x: 7, y: 9 };
    expect(s.carry).toBeCloseTo(500, 6);
    expect(drawnAt(s, { idx: 0, ...at })).toEqual({ x: (was.x + 7) / 2, y: (was.y + 9) / 2 });
  });
  it('a ship with no past is drawn where it is; nothing before any step', () => {
    const s = scouted();
    expect(s.before.size).toBe(0);
    expect(drawnAt(s, { idx: 99, x: 3, y: 4 })).toEqual({ x: 3, y: 4 });
  });
});

describe('v2 live raid: the report card is kept while it fights (savaş kalbi §5.3)', () => {
  it('every ship lost on the field is in the tally, also those a catch-up stepped without drawing', () => {
    const s = scouted(); chooseSide(s, 'S'); confirmSide(s); commitWhole(s);
    beginBattle(s, { seed: 11, layout, garrisons: sampleKm5Garrisons(), formation: 'STANDARD', startedAt: 0 });
    for (let now = 0; now <= 400_000 && s.battle?.phase === 'FIELD'; now += 1000) advanceLive(s, 0, now + 120_000);
    // Counted as ships, not craft (owner 2026-12-22): a Swarm falls once, with the last of its five.
    const ship = (u: { team: string; fleetIdx: number }) => `${u.team}:${String(u.fleetIdx)}`;
    const { ships } = s.battle!.field;
    const flying = new Set(ships.filter((u) => u.alive).map(ship));
    const lost = new Set(ships.map(ship).filter((id) => !flying.has(id))).size;
    expect(lost).toBeGreaterThan(0);
    expect(s.tally.downs.length).toBe(lost);
  });
});

/** Owner 2026-12-15: the battle's ship cards show the parts each type wears, frozen when the fleet left. */
describe('v2 live raid: the parts on the battle cards', () => {
  it('names the parts a type wears, none for a type without', () => {
    const fleet = FLEET.map((f) => (f.ship === 'SNIPER' ? { ...f, modules: [{ id: 'FRACTURE_AMP' as const, level: 2 }, { id: 'POWER_CORE' as const, level: 1 }] } : f));
    const s = scouted(fleet);
    expect(fleetTray(s).find((t) => t.ship === 'SNIPER')?.parts).toEqual([{ id: 'FRACTURE_AMP', level: 2 }, { id: 'POWER_CORE', level: 1 }]);
    expect(fleetTray(s).find((t) => t.ship === 'SWARM')?.parts).toEqual([]);
    expect(scoutTray(s).find((t) => t.ship === 'SNIPER')?.parts).toHaveLength(2);
  });
});
