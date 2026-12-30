import { act, render } from '@testing-library/react';
import type * as Fiber from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ViewOffset } from '../src/galaxy/ViewOffset.js';

/*
  2026-10-20, profiled on a Galaxy S22: the view offset re-read the canvas and every page's box
  after each DOM change on the page — a forced layout per change, 3% of a camera drag, while no
  page was open at all. With nothing that can cover the galaxy, there is nothing to measure.
*/
const fiber = vi.hoisted((): { invalidate: () => void; frame: (() => void) | null; camera: PerspectiveCamera } => ({ invalidate: vi.fn(), frame: null, camera: null as never }));
const canvas = document.createElement('canvas');
vi.mock('@react-three/fiber', async (original) => ({
  ...await original<typeof Fiber>(),
  useThree: (select: (state: unknown) => unknown) => select({
    camera: fiber.camera, size: { width: 360, height: 780 }, gl: { domElement: canvas }, invalidate: fiber.invalidate,
  }),
  useFrame: (run: () => void) => { fiber.frame = run; },
}));

let frames: FrameRequestCallback[] = [];
const flush = async () => {
  await act(async () => { await Promise.resolve(); });
  act(() => { const due = frames; frames = []; for (const run of due) run(0); });
};

beforeEach(() => {
  frames = [];
  fiber.camera = new PerspectiveCamera();
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => { frames.push(run); return frames.length; });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it('measures nothing while no page or trial stands over the galaxy, and measures once one does', async () => {
  const measured = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
  render(<ViewOffset />);
  await flush();
  for (let i = 0; i < 5; i++) {
    document.body.append(document.createElement('div'));
    await flush();
  }
  expect(measured).not.toHaveBeenCalled();

  const page = document.createElement('div');
  page.dataset.sheetPanel = '';
  document.body.append(page);
  await flush();
  expect(measured).toHaveBeenCalled();
});

it('two fleets in one picture stand over whichever card is open; one alone is not moved for its card', async () => {
  const measured = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
  const card = document.createElement('div');
  card.className = 'gk-focus';
  document.body.append(card);
  const { rerender } = render(<ViewOffset />);
  await flush();
  expect(measured).not.toHaveBeenCalled();
  rerender(<ViewOffset overCard />);
  await flush();
  expect(measured).toHaveBeenCalled();
});

it('and in the middle between the marks at the top and that card', async () => {
  const box = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 360, width: 360, height: bottom - top, x: 0, y: top, toJSON: () => '' });
  const [marks, card] = [document.createElement('div'), document.createElement('div')];
  marks.dataset.hudTour = 'status';
  card.className = 'gk-focus';
  document.body.append(marks, card);
  canvas.getBoundingClientRect = () => box(0, 780);
  marks.getBoundingClientRect = () => box(90, 160);
  card.getBoundingClientRect = () => box(460, 780);
  render(<ViewOffset overCard />);
  await flush();
  for (let i = 0; i < 60; i++) act(() => { fiber.frame?.(); });
  // Free from 160 to 460: the picture's middle, 390, is drawn at 310.
  expect(fiber.camera.view?.offsetY).toBeCloseTo(80);
  delete (canvas as Partial<HTMLCanvasElement>).getBoundingClientRect;
});
