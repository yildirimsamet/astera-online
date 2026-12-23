import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useTellUncovered } from '../src/lib/tellUncovered.js';

/** Signed out and in again without a reload, the next opening screen covers the game anew (review 2026-12-23). */
it('says when the opening screen is gone, and takes it back when the view goes away', () => {
  const said: boolean[] = [];
  const tell = (uncovered: boolean) => { said.push(uncovered); };
  const view = renderHook(({ covered }) => { useTellUncovered(covered, tell); }, { initialProps: { covered: true } });
  expect(said).toEqual([false]);
  view.rerender({ covered: false });
  expect(said.at(-1)).toBe(true);
  view.unmount();
  expect(said.at(-1)).toBe(false);
});
