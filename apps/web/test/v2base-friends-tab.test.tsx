import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REFERRAL } from '@astera/rules';
import { ApiError } from '../src/api/client.js';
import { keys } from '../src/api/keys.js';
import type { InviteLine, Referrals } from '../src/api/referralSchemas.js';
import i18n from '../src/i18n/index.js';

const CODE = 'KH7PQ2XM';
const api = {
  authCapabilities: vi.fn(), referrals: vi.fn(), openInviteCode: vi.fn(), acceptInvite: vi.fn(), claimInvite: vi.fn(), security: vi.fn(),
};
const toast = vi.fn();
const shareInvite = vi.fn();
const copyText = vi.fn();
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/ui/Toast.js', async (original) => ({ ...(await original<object>()), useToast: () => toast }));
vi.mock('../src/platform/invites.js', () => ({ shareInvite }));
/** Drawing is not tested here: whether the ring's live model is asked for is. */
vi.mock('../src/screens/CosmeticPreview.js', () => ({ CosmeticPreview: ({ id }: { id: string }) => <div data-testid="live-skin">{id}</div> }));
vi.mock('../src/lib/clipboard.js', () => ({ copyText }));
const { FriendsTab } = await import('../src/v2base/invites/FriendsTab.js');

const line = (over: Partial<InviteLine> & { id: string }): InviteLine => ({ name: 'Ada', mail: false, level: 1, state: 'STEPS', tier: null, ...over });
const view = (over: Partial<Referrals> = {}): Referrals => ({ code: CODE, taken: 0, claimable: 0, canAccept: false, friends: [], invite: null, ...over });
const show = (first: Referrals, onClaimed = vi.fn()) => {
  api.referrals.mockResolvedValue(first);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><FriendsTab live onClaimed={onClaimed} /></QueryClientProvider>);
  return { client, onClaimed };
};
const row = async (name: string) => (await screen.findByText(name)).closest('li')!;

beforeEach(async () => {
  await i18n.changeLanguage('en');
  for (const call of Object.values(api)) call.mockReset();
  api.authCapabilities.mockResolvedValue({ engineMode: 'v2', referrals: true });
  api.security.mockResolvedValue({ enabled: true, email: null, maskedEmail: null, loginMethod: 'username', pending: null, canKeepSession: true });
  toast.mockReset();
  shareInvite.mockReset().mockResolvedValue('shared');
  copyText.mockReset().mockResolvedValue(true);
});
afterEach(() => { cleanup(); });

describe('the Friends tab (owner 2026-12-23)', () => {
  it('shows what each of the three friends pays, the ring on the third, and which are taken', async () => {
    show(view({ taken: 1 }));
    const ladder = await screen.findByRole('list', { name: 'Rewards for friends' });
    const steps = within(ladder).getAllByRole('listitem');
    expect(steps.map((step) => step.getAttribute('data-state'))).toEqual(['opened', 'next', 'locked']);
    REFERRAL.tiers.forEach((tier, index) => { expect(within(steps[index]!).getByLabelText(`${String(tier.gems)} Gems`)).toBeInTheDocument(); });
    expect(within(steps[0]!).getByRole('img', { name: 'Taken' })).toBeInTheDocument();
    expect(within(steps[2]!).getByText('Envoy Ring')).toBeInTheDocument();
    expect(within(ladder).queryByRole('button')).toBeNull();
  });

  it('stands the ring live on its stage, with where it shows and how many friends are left to it', async () => {
    const said = async (over: Partial<Referrals>) => {
      const r = show(view(over));
      const stage = await screen.findByTestId('invite-stage');
      expect(stage).toHaveTextContent('Envoy Ring');
      const text = stage.textContent;
      cleanup();
      r.client.clear();
      return text;
    };
    expect(await said({})).toContain('Shows around all your planets');
    expect(await said({})).toContain('3 friends to go');
    expect(await said({ taken: 2 })).toContain('1 friend to go');
    expect(await said({ taken: 1, claimable: 1, friends: [line({ id: 'a', state: 'READY' })] })).toContain('1 friend to go');
    expect(await said({ taken: 2, claimable: 1, friends: [line({ id: 'a', state: 'READY' })] })).toContain('Reward ready');
    expect(await said({ taken: 3 })).toContain('Yours');
  });

  it('draws the ring live, but never beside the moment a reward is given', async () => {
    const { client } = show(view());
    expect(await screen.findByTestId('live-skin')).toHaveTextContent('ring-envoy');
    cleanup();
    render(<QueryClientProvider client={client}><FriendsTab live={false} onClaimed={vi.fn()} /></QueryClientProvider>);
    await screen.findByTestId('invite-stage');
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByTestId('live-skin')).toBeNull();
  });

  it('takes a waiting reward from its own bay, one at a time however many friends are ready', async () => {
    api.claimInvite.mockResolvedValue({ granted: { gems: 100 }, referrals: view({ taken: 1, claimable: 1, friends: [line({ id: 'a', state: 'CLAIMED', tier: 1 }), line({ id: 'b', name: 'Vega', state: 'READY' })] }) });
    show(view({ claimable: 2, friends: [line({ id: 'a', state: 'READY' }), line({ id: 'b', name: 'Vega', state: 'READY' })] }));
    const ladder = await screen.findByRole('list', { name: 'Rewards for friends' });
    expect(await row('Vega')).toHaveTextContent('Reward ready');
    const first = screen.getAllByRole('button', { name: /^Take/ });
    expect(first).toHaveLength(1);
    expect(ladder).toContainElement(first[0]!);
    fireEvent.click(first[0]!);
    expect(await screen.findByRole('button', { name: 'Take 150 gems' })).toBeEnabled();
    expect(api.claimInvite).toHaveBeenCalledTimes(1);
    expect(api.claimInvite).toHaveBeenCalledWith('a');
  });

  it('makes the code by itself, so the press can open the share sheet at once', async () => {
    api.openInviteCode.mockResolvedValue(view());
    show(view({ code: null }));
    expect(await screen.findByText(CODE)).toBeVisible();
    expect(api.openInviteCode).toHaveBeenCalledTimes(1);
    expect(api.referrals).toHaveBeenCalledWith(expect.stringMatching(/^[0-9a-f-]{36}$/));
    fireEvent.click(screen.getByRole('button', { name: 'Send invite' }));
    expect(shareInvite).toHaveBeenCalledWith(expect.stringContaining('100 gems'), `https://asteraonline.space/i/${CODE}`);
    await act(async () => { await Promise.resolve(); });
    expect(toast).not.toHaveBeenCalled();
  });

  it('says when the link went to the clipboard instead, and gives the code when even that fails', async () => {
    show(view());
    const send = await screen.findByRole('button', { name: 'Send invite' });
    shareInvite.mockResolvedValue('copied');
    fireEvent.click(send);
    await waitFor(() => { expect(toast).toHaveBeenLastCalledWith('Invite link copied.'); });
    copyText.mockResolvedValue(false);
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    await waitFor(() => { expect(toast).toHaveBeenLastCalledWith(`The link was not copied. Give your friend this code: ${CODE}`, 'warn'); });
  });

  it('shows a friend\'s two steps, and one line for every other state', async () => {
    show(view({ taken: 3, friends: [
      line({ id: '1', name: 'Steps', mail: true, level: 2 }), line({ id: '2', name: 'Held', state: 'REVIEW', mail: true, level: 3 }),
      line({ id: '3', name: 'Refused', state: 'REFUSED', mail: true, level: 3 }), line({ id: '4', name: 'Paid', state: 'CLAIMED', tier: 1, mail: true, level: 3 }),
      line({ id: '5', name: 'Fourth', state: 'FULL', mail: true, level: 3 }), line({ id: '6', name: null, state: 'CLAIMED', tier: 2, mail: true, level: 3 }),
    ] }));
    const steps = await row('Steps');
    expect(within(steps).getByText('Email').closest('[data-done]')).not.toBeNull();
    expect(within(steps).getByText('Command Center 2/3').closest('[data-done]')).toBeNull();
    expect(await row('Held')).toHaveTextContent('Invite under review');
    expect(await row('Refused')).toHaveTextContent('This invite was not accepted. You can invite another friend.');
    expect(await row('Paid')).toHaveTextContent('Taken');
    expect(await row('Fourth')).toHaveTextContent('You have taken all 3 rewards');
    expect(await row('Commander who left')).toHaveTextContent('Taken');
    expect(screen.queryByRole('button', { name: /^Take/ })).toBeNull();
  });

  it('pays one press once, with the new state and the base read again', async () => {
    let answer: (value: unknown) => void = () => undefined;
    api.claimInvite.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const { client, onClaimed } = show(view({ claimable: 1, friends: [line({ id: 'f1', state: 'READY', mail: true, level: 3 })] }));
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const take = await screen.findByRole('button', { name: 'Take 100 gems' });
    fireEvent.click(take);
    fireEvent.click(take);
    await waitFor(() => { expect(api.claimInvite).toHaveBeenCalledTimes(1); });
    const after = view({ taken: 1, friends: [line({ id: 'f1', state: 'CLAIMED', tier: 1, mail: true, level: 3 })] });
    act(() => { answer({ granted: { gems: 100 }, referrals: after }); });
    await waitFor(() => { expect(onClaimed).toHaveBeenCalledWith({ gems: 100 }); });
    expect(client.getQueryData(keys.referrals)).toEqual(after);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.v2Base });
    expect(await row('Ada')).toHaveTextContent('Taken');
  });

  it('puts the reward to take over the ones already taken', async () => {
    show(view({ taken: 1, claimable: 1, friends: [line({ id: '1', name: 'Paid', state: 'CLAIMED', tier: 1 }), line({ id: '2', name: 'Vega', state: 'READY' })] }));
    await row('Vega');
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Envoy Ring', 'Vega', 'Paid']);
  });

  it('names the ring on the third reward\'s press', async () => {
    show(view({ taken: 2, claimable: 1, friends: [line({ id: 'f3', state: 'READY', mail: true, level: 3 })] }));
    expect(await screen.findByRole('button', { name: 'Take 250 gems and the ring' })).toBeEnabled();
  });

  it('reads the skins and the galaxy again when the ring is won, so it is there at once', async () => {
    api.claimInvite.mockResolvedValue({ granted: { gems: 250, cosmeticId: 'ring-envoy' }, referrals: view({ taken: 3, friends: [line({ id: 'f3', state: 'CLAIMED', tier: 3 })] }) });
    const { client, onClaimed } = show(view({ taken: 2, claimable: 1, friends: [line({ id: 'f3', state: 'READY', mail: true, level: 3 })] }));
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    fireEvent.click(await screen.findByRole('button', { name: 'Take 250 gems and the ring' }));
    await waitFor(() => { expect(onClaimed).toHaveBeenCalledWith({ gems: 250, cosmeticId: 'ring-envoy' }); });
    for (const queryKey of [keys.v2Base, keys.skins, keys.galaxy]) expect(invalidate).toHaveBeenCalledWith({ queryKey });
  });

  it('says a refused press in the game\'s own words and reads the state again', async () => {
    api.claimInvite.mockRejectedValue(new ApiError('INVITE_CLAIMED', 'x', 409));
    show(view({ claimable: 1, friends: [line({ id: 'f1', state: 'READY', mail: true, level: 3 })] }));
    fireEvent.click(await screen.findByRole('button', { name: 'Take 100 gems' }));
    await waitFor(() => { expect(toast).toHaveBeenCalledWith('This reward has already been taken.', 'error'); });
    await waitFor(() => { expect(api.referrals).toHaveBeenCalledTimes(2); });
  });

  it('gives an empty list its next step', async () => {
    show(view());
    expect(await screen.findByText('Friends who come by your link appear here.')).toBeVisible();
  });
});

describe('the invite a commander came by', () => {
  it('stands first with the two steps, and the way to the email', async () => {
    show(view({ invite: line({ id: 'm', name: 'KayaReis', level: 2 }) }));
    const card = await screen.findByRole('region', { name: 'KayaReis invited you' });
    expect(card).toHaveTextContent('Verify your email and reach Command Center level 3. You get 100 gems.');
    expect(within(card).getByText('Command Center 2/3')).toBeVisible();
    expect(await within(card).findByRole('button', { name: /email/i })).toBeVisible();
  });

  it('pays the friend\'s own 100 gems', async () => {
    api.claimInvite.mockResolvedValue({ granted: { gems: 100 }, referrals: view({ invite: line({ id: 'm', name: 'KayaReis', state: 'CLAIMED', mail: true, level: 3 }) }) });
    const { onClaimed } = show(view({ claimable: 1, invite: line({ id: 'm', name: 'KayaReis', state: 'READY', mail: true, level: 3 }) }));
    fireEvent.click(await screen.findByRole('button', { name: 'Take 100 gems' }));
    await waitFor(() => { expect(onClaimed).toHaveBeenCalledWith({ gems: 100 }); });
    expect(api.claimInvite).toHaveBeenCalledWith('m');
    await waitFor(() => { expect(screen.queryByRole('region', { name: 'KayaReis invited you' })).toBeNull(); });
  });

  it.each([['REVIEW', 'Invite under review'], ['REFUSED', 'This invite was not accepted.']] as const)('says only the state when it is %s', async (state, said) => {
    show(view({ invite: line({ id: 'm', name: null, state, mail: true, level: 3 }) }));
    expect(await screen.findByRole('region', { name: 'A friend invited you' })).toHaveTextContent(said);
  });

  it('takes a typed code while the account is new, and says why one is refused', async () => {
    api.acceptInvite.mockRejectedValueOnce(new ApiError('INVITE_CODE_UNKNOWN', 'x', 404))
      .mockResolvedValue(view({ invite: line({ id: 'm', name: 'KayaReis' }) }));
    show(view({ canAccept: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Have an invite code?' }));
    const field = screen.getByLabelText('Invite code');
    const use = screen.getByRole('button', { name: 'Use this code' });
    expect(use).toBeDisabled();
    fireEvent.change(field, { target: { value: 'zzzz2222' } });
    fireEvent.click(use);
    await waitFor(() => { expect(toast).toHaveBeenCalledWith('No commander has this invite code. Check it with your friend.', 'error'); });
    fireEvent.change(field, { target: { value: CODE.toLowerCase() } });
    fireEvent.click(use);
    expect(await screen.findByRole('region', { name: 'KayaReis invited you' })).toBeVisible();
    expect(api.acceptInvite).toHaveBeenLastCalledWith(CODE, expect.stringMatching(/^[0-9a-f-]{36}$/));
  });
});

describe('while it is not there', () => {
  /** Owner 2026-12-24: the card of the friend who invited you pushed the press under the screen. */
  it('keeps "Send invite" in reach while the tab scrolls', async () => {
    show(view());
    const send = await screen.findByRole('button', { name: i18n.t('invite.send') });
    expect(send.closest('.gk-invite__send')).not.toBeNull();
    const css = readFileSync(resolve(import.meta.dirname, '../src/v2base/invites/invites.css'), 'utf8');
    expect(css).toMatch(/\.gk-invite__send \{[^}]*position: sticky;[^}]*bottom: /u);
  });

  it('offers another try when the list cannot be read', async () => {
    api.referrals.mockRejectedValue(new TypeError('Failed to fetch'));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><FriendsTab live onClaimed={vi.fn()} /></QueryClientProvider>);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeVisible();
    expect(api.openInviteCode).not.toHaveBeenCalled();
  });
});
