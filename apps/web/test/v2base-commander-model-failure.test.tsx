import { render, screen } from '@testing-library/react';
import { createRef, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FleetHandle } from '../src/v2base/Fleet.js';
import { CommanderFigure, ShipOnRunway } from '../src/v2base/CommanderFigure.js';
import { CommanderHulls } from '../src/v2base/CommanderHulls.js';
import { PadCommander } from '../src/v2base/PadCommander.js';
import { COMMANDER_LIGHT_MODEL, COMMANDER_PORTRAIT } from '../src/v2base/commanderRunway.js';

/** A Commander Ship's file that does not come leaves out the ship alone: the screen, the base and the battle go on. */
const asked = vi.hoisted((): { urls: unknown[] } => ({ urls: [] }));
vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children }: { children: ReactNode }) => <div data-testid="canvas">{children}</div>,
  useFrame: () => undefined,
  useThree: (pick: (s: object) => unknown) => pick({ gl: {}, size: { width: 350, height: 812 }, viewport: { dpr: 2 } }),
  useLoader: (_: unknown, url: unknown) => { asked.urls.push(url); throw new Error(`Could not load ${String(url)}`); },
}));
beforeEach(() => {
  asked.urls = [];
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

const pad = { id: 'pad', type: 'COMMAND_PAD', wx: 0, wz: 0, yaw: 0 } as unknown as Parameters<typeof PadCommander>[0]['pad'];

describe('a Commander Ship whose model does not load', () => {
  it('on its stage its picture stands instead, and the moment waiting for its landing goes on', () => {
    const landed = vi.fn();
    const { container } = render(<CommanderFigure hull="HISAR" arriving onLanded={landed} />);
    expect(container.querySelector('img')).toHaveAttribute('src', COMMANDER_PORTRAIT.HISAR);
    expect(landed).toHaveBeenCalledTimes(1);
  });

  it('on the runway\'s sheet and on the pad only the ship is missing', () => {
    render(<><span>runway</span><ShipOnRunway hull="AKINCI" /><PadCommander pad={pad} hull="AKINCI" away={false} hurt={false} /></>);
    expect(screen.getByText('runway')).toBeInTheDocument();
  });

  it('in a battle the other side\'s ship is asked for on its own, so one missing file takes one ship', () => {
    const ref = createRef<FleetHandle>();
    render(<><span>battle</span><CommanderHulls ref={ref} commanders={['AKINCI', 'KILAVUZ']} /></>);
    expect(screen.getByText('battle')).toBeInTheDocument();
    expect(asked.urls).toContain(COMMANDER_LIGHT_MODEL.AKINCI);
    expect(asked.urls).toContain(COMMANDER_LIGHT_MODEL.KILAVUZ);
    expect(() => { ref.current?.draw([], { yaw: () => 0 }, 0); }).not.toThrow();
  });
});
