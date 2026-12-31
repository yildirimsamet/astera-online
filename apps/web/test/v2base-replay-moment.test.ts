import { afterEach, describe, expect, it, vi } from 'vitest';
import { fieldToWorld, hashBattle, sampleKm5Base, sampleKm5Garrisons, sampleShips } from '@astera/rules/siege2d';
import { advanceLive, beginBattle, confirmSide, endBattle, scoutSession, type LiveRaid } from '../src/v2base/liveRaid.js';
import { LEAD_TICKS, findMoment, marksAt, momentFrame, openMoment, slowAt, underMark } from '../src/v2base/replayMoment.js';
import { replayAgain } from '../src/v2base/replay.js';
import { windInSlices } from '../src/v2base/wind.js';
import { screenOf } from '../src/v2base/cameraView.js';
import { raidPose } from '../src/v2base/battleView.js';
import { SHIP_H } from '../src/v2base/siegeFx.js';
import { FIELD } from '../src/v2base/terrain.js';
import { commitWhole } from './wholeFleet.js';

/** THE BREAKING MOMENT PLAYED AGAIN (v2 growth phase 5): the battle is wound to it unseen, and its outcome never changes. */
const begin = (n: number, ship: 'SNIPER' | 'SWARM' = 'SNIPER', home = false) => (): LiveRaid => {
  const live = scoutSession({ raidId: 'm', layout: sampleKm5Base(), fleet: sampleShips(ship, 1, n) });
  confirmSide(live);
  commitWhole(live);
  beginBattle(live, { seed: 7, layout: sampleKm5Base(), garrisons: home ? sampleKm5Garrisons() : [], formation: 'STANDARD' });
  return live;
};
const siege = begin(12);
const toEnd = (live: LiveRaid): LiveRaid => { while (!live.battle!.finished) advanceLive(live, 40); return live; };
const go = new AbortController().signal;
const found = async (make = siege, end: number | null = null) => (await findMoment(make, { team: 'ATTACK', won: false, end }, go))!;
afterEach(() => { vi.restoreAllMocks(); });

describe('winding to the moment', () => {
  it('stops four seconds before it, its past unseen: nothing of it is left to draw or to sound', async () => {
    const f = await found();
    const live = (await openMoment(siege, f, go))!;
    expect(LEAD_TICKS).toBe(120);
    expect(live.battle!.tick).toBe(f.moment.tick - LEAD_TICKS);
    expect(live.fieldEvents).toEqual([]);
    expect(live.carry).toBe(0);
  });

  it('a moment in the first four seconds opens from the start', async () => {
    const f = await found();
    const live = (await openMoment(siege, { ...f, moment: { ...f.moment, tick: 90 } }, go))!;
    expect(live.battle!.tick).toBe(0);
  });

  it.each([['in the siege', siege], ['on the field', begin(8, 'SWARM', true)]])('wound to the moment or played from the start, the battle ends the same (%s)', async (_, make) => {
    const f = await found(make);
    const wound = toEnd((await openMoment(make, f, go))!), played = toEnd(make());
    expect(wound.battle!.tick).toBe(played.battle!.tick);
    expect(hashBattle(wound.battle!)).toBe(hashBattle(played.battle!));
    expect(wound.tally).toEqual(played.tally);
  });

  it('half speed changes no step of it', async () => {
    const f = await found();
    const live = (await openMoment(siege, f, go))!;
    while (!live.battle!.finished) advanceLive(live, 16 * (slowAt(f, live.battle!.tick) ? 0.5 : 1));
    expect(hashBattle(live.battle!)).toBe(hashBattle(toEnd(siege()).battle!));
  });

  it('gives the page its turn between slices, and stops when it is no longer wanted', async () => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 5));
    const turns = vi.spyOn(globalThis, 'setTimeout');
    const live = siege();
    expect(await windInSlices(live, 200, go)).toBe(true);
    expect(live.battle!.tick).toBe(200);
    expect(turns.mock.calls.length).toBeGreaterThan(20);
    const stop = new AbortController(), other = siege();
    const run = windInSlices(other, 5000, stop.signal);
    stop.abort();
    expect(await run).toBe(false);
    expect(other.battle!.tick).toBeLessThan(200);
  });

  it('tells nothing that would have come after a battle was given up', async () => {
    const f = await found();
    expect(await findMoment(siege, { team: 'ATTACK', won: false, end: 30 }, go)).toBeNull();
    const cut = await found(siege, f.moment.tick + 5);
    expect(cut.fallen.every((d) => d.tick <= f.moment.tick + 5)).toBe(true);
  });
});

describe('a battle just fought, made again on the phone', () => {
  it('ends as it did, given up where it was given up', () => {
    const live = siege();
    for (let i = 0; i < 60; i++) advanceLive(live, 100);
    endBattle(live);
    const again = replayAgain(live)!;
    expect(again.battle!.tick).toBe(0);
    while (again.battle!.tick < live.battle!.tick) advanceLive(again, 40);
    endBattle(again);
    expect(hashBattle(again.battle!)).toBe(hashBattle(live.battle!));
  });
  it('there is none before a battle', () => {
    expect(replayAgain(scoutSession({ raidId: 'm', layout: sampleKm5Base(), fleet: [] }))).toBeNull();
  });
});

describe('what the moment shows', () => {
  it('marks each ship that falls in it and each that felled one, from a second before to its end', async () => {
    const f = await found();
    expect(f.fallen).toHaveLength(f.moment.lost);
    const live = (await openMoment(siege, f, go))!;
    expect(underMark(f, f.moment.tick - 31)).toBe(false);
    expect(marksAt(f, live)).toEqual({ fallen: [], strikers: [] });
    await windInSlices(live, f.moment.tick - 30, go);
    const seen = marksAt(f, live);
    expect(seen.fallen).toHaveLength(f.moment.lost);
    expect(seen.fallen.every((m) => m.flying)).toBe(true);
    expect(seen.strikers.length).toBeGreaterThan(0);
    await windInSlices(live, f.moment.tick, go);
    // The one just down is marked where it fell.
    expect(marksAt(f, live).fallen[0]).toMatchObject({ flying: false, x: f.fallen[0]!.x, y: f.fallen[0]!.y });
    expect(slowAt(f, f.moment.tick - 1)).toBe(false);
    expect(slowAt(f, f.moment.tick)).toBe(true);
    expect(slowAt(f, f.moment.tick + 89)).toBe(true);
    expect(slowAt(f, f.moment.tick + 90)).toBe(false);
    expect(underMark(f, f.moment.tick + 90)).toBe(false);
  });

  it('is framed with every ship that falls in it on the phone’s screen, clear of the keys', async () => {
    for (const make of [siege, begin(8, 'SWARM', true)]) {
      const f = await found(make);
      const live = (await openMoment(make, f, go))!;
      const size = { width: 350, height: 812 }, clear = { top: 120, bottom: 70 };
      const at = momentFrame(f, live, size, clear);
      const view = { x: at.x, z: at.z, zoom: at.zoom!, pose: raidPose(live) };
      for (const d of f.fallen) {
        const p = screenOf(view, size, { x: d.x - FIELD, y: SHIP_H, z: d.y - FIELD });
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(size.width);
        expect(p.y).toBeGreaterThan(clear.top);
        expect(p.y).toBeLessThan(size.height - clear.bottom);
      }
    }
  });

  it('on a desk it comes no nearer than leaves 28 tiles from top to bottom', async () => {
    const whole = await found(), live = (await openMoment(siege, whole, go))!;
    const f = { ...whole, fallen: [{ ...whole.fallen[0]!, by: null }] };
    const at = momentFrame(f, live, { width: 1440, height: 900 }, { top: 90, bottom: 120 });
    expect(at.zoom).toBeLessThanOrEqual(900 / 28 + 1e-6);
    expect(momentFrame(f, live, { width: 350, height: 812 }, { top: 90, bottom: 120 }).zoom).toBeLessThanOrEqual(350 / 16 + 1e-6);
  });

  it('shows the ships that shot them too, where both fit', async () => {
    const make = begin(12, 'SNIPER', true);
    const f = (await findMoment(make, { team: 'DEFENSE', won: false, end: null }, go))!;
    const shooters = f.fallen.flatMap(({ by }) => (typeof by?.id === 'number' ? [by.id] : []));
    expect(shooters.length).toBeGreaterThan(0);
    const live = (await openMoment(make, f, go))!;
    const size = { width: 700, height: 900 }, clear = { top: 90, bottom: 120 };
    const at = momentFrame(f, live, size, clear);
    const view = { x: at.x, z: at.z, zoom: at.zoom!, pose: raidPose(live) };
    for (const idx of shooters) {
      const ship = live.battle!.field.ships[idx]!, on = fieldToWorld(live.battle!.side, ship.x, ship.y);
      const p = screenOf(view, size, { x: on.x - FIELD, y: SHIP_H, z: on.y - FIELD });
      expect(p.x > 0 && p.x < size.width && p.y > clear.top && p.y < size.height - clear.bottom).toBe(true);
    }
  });
});
