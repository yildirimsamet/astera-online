import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { RaidView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { countdown } from '../src/lib/time.js';
import { ContextSlot, type ContextSlotProps } from '../src/v2/hud/ContextSlot.js';
import { OrbitCall, OrbitPill, orbitCall } from '../src/v2base/OrbitCall.js';

/**
 * H1 (owner 2026-12-03): a fleet waiting over its target is called on the GALAXY: a card at its foot that starts the
 * battle in one press, above every other card; folded it stays a strip, and behind a selection a chip.
 */
const T0 = Date.UTC(2026, 11, 3, 12);
const iso = (ms: number) => new Date(ms).toISOString();
const raid = (over: Partial<RaidView> = {}): RaidView => ({ id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'ORBIT_READY', planetId: 'p1', opponent: 'Vega',
  arrivesAt: iso(T0), orbitExpiresAt: iso(T0 + 300_000), busy: false, aborted: null, result: null, ...over });
const slot = (over: Partial<ContextSlotProps>) => (
  <ContextSlot now={T0} selected={false} threats={[]} contacts={[]} events={[]} suggestion={null} onPrepare={vi.fn()} onLook={vi.fn()}
    onShowEvent={vi.fn()} onAct={vi.fn()} onClearSelection={vi.fn()} dismissed={new Set()} onDismiss={vi.fn()} {...over} />
);
/** One action, one name: the base's strip, the fleet's card and this call all say it (owner 2026-12-23). */
const attackName = i18n.t('base2.live.attack');

describe('the fleet over its target, on the galaxy', () => {
  it('calls the raid that must be fought first, and none that is over or not the commander’s', () => {
    const late = raid({ id: 'r2', orbitExpiresAt: iso(T0 + 400_000) });
    expect(orbitCall([late, raid()])?.id).toBe('r1');
    expect(orbitCall([raid({ role: 'DEFENDER' }), raid({ status: 'RESOLVED' }), raid({ status: 'ACTIVE' })])).toBeNull();
  });

  it('starts the battle in one press, with the time left', async () => {
    const onAttack = vi.fn();
    render(<OrbitCall raid={raid()} world="Thistle" now={T0 + 60_000} onAttack={onAttack} onLook={vi.fn()} />);
    expect(screen.getByText(countdown(240_000))).toBeInTheDocument();
    expect(screen.getByText('Thistle · Vega')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: attackName }));
    expect(onAttack).toHaveBeenCalledTimes(1);
  });

  it('is red and short: the attack sits on the title\'s row, not on a row of its own (owner 2026-12-18)', () => {
    const { container } = render(<OrbitCall raid={raid()} world="Thistle" now={T0} onAttack={vi.fn()} onLook={vi.fn()} />);
    const card = container.querySelector('.gk-ccard')!;
    expect(card).toHaveAttribute('data-tone', 'hostile');
    expect(card).toHaveAttribute('data-inline');
    expect(screen.getByRole('button', { name: attackName })).not.toHaveClass('gk-btn--wide');
  });

  it('folded, it stays a strip that opens it again: the call is never lost', async () => {
    render(<OrbitCall raid={raid()} now={T0} onAttack={vi.fn()} onLook={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: i18n.t('slot.dismiss') }));
    expect(screen.queryByRole('button', { name: attackName })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: i18n.t('directives.show') }));
    expect(screen.getByRole('button', { name: attackName })).toBeInTheDocument();
  });

  it('while another commander fights there it says so, and has no attack', () => {
    render(<OrbitCall raid={raid({ busy: true })} now={T0} onAttack={vi.fn()} onLook={vi.fn()} />);
    expect(screen.getByText(i18n.t('base2.raid.waiting'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: attackName })).toBeNull();
  });

  it('takes the foot of the galaxy before any other card', () => {
    render(slot({ orbit: { card: <p>call</p>, pill: <p>chip</p> }, onboarding: <p>lesson</p> }));
    expect(screen.getByText('call')).toBeInTheDocument();
    expect(screen.queryByText('lesson')).toBeNull();
    expect(screen.queryByText('chip')).toBeNull();
  });

  it('behind a selection it waits as a chip that brings the battle', async () => {
    const onAttack = vi.fn();
    render(slot({ selected: true, orbit: { card: <p>call</p>, pill: <OrbitPill raid={raid()} now={T0} onPress={onAttack} /> } }));
    expect(screen.queryByText('call')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: new RegExp(attackName) }));
    expect(onAttack).toHaveBeenCalledTimes(1);
  });
});
