import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ThreadFocus } from '../src/galaxy/FocusPanel.js';
import { countdown } from '../src/lib/time.js';

/**
 * YOUR FLEET OVER A BASE, FROM THE GALAXY (v2 G5, notebook §11): the orbit's minutes, the attack, and the way home
 * without a loss. The flight's own clock is spent.
 */
const props = { open: true, onToggle: vi.fn(), onClose: vi.fn() };
const flight = { id: 'm1', kind: 'fleet' as const, targetName: 'Halcyon-458', leg: 'outbound' as const,
  arriveAt: new Date(Date.now() - 60_000), minutesRemaining: 0, fleet: { SWARM: 4 }, overBase: true as const };

describe('a fleet in orbit over a base', () => {
  it('counts the orbit down and opens the attack', async () => {
    const onAttack = vi.fn();
    const endsAt = Date.now() + 240_000;
    render(<ThreadFocus {...props} thread={flight} minutesRemaining={0} orbit={{ phase: 'ORBIT', endsAt, waiting: false, onAttack, onRecall: vi.fn() }} />);
    expect(screen.getAllByText(countdown(endsAt - Date.now())).length).toBeGreaterThan(0);
    expect(screen.getByText('In orbit, awaiting your order')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: /^Attack/ }));
    expect(onAttack).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: /Recall/ })).toBeInTheDocument();
  });

  it('while another commander fights there, it waits: no attack, still free to leave', () => {
    render(<ThreadFocus {...props} thread={flight} minutesRemaining={0} orbit={{ phase: 'ORBIT', endsAt: null, waiting: true, onRecall: vi.fn() }} />);
    expect(screen.getAllByText(/Someone else is attacking/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^Attack/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Recall/ })).toBeInTheDocument();
  });
});
