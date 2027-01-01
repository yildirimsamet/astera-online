import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { settleDoc, starterBase } from '@astera/rules/base2d';
import { BuilderSheet } from '../src/v2base/BuilderSheet.js';
import { withStarterCollectors } from './starterCollectors';

/** THE DRONE LIST: what could be raised next is lit only while a drone is free to raise it (owner 2027-01-01). */
const T0 = Date.UTC(2027, 0, 1);
afterEach(cleanup);

describe('the drone list', () => {
  const lit = (idle: number): number => {
    const start = withStarterCollectors(starterBase(T0));
    const doc = settleDoc({ ...start, econ: { ...start.econ, resources: { ALLOY: 1e6, CRYSTAL: 1e6, DEUTERIUM: 1e6 }, buildings: start.econ.buildings.map((b) => (b.id === 'cc' ? { ...b, level: 3 } : b)) } }, T0);
    const { container } = render(<BuilderSheet doc={doc} now={T0} idle={idle} held={{ alloy: 1e6, crystal: 1e6, deuterium: 1e6, gem: 0 }} gems={0} onCommand={() => undefined} onGo={() => undefined} onClose={() => undefined} />);
    expect(container.ownerDocument.querySelectorAll('.gk-srow').length).toBeGreaterThan(0);
    const n = container.ownerDocument.querySelectorAll('.gk-srow:not([data-dim])').length;
    cleanup();
    return n;
  };
  it('lights what the stores can pay while a drone is free, and nothing while none is', () => {
    expect(lit(1)).toBeGreaterThan(0);
    expect(lit(0)).toBe(0);
  });
});
