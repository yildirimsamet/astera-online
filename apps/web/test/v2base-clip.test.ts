import { describe, expect, it } from 'vitest';
import { sampleKm3Fleets, sampleKm5Base, sampleShips, type FleetShip } from '@astera/rules/siege2d';
import { TURN_MS, screenOf, tacticalPose } from '../src/v2base/cameraView.js';
import { CLIP, FILM, fieldCount, wonField, planClip, seekClip } from '../src/v2base/clip.js';
import { advanceLive, beginBattle, confirmSide, drawnAt, scoutSession, takeFieldEvents, type LiveRaid } from '../src/v2base/liveRaid.js';
import { LANDING_S, SHIP_H } from '../src/v2base/siegeFx.js';
import { FIELD, FIELD_REACH, zoomRange } from '../src/v2base/terrain.js';
import { fieldToWorld } from '@astera/rules/siege2d';
import { commitWhole } from './wholeFleet.js';

/** THE BATTLE CLIP (owner 2026-12-25): the field's fight, from a second before its first shot, 10–15 s, held in the middle. */
const battle = (fleet: FleetShip[], home: FleetShip[], seed = 7) => (): LiveRaid => {
  const live = scoutSession({ raidId: 'clip', layout: sampleKm5Base(), fleet, defence: { fleet: home, formation: 'STANDARD' } });
  confirmSide(live);
  commitWhole(live);
  beginBattle(live, { seed, layout: sampleKm5Base(), garrisons: home.length > 0 ? [{ buildingId: 'fh1', ships: home }] : [], formation: 'STANDARD' });
  return live;
};
const km3 = sampleKm3Fleets();
const even = battle(km3.attack, km3.home);
const near = battle([...sampleShips('BULWARK', 1, 2), ...sampleShips('SNIPER', 1, 4)], [...sampleShips('SHIELD', 1, 3), ...sampleShips('SNIPER', 1, 5)], 1);
const rout = battle(sampleShips('SWARM', 1, 20), sampleShips('SNIPER', 1, 2), 3);
const undefended = battle(sampleShips('SWARM', 1, 10), [], 3);

const FIRE = new Set(['SHOT', 'LANCE', 'SHELL', 'HIT']);
/** Plays the clip's frames as the recorder does; the frame the first shot is fired in, and what each frame shows. */
function play(make: () => LiveRaid) {
  const plan = planClip(make());
  if (!plan) throw new Error('no clip');
  const live = make();
  seekClip(live, plan);
  let first = -1;
  const seen: { x: number; y: number }[] = [];
  for (let i = -CLIP.settle; i < plan.frames; i++) {
    advanceLive(live, 1000 / CLIP.fps);
    if (takeFieldEvents(live).some((e) => FIRE.has(e.kind)) && first < 0) first = i;
    const b = live.battle!;
    if (i >= 0 && b.phase === 'FIELD') for (const u of b.field.ships) if (u.alive) seen.push(drawnAt(live, { idx: u.idx, ...fieldToWorld(b.side, u.x, u.y) }));
  }
  return { plan, live, first, seen };
}

describe('what the clip shows of a battle', () => {
  it('opens one second before the first shot', () => {
    const { first } = play(even);
    expect(Math.abs(first - CLIP.lead * CLIP.fps)).toBeLessThanOrEqual(1);
  });

  it('holds the line-up still when the first shot comes sooner than that', () => {
    const { plan, first } = play(near);
    expect(plan.from).toBe(0);
    expect(plan.hold).toBeGreaterThan(0);
    expect(Math.abs(first - CLIP.lead * CLIP.fps)).toBeLessThanOrEqual(1);
  });

  it('has every ship down from the sky and the ground in its battle colours before the first frame it keeps', () => {
    expect(CLIP.settle / CLIP.fps).toBeGreaterThan(LANDING_S);
    expect((CLIP.settle / CLIP.fps) * 1000).toBeGreaterThan(TURN_MS);
  });

  it('runs its whole length over a fight that lasts', () => {
    const { plan } = play(even);
    expect(plan.frames).toBe(CLIP.seconds * CLIP.fps);
    expect(CLIP.seconds).toBeGreaterThanOrEqual(10);
    expect(CLIP.seconds).toBeLessThanOrEqual(15);
  });

  it('ends just after a field won early, never inside the base', () => {
    const { plan, live } = play(rout);
    expect(plan.frames).toBeLessThan(CLIP.seconds * CLIP.fps);
    expect(live.battle!.field.finished).toBe(true);
    const over = live.battle!.tick - live.battle!.siegeAt;
    expect(over / CLIP.fps).toBeLessThanOrEqual(CLIP.tail + 0.1);
  });

  it('has nothing to show when no fleet met the raid', () => {
    expect(planClip(undefended())).toBeNull();
  });

  it('counts both fleets for the bar over the fight: whole at first, never growing, the beaten one at none', () => {
    const { live } = play(rout);
    // A Swarm flies as three.
    expect(fieldCount(rout())).toMatchObject({ ours: { ships: 60 }, theirs: { ships: 2 } });
    expect(fieldCount(live).theirs).toEqual({ ships: 0, hp: 0 });
    const plan = planClip(even())!, moving = even();
    seekClip(moving, plan);
    let was = fieldCount(moving);
    for (let i = 0; i < plan.frames; i++) {
      advanceLive(moving, 1000 / CLIP.fps);
      const now = fieldCount(moving);
      expect(now.ours.ships).toBeLessThanOrEqual(was.ours.ships);
      expect(now.theirs.ships).toBeLessThanOrEqual(was.theirs.ships);
      was = now;
    }
  });

  it('is short enough for a feed with its opening and its close', () => {
    const seconds = (FILM.intro + FILM.outro) / CLIP.fps + CLIP.seconds;
    expect(seconds).toBeLessThanOrEqual(18);
  });

  it('keeps every ship in the picture, inside the frame round it, the whole clip', () => {
    for (const make of [even, near, rout]) {
      const { plan, live, seen } = play(make);
      const view = { ...plan.focus, pose: tacticalPose(live.side) };
      // The camera takes it as it is, and does not hold it further in or out.
      const range = zoomRange(CLIP.view.width, CLIP.view.height, FIELD_REACH, view.pose);
      expect(view.zoom).toBeGreaterThanOrEqual(range.min);
      expect(view.zoom).toBeLessThanOrEqual(range.max);
      for (const p of seen) {
        // Where it flies, not the ground under it: from above, height leans a ship out of the picture.
        const at = screenOf(view, CLIP.view, { x: p.x - FIELD, y: SHIP_H, z: p.y - FIELD });
        const hull = view.zoom * 1.5;
        expect(at.x).toBeGreaterThanOrEqual(CLIP.frame.side + hull);
        expect(at.x).toBeLessThanOrEqual(CLIP.view.width - CLIP.frame.side - hull);
        expect(at.y).toBeGreaterThanOrEqual(CLIP.frame.top + hull);
        expect(at.y).toBeLessThanOrEqual(CLIP.view.height - CLIP.frame.bottom - hull);
      }
    }
  });
});

describe('which battles are offered to be shared (owner 2026-12-25: the field was won)', () => {
  const fought = (make: () => LiveRaid): LiveRaid => {
    const live = make();
    while (!live.battle!.finished && live.battle!.phase === 'FIELD') advanceLive(live, 1000);
    return live;
  };
  it('a won field is', () => { expect(wonField(fought(rout))).toBe(true); });
  it('a lost one is not', () => { expect(wonField(fought(battle(sampleShips('SWARM', 1, 1), km3.home)))).toBe(false); });
  it('one still being fought is not', () => { expect(wonField(even())).toBe(false); });
  it('a base nobody defended is not: there was no battle to film', () => { expect(wonField(fought(undefended))).toBe(false); });
  it('no battle is not', () => { expect(wonField(null)).toBe(false); });
});
