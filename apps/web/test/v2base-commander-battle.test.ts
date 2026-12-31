import { describe, expect, it } from 'vitest';
import { MEYDAN, commanderFits, commanderSpot, createField, fieldToWorld, formationPlaces, isFocusCommand, sampleKm5Base, sampleShips, validatePlan, type BattleCommander, type FleetShip } from '@astera/rules/siege2d';
import { canStream, gripShip, tapBattle } from '../src/v2base/battleTouch.js';
import { Landings, battleSprites, chosenRings, commanderTags, fieldYaw, landingMoments } from '../src/v2base/battleView.js';
import { Headings } from '../src/v2base/siegeView.js';
import {
  COMMANDER, COMMANDER_CARD, advanceLive, anyPlaced, beginBattle, chooseSide, chooseType, commanderCard, commitPlan, commitRefused, confirmSide, drawnAt, focusAt, holdOver, moveChosen, moveShip, numberMoved, orderAt, orderable, placeAt, scoutSession,
  shipsAt, tapShip, type LiveRaid,
} from '../src/v2base/liveRaid.js';

/**
 * THE COMMANDER SHIP IN THE LINE-UP AND IN THE FIGHT (phase 14 D2, owner 2026-12-29): the first card of the strip, put down
 * by hand, carried and sent like any ship of the fleet; the defender's ship stands in its place where the base is scouted.
 */
const FLEET: FleetShip[] = [...sampleShips('SWARM', 1, 2), ...sampleShips('HUNTER', 1, 2)];
const MINE: BattleCommander = { hull: 'AKINCI', level: 3 };
const THEIRS: BattleCommander = { hull: 'HISAR', level: 4 };
const layout = sampleKm5Base();
const FRONT = MEYDAN.depth - MEYDAN.deploy;

function scouted(commander: BattleCommander | null = MINE, fleet = FLEET): LiveRaid {
  return scoutSession({ raidId: 'r', layout, fleet, ...(commander ? { commander } : {}), defence: { fleet: sampleShips('SWARM', 1, 2), formation: 'STANDARD', commander: THEIRS } });
}
function lining(commander: BattleCommander | null = MINE, fleet = FLEET): LiveRaid {
  const s = scouted(commander, fleet);
  chooseSide(s, 'S');
  confirmSide(s);
  return s;
}
function fighting(over: { theirs?: BattleCommander; held?: FleetShip[] } = {}): LiveRaid {
  const s = lining();
  commitPlan(s);
  beginBattle(s, { seed: 5, layout, garrisons: [{ buildingId: 'h', ships: over.held ?? sampleShips('SWARM', 1, 2) }], formation: 'STANDARD', attackerCommander: MINE, ...(over.theirs ? { defenderCommander: over.theirs } : {}) });
  return s;
}
const until = (s: LiveRaid, done: () => boolean): void => { for (let i = 0; i < 9000 && !done() && !s.battle?.finished; i++) advanceLive(s, 1000 / 30); };

describe('lining up with the Commander Ship', () => {
  it('its card is the first one in hand, and a tap on the strip sets the ship down there', () => {
    const s = lining();
    expect(commanderCard(s)).toEqual({ hull: 'AKINCI', level: 3, left: 1 });
    expect(s.chosenType).toBe(COMMANDER_CARD);
    expect(placeAt(s, 20, FRONT + 6)).toBe(COMMANDER);
    expect(s.commanderPlace).toEqual({ x: 20, y: FRONT + 6 });
    expect(commanderCard(s)).toEqual({ hull: 'AKINCI', level: 3, left: 0 });
    // The last of a card leaves none in hand, as with every ship.
    expect(s.chosenType).toBeNull();
  });
  it('a raid without the ship has no card, and starts with a card of the fleet', () => {
    const s = lining(null);
    expect(commanderCard(s)).toBeNull();
    expect(s.chosenType).toBe('SWARM');
    expect(commitPlan(s)).not.toHaveProperty('commanderPlace');
  });
  it('dragged from its card it is carried to where it would stand', () => {
    const s = lining();
    holdOver(s, COMMANDER_CARD, { x: 20, y: FRONT + 6 });
    expect(s.held).toEqual({ ship: COMMANDER_CARD, x: 20, y: FRONT + 6, ok: true });
    holdOver(s, COMMANDER_CARD, { x: 20, y: 4 });
    expect(s.held).toMatchObject({ ok: false });
    holdOver(s, COMMANDER_CARD, null);
    expect(s.held).toBeNull();
  });
  it('neither it nor a ship of the fleet is put on the other: each goes beside it', () => {
    const s = lining();
    placeAt(s, 20, FRONT + 6);
    chooseType(s, 'SWARM');
    const k = placeAt(s, 20, FRONT + 6)!;
    expect(s.places[k]).not.toEqual({ x: 20, y: FRONT + 6 });
    expect(commanderFits('AKINCI', s.fleet, s.places, 20, FRONT + 6)).toBe(true);
    // Carried onto it a ship stays where it was.
    expect(moveShip(s, k, 20, FRONT + 6)).toBe(false);
    const at = s.places[k]!;
    expect(moveShip(s, COMMANDER, at.x, at.y)).toBe(false);
    expect(s.commanderPlace).toEqual({ x: 20, y: FRONT + 6 });
  });
  it('is gripped, moved, and moves with the group it is chosen in', () => {
    const s = lining();
    placeAt(s, 20, FRONT + 6);
    chooseType(s, 'HUNTER');
    const k = placeAt(s, 26, FRONT + 6)!;
    const at = fieldToWorld('S', 20, FRONT + 6);
    expect(gripShip(s, () => at)).toBe(COMMANDER);
    expect(tapBattle(s, at.x, at.y)).toEqual({ did: 'CHOSEN' });
    expect(s.chosen).toEqual([COMMANDER]);
    // One of a kind: a second tap has no more of it to choose.
    tapShip(s, COMMANDER);
    expect(s.chosen).toEqual([COMMANDER]);
    s.chosen = [COMMANDER, k];
    expect(moveChosen(s, COMMANDER, 22, FRONT + 7)).toBe(true);
    expect(s.commanderPlace).toEqual({ x: 22, y: FRONT + 7 });
    expect(s.places[k]).toEqual({ x: 28, y: FRONT + 7 });
    // Over a place it cannot have, it hangs under the finger and its last good place holds.
    expect(moveChosen(s, COMMANDER, 22, 2)).toBe(false);
    expect(s.dragged?.map((d) => d.k)).toEqual([COMMANDER, k]);
    expect(s.commanderPlace).toEqual({ x: 22, y: FRONT + 7 });
  });
  it('a held finger streams no second ship', () => {
    const s = lining();
    const at = fieldToWorld('S', 20, FRONT + 6), by = fieldToWorld('S', 30, FRONT + 6);
    expect(canStream(s, at.x, at.y)).toBe(true);
    placeAt(s, 20, FRONT + 6);
    s.chosenType = COMMANDER_CARD;
    expect(canStream(s, by.x, by.y)).toBe(false);
  });
  it('the plan carries its place, and the server takes the plan', () => {
    const s = lining();
    placeAt(s, 4, MEYDAN.depth - 2);
    const plan = commitPlan(s)!;
    expect(plan.commanderPlace).toEqual({ x: 4, y: MEYDAN.depth - 2 });
    expect(validatePlan(plan, s.fleet, MINE)).toBeNull();
    commitRefused(s);
    expect(s.commanderPlace).toEqual({ x: 4, y: MEYDAN.depth - 2 });
  });
  it('not placed by hand, the rules place it', () => {
    const plan = commitPlan(lining())!;
    expect(plan).not.toHaveProperty('commanderPlace');
  });
  it('ships that land on their own never throw the plan away: the ship steps aside', () => {
    // The fleet's own standard place is where the ship was put.
    const spot = formationPlaces(FLEET, 'STANDARD', 'ATTACK')[2]!;
    const s = lining();
    expect(placeAt(s, spot.x, spot.y)).toBe(COMMANDER);
    const plan = commitPlan(s)!;
    expect(validatePlan(plan, s.fleet, MINE)).toBeNull();
    expect(plan.commanderPlace).toBeDefined();
  });
});

describe('both ships are seen before the fight', () => {
  it('mine where I put it, on the number it has in the battle', () => {
    const s = lining();
    expect(battleSprites(s).filter((u) => u.commander === 'AKINCI')).toEqual([]);
    placeAt(s, 20, FRONT + 6);
    const mine = battleSprites(s).find((u) => u.commander === 'AKINCI')!;
    expect(mine).toMatchObject({ team: 'ATTACK', ...fieldToWorld('S', 20, FRONT + 6) });
    commitPlan(s);
    beginBattle(s, { seed: 5, layout, garrisons: [{ buildingId: 'h', ships: s.defence!.fleet }], formation: 'STANDARD', attackerCommander: MINE, defenderCommander: THEIRS });
    expect(battleSprites(s).find((u) => u.commander === 'AKINCI')!.idx).toBe(mine.idx);
  });
  it('lands once when it is set down', () => {
    const s = lining();
    const seen = new Set<number>();
    expect(landingMoments(seen, s)).toEqual([]);
    placeAt(s, 20, FRONT + 6);
    expect(landingMoments(seen, s)).toMatchObject([{ kind: 'LAND', commander: true, x0: fieldToWorld('S', 20, FRONT + 6).x }]);
    expect(landingMoments(seen, s)).toEqual([]);
  });
  it('theirs in its place once a field is touched, and while lining up', () => {
    const s = scouted();
    expect(battleSprites(s)).toEqual([]);
    chooseSide(s, 'N');
    const seen = battleSprites(s).find((u) => u.commander === 'HISAR')!;
    const home = sampleShips('SWARM', 1, 2);
    const spot = commanderSpot('HISAR', home, formationPlaces(home, 'STANDARD', 'DEFENSE'), 'DEFENSE');
    expect(seen).toMatchObject({ team: 'DEFENSE', ...fieldToWorld('N', spot.x, spot.y) });
    confirmSide(s);
    expect(battleSprites(s).some((u) => u.commander === 'HISAR')).toBe(true);
  });
  it('each carries its owner side and its level for its name plate; in the fight only the plate of the foe is gone with its ship', () => {
    const s = lining();
    placeAt(s, 20, FRONT + 6);
    expect(commanderTags(s).map(({ hull, level, team }) => ({ hull, level, team }))).toEqual([{ hull: 'AKINCI', level: 3, team: 'ATTACK' }, { hull: 'HISAR', level: 4, team: 'DEFENSE' }]);
    expect(commanderTags(scouted())).toEqual([]);
  });
});

describe('orders to the Commander Ship', () => {
  it('a tap on it chooses it alone, never the fleet\'s ships of the type it borrows', () => {
    const s = fighting();
    const idx = s.battle!.field.ships.find((u) => u.commander)!.idx;
    until(s, () => s.battle!.tick > 30);
    const at = shipsAt(s.battle!).get(idx)!;
    s.chosen = [];
    expect(tapBattle(s, at.x, at.y)).toEqual({ did: 'CHOSEN' });
    expect(s.chosen).toEqual([COMMANDER]);
    expect(orderable(s)).toEqual([COMMANDER]);
    // And the other way round: a tap on a Hunter takes no Commander Ship along.
    const hunter = s.battle!.field.ships.find((u) => u.ship === 'HUNTER' && !u.commander && u.team === 'ATTACK')!;
    const there = shipsAt(s.battle!).get(hunter.idx)!;
    tapBattle(s, there.x, there.y);
    expect(s.chosen).not.toContain(COMMANDER);
    expect(chosenRings(s).length).toBe(s.chosen.length);
  });
  it('its card chooses it, and it takes a focus order at the enemy\'s ship', () => {
    const s = fighting({ theirs: THEIRS });
    until(s, () => s.battle!.tick > 30);
    chooseType(s, COMMANDER_CARD);
    expect(s.chosen).toEqual([COMMANDER]);
    const foe = s.battle!.field.ships.find((u) => u.commander === 'HISAR')!;
    expect(focusAt(s, foe.idx)).toMatchObject({ ships: [COMMANDER], foes: [COMMANDER] });
    expect(s.commands.some(isFocusCommand)).toBe(true);
    advanceLive(s, 1000 / 30 + 1);
    expect(s.battle!.field.ships.find((u) => u.commander === 'AKINCI')!.focus).toEqual([COMMANDER]);
  });
  it('in the siege it is sent at a building', () => {
    const s = fighting({ held: [] });
    until(s, () => s.battle!.phase === 'SIEGE' && s.battle!.siege.units.some((u) => u.commander && u.alive));
    const unit = s.battle!.siege.units.find((u) => u.commander)!;
    const at = shipsAt(s.battle!).get(unit.idx)!;
    expect(tapBattle(s, at.x, at.y)).toEqual({ did: 'CHOSEN' });
    expect(s.chosen).toEqual([COMMANDER]);
    const target = s.battle!.siege.buildings.find((b) => b.alive && b.revealed)!;
    expect(orderAt(s, target.id)).toMatchObject({ ships: [COMMANDER], building: target.id });
  });
  it('lost, it is chosen no more and its card is empty', () => {
    const s = fighting({ theirs: THEIRS });
    until(s, () => s.battle!.tick > 5);
    chooseType(s, COMMANDER_CARD);
    const mine = s.battle!.field.ships.find((u) => u.commander === 'AKINCI')!;
    mine.hp = 0; mine.alive = false;
    advanceLive(s, 1000 / 30 + 1);
    expect(s.chosen).toEqual([]);
    expect(commanderCard(s)).toMatchObject({ left: 0 });
  });
});

it('the raid can start once anything stands on the field, my ship alone too', () => {
  const none = lining();
  expect(anyPlaced(none)).toBe(false);
  for (const s of [lining(), lining(MINE, [])]) {
    s.chosenType = COMMANDER_CARD;
    placeAt(s, 10, MEYDAN.depth - 4);
    expect(anyPlaced(s)).toBe(true);
    expect(commitPlan(s)).toMatchObject({ commanderPlace: { x: expect.any(Number) as number } });
  }
});

it('the field the picture lines up on is the one the battle opens on', () => {
  const s = lining();
  placeAt(s, 4, MEYDAN.depth - 2);
  const plan = commitPlan(s)!;
  const field = createField({ seed: 5, attack: { fleet: s.fleet, places: plan.places }, defence: { fleet: [], formation: 'STANDARD' }, attackerCommander: MINE, commanderPlace: plan.commanderPlace! });
  expect(field.ships.find((u) => u.commander)).toMatchObject({ x: 4 });
});

/** Owner 2026-12-31: "Meydandan kuşatmaya geçişte komutan gemisi anlık olarak sapıtıyor, takla atıyor". */
describe('the Commander Ship flies on from the field into the siege', () => {
  it('its number moves there, and what is drawn of it moves along: no turn, no jump, no second landing', () => {
    const s = fighting({ held: sampleShips('SWARM', 1, 1) });
    const headings = new Headings(), landings = new Landings();
    let shown = { x: 0, y: 0, yaw: 0 };
    const look = (): void => {
      const b = s.battle!;
      if (b.phase !== 'FIELD') return;
      for (const u of b.field.ships) if (u.alive) { const at = drawnAt(s, { idx: u.idx, ...fieldToWorld(b.side, u.x, u.y) }); headings.face(u.idx, at.x, at.y, fieldYaw(b, u), 1 / 30); }
      landings.over(battleSprites(s), 1 / 30);
      const u = b.field.ships[b.field.commanderRuntime!.ATTACK!.shipIdx]!;
      shown = { ...drawnAt(s, { idx: u.idx, ...fieldToWorld(b.side, u.x, u.y) }), yaw: headings.yaw(u.idx) };
    };
    until(s, () => { look(); return s.battle!.phase === 'SIEGE'; });
    const b = s.battle!;
    expect(b.phase).toBe('SIEGE');
    const ship = battleSprites(s).find((u) => u.commander && u.team === 'ATTACK')!;
    const moved = numberMoved(b)!;
    expect(moved).toEqual({ from: b.field.commanderRuntime!.ATTACK!.shipIdx, to: ship.idx });
    expect(moved.from).not.toBe(moved.to);
    headings.renumber(moved.from, moved.to);
    landings.renumber(moved.from, moved.to);

    const at = drawnAt(s, ship);
    expect(Math.hypot(at.x - shown.x, at.y - shown.y)).toBeLessThan(0.5);
    expect(headings.yaw(ship.idx)).toBeCloseTo(shown.yaw, 6);
    expect(landings.over(battleSprites(s), 1 / 30).find((u) => u.idx === ship.idx)!.fall).toBe(0);
  });
  it('has no number to move where no fleet stood against it', () => {
    const s = fighting({ held: [] });
    until(s, () => s.battle!.phase === 'SIEGE');
    expect(numberMoved(s.battle!)).toBeNull();
  });
});
