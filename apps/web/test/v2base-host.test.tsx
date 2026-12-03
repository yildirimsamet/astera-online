import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RaidView } from '../src/api/v2Schemas.js';
import { galaxyCover } from '../src/lib/galaxyCover.js';
import { useBaseGame } from '../src/v2base/baseGame.js';

const api = vi.hoisted(() => ({ v2Raids: vi.fn(), v2RaidLog: vi.fn() }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => () => undefined }));
vi.mock('../src/v2base/V2Shell.js', () => ({ V2Shell: ({ shown, onGalaxy }: { shown: boolean; onGalaxy: () => void }) => <button type="button" data-shown={shown} onClick={onGalaxy}>base screen</button> }));
vi.mock('../src/v2base/LiveRaidScreen.js', () => ({ LiveRaidScreen: ({ raid, onDone }: { raid: RaidView; onDone: () => void }) => <button type="button" onClick={onDone}>{`battle ${raid.id}`}</button> }));
vi.mock('../src/v2base/ReplayScreen.js', () => ({ ReplayScreen: ({ raidId }: { raidId: string }) => <div>{`replay ${raidId}`}</div> }));
const { BaseGameHost } = await import('../src/v2base/BaseGame.js');

/**
 * THE BASE OVER THE GALAXY (owner 2026-12-03: "evren → galaksi → üs", the base is a third screen). The galaxy stays
 * mounted under it, not drawn and not reachable; a battle covers both, and ends back where the commander stood.
 */
const raid: RaidView = { id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'ORBIT_READY', planetId: 'p1', opponent: 'Vega', arrivesAt: '2026-12-03T12:00:00.000Z',
  orbitExpiresAt: '2026-12-03T12:05:00.000Z', busy: false, aborted: null, result: null, fleet: [] };

function Galaxy() {
  const game = useBaseGame();
  return (
    <div>
      <p>{`galaxy ${String(game?.raids.length ?? 'old')}`}</p>
      <button type="button" onClick={() => { game?.attack(raid); }}>attack</button>
      <button type="button" onClick={() => { game?.watch('r9'); }}>watch</button>
      <button type="button" onClick={() => { game?.openBase(); }}>to base</button>
    </div>
  );
}
const host = (open: boolean, over: { onOpen?: () => void; onClose?: () => void; warm?: boolean; client?: QueryClient } = {}) => (
  <QueryClientProvider client={over.client ?? new QueryClient()}>
    <BaseGameHost open={open} warm={over.warm ?? false} onOpen={over.onOpen ?? (() => undefined)} onClose={over.onClose ?? (() => undefined)}><Galaxy /></BaseGameHost>
  </QueryClientProvider>
);

describe('v2 base over the galaxy', () => {
  beforeEach(() => { api.v2Raids.mockResolvedValue([raid]); });
  afterEach(() => { cleanup(); });

  it('a v1 server has no base game', () => {
    render(<Galaxy />);
    expect(screen.getByText('galaxy old')).toBeTruthy();
  });

  it('shows the galaxy, with the raids it must tell of, and draws it while the base is closed', async () => {
    render(host(false));
    await screen.findByText('galaxy 1');
    expect(galaxyCover()).toBeNull();
    expect(screen.queryByText('base screen')).toBeNull();
  });

  it('the base opens over the galaxy, which stays mounted, undrawn and out of reach', async () => {
    const onClose = vi.fn();
    render(host(true, { onClose }));
    const base = await screen.findByText('base screen');
    expect(galaxyCover()).toBe('whole');
    expect(screen.getByText(/^galaxy/).closest('[data-covered]')).not.toBeNull();
    act(() => { base.click(); });
    expect(onClose).toHaveBeenCalled();
  });

  it('once the galaxy is drawn the base is made ready behind it, not shown (H4)', async () => {
    const client = new QueryClient();
    const view = render(host(false, { client }));
    await screen.findByText('galaxy 1');
    expect(screen.queryByText('base screen')).toBeNull();
    view.rerender(host(false, { client, warm: true }));
    const base = await screen.findByText('base screen', {}, { timeout: 4000 });
    expect(base.dataset.shown).toBe('false');
    expect(galaxyCover()).toBeNull();
  });

  it('a base opened once is kept: closing and opening it again rebuilds nothing (H4)', async () => {
    const client = new QueryClient();
    const view = render(host(true, { client }));
    const base = await screen.findByText('base screen');
    expect(base.dataset.shown).toBe('true');
    view.rerender(host(false, { client }));
    expect(screen.getByText('base screen')).toBe(base);
    expect(base.dataset.shown).toBe('false');
    expect(galaxyCover()).toBeNull();
    expect(screen.getByText(/^galaxy/).closest('[data-covered]')).toBeNull();
    view.rerender(host(true, { client }));
    expect(screen.getByText('base screen')).toBe(base);
    expect(base.dataset.shown).toBe('true');
  });

  it('a battle covers both and ends where the commander stood', async () => {
    render(host(false));
    await screen.findByText('galaxy 1');
    act(() => { screen.getByText('attack').click(); });
    const battle = await screen.findByText('battle r1');
    expect(galaxyCover()).toBe('whole');
    act(() => { battle.click(); });
    await waitFor(() => { expect(screen.queryByText('battle r1')).toBeNull(); });
    expect(galaxyCover()).toBeNull();
  });

  it('a replay opens over the base too', async () => {
    const onOpen = vi.fn();
    render(host(true, { onOpen }));
    await screen.findByText('base screen');
    act(() => { screen.getByText('watch').click(); });
    await screen.findByText('replay r9');
    expect(screen.queryByText('base screen')).toBeNull();
    act(() => { screen.getByText('to base').click(); });
    expect(onOpen).toHaveBeenCalled();
  });
});
