import { describe, expect, it } from 'vitest';
import { MEYDAN, SIEGE, bodiesOf, fieldToWorld, sampleKm5Base, sampleShips, type FleetShip } from '@astera/rules/siege2d';
import { SHIP_H } from '../src/v2base/siegeFx.js';
import { flightHeight } from '../src/v2base/shipLook.js';
import { canStream, gripShip, offLimits, sideAt, streamAt, tapBattle } from '../src/v2base/battleTouch.js';
import { chosenRings } from '../src/v2base/battleView.js';
import { advanceLive, beginBattle, chooseSide, clearChoice, chooseType, confirmSide, scoutSession, selectCapsule, shipsAt, type LiveRaid } from '../src/v2base/liveRaid.js';
import { commitWhole } from './wholeFleet.js';

/**
 * A FINGER ON THE BATTLE (meydan plan 2026-12-06). Scouting: a tap on another side's field moves the attack there,
 * a ship is dragged to another place in its strip. Fighting: a tap on one of my ships chooses it, a tap on a
 * building sends the chosen ships at it, a chosen capsule goes where the finger lands.
 */
const FLEET: FleetShip[] = [...sampleShips('SWARM', 1, 1), ...sampleShips('SNIPER', 1, 2)];
const layout = sampleKm5Base();
const scouted = (): LiveRaid => scoutSession({ raidId: 'r', layout, fleet: FLEET, capsules: { PLASMA: 1 } });
const FRONT = MEYDAN.depth - MEYDAN.deploy;
function lining(): LiveRaid {
  const s = scouted();
  chooseSide(s, 'S');
  confirmSide(s);
  return s;
}
function siege(): LiveRaid {
  const s = scouted();
  commitWhole(s);
  beginBattle(s, { seed: 2, layout, garrisons: [], formation: 'STANDARD' });
  for (let i = 0; i < 6000 && s.battle!.phase !== 'SIEGE'; i++) advanceLive(s, 1000 / 30);
  return s;
}

describe('v2 battle touch', () => {
  it('knows which side\'s field a point is on, and the base is none', () => {
    for (const side of ['N', 'E', 'S', 'W'] as const) {
      const mid = fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth / 2);
      expect(sideAt(mid.x, mid.y)).toBe(side);
    }
    expect(sideAt(20, 20)).toBeNull();
  });
  it('choosing the field, a tap on one asks about it (owner 2026-12-07); nothing of the fleet is there to grip', () => {
    const s = scouted();
    const west = fieldToWorld('W', 20, 15);
    expect(tapBattle(s, west.x, west.y)).toEqual({ did: 'SIDE' });
    expect(s).toMatchObject({ side: 'W', asking: true });
    expect(gripShip(s, () => ({ x: west.x, y: west.y }))).toBeNull();
    expect(tapBattle(s, 20, 20)).toEqual({ did: 'NONE', why: null });
  });
  it('lining up, the field holds: a tap on another field only lets go of the card (owner 2026-12-18)', () => {
    const s = lining();
    const west = fieldToWorld('W', 20, 15);
    expect(s.chosenType).not.toBeNull();
    expect(tapBattle(s, west.x, west.y)).toEqual({ did: 'CLEARED' });
    expect(s.chosenType).toBeNull();
    expect(tapBattle(s, west.x, west.y)).toEqual({ did: 'NONE', why: null });
    expect(s.side).toBe('S');
  });
  it('lining up, a tap on the strip puts a ship of the card there; a tap on it chooses it; off the strip nothing', () => {
    const s = lining();
    const spot = fieldToWorld('S', 20, FRONT + 4);
    expect(tapBattle(s, spot.x, spot.y)).toEqual({ did: 'PLACED' });
    expect(s.places[0]).toEqual({ x: 20, y: FRONT + 4 });
    expect(tapBattle(s, spot.x + 0.2, spot.y)).toEqual({ did: 'CHOSEN' });
    expect(s.chosen).toEqual([0]);
    // Off the strip a tap lets go of what is chosen (owner 2026-12-18); with nothing chosen it does nothing.
    const near = fieldToWorld('S', 20, 4);
    expect(tapBattle(s, near.x, near.y)).toEqual({ did: 'CLEARED' });
    expect(s.chosen).toEqual([]);
    expect(s.chosenType).toBeNull();
    expect(tapBattle(s, near.x, near.y)).toEqual({ did: 'NONE', why: null });
  });
  /** Design audit A8: the tap that lets the card go is told why, wherever off the strip it lands. */
  it('lining up with a card in hand, the hatched strip, the enemy\'s side and another field are off limits', () => {
    const s = lining();
    const at = (side: 'S' | 'W', y: number) => fieldToWorld(side, 20, y);
    for (const p of [at('S', MEYDAN.deploy + 2), at('S', 4), at('W', 15), { x: 20, y: 20 }]) expect(offLimits(s, p.x, p.y)).toBe(true);
    const mine = at('S', FRONT + 4), band = at('S', MEYDAN.deploy + 2);
    expect(offLimits(s, mine.x, mine.y)).toBe(false);
    // A placed ship under the finger is chosen, wherever its shadow falls.
    tapBattle(s, mine.x, mine.y);
    expect(offLimits(s, band.x, band.y, () => mine)).toBe(false);
    clearChoice(s);
    expect(offLimits(s, band.x, band.y)).toBe(false);
    expect(offLimits(scouted(), band.x, band.y)).toBe(false);
    expect(offLimits(siege(), band.x, band.y)).toBe(false);
  });
  it('lining up, with a placed ship chosen a tap on empty strip lets it go instead of placing (owner 2026-12-18)', () => {
    const s = lining();
    const spot = fieldToWorld('S', 20, FRONT + 4);
    tapBattle(s, spot.x, spot.y);
    expect(tapBattle(s, spot.x, spot.y)).toEqual({ did: 'CHOSEN' });
    chooseType(s, 'SNIPER');
    const empty = fieldToWorld('S', 30, FRONT + 4);
    expect(tapBattle(s, empty.x, empty.y)).toEqual({ did: 'CLEARED' });
    expect(s.chosen).toEqual([]);
    expect(s.places[1]).toBeNull();
    expect(s.chosenType).toBe('SNIPER');
    expect(tapBattle(s, empty.x, empty.y)).toEqual({ did: 'PLACED' });
  });
  it('fighting, a tap on empty ground lets go of the chosen ships or card (owner 2026-12-18)', () => {
    const s = siege();
    const ground = { x: 0.5, y: 0.5 };
    expect(s.battle!.siege.buildings.some((u) => u.alive && ground.x >= u.x && ground.x < u.x + u.w && ground.y >= u.y && ground.y < u.y + u.h)).toBe(false);
    expect(tapBattle(s, ground.x, ground.y)).toEqual({ did: 'NONE', why: null });
    const at = shipsAt(s.battle!).get(0)!;
    tapBattle(s, at.x, at.y);
    expect(tapBattle(s, ground.x, ground.y)).toEqual({ did: 'CLEARED' });
    expect(s.chosen).toEqual([]);
    chooseType(s, 'SNIPER');
    expect(tapBattle(s, ground.x, ground.y)).toEqual({ did: 'CLEARED' });
    expect(s.chosen).toEqual([]);
    expect(s.chosenType).toBeNull();
  });
  it('on the field, while an order can be given, a tap on empty ground lets the chosen group go (owner 2026-12-18)', () => {
    const s = lining();
    const spot = fieldToWorld('S', 20, FRONT + 4);
    tapBattle(s, spot.x, spot.y);
    tapBattle(s, spot.x, spot.y);
    commitWhole(s);
    beginBattle(s, { seed: 2, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 2) }], formation: 'STANDARD' });
    advanceLive(s, 1000);
    expect(s.chosen.length).toBeGreaterThan(0);
    const empty = fieldToWorld('S', 2, 2);
    expect(tapBattle(s, empty.x, empty.y)).toEqual({ did: 'CLEARED' });
    expect(s.chosen).toEqual([]);
  });
  it('lining up, a held finger streams ships onto the strip, never onto a ship or off the strip', () => {
    const s = lining();
    const spot = fieldToWorld('S', 20, FRONT + 4);
    expect(canStream(s, spot.x, spot.y)).toBe(true);
    tapBattle(s, spot.x, spot.y);
    expect(canStream(s, spot.x, spot.y)).toBe(false);
    const near = fieldToWorld('S', 20, 4);
    expect(canStream(s, near.x, near.y)).toBe(false);
    const other = fieldToWorld('S', 30, FRONT + 4);
    expect(canStream(s, other.x, other.y), 'the Swarm card is spent: no card in hand (owner 2026-12-09)').toBe(false);
    chooseType(s, 'SNIPER');
    expect(streamAt(s, other.x, other.y)).toBe(true);
    expect(streamAt(s, other.x, other.y)).toBe(true);
    expect(s.places.every((p) => p !== null)).toBe(true);
    expect(canStream(s, fieldToWorld('S', 10, FRONT + 4).x, fieldToWorld('S', 10, FRONT + 4).y)).toBe(false);
  });
  it('lining up, the finger grips a placed ship on the chosen field, not empty ground', () => {
    const s = lining();
    const spot = fieldToWorld('S', 20, FRONT + 4);
    tapBattle(s, spot.x, spot.y);
    expect(gripShip(s, () => ({ x: spot.x + 0.2, y: spot.y }))).toBe(0);
    const empty = fieldToWorld('S', 30, FRONT + 4);
    expect(gripShip(s, () => ({ x: empty.x, y: empty.y }))).toBeNull();
  });
  it('in the siege a tap on my ship chooses it, a tap on a building sends it there', () => {
    const s = siege();
    const at = shipsAt(s.battle!).get(0)!;
    expect(tapBattle(s, at.x, at.y)).toEqual({ did: 'CHOSEN' });
    expect(s.chosen).toEqual([0]);
    const sniper = shipsAt(s.battle!).get(s.battle!.siege.units.find((u) => u.alive && u.team === 'ATTACK' && u.drop === 1)!.idx)!;
    tapBattle(s, sniper.x, sniper.y);
    tapBattle(s, sniper.x, sniper.y);
    expect(s.chosen).toEqual([1, 2]);
    tapBattle(s, at.x, at.y);
    expect(s.chosen).toEqual([0]);
    const cc = s.layout.find((i) => i.id === 'cc')!;
    expect(tapBattle(s, cc.x + 0.5, cc.y + 0.5)).toEqual({ did: 'ORDER' });
    expect(s.commands.at(-1)).toMatchObject({ ships: [0], building: 'cc' });
  });
  it('on the field a chosen group keeps its rings only while a focus order can be given (owner 2026-12-15)', () => {
    const s = lining();
    const spot = fieldToWorld('S', 20, FRONT + 4);
    tapBattle(s, spot.x, spot.y);
    expect(tapBattle(s, spot.x, spot.y)).toEqual({ did: 'CHOSEN' });
    commitWhole(s);
    beginBattle(s, { seed: 2, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 2) }], formation: 'STANDARD' });
    advanceLive(s, 1000);
    expect(s.battle!.phase).toBe('FIELD');
    expect(chosenRings(s)).toHaveLength(1);
    // The orders spent, the field takes no finger and shows no ring; the group stays chosen for the advance on the base.
    s.commands.push(...[0, 1, 2].map((i) => ({ tick: i, ships: [0], foes: [0] })));
    expect(chosenRings(s)).toEqual([]);
    const at = shipsAt(s.battle!).get(0)!;
    expect(tapBattle(s, at.x, at.y)).toEqual({ did: 'NONE', why: null });
    for (let i = 0; i < 6000 && s.battle!.phase === 'FIELD'; i++) advanceLive(s, 1000 / 30);
    expect(chosenRings(s).length).toBeGreaterThan(0);
  });
  it('a ship is chosen where it is drawn, at its own flying height, not at a fixed one (owner 2026-12-15)', () => {
    const s = siege();
    const at = shipsAt(s.battle!).get(0)!;
    const h = flightHeight({ idx: 0, ship: s.fleet[0]!.ship }, s.battle!.siege.units[0]);
    expect(Math.abs(h - SHIP_H)).toBeGreaterThan(0.3); // ships do not fly at the old fixed height
    // A slanted sight: each unit of height moves the finger's reading one tile back along x.
    const sight = (gx: number, gy: number) => (height: number) => ({ x: gx + height, y: gy });
    expect(tapBattle(s, at.x - h, at.y, sight(at.x - h, at.y))).toEqual({ did: 'CHOSEN' });
    expect(s.chosen).toEqual([0]);
    s.chosen = [];
    // The finger on its shadow: right under the ship, its sight passes far past the hull at the hull's height.
    tapBattle(s, at.x, at.y, sight(at.x, at.y));
    expect(s.chosen).not.toContain(0);
  });
  it('a ship is chosen by a finger on its hull, not on its shadow (owner 2026-12-07)', () => {
    const s = siege();
    // The Swarm's last drone toward the finger's hull reading, so none of its own stands where that reading falls.
    const at = [...shipsAt(s.battle!)].filter(([idx]) => idx < bodiesOf('SWARM')).map(([, p]) => p).sort((a, b) => b.x + b.y - a.x - a.y)[0]!;
    // The finger on the drawn hull: its ground reading lies SHIP_H short on both axes, its hull-height reading is the ship.
    expect(tapBattle(s, at.x - SHIP_H, at.y - SHIP_H, () => at)).toEqual({ did: 'CHOSEN' });
    expect(s.chosen).toEqual([0]);
    s.chosen = [];
    // The finger on its shadow: the ground reading is the ship's own ground point, its hull reading lies SHIP_H past it,
    // which is no longer the ship (a neighbour may be there, so only this ship is asked about).
    tapBattle(s, at.x, at.y, () => ({ x: at.x + SHIP_H, y: at.y + SHIP_H }));
    expect(s.chosen).not.toContain(0);
  });
  it('buildings are still tapped on the ground, whatever the hull reading is', () => {
    const s = siege();
    const at = shipsAt(s.battle!).get(0)!;
    tapBattle(s, at.x - SHIP_H, at.y - SHIP_H, () => at);
    const cc = s.layout.find((i) => i.id === 'cc')!;
    const gx = cc.x + 0.5, gy = cc.y + 0.5;
    expect(tapBattle(s, gx, gy, () => ({ x: gx + SHIP_H, y: gy + SHIP_H }))).toEqual({ did: 'ORDER' });
  });
  it('lining up, a placed ship is gripped by its hull and not by its shadow', () => {
    const s = lining();
    const spot = fieldToWorld('S', 20, FRONT + 4);
    tapBattle(s, spot.x, spot.y);
    expect(gripShip(s, () => ({ x: spot.x, y: spot.y }))).toBe(0);
    expect(gripShip(s, () => ({ x: spot.x + SHIP_H, y: spot.y + SHIP_H }))).toBeNull();
    chooseType(s, 'SNIPER');
    // A held finger on the hull does not stream another ship; a finger on the shadow's ground still can.
    const f = fieldToWorld('S', 30, FRONT + 4);
    expect(canStream(s, f.x, f.y, () => ({ x: f.x + SHIP_H, y: f.y + SHIP_H }))).toBe(true);
    expect(canStream(s, spot.x - SHIP_H, spot.y - SHIP_H, () => spot)).toBe(false);
  });
  it('the field won, the siege begins with each ship drawn where it stood, off the base, and a tap on a building sends it there (owner 2026-12-17)', () => {
    const s = scouted();
    commitWhole(s);
    beginBattle(s, { seed: 2, layout, garrisons: [], formation: 'STANDARD' });
    for (let i = 0; i < 6000 && s.battle!.phase !== 'SIEGE'; i++) advanceLive(s, 1000 / 30);
    const b = s.battle!;
    expect(b.phase).toBe('SIEGE');
    const u = b.siege.units.find((x) => x.team === 'ATTACK' && x.drop === 0 && x.alive)!;
    const at = shipsAt(b).get(u.idx)!;
    expect(at).toEqual({ x: u.x, y: u.y });
    expect(at.y).toBeGreaterThan(SIEGE.size);
    expect(tapBattle(s, at.x, at.y)).toEqual({ did: 'CHOSEN' });
    const cc = s.layout.find((i) => i.id === 'cc')!;
    expect(tapBattle(s, cc.x + 0.5, cc.y + 0.5)).toEqual({ did: 'ORDER' });
  });
  it('a tap on a building with no ship chosen says to choose first', () => {
    const s = siege();
    const cc = s.layout.find((i) => i.id === 'cc')!;
    expect(tapBattle(s, cc.x + 0.5, cc.y + 0.5)).toEqual({ did: 'NONE', why: 'CHOOSE_FIRST' });
  });
  it('a chosen capsule goes where the finger lands', () => {
    const s = siege();
    selectCapsule(s, 'PLASMA');
    expect(tapBattle(s, 20, 20)).toEqual({ did: 'CAPSULE' });
    expect(s.selectedCapsule).toBeNull();
  });
});

describe('v2 battle refusals have words', () => {
  it('every new refusal of the battle maps to its own line', async () => {
    const { refusalKey } = await import('../src/v2base/names.js');
    for (const code of ['BAD_COMMANDS', 'BAD_POSITION', 'NO_CAPSULE_CHOSEN', 'CHOOSE_FIRST', 'NOT_HERE']) expect(refusalKey(code)).toBe(code);
  });
});
