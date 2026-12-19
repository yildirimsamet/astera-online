import { describe, expect, it } from 'vitest';
import { levelsOf } from '@astera/rules/base2d';
import { RESOURCE_ART, STAT_ART } from '../src/ui/assets.js';
import i18n from '../src/i18n/index.js';
import { infoOf } from '../src/v2base/infoModel.js';
import { shipStats } from '../src/v2base/shipInfo.js';
import { buildingView, shipView } from '../src/v2base/statView.js';

/**
 * WHAT AN INFO SHEET SHOWS AS A BAR AND WHAT AS A FACT (owner 2026-12-04, D1): a figure that grows with the level is a
 * coloured bar against its last level; a figure no level changes (reach, splash, speed, room) is a small fact card.
 */
const t = i18n.t.bind(i18n);

describe('a building as bars and facts', () => {
  it('a defence: hit points and damage are bars with the next level’s gain, its reach is a fact', () => {
    const view = buildingView('BASTION', 4, undefined, t, { ahead: true });
    const info = infoOf('BASTION', 4);
    expect(view.bars.map((b) => b.id)).toEqual(['dps', 'hp']);
    const hp = view.bars.find((b) => b.id === 'hp')!;
    const stat = info.stats.find((s) => s.id === 'hp')!;
    expect(hp).toMatchObject({ hue: 'hp', art: STAT_ART.hp, now: stat.now, next: stat.next, max: stat.max });
    expect(hp.gain).toBe(`+${String((stat.next ?? 0) - stat.now)}`);
    expect(view.facts.map((f) => f.id)).toEqual(['range']);
    expect(view.facts[0]!.art).toBe(STAT_ART.range);
  });

  it('puts what the building is for first and its hit points last (owner 2026-12-07: "can en alta gelebilir")', () => {
    const pad = buildingView('LAUNCH_PAD', 1, undefined, t, { ahead: true }).bars.map((b) => b.id);
    expect(pad.at(-1)).toBe('hp');
    expect(pad[0]).toMatch(/^cargo\./);
    const refinery = buildingView('ALLOY_REFINERY', 1, undefined, t, { ahead: true }).bars.map((b) => b.id);
    expect(refinery[0]).toBe('perHour');
    expect(refinery.at(-1)).toBe('hp');
  });

  it('a building at its last level keeps its bars, full and without a gain', () => {
    const top = buildingView('BASTION', levelsOf('BASTION').length, undefined, t);
    expect(top.bars.map((b) => b.id)).toEqual(['dps', 'hp']);
    expect(top.bars.every((b) => b.next === null && b.gain === undefined && b.now === b.max)).toBe(true);
  });

  it('a store shows what it holds with the resource’s own picture', () => {
    const view = buildingView('CRYSTAL_STORAGE', 2, undefined, t);
    const bar = view.bars.find((b) => b.id === 'storage.CRYSTAL')!;
    expect(bar).toMatchObject({ hue: 'storage', art: RESOURCE_ART.crystal });
  });
});

describe('a ship as bars and facts', () => {
  it('hull and fire grow; reach, splash, speed and room are facts with their icons; traits are wide facts', () => {
    const view = shipView('BOMBER', 2, t, { ahead: true });
    expect(view.bars.map((b) => b.id)).toEqual(['dps', 'hp']);
    const hp = shipStats('BOMBER', 2).find((s) => s.id === 'hp')!;
    expect(view.bars.find((b) => b.id === 'hp')).toMatchObject({ now: hp.now, next: hp.next, max: hp.max, gain: `+${String(Math.round((hp.next ?? 0) - hp.now))}` });
    expect(view.facts.filter((f) => f.wide !== true).map((f) => f.id)).toEqual(['range', 'splash', 'speed', 'housing']);
    expect(view.facts.find((f) => f.id === 'speed')?.art).toBe(STAT_ART.speed);
    // The Swarm's drones are a trait on any day; the Bomber's walls only while walls are shown (owner 2026-12-17).
    expect(shipView('SWARM', 2, t, { ahead: true }).facts.filter((f) => f.wide === true).length).toBeGreaterThan(0);
  });

  it('a mender’s bar is what it mends', () => {
    expect(shipView('REPAIR', 1, t).bars.map((b) => b.id)).toEqual(['heal', 'hp']);
  });
});

/** Owner 2026-12-04 (P1): the next level is weighed only on the upgrade screen; Information shows where a thing stands. */
describe('information shows no next level', () => {
  it('a building outside an upgrade: no gain, no next-level part of the bar', () => {
    const view = buildingView('FLEET_HANGAR', 2, undefined, t);
    expect(view.bars.length).toBeGreaterThan(0);
    expect(view.bars.every((b) => b.gain === undefined && b.next === b.now)).toBe(true);
  });

  it('a ship outside the Lab: no gain, no next-level part of the bar', () => {
    const view = shipView('BOMBER', 2, t);
    expect(view.bars.every((b) => b.gain === undefined && b.next === b.now)).toBe(true);
  });

  it('a thing at its top still reads as at its top', () => {
    const top = buildingView('BASTION', levelsOf('BASTION').length, undefined, t);
    expect(top.bars.every((b) => b.next === null)).toBe(true);
  });
});
