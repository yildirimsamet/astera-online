import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.jsx';
import { useEventStream } from '../src/session/useEventStream.js';
import { useLiveAlerts } from '../src/session/useLiveAlerts.js';
import { withQueries } from './v1Server.js';

vi.mock('../src/session/useSession.js', () => ({ useSession: () => ({
  session: { phase: 'ready', me: { displayName: 'Commander', isAdmin: false, latestResult: null } },
  rollover: vi.fn(), signOut: vi.fn(),
}) }));
vi.mock('../src/starter/ArrivalHost.js', () => ({ ArrivalHost: () => null }));
vi.mock('../src/starter/NewcomerScenarioHost.js', () => ({ NewcomerScenarioLock: () => null }));
vi.mock('../src/session/useEventStream.js', () => ({ useEventStream: vi.fn() }));
vi.mock('../src/session/useLiveAlerts.js', () => ({ useLiveAlerts: vi.fn() }));
vi.mock('../src/lib/music.js', () => ({ useOpeningQuiet: () => undefined, openingOver: () => undefined, useAmbientMusic: vi.fn() }));
// The arena door asks the API for a token only when the playtest build flag is on.
vi.mock('../src/api/context.js', async () => {
  const { ApiError } = await import('../src/api/client.js');
  // A v1 server answers the app's v2 probe with 404, which keeps the v1 game (notebook 4.3).
  return { useApi: () => ({ authCapabilities: () => Promise.resolve({ starterGalaxy: false }), v2Base: () => Promise.reject(new ApiError('NOT_FOUND', 'Not found', 404)) }) };
});
vi.mock('../src/shell/LocalAlertSync.js', () => ({ LocalAlertSync: () => null }));
vi.mock('../src/shell/PushOpenRoute.js', () => ({ PushOpenRoute: () => null }));
vi.mock('../src/api/world.js', () => ({ WorldProvider: ({ children }: { children: ReactNode }) => children }));
// The v2 shell draws the galaxy through its render prop; its HUD reads the API, which
// this boundary test has no use for (the old header and strip were stubbed the same way).
vi.mock('../src/v2/shell/GameShell.js', () => ({
  GameShell: ({ galaxy }: { galaxy: (shell: { homeRequest: number; worldsRequest: number; onPanel: () => void }) => ReactNode }) =>
    galaxy({ homeRequest: 0, worldsRequest: 0, onPanel: () => undefined }),
}));
vi.mock('../src/screens/GalaxyView.jsx', () => ({ GalaxyView: ({ onReplayAcademy }: { onReplayAcademy: () => void }) =>
  <button onClick={onReplayAcademy}>Replay Academy</button> }));
vi.mock('../src/onboarding/flightSchool/FlightSchool.js', () => ({ FlightSchool: ({ onLeave }: { onLeave: () => void }) =>
  <button onClick={onLeave}>Leave Academy</button> }));

describe('the replay boundary', () => {
  it('suspends the real stream and alerts while practising and reconnects on return', async () => {
    render(withQueries(<App />));
    expect(vi.mocked(useEventStream).mock.lastCall?.[0]).toBe(true);
    fireEvent.click(await screen.findByRole('button', { name: 'Replay Academy' }));
    expect(vi.mocked(useEventStream).mock.lastCall?.[0]).toBe(false);
    expect(vi.mocked(useLiveAlerts).mock.lastCall?.[0]).toBe(false);
    fireEvent.click(await screen.findByRole('button', { name: 'Leave Academy' }));
    await screen.findByRole('button', { name: 'Replay Academy' });
    expect(vi.mocked(useEventStream).mock.lastCall?.[0]).toBe(true);
    expect(vi.mocked(useLiveAlerts).mock.lastCall?.[0]).toBe(true);
  });
});
