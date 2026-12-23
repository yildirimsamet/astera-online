import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/api/client.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { keys } from '../src/api/keys.js';
import i18n from '../src/i18n/index.js';
import { keepInvite, pendingInvite } from '../src/lib/invite.js';
import { forgetCommander, rememberCommander } from '../src/lib/returning.js';

const CODE = 'KH7PQ2XM';
const authCapabilities = vi.fn();
const inviteFrom = vi.fn();
const acceptInvite = vi.fn();
const api = { authCapabilities, inviteFrom, acceptInvite };
const toast = vi.fn();
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => toast }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
const { InviteNote } = await import('../src/v2base/invites/InviteNote.js');
const { InviteRedeem } = await import('../src/v2base/invites/InviteRedeem.js');
const { InviteArrival } = await import('../src/v2base/invites/InviteArrival.js');

const unknown = () => Promise.reject(new ApiError('INVITE_CODE_UNKNOWN', 'x', 404));
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(async () => {
  localStorage.clear();
  await i18n.changeLanguage('en');
  authCapabilities.mockReset().mockResolvedValue({ engineMode: 'v2', referrals: true });
  acceptInvite.mockReset().mockResolvedValue({ friends: [] });
  toast.mockReset();
  inviteFrom.mockReset().mockResolvedValue({ name: 'KayaReis' });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('the invite on the sign-up screen (owner 2026-12-23)', () => {
  it('says who called the visitor, and what the two steps give', async () => {
    keepInvite(CODE);
    render(<InviteNote />);
    expect(await screen.findByText('KayaReis invited you')).toBeVisible();
    expect(screen.getByRole('note')).toHaveTextContent('Verify your email and reach Command Center level 3. You get 100 gems.');
    expect(inviteFrom).toHaveBeenCalledWith(CODE);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('keeps the field for a typed code closed until it is asked for', async () => {
    render(<InviteNote />);
    const ask = await screen.findByRole('button', { name: 'Have an invite code?' });
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(ask);
    const field = screen.getByLabelText('Invite code');
    fireEvent.change(field, { target: { value: 'kh7p' } });
    await settle();
    expect(inviteFrom).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: ' kh7p q2xm ' } });
    expect(await screen.findByText('KayaReis invited you')).toBeVisible();
    expect(pendingInvite()).toBe(CODE);
  });

  it('says that a code belongs to nobody, keeps it on the screen and forgets it', async () => {
    inviteFrom.mockImplementation(unknown);
    keepInvite(CODE);
    render(<InviteNote />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No commander has this invite code. Check it with your friend.');
    expect(screen.getByLabelText('Invite code')).toHaveValue(CODE);
    expect(pendingInvite()).toBeNull();
  });

  it('keeps the code when the name could not be read, and never stands in the way', async () => {
    inviteFrom.mockRejectedValue(new TypeError('Failed to fetch'));
    keepInvite(CODE);
    render(<InviteNote />);
    expect(await screen.findByText(`Invite code: ${CODE}`)).toBeVisible();
    expect(pendingInvite()).toBe(CODE);
  });

  it('never sends the sign-up form with Enter in the code field', async () => {
    const onSubmit = vi.fn((event: React.SyntheticEvent) => { event.preventDefault(); });
    render(<form onSubmit={onSubmit}><InviteNote /></form>);
    fireEvent.click(await screen.findByRole('button', { name: 'Have an invite code?' }));
    expect(fireEvent.keyDown(screen.getByLabelText('Invite code'), { key: 'Enter' })).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each([['closed', { engineMode: 'v2', referrals: false }], ['an older server', { engineMode: 'v2' }]])('shows nothing where invites are closed (%s)', async (_name, answer) => {
    authCapabilities.mockResolvedValue(answer);
    keepInvite(CODE);
    const { container } = render(<InviteNote />);
    await waitFor(() => { expect(authCapabilities).toHaveBeenCalled(); });
    await settle();
    expect(container).toBeEmptyDOMElement();
    expect(pendingInvite()).toBe(CODE);
  });

  it('stands on the framed sign-up dialog', () => {
    expect(readFileSync(resolve('src/v2base/V2AuthGateModal.tsx'), 'utf8')).toMatch(/invite=\{<InviteNote \/>\}/);
  });
});

const checkStore = (address: string) => {
  const store = new URL(address);
  expect(store.origin + store.pathname).toBe('https://play.google.com/store/apps/details');
  expect(store.searchParams.get('id')).toBe('space.asteraonline.app');
  expect(new URLSearchParams(store.searchParams.get('referrer') ?? '').get('invite')).toBe(CODE);
};

describe('the arrival on an Android browser', () => {
  it('goes straight to the store from a browser inside another app, which cannot open the game', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14; SM-S901E; wv) Chrome/140.0 Mobile Safari/537.36 Instagram 350.0');
    keepInvite(CODE);
    render(<InviteArrival onPlay={vi.fn()} />);
    checkStore((await screen.findByRole<HTMLAnchorElement>('link', { name: 'Play in the app' })).href);
  });

  it('promises no gems to a commander who already plays: the invite is for a new one', async () => {
    rememberCommander();
    keepInvite(CODE);
    render(<InviteArrival onPlay={vi.fn()} />);
    expect(await screen.findByRole('link', { name: 'Play in the app' })).toBeInTheDocument();
    expect(screen.queryByText(/100 gems/u)).toBeNull();
    expect(document.querySelector('.gk-invite__gift')).toBeNull();
    forgetCommander();
  });

  it('meets a commander this browser already knows, too', () => {
    const gate = readFileSync(resolve('src/App.tsx'), 'utf8').split('\n').find((line) => line.includes('[arriving, setArriving]')) ?? '';
    expect(gate).toContain('arrivedByInvite()');
    expect(gate).not.toContain('commanderKnownHere');
  });

  it('offers the app with the code in the link, or the game right here', async () => {
    keepInvite(CODE);
    const onPlay = vi.fn();
    render(<InviteArrival onPlay={onPlay} />);
    expect(await screen.findByRole('heading', { name: 'KayaReis invited you' })).toBeVisible();
    // Owner 2026-12-24: one press opens the installed game; without it the browser goes to the store, code in hand.
    const href = screen.getByRole('link', { name: 'Play in the app' }).getAttribute('href') ?? '';
    expect(href).toMatch(new RegExp(`^intent://asteraonline\\.space/i/${CODE}#Intent;scheme=https;package=space\\.asteraonline\\.app;S\\.browser_fallback_url=[^;]+;end$`, 'u'));
    checkStore(decodeURIComponent(/browser_fallback_url=([^;]+)/u.exec(href)?.[1] ?? ''));
    fireEvent.click(screen.getByRole('button', { name: 'Play in the browser' }));
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(pendingInvite()).toBe(CODE);
  });

  it.each([['an unknown code', unknown], ['no network', () => Promise.reject(new TypeError('x'))]])('steps aside for %s', async (_name, answer) => {
    inviteFrom.mockImplementation(answer);
    keepInvite(CODE);
    const onPlay = vi.fn();
    render(<InviteArrival onPlay={onPlay} />);
    await waitFor(() => { expect(onPlay).toHaveBeenCalledTimes(1); });
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('the kept code, once a commander is in the game', () => {
  const show = () => {
    const client = new QueryClient();
    render(<QueryClientProvider client={client}><InviteRedeem /></QueryClientProvider>);
    return client;
  };

  it('is taken to the server, and the answer is the Friends tab\'s first state', async () => {
    keepInvite(CODE);
    const client = show();
    await waitFor(() => { expect(client.getQueryData(keys.referrals)).toEqual({ friends: [] }); });
    expect(acceptInvite).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it('says so when this account cannot use it', async () => {
    acceptInvite.mockRejectedValue(new ApiError('INVITE_REFUSED', 'x', 409));
    keepInvite(CODE);
    show();
    await waitFor(() => { expect(toast).toHaveBeenCalledWith('This invite cannot be used on this account.', 'warn'); });
  });

  it('hears a link opened while the game runs, and is silent without one', async () => {
    show();
    await settle();
    expect(acceptInvite).not.toHaveBeenCalled();
    act(() => { keepInvite(CODE); });
    await waitFor(() => { expect(acceptInvite).toHaveBeenCalledTimes(1); });
    expect(toast).not.toHaveBeenCalled();
  });
});
