import { describe, expect, it } from 'vitest';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { FX_ART } from '../src/v2base/siegeFxArt.generated.js';
import { motesOf, shakeOf, type Mote } from '../src/v2base/siegeFx.js';
import type { SiegeMoment } from '../src/v2base/siegeView.js';

/**
 * THE BATTLE'S EFFECTS (owner 2026-12-03, 7–8: "filo çıkarması yaptığını basit ama etkili efekt ile hissetmeli…
 * ışınlı, alevli efektleri gemilerin savaşında kullan"). What each moment draws: which picture of the sheet, where,
 * for how long.
 */
const none = () => undefined;
const moment = (over: Partial<SiegeMoment>): SiegeMoment => ({ kind: 'BLOW', by: 'SWARM', from: 0, x0: 10, y0: 10, x1: 13, y1: 14, ...over });
const look = (m: readonly Mote[]) => m.map((x) => `${x.art}:${x.color}`).sort().join('|');
const DEFENSES = ['BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON'];

describe('v2 battle effects', () => {
  it('every ship type strikes with a look of its own', () => {
    const looks = SHIP_TYPES.filter((s) => s !== 'REPAIR').map((by) => look(motesOf(moment({ by }), none)));
    expect(new Set(looks).size).toBe(looks.length);
    for (const l of looks) expect(l).not.toBe('');
  });

  it('every defense fires with a look of its own', () => {
    const looks = DEFENSES.map((by) => look(motesOf(moment({ kind: 'SHOT', by, id: 'g' }), none)));
    expect(new Set(looks).size).toBe(looks.length);
  });

  it('a shot starts at the gun and its impact comes when it arrives, at the target', () => {
    for (const by of [...DEFENSES]) {
      const motes = motesOf(moment({ kind: 'SHOT', by, id: 'g' }), none);
      const flight = motes.find((m) => m.to[0] === 13 && m.to[1] === 14 && m.from[0] === 10);
      expect(flight, by).toBeDefined();
      const hits = motes.filter((m) => m.from[0] === 13 && m.from[1] === 14);
      expect(hits.length, by).toBeGreaterThan(0);
      for (const hit of hits) expect(hit.delay, by).toBeGreaterThanOrEqual(flight!.reach === 'BEAM' ? 0 : flight!.delay + flight!.life - 1e-9);
    }
  });

  it('the Mortar lobs its shell and bursts where it lands', () => {
    const motes = motesOf(moment({ kind: 'SHOT', by: 'MORTAR', id: 'g' }), none);
    expect(motes.some((m) => m.lob > 1)).toBe(true);
    expect(motes.some((m) => m.art === 'BOOM' && m.from[0] === 13)).toBe(true);
  });

  it('shoots from and at the ships where they are drawn, not where the battle stacks them', () => {
    const place = (idx: number) => (idx === 4 ? { x: 1, y: 2 } : idx === 7 ? { x: 20, y: 21 } : undefined);
    const motes = motesOf(moment({ kind: 'SHOT', by: 'SNIPER', from: 4, to: 7 }), place);
    expect(motes.some((m) => m.from[0] === 1 && m.from[1] === 2)).toBe(true);
    expect(motes.some((m) => m.from[0] === 20 && m.from[1] === 21)).toBe(true);
  });

  it('a Repair ship’s touch is green and never a weapon', () => {
    const motes = motesOf(moment({ kind: 'HEAL', by: 'REPAIR', from: 0, to: 1 }), none);
    expect(motes.some((m) => m.art === 'PLUS')).toBe(true);
    expect(motes.some((m) => m.art === 'BOOM' || m.art === 'SPARK')).toBe(false);
  });

  it('a ship dropped stirs the ground where it comes down, as it touches down', () => {
    const motes = motesOf(moment({ kind: 'LAND', by: 'SHIELD', from: 2 }), none);
    expect(motes.some((m) => m.ground && m.art === 'DUST' && m.delay > 0)).toBe(true);
  });

  it('a Swarm lands as one, not as five clouds', () => {
    const all = [0, 1, 2, 3, 4].flatMap((from) => motesOf(moment({ kind: 'LAND', by: 'SWARM', from, x0: 8, y0: 8 }), none));
    const one = motesOf(moment({ kind: 'LAND', by: 'SHIELD', from: 0 }), none);
    expect(all.length).toBeLessThanOrEqual(one.length * 5);
    expect(Math.max(...all.map((m) => m.size[1]))).toBeLessThan(Math.max(...one.map((m) => m.size[1])));
  });

  it('a fall bursts, rolls dust over the ground and leaves a cracked floor for a while; a bigger building a bigger one', () => {
    const small = motesOf(moment({ kind: 'FALL', by: 'ARC_PYLON', id: 'a', size: 2 }), none);
    const big = motesOf(moment({ kind: 'FALL', by: 'COMMAND_CENTER', id: 'c', size: 4 }), none);
    for (const art of ['BOOM', 'DUST', 'CRACK'] as const) expect(small.some((m) => m.art === art), art).toBe(true);
    expect(small.find((m) => m.art === 'CRACK')!.life).toBeGreaterThan(3);
    expect(big.find((m) => m.art === 'BOOM')!.size[1]).toBeGreaterThan(small.find((m) => m.art === 'BOOM')!.size[1]);
  });

  it('only a fall and a big trap shake the view, and the Command Center shakes it most', () => {
    expect(shakeOf(moment({ kind: 'BLOW' }))).toBe(0);
    expect(shakeOf(moment({ kind: 'FALL', by: 'COMMAND_CENTER' }))).toBeGreaterThan(shakeOf(moment({ kind: 'FALL', by: 'BASTION' })));
    expect(shakeOf(moment({ kind: 'TRAP', by: 'EMP_TRAP' }))).toBeGreaterThan(0);
  });

  it('a hit on a building and a hurt ship draw nothing of their own (the blow already did)', () => {
    expect(motesOf(moment({ kind: 'HIT', id: 'b' }), none)).toEqual([]);
    expect(motesOf(moment({ kind: 'HURT' }), none)).toEqual([]);
  });

  it('nothing stays for ever, starts late or is drawn without a picture', () => {
    const kinds: SiegeMoment['kind'][] = ['SHOT', 'BLOW', 'HEAL', 'TRAP', 'FALL', 'BREAK', 'LAND', 'OUT', 'LOSS'];
    for (const kind of kinds) for (const by of [...SHIP_TYPES, ...DEFENSES, 'PLASMA_MINE', 'PULSE_SPRING', 'EMP_TRAP']) {
      for (const m of motesOf(moment({ kind, by }), none)) {
        expect(m.life).toBeGreaterThan(0.03);
        expect(m.life).toBeLessThan(9);
        expect(m.delay).toBeLessThan(0.8);
        expect(Object.keys(FX_ART)).toContain(m.art);
      }
    }
  });
});
