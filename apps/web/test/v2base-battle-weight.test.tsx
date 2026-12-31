import { act, renderHook } from '@testing-library/react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { MEYDAN, fieldToWorld, sampleKm5Base, sampleShips } from '@astera/rules/siege2d';
import { TAKES } from '../../../tools/v2-battle-audio.mjs';
import { BATTLE_CUES, takesOf } from '../src/lib/sound.js';
import { mostOf, takeFor } from '../src/lib/voices.js';
import { landHaptic } from '../src/v2base/battleHaptics.js';
import { battleCues } from '../src/v2base/battleSound.js';
import { betweenBars, hudClear } from '../src/v2base/battleShot.js';
import { Landings, battleSprites, landingMoments } from '../src/v2base/battleView.js';
import { useFormationCardDrag, type ScreenToTile } from '../src/v2base/formationDrag.js';
import { chooseSide, confirmSide, placeAt, scoutSession, type LiveRaid } from '../src/v2base/liveRaid.js';
import { BULK, HIT_BANDS, motesOf } from '../src/v2base/siegeFx.js';
import type { SiegeMoment } from '../src/v2base/siegeView.js';

/**
 * WEIGHT (owner 2026-12-22, stage 2; GF-03, AU-02, AU-03): a heavy hit is rarer and heavier than a light one, a big ship
 * dies big and mine does not die like theirs, a ship set down lands, and the card dragged over the field is the ship.
 */
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const moment = (over: Partial<SiegeMoment>): SiegeMoment => ({ kind: 'BLOW', by: 'SWARM', from: 0, x0: 10, y0: 10, x1: 13, y1: 14, ...over });
const heard = (over: Partial<SiegeMoment>) => battleCues([moment(over)], () => 0)[0];
/** Inside the attacker's strip, at the field's far end. */
const Y = MEYDAN.depth - 5;
const lineUp = (fleet = [...sampleShips('SNIPER', 1, 2), ...sampleShips('SWARM', 1, 1), ...sampleShips('BULWARK', 1, 1)]): LiveRaid => {
  const s = scoutSession({ raidId: 'r', layout: sampleKm5Base(), fleet });
  chooseSide(s, 'S');
  confirmSide(s);
  return s;
};

describe('a heavy hit', () => {
  it('is one in seven, not half of them: measured over three battles, a third are light and half are between', () => {
    expect(HIT_BANDS).toEqual([0.1, 0.3]);
  });

  it('is heard on the hull it lands on; a light or a middling one only in its gun', () => {
    expect(heard({ kind: 'HIT', to: 1, weight: 0.3 })?.cue).toBe('hitHeavy');
    expect(heard({ kind: 'HIT', to: 1, weight: 0.29 })).toBeUndefined();
  });
});

describe('a ship lost', () => {
  it('pops small, bursts middling and goes down heavy, by its hull', () => {
    for (const by of ['SWARM', 'SNIPER']) expect(heard({ kind: 'LOSS', by })?.cue, by).toBe('boomLight');
    for (const by of ['HUNTER', 'BOMBER', 'ASSASSIN', 'LANCER', 'SHREDDER']) expect(heard({ kind: 'LOSS', by })?.cue, by).toBe('boomShip');
    for (const by of ['VORTEX', 'EMP', 'BULWARK', 'SHIELD', 'REPAIR', 'GUARDIAN']) expect(heard({ kind: 'LOSS', by })?.cue, by).toBe('boomHeavy');
  });

  it('mine falls lower and louder than a foe\'s, at the same place', () => {
    const mine = heard({ kind: 'LOSS', by: 'HUNTER', foe: false })!, theirs = heard({ kind: 'LOSS', by: 'HUNTER', foe: true })!;
    expect(mine.rate / theirs.rate).toBeLessThan(0.9);
    expect(mine.gain).toBeGreaterThan(theirs.gain);
  });

  it('as many small ones overlap as middling ones: a Swarm dies in bunches', () => { expect(mostOf('boomLight')).toBe(mostOf('boomShip')); });

  it('an explosion outranks the guns in a crowded frame', () => {
    const cues = battleCues([moment({ by: 'SWARM' }), moment({ by: 'SNIPER' }), moment({ kind: 'SHOT', by: 'THORN' }), moment({ kind: 'HIT', id: 'b', by: 'VAULT' }), moment({ kind: 'LOSS', by: 'SHIELD' }), moment({ kind: 'LOSS', by: 'SWARM' })], () => 0);
    expect(cues.slice(0, 2).map((c) => c.cue)).toEqual(['boomHeavy', 'boomLight']);
  });
});

describe('the takes of a sound heard often (AU-02)', () => {
  it('never the same take twice in a row, and every take comes', () => {
    let last: number | undefined;
    const seen = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const next = takeFor(4, last, (i * 0.37) % 1);
      expect(next).not.toBe(last);
      expect(next).toBeGreaterThanOrEqual(0);
      expect(next).toBeLessThan(4);
      seen.add(next);
      last = next;
    }
    expect(seen.size).toBe(4);
    expect(takeFor(1, 0, 0.9)).toBe(0);
  });

  it('every take the mixer asks for is there, and none lies unused', () => {
    const file = (cue: string, n: number) => `public/assets/audio/battle/${cue}${n === 1 ? '' : `-${String(n)}`}.mp3`;
    for (const cue of BATTLE_CUES) {
      for (let n = 1; n <= takesOf(cue); n++) expect(existsSync(file(cue, n)), file(cue, n)).toBe(true);
      expect(existsSync(file(cue, takesOf(cue) + 1)), `${cue}: an unused take`).toBe(false);
    }
    for (const cue of ['gunLight', 'gunHeavy', 'hitMetal', 'boomShip', 'blast'] as const) expect(takesOf(cue), cue).toBeGreaterThanOrEqual(3);
  });

  it('no layered take lasts longer than 1.5 s (owner 2026-12-15)', () => {
    for (const [name, keep] of TAKES) expect(Number(keep), String(name)).toBeLessThanOrEqual(1.5);
  });
});

describe('a ship set down in the line-up lands', () => {
  it('once, where it stands: dust off the ground and a thump by its size, no ring and no beam of light', () => {
    const s = lineUp(), seen = new Set<number>();
    expect(landingMoments(seen, s)).toEqual([]);
    s.chosenType = 'BULWARK';
    placeAt(s, 21, Y);
    const [land, ...more] = landingMoments(seen, s);
    expect(more).toEqual([]);
    const at = fieldToWorld('S', 21, Y);
    expect(land).toMatchObject({ kind: 'LAND', by: 'BULWARK', x0: at.x, y0: at.y });
    expect(landingMoments(seen, s)).toEqual([]);
    expect(battleCues([land!], () => 0)[0]?.cue).toBe('landHeavy');
    expect(heard({ kind: 'LAND', by: 'SNIPER' })?.cue).toBe('landLight');
    const motes = motesOf(land!, () => undefined);
    expect(motes.length).toBeGreaterThanOrEqual(5);
    expect(motes.some((m) => m.art === 'RING' || m.art === 'BLADE')).toBe(false);
    // Blown out from under the hull along the ground, never a puff over it.
    for (const m of motes) {
      const from = Math.hypot(m.from[0] - at.x, m.from[1] - at.y), to = Math.hypot(m.to[0] - at.x, m.to[1] - at.y);
      expect(from).toBeGreaterThanOrEqual(BULK.BULWARK * 0.5);
      expect(to).toBeGreaterThan(from * 1.4);
    }
  });

  it('a battle under way lands no one', () => {
    const s = lineUp();
    s.chosenType = 'SNIPER';
    placeAt(s, 21, Y);
    const fighting = { ...s, battle: {} } as unknown as LiveRaid;
    expect(landingMoments(new Set(), fighting)).toEqual([]);
  });

  it('a whole formation landing at once is one thump and a bounded cloud', () => {
    const s = lineUp(sampleShips('SWARM', 1, 40));
    s.places = s.fleet.map((_, k) => ({ x: 4 + (k % 10) * 3, y: Y - 3 + Math.floor(k / 10) * 2 }));
    const moments = landingMoments(new Set(), s);
    expect(moments.length).toBeLessThanOrEqual(40);
    expect(battleCues(moments, () => 0)).toHaveLength(1);
  });

  it('a heavy hull is felt in the hand, once in a while; a light one only heard', () => {
    const land = (by: string) => moment({ kind: 'LAND', by });
    expect(landHaptic([land('BULWARK')], Infinity)).toBe('thunk');
    expect(landHaptic([land('SNIPER')], Infinity)).toBeNull();
    expect(landHaptic([land('BULWARK')], 0.1)).toBeNull();
  });
});

describe('the card dragged over the field is the ship itself', () => {
  it('flies over the finger with the number it will land with, red where it cannot stand', () => {
    const s = lineUp();
    s.held = { ship: 'BULWARK', x: 21, y: Y, ok: true };
    const at = fieldToWorld('S', 21, Y);
    const [held, ...more] = battleSprites(s);
    expect(more).toEqual([]);
    expect(held).toMatchObject({ ship: 'BULWARK', team: 'ATTACK', held: true, faded: false, x: at.x, y: at.y });
    s.held = { ...s.held, ok: false };
    expect(battleSprites(s)[0], 'red, as solid as a placed one').toMatchObject({ barred: true, faded: false });
    s.held = null;
    s.chosenType = 'BULWARK';
    placeAt(s, 21, Y);
    expect(battleSprites(s)[0]!.idx).toBe(held!.idx);
  });

  it('a Swarm is carried as its three drones', () => {
    const s = lineUp();
    s.held = { ship: 'SWARM', x: 21, y: Y, ok: true };
    expect(battleSprites(s).filter((u) => u.held)).toHaveLength(3);
  });

  it('is carried low over the ground and comes down from there, not from the sky; let go off the field, the next one falls in full', () => {
    const s = lineUp(), landings = new Landings();
    const fall = () => landings.over(battleSprites(s), 1 / 60)[0]!.fall!;
    s.held = { ship: 'BULWARK', x: 21, y: Y, ok: true };
    const carried = fall();
    expect(carried).toBeGreaterThan(0);
    expect(carried).toBeLessThan(0.4);
    for (let i = 0; i < 60; i++) expect(fall()).toBe(carried);
    s.held = null;
    landings.over(battleSprites(s), 1 / 60);
    s.held = { ship: 'BULWARK', x: 21, y: Y, ok: true };
    fall();
    s.held = null;
    s.chosenType = 'BULWARK';
    placeAt(s, 21, Y);
    const first = fall();
    expect(first).toBeLessThanOrEqual(carried);
    expect(first).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) fall();
    expect(fall()).toBe(0);
    // A tap sets a ship down from high above.
    s.chosenType = 'SNIPER';
    placeAt(s, 28, Y);
    expect(landings.over(battleSprites(s), 1 / 60).find((u) => u.ship === 'SNIPER')!.fall).toBeGreaterThan(0.8);
  });

  it('does not land while it is carried', () => {
    const s = lineUp(), seen = new Set<number>();
    s.held = { ship: 'BULWARK', x: 21, y: Y, ok: true };
    expect(landingMoments(seen, s)).toEqual([]);
    s.held = null;
    s.chosenType = 'BULWARK';
    placeAt(s, 21, Y);
    expect(landingMoments(seen, s)).toHaveLength(1);
  });
});

describe('dragging a card', () => {
  const toTile = (x: number, y: number) => { const f = fieldToWorld('S', x, y); return { x: f.x, y: f.y }; };
  let s: LiveRaid;
  let over: { x: number; y: number } | null;
  const projector: { current: ScreenToTile | null } = { current: () => over };
  const move = (type: string, x: number, y: number) => {
    const event = new Event(type) as Event & { pointerId: number; clientX: number; clientY: number };
    Object.assign(event, { pointerId: 1, clientX: x, clientY: y });
    act(() => { window.dispatchEvent(event); });
  };
  const start = () => {
    const view = renderHook(() => useFormationCardDrag({ getLive: () => s, enabled: true, projectorRef: projector, onRedraw: () => undefined, onBarred: barred }));
    act(() => { view.result.current.onCardPointerDown('BULWARK', { isPrimary: true, button: 0, pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 700 } as unknown as ReactPointerEvent<HTMLButtonElement>); });
    return view;
  };
  const barred = vi.fn();
  beforeEach(() => { s = lineUp(); over = toTile(21, Y); barred.mockClear(); });

  it('let go where no ship goes, it says so; over the cards it is only put back', () => {
    const { unmount } = start();
    over = toTile(21, 4);
    move('pointermove', 100, 300);
    move('pointerup', 100, 300);
    expect(barred).toHaveBeenCalledTimes(1);
    unmount();
    const again = start();
    over = null;
    move('pointermove', 100, 200);
    move('pointerup', 100, 200);
    expect(barred).toHaveBeenCalledTimes(1);
    again.unmount();
  });

  /** Owner 2026-12-31: what shows red is put back, as a placed ship dragged there is. */
  it('let go over a ship already placed, it goes back to its card', () => {
    s.chosenType = 'SNIPER';
    placeAt(s, 21, Y);
    const { unmount } = start();
    move('pointermove', 100, 400);
    expect(s.held).toMatchObject({ x: 21, y: Y, ok: false });
    move('pointerup', 100, 400);
    expect(s.places.filter((p) => p !== null)).toHaveLength(1);
    unmount();
  });

  /** Owner 2026-12-31: the line of words over the cards turned the ship red on good ground. */
  it('the words over the cards do not cover the field; the cards and the keys do', () => {
    const box = (name: string, top: number, bottom: number) => {
      const el = document.createElement('div');
      el.className = name;
      el.getBoundingClientRect = () => ({ left: 0, right: 350, top, bottom, width: 350, height: bottom - top, x: 0, y: top, toJSON: () => ({}) });
      return el;
    };
    const foot = box('v2-battle__foot', 560, 760), keys = box('v2-battle__row', 610, 650);
    const key = document.createElement('button');
    key.getBoundingClientRect = () => ({ left: 250, right: 340, top: 610, bottom: 650, width: 90, height: 40, x: 250, y: 610, toJSON: () => ({}) });
    keys.append(key);
    foot.append(box('v2-battle__say', 560, 600), keys, box('gk-deckband', 660, 760));
    document.body.append(foot);
    const { unmount } = start();
    move('pointermove', 100, 580);
    expect(s.held, 'over the words').toMatchObject({ ok: true });
    move('pointermove', 100, 630);
    expect(s.held, 'beside a key').toMatchObject({ ok: true });
    move('pointermove', 300, 630);
    expect(s.held, 'over a key').toBeNull();
    move('pointermove', 100, 700);
    expect(s.held, 'over the cards').toBeNull();
    unmount();
    foot.remove();
  });

  it('the field\'s middle is measured between the clock and the cards, whatever keys stand at the side', () => {
    const box = (name: string, top: number, bottom: number) => {
      const el = document.createElement('div');
      el.className = name;
      el.getBoundingClientRect = () => ({ left: 0, right: 350, top, bottom, width: 350, height: bottom - top, x: 0, y: top, toJSON: () => ({}) });
      document.body.append(el);
      return el;
    };
    const clock = box('v2-battle__clock', 10, 32), foot = box('v2-battle__foot', 500, 812), cards = box('gk-deckband', 716, 812);
    foot.append(cards);
    expect(hudClear(812)).toEqual({ top: 32, bottom: 312 });
    expect(betweenBars(812)).toEqual({ top: 32, bottom: 96 });
    cards.remove();
    expect(betweenBars(812), 'no cards: what the keys leave').toEqual({ top: 32, bottom: 312 });
    clock.remove(); foot.remove();
  });

  it('shows the ship over the field and the card\'s picture only off it', () => {
    const { result, unmount } = start();
    move('pointermove', 100, 400);
    expect(s.held).toMatchObject({ ship: 'BULWARK', ok: true });
    expect(result.current.drag?.held).toBe(true);
    // Past the strip but on the field it is still the ship, told apart as unable to stand there.
    over = toTile(21, 4);
    move('pointermove', 100, 300);
    expect(s.held).toMatchObject({ ok: false });
    over = null;
    move('pointermove', 100, 200);
    expect(s.held).toBeNull();
    expect(result.current.drag?.held).toBe(false);
    unmount();
  });

  it('let go, the hand is empty and the ship stands there', () => {
    const { unmount } = start();
    move('pointermove', 100, 400);
    move('pointerup', 100, 400);
    expect(s.held).toBeNull();
    expect(s.places.filter((p) => p !== null)).toHaveLength(1);
    unmount();
  });

  it('a finger lost by the system empties the hand too', () => {
    const { unmount } = start();
    move('pointermove', 100, 400);
    expect(s.held).not.toBeNull();
    move('pointercancel', 100, 400);
    expect(s.held).toBeNull();
    unmount();
  });
});

it('every ship type has a size its death and its landing go by', () => {
  for (const ship of SHIP_TYPES) expect(BULK[ship], ship).toBeGreaterThan(0);
});
