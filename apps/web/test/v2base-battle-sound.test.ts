import { describe, expect, it } from 'vitest';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { existsSync } from 'node:fs';
import { battleCues } from '../src/v2base/battleSound.js';
import { BATTLE_CUES } from '../src/lib/sound.js';
import { CUES, filterFor } from '../../../tools/v2-battle-audio.mjs';
import type { SiegeMoment } from '../src/v2base/siegeView.js';

/**
 * WHAT SOUNDS WHEN IN THE RAID (owner 2026-12-05): each weapon has its own report, metal rings when struck, ships burst,
 * buildings collapse, and the mix stays readable: one voice per cue and four per frame, the biggest first.
 */
const at = { x0: 20, y0: 20, x1: 22, y1: 22 };
const moment = (over: Partial<SiegeMoment>): SiegeMoment => ({ kind: 'BLOW', by: 'SWARM', from: 0, ...at, ...over });
/** Where a point is across the screen, −1 the left edge to 1 the right: here the ground's x, 21 the middle. */
const across = (x: number): number => (x - 21) / 21;
const only = (m: SiegeMoment) => battleCues([m], across);
/** The first thing `battleCues` says about one moment. */
const one = (m: SiegeMoment) => { const [first] = only(m); return first; };
const near = (rate: number | undefined, base: number): void => {
  expect(rate).toBeGreaterThanOrEqual(base * 0.94 - 1e-9);
  expect(rate).toBeLessThanOrEqual(base * 1.06 + 1e-9);
};

describe('what each moment sounds like', () => {
  it('light ships blast with a light gun, heavy ones with a heavy gun, bombers with a blast, EMPs with a zap', () => {
    for (const by of ['SWARM', 'HUNTER', 'ASSASSIN', 'GUARDIAN']) expect(one(moment({ by }))?.cue, by).toBe('gunLight');
    for (const by of ['SNIPER', 'LANCER', 'SHIELD']) expect(one(moment({ by }))?.cue, by).toBe('gunHeavy');
    expect(one(moment({ by: 'BOMBER' }))?.cue).toBe('blast');
    for (const by of ['EMP', 'VORTEX']) expect(one(moment({ by }))?.cue, by).toBe('zap');
  });

  it('a repairer makes no battle sound, and every other ship type has one', () => {
    expect(only(moment({ by: 'REPAIR' }))).toEqual([]);
    for (const by of SHIP_TYPES.filter((s) => s !== 'REPAIR' && s !== 'COLOSSUS')) expect(only(moment({ by })), by).toHaveLength(1);
    // A Colossus's blow is its sweep, one beam however many it strikes.
    expect(only(moment({ by: 'COLOSSUS' }))).toEqual([]);
    expect(only(moment({ kind: 'SWEEP', by: 'COLOSSUS' }))).toHaveLength(1);
  });

  it('a glancing round pings off the plate, torn armour crunches, shrapnel goes off with a blast (Faz 4, savaş okunabilirliği R1)', () => {
    expect(one(moment({ kind: 'DEFLECT' }))?.cue).toBe('ping');
    expect(one(moment({ kind: 'SHRED' }))?.cue).toBe('crunch');
    expect(one(moment({ kind: 'SHRAPNEL' }))?.cue).toBe('blast');
  });

  it('a barrier that stops a round rings with its own sound; a round landing on a ship\'s hull adds none to the gun\'s (R1)', () => {
    expect(one(moment({ kind: 'GUARD', by: 'SHIELD' }))?.cue).toBe('block');
    // The barrier stops the round where it lands, a flight after the gun fired: the sound waits for it.
    expect(one(moment({ kind: 'GUARD', by: 'SHIELD', flight: 0.3 }))?.delay).toBe(0.3);
    expect(one(moment({ kind: 'DEFLECT' }))?.delay, 'a glance is told as it lands').toBeUndefined();
    expect(only(moment({ kind: 'HIT', by: 'SWARM', to: 3, amount: 9, weight: 0.1 }))).toEqual([]);
    // An Assassin's first strike (R8) cuts with its own sharp sound.
    expect(one(moment({ kind: 'HIT', by: 'ASSASSIN', to: 3, amount: 73, weight: 0.3, first: true }))?.cue).toBe('strike');
  });

  it('each defence fires its own report', () => {
    for (const by of ['BASTION', 'HARPOON']) expect(one(moment({ kind: 'SHOT', by }))?.cue, by).toBe('gunHeavy');
    expect(one(moment({ kind: 'SHOT', by: 'THORN' }))?.cue).toBe('beam');
    expect(one(moment({ kind: 'SHOT', by: 'ARC_PYLON' }))?.cue).toBe('zap');
    expect(one(moment({ kind: 'SHOT', by: 'SOMETHING_NEW' }))?.cue).toBe('gunHeavy');
  });

  it('the mortar thumps lower than the other heavy guns', () => {
    const mortar = one(moment({ kind: 'SHOT', by: 'MORTAR' }));
    expect(mortar?.cue).toBe('gunHeavy');
    near(mortar?.rate, 0.8);
    near(one(moment({ kind: 'SHOT', by: 'BASTION' }))?.rate, 1);
  });

  it('a struck building rings, a broken shield-wall crunches, a trap bursts, a lost ship booms', () => {
    expect(one(moment({ kind: 'HIT', by: 'ALLOY_STORAGE' }))).toMatchObject({ cue: 'hitMetal', gain: 0.6 });
    expect(one(moment({ kind: 'BREAK' }))?.cue).toBe('crunch');
    expect(one(moment({ kind: 'TRAP', by: 'EMP_TRAP' }))?.cue).toBe('zap');
    for (const by of ['PLASMA_MINE', 'PULSE_SPRING']) expect(one(moment({ kind: 'TRAP', by }))?.cue, by).toBe('blast');
    expect(one(moment({ kind: 'LOSS', by: 'HUNTER' }))?.cue).toBe('boomShip');
  });

  it('a falling building collapses heavily, the command centre loudest and deepest', () => {
    const cc = one(moment({ kind: 'FALL', by: 'COMMAND_CENTER' }));
    const other = one(moment({ kind: 'FALL', by: 'ALLOY_STORAGE' }));
    expect(cc).toMatchObject({ cue: 'boomBig', gain: 1 });
    near(cc?.rate, 0.85);
    expect(other).toMatchObject({ cue: 'boomBig', gain: 0.8 });
    near(other?.rate, 1);
  });

  it('a mend hums softly (review E2); hurting and leaving make no battle sound', () => {
    expect(one(moment({ kind: 'HEAL', by: 'REPAIR' }))).toMatchObject({ cue: 'mend' });
    expect(one(moment({ kind: 'HEAL', by: 'REPAIR' }))!.gain).toBeLessThan(1);
    // A mend's splash onto its neighbours (savaş okunabilirliği R2) is the same mend: one sound, not a run of them.
    expect(only(moment({ kind: 'HEAL', by: 'REPAIR', splash: true }))).toEqual([]);
    for (const kind of ['OUT'] as const) expect(only(moment({ kind })), kind).toEqual([]);
  });

  it('no battle sound lasts longer than 1.5 s (owner 2026-12-15); the rocket\'s burn is a flight, not a hit', () => {
    // The tool is plain JavaScript: its rows read as (string | number)[].
    for (const [cue, , keep] of CUES) if (cue !== 'rocketBurn') expect(Number(keep), String(cue)).toBeLessThanOrEqual(1.5);
    for (const cue of BATTLE_CUES) expect(existsSync(`public/assets/audio/battle/${cue}.mp3`), cue).toBe(true);
  });
});

describe('the mend sounds like a mend, not a warning (owner 2026-12-17)', () => {
  it('is a warm swell, not the bell that rang over and over like an alarm', () => {
    const mend = CUES.find(([cue]) => cue === 'mend')!;
    expect(String(mend[1])).toContain('heal-area-end');
  });

  it('a sound cut from the middle of its source fades in, so it does not click; one cut from its start keeps its attack', () => {
    expect(filterFor(0.7, 2, 0.5)).toContain('afade=t=in');
    expect(filterFor(0.5, 2)).not.toContain('afade=t=in');
  });
});

describe('where and how it sounds', () => {
  it('pans by where the camera shows it: right of the screen to the right, left to the left, never past 0.7 (owner 2026-12-22)', () => {
    expect(one(moment({ x0: 21 }))!.pan).toBeCloseTo(0, 9);
    expect(one(moment({ x0: 42 }))!.pan).toBeCloseTo(0.7, 9);
    expect(one(moment({ x0: 10.5 }))!.pan).toBeCloseTo(-0.35, 9);
    // Off the screen it stays at its edge.
    expect(one(moment({ x0: 90 }))!.pan).toBe(0.7);
    expect(one(moment({ x0: -50 }))!.pan).toBe(-0.7);
  });

  it('asks the camera for the very place it happens at: a field seen square on is not the base seen isometric', () => {
    const asked: [number, number][] = [];
    battleCues([moment({ x0: 60, y0: 12 })], (x, y) => { asked.push([x, y]); return 0; });
    expect(asked).toEqual([[60, 12]]);
  });

  it('spreads the rate a little, the same way for the same place, within 6 % of the base', () => {
    const a = one(moment({ x0: 5, y0: 9 }))!;
    expect(one(moment({ x0: 5, y0: 9 }))!.rate).toBe(a.rate);
    near(a.rate, 1);
    const rates = new Set<number>();
    for (let x = 0; x < 30; x++) { const r = one(moment({ x0: x, y0: 3 }))!.rate; near(r, 1); rates.add(r); }
    expect(rates.size).toBeGreaterThan(10);
  });
});

describe('a frame of many moments', () => {
  it('speaks one voice per cue, the loudest', () => {
    const cues = battleCues([
      moment({ by: 'SWARM', from: 0 }), moment({ by: 'HUNTER', from: 1 }), moment({ by: 'ASSASSIN', from: 2 }),
      moment({ kind: 'FALL', by: 'ALLOY_STORAGE', x0: 4, y0: 4 }), moment({ kind: 'FALL', by: 'COMMAND_CENTER', x0: 30, y0: 30 }),
    ], across);
    // The Command Center's stores go up behind it: its chain is two more cues, each still heard once.
    expect(cues.map((c) => c.cue)).toEqual(['boomBig', 'boomHeavy', 'boomShip', 'gunLight']);
    expect(cues[0]).toMatchObject({ gain: 1 });
    expect(cues[0]!.pan).toBeCloseTo(0.7 * across(30), 9);
  });

  it('keeps at most four, the biggest first', () => {
    const cues = battleCues([
      moment({ by: 'SWARM' }), moment({ kind: 'HIT', by: 'ALLOY_STORAGE' }), moment({ kind: 'SHOT', by: 'THORN' }),
      moment({ kind: 'SHOT', by: 'BASTION' }), moment({ kind: 'BREAK' }), moment({ kind: 'LOSS', by: 'HUNTER' }),
      moment({ kind: 'TRAP', by: 'EMP_TRAP' }), moment({ by: 'BOMBER' }), moment({ kind: 'FALL', by: 'ALLOY_STORAGE' }),
    ], across);
    expect(cues.map((c) => c.cue)).toEqual(['boomBig', 'boomShip', 'zap', 'blast']);
  });

  it('orders every cue by the full priority', () => {
    const cues = battleCues([
      moment({ kind: 'HIT', by: 'ALLOY_STORAGE' }), moment({ by: 'SWARM' }), moment({ kind: 'SHOT', by: 'THORN' }),
      moment({ kind: 'SHOT', by: 'BASTION' }),
    ], across);
    expect(cues.map((c) => c.cue)).toEqual(['gunHeavy', 'beam', 'gunLight', 'hitMetal']);
  });

  it('is silent for nothing, or for only moments that make no sound', () => {
    expect(battleCues([], across)).toEqual([]);
    expect(battleCues([moment({ kind: 'AIM', by: 'SWARM' })], across)).toEqual([]);
  });

  it('plays subtle aim warning cues for heavy and control threats (COLOSSUS, HOOK, VORTEX, EMP, LANCER, SNIPER, BOMBER)', () => {
    for (const by of ['COLOSSUS', 'HOOK', 'VORTEX', 'EMP', 'LANCER', 'SNIPER', 'BOMBER'] as const) {
      const cue = one(moment({ kind: 'AIM', by }));
      expect(cue, by).toBeDefined();
      expect(cue!.gain, by).toBeLessThanOrEqual(0.5);
    }
  });

  it('plays a higher-pitched zap warning cue when an EMP Trap arms its 0.7 s fuse', () => {
    const cue = one(moment({ kind: 'TRAP_ARM', by: 'EMP_TRAP', reach: 3, flight: 0.7 }));
    expect(cue).toMatchObject({ cue: 'zap', gain: 0.62 });
    near(cue?.rate, 1.38);
  });
});
