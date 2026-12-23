import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ShipType } from '@astera/rules/base2d';
import type { SceneItem } from '../src/v2base/baseView.js';

/**
 * A SHIP THAT COMES HOME IS SEEN LANDING (state review 2026-12-23, UI-06). The hangars' circles show a share of the army, and
 * two returns were silent: the whole fleet out and back (the layer was taken down with the last ship, so its return was a
 * first look), and a return to circles that were still full (no new circle, so nobody landed).
 */
const h = vi.hoisted((): { frame: ((s: unknown, d: number) => void) | null; drawn: { ship: string; x: number; y: number; h?: number }[] } => ({ frame: null, drawn: [] }));
vi.mock('@react-three/fiber', () => ({ useFrame: (f: (s: unknown, d: number) => void) => { h.frame = f; } }));
vi.mock('../src/v2base/Hulls.js', async () => {
  const { useImperativeHandle } = await import('react');
  return { Hulls: ({ ref }: { ref: React.Ref<unknown> }) => { useImperativeHandle(ref, () => ({ draw: (u: typeof h.drawn) => { h.drawn = [...u]; } })); return null; } };
});
vi.mock('../src/v2base/GroundShadows.js', () => ({ GroundShadows: () => null }));
const { ParkedFleet } = await import('../src/v2base/ParkedFleet.js');
const { ARRIVAL_S, joiners, parkedShips } = await import('../src/v2base/parkedModel.js');

const pad: SceneItem = { id: 'h1', kind: 'BUILDING', type: 'FLEET_HANGAR', node: 'n', level: 1, x: 0, y: 0, w: 4, h: 3, span: 4, wx: 0, wz: 0, yaw: 0 };
const army = (n: number, ship: ShipType = 'SWARM') => Array.from({ length: n }, () => ({ ship }));
const Scene = ({ ships, training = 0 }: { ships: { ship: ShipType }[]; training?: number }) => (
  <ParkedFleet parked={parkedShips([pad], ships, { used: ships.length, cap: 20 })} counts={{ training, army: ships.length }} yards={[]} />
);
const frame = (seconds = 0.05) => { for (let s = 0; s < seconds; s += 0.05) h.frame?.({ clock: { elapsedTime: 0 } }, 0.05); };
const flying = () => h.drawn.filter((u) => (u.h ?? 0) > 0);
const standing = () => h.drawn.filter((u) => !u.h);

afterEach(cleanup);

describe('ships that join the army land on the hangar', () => {
  it('the whole fleet out and back flies in', () => {
    const v = render(<Scene ships={army(8)} />);
    frame();
    v.rerender(<Scene ships={[]} />);
    frame();
    expect(h.drawn).toHaveLength(0);
    v.rerender(<Scene ships={army(8)} />);
    frame(0.4);
    expect(flying()).toHaveLength(2);
    frame(ARRIVAL_S + 0.5);
    expect(flying()).toHaveLength(0);
    expect(standing()).toHaveLength(2);
  });

  it('a return to full circles is seen too: a ship comes down onto one, and those standing stay', () => {
    const v = render(<Scene ships={army(20)} />);
    frame();
    v.rerender(<Scene ships={army(16)} />);
    frame();
    expect(standing()).toHaveLength(4);
    v.rerender(<Scene ships={army(20)} />);
    frame(0.3);
    expect(flying()).toHaveLength(1);
    expect(standing()).toHaveLength(4);
    frame(ARRIVAL_S + 0.3);
    expect(h.drawn).toHaveLength(4);
  });

  it('a first look, a fleet leaving and a base read again bring nobody in', () => {
    const v = render(<Scene ships={army(20)} />);
    frame(0.2);
    expect(flying()).toHaveLength(0);
    v.rerender(<Scene ships={army(16)} />);
    frame(0.2);
    expect(flying()).toHaveLength(0);
    v.rerender(<Scene ships={army(16)} />);
    frame(0.2);
    expect(flying()).toHaveLength(0);
  });

  it('a bigger ship that takes a circle over flies to it instead of appearing on it', () => {
    const v = render(<Scene ships={army(20)} />);
    frame();
    v.rerender(<Scene ships={[...army(20), { ship: 'VORTEX' }]} />);
    frame(0.3);
    expect(flying().map((u) => u.ship)).toEqual(['VORTEX']);
    expect(standing().map((u) => u.ship)).toEqual(['SWARM', 'SWARM', 'SWARM']);
  });
});

describe('how many of the joiners the circles show', () => {
  const full = parkedShips([pad], army(20), { used: 20, cap: 20 });
  const seen = new Map(full.map((p) => [p.key, p.ship]));
  it('their share of the army, at least one, never more than came', () => {
    expect(joiners(seen, full, 0, { joined: 10, army: 20 })).toHaveLength(2);
    expect(joiners(seen, full, 0, { joined: 1, army: 20 })).toHaveLength(1);
    expect(joiners(seen, full, 0, { joined: 20, army: 20 })).toHaveLength(4);
  });
  it('none when new circles already show them, none joined, or on the first look', () => {
    expect(joiners(seen, full, 2, { joined: 10, army: 20 })).toHaveLength(0);
    expect(joiners(seen, full, 0, { joined: 0, army: 20 })).toHaveLength(0);
    expect(joiners(null, full, 0, { joined: 10, army: 20 })).toHaveLength(0);
  });
});
