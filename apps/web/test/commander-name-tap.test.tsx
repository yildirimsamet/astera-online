import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { galaxySchema } from '../src/api/schemas.js';
import { GalaxyCommanderName } from '../src/galaxy/GalaxyCanvas.js';
import { planetNodes } from '../src/galaxy/scene.js';
import { installCommanderNameTap, installTapGuard, wasMiss } from '../src/galaxy/tap.js';
import { coverGalaxy } from '../src/lib/galaxyCover.js';
import i18n from '../src/i18n/index.js';

beforeEach(async () => { await i18n.changeLanguage('en'); });

const PLAYER = '11111111-1111-4111-8111-111111111111';
const node = () => planetNodes([galaxySchema.shape.planets.element.parse({
  id: 'world', name: 'Kestrel', owner: 'Mira', kind: 'CAPITAL', position: { x: 0, y: 0, z: 0 },
  isSelf: false, intel: 'RESOLVED', state: { kind: 'NORMAL' },
  controller: { kind: 'PLAYER', playerId: PLAYER, displayName: 'Mira' },
})])[0]!;

/** jsdom has no layout: the name sits at x 100..180, y 50..66. */
function placeName(button: HTMLElement): void {
  button.getBoundingClientRect = () => ({
    left: 100, right: 180, top: 50, bottom: 66, width: 80, height: 16, x: 100, y: 50, toJSON: () => ({}),
  });
}

describe('a drag that starts on a commander name', () => {
  it('reaches the canvas: the name takes no pointer events of its own', () => {
    render(<GalaxyCommanderName node={node()} onOpen={vi.fn()} />);
    expect(screen.getByRole('button')).toHaveClass('pointer-events-none');
  });
});

describe('a tap on a commander name', () => {
  const opened = vi.fn();
  let canvas: HTMLCanvasElement;
  let removeGuard: () => void;
  let removeTap: () => void;

  beforeEach(() => {
    opened.mockClear();
    canvas = document.createElement('canvas');
    document.body.append(canvas);
    render(<GalaxyCommanderName node={node()} onOpen={opened} />);
    placeName(screen.getByRole('button'));
    removeGuard = installTapGuard();
    removeTap = installCommanderNameTap();
  });
  afterEach(() => { removeTap(); removeGuard(); canvas.remove(); });

  // jsdom has no PointerEvent, so fireEvent would drop the coordinates; a MouseEvent carries them.
  const send = (type: string, target: Element, point: { x: number; y: number }): void => {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: point.x, clientY: point.y }));
  };
  const press = (at: { x: number; y: number }, to = at, target: Element = canvas): void => {
    send('pointerdown', target, at);
    send('pointermove', target, to);
    send('pointerup', target, to);
  };

  it('opens the commander when the finger lifts on the name without having travelled', () => {
    press({ x: 140, y: 58 });
    expect(opened).toHaveBeenCalledOnce();
    expect(opened).toHaveBeenCalledWith(expect.objectContaining({ id: 'world' }));
  });

  it('counts as a hit, so the empty-space handler does not clear the selection', () => {
    press({ x: 140, y: 58 });
    expect(wasMiss()).toBe(false);
  });

  it('does nothing when the finger lifts beside the name', () => {
    press({ x: 400, y: 300 });
    expect(opened).not.toHaveBeenCalled();
    expect(wasMiss()).toBe(true);
  });

  it('does nothing when the finger started on the name and dragged away (the camera turned)', () => {
    press({ x: 140, y: 58 }, { x: 140, y: 120 });
    expect(opened).not.toHaveBeenCalled();
  });

  it('does nothing when the finger dragged across the name and lifted on it', () => {
    press({ x: 20, y: 58 }, { x: 140, y: 58 });
    expect(opened).not.toHaveBeenCalled();
  });

  it('does nothing when a panel over the map took the press', () => {
    const panel = document.createElement('div');
    document.body.append(panel);
    press({ x: 140, y: 58 }, { x: 140, y: 58 }, panel);
    expect(opened).not.toHaveBeenCalled();
    panel.remove();
  });

  it('does nothing for a name whose label is hidden', () => {
    screen.getByRole('button').style.visibility = 'hidden';
    press({ x: 140, y: 58 });
    expect(opened).not.toHaveBeenCalled();
  });

  it('stops listening once removed', () => {
    removeTap();
    press({ x: 140, y: 58 });
    expect(opened).not.toHaveBeenCalled();
  });

  it('does nothing when the base covers the galaxy (galaxy covered whole)', () => {
    const uncover = coverGalaxy('whole');
    try {
      press({ x: 140, y: 58 });
      expect(opened).not.toHaveBeenCalled();
    } finally {
      uncover();
    }
  });

  it('does nothing when a tap lands on another canvas (the base canvas) over a galaxy commander name', () => {
    const baseHost = document.createElement('div');
    baseHost.className = 'v2-base';
    const baseCanvas = document.createElement('canvas');
    baseHost.append(baseCanvas);
    document.body.append(baseHost);
    try {
      press({ x: 140, y: 58 }, { x: 140, y: 58 }, baseCanvas);
      expect(opened).not.toHaveBeenCalled();
    } finally {
      baseHost.remove();
    }
  });

  it('ignores taps on any other canvas when scoped to the galaxy canvas', () => {
    removeTap();
    removeTap = installCommanderNameTap(() => canvas);
    const otherCanvas = document.createElement('canvas');
    document.body.append(otherCanvas);
    try {
      press({ x: 140, y: 58 }, { x: 140, y: 58 }, otherCanvas);
      expect(opened).not.toHaveBeenCalled();
      press({ x: 140, y: 58 }, { x: 140, y: 58 }, canvas);
      expect(opened).toHaveBeenCalledOnce();
    } finally {
      otherCanvas.remove();
    }
  });

  it('resolves any floating [data-scene-tap] badge on a clean tap and ignores drags starting on it', () => {
    const badgeClick = vi.fn();
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.setAttribute('data-scene-tap', '');
    badge.addEventListener('click', badgeClick);
    badge.getBoundingClientRect = () => ({
      left: 220, right: 280, top: 120, bottom: 150, width: 60, height: 30, x: 220, y: 120, toJSON: () => ({}),
    });
    document.body.append(badge);
    try {
      // Drag starting on badge does NOT click it
      press({ x: 250, y: 135 }, { x: 250, y: 200 });
      expect(badgeClick).not.toHaveBeenCalled();
      // Clean tap on badge clicks it and marks hit
      press({ x: 250, y: 135 });
      expect(badgeClick).toHaveBeenCalledOnce();
      expect(wasMiss()).toBe(false);
    } finally {
      badge.remove();
    }
  });
});
