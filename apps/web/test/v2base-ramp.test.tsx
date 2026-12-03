import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE_INTERCEPTOR } from '@astera/rules/base2d';
import i18n from '../src/i18n/index.js';
import { compact } from '../src/lib/format.js';
import { RampSheet } from '../src/v2base/RampSheet.js';
import { planetView } from './fixtures.js';

/** v2 G7c (owner 2026-12-03). The Interception Ramp's sheet: how many charges stand, and a hold that loads one. */
afterEach(cleanup);
const T0 = Date.UTC(2026, 11, 4);
const RICH = { alloy: 9_000_000, crystal: 9_000_000, deuterium: 90_000 };
const charge = (id: string, status: 'READY' | 'BUILDING', readyAt: Date | null = null) => ({ id, status, readyAt, remainingSeconds: 0 });
const open = (level: number, over: Parameters<typeof planetView>[0] = {}, held = RICH) => {
  const onBuild = vi.fn();
  render(<RampSheet level={level} planet={planetView(over)} held={held} now={T0} pending={false} onBuild={onBuild} onClose={() => undefined} />);
  return onBuild;
};
const button = () => document.querySelector<HTMLButtonElement>('[data-act] button');

describe('the interception ramp’s sheet', () => {
  it('says what a charge does, its price in the base’s own money, and loads one at the end of the hold', () => {
    const onBuild = open(2);
    expect(document.body.textContent).toContain(i18n.t('base2.ramp.effect'));
    expect(screen.getByText(compact(BASE_INTERCEPTOR.cost.alloy))).toBeInTheDocument();
    fireEvent.keyDown(button()!, { key: 'Enter' });
    fireEvent.keyDown(button()!, { key: 'Enter' });
    expect(onBuild).toHaveBeenCalledTimes(1);
  });

  it('shows the charges ready and the one loading with its time', () => {
    open(3, { interceptors: [charge('a', 'READY'), charge('b', 'BUILDING', new Date(T0 + 1_800_000))] });
    expect(document.body.textContent).toContain('30m');
    expect(button()).not.toBeNull();
  });

  it('a full ramp cannot be loaded: it names the level that holds more, and the top one nothing', () => {
    open(1, { interceptors: [charge('a', 'READY')] });
    expect(button()).toBeNull();
    expect(document.body.textContent).toContain(i18n.t('base2.ramp.more', { level: 2, count: 2 }));
    cleanup();
    open(4, { interceptors: ['a', 'b', 'c', 'd'].map((id) => charge(id, 'READY')) });
    expect(button()).toBeNull();
    expect(document.body.textContent).not.toContain(i18n.t('base2.ramp.more', { level: 5, count: 5 }));
  });

  it('a price out of reach says so', () => {
    open(1, {}, { alloy: 10, crystal: 10, deuterium: 0 });
    expect(button()).toBeDisabled();
  });
});
