import { describe, expect, it } from 'vitest';
import { DOME, FIELD_ROLE, MEYDAN, createSiege, deployShip, fieldToWorld, sampleKm5Base, sampleShips, type FieldEvent } from '@astera/rules/siege2d';
import { battleSprites, fieldMoments, siegeRings, tauntRings } from '../src/v2base/battleView.js';
import { beginBattle, chooseSide, chooseType, commitPlan, confirmSide, placeAt, scoutSession, type LiveRaid } from '../src/v2base/liveRaid.js';
import { motesOf, type Place } from '../src/v2base/siegeFx.js';
import { SiegeWatcher, type SiegeMoment } from '../src/v2base/siegeView.js';
import { shipTraits } from '../src/v2base/shipInfo.js';
import i18n from '../src/i18n/index.js';

/**
 * THE GUARDIAN'S DOME ON SCREEN (owner K2, docs/savas-zekasi-plani-2026-12-16.md §6 G3). The rules give the Guardian a
 * dome that stops every foe shot coming into it from outside; the player sees it stand round the Guardian, as full as
 * what is left of it, the shot stop at its edge where the rules stopped it, the dome break and come back.
 */
const layout = sampleKm5Base();
const FLEET = [...sampleShips('GUARDIAN', 1, 1), ...sampleShips('SHIELD', 1, 1), ...sampleShips('SNIPER', 1, 2)];
function live(): LiveRaid {
  const s = scoutSession({ raidId: 'r', layout, fleet: FLEET });
  chooseSide(s, 'S');
  commitPlan(s);
  beginBattle(s, { seed: 4, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 2) }], formation: 'STANDARD' });
  return s;
}
const none = (): Place | undefined => undefined;
const moment = (m: Partial<SiegeMoment>): SiegeMoment => ({ kind: 'GUARD', by: 'GUARDIAN', x0: 10, y0: 20, x1: 10, y1: 10, ...m });

describe('the Guardian\'s dome on the field', () => {
  it('stands round the Guardian: as wide as the rules\' dome, as full as what is left, nothing while broken; a Shield\'s front is no dome', () => {
    const s = live();
    const b = s.battle!;
    const g = b.field.ships.find((u) => u.ship === 'GUARDIAN')!;
    const ring = tauntRings(s).find((r) => r.idx === g.idx)!;
    const at = fieldToWorld(b.side, g.x, g.y);
    expect(ring).toMatchObject({ x: at.x, y: at.y, dome: DOME.radius, guard: 1, lure: false });
    g.barrier = g.barrierMax / 4;
    expect(tauntRings(s).find((r) => r.idx === g.idx)!.guard).toBeCloseTo(0.25, 6);
    g.down = 30;
    expect(tauntRings(s).find((r) => r.idx === g.idx)!.guard).toBe(0);
    // its return on the dome's own clock, not the Shield's
    expect(battleSprites(s).find((u) => u.idx === g.idx)!.back).toBeCloseTo(1 - 30 / (DOME.downSeconds * MEYDAN.tickRate), 9);
    const shield = b.field.ships.find((u) => u.ship === 'SHIELD' && u.team === 'ATTACK')!;
    expect(tauntRings(s).find((r) => r.idx === shield.idx)!.dome).toBe(0);
  });

  it('while lining up, my Guardian shows the dome it will hold, and no lure (it draws no fire)', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: FLEET });
    chooseSide(s, 'S');
    confirmSide(s);
    chooseType(s, 'GUARDIAN');
    expect(placeAt(s, 24, MEYDAN.depth - MEYDAN.deploy + 6)).not.toBeNull();
    const domes = tauntRings(s).filter((r) => r.dome > 0);
    expect(domes.length).toBeGreaterThan(0);
    expect(domes.every((r) => r.dome === DOME.radius && r.guard === 1 && !r.lure)).toBe(true);
    expect(FIELD_ROLE.GUARDIAN.taunts).toBe(false);
  });

  it('a shot the dome stops ends at its edge, where the rules stopped it; a Shield\'s stops at the Shield', () => {
    const s = live();
    const b = s.battle!;
    const g = b.field.ships.find((u) => u.ship === 'GUARDIAN')!;
    const shield = b.field.ships.find((u) => u.ship === 'SHIELD' && u.team === 'ATTACK')!;
    const mark = b.field.ships.find((u) => u.ship === 'SNIPER' && u.team === 'ATTACK')!;
    const foe = b.field.ships.find((u) => u.team === 'DEFENSE')!;
    const edge = { x: g.x, y: g.y - DOME.radius };
    const events: FieldEvent[] = [{ kind: 'BLOCK', by: foe.idx, to: g.idx, meant: mark.idx, flight: 9, x: edge.x, y: edge.y }];
    const [stop] = fieldMoments(b, events).filter((m) => m.kind === 'GUARD');
    const at = fieldToWorld(b.side, edge.x, edge.y);
    expect(stop).toMatchObject({ x1: at.x, y1: at.y, dome: DOME.radius, by: 'GUARDIAN' });
    expect(stop!.to).toBeUndefined();
    expect(stop!.flight).toBeCloseTo(9 / MEYDAN.tickRate, 9);
    const front: FieldEvent[] = [{ kind: 'BLOCK', by: foe.idx, to: shield.idx, meant: mark.idx, flight: 9, x: shield.x, y: shield.y }];
    const [held] = fieldMoments(b, front).filter((m) => m.kind === 'GUARD');
    const there = fieldToWorld(b.side, shield.x, shield.y);
    expect(held).toMatchObject({ x1: there.x, y1: there.y });
    expect(held!.dome).toBeUndefined();
  });

  it('its breaking and its coming back say they are a dome\'s, and how wide', () => {
    const s = live();
    const b = s.battle!;
    const g = b.field.ships.find((u) => u.ship === 'GUARDIAN')!;
    const moments = fieldMoments(b, [{ kind: 'OVERLOAD', to: g.idx }, { kind: 'RAISE', to: g.idx }]);
    expect(moments.map((m) => [m.kind, m.dome])).toEqual([['SHATTER', DOME.radius], ['RAISE', DOME.radius]]);
  });
});

describe('the Guardian\'s dome in the siege', () => {
  function withGuardian() {
    const s = createSiege({ layout, seed: 3 });
    deployShip(s, { ship: 'GUARDIAN', level: 3, x: 21, y: 40 });
    deployShip(s, { ship: 'SNIPER', level: 3, x: 22, y: 40 });
    return { s, g: s.units.find((u) => u.ship === 'GUARDIAN')! };
  }

  it('stands round the Guardian as on the field', () => {
    const { s, g } = withGuardian();
    expect(siegeRings(s).find((r) => r.idx === g.idx)).toMatchObject({ x: g.x, y: g.y, dome: DOME.radius, guard: 1, lure: false });
    g.down = 30;
    expect(siegeRings(s).find((r) => r.idx === g.idx)!.guard).toBe(0);
  });

  it('the watcher sees a stopped shot at the dome\'s edge, the dome breaking and coming back', () => {
    const { s, g } = withGuardian();
    const watch = new SiegeWatcher();
    watch.observe(s);
    g.barrier -= 40;
    const [stop] = watch.observe(s).filter((m) => m.kind === 'GUARD');
    // drawn where the rules' geometry puts it, not moved with the Guardian's drawn place: no `to`
    expect(stop).toMatchObject({ by: 'GUARDIAN', dome: DOME.radius });
    expect(stop!.to).toBeUndefined();
    expect(Math.hypot(stop!.x1 - g.x, stop!.y1 - g.y)).toBeCloseTo(DOME.radius, 6);
    g.barrier = 0; g.down = 60;
    expect(watch.observe(s).filter((m) => m.kind === 'SHATTER').map((m) => m.dome)).toEqual([DOME.radius]);
    g.down = 0; g.barrier = g.barrierMax / 2;
    expect(watch.observe(s).filter((m) => m.kind === 'RAISE').map((m) => m.dome)).toEqual([DOME.radius]);
  });
});

describe('the Guardian\'s dome effects (VFX brief in siegeFx.ts)', () => {
  it('a stopped shot lights the dome\'s cells where it struck the edge, when the shot gets there; no Shield arc', () => {
    const motes = motesOf(moment({ dome: DOME.radius, flight: 0.4 }), none);
    expect(motes.some((m) => m.art === 'BARRIER')).toBe(false);
    const hex = motes.find((m) => m.art === 'HEX')!;
    expect(hex.from[0]).toBe(10);
    expect(hex.from[1]).toBe(10);
    expect(hex.delay).toBeCloseTo(0.4, 6);
    expect(motes.some((m) => m.art === 'SPARK' && m.from[1] === 10)).toBe(true);
  });

  it('a broken dome bursts into pieces all round it; raised again, the dome rises on its own (no Shield arc)', () => {
    const broke = motesOf(moment({ kind: 'SHATTER', x0: 10, y0: 10, x1: 10, y1: 4, dome: DOME.radius }), none);
    expect(broke.some((m) => m.art === 'BARRIER')).toBe(false);
    const ways = new Set(broke.filter((m) => m.art === 'STREAK').map((m) => Math.floor(((Math.atan2(m.from[1] - 10, m.from[0] - 10) + Math.PI) / (Math.PI / 2)) % 4)));
    expect(ways.size).toBe(4);
    for (const m of broke.filter((x) => x.art === 'STREAK')) expect(Math.hypot(m.from[0] - 10, m.from[1] - 10)).toBeCloseTo(DOME.radius, 1);
    expect(motesOf(moment({ kind: 'RAISE', x0: 10, y0: 10, x1: 10, y1: 4, dome: DOME.radius }), none).some((m) => m.art === 'BARRIER')).toBe(false);
  });
});

describe('the Guardian\'s card', () => {
  it('says its dome and how much it holds, not a Shield\'s front', () => {
    const traits = shipTraits('GUARDIAN', 1);
    expect(traits).toContainEqual({ key: 'dome', n: FIELD_ROLE.GUARDIAN.dome });
    expect(traits.map((t) => t.key)).not.toContain('shield');
    const tr = i18n.getFixedT('tr');
    expect(tr('base2.shipInfo.traits.dome', { n: 220 })).toBe('Çevresine 220 puanlık kubbe açar: dışarıdan gelen atışlar kubbede durur');
    expect(tr('base2.shipInfo.role.GUARDIAN')).toBe('Ağır refakatçi. Dostlarının yanında durur; kubbesi dışarıdan gelen atışları tutar.');
  });
});
