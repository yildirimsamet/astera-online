import { act, cleanup, render, screen } from '@testing-library/react';
import { PerspectiveCamera } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RaidLogEntry } from '../src/api/v2Schemas.js';
import type { SceneItem } from '../src/v2base/baseView.js';

/**
 * THE HAUL COMES IN WITH THE ROCKET (owner 2026-12-23; UI-06, UI-08). The loot was in the stores the moment the server said so,
 * while the rocket that carried it was still in the sky. Now the bar waits for the touchdown: the loot flies from the pad
 * to its pills and the figures roll up.
 */
const h = vi.hoisted((): { frame: ((s: unknown, d: number) => void) | null } => ({ frame: null }));
vi.mock('@react-three/fiber', () => ({ useFrame: (f: (s: unknown, d: number) => void) => { h.frame = f; } }));
vi.mock('../src/v2base/rocketLook.js', () => ({ hideRocket: () => undefined, poseRocket: () => undefined, useRocketLook: () => ({ group: {} }) }));
vi.mock('../src/v2base/sceneReady.js', () => ({ AfterOpening: () => null }));
vi.mock('../src/lib/sound.js', async (actual) => ({ ...await actual<Record<string, unknown>>(), playSound: () => undefined }));
vi.mock('../src/game-ui/GemDelivery.js', () => ({ GemDelivery: ({ onLand }: { onLand: () => void }) => <button type="button" onClick={onLand}>land</button> }));
const { RewardGems } = await import('../src/v2base/RewardGems.js');
const { PadRocket } = await import('../src/v2base/PadRocket.js');
const { HAUL_HOLD_MAX_MS, haulDue, haulIcons, heldHaul, holdHaul, holdReward, releaseHaul, releaseReward, useLandedStock } = await import('../src/v2base/haul.js');

const NOW = Date.UTC(2026, 11, 23, 12);
const LOOT = { ALLOY: 12_000, CRYSTAL: 0, DEUTERIUM: 300 };
const entry = (homeAt: number, over: Partial<RaidLogEntry> = {}, loot = LOOT): RaidLogEntry => ({
  id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'RESOLVED', planetId: 'p', opponent: 'Vega', arrivesAt: '', orbitExpiresAt: '', busy: false, aborted: null,
  result: { stars: 2, percent: 60, loot, homeAt: new Date(homeAt).toISOString() }, resolvedAt: new Date(NOW - 60_000).toISOString(), ...over,
});

afterEach(() => { cleanup(); releaseHaul(); releaseReward(); vi.useRealTimers(); });

const ROOM = { ALLOY: 50_000, CRYSTAL: 50_000, DEUTERIUM: 50_000 };

describe('which haul is about to land', () => {
  it('the raid whose rocket is down within two seconds, with what it carries', () => {
    expect(haulDue({ kind: 'RETURNING', homeAt: NOW + 1_500 }, [entry(NOW - 900_000, { id: 'old' }), entry(NOW + 1_500)], NOW, ROOM)).toEqual({ id: 'r1', loot: LOOT });
  });
  it('none while it is still far, already home, empty, or a raid turned home unfought', () => {
    expect(haulDue({ kind: 'RETURNING', homeAt: NOW + 9_000 }, [entry(NOW + 9_000)], NOW, ROOM)).toBeNull();
    expect(haulDue({ kind: 'HOME' }, [entry(NOW - 1)], NOW, ROOM)).toBeNull();
    expect(haulDue({ kind: 'RETURNING', homeAt: NOW + 1_000 }, [entry(NOW + 1_000, {}, { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 })], NOW, ROOM)).toBeNull();
    expect(haulDue({ kind: 'RETURNING', homeAt: NOW + 1_000 }, [entry(NOW - 900_000), entry(NOW, { id: 't', status: 'TURNED', result: null })], NOW, ROOM)).toBeNull();
  });
  it('only what the stores have room for: nothing flies to a full one', () => {
    const due = (room: typeof ROOM) => haulDue({ kind: 'RETURNING', homeAt: NOW + 1_000 }, [entry(NOW + 1_000)], NOW, room)?.loot;
    expect(due({ ...ROOM, ALLOY: 5_000, DEUTERIUM: -20 })).toEqual({ ALLOY: 5_000, CRYSTAL: 0, DEUTERIUM: 0 });
    expect(due({ ALLOY: 0, CRYSTAL: 900, DEUTERIUM: 0 })).toBeUndefined();
  });
  it('more loot, more pieces: four for a little, eight for a store filled', () => {
    expect(haulIcons(1, 10_000)).toBe(4);
    expect(haulIcons(5_000, 10_000)).toBe(6);
    expect(haulIcons(20_000, 10_000)).toBe(8);
    expect(haulIcons(20_000, 0)).toBe(8);
  });
});

describe('the bar waits for the haul', () => {
  const Bar = ({ alloy, crystal }: { alloy: number; crystal: number }) => {
    const s = useLandedStock({ alloy: { value: alloy, cap: 50_000 }, crystal: { value: crystal, cap: 50_000 }, deuterium: { value: 0, cap: 0 } });
    return <p>{`${String(s.alloy.value)} ${String(s.crystal.value)}`}</p>;
  };
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] }); });

  it('holds the figures it brings until it is let go, then rolls them up to the truth', () => {
    const v = render(<Bar alloy={1_000} crystal={500} />);
    act(() => { holdHaul({ id: 'r1', loot: LOOT }); });
    v.rerender(<Bar alloy={13_000} crystal={700} />);
    // Crystal is not in the haul: its figure is not held.
    expect(screen.getByText('1000 700')).toBeInTheDocument();
    act(() => { releaseHaul(); });
    act(() => { vi.advanceTimersByTime(200); });
    const mid = Number(v.container.textContent.split(' ')[0]);
    expect(mid).toBeGreaterThan(1_000);
    expect(mid).toBeLessThan(13_000);
    act(() => { vi.advanceTimersByTime(1_000); });
    expect(screen.getByText('13000 700')).toBeInTheDocument();
  });

  it('spending while it waits shows at once', () => {
    const v = render(<Bar alloy={1_000} crystal={500} />);
    act(() => { holdHaul({ id: 'r1', loot: LOOT }); });
    v.rerender(<Bar alloy={400} crystal={500} />);
    expect(screen.getByText('400 500')).toBeInTheDocument();
  });

  it('never waits for ever: a touchdown nobody saw lets it go', () => {
    const v = render(<Bar alloy={1_000} crystal={500} />);
    act(() => { holdHaul({ id: 'r1', loot: LOOT }); });
    v.rerender(<Bar alloy={13_000} crystal={500} />);
    act(() => { vi.advanceTimersByTime(HAUL_HOLD_MAX_MS); });
    act(() => { vi.advanceTimersByTime(1_500); });
    expect(heldHaul()).toBeNull();
    expect(screen.getByText('13000 500')).toBeInTheDocument();
  });

  describe('for a reward being collected', () => {
    const gift = (over: { alloy?: number; crystal?: number } = {}) => <RewardGems gems={0} cargo={{ alloy: 2_000, crystal: 0, ...over }} title="Reward" onDone={() => undefined} />;
    const settle = () => { act(() => { vi.advanceTimersByTime(1_500); }); };

    it('as long as its window is open, and rolls up as the pieces land', () => {
      const v = render(<><Bar alloy={1_000} crystal={500} />{gift()}</>);
      v.rerender(<><Bar alloy={3_000} crystal={500} />{gift()}</>);
      act(() => { vi.advanceTimersByTime(HAUL_HOLD_MAX_MS * 5); });
      settle();
      expect(screen.getByText('1000 500')).toBeInTheDocument();
      act(() => { screen.getByRole('button', { name: 'land' }).click(); });
      settle();
      expect(screen.getByText('3000 500')).toBeInTheDocument();
    });

    it('lets go when the window closes or its page goes away', () => {
      const v = render(<><Bar alloy={1_000} crystal={500} />{gift()}</>);
      v.rerender(<><Bar alloy={3_000} crystal={500} />{null}</>);
      settle();
      expect(screen.getByText('3000 500')).toBeInTheDocument();
    });

    it('a rocket that lands meanwhile keeps its own haul waiting, and each lets go only its own', () => {
      const v = render(<><Bar alloy={1_000} crystal={500} />{gift({ crystal: 100 })}</>);
      act(() => { holdHaul({ id: 'r1', loot: LOOT }); });
      v.rerender(<><Bar alloy={15_000} crystal={600} />{gift({ crystal: 100 })}</>);
      act(() => { screen.getByRole('button', { name: 'land' }).click(); });
      settle();
      // The crystal was the reward's alone; the alloy waits for the rocket.
      expect(screen.getByText('1000 600')).toBeInTheDocument();
      expect(heldHaul()?.id).toBe('r1');
      act(() => { releaseHaul(); });
      settle();
      expect(screen.getByText('15000 600')).toBeInTheDocument();
    });

    it('a rocket that is done leaves the open reward waiting', () => {
      const v = render(<Bar alloy={1_000} crystal={500} />);
      act(() => { holdReward({ ALLOY: 2_000, CRYSTAL: 0, DEUTERIUM: 0 }); holdHaul({ id: 'r1', loot: LOOT }); });
      v.rerender(<Bar alloy={15_000} crystal={500} />);
      act(() => { vi.advanceTimersByTime(HAUL_HOLD_MAX_MS); });
      settle();
      expect(heldHaul()).toBeNull();
      expect(screen.getByText('1000 500')).toBeInTheDocument();
      act(() => { releaseReward(); });
      settle();
      expect(screen.getByText('15000 500')).toBeInTheDocument();
    });
  });
});

describe('the rocket says when it is down, and where', () => {
  const pad: SceneItem = { id: 'pad', kind: 'BUILDING', type: 'LAUNCH_PAD', node: 'n', level: 1, x: 0, y: 0, w: 3, h: 3, span: 3, wx: 0, wz: 0, yaw: 0 };
  const camera = new PerspectiveCamera(40, 1, 0.1, 200);
  camera.position.set(0, 20, 20);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const canvas = document.createElement('canvas');
  canvas.getBoundingClientRect = () => new DOMRect(0, 100, 350, 600);
  const run = (seconds: number) => { for (let s = 0; s < seconds; s += 0.05) h.frame?.({ clock: { elapsedTime: 0 }, camera, gl: { domElement: canvas } }, 0.05); };

  it('once, at the touchdown, from its place on the screen; a rocket found at home says nothing', () => {
    const onLand = vi.fn();
    const v = render(<PadRocket pad={pad} home={{ kind: 'HOME' }} onLand={onLand} />);
    run(4);
    expect(onLand).not.toHaveBeenCalled();
    v.rerender(<PadRocket pad={pad} home={{ kind: 'RETURNING', homeAt: 1 }} onLand={onLand} />);
    run(0.2);
    v.rerender(<PadRocket pad={pad} home={{ kind: 'HOME' }} onLand={onLand} />);
    run(2);
    expect(onLand).not.toHaveBeenCalled();
    run(2);
    expect(onLand).toHaveBeenCalledTimes(1);
    const from = onLand.mock.calls[0]![0] as DOMRect;
    expect(from.left).toBeCloseTo(175, 0);
    expect(from.top).toBeGreaterThan(100);
    expect(from.top).toBeLessThan(400);
  });
});
