import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { V2SandboxStep } from '../src/api/client.js';
import i18n from '../src/i18n/index.js';

const authCapabilities = vi.fn();
vi.mock('../src/api/context.js', () => ({ useApi: () => ({ authCapabilities }) }));
vi.mock('../src/onboarding/flightSchool/FlightSchool.js', () => ({
  FlightSchool: () => <div data-testid="v1-flight-school">v1 school</div>,
}));
vi.mock('../src/onboarding/prologue/Prologue.js', () => ({
  Prologue: () => <div data-testid="v1-prologue">v1 prologue</div>,
}));
vi.mock('../src/v2base/V2SandboxDoor.js', () => ({
  V2SandboxDoor: ({
    onClaim,
    onLogin,
  }: {
    onClaim: (u: string, p: string, c: undefined, pol: undefined, cmds: readonly V2SandboxStep[]) => Promise<void>;
    onLogin: (u: string, p: string) => Promise<void>;
  }) => (
    <div data-testid="v2-sandbox-door">
      <button type="button" onClick={() => { void onClaim('OrionV2', 'StrongPass123!', undefined, undefined, [{ elapsedMs: 1000, cmd: { kind: 'PLACE', type: 'BASTION', x: 10, y: 10 } }]); }}>
        claim-sandbox
      </button>
      <button type="button" onClick={() => { void onLogin('ReturningCmdr', 'StrongPass123!'); }}>
        login-sandbox
      </button>
    </div>
  ),
}));

const { TrainingDoor } = await import('../src/onboarding/TrainingDoor.js');

beforeEach(async () => {
  await i18n.changeLanguage('en');
  authCapabilities.mockReset();
});
afterEach(() => { cleanup(); });

describe('TrainingDoor in v2 mode', () => {
  /** Owner 2026-12-22, D13-1: a first visitor saw the logo go away and three seconds of black screen in its place. */
  it('keeps the logo and the loading bar up while it asks the server and fetches the base', () => {
    authCapabilities.mockReturnValue(new Promise(() => undefined));
    render(<TrainingDoor onClaim={vi.fn()} onLogin={vi.fn()} onSignIn={vi.fn()} onLeave={() => undefined} />);
    expect(screen.getByRole('heading', { name: 'Astera Online' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('opens the playable 3D V2SandboxDoor instead of v1 FlightSchool/Prologue and forwards recorded v2Commands on claim', async () => {
    authCapabilities.mockResolvedValue({ engineMode: 'v2', starterGalaxy: false });
    const onClaim = vi.fn().mockResolvedValue(undefined);
    const onLogin = vi.fn().mockResolvedValue(undefined);
    const onSignIn = vi.fn();
    render(<TrainingDoor onClaim={onClaim} onLogin={onLogin} onSignIn={onSignIn} onLeave={() => undefined} />);

    expect(await screen.findByTestId('v2-sandbox-door')).toBeInTheDocument();
    expect(screen.queryByTestId('v1-flight-school')).toBeNull();
    expect(screen.queryByTestId('v1-prologue')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'claim-sandbox' }));
    expect(onClaim).toHaveBeenCalledTimes(1);
    expect(onClaim.mock.calls[0]?.[0]).toBe('OrionV2');
    expect(onClaim.mock.calls[0]?.[6]).toEqual([{ elapsedMs: 1000, cmd: { kind: 'PLACE', type: 'BASTION', x: 10, y: 10 } }]);

    await userEvent.click(screen.getByRole('button', { name: 'login-sandbox' }));
    expect(onLogin).toHaveBeenCalledWith('ReturningCmdr', 'StrongPass123!');
  });
});
