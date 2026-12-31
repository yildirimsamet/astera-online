import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GameTabs } from '../../src/game-ui/index.js';

/** THE RAIL (owner 2026-12-31): a page's rooms as the shop's painted rail, still tabs to a reader and to the arrows. */
describe('tabs as a painted rail', () => {
  const rail = (onChange = vi.fn()) => {
    render(<GameTabs rail label="Rooms" value="today" onChange={onChange}
      tabs={[{ id: 'today', label: 'Today', art: <img src="/today.webp" alt="" /> }, { id: 'goals', label: 'Goals', art: <img src="/goals.webp" alt="" />, badge: 3 }]} />);
    return onChange;
  };
  it('wears the shop\'s rail, a painting over each name and what waits on its corner', () => {
    rail();
    expect(screen.getByRole('tablist', { name: 'Rooms' })).toHaveClass('gk-shoprail');
    const goals = screen.getByRole('tab', { name: /^Goals/ });
    expect(goals).toHaveClass('gk-shoprail__place');
    expect(goals.querySelector('img')).toHaveAttribute('src', '/goals.webp');
    expect(goals).toHaveTextContent('3');
  });
  it('changes with a press and with the arrows', () => {
    const onChange = rail();
    fireEvent.click(screen.getByRole('tab', { name: /^Goals/ }));
    fireEvent.keyDown(screen.getByRole('tab', { name: /^Today/ }), { key: 'ArrowRight' });
    expect(onChange.mock.calls).toEqual([['goals'], ['goals']]);
  });
});
