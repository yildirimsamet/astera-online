import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { useBaseFocus } from '../src/v2base/useBaseFocus.js';

/**
 * A page over the base can point at something in the galaxy ("show it"): the galaxy is where it is, so the base is left
 * for it. Coming to the base puts the galaxy's old selection away, so the next pick is always a new one (K5).
 */
const game = (onBase: boolean): BaseGame => ({ raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() });

describe('the galaxy’s selection and the base', () => {
  const at = (value: BaseGame | null, focus: string | null, close: () => void) => {
    let current = value;
    const wrapper = ({ children }: { children: ReactNode }) => <BaseGameContext.Provider value={current}>{children}</BaseGameContext.Provider>;
    const hook = renderHook(({ f }: { f: string | null }) => { useBaseFocus(f, close); }, { wrapper, initialProps: { f: focus } });
    return { go: (next: BaseGame | null, f: string | null) => { current = next; hook.rerender({ f }); } };
  };

  it('something picked while on the base leaves the base', () => {
    const base = game(true);
    const { go } = at(base, null, vi.fn());
    expect(base.toGalaxy).not.toHaveBeenCalled();
    go(base, 'planet:p2');
    expect(base.toGalaxy).toHaveBeenCalledTimes(1);
  });

  it('coming to the base puts the old selection away, and does not bounce off it', () => {
    const close = vi.fn();
    const { go } = at(game(false), 'planet:p2', close);
    const base = game(true);
    go(base, 'planet:p2');
    expect(close).toHaveBeenCalledTimes(1);
    expect(base.toGalaxy).not.toHaveBeenCalled();
    go(base, null);
    expect(base.toGalaxy).not.toHaveBeenCalled();
  });

  it('a pick on the galaxy, or on a v1 server, is nobody’s business', () => {
    const galaxy = game(false);
    const { go } = at(galaxy, null, vi.fn());
    go(galaxy, 'planet:p2');
    expect(galaxy.toGalaxy).not.toHaveBeenCalled();
    const close = vi.fn();
    const old = at(null, null, close);
    old.go(null, 'planet:p2');
    expect(close).not.toHaveBeenCalled();
  });
});
