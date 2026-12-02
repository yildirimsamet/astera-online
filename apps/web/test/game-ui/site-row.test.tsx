import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SiteRow } from '../../src/game-ui/index.js';

/** A building in a list: its picture, what it is, its clock or its price; a press goes to it, an action stands beside it. */
afterEach(cleanup);
describe('SiteRow', () => {
  it('one press goes to the building; the action beside it is its own press', () => {
    const go = vi.fn();
    const act = vi.fn();
    render(<SiteRow art="/a.webp" title="Tabya Kulesi" sub="Seviye 4 → 5" progress={0.5} time="12 dk" onPress={go} action={<button type="button" onClick={act}>Bitir</button>} />);
    fireEvent.click(screen.getByRole('button', { name: /Tabya Kulesi/ }));
    expect(go).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Bitir' }));
    expect(act).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('reads its clock aloud; several of the same thing are counted on the picture', () => {
    render(<SiteRow art="/a.webp" title="Rafineri" sub="Seviye 3 → 4" count={5} progress={0.25} time="3 dk" onPress={() => undefined} />);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('25');
    expect(screen.getByText('×5')).toBeTruthy();
  });

  it('a suggestion has no bar', () => {
    render(<SiteRow art="/a.webp" title="Rafineri" sub="Seviye 3 → 4" onPress={() => undefined} />);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});
