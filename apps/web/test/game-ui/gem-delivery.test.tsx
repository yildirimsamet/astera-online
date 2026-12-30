import i18n from '../../src/i18n/index.js';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const heard = vi.hoisted((): string[] => []);
vi.mock('../../src/lib/sound.js', async (actual) => ({ ...await actual<Record<string, unknown>>(), playSound: (cue: string) => { heard.push(cue); } }));
const { DROP_MS, FLY_LAST_MS, OPEN_MS, PAD, SETTLED_MS, gemAt, gemsFor, podAt, pour, takenFrom } = await import('../../src/game-ui/gemDelivery.js');
const { GemDelivery } = await import('../../src/game-ui/GemDelivery.js');

const { RESOURCE_ART, V2_ART } = await import('../../src/ui/assets.js');

/**
 * PAID GEMS ARE DELIVERED (owner 2026-12-23: "En önemli anlardan birisi"; UI-07 three beats, UI-08 certainty first): a cargo pod
 * drops onto the pad, its lid blows open, the gems pour out and fall, and a press sends them to the counter.
 */
describe('what falls out of the pod', () => {
  it('a bigger pack pours more gems, within what a phone draws', () => {
    const packs = [80, 500, 1_200, 2_500, 6_500, 14_000].map(gemsFor);
    expect([...packs].sort((a, b) => a - b)).toEqual(packs);
    expect(new Set(packs).size).toBe(packs.length);
    expect(packs[0]).toBeGreaterThanOrEqual(8);
    expect(gemsFor(1_000_000)).toBeLessThanOrEqual(60);
  });

  it('the pod falls from over the screen, stands on the pad, and opens only after it has landed', () => {
    expect(podAt(0).y).toBeLessThan(-300);
    expect(podAt(DROP_MS).y).toBeCloseTo(0);
    expect(podAt(DROP_MS + 40).open).toBe(false);
    expect(podAt(OPEN_MS).open).toBe(true);
    expect(OPEN_MS).toBeGreaterThan(DROP_MS + 200);
  });

  it('no gem is out before the lid opens; every one comes to rest on the pad', () => {
    const gems = pour(gemsFor(14_000));
    for (const g of gems) {
      expect(gemAt(g, OPEN_MS - 1)).toBeNull();
      const rest = gemAt(g, SETTLED_MS)!;
      expect(rest).toEqual(gemAt(g, SETTLED_MS + 5_000));
      expect((rest.x / PAD.rx) ** 2 + (g.ground / PAD.ry) ** 2).toBeLessThanOrEqual(1.001);
      expect(rest.flip).toBeCloseTo(1);
    }
  });

  it('they fly: up out of the pod first, then down, and never jump from one place to another', () => {
    for (const g of pour(30)) {
      let was = gemAt(g, g.at)!;
      let top = was.y;
      for (let t = g.at + 16; t <= SETTLED_MS; t += 16) {
        const now = gemAt(g, t)!;
        expect(Math.hypot(now.x - was.x, now.y - was.y)).toBeLessThan(24);
        top = Math.min(top, now.y);
        was = now;
      }
      expect(top).toBeLessThan(gemAt(g, g.at)!.y - 30);
    }
  });
});

describe('taken before they have all come out', () => {
  /** Two quick presses: the lid opens and the gems are called at once. Those still inside flew nowhere, so an empty pod faded. */
  it('every gem has a place to fly from, the ones still in the pod its mouth', () => {
    for (const g of pour(gemsFor(2_500))) {
      const from = takenFrom(g, OPEN_MS);
      expect(from).toEqual(gemAt(g, g.at));
      expect(takenFrom(g, SETTLED_MS)).toEqual(gemAt(g, SETTLED_MS));
    }
  });
});

describe('the delivery on screen', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('tr');
    heard.length = 0;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    // jsdom loads no pictures: the show goes on without them.
    HTMLImageElement.prototype.decode = () => Promise.reject(new Error('no pictures here'));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] });
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

  const show = () => {
    const on = { collect: vi.fn(), land: vi.fn(), done: vi.fn() };
    render(<GemDelivery gems={2_500} title="Tebrikler, Komutan!" pack="Elmas sandığı" line="Ödemen alındı, elmaslar hesabında." unit="Elmas" action="Topla"
      onCollect={on.collect} onLand={on.land} onDone={on.done} />);
    return on;
  };
  const run = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
  const press = () => { fireEvent.click(screen.getByRole('button', { name: 'Topla' })); };

  it('says at once that the money arrived and how many gems it brought', () => {
    show();
    expect(screen.getByRole('dialog', { name: 'Tebrikler, Komutan!' })).toBeInTheDocument();
    expect(screen.getByText('Ödemen alındı, elmaslar hesabında.')).toBeInTheDocument();
    expect(screen.getByText('Elmas sandığı')).toBeInTheDocument();
    expect(screen.getByLabelText('+2.500 Elmas')).toBeInTheDocument();
  });

  it('lands, opens and counts up to the whole pack, each beat with its own sound', async () => {
    show();
    await run(6_000);
    expect([...new Set(heard)]).toEqual(['landHeavy', 'rattle', 'unseal', 'loot', 'rankup']);
    expect(screen.getByLabelText('+2.500 Elmas')).toHaveTextContent('+2.500');
  });

  it('an early press opens the pod and never throws the moment away; the next one sends the gems to the counter', async () => {
    const on = show();
    press();
    await run(100);
    expect(on.collect).not.toHaveBeenCalled();
    expect(heard).toEqual(['confirm', 'unseal', 'loot']);
    press();
    press();
    expect(on.collect).toHaveBeenCalledTimes(1);
    await run(FLY_LAST_MS + 200);
    expect(on.land).toHaveBeenCalledTimes(1);
    expect(on.done).toHaveBeenCalledTimes(1);
    expect(on.land.mock.invocationCallOrder[0]).toBeLessThan(on.done.mock.invocationCallOrder[0]!);
  });

  /** The dust alone is 350 KB: on a slow line the whole show played over an empty pad. */
  it('one picture that is slow to come holds back neither the show nor the others', async () => {
    const drew: string[] = [];
    const pen = new Proxy({}, { get: (_, key) => (key === 'drawImage' ? (img: HTMLImageElement) => { drew.push(img.src); } : () => undefined), set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as CanvasRenderingContext2D);
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockImplementation(function (this: HTMLImageElement) { return this.src.includes('smoke') ? 0 : 320; });
    HTMLImageElement.prototype.decode = function (this: HTMLImageElement) { return this.src.includes('smoke') ? new Promise(() => undefined) : Promise.resolve(); };
    show();
    await run(600);
    expect(drew.some((src) => src.includes('pod-closed'))).toBe(true);
    expect(heard).toContain('landHeavy');
  });

  /** B4 (design audit 2026-12-30): a reward without gems opens from the same pod, its metal pours and flies to its own counters. */
  it('brings metal as well: each kind says its sum, pours in its own picture and flies to its own counter', async () => {
    const drew: string[] = [];
    const pen = new Proxy({}, { get: (_, key) => (key === 'drawImage' ? (img: HTMLImageElement) => { drew.push(img.src); } : () => undefined), set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as CanvasRenderingContext2D);
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(320);
    HTMLImageElement.prototype.decode = () => Promise.resolve();
    const asked = new Set<string>(), done = vi.fn(), land = vi.fn();
    render(<GemDelivery gems={0} cargo={{ alloy: 40_000, crystal: 30_000 }} title="Klan haftası" unit="Elmas" action="Topla"
      counter={(kind) => { asked.add(kind); return undefined; }} onCollect={() => undefined} onLand={land} onDone={done} />);
    expect(screen.getByLabelText('+40.000 Alaşım')).toBeInTheDocument();
    expect(screen.getByLabelText('+30.000 Kristal')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Elmas/)).toBeNull();
    await run(4_000);
    expect(drew.some((src) => src.endsWith(RESOURCE_ART.alloy))).toBe(true);
    expect(drew.some((src) => src.endsWith(RESOURCE_ART.crystal))).toBe(true);
    expect(drew.some((src) => src.endsWith(V2_ART.gem))).toBe(false);
    press();
    await run(FLY_LAST_MS + 200);
    expect([...asked].sort()).toEqual(['alloy', 'crystal']);
    expect(land).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('left before it ends, it stops: nothing sounds or reports after', async () => {
    const on = show();
    cleanup();
    await run(8_000);
    expect(heard).toEqual([]);
    expect(on.done).not.toHaveBeenCalled();
  });
});
