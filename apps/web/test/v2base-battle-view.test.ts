import { describe, expect, it } from 'vitest';
import { MEYDAN, TAUNT_RADIUS, fieldToWorld, queueBattleCapsules, sampleKm5Base, sampleShips, type FleetShip } from '@astera/rules/siege2d';
import { readFileSync } from 'node:fs';
import { ISO, TURN_MS, screenOf, tacticalPose, turning } from '../src/v2base/cameraView.js';
import { FOLLOW_STEP, MARK, askFocus, cameraCue, entryLook, turnSpan, lineUpYaw, scoreShown, battleForce, fieldFollow, fieldFrame, raidPose, battleSprites, chosenRings, fieldMarks, fieldMoments, fieldYaw, battleZones, fieldFrames, homeMiddle, neutralHatch, targetMarks, tauntRings } from '../src/v2base/battleView.js';
import { advanceLive, beginBattle, cancelSide, chooseSide, chooseType, commitPlan, confirmSide, orderAt, placeAt, scoutSession, shipsAt, takeFieldEvents, tapShip, type LiveRaid } from '../src/v2base/liveRaid.js';
import { FIELD, FIELD_REACH, lineUpZoom, zoomRange } from '../src/v2base/terrain.js';

/**
 * THE MEYDAN ON SCREEN (plan 2026-12-06). Before the battle the fleet hovers where it will line up; on the field
 * every ship of both fleets is drawn where the engine has it, turned onto the chosen side of the base; what they
 * do to each other becomes the same moments the siege's effects draw.
 */
const FLEET: FleetShip[] = [...sampleShips('SWARM', 1, 1), ...sampleShips('SNIPER', 1, 2), ...sampleShips('SHIELD', 1, 1)];
const layout = sampleKm5Base();
const FRONT = MEYDAN.depth - MEYDAN.deploy;
function scouted(): LiveRaid {
  return scoutSession({ raidId: 'r', layout, fleet: FLEET });
}
function live(side: 'S' | 'E' = 'S'): LiveRaid {
  const s = scouted();
  chooseSide(s, side);
  commitPlan(s);
  beginBattle(s, { seed: 4, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 2) }], formation: 'STANDARD' });
  return s;
}

describe('v2 battle view: the fleets on the field', () => {
  /** Owner 2026-12-08: "İlk aşamada bir alan seçince rakibin formasyonu görünsün" — where the battle will start them. */
  it('once a field is touched, the home fleet stands where the battle will start it, numbered as the battle numbers it', () => {
    const held = sampleShips('SNIPER', 1, 2);
    const s = scoutSession({ raidId: 'r', layout, fleet: FLEET, defence: { fleet: held, formation: 'PINCER' } });
    expect(battleSprites(s).filter((u) => u.team === 'DEFENSE'), 'no field chosen yet').toEqual([]);
    chooseSide(s, 'E');
    const seen = battleSprites(s).filter((u) => u.team === 'DEFENSE');
    commitPlan(s);
    beginBattle(s, { seed: 4, layout, garrisons: [{ buildingId: 'fh1', ships: held }], formation: 'PINCER' });
    const start = battleSprites(s).filter((u) => u.team === 'DEFENSE');
    expect(seen.length).toBe(2);
    expect(seen.map((u) => ({ idx: u.idx, ship: u.ship, x: u.x, y: u.y }))).toEqual(start.map((u) => ({ idx: u.idx, ship: u.ship, x: u.x, y: u.y })));
  });
  it('a home Shield seen in the scout faces the field the attacker comes from', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: [...sampleShips('SHIELD', 1, 1)], defence: { fleet: sampleShips('SHIELD', 1, 1), formation: 'STANDARD' } });
    chooseSide(s, 'S');
    confirmSide(s);
    expect(placeAt(s, 24, 40)).not.toBeNull();
    const rings = tauntRings(s);
    const mine = rings.find((r) => r.team === 'ATTACK')!, theirs = rings.find((r) => r.team === 'DEFENSE')!;
    expect(Math.abs(Math.abs(mine.face - theirs.face) - Math.PI)).toBeLessThan(1e-9);
    // Owner 2026-12-09 (M1, "Effect'e boğmamalıyız"): the home Shields' lure fields piled into one red smear; while
    // lining up only mine show their reach, the home fleet's only their wall.
    expect(mine.lure).toBe(true);
    expect(theirs.lure).toBe(false);
    expect(theirs.guard).toBe(1);
  });
  it('the camera over a touched field looks at the middle of the home fleet', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: FLEET, defence: { fleet: sampleShips('SNIPER', 1, 3), formation: 'STANDARD' } });
    expect(homeMiddle(s), 'nothing touched yet').toBeNull();
    chooseSide(s, 'W');
    const home = battleSprites(s).filter((u) => u.team === 'DEFENSE');
    const mid = homeMiddle(s)!;
    expect(mid.x).toBeCloseTo(home.reduce((n, u) => n + u.x, 0) / home.length, 9);
    expect(mid.y).toBeCloseTo(home.reduce((n, u) => n + u.y, 0) / home.length, 9);
  });
  it('an older server that sends no home fleet shows none', () => {
    const s = scouted();
    chooseSide(s, 'S');
    expect(battleSprites(s).some((u) => u.team === 'DEFENSE')).toBe(false);
  });
  it('lining up, only the ships placed by hand are drawn, one sprite per body, each keeping its sprite as more land', () => {
    const s = scouted();
    chooseSide(s, 'E');
    expect(battleSprites(s)).toEqual([]);
    confirmSide(s);
    chooseType(s, 'SNIPER');
    placeAt(s, 20, FRONT + 4);
    const one = battleSprites(s);
    expect(one).toHaveLength(1);
    const at = fieldToWorld('E', 20, FRONT + 4);
    expect(Math.hypot(one[0]!.x - at.x, one[0]!.y - at.y)).toBeLessThan(0.01);
    chooseType(s, 'SWARM');
    placeAt(s, 30, FRONT + 4);
    const six = battleSprites(s);
    expect(six).toHaveLength(6);
    expect(six.find((u) => u.ship === 'SNIPER')!.idx).toBe(one[0]!.idx);
  });
  it('in the battle both fleets are drawn where the engine has them, the defenders too', () => {
    const s = live('E');
    const sprites = battleSprites(s);
    expect(sprites.filter((u) => u.team === 'DEFENSE')).toHaveLength(2);
    const u = s.battle!.field.ships[0]!;
    const at = fieldToWorld('E', u.x, u.y);
    const drawn = sprites.find((x) => x.idx === 0)!;
    expect(drawn.x).toBeCloseTo(at.x, 9);
    expect(drawn.y).toBeCloseTo(at.y, 9);
  });
  it('a ship faces on screen the way its nose points on the field', () => {
    const s = live('S');
    const u = s.battle!.field.ships[0]!;
    u.face = Math.PI / 2; // +y on the south field: away from the base, down the screen's y
    expect(fieldYaw(s.battle!, u)).toBeCloseTo(0, 9);
    u.face = 0; // +x
    expect(fieldYaw(s.battle!, u)).toBeCloseTo(Math.PI / 2, 9);
  });
  it('blows, shots, heals and losses on the field become the siege\'s moments, in base tiles', () => {
    const s = live();
    const seen = new Set<string>();
    for (let i = 0; i < 40 * 30 && s.battle!.phase === 'FIELD'; i++) {
      advanceLive(s, 1000 / 30);
      for (const m of fieldMoments(s.battle!, takeFieldEvents(s))) {
        seen.add(m.kind);
        expect(Number.isFinite(m.x0) && Number.isFinite(m.y1)).toBe(true);
        expect(m.y0, 'south field lies below the base').toBeGreaterThan(40);
        if (m.kind === 'BLOW') expect(s.battle!.field.ships[m.from!]!.team).toBe('ATTACK');
        if (m.kind === 'SHOT') expect(s.battle!.field.ships[m.from!]!.team).toBe('DEFENSE');
      }
    }
    expect([...seen].sort()).toEqual(expect.arrayContaining(['BLOW', 'LOSS', 'SHOT']));
  });
});

describe('v2 battle view: the Lancer lance (K2)', () => {
  it('a lance is one shot to the end of its run, with a strike at each ship it goes through, in order', () => {
    const s = live();
    const b = s.battle!;
    const [a, d] = [b.field.ships.find((u) => u.team === 'ATTACK')!, b.field.ships.find((u) => u.team === 'DEFENSE')!];
    const end = { x: d.x, y: d.y - 3 };
    const [m] = fieldMoments(b, [{ kind: 'LANCE', by: a.idx, to: d.idx, x: end.x, y: end.y, flight: 18, through: [d.idx] }]);
    const w = fieldToWorld(b.side, end.x, end.y);
    expect(m).toMatchObject({ kind: 'BLOW', from: a.idx });
    expect(m!.to, 'drawn to the end of its run, not cut at its mark (R2-F1)').toBeUndefined();
    expect(m!.x1).toBeCloseTo(w.x, 6);
    expect(m!.flight).toBeCloseTo(18 / MEYDAN.tickRate, 6);
    expect(m!.through).toHaveLength(1);
    expect(m!.through![0]!.delay).toBeGreaterThan(0);
    expect(m!.through![0]!.delay).toBeLessThan(m!.flight!);
  });
});

describe('v2 battle view: the Shield barrier is seen (K1b / X4, owner 2026-12-07)', () => {
  it('a field Shield shows its barrier: its front faces its mark, its strength is the share left, nothing while broken', () => {
    const s = live();
    const b = s.battle!;
    const shield = b.field.ships.find((u) => u.ship === 'SHIELD')!;
    const foe = b.field.ships.find((u) => u.team !== shield.team)!;
    shield.target = foe.idx;
    shield.face = Math.atan2(foe.y - shield.y, foe.x - shield.x);
    shield.barrier = shield.barrierMax * 0.4;
    const ring = tauntRings(s).find((r) => r.idx === shield.idx)!;
    const a = fieldToWorld(b.side, shield.x, shield.y), f = fieldToWorld(b.side, foe.x, foe.y);
    expect(ring.face).toBeCloseTo(Math.atan2(-(f.y - a.y), f.x - a.x), 6);
    expect(ring.guard).toBeCloseTo(0.4, 6);
    expect(battleSprites(s).find((u) => u.idx === shield.idx)!.guard).toBeCloseTo(0.4, 6);
    expect(battleSprites(s).find((u) => u.ship !== 'SHIELD')!.guard).toBeUndefined();
    shield.down = 30;
    expect(tauntRings(s).find((r) => r.idx === shield.idx)!.guard).toBe(0);
  });
  it('my lure rings show while lining up, and in the fight only round a Shield the player has chosen (savaş kalbi §10.4-4)', () => {
    const before = scouted();
    chooseSide(before, 'S');
    confirmSide(before);
    chooseType(before, 'SHIELD');
    expect(placeAt(before, 24, FRONT + 6)).not.toBeNull();
    expect(tauntRings(before).length).toBeGreaterThan(0);
    expect(tauntRings(before).filter((r) => r.team === 'ATTACK').every((r) => r.lure)).toBe(true);
    const s = live();
    const b = s.battle!;
    expect(tauntRings(s).some((r) => r.lure)).toBe(false);
    const mine = b.field.ships.find((u) => u.ship === 'SHIELD' && u.team === 'ATTACK')!;
    tapShip(s, mine.fleetIdx);
    const shown = tauntRings(s).filter((r) => r.lure);
    expect(shown.map((r) => r.idx)).toEqual([mine.idx]);
    // The barrier front stays on every Shield: it is the wall's state, not a reach.
    tapShip(s, b.field.ships.find((u) => u.ship === 'SWARM' && u.team === 'ATTACK')!.fleetIdx);
    expect(tauntRings(s).some((r) => r.lure)).toBe(false);
    expect(tauntRings(s).filter((r) => r.guard > 0).map((r) => r.idx)).toEqual([mine.idx]);
  });
  it('a ship lost says whose it was (review E3: only my own losses are felt)', () => {
    const s = live();
    const b = s.battle!;
    const mine = b.field.ships.find((u) => u.team === 'ATTACK')!;
    const theirs = b.field.ships.find((u) => u.team === 'DEFENSE')!;
    const out = fieldMoments(b, [{ kind: 'DOWN', to: mine.idx }, { kind: 'DOWN', to: theirs.idx }]);
    expect(out.map((m) => [m.kind, m.foe])).toEqual([['LOSS', false], ['LOSS', true]]);
  });
  it('the barrier breaking and coming back are moments at the Shield, toward its front', () => {
    const s = live();
    const b = s.battle!;
    const shield = b.field.ships.find((u) => u.ship === 'SHIELD')!;
    const out = fieldMoments(b, [{ kind: 'OVERLOAD', to: shield.idx }, { kind: 'RAISE', to: shield.idx }]);
    expect(out.map((m) => m.kind)).toEqual(['SHATTER', 'RAISE']);
    const at = fieldToWorld(b.side, shield.x, shield.y);
    expect(out[0]!.x0).toBeCloseTo(at.x, 6);
    expect(out[0]!.from).toBe(shield.idx);
    expect(Math.hypot(out[0]!.x1 - at.x, out[0]!.y1 - at.y)).toBeGreaterThan(0.5);
  });
});

describe('v2 battle view: the parts’ and armour’s moments (Faz 4)', () => {
  it('a deflected round, torn armour and a death’s shrapnel are moments at the right place; the shrapnel carries its reach', () => {
    const s = live();
    const b = s.battle!;
    const [a, d] = [b.field.ships.find((u) => u.team === 'ATTACK')!, b.field.ships.find((u) => u.team === 'DEFENSE')!];
    const out = fieldMoments(b, [
      { kind: 'DEFLECT', by: a.idx, to: d.idx, absorbed: 9 },
      { kind: 'SHRED', by: a.idx, to: d.idx, amount: 4, ticks: 40 },
      { kind: 'SHRAPNEL', by: d.idx, x: d.x, y: d.y, radius: 6 },
    ]);
    expect(out.map((m) => m.kind)).toEqual(['DEFLECT', 'SHRED', 'SHRAPNEL']);
    const at = fieldToWorld(b.side, d.x, d.y), from = fieldToWorld(b.side, a.x, a.y);
    expect(out[0]).toMatchObject({ from: a.idx, to: d.idx });
    expect(out[0]!.x0).toBeCloseTo(from.x, 6);
    expect(out[0]!.x1).toBeCloseTo(at.x, 6);
    expect(out[1]).toMatchObject({ to: d.idx });
    expect(out[2]!.x0).toBeCloseTo(at.x, 6);
    expect(out[2]!.y0).toBeCloseTo(at.y, 6);
    const edge = fieldToWorld(b.side, d.x + 6, d.y);
    expect(out[2]!.reach).toBeCloseTo(Math.hypot(edge.x - at.x, edge.y - at.y), 6);
  });
});

describe('v2 battle view: a shot in three beats (owner 2026-12-07)', () => {
  it('an aim is drawn as an aim, a shot leaves with its flight time, and the landing draws nothing more', () => {
    const s = live();
    const b = s.battle!;
    const [a, d] = [b.field.ships.find((u) => u.team === 'ATTACK')!, b.field.ships.find((u) => u.team === 'DEFENSE')!];
    const out = fieldMoments(b, [
      { kind: 'AIM', by: a.idx, to: d.idx, ticks: 12 },
      { kind: 'SHOT', by: a.idx, to: d.idx, flight: 15 },
      { kind: 'HIT', by: a.idx, to: d.idx, amount: 10 },
    ]);
    expect(out.map((m) => m.kind)).toEqual(['AIM', 'BLOW']);
    expect(out[0]!.aim).toBeCloseTo(12 / MEYDAN.tickRate, 6);
    expect(out[1]!.flight).toBeCloseTo(15 / MEYDAN.tickRate, 6);
  });
  it('a shot a Shield stopped draws the Shield barrier lighting up toward the shooter as the shot lands (K1)', () => {
    const s = live();
    const b = s.battle!;
    const [a, d] = [b.field.ships.find((u) => u.team === 'ATTACK')!, b.field.ships.find((u) => u.team === 'DEFENSE')!];
    const [g] = fieldMoments(b, [{ kind: 'BLOCK', by: a.idx, to: d.idx, meant: d.idx, flight: 12 }]);
    expect(g).toMatchObject({ kind: 'GUARD', from: a.idx, to: d.idx });
    expect(g!.flight).toBeCloseTo(12 / MEYDAN.tickRate, 6);
  });
});

/**
 * Owner 2026-12-09 R5: "Savaş esnasında kamera kendi kendine hareket ediyor, odak falan değiştiriyor. Yapmasın. Ben başka
 * bir yere çekiyorum, kamera geri başka yere odaklıyor." Through the field the camera is the player's alone; it moves by
 * itself once, when the winners fly into the base (the scene itself changes there).
 */
describe('v2 battle view: the camera is the player\'s through the fight (owner 2026-12-09 R5)', () => {
  it('asks for no move while the field or the siege is fought; it goes with the fleet only on its way in', () => {
    const s = live();
    const phases = new Set<string>();
    for (let i = 0; i < 400 && !s.battle!.finished; i++) {
      const cue = cameraCue(s.battle!);
      expect(cue).toBe(s.battle!.phase === 'ENTRY' ? 'FOLLOW' : null);
      phases.add(s.battle!.phase);
      advanceLive(s, 250);
    }
    expect(phases.has('ENTRY')).toBe(true);
  });
});

/**
 * Owner 2026-12-15 (review A3): "Meydan -> Üs savaşına geçişi ikinci bir aşama olarak değil savaş'ın devamı olarak
 * hissettirmek istiyorum." The winners fly on into the base and the camera goes with them: no word over the screen, no
 * cut; the look starts on the fleet and ends on the base, and the tilt from straight down to the base's angle takes the
 * whole way in.
 */
describe('v2 battle view: the field flows on into the base (owner 2026-12-15 A3)', () => {
  const entering = () => {
    const s = live();
    for (let i = 0; i < 4000 && s.battle!.phase === 'FIELD'; i++) advanceLive(s, 1000 / 30);
    expect(s.battle!.phase).toBe('ENTRY');
    return s;
  };
  const target = { x: 1, z: 2, zoom: 30 };
  const fleetMiddle = (s: LiveRaid) => {
    const at = [...shipsAt(s.battle!)].filter(([idx]) => s.battle!.field.ships[idx]!.team === 'ATTACK' && s.battle!.field.ships[idx]!.alive).map(([, p]) => p);
    return { x: at.reduce((n, p) => n + p.x, 0) / at.length - FIELD, z: at.reduce((n, p) => n + p.y, 0) / at.length - FIELD };
  };

  it('the look starts on the fleet and ends on the base, nearer the base every step', () => {
    const s = entering();
    const b = s.battle!;
    const first = entryLook(b, target)!;
    const mid = fleetMiddle(s);
    expect(Math.hypot(first.x - mid.x, first.z - mid.z)).toBeLessThan(1);
    let was = Infinity;
    while (b.phase === 'ENTRY') {
      const look = entryLook(b, target)!;
      const gap = Math.hypot(look.x - target.x, look.z - target.z);
      expect(gap).toBeLessThanOrEqual(was + 0.5);
      was = gap;
      expect(look.zoom).toBe(target.zoom);
      advanceLive(s, 1000 / 30);
    }
    expect(was).toBeLessThan(1.5);
    expect(entryLook(b, target)).toBeNull();
  });

  it('the tilt to the base takes the whole way in, not a snap', () => {
    const s = entering();
    const b = s.battle!;
    expect(raidPose(s)).toEqual(ISO);
    expect(turnSpan(s)).toBeCloseTo(((b.siegeAt - b.entryAt) / 30) * 1000, 0);
    expect(turnSpan(s)).toBeGreaterThan(TURN_MS);
    for (let i = 0; i < 4000 && b.phase === 'ENTRY'; i++) advanceLive(s, 1000 / 30);
    expect(turnSpan(s)).toBe(TURN_MS);
  });

  it('a turn can be given its own length', () => {
    const west = { yaw: -Math.PI / 4, pitch: ISO.pitch };
    expect(turning(ISO, west, TURN_MS, TURN_MS * 4)).not.toEqual(west);
    expect(turning(ISO, west, TURN_MS * 4, TURN_MS * 4)).toBe(west);
  });

  it('no word is thrown over the screen when the fleet goes on into the base', () => {
    for (const f of ['src/v2base/LiveRaidScreen.tsx', 'src/v2base/PracticeRaidScreen.tsx']) {
      expect(readFileSync(f, 'utf8')).not.toContain("'base2.battle.siege'");
    }
  });
});

describe('v2 battle view: the camera keeps the fight in view (owner 2026-12-07)', () => {
  it('goes to the middle of the ships still flying, and only when the fight has moved a step', () => {
    const s = live();
    const b = s.battle!;
    const first = fieldFollow(b, null)!;
    const alive = b.field.ships.filter((u) => u.alive).map((u) => fieldToWorld(b.side, u.x, u.y));
    expect(first.x).toBeCloseTo(alive.reduce((n, p) => n + p.x, 0) / alive.length, 6);
    expect(first.y).toBeCloseTo(alive.reduce((n, p) => n + p.y, 0) / alive.length, 6);
    expect(fieldFollow(b, { x: first.x + FOLLOW_STEP * 0.5, y: first.y })).toBeNull();
    expect(fieldFollow(b, { x: first.x + FOLLOW_STEP * 1.5, y: first.y })).not.toBeNull();
  });
  it('leaves the camera alone once the field is over', () => {
    const s = live();
    while (s.battle!.phase === 'FIELD') advanceLive(s, 1000);
    expect(fieldFollow(s.battle!, null)).toBeNull();
  });
});

/** Savaş kalbi §10.3 A: the field is seen square on (attacker below, home above) whenever it is what the player works on. */
describe('v2 battle view: the tactical camera', () => {
  // Savaş kalbi §12 Z1: the side is chosen looking at the base (its painted art reads only isometric), so asking stays isometric.
  it('looks at the base isometric while a field is chosen and asked about, square on through the line-up', () => {
    const s = scouted();
    expect(raidPose(s)).toEqual(ISO);
    chooseSide(s, 'E');
    expect(raidPose(s)).toEqual(ISO);
    cancelSide(s);
    expect(raidPose(s)).toEqual(ISO);
    chooseSide(s, 'W');
    confirmSide(s);
    expect(s.step).toBe('FORM');
    expect(raidPose(s)).toEqual(tacticalPose('W'));
    expect(raidPose(null)).toEqual(ISO);
  });

  it('keeps the field square on through the fight, and turns back to the base for the siege', () => {
    const s = live('E');
    expect(raidPose(s)).toEqual(tacticalPose('E'));
    while (s.battle!.phase === 'FIELD') advanceLive(s, 1000);
    expect(raidPose(s)).toEqual(ISO);
  });

  it('opens the fight framing both fleets whole and tight (owner 2026-12-06: both fleets first, then free)', () => {
    for (const side of ['S', 'E'] as const) {
      const b = live(side).battle!;
      const size = { width: 350, height: 740 };
      const frame = fieldFrame(b, size)!;
      const pose = tacticalPose(side);
      const ships = b.field.ships.filter((u) => u.alive);
      const xs = ships.map((u) => u.x), ys = ships.map((u) => u.y);
      const mid = fieldToWorld(side, (Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2);
      expect(frame.x, side).toBeCloseTo(mid.x, 6);
      expect(frame.y, side).toBeCloseTo(mid.y, 6);
      // Every corner of the fleets' box, 2 tiles of room round it, is on the screen (a true 3D camera: by projection).
      const corners = (k: number) => [[Math.min(...xs) - k, Math.min(...ys) - k], [Math.max(...xs) + k, Math.min(...ys) - k], [Math.max(...xs) + k, Math.max(...ys) + k], [Math.min(...xs) - k, Math.max(...ys) + k]] as const;
      const inside = (zoom: number, k: number) => corners(k).every(([x, y]) => {
        const w = fieldToWorld(side, x, y);
        const p = screenOf({ x: frame.x - FIELD, z: frame.y - FIELD, zoom, pose }, size, { x: w.x - FIELD, y: 0, z: w.y - FIELD });
        return p.x >= 0 && p.x <= size.width && p.y >= 0 && p.y <= size.height;
      });
      expect(inside(frame.zoom, 2), side).toBe(true);
      // As near as fits (a little nearer and a corner leaves the screen), but never nearer than 16 tiles across.
      const atNearest = Math.abs(frame.zoom - size.width / 16) < 1e-6;
      expect(atNearest || !inside(frame.zoom * 1.25, 2), side).toBe(true);
      expect(frame.zoom).toBeGreaterThanOrEqual(size.width / (MEYDAN.width + 4) - 1e-9);
    }
    const s = live();
    while (s.battle!.phase === 'FIELD') advanceLive(s, 1000);
    expect(fieldFrame(s.battle!, { width: 350, height: 740 })).toBeNull();
  });
});

describe('v2 battle view: a jammed ship is marked as jammed', () => {
  it('a ship under an EMP pulse is drawn jammed until it clears', () => {
    const s = live();
    const u = s.battle!.field.ships.find((o) => o.team === 'DEFENSE')!;
    expect(battleSprites(s).find((o) => o.idx === u.idx)!.jammed).toBeFalsy();
    u.jammed = 12;
    expect(battleSprites(s).find((o) => o.idx === u.idx)!.jammed).toBe(true);
  });
});

describe('v2 battle view: who is winning', () => {
  it('counts both fleets on the field and the defences of the base; a lost ship takes from its side', () => {
    const s = live();
    const b = s.battle!;
    const start = battleForce(b);
    expect(start.ours).toBeGreaterThan(0);
    expect(start.theirs).toBeGreaterThan(b.field.ships.filter((u) => u.team === 'DEFENSE').reduce((n, u) => n + u.hp, 0));
    const mine = b.field.ships.find((u) => u.team === 'ATTACK')!;
    mine.hp = 0; mine.alive = false;
    expect(battleForce(b).ours).toBeLessThan(start.ours);
  });
});

describe('v2 battle view: what a Shield does, on the ground (owner 2026-12-06: tactics must read by eye)', () => {
  const SHIELDED: FleetShip[] = [...sampleShips('SHIELD', 1, 2), ...sampleShips('SNIPER', 1, 2)];
  it('lining up, each of my placed Shields shows the ground whose fire it draws', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: SHIELDED });
    chooseSide(s, 'S');
    confirmSide(s);
    expect(tauntRings(s)).toEqual([]);
    chooseType(s, 'SHIELD');
    placeAt(s, 10, FRONT + 4);
    placeAt(s, 30, FRONT + 4);
    const rings = tauntRings(s);
    expect(rings).toHaveLength(2);
    for (const r of rings) { expect(r.radius).toBe(TAUNT_RADIUS); expect(r.team).toBe('ATTACK'); }
  });
  it('on the field both sides\' Shields show it; a jammed one does not; in the siege none do', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: SHIELDED });
    commitPlan(s);
    beginBattle(s, { seed: 4, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SHIELD', 1, 1) }], formation: 'STANDARD' });
    expect(tauntRings(s).map((r) => r.team).sort()).toEqual(['ATTACK', 'ATTACK', 'DEFENSE']);
    const first = s.battle!.field.ships.find((u) => u.ship === 'SHIELD' && u.team === 'ATTACK')!;
    first.jammed = 10;
    expect(tauntRings(s)).toHaveLength(2);
    const at = fieldToWorld('S', first.x, first.y);
    expect(tauntRings(s).some((r) => Math.hypot(r.x - at.x, r.y - at.y) < 1e-9)).toBe(false);
    s.battle!.phase = 'SIEGE';
    expect(tauntRings(s)).toEqual([]);
  });
});

describe('v2 battle view: capsules thrown on the field are seen there', () => {
  it('a field zone is drawn where it lies, in base tiles, with its own start and end', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: FLEET, capsules: { RAGE: 1 } });
    commitPlan(s);
    beginBattle(s, { seed: 4, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 2) }], formation: 'STANDARD' });
    const at = fieldToWorld('S', 20, 25);
    queueBattleCapsules(s.battle!, [{ tick: 0, capsule: 'RAGE', x: at.x, y: at.y }]);
    advanceLive(s, 1000 / 30);
    const zones = battleZones(s);
    expect(zones).toHaveLength(1);
    expect(zones[0]!.x).toBeCloseTo(at.x, 9);
    expect(zones[0]!.y).toBeCloseTo(at.y, 9);
    expect(zones[0]!.endTick).toBeGreaterThan(s.battle!.tick);
  });
});

describe('v2 battle view: the fields drawn on the ground (lab: the arena frame)', () => {
  it('choosing the side: the chosen field and the three other fields to tap', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: FLEET });
    chooseSide(s, 'E');
    expect(fieldFrames(s).map((f) => f.kind).sort()).toEqual(['CHOSEN', 'NEUTRAL', 'OTHER', 'OTHER', 'OTHER']);
  });
  /** Owner 2026-12-09: "Tam ortaya iki bölümü ayıran … bir alan ekle. Buraya kimse filo koyamasın." Seen, hatched. */
  it('the neutral strip between the two sides is drawn on the touched field and while lining up, hatched, the field wide', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: FLEET });
    chooseSide(s, 'E');
    const neutral = fieldFrames(s).find((f) => f.kind === 'NEUTRAL')!;
    const want = [[0, MEYDAN.deploy], [MEYDAN.width, MEYDAN.deploy], [MEYDAN.width, MEYDAN.deploy + MEYDAN.neutral], [0, MEYDAN.deploy + MEYDAN.neutral]]
      .map(([x, y]) => fieldToWorld('E', x!, y!));
    neutral.corners.forEach((c, i) => { expect(c.x).toBeCloseTo(want[i]!.x, 6); expect(c.y).toBeCloseTo(want[i]!.y, 6); });
    confirmSide(s);
    expect(fieldFrames(s).filter((f) => f.kind === 'NEUTRAL')).toHaveLength(1);
    expect(neutralHatch(neutral, 2).length).toBeGreaterThan(10);
    for (const [a, b] of neutralHatch(neutral, 2)) for (const p of [a, b]) {
      const xs = neutral.corners.map((c) => c.x), ys = neutral.corners.map((c) => c.y);
      expect(p.x).toBeGreaterThanOrEqual(Math.min(...xs) - 1e-6);
      expect(p.x).toBeLessThanOrEqual(Math.max(...xs) + 1e-6);
      expect(p.y).toBeGreaterThanOrEqual(Math.min(...ys) - 1e-6);
      expect(p.y).toBeLessThanOrEqual(Math.max(...ys) + 1e-6);
    }
  });
  it('lining up: the chosen field, the neutral strip and my strip on it, nothing else', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: FLEET });
    chooseSide(s, 'E');
    confirmSide(s);
    const frames = fieldFrames(s);
    expect(frames.map((f) => f.kind).sort()).toEqual(['CHOSEN', 'NEUTRAL', 'STRIP']);
    const strip = frames.find((f) => f.kind === 'STRIP')!;
    placeAt(s, 6, FRONT + 2);
    placeAt(s, 40, MEYDAN.depth - 2);
    for (const p of s.places.flatMap((x) => (x ? [x] : []))) {
      const at = fieldToWorld('E', p.x, p.y);
      const xs = strip.corners.map((c) => c.x), ys = strip.corners.map((c) => c.y);
      expect(at.x).toBeGreaterThanOrEqual(Math.min(...xs) - 1e-9);
      expect(at.x).toBeLessThanOrEqual(Math.max(...xs) + 1e-9);
      expect(at.y).toBeGreaterThanOrEqual(Math.min(...ys) - 1e-9);
      expect(at.y).toBeLessThanOrEqual(Math.max(...ys) + 1e-9);
    }
  });
  it('while the fleets fight only their field; in the siege none', () => {
    const s = live('E');
    expect(fieldFrames(s).map((f) => f.kind)).toEqual(['CHOSEN']);
    s.battle!.phase = 'SIEGE';
    expect(fieldFrames(s)).toEqual([]);
  });
});

describe('v2 battle view: choosing the field by touch (owner 2026-12-07)', () => {
  it('choosing, every field is drawn alike with a mark in its very middle (owner 2026-12-07: "alanda ortalanmalı"); touched, it stands out', () => {
    const s = scouted();
    expect(fieldFrames(s).map((f) => f.kind)).toEqual(['OTHER', 'OTHER', 'OTHER', 'OTHER']);
    const marks = fieldMarks(s);
    expect(marks.map((m) => m.side).sort()).toEqual(['E', 'N', 'S', 'W']);
    for (const m of marks) {
      const mid = fieldToWorld(m.side, MEYDAN.width / 2, MEYDAN.depth / 2);
      expect(Math.hypot(m.x - mid.x, m.y - mid.y)).toBeLessThan(0.01);
      expect(m.hot).toBe(false);
    }
    chooseSide(s, 'W');
    expect(fieldFrames(s).map((f) => f.kind).sort()).toEqual(['CHOSEN', 'NEUTRAL', 'OTHER', 'OTHER', 'OTHER']);
    expect(fieldMarks(s).filter((m) => m.hot).map((m) => m.side)).toEqual(['W']);
    confirmSide(s);
    expect(fieldMarks(s)).toEqual([]);
  });
  /** Owner 2026-12-09: the arrows and the foe's fleet ran into one another. */
  it('the arrows lie in the neutral strip, at most 2 tiles into either side\'s, 4 or more clear of a lined-up foe', () => {
    expect(MARK.reach).toBeLessThanOrEqual(MEYDAN.neutral / 2 + 2);
    expect(MEYDAN.neutral / 2 + MEYDAN.setback - MARK.reach).toBeGreaterThanOrEqual(4);
    expect(MARK.reach).toBeCloseTo(MARK.gap + MARK.size * 0.3, 9);
  });
  it('over the battle ground the camera pulls back far enough that a phone sees all four marks; the base alone does not', () => {
    for (const [w, h] of [[350, 740], [390, 844], [412, 915]] as const) {
      const wide = { x: 0, z: 0, zoom: zoomRange(w, h, FIELD_REACH).min, pose: ISO };
      for (const m of fieldMarks(scouted())) {
        // Both ends of the row of chevrons, which runs from the field's middle toward the base.
        const d = Math.hypot(m.x - FIELD, m.y - FIELD);
        for (const k of [-1, 1]) {
          const px = (m.x - FIELD) * (1 + (k * MARK.reach) / d), pz = (m.y - FIELD) * (1 + (k * MARK.reach) / d);
          const p = screenOf(wide, { width: w, height: h }, { x: px, y: 0, z: pz });
          expect(p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h, `${m.side} on ${String(w)}`).toBe(true);
        }
      }
      expect(zoomRange(w, h, FIELD_REACH).min).toBeLessThan(zoomRange(w, h).min);
    }
  });
  it('the line-up camera comes to one fixed nearness, between the widest and the closest view', () => {
    const range = zoomRange(350, 740);
    expect(lineUpZoom(350)).toBeGreaterThan(range.min);
    expect(lineUpZoom(350)).toBeLessThan(range.max);
  });
});

describe('v2 battle view: what is chosen, what is ordered (owner 2026-12-07)', () => {
  it('lining up, a thin ring lies under each chosen ship, a Swarm\'s wider than a Sniper\'s', () => {
    const s = scouted();
    chooseSide(s, 'S');
    confirmSide(s);
    placeAt(s, 10, FRONT + 4);
    chooseType(s, 'SNIPER');
    placeAt(s, 30, FRONT + 4);
    placeAt(s, 36, FRONT + 4);
    expect(chosenRings(s)).toEqual([]);
    tapShip(s, 1);
    tapShip(s, 1);
    tapShip(s, 0);
    const swarm = chosenRings(s);
    expect(swarm).toHaveLength(1);
    const at = fieldToWorld('S', 10, FRONT + 4);
    expect(Math.hypot(swarm[0]!.x - at.x, swarm[0]!.y - at.y)).toBeLessThan(0.01);
    tapShip(s, 1);
    tapShip(s, 1);
    const snipers = chosenRings(s);
    expect(snipers.map((r) => r.k)).toEqual([1, 2]);
    expect(swarm[0]!.radius).toBeGreaterThan(snipers[0]!.radius);
  });
  it('on the base the ring goes with its ship; a lost ship has none', () => {
    const s = live();
    for (let i = 0; i < 6000 && s.battle!.phase !== 'SIEGE'; i++) advanceLive(s, 1000 / 30);
    tapShip(s, 1);
    const ring = chosenRings(s)[0]!;
    const body = s.battle!.siege.units.find((u) => u.alive && u.team === 'ATTACK' && u.drop === 1)!;
    const at = shipsAt(s.battle!).get(body.idx)!;
    expect(Math.hypot(ring.x - at.x, ring.y - at.y)).toBeLessThan(0.01);
    for (const u of s.battle!.siege.units) if (u.drop === 1) u.alive = false;
    expect(chosenRings(s)).toEqual([]);
  });
  it('an order marks its building for 2.5 s, with lines from the ships sent for the first 0.8 s', () => {
    const s = live();
    for (let i = 0; i < 6000 && s.battle!.phase !== 'SIEGE'; i++) advanceLive(s, 1000 / 30);
    tapShip(s, 1);
    const cc = s.battle!.siege.buildings.find((u) => u.id === 'cc')!;
    expect(targetMarks(s)).toEqual([]);
    orderAt(s, 'cc');
    const [mark] = targetMarks(s);
    expect(mark).toMatchObject({ building: 'cc', x: cc.cx, y: cc.cy, age: 0 });
    expect(mark!.from).toHaveLength(1);
    for (let i = 0; i < 30; i++) advanceLive(s, 1000 / 30);
    expect(targetMarks(s)[0]!.from).toEqual([]);
    for (let i = 0; i < 46; i++) advanceLive(s, 1000 / 30);
    expect(targetMarks(s)).toEqual([]);
  });
});

/** Savaş kalbi §12 Z1 (owner's phone 2026-12-08: a touched field showed its home fleet as a 10 px heap). */
describe('v2 battle view: a touched field is asked about up close', () => {
  it('frames the home fleet on the touched field, close enough to read it', () => {
    const s = scouted();
    chooseSide(s, 'E');
    const size = { width: 350, height: 760 };
    const f = askFocus(s, size)!;
    const mid = homeMiddle(s) ?? fieldToWorld('E', MEYDAN.width / 2, MEYDAN.depth / 2);
    expect(f.x).toBeCloseTo(mid.x - FIELD, 6);
    expect(f.z).toBeCloseTo(mid.y - FIELD, 6);
    // The owner's phone saw the touched field from the widest view (a 10 px heap); asked about, it is the line-up's nearness.
    expect(f.zoom).toBeGreaterThan(zoomRange(size.width, size.height, FIELD_REACH).min * 2.5);
    expect(f.zoom).toBeCloseTo(lineUpZoom(size.width), 6);
    expect(askFocus(scouted(), size)).toBeNull();
  });
});

/** Savaş kalbi §12 C14: the base's "destroyed %" helps no choice while the fleets fight on the field. */
describe('v2 battle view: the siege score waits for the siege', () => {
  it('is hidden on the field and shown once the siege begins', () => {
    const s = live('E');
    expect(scoreShown(s)).toBe(false);
    while (s.battle!.phase === 'FIELD') advanceLive(s, 1000);
    expect(scoreShown(s)).toBe(true);
    expect(scoreShown(scouted())).toBe(false);
  });
});

/** Owner 2026-12-08: "savaş alanı seçtiğimde düşman filo ters duruyor, bana doğru dönük değil, arkası dönük". */
describe('v2 battle view: the two fleets face each other before the battle', () => {
  it('ours faces the base from its field; theirs faces us, away from the base', () => {
    for (const side of ['N', 'E', 'S', 'W'] as const) {
      const field = fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth / 2);
      const toBase = { x: FIELD - field.x, y: FIELD - field.y };
      const nose = (team: 'ATTACK' | 'DEFENSE') => { const yaw = lineUpYaw(side, team); return { x: Math.sin(yaw), y: Math.cos(yaw) }; };
      const ours = nose('ATTACK'), theirs = nose('DEFENSE');
      expect(ours.x * toBase.x + ours.y * toBase.y, side).toBeGreaterThan(0);
      expect(theirs.x * toBase.x + theirs.y * toBase.y, side).toBeLessThan(0);
    }
  });
});
