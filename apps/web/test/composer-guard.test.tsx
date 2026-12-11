import { render } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { ComposerGuard } from '../src/galaxy/ComposerGuard.js';

/*
  Sentry WEB-3/WEB-8 (Android, still on 138d79b6, 2026-11-29): `postprocessing` read
  `getContextAttributes().alpha` on a lost context. Only the galaxy checked the context; the ship
  inspector and the hangar built their composers on any context, and a throw there reached
  window.onerror and the crash floor. The guard is the one check every scene's composer sits behind.
*/
const probe = vi.hoisted(() => ({ lost: false, attributes: null as object | null }));
vi.mock('@react-three/fiber', () => ({
  useThree: (select: (state: unknown) => unknown) => select({ gl: { getContext: () => ({
    isContextLost: () => probe.lost, getContextAttributes: () => probe.attributes }) } }),
}));
vi.mock('../src/lib/playerAnalytics/runtime.js', () => ({ observe: vi.fn() }));
beforeEach(() => { probe.lost = false; probe.attributes = {}; });

const Composer = () => <p>composer</p>;
const Broken = (): never => { throw new TypeError("Cannot read properties of null (reading 'alpha')"); };

it('builds the composer on a live context', () => {
  expect(render(<ComposerGuard><Composer /></ComposerGuard>).queryByText('composer')).not.toBeNull();
});

it('builds nothing on a lost context, including one whose loss event has not arrived', () => {
  probe.lost = true;
  expect(render(<ComposerGuard><Composer /></ComposerGuard>).queryByText('composer')).toBeNull();
  probe.lost = false; probe.attributes = null;
  expect(render(<ComposerGuard><Composer /></ComposerGuard>).queryByText('composer')).toBeNull();
});

it('keeps a composer failure inside the guard: the scene draws on without its effects', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const view = render(<div><p>scene</p><ComposerGuard><Broken /></ComposerGuard></div>);
  expect(view.queryByText('scene')).not.toBeNull();
});
