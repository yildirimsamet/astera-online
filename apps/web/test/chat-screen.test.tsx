import { COMMUNITY_POLICY_VERSION } from '@astera/rules';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Api } from '../src/api/client.js';
import { CHAT_READ_COALESCE_MS } from '../src/api/coalesceLatest.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import i18n, { currentLanguage } from '../src/i18n/index.js';
import { setChatLanguage } from '../src/lib/chatLanguage.js';
import { ChatScreen } from '../src/screens/ChatScreen.js';
import { LANGUAGES } from '../src/i18n/languages.js';

const at = new Date('2026-08-22T08:00:00.000Z');
const scrollIntoView = vi.fn();
const initial = {
  pages: [{
    messages: [
      { id: 'one', authorPlayerId: 'other', planetId: 'other-planet', username: 'İzci', content: 'Merhaba galaksi', language: 'en', createdAt: at, self: false },
      { id: 'hidden', authorPlayerId: 'hidden', username: 'Gizli', content: 'Beni bulamazsın', language: 'en', createdAt: new Date(at.getTime() + 500), self: false },
      { id: 'two', authorPlayerId: 'mine', planetId: 'my-planet', username: 'Vantage', content: 'Buradayım', language: 'en', createdAt: new Date(at.getTime() + 1000), self: true },
    ],
    nextBefore: null,
  }],
  pageParams: [null],
};

function show(
  onFocusPlanet = vi.fn(),
  initialChannel: 'general' | 'clan' = 'general',
  generalData: unknown = initial,
  initialClanDraft?: string,
  isAdmin = false,
  clanExtra: readonly Record<string, unknown>[] = [],
) {
  const api = new Api({ fetch: vi.fn() as unknown as typeof globalThis.fetch });
  vi.spyOn(api, 'markChatRead').mockResolvedValue({ ok: true, readAt: at });
  const post = vi.spyOn(api, 'postChat').mockResolvedValue({
    message: {
      id: 'three', authorPlayerId: 'mine', planetId: 'my-planet', username: 'Vantage', content: 'Yeni mesaj', language: 'en',
      createdAt: new Date(at.getTime() + 2000), self: true,
    },
  });
  vi.spyOn(api, 'markClanChatRead').mockResolvedValue({ readAt: at });
  const postClan = vi.spyOn(api, 'postClanChat').mockResolvedValue({
    message: {
      id: 'clan-two', authorPlayerId: 'mine', planetId: 'my-planet', username: 'Vantage',
      content: 'Klan hazır', createdAt: new Date(at.getTime() + 3000), self: true,
    },
  });
  vi.spyOn(api, 'reactToMessage').mockResolvedValue({ reactions: [{ emoji: '👍', count: 1, mine: true }] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(keys.communityPolicy, { version: COMMUNITY_POLICY_VERSION, acceptedAt: new Date('2026-10-19T00:00:00Z') });
  const language = currentLanguage();
  client.setQueryData(keys.chatMessagesFor(language), generalData);
  client.setQueryData(keys.chatUnreadFor(language), { count: 1 });
  client.setQueryData(keys.clanBadge, {
    available: true,
    membership: {
      clanId: 'clan-war', name: 'War Fleet', tag: 'WAR', role: 'MEMBER',
      matureAt: at, mature: true,
    },
    attention: true,
    attentionCount: 1,
    clanChatUnread: 1,
  });
  client.setQueryData(keys.clanChat, {
    pages: [{
      messages: [{
        id: 'clan-one', authorPlayerId: 'other', planetId: 'other-planet', username: 'İzci',
        clanTag: 'WAR', content: 'Rim temiz', createdAt: at, self: false,
      }, ...clanExtra],
      nextBefore: null,
    }],
    pageParams: [null],
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}><ApiProvider api={api}>{children}</ApiProvider></QueryClientProvider>
  );
  const { unmount } = render(<Wrapper><ChatScreen isAdmin={isAdmin} initialChannel={initialChannel} onFocusPlanet={onFocusPlanet} {...(initialClanDraft ? { initialClanDraft } : {})} /></Wrapper>);
  return { api, post, postClan, client, onFocusPlanet, unmount };
}

/**
 * THE GALAXY ROOM'S LANGUAGE (C2, 2026-11-14): a chip with the room's flag says which room you are
 * in; a press drops the six flags (the kit's language picker) and a flag moves you to that room.
 */
const roomLanguage = (name = 'Chat language'): HTMLElement => screen.getByRole('button', { name: new RegExp(`^${name}`) });
const pickLanguage = async (label: string, name = 'Chat language'): Promise<void> => {
  const user = userEvent.setup();
  await user.click(roomLanguage(name));
  await user.click(within(screen.getByRole('radiogroup', { name })).getByRole('radio', { name: label }));
};

beforeAll(() => {
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.removeItem('astera.chat.language.v1');
  await i18n.changeLanguage('en');
});

describe('galaxy chat surface', () => {
  /** ON THE KIT (C2, 2026-11-14). */
  it('lays the rooms out as the kit’s tabs, each with its mark, its unread count and its news for a reader', () => {
    show();
    const rooms = screen.getByRole('tablist', { name: 'Chat channels' });
    expect(rooms).toHaveClass('gk-tabs');
    const general = within(rooms).getByRole('tab', { name: 'General — 1 unread' });
    expect(general).toHaveClass('gk-tab');
    expect(general.querySelector('.gk-dot')).toHaveTextContent('1');
    expect(general.querySelector('.gk-tab__glyph')).not.toBeNull();
    expect(within(rooms).getByRole('tab', { name: 'Clan — 1 unread' })).toHaveAttribute('aria-selected', 'false');
  });

  it('drops the six flags from the room’s language chip, and closes them on a choice', async () => {
    show();
    const chip = roomLanguage();
    expect(chip).toHaveAccessibleName('Chat language: English');
    expect(chip).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('radiogroup', { name: 'Chat language' })).toBeNull();
    await userEvent.setup().click(chip);
    expect(chip).toHaveAttribute('aria-expanded', 'true');
    const flags = screen.getByRole('radiogroup', { name: 'Chat language' });
    expect(within(flags).getAllByRole('radio')).toHaveLength(6);
    expect(within(flags).getByRole('radio', { name: 'English' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.setup().click(within(flags).getByRole('radio', { name: 'Deutsch' }));
    expect(screen.queryByRole('radiogroup', { name: 'Chat language' })).toBeNull();
    expect(roomLanguage()).toHaveAccessibleName('Chat language: Deutsch');
  });

  it('says an empty room on the kit: what it is, and what to do', () => {
    show(vi.fn(), 'general', { pages: [{ messages: [], nextBefore: null }], pageParams: [null] });
    const empty = document.querySelector('.gk-empty');
    expect(empty).not.toBeNull();
    expect(empty?.querySelector('.gk-empty__title')).toHaveTextContent('No one has spoken yet');
    expect(empty?.querySelector('.gk-empty__body')).toHaveTextContent('Be the first voice in the galaxy.');
  });

  it('writes in the kit’s glass slot and sends with a lit round key', async () => {
    show();
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    expect(composer).toHaveClass('gk-field__input');
    const send = screen.getByRole('button', { name: 'Send' });
    expect(send).toHaveClass('gk-round', 'gk-round--self');
    expect(send).toBeDisabled();
    await userEvent.setup().type(composer, 'Selam');
    expect(send).toBeEnabled();
  });

  it('marks each previous-season podium place with a quiet border and a cup beside the author', () => {
    show(vi.fn(), 'general', {
      pages: [{ messages: initial.pages[0]!.messages.map((message, index) => ({
        ...message, previousSeasonRank: index + 1,
      })), nextBefore: null }], pageParams: [null],
    });
    const metals = ['gold', 'silver', 'bronze'];
    initial.pages[0]!.messages.forEach((message, index) => {
      const bubble = document.querySelector(`[data-chat-message="${message.id}"]`)!;
      expect(bubble).toHaveAttribute('data-tone', metals[index]);
      const icon = bubble.querySelector('[data-chat-podium-icon]');
      expect(icon).toHaveAttribute('aria-label', `Previous season · place ${index + 1}`);
      expect(icon?.previousElementSibling).toHaveAttribute('data-chat-author');
      expect(icon?.querySelector('svg')).not.toBeNull();
    });
  });

  it('marks each clan event with its perk’s art (F2)', () => {
    const event = (id: string, kind: string, params: Record<string, unknown>) => ({
      id, authorPlayerId: 'other', username: 'İzci', content: '', createdAt: at, self: false, event: { kind, params },
    });
    show(vi.fn(), 'clan', initial, undefined, false, [
      event('e1', 'ALARM', { hostName: 'Ayşe', hostPlanetName: 'Kuzgun', arriveAt: new Date(at.getTime() + 600_000).toISOString() }),
      event('e2', 'LEVEL_UP', { level: 3 }),
    ]);
    expect(document.querySelector('[data-chat-event="ALARM"] [data-perk-art="ALARM"]')).toBeInTheDocument();
    expect(document.querySelector('[data-chat-event="LEVEL_UP"] [data-perk-art="BANNER"]')).toBeInTheDocument();
  });

  it('draws the author’s clan tag in its metal (F2)', () => {
    show(vi.fn(), 'general', {
      pages: [{ messages: [{ ...initial.pages[0]!.messages[0]!, clanTag: 'OG', clanTier: 'GOLD' }], nextBefore: null }], pageParams: [null],
    });
    expect(document.querySelector('[data-chat-author] [data-tier="GOLD"]')).toHaveTextContent('[OG]');
  });

  it('keeps a legacy message free of a previous-season cup', () => {
    show();
    expect(document.querySelector('[data-chat-podium-icon]')).toBeNull();
  });
  it('keeps reaction controls outside the message bubble and omits redundant initials', async () => {
    show();
    const bubble = document.querySelector('[data-chat-message="one"]')!;
    expect(screen.queryByText('İZ')).not.toBeInTheDocument();
    fireEvent.contextMenu(bubble);
    const addReaction = screen.getByRole('button', { name: 'Add emoji reaction' });
    expect(bubble).not.toContainElement(addReaction);
    await userEvent.setup().click(addReaction);
    const picker = screen.getByRole('group', { name: 'Choose an emoji' });
    expect(bubble).not.toContainElement(picker);
    expect(picker.querySelectorAll('button')).toHaveLength(6);
  });

  it('opens a read-only three-row reaction roster from a counter', async () => {
    const { api } = show(vi.fn(), 'general', { ...initial, pages: [{ ...initial.pages[0], messages: [
      { ...initial.pages[0]!.messages[0], reactions: [{ emoji: '👍', count: 1, mine: true }] },
    ] }] });
    vi.spyOn(api, 'messageReactionDetails').mockResolvedValue({ participants: [
      { playerId: 'mine', username: 'Vantage', emoji: '👍' },
    ] });
    await userEvent.setup().click(screen.getByRole('button', { name: /👍.*1/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Reactions' });
    expect(await screen.findByText('Vantage')).toBeInTheDocument();
    expect(dialog.querySelector('[data-reaction-roster]')).toHaveStyle({ height: '108px', overflowY: 'auto' });
    expect(api.reactToMessage).not.toHaveBeenCalled();
    const user = userEvent.setup();
    await user.keyboard('{Tab}');
    expect(screen.getByRole('button', { name: /^Close$/ })).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(dialog.querySelector('[data-reaction-roster]')).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('removes my reaction only by selecting it in the picker', async () => {
    const { api } = show(vi.fn(), 'general', { ...initial, pages: [{ ...initial.pages[0], messages: [
      { ...initial.pages[0]!.messages[0], reactions: [{ emoji: '👍', count: 1, mine: true }] },
    ] }] });
    fireEvent.contextMenu(document.querySelector('[data-chat-message="one"]')!);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Add emoji reaction' }));
    const emoji = screen.getByRole('button', { name: 'React with 👍' });
    expect(emoji).toHaveAttribute('aria-pressed', 'true');
    await user.click(emoji);
    expect(api.reactToMessage).toHaveBeenCalledWith('general', 'one', null);
  });

  it('shows media actions only to admins and sends a playable YouTube attachment without text', async () => {
    const view = show();
    expect(screen.queryByRole('button', { name: 'Add media' })).toBeNull();
    view.unmount();
    const { post } = show(vi.fn(), 'general', initial, undefined, true);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Add media' }));
    await user.click(screen.getByRole('button', { name: 'YouTube video' }));
    await user.type(screen.getByRole('textbox', { name: 'YouTube link' }), 'https://youtu.be/dQw4w9WgXcQ');
    await user.click(screen.getByRole('button', { name: 'Attach video' }));
    expect(screen.getByRole('button', { name: 'Remove attachment' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => { expect(post).toHaveBeenCalledWith('en', '', undefined, { kind: 'youtube', videoId: 'dQw4w9WgXcQ' }); });
    await waitFor(() => { expect(screen.queryByRole('button', { name: 'Remove attachment' })).toBeNull(); });
  });

  it('uploads a pasted screenshot for an admin and waits for Send', async () => {
    const { api, post } = show(vi.fn(), 'general', initial, undefined, true);
    const media = { kind: 'image' as const, assetId: '00000000-0000-4000-8000-000000000001', mimeType: 'image/png' };
    const upload = vi.spyOn(api, 'uploadChatMedia').mockResolvedValue({ media });
    const screenshot = new File(['screenshot'], 'Screenshot.png', { type: 'image/png' });
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    fireEvent.change(composer, { target: { value: 'Look at this' } });
    const accepted = fireEvent.paste(composer, { clipboardData: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => screenshot }], files: [screenshot] } });
    expect(accepted).toBe(false);
    await waitFor(() => { expect(upload).toHaveBeenCalledWith(screenshot, expect.any(AbortSignal), expect.any(Function)); });
    expect(await screen.findByRole('button', { name: 'Remove attachment' })).toBeInTheDocument();
    expect(composer).toHaveValue('Look at this');
    expect(post).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => { expect(post).toHaveBeenCalledWith('en', 'Look at this', undefined, media); });
  });

  it('blocks upload retries while a message is being sent', async () => {
    const { api, post } = show(vi.fn(), 'general', initial, undefined, true);
    const upload = vi.spyOn(api, 'uploadChatMedia').mockRejectedValue(new Error('offline'));
    const screenshot = new File(['screenshot'], 'Screenshot.png', { type: 'image/png' });
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    fireEvent.paste(composer, { clipboardData: { items: [], files: [screenshot] } });
    const retry = await screen.findByRole('button', { name: 'Try upload again' });
    post.mockReturnValueOnce(new Promise(() => { /* Keep the send pending during the retry check. */ }));
    fireEvent.change(composer, { target: { value: 'Text only' } });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Send' }));
    expect(retry).toBeDisabled();
    await userEvent.setup().click(retry);
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('keeps ordinary text paste intact and never uploads a non-admin screenshot', () => {
    const { api } = show();
    const upload = vi.spyOn(api, 'uploadChatMedia');
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    const screenshot = new File(['screenshot'], 'Screenshot.png', { type: 'image/png' });
    expect(fireEvent.paste(composer, { clipboardData: { items: [], files: [screenshot] } })).toBe(true);
    expect(fireEvent.paste(composer, { clipboardData: { items: [], files: [], getData: () => 'Hello' } })).toBe(true);
    expect(upload).not.toHaveBeenCalled();
  });

  it('shows the YouTube player immediately without an intermediate play screen', () => {
    show(vi.fn(), 'general', { ...initial, pages: [{ ...initial.pages[0], messages: [
      { ...initial.pages[0]!.messages[0], content: '', media: { kind: 'youtube', videoId: 'dQw4w9WgXcQ' } },
    ] }] });
    expect(screen.queryByRole('button', { name: 'Play video' })).toBeNull();
    const frame = screen.getByTitle('YouTube video');
    expect(frame).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(frame).toHaveAttribute('loading', 'lazy');
    expect(frame.getAttribute('src')).not.toContain('autoplay');
  });

  it('enlarges an existing vertical YouTube video without reloading it or changing other players', async () => {
    const { post, api } = show(vi.fn(), 'general', { ...initial, pages: [{ ...initial.pages[0], messages: [
      { ...initial.pages[0]!.messages[0], content: '', media: { kind: 'youtube', videoId: 'dQw4w9WgXcQ' } },
      { ...initial.pages[0]!.messages[1], content: '', media: { kind: 'youtube', videoId: 'M7lc1UVf-VE' } },
    ] }] });
    const [first, second] = screen.getAllByTitle('YouTube video');
    expect(first?.parentElement).toHaveStyle({ aspectRatio: '16 / 9' });
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: 'Show portrait' })[0]!);
    expect(first?.parentElement).toHaveStyle({ aspectRatio: '9 / 16' });
    expect(second?.parentElement).toHaveStyle({ aspectRatio: '16 / 9' });
    expect(screen.getAllByTitle('YouTube video')[0]).toBe(first);
    await user.click(screen.getByRole('button', { name: 'Show landscape' }));
    expect(first?.parentElement).toHaveStyle({ aspectRatio: '16 / 9' });
    expect(screen.getAllByTitle('YouTube video')[0]).toBe(first);
    expect(post).not.toHaveBeenCalled();
    expect(api.reactToMessage).not.toHaveBeenCalled();
  });

  it('keeps the empty composer compact and reveals the character count near its limit', () => {
    show();
    expect(screen.queryByText('280 characters left')).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Message the galaxy' }), { target: { value: 'a'.repeat(280) } });
    expect(screen.getByText('0 characters left')).toBeInTheDocument();
  });

  it('closes the previous emoji picker when opening actions on another message', async () => {
    show();
    fireEvent.contextMenu(document.querySelector('[data-chat-message="one"]')!);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Add emoji reaction' }));
    expect(screen.getByRole('group', { name: 'Choose an emoji' })).toBeInTheDocument();
    fireEvent.contextMenu(document.querySelector('[data-chat-message="hidden"]')!);
    expect(screen.queryByRole('group', { name: 'Choose an emoji' })).not.toBeInTheDocument();
  });

  it('closes message actions when clicking outside the action bar', async () => {
    show();
    fireEvent.contextMenu(document.querySelector('[data-chat-message="one"]')!);
    expect(document.querySelector('[data-chat-message-actions]')).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('textbox', { name: 'Message the galaxy' }));
    expect(document.querySelector('[data-chat-message-actions]')).not.toBeInTheDocument();
  });

  it('closes the emoji picker and message actions on an outside click', async () => {
    show();
    fireEvent.contextMenu(document.querySelector('[data-chat-message="one"]')!);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Add emoji reaction' }));
    const picker = screen.getByRole('group', { name: 'Choose an emoji' });
    fireEvent.pointerDown(picker);
    expect(picker).toBeInTheDocument();

    await userEvent.setup().click(document.body);
    expect(screen.queryByRole('group', { name: 'Choose an emoji' })).not.toBeInTheDocument();
    expect(document.querySelector('[data-chat-message-actions]')).not.toBeInTheDocument();
  });

  it('opens actions by long press and sends a quoted General reply', async () => {
    const { post } = show();
    const user = userEvent.setup();
    const bubble = document.querySelector('[data-chat-message="one"]')!;
    fireEvent.pointerDown(bubble);
    await new Promise((resolve) => setTimeout(resolve, 500));
    fireEvent.pointerUp(bubble);
    await user.click(screen.getByRole('button', { name: 'Reply' }));
    expect(screen.getByText('Replying to İzci')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Message the galaxy' }), 'I agree');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => { expect(post).toHaveBeenCalledWith('en', 'I agree', 'one'); });
  });

  it('opens the same actions by double click and sends a quoted General reply', async () => {
    const { post } = show();
    const user = userEvent.setup();
    await user.dblClick(screen.getByText('Merhaba galaksi'));
    expect(screen.getByRole('button', { name: 'Add emoji reaction' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reply' }));
    await user.type(screen.getByRole('textbox', { name: 'Message the galaxy' }), 'Double-click reply');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => { expect(post).toHaveBeenCalledWith('en', 'Double-click reply', 'one'); });
  });

  it('opens Clan emoji actions by double click', async () => {
    const { api } = show(vi.fn(), 'clan');
    const user = userEvent.setup();
    await user.dblClick(screen.getByText('Rim temiz'));
    await user.click(screen.getByRole('button', { name: 'Add emoji reaction' }));
    await user.click(screen.getByRole('button', { name: 'React with 👍' }));
    await waitFor(() => { expect(api.reactToMessage).toHaveBeenCalledWith('clan', 'clan-one', '👍'); });
  });

  it('does not open actions on a single click', async () => {
    show();
    await userEvent.click(screen.getByText('Merhaba galaksi'));
    expect(screen.queryByRole('button', { name: 'Reply' })).not.toBeInTheDocument();
  });

  it('keeps a double click on the commander link separate from message actions', () => {
    show();
    fireEvent.doubleClick(screen.getByRole('button', { name: 'İzci' }));
    expect(screen.queryByRole('button', { name: 'Add emoji reaction' })).not.toBeInTheDocument();
  });

  it('keeps keyboard activation of a commander link separate from message actions', () => {
    show();
    fireEvent.keyDown(screen.getByRole('button', { name: 'İzci' }), { key: 'Enter' });
    expect(screen.queryByRole('button', { name: 'Add emoji reaction' })).not.toBeInTheDocument();
  });

  it('keeps a quoted reply with its channel when switching tabs', async () => {
    const { post } = show();
    const user = userEvent.setup();
    fireEvent.contextMenu(document.querySelector('[data-chat-message="one"]')!);
    await user.click(screen.getByRole('button', { name: 'Reply' }));
    await user.type(screen.getByRole('textbox', { name: 'Message the galaxy' }), 'Still replying');
    await user.click(screen.getByRole('tab', { name: /Clan/ }));
    await user.click(screen.getByRole('tab', { name: /General/ }));
    expect(screen.getByText('Replying to İzci')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => { expect(post).toHaveBeenCalledWith('en', 'Still replying', 'one'); });
  });

  it('sends a Clan reaction from the shared message actions', async () => {
    const { api } = show(vi.fn(), 'clan');
    fireEvent.contextMenu(document.querySelector('[data-chat-message="clan-one"]')!);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Add emoji reaction' }));
    await user.click(screen.getByRole('button', { name: 'React with 👍' }));
    await waitFor(() => { expect(api.reactToMessage).toHaveBeenCalledWith('clan', 'clan-one', '👍'); });
  });

  it('opens the public chat in the application language', async () => {
    await i18n.changeLanguage('fr');
    show();
    expect(roomLanguage('Langue du chat')).toHaveAttribute('data-language', 'fr');
  });

  it('reopens on the last chosen chat language while the application stays English', async () => {
    const { unmount } = show();
    await pickLanguage('Türkçe');
    unmount();

    show();
    expect(roomLanguage()).toHaveAttribute('data-language', 'tr');
    expect(i18n.resolvedLanguage).toBe('en');
  });

  it('keeps the saved chat language when the application language changes', async () => {
    const { unmount } = show();
    await pickLanguage('Türkçe');
    unmount();

    await i18n.changeLanguage('fr');
    show();
    expect(roomLanguage('Langue du chat')).toHaveAttribute('data-language', 'tr');
    expect(i18n.resolvedLanguage).toBe('fr');
  });

  it('restores a valid saved chat language on a fresh screen', () => {
    localStorage.setItem('astera.chat.language.v1', 'ja');
    show();
    expect(roomLanguage()).toHaveAttribute('data-language', 'ja');
  });

  it('falls back to the application language for an unsupported saved chat language', async () => {
    localStorage.setItem('astera.chat.language.v1', 'invalid');
    await i18n.changeLanguage('fr');
    show();
    expect(roomLanguage('Langue du chat')).toHaveAttribute('data-language', 'fr');
  });

  it('can still open and switch chat languages when browser storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked'); });
    show();
    expect(roomLanguage()).toHaveAttribute('data-language', 'en');
    await pickLanguage('Türkçe');
    expect(roomLanguage()).toHaveAttribute('data-language', 'tr');
    // The pick stands for the visit until a store keeps one: the next test starts on its own.
    vi.restoreAllMocks();
    act(() => { setChatLanguage('en'); });
  });

  it('switches the public chat language without changing the app language', async () => {
    show();
    expect(roomLanguage()).toHaveAttribute('data-language', 'en');

    await pickLanguage('Français');
    expect(roomLanguage()).toHaveAttribute('data-language', 'fr');
    expect(i18n.resolvedLanguage).toBe('en');

    await pickLanguage('日本語');
    expect(roomLanguage()).toHaveAttribute('data-language', 'ja');
    expect(i18n.resolvedLanguage).toBe('en');
  });

  it('keeps each language’s history and unsent draft in its own chat', async () => {
    const user = userEvent.setup();
    const { client } = show();
    client.setQueryData(keys.chatMessagesFor('fr'), {
      pages: [{
        messages: [{ ...initial.pages[0]!.messages[0]!, id: 'fr-one', content: 'Bonsoir', language: 'fr' }],
        nextBefore: null,
      }],
      pageParams: [null],
    });
    await user.type(screen.getByRole('textbox', { name: 'Message the galaxy' }), 'English draft');
    await pickLanguage('Français');
    expect(screen.getByText('Bonsoir')).toBeInTheDocument();
    expect(screen.queryByText('Merhaba galaksi')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Message the galaxy' })).toHaveValue('');
    await user.type(screen.getByRole('textbox', { name: 'Message the galaxy' }), 'Brouillon français');
    await pickLanguage('English');
    expect(screen.getByRole('textbox', { name: 'Message the galaxy' })).toHaveValue('English draft');
    await pickLanguage('Français');
    expect(screen.getByRole('textbox', { name: 'Message the galaxy' })).toHaveValue('Brouillon français');
  });
  it('keeps the composer outside the independently scrolling message history', () => {
    show();
    const history = screen.getByRole('log', { name: 'Galaxy messages' });
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    expect(history).toHaveClass('min-h-0', 'flex-1', 'overflow-y-auto');
    expect(composer.closest('form')).toHaveClass('shrink-0');
    expect(history.parentElement).toBe(composer.closest('form')?.parentElement);
  });

  it('switches between General and Clan without mixing their messages or read markers', async () => {
    const { api } = show();
    expect(screen.getByRole('tab', { name: 'General — 1 unread' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Merhaba galaksi')).toBeInTheDocument();
    expect(screen.queryByText('Rim temiz')).not.toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('tab', { name: 'Clan — 1 unread' }));
    expect(screen.queryByRole('button', { name: /^Chat language/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Merhaba galaksi')).not.toBeInTheDocument();
    expect(screen.getByText('Rim temiz')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Message your clan' })).toBeEnabled();
    await waitFor(() => { expect(api.markClanChatRead).toHaveBeenCalledWith('clan-one'); });
  });

  /** A report told to the clan (M4, "Klana") arrives as a draft: the reader sends it, or edits it. */
  it('opens the clan composer with a draft it was handed, and sends only on the reader’s press', async () => {
    const { postClan } = show(vi.fn(), 'clan', initial, 'Partial victory at Kestrel');
    const composer = screen.getByRole('textbox', { name: 'Message your clan' });
    expect(composer).toHaveValue('Partial victory at Kestrel');
    expect(postClan).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => { expect(postClan).toHaveBeenCalledWith('Partial victory at Kestrel'); });
  });

  it('posts from the selected clan channel', async () => {
    const { postClan } = show(vi.fn(), 'clan');
    const user = userEvent.setup();
    const composer = screen.getByRole('textbox', { name: 'Message your clan' });
    await user.type(composer, ' Klan hazır ');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => { expect(postClan).toHaveBeenCalledWith('Klan hazır'); });
    expect(await screen.findByText('Klan hazır')).toBeInTheDocument();
  });

  // Plan 2026-11-06 F5: a ship galaxy's channel carries the galaxy's own lines between the messages.
  it('draws the galaxy\'s lines between the bubbles and marks read only a typed message', async () => {
    const line = (id: string, kind: string, params: Record<string, unknown>, ms: number) => ({
      id, authorPlayerId: '', username: '', content: '', language: 'en', createdAt: new Date(at.getTime() + ms), self: false, event: { kind, params }, composed: true,
    });
    const withLines = { ...initial, pages: [{ ...initial.pages[0]!, messages: [
      ...initial.pages[0]!.messages,
      line('GALAXY_DEPARTED:a', 'GALAXY_DEPARTED', { name: 'Vela' }, 1500),
      line('GALAXY_WRECK:b', 'GALAXY_WRECK', {}, 1600),
      line('GALAXY_OUTPOST_EMPTY:c', 'GALAXY_OUTPOST_EMPTY', { level: 2 }, 1700),
    ] }] };
    const { api } = show(vi.fn(), 'general', withLines);
    expect(document.querySelector('[data-chat-event="GALAXY_DEPARTED"]')).toHaveTextContent('Vela jumped to the main galaxy');
    expect(document.querySelector('[data-chat-event="GALAXY_WRECK"]')).toHaveTextContent('A battle left a debris field');
    expect(document.querySelector('[data-chat-event="GALAXY_OUTPOST_EMPTY"]')).toHaveTextContent('A level 2 outpost was emptied');
    await waitFor(() => { expect(api.markChatRead).toHaveBeenCalledWith('en', 'two'); });
    expect(api.markChatRead).not.toHaveBeenCalledWith('en', expect.stringMatching(/^GALAXY_/u));
  });

  it('shows commander usernames and messages, never planet identity', async () => {
    const { api } = show();
    expect(screen.getByText('İzci')).toBeInTheDocument();
    expect(screen.getByText('Merhaba galaksi')).toBeInTheDocument();
    expect(screen.queryByText(/planet/i)).not.toBeInTheDocument();
    await waitFor(() => { expect(api.markChatRead).toHaveBeenCalledWith('en', 'two'); });
  });

  it('shows clan tags beside names in both channels, while leaving untagged names plain', async () => {
    const tagged = {
      pages: [{ ...initial.pages[0]!, messages: [
        { ...initial.pages[0]!.messages[0]!, clanTag: 'OG' },
        ...initial.pages[0]!.messages.slice(1),
      ] }],
      pageParams: [null],
    };
    show(vi.fn(), 'general', tagged);
    expect(screen.getByRole('button', { name: '[OG] İzci' })).toBeInTheDocument();
    expect(screen.getByText('Gizli')).toBeInTheDocument();
    expect(screen.getByText('Vantage')).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('tab', { name: 'Clan — 1 unread' }));
    expect(screen.getByText('[WAR] İzci')).toBeInTheDocument();
  });

  it('underlines and routes only commanders whose location is known', async () => {
    const { onFocusPlanet } = show();
    const username = screen.getByRole('button', { name: 'İzci' });
    expect(username).toHaveClass('gk-bubble__who--link');
    expect(screen.getByText('Gizli').closest('[data-chat-author]')).not.toHaveClass('gk-bubble__who--link');
    expect(screen.queryByRole('button', { name: 'Gizli' })).not.toBeInTheDocument();
    await userEvent.setup().click(username);
    expect(onFocusPlanet).toHaveBeenCalledWith('other-planet');
    expect(screen.queryByRole('button', { name: 'Vantage' })).not.toBeInTheDocument();
  });

  it('renders the authoritative posted message and clears the composer', async () => {
    const { post, client } = show();
    const cancel = vi.spyOn(client, 'cancelQueries');
    const user = userEvent.setup();
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    await user.type(composer, '  Yeni mesaj  ');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => { expect(post).toHaveBeenCalledWith('en', 'Yeni mesaj'); });
    expect(cancel).toHaveBeenCalledWith({ queryKey: keys.chatMessagesFor('en') });
    expect(await screen.findByText('Yeni mesaj')).toBeInTheDocument();
    expect(composer).toHaveValue('');
  });

  /*
    A phone keyboard closes the moment the composer loses focus, and the compose
    layout falls back to its resting place under the finger: the release then lands
    on empty space and the first tap sends nothing (owner, 2026-11-10).
  */
  it('sends with one press of Send while the composer keeps focus and its keyboard', async () => {
    const { post } = show();
    const user = userEvent.setup();
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    await user.type(composer, 'Tek dokunuş');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => { expect(post).toHaveBeenCalledWith('en', 'Tek dokunuş'); });
    expect(composer).toHaveFocus();
  });

  it('cancels a quoted reply without taking focus from the composer', async () => {
    show();
    const user = userEvent.setup();
    await user.dblClick(screen.getByText('Merhaba galaksi'));
    await user.click(screen.getByRole('button', { name: 'Reply' }));
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    await user.click(composer);
    await user.click(screen.getByRole('button', { name: 'Cancel reply' }));
    expect(screen.queryByText('Replying to İzci')).not.toBeInTheDocument();
    expect(composer).toHaveFocus();
  });

  it.each(['general', 'clan'] as const)('sends %s with Enter and keeps focus in the cleared composer', async (channel) => {
    const { post, postClan } = show(vi.fn(), channel);
    const user = userEvent.setup();
    const composer = screen.getByRole('textbox', { name: channel === 'general' ? 'Message the galaxy' : 'Message your clan' });
    await user.type(composer, '  Ready  ');
    await user.keyboard('{Enter}');
    await waitFor(() => {
      if (channel === 'general') expect(post).toHaveBeenCalledWith('en', 'Ready');
      else expect(postClan).toHaveBeenCalledWith('Ready');
    });
    expect(composer).toHaveValue('');
    expect(composer).toHaveFocus();
  });

  it('keeps Shift+Enter as a newline and sends both lines with Enter', async () => {
    const { post } = show();
    const user = userEvent.setup();
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    await user.type(composer, 'First line');
    await user.keyboard('{Shift>}{Enter}{/Shift}Second line');
    expect(composer).toHaveValue('First line\nSecond line');
    expect(post).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    await waitFor(() => { expect(post).toHaveBeenCalledWith('en', 'First line\nSecond line'); });
  });

  it('sends Enter in the selected language without changing another language’s draft', async () => {
    const { post, client } = show();
    client.setQueryData(keys.chatMessagesFor('tr'), initial);
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: 'Message the galaxy' }), 'English draft');
    await pickLanguage('Türkçe');
    await user.type(screen.getByRole('textbox', { name: 'Message the galaxy' }), 'Merhaba');
    await user.keyboard('{Enter}');
    await waitFor(() => { expect(post).toHaveBeenCalledWith('tr', 'Merhaba'); });
    await pickLanguage('English');
    expect(screen.getByRole('textbox', { name: 'Message the galaxy' })).toHaveValue('English draft');
  });

  it('preserves a quoted reply when sending with Enter', async () => {
    const { post } = show();
    const user = userEvent.setup();
    fireEvent.contextMenu(document.querySelector('[data-chat-message="one"]')!);
    await user.click(screen.getByRole('button', { name: 'Reply' }));
    await user.type(screen.getByRole('textbox', { name: 'Message the galaxy' }), 'Agreed');
    await user.keyboard('{Enter}');
    await waitFor(() => { expect(post).toHaveBeenCalledWith('en', 'Agreed', 'one'); });
    expect(screen.queryByText('Replying to İzci')).not.toBeInTheDocument();
  });

  it.each(['', '   '])('ignores Enter for an empty or whitespace-only draft %j without inserting a newline', async (draft) => {
    const { post } = show();
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    fireEvent.change(composer, { target: { value: draft } });
    const user = userEvent.setup();
    await user.click(composer);
    await user.keyboard('{Enter}');
    expect(post).not.toHaveBeenCalled();
    expect(composer).toHaveValue(draft);
  });

  it.each([{ isComposing: true }, { keyCode: 229 }])('does not send Enter while an IME is selecting text (%j)', async (ime) => {
    const { post } = show();
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    fireEvent.change(composer, { target: { value: 'こんにちは' } });
    fireEvent.keyDown(composer, { key: 'Enter', ...ime });
    expect(post).not.toHaveBeenCalled();
    expect(composer).toHaveValue('こんにちは');
    const user = userEvent.setup();
    await user.click(composer);
    await user.keyboard('{Enter}');
    await waitFor(() => { expect(post).toHaveBeenCalledWith('en', 'こんにちは'); });
  });

  it('ignores held Enter repeats without inserting a newline', () => {
    const { post } = show();
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    fireEvent.change(composer, { target: { value: 'Ready' } });
    expect(fireEvent.keyDown(composer, { key: 'Enter', repeat: true })).toBe(false);
    expect(post).not.toHaveBeenCalled();
    expect(composer).toHaveValue('Ready');
  });

  it('preserves the next draft typed while the previous message is sending', async () => {
    const { post } = show();
    let finish: ((value: Awaited<ReturnType<Api['postChat']>>) => void) | undefined;
    post.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    fireEvent.change(composer, { target: { value: 'First message' } });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Send' }));
    fireEvent.change(composer, { target: { value: 'Keep my next draft' } });
    if (!finish) throw new Error('Post did not start');
    finish({ message: { id: 'posted', authorPlayerId: 'mine', username: 'Vantage', content: 'First message', language: 'en', createdAt: at, self: true } });
    await waitFor(() => { expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled(); });
    expect(composer).toHaveValue('Keep my next draft');
  });

  it('keeps the draft after a failed Enter send', async () => {
    const { post } = show();
    post.mockRejectedValueOnce(new Error('Network unavailable'));
    const user = userEvent.setup();
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    await user.type(composer, 'Keep this draft');
    await user.keyboard('{Enter}');
    await waitFor(() => { expect(post).toHaveBeenCalledWith('en', 'Keep this draft'); });
    await waitFor(() => { expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled(); });
    expect(composer).toHaveValue('Keep this draft');
  });

  it('does not send again while the first Enter request is pending', async () => {
    const { post } = show();
    let finish: ((value: Awaited<ReturnType<Api['postChat']>>) => void) | undefined;
    post.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const user = userEvent.setup();
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    await user.type(composer, 'One request');
    await user.keyboard('{Enter}');
    await waitFor(() => { expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled(); });
    await user.keyboard('{Enter}{Enter}');
    expect(post).toHaveBeenCalledTimes(1);
    expect(composer).toHaveValue('One request');
    if (!finish) throw new Error('Post did not start');
    finish({ message: { id: 'posted', authorPlayerId: 'mine', username: 'Vantage', content: 'One request', language: 'en', createdAt: at, self: true } });
    await waitFor(() => { expect(composer).toHaveValue(''); });
  });

  it('keeps the latest messages visible as the keyboard resizes the log, without moving a reader in older history', () => {
    let resize: (() => void) | undefined;
    const disconnect = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { resize = callback; }
      observe = vi.fn();
      disconnect = disconnect;
    });
    const { unmount } = show();
    const history = screen.getByRole('log');
    let height = 300;
    Object.defineProperties(history, {
      scrollHeight: { configurable: true, value: 900 },
      clientHeight: { configurable: true, get: () => height },
    });
    history.scrollTop = 600;
    fireEvent.scroll(history);
    height = 150;
    // Browsers can deliver the previous scroll event after layout, before ResizeObserver.
    fireEvent.scroll(history);
    act(() => { resize?.(); });
    expect(history.scrollTop).toBe(900);
    history.scrollTop = 200;
    fireEvent.scroll(history);
    height = 100;
    act(() => { resize?.(); });
    expect(history.scrollTop).toBe(200);
    unmount();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it('scrolls only the message history after posting, never the page viewport', async () => {
    const { post } = show();
    const history = screen.getByRole('log', { name: 'Galaxy messages' });
    Object.defineProperty(history, 'scrollHeight', { configurable: true, value: 900 });
    history.scrollTop = 0;
    scrollIntoView.mockClear();

    const user = userEvent.setup();
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    await user.type(composer, 'Yeni mesaj');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => { expect(post).toHaveBeenCalledWith('en', 'Yeni mesaj'); });
    await waitFor(() => { expect(history.scrollTop).toBe(900); });
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('loads older messages at the top without a button or a viewport jump', async () => {
    const newestPage = {
      pages: [{
        messages: [
          { id: 'two', authorPlayerId: 'other', username: 'İzci', content: 'İkinci', createdAt: at, self: false },
          { id: 'three', authorPlayerId: 'mine', username: 'Vantage', content: 'Üçüncü', createdAt: new Date(at.getTime() + 1000), self: true },
        ],
        nextBefore: 'older-cursor',
      }],
      pageParams: [null],
    };
    const { api } = show(vi.fn(), 'general', newestPage);
    const history = screen.getByRole('log', { name: 'Galaxy messages' });
    let scrollHeight = 600;
    Object.defineProperties(history, {
      clientHeight: { configurable: true, value: 300 },
      scrollHeight: { configurable: true, get: () => scrollHeight },
    });
    const older = vi.spyOn(api, 'chatMessages').mockImplementation(() => {
      scrollHeight = 900;
      return Promise.resolve({
        messages: [
          { id: 'zero', authorPlayerId: 'other', username: 'Sable', content: 'Sıfırıncı', language: 'en', createdAt: new Date(at.getTime() - 2000), self: false },
          { id: 'one', authorPlayerId: 'other', username: 'Sable', content: 'Birinci', language: 'en', createdAt: new Date(at.getTime() - 1000), self: false },
        ],
        nextBefore: null,
      });
    });
    history.scrollTop = 0;

    fireEvent.scroll(history);

    expect(screen.queryByRole('button', { name: 'Load older messages' })).not.toBeInTheDocument();
    await waitFor(() => { expect(older).toHaveBeenCalledWith('en', 'older-cursor'); });
    expect(await screen.findByText('Sıfırıncı')).toBeInTheDocument();
    await waitFor(() => { expect(history.scrollTop).toBe(300); });
  });

  it('stays on older messages when a new message arrives', async () => {
    const { api, client } = show();
    const history = screen.getByRole('log', { name: 'Galaxy messages' });
    let scrollHeight = 900;
    Object.defineProperties(history, {
      clientHeight: { configurable: true, value: 300 },
      scrollHeight: { configurable: true, get: () => scrollHeight },
    });
    history.scrollTop = 240;
    fireEvent.scroll(history);
    await waitFor(() => { expect(api.markChatRead).toHaveBeenCalledWith('en', 'two'); });
    vi.mocked(api.markChatRead).mockClear();

    scrollHeight = 980;
    act(() => {
      client.setQueryData(keys.chatMessagesFor('en'), {
        pages: [{
          messages: [
            ...initial.pages[0]!.messages,
            { id: 'four', authorPlayerId: 'other', username: 'Sable', content: 'Yeni gelen', createdAt: new Date(at.getTime() + 2000), self: false },
          ],
          nextBefore: null,
        }],
        pageParams: [null],
      });
    });

    expect(await screen.findByText('Yeni gelen')).toBeInTheDocument();
    expect(history.scrollTop).toBe(240);
    expect(api.markChatRead).not.toHaveBeenCalled();

    history.scrollTop = 680;
    fireEvent.scroll(history);
    // A mark this soon after the last one joins the next coalesced write (F1.8 Q16).
    await waitFor(() => { expect(api.markChatRead).toHaveBeenCalledWith('en', 'four'); },
      { timeout: CHAT_READ_COALESCE_MS + 1_000 });
  });

  it('continues following new messages while already at the bottom', async () => {
    const { client } = show();
    const history = screen.getByRole('log', { name: 'Galaxy messages' });
    let scrollHeight = 900;
    Object.defineProperties(history, {
      clientHeight: { configurable: true, value: 300 },
      scrollHeight: { configurable: true, get: () => scrollHeight },
    });
    history.scrollTop = 600;
    fireEvent.scroll(history);

    scrollHeight = 980;
    act(() => {
      client.setQueryData(keys.chatMessagesFor('en'), {
        pages: [{
          messages: [
            ...initial.pages[0]!.messages,
            { id: 'four', authorPlayerId: 'other', username: 'Sable', content: 'Takip edilen', createdAt: new Date(at.getTime() + 2000), self: false },
          ],
          nextBefore: null,
        }],
        pageParams: [null],
      });
    });

    expect(await screen.findByText('Takip edilen')).toBeInTheDocument();
    await waitFor(() => { expect(history.scrollTop).toBe(980); });
  });

  it('keeps a Unicode draft to 280 visible characters', () => {
    show();
    const composer = screen.getByRole('textbox', { name: 'Message the galaxy' });
    // One change event tests the Unicode clipping rule directly. Typing 281
    // surrogate-pair glyphs through user-event made this deterministic assertion
    // consume the whole five-second file budget under concurrent package load.
    fireEvent.change(composer, { target: { value: '🌌'.repeat(281) } });
    expect(Array.from((composer as HTMLTextAreaElement).value)).toHaveLength(280);
    expect(screen.getByText('0 characters left')).toBeInTheDocument();
  });

  it('localises the panel in Turkish', async () => {
    await i18n.changeLanguage('tr');
    show();
    expect(screen.getByRole('log', { name: 'Galaksi mesajları' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gönder' })).toBeInTheDocument();
  });

});

describe('the admin speaking in chat', () => {
  const adminMessages = () => {
    const api = new Api({ fetch: vi.fn() as unknown as typeof globalThis.fetch });
    vi.spyOn(api, 'markChatRead').mockResolvedValue({ ok: true, readAt: at });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(keys.communityPolicy, { version: COMMUNITY_POLICY_VERSION, acceptedAt: new Date('2026-10-19T00:00:00Z') });
    client.setQueryData(keys.chatMessagesFor('en'), {
      pages: [{
        messages: [
          { id: 'm-admin', authorPlayerId: 'boss', username: 'Yönetici',
            content: 'duyuru', createdAt: at, self: false, admin: true },
          { id: 'm-player', authorPlayerId: 'other', username: 'Sable',
            content: 'selam', createdAt: new Date(at.getTime() + 1000), self: false },
        ],
        nextBefore: null,
      }],
      pageParams: [null],
    });
    client.setQueryData(keys.chatUnreadFor('en'), { count: 0 });
    return render(
      <QueryClientProvider client={client}>
        <ApiProvider api={api}>
          <ChatScreen onFocusPlanet={vi.fn()} />
        </ApiProvider>
      </QueryClientProvider>,
    );
  };

  it('separates the admin from the gold podium with a quiet rose border and name', () => {
    const view = adminMessages();
    const row = view.container.querySelector('[data-chat-message="m-admin"]')!;
    expect(row).toHaveAttribute('data-tone', 'admin');
    expect(row.querySelector('[data-chat-author]')).toHaveClass('gk-bubble__who');
  });

  it('leaves an ordinary commander untouched', () => {
    const view = adminMessages();
    const row = view.container.querySelector('[data-chat-message="m-player"]');
    expect(row).toHaveAttribute('data-tone', 'plain');
  });
});


describe('permanent supporter recognition', () => {
  it('shows the heart for supporters in all author layouts without changing ordinary messages', () => {
    show(vi.fn(), 'general', {
      ...initial,
      pages: [{ ...initial.pages[0], messages: initial.pages[0]!.messages.map((message) => ({ ...message, supporter: true })) }],
    });
    for (const message of initial.pages[0]!.messages) {
      const bubble = document.querySelector(`[data-chat-message="${message.id}"]`)!;
      expect(bubble).toHaveAttribute('data-tone', 'supporter');
      const heart = bubble.querySelector('[data-chat-supporter-icon]');
      expect(heart).toHaveAttribute('aria-label', 'Astera supporter');
      expect(heart?.querySelector('svg')).not.toBeNull();
      expect(bubble.querySelector('[data-chat-podium-icon]')).toBeNull();
    }
  });

  it.each([1, 2, 3] as const)('keeps place %s border and shows a heart beside the earned cup', (rank) => {
    const data = { ...initial, pages: [{ ...initial.pages[0], messages: [
      { ...initial.pages[0]!.messages[0], supporter: true, previousSeasonRank: rank },
    ] }] };
    show(vi.fn(), 'general', data);
    const bubble = document.querySelector('[data-chat-message="one"]')!;
    const metal = { 1: 'gold', 2: 'silver', 3: 'bronze' }[rank];
    expect(bubble).toHaveAttribute('data-tone', metal);
    const heart = bubble.querySelector('[data-chat-supporter-icon]');
    expect(heart).toHaveAttribute('aria-label', 'Astera supporter');
    expect(heart?.nextElementSibling).toHaveAttribute('data-chat-podium-icon');
  });

  it('keeps admin authority rose while showing both independent earned badges', () => {
    show(vi.fn(), 'general', { ...initial, pages: [{ ...initial.pages[0], messages: [
      { ...initial.pages[0]!.messages[2], admin: true, supporter: true, previousSeasonRank: 1 },
    ] }] });
    const bubble = document.querySelector('[data-chat-message="two"]')!;
    expect(bubble).toHaveAttribute('data-tone', 'admin');
    expect(bubble.querySelector('[data-chat-supporter-icon]')).not.toBeNull();
    expect(bubble.querySelector('[data-chat-podium-icon]')).not.toBeNull();
  });

  it('removes revoked recognition on a chat refresh and renders it in the clan room', async () => {
    const { client } = show();
    act(() => { client.setQueryData(keys.clanChat, { ...initial, pages: [{ ...initial.pages[0], messages: [
      { ...initial.pages[0]!.messages[0], supporter: true, clanTag: 'WAR' },
    ] }] }); });
    fireEvent.click(screen.getByRole('tab', { name: /Clan/ }));
    expect(document.querySelector('[data-chat-supporter-icon]')).not.toBeNull();
    act(() => { client.setQueryData(keys.clanChat, initial); });
    await waitFor(() => { expect(document.querySelector('[data-chat-supporter-icon]')).toBeNull(); });
  });
});

describe('chat recognition explanations', () => {
  const recognized = () => ({ ...initial, pages: [{ ...initial.pages[0], messages: [
    { ...initial.pages[0]!.messages[0], supporter: true, previousSeasonRank: 1 },
    { ...initial.pages[0]!.messages[1], previousSeasonRank: 2 },
    { ...initial.pages[0]!.messages[2], previousSeasonRank: 3 },
  ] }] });

  it.each(LANGUAGES)('identifies the previous Honor podium on its cup and mobile explanation in %s', async (language) => {
    await i18n.changeLanguage(language);
    show(vi.fn(), 'general', { ...initial, pages: [{ ...initial.pages[0], messages: [
      { ...initial.pages[0]!.messages[0], previousSeasonRank: 2, previousSeasonRanking: 'HONOR' },
    ] }] });
    const cup = screen.getByRole('button', { name: `Honor · ${i18n.t('chat.previousSeasonPlace', { rank: 2 })}` });
    expect(cup.querySelectorAll('svg')).toHaveLength(2);
    expect(document.querySelector('[data-chat-message="one"]')).toHaveAttribute('data-tone', 'silver');
    fireEvent.click(cup);
    const explanation = screen.getByRole('tooltip');
    expect(explanation).toHaveTextContent('Honor');
    expect(explanation).toHaveTextContent('2');
    expect(explanation.textContent).not.toContain('chat.');
  });

  it('opens the supporter explanation above its button without focusing the author or opening message actions', () => {
    vi.useFakeTimers();
    vi.stubGlobal('innerWidth', 350);
    const { onFocusPlanet } = show(vi.fn(), 'general', recognized());
    const button = screen.getByRole('button', { name: 'Astera supporter' });
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(326, 300, 16, 16));
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(button).not.toHaveAttribute('title');
    fireEvent.pointerDown(button);
    act(() => { vi.advanceTimersByTime(450); });
    fireEvent.contextMenu(button);
    fireEvent.click(button);

    const hint = screen.getByRole('tooltip');
    expect(hint).toHaveTextContent('Supports Astera Online.');
    expect(button).toHaveAttribute('aria-describedby', hint.id);
    expect(hint).toHaveAttribute('aria-live', 'polite');
    expect(hint.parentElement).toBe(document.body);
    expect(Number.parseFloat(hint.style.left)).toBeGreaterThanOrEqual(8);
    expect(Number.parseFloat(hint.style.left) + Number.parseFloat(hint.style.width)).toBeLessThanOrEqual(342);
    expect(Number.parseFloat(hint.style.bottom)).toBeGreaterThan(window.innerHeight - 300);
    expect(onFocusPlanet).not.toHaveBeenCalled();
    expect(document.querySelector('[data-chat-message-actions]')).toBeNull();
  });

  it.each([1, 2, 3])('explains the exact previous-season place %s', (rank) => {
    show(vi.fn(), 'general', recognized());
    fireEvent.click(screen.getByRole('button', { name: `Previous season · place ${rank}` }));
    expect(screen.getByRole('tooltip')).toHaveTextContent(`Finished the previous season in place ${rank}.`);
  });

  it('closes at two seconds and lets a repeated tap restart those two seconds', () => {
    vi.useFakeTimers();
    show(vi.fn(), 'general', recognized());
    const button = screen.getByRole('button', { name: 'Astera supporter' });
    fireEvent.click(button);
    act(() => { vi.advanceTimersByTime(1_500); });
    fireEvent.click(button);
    act(() => { vi.advanceTimersByTime(1_999); });
    expect(screen.getByRole('tooltip')).toHaveTextContent('Supports Astera Online.');
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(button).not.toHaveAttribute('aria-describedby');
  });

  it('replaces the previous explanation and cancels its old closing timer', () => {
    vi.useFakeTimers();
    show(vi.fn(), 'general', recognized());
    const heart = screen.getByRole('button', { name: 'Astera supporter' });
    fireEvent.click(heart);
    act(() => { vi.advanceTimersByTime(1_000); });
    fireEvent.click(screen.getByRole('button', { name: 'Previous season · place 1' }));
    expect(screen.getAllByRole('tooltip')).toHaveLength(1);
    expect(heart).not.toHaveAttribute('aria-describedby');
    act(() => { vi.advanceTimersByTime(1_000); });
    expect(screen.getByRole('tooltip')).toHaveTextContent('Finished the previous season in place 1.');
    act(() => { vi.advanceTimersByTime(1_000); });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('supports keyboard activation and Escape without opening message actions', async () => {
    show(vi.fn(), 'general', recognized());
    screen.getByRole('button', { name: 'Astera supporter' }).focus();
    const user = userEvent.setup();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('tooltip')).toHaveTextContent('Supports Astera Online.');
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    fireEvent(screen.getByRole('button', { name: 'Astera supporter' }), escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(document.querySelector('[data-chat-message-actions]')).toBeNull();
  });

  it.each(['outside', 'scroll', 'resize'] as const)('dismisses an explanation on %s', (action) => {
    show(vi.fn(), 'general', recognized());
    fireEvent.click(screen.getByRole('button', { name: 'Astera supporter' }));
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    if (action === 'outside') fireEvent.pointerDown(document.body);
    else if (action === 'scroll') fireEvent.scroll(screen.getByRole('log'));
    else fireEvent(window, new Event('resize'));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('removes the explanation and its timer when chat closes', () => {
    vi.useFakeTimers();
    const { unmount } = show(vi.fn(), 'general', recognized());
    fireEvent.click(screen.getByRole('button', { name: 'Astera supporter' }));
    unmount();
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => { vi.advanceTimersByTime(2_000); });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it.each(LANGUAGES)('explains both independent badges in %s', async (language) => {
    await i18n.changeLanguage(language);
    show(vi.fn(), 'general', recognized());
    fireEvent.click(screen.getByRole('button', { name: i18n.t('chat.supporterBadge') }));
    const supporter = i18n.t('chat.supporterExplanation');
    expect(supporter).not.toContain('chat.');
    expect(screen.getByRole('tooltip')).toHaveTextContent(supporter);
    fireEvent.click(screen.getByRole('button', { name: i18n.t('chat.previousSeasonPlace', { rank: 2 }) }));
    const podium = i18n.t('chat.previousSeasonExplanation', { rank: 2 });
    expect(podium).not.toContain('chat.');
    expect(screen.getByRole('tooltip')).toHaveTextContent(podium);
    expect(podium).toContain('2');
  });
});

/**
 * THE MESSAGES ON THE KIT (2026-11-16). The words are the brightest line in a bubble; the bubble is the
 * kit's glass with the speaker's corner cut, its tone a data mark the kit paints (yours, the clan's,
 * an admin's rose, a podium's metal, a supporter's teal); the time in the kit's figures; a quote in a
 * thin well; the clan's own lines a ship's-log strip between the bubbles.
 */
describe('the messages on the kit', () => {
  const OLD = /(^|\s)(text|bg|border|font|decoration)-v2-|rounded-(control|cell)|(^|\s)text-(micro|caption|body|label)(\s|$)|chat-admin|chat-supporter|rank-(gold|silver|copper)/;
  const oldPaint = (root: Element): string[] =>
    [root, ...root.querySelectorAll('[class]')].map((el) => el.getAttribute('class') ?? '').filter((name) => OLD.test(name));

  it('draws each message as a kit bubble on its side, in its tone, with no old paint', () => {
    show();
    const theirs = document.querySelector('[data-chat-message="one"]')!;
    const mine = document.querySelector('[data-chat-message="two"]')!;
    expect(theirs).toHaveClass('gk-bubble');
    expect(theirs).toHaveAttribute('data-side', 'other');
    expect(mine).toHaveAttribute('data-side', 'self');
    expect(mine).toHaveAttribute('data-tone', 'self');
    expect(theirs.querySelector('.gk-bubble__text')).toHaveTextContent('Merhaba galaksi');
    expect(theirs.querySelector('time')).toHaveClass('gk-num');
    expect(oldPaint(screen.getByRole('log'))).toEqual([]);
  });

  it('speaks your words in the clan’s blue in the clan room', () => {
    show(vi.fn(), 'clan', initial, undefined, false, [{ id: 'clan-mine', authorPlayerId: 'mine', username: 'Vantage', content: 'Geliyorum', createdAt: at, self: true }]);
    expect(document.querySelector('[data-chat-message="clan-mine"]')).toHaveAttribute('data-tone', 'clan');
  });

  it('logs the clan’s own lines on a kit strip, an alarm in the colour of harm', () => {
    show(vi.fn(), 'clan', initial, undefined, false, [{ id: 'clan-alarm', authorPlayerId: 'system', username: '', content: '', createdAt: at, self: false,
      event: { kind: 'ALARM', params: { hostName: 'Ayşe', hostPlanetName: 'Kuzgun', arriveAt: new Date(at.getTime() + 9 * 60_000).toISOString() } } }]);
    const line = document.querySelector('[data-chat-event="ALARM"]')!;
    expect(line).toHaveClass('gk-chatevent');
    expect(line).toHaveAttribute('data-tone', 'hostile');
    expect(oldPaint(screen.getByRole('log'))).toEqual([]);
  });
});
