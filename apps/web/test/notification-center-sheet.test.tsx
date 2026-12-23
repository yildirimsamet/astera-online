import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { NotificationCenterSheet } from '../src/screens/NotificationCenterSheet.js';
import type { NotificationCenter } from '../src/api/notificationCenterSchemas.js';

/** Bildirim Merkezi, docs/bildirim-merkezi-plani-2026-10-30.md. */
const caps = { notificationCenter: true, localNotifications: true };
vi.mock('../src/platform/runtime.js', () => ({ capabilities: () => caps }));

const world = { id: 'home', name: 'Earth', alloy: 5000, crystal: 5000, deuterium: 400 };
vi.mock('../src/api/queries.js', () => ({ usePlanet: () => ({ data: { planet: { id: world.id, name: world.name } }, dataUpdatedAt: 0 }) }));
vi.mock('../src/lib/projection.js', () => ({ useProjected: () => ({ alloy: world.alloy, crystal: world.crystal, deuterium: world.deuterium }) }));

const prices = { T3: 20, T5: 30, T15: 60, RADAR: 100 };
const fresh = (): NotificationCenter => ({
  built: true, wallet: 95, timing: 'T5', muted: [], buildCost: { alloy: 1510, crystal: 1133, deuterium: 0 },
  deuteriumPerHour: 12.5, prices: { incoming_attack: prices, incoming_strategic: { T3: 30, T5: 45, T15: 90, RADAR: 150 }, probe_detected: 20 },
  unfunded: 0, recent: [], freeUntil: null,
});
let view: NotificationCenter | undefined = fresh();
const build = vi.fn(); const fund = vi.fn(); const settings = vi.fn(); let queried: boolean[] = [];
const pending = { settings: false };
vi.mock('../src/api/notificationCenter.js', () => ({
  useNotificationCenter: (enabled: boolean) => { queried.push(enabled); return { data: enabled ? view : undefined, isPending: false, isError: false, refetch: vi.fn() }; },
  useBuildNotificationCenter: () => ({ mutate: build, isPending: false, error: null }),
  useFundNotificationCenter: () => ({ mutate: fund, isPending: false, error: null }),
  useNotificationCenterSettings: () => ({ mutate: settings, isPending: pending.settings, error: null }),
}));
const phone = { enabled: false, prefs: { build: true, research: true, ships: true, fleet: true } };
const enable = vi.fn(() => Promise.resolve(false)); const disable = vi.fn(); const setPrefs = vi.fn(); const allowExact = vi.fn();
const permission = { display: 'prompt', exact: 'granted' };
vi.mock('../src/platform/localNotifications.js', () => ({
  useLocalAlertSettings: () => phone,
  usePhonePermission: () => permission,
  allowExactLocalAlerts: () => { allowExact(); return Promise.resolve(); },
  enableLocalAlerts: () => enable(),
  disableLocalAlerts: () => { disable(); },
  setLocalAlertPrefs: (prefs: unknown) => { setPrefs(prefs); },
  wantLocalAlerts: () => { want(); },
}));
const want = vi.fn(); const door = { there: false, opens: true }; const openSettings = vi.fn();
vi.mock('../src/platform/phoneSettings.js', () => ({
  canOpenAlertSettings: () => door.there,
  openAlertSettings: () => { openSettings(); return Promise.resolve(door.opens); },
}));
const pushApi = { marker: 'api' };
vi.mock('../src/api/context.js', () => ({ useApi: () => pushApi }));
const connectPush = vi.fn((_api: unknown, _options: { locale: string; channelName: string; ask: boolean }) => Promise.resolve('on'));
const wanted = { on: true }; const setWanted = vi.fn((_api: unknown, on: boolean) => { wanted.on = on; return Promise.resolve(); });
vi.mock('../src/platform/push.js', () => ({ pushWanted: () => wanted.on, pushAvailable: () => true, setPushWanted: (api: unknown, on: boolean) => setWanted(api, on), connectPush: (api: unknown, options: { locale: string; channelName: string; ask: boolean }) => connectPush(api, options) }));
afterEach(() => {
  wanted.on = true; setWanted.mockClear();
  door.there = false; door.opens = true; openSettings.mockClear(); want.mockClear();
  connectPush.mockClear(); connectPush.mockImplementation(() => Promise.resolve('on'));
  phone.enabled = false; permission.display = 'prompt'; permission.exact = 'granted'; allowExact.mockClear(); enable.mockClear(); disable.mockClear(); setPrefs.mockClear(); caps.localNotifications = true;
  view = fresh(); caps.notificationCenter = true; queried = []; world.deuterium = 400; world.alloy = 5000;
  build.mockClear(); fund.mockClear(); settings.mockClear(); pending.settings = false;
});

/** The kit's hold from the keyboard: Enter arms it, a second Enter commits (`useHoldPress`). */
const hold = (name: RegExp): void => {
  const key = screen.getByRole('button', { name });
  fireEvent.keyDown(key, { key: 'Enter' }); fireEvent.keyDown(key, { key: 'Enter' });
};

// Plan 2026-11-06 Y8 (Faz 4.7): the first week after a landing pays every alert.
it('says the first week is free and how long is left', () => {
  view = { ...fresh(), built: false, freeUntil: new Date(Date.now() + (4 * 24 + 3) * 3_600_000).toISOString() };
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.getByTestId('alerts-free')).toHaveTextContent(/free for your first week · 5 days left/iu);
});
it('shows no free week when none is running', () => {
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.queryByTestId('alerts-free')).toBeNull();
});

it('offers the one-time build from the selected world and says what is short', () => {
  view = { ...fresh(), built: false };
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.getByText(/Paid from Earth/)).toBeInTheDocument();
  // Building spends: a tap only says how, the kit's one-second hold builds.
  fireEvent.click(screen.getByRole('button', { name: /^Build the center/ }));
  expect(build).not.toHaveBeenCalled();
  hold(/^Build the center/);
  expect(build).toHaveBeenCalledWith('home', expect.anything());
});

it('asks for notifications the moment the center is built, since it exists to reach the phone', () => {
  view = { ...fresh(), built: false };
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  hold(/^Build the center/);
  expect(connectPush).not.toHaveBeenCalled();
  const options = build.mock.calls[0]?.[1] as { onSuccess: () => void };
  options.onSuccess();
  expect(connectPush).toHaveBeenCalledWith(pushApi, { locale: 'en', channelName: 'Raid alerts', ask: true });
});

it('warns that raid alerts cannot reach a phone without notifications, and asks for them there', async () => {
  permission.display = 'prompt';
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  const card = document.querySelector('[data-push-off]');
  expect(card).toHaveTextContent("Raid alerts can't reach this phone");
  expect(card).toHaveTextContent(/no deuterium leaves the wallet/);
  expect(card?.querySelector('.gk-banner')).toHaveClass('gk-banner--warn');
  fireEvent.click(within(card as HTMLElement).getByRole('button', { name: 'Allow notifications' }));
  expect(connectPush).toHaveBeenCalledWith(pushApi, expect.objectContaining({ ask: true }));
  expect(await within(card as HTMLElement).findByRole('button', { name: 'Allow notifications' })).toBeEnabled();
});

it('points to the phone settings when Android will not ask again', async () => {
  permission.display = 'denied';
  connectPush.mockImplementation(() => Promise.resolve('denied'));
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Allow notifications' }));
  expect(await screen.findByText(/Allow notifications for Astera Online in the phone settings/)).toBeInTheDocument();
});

it('shows no push warning while the phone allows notifications, nor before the center is built', () => {
  permission.display = 'granted';
  const { unmount } = render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(document.querySelector('[data-push-off]')).toBeNull();
  unmount();
  permission.display = 'prompt';
  view = { ...fresh(), built: false };
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(document.querySelector('[data-push-off]')).toBeNull();
});

it('cannot build while the selected world is short, and the key says so', () => {
  view = { ...fresh(), built: false }; world.alloy = 100;
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.queryByRole('button', { name: /^Build the center/ })).toBeNull();
  expect(screen.getByRole('button', { name: 'Not enough resources' })).toBeDisabled();
  expect(screen.getByText('Select another world, or wait for resources to build up.')).toBeInTheDocument();
});

it('says how many attack alerts the wallet pays for, naming the chosen timing', () => {
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  // 95 at 30 a piece.
  expect(screen.getByText('Pays for 3 attack alerts at “5 minutes before it lands”')).toBeInTheDocument();
});

it('warns when the wallet cannot pay for the next alert and counts what was missed', () => {
  view = { ...fresh(), wallet: 10, unfunded: 2 };
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.getByText(/cannot pay for the next attack alert/)).toBeInTheDocument();
  expect(screen.getByText(/2 alerts were not sent in the last 24 hours/)).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Wallet' })).toHaveAttribute('data-short');
});

it('asks when an attack alert should arrive, as a setting with its price per alert', () => {
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  const group = screen.getByRole('radiogroup', { name: 'When should an attack alert reach you?' });
  expect(group).toHaveClass('gk-rate');
  expect(within(group).getAllByRole('radio').map(radio => radio.textContent)).toEqual([
    expect.stringContaining('3 minutes before it lands'), expect.stringContaining('5 minutes before it lands'),
    expect.stringContaining('15 minutes before it lands'), expect.stringContaining('As soon as radar sees it'),
  ]);
  expect(within(group).getByRole('radio', { checked: true })).toHaveTextContent('5 minutes before it lands');
  expect(within(group).getByRole('radio', { name: /As soon as radar sees it/ })).toHaveTextContent(/100\s*per alert/);
  fireEvent.click(within(group).getByRole('radio', { name: /15 minutes/ }));
  expect(settings).toHaveBeenCalledWith({ timing: 'T15' });
});

// E6 (owner 2026-11-17): the wallet's and the timing's rules sit behind their own ⓘ, not open under the figures.
it('says the one wallet pays for every alert, whatever the timing, one press away', () => {
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.queryByText(/One wallet pays for every alert/)).toBeNull();
  const wallet = screen.getByRole('region', { name: 'Wallet' });
  fireEvent.click(within(wallet).getByRole('button', { name: 'What is this?' }));
  expect(screen.getByText(/One wallet pays for every alert/)).toBeInTheDocument();
});

it('keeps why an earlier alert costs more behind the timing question’s ⓘ', () => {
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.queryByText(/The earlier the alert/)).toBeNull();
  fireEvent.click(screen.getAllByRole('button', { name: 'What is this?' }).at(-1)!);
  expect(screen.getByText(/The earlier the alert/)).toBeInTheDocument();
});

it('turns a paid kind off and on', () => {
  view = { ...fresh(), muted: ['incoming_strategic'] };
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.getByRole('switch', { name: /Strategic weapon/ })).toHaveAttribute('aria-checked', 'false');
  fireEvent.click(screen.getByRole('switch', { name: /Probe detected/ }));
  expect(settings).toHaveBeenCalledWith({ muted: ['incoming_strategic', 'probe_detected'] });
  fireEvent.click(screen.getByRole('switch', { name: /Strategic weapon/ }));
  expect(settings).toHaveBeenLastCalledWith({ muted: [] });
});

it('lets no second setting go out while one is on its way, so two taps cannot undo each other', () => {
  pending.settings = true;
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('switch', { name: /Probe detected/ }));
  fireEvent.click(screen.getByRole('radio', { name: /15 minutes/ }));
  expect(settings).not.toHaveBeenCalled();
});

it('says a transfer cannot be taken back before it, and transfers only on the hold', () => {
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.queryByText(/cannot be moved back/)).toBeNull();
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Deuterium to transfer' }), { target: { value: '150' } });
  expect(screen.getByText(/cannot be moved back/)).toBeInTheDocument();
  const key = screen.getByRole('button', { name: /^Transfer/ });
  expect(key).toHaveTextContent('150');
  // Owner 2026-11-14: the transfer takes the shortest hold, the kit's reversible weight.
  expect(key.style.getPropertyValue('--gk-hold-ms')).toBe('600ms');
  fireEvent.click(key);
  expect(fund).not.toHaveBeenCalled();
  hold(/^Transfer/);
  expect(fund).toHaveBeenCalledWith({ planetId: 'home', amount: 150 }, expect.anything());
});

it('refuses a transfer the selected world cannot cover or that is not a whole positive number', () => {
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  const amount = screen.getByRole('spinbutton', { name: 'Deuterium to transfer' });
  fireEvent.change(amount, { target: { value: '401' } });
  expect(screen.getByRole('button', { name: 'Not that much in store' })).toBeDisabled();
  for (const value of ['0', '-5', '2.5', '']) {
    fireEvent.change(amount, { target: { value } });
    expect(screen.getByRole('button', { name: 'Enter a whole amount' })).toBeDisabled();
  }
  expect(screen.queryByRole('button', { name: /^Transfer/ })).toBeNull();
});

it('offers no alert-count picks, only the whole store', () => {
  world.deuterium = 70;
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.queryByRole('button', { name: /^\d+ alerts?$/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'All' }));
  expect(screen.getByRole('spinbutton', { name: 'Deuterium to transfer' })).toHaveValue(70);
});

it('shows what the wallet becomes and how many attack alerts that pays for, as the amount is typed', () => {
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  const amount = screen.getByRole('spinbutton', { name: 'Deuterium to transfer' });
  expect(screen.queryByText(/Wallet after/)).toBeNull();
  // 95 + 150 = 245, at 30 a piece.
  fireEvent.change(amount, { target: { value: '150' } });
  expect(screen.getByText('Wallet after: 245 · enough for 8 attack alerts at this timing')).toBeInTheDocument();
  fireEvent.change(amount, { target: { value: '401' } });
  expect(screen.queryByText(/Wallet after/)).toBeNull();
});

it('lists recent alerts with what each one cost', () => {
  view = { ...fresh(), recent: [
    { kind: 'incoming_attack', status: 'SENT', price: 30, sendAt: new Date('2026-10-30T10:00:00Z'), payload: { targetPlanetName: 'Earth' } },
    { kind: 'probe_detected', status: 'UNFUNDED', price: 20, sendAt: new Date('2026-10-30T09:00:00Z'), payload: { targetPlanetName: 'Mars' } },
    { kind: 'incoming_attack', status: 'CANCELLED', price: null, sendAt: new Date('2026-10-30T08:00:00Z'), payload: {} },
    { kind: 'incoming_attack', status: 'NO_DEVICE', price: null, sendAt: new Date('2026-10-30T07:00:00Z'), payload: {} },
  ] };
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  const ledger = screen.getByRole('list', { name: 'Recent alerts' });
  const rows = within(ledger).getAllByRole('listitem');
  expect(rows).toHaveLength(4);
  expect(rows[0]).toHaveTextContent('Sent');
  expect(rows[0]).toHaveTextContent('−30');
  expect(rows[1]).toHaveTextContent('Wallet short');
  expect(rows[2]).toHaveTextContent('Nothing taken');
  // Owner 2026-11-10: an alert no phone received is not paid for, and the row says so.
  expect(rows[3]).toHaveTextContent('Not delivered');
  expect(rows[3]).not.toHaveTextContent('−');
});

it('says an alert no phone received costs nothing', () => {
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.getByText('If no phone receives an alert, no deuterium is taken.')).toBeInTheDocument();
});

it('names the radiation bomb among strategic weapons and the half-hour spacing of probe alerts', () => {
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.getByText(/Death Star or radiation bomb/)).toBeInTheDocument();
  expect(screen.getByText(/at most once every 30 minutes/)).toBeInTheDocument();
});

it('offers the free phone alerts in the app, asking the phone only when switched on', async () => {
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  const master = screen.getByRole('switch', { name: 'Alert me when orders finish' });
  expect(master).toHaveAttribute('aria-checked', 'false');
  expect(screen.queryByRole('switch', { name: 'Research' })).not.toBeInTheDocument();
  enable.mockImplementationOnce(() => { permission.display = 'denied'; return Promise.resolve(false); });
  fireEvent.click(master);
  expect(enable).toHaveBeenCalledOnce();
  expect(await screen.findByText(/did not allow notifications/)).toBeInTheDocument();
});

it('reads as off while the phone has not been asked, though the alerts are on by default, and asks when switched on', () => {
  phone.enabled = true; permission.display = 'prompt';
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  const master = screen.getByRole('switch', { name: 'Alert me when orders finish' });
  expect(master).toHaveAttribute('aria-checked', 'false');
  expect(screen.queryByRole('switch', { name: 'Research' })).not.toBeInTheDocument();
  fireEvent.click(master);
  expect(enable).toHaveBeenCalledOnce();
  expect(disable).not.toHaveBeenCalled();
});

it('says when the phone settings have blocked alerts the player had on', () => {
  phone.enabled = true; permission.display = 'denied';
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.getByText(/turned off in the phone settings/)).toBeInTheDocument();
});

// Owner 2026-12-23: a player may not find the phone's own switch, so the warning opens it.
it('opens the phone settings from the warning that they block alerts', () => {
  phone.enabled = true; permission.display = 'denied'; door.there = true; view = { ...fresh(), built: false };
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.queryByText(/Settings > Apps/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Open phone settings' }));
  expect(openSettings).toHaveBeenCalledOnce();
  expect(want).toHaveBeenCalledOnce();
});
it('names the way to the switch where the app cannot open it', () => {
  phone.enabled = true; permission.display = 'denied'; view = { ...fresh(), built: false };
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.queryByRole('button', { name: 'Open phone settings' })).toBeNull();
  expect(screen.getByText(/Settings > Apps > Astera Online > Notifications/)).toBeInTheDocument();
});
it('names the way when the phone settings did not open', async () => {
  phone.enabled = true; permission.display = 'denied'; door.there = true; door.opens = false; view = { ...fresh(), built: false };
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Open phone settings' }));
  expect(await screen.findByText(/Settings > Apps > Astera Online > Notifications/)).toBeInTheDocument();
});
it('leads a blocked, built center straight to the phone settings, not to a question Android will not ask', () => {
  permission.display = 'denied'; door.there = true;
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  const card = within(document.querySelector<HTMLElement>('[data-push-off]')!);
  expect(card.queryByRole('button', { name: 'Allow notifications' })).toBeNull();
  fireEvent.click(card.getByRole('button', { name: 'Open phone settings' }));
  expect(openSettings).toHaveBeenCalledOnce();
  expect(connectPush).not.toHaveBeenCalled();
});

it('warns, in its own card, when the phone would deliver alerts late, and offers the fix there', () => {
  phone.enabled = true; permission.display = 'granted'; permission.exact = 'denied';
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  const card = document.querySelector<HTMLElement>('[data-local-late]');
  expect(card).toHaveTextContent('Alerts can come late');
  expect(card?.querySelector('.gk-banner')).toHaveClass('gk-banner--warn');
  expect(card).toHaveTextContent(/up to an hour/);
  fireEvent.click(within(card!).getByRole('button', { name: 'Allow on-time alerts' }));
  expect(allowExact).toHaveBeenCalledOnce();
});

it('says nothing about permissions while all is well', () => {
  phone.enabled = true; permission.display = 'granted';
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.queryByText(/phone settings/)).not.toBeInTheDocument();
  expect(document.querySelector('[data-local-late]')).toBeNull();
});

it('turns a free category off and the whole thing off', () => {
  phone.enabled = true; permission.display = 'granted';
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('switch', { name: 'Research' }));
  expect(setPrefs).toHaveBeenCalledWith({ build: true, research: false, ships: true, fleet: true });
  fireEvent.click(screen.getByRole('switch', { name: 'Alert me when orders finish' }));
  expect(disable).toHaveBeenCalledOnce();
});

it('shows the free phone alerts before the center is built', () => {
  view = { ...fresh(), built: false };
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(screen.getByRole('switch', { name: 'Alert me when orders finish' })).toBeInTheDocument();
});

it('stands on the kit: the transmitter in the sheet’s head, the paid kinds on its plates', () => {
  view = { ...fresh(), built: false };
  render(<NotificationCenterSheet onClose={vi.fn()} />);
  expect(document.querySelector('.gk-sheet__head .gk-sheet__art')).toHaveAttribute('src', '/assets/images/general/notification_center_1.webp');
  const kinds = screen.getByRole('list', { name: 'Radar alerts' });
  expect(kinds).toHaveClass('gk-ledger');
  expect(within(kinds).getAllByRole('listitem')).toHaveLength(3);
});

/** v2 (owner 2026-12-24): battle news is free, so no wallet and nothing to build. The server refuses both there. */
it('in v2 offers no center to build and no wallet, says what is sent and when it is quiet, and keeps the phone alerts', () => {
  permission.display = 'granted';
  render(<NotificationCenterSheet v2 onClose={vi.fn()} />);
  expect(queried.every(on => !on)).toBe(true);
  expect(document.querySelector('.gk-wallet, .gk-center__build')).toBeNull();
  expect(document.querySelector('[data-notification-center]')).toHaveTextContent(/free/);
  expect(document.querySelector('[data-notification-center]')).toHaveTextContent(/23:00/);
  expect(document.querySelector('[data-notification-center]')).not.toHaveTextContent(/deuterium/i);
  expect(screen.getByText('Order reminders')).toBeInTheDocument();
});

it('in v2 switches battle news off and on for this phone', async () => {
  permission.display = 'granted';
  render(<NotificationCenterSheet v2 onClose={vi.fn()} />);
  const news = screen.getByRole('switch', { name: 'Send battle news' });
  expect(news).toBeChecked();
  fireEvent.click(news);
  expect(setWanted).toHaveBeenCalledWith(pushApi, false);
  expect(news).not.toBeChecked();
  fireEvent.click(news);
  await vi.waitFor(() => { expect(connectPush).toHaveBeenCalledWith(pushApi, expect.objectContaining({ ask: true })); });
  expect(news).toBeChecked();
});

it('in v2 warns that battle news cannot reach a phone without permission, and asks for it there', () => {
  permission.display = 'prompt';
  render(<NotificationCenterSheet v2 onClose={vi.fn()} />);
  expect(document.querySelector('[data-push-off]')).not.toHaveTextContent(/deuterium/i);
  fireEvent.click(screen.getByRole('button', { name: 'Allow notifications' }));
  expect(connectPush).toHaveBeenCalledWith(pushApi, expect.objectContaining({ ask: true }));
});
