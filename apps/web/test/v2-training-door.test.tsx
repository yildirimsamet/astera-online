import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../src/i18n/index.js';

const authCapabilities = vi.fn();
vi.mock('../src/api/context.js', () => ({ useApi: () => ({ authCapabilities }) }));
vi.mock('../src/onboarding/flightSchool/FlightSchool.js', () => ({
  FlightSchool: () => <div data-testid="v1-flight-school">v1 school</div>,
}));
vi.mock('../src/onboarding/prologue/Prologue.js', () => ({
  Prologue: () => <div data-testid="v1-prologue">v1 prologue</div>,
}));

const { TrainingDoor } = await import('../src/onboarding/TrainingDoor.js');

beforeEach(async () => {
  await i18n.changeLanguage('en');
  authCapabilities.mockReset();
});
afterEach(() => { cleanup(); });

describe('TrainingDoor in v2 mode', () => {
  it('opens ClaimDialog directly instead of v1 FlightSchool or Prologue when server reports engineMode: v2', async () => {
    authCapabilities.mockResolvedValue({ engineMode: 'v2', starterGalaxy: false });
    const onClaim = vi.fn().mockResolvedValue(undefined);
    const onSignIn = vi.fn();
    render(<TrainingDoor onClaim={onClaim} onSignIn={onSignIn} onLeave={() => undefined} />);

    expect(await screen.findByTestId('v2-claim-door')).toBeInTheDocument();
    expect(screen.queryByTestId('v1-flight-school')).toBeNull();
    expect(screen.queryByTestId('v1-prologue')).toBeNull();

    // Two-step ClaimDialog: name -> password -> submit calls onClaim with empty v1 intents
    await userEvent.type(screen.getByLabelText(i18n.t('onboarding.claim.nameLabel')), 'OrionV2');
    await userEvent.click(screen.getByRole('button', { name: i18n.t('onboarding.claim.next') }));
    await userEvent.type(screen.getByLabelText(i18n.t('onboarding.claim.passwordLabel')), 'StrongPass123!');
    await userEvent.click(screen.getByRole('button', { name: i18n.t('onboarding.claim.submit') }));

    expect(onClaim).toHaveBeenCalledTimes(1);
    expect(onClaim.mock.calls[0]?.slice(0, 3)).toEqual(['OrionV2', 'StrongPass123!', []]);
  });
});
