import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SHIPS, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { ApiError } from '../src/api/client.js';
import { keys } from '../src/api/keys.js';
import { analyticsCommand } from '../src/api/analyticsCommands.js';
import type { MiningRun, NotificationView, PendingThread } from '../src/api/schemas.js';
import { baseSignalsSchema, type BaseSignal } from '../src/api/v2Schemas.js';
import { BaseSignals } from '../src/galaxy/BaseSignals.js';
import { SignalFocus } from '../src/galaxy/SignalFocus.js';
import { signalSizes } from '../src/galaxy/signalSizes.js';
import { tagHeight, tagLook, tagTall } from '../src/galaxy/tagSize.js';
import { BaseSignalChip } from '../src/screens/BaseSignalHud.js';
import i18n from '../src/i18n/index.js';
import { firstSignal, firstSignalMet, minerBackAt } from '../src/lib/baseSignal.js';
import { flightRecallInput, flightTitle } from '../src/lib/flights.js';
import { describeNotification, signalFamily } from '../src/lib/notifications.js';
import { readsForPrivateEvent } from '../src/session/shardEvents.js';
import { cardOf } from '../src/v2base/cardModel.js';
import { InfoSheet } from '../src/v2base/InfoSheet.js';
import { UpgradeSheet } from '../src/v2base/UpgradeSheet.js';
import { infoOf } from '../src/v2base/infoModel.js';

/** SIGNALS NEAR THE BASE (owner 2026-12-26, docs/v2-buyume/faz-09-sinyal.md): shown as far as the radar's level reads them. */
const api = vi.hoisted(() => ({ baseSignals: vi.fn() }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/v2base/BuildingFigure.js', () => ({ BuildingFigure: () => null }));
/** The thing and its tag need a WebGL canvas; what they are asked to be is the marker's to say. */
vi.mock('../src/galaxy/SignalThing.js', () => ({ SignalThing: ({ look, onPick }: { look: string | null; onPick: () => void }) => <i data-thing={look ?? 'NONE'} onClick={onPick} /> }));
vi.mock('../src/galaxy/SceneTag.js', () => ({ SceneTag: ({ name, time, emblem }: { name: string; time: string; emblem?: string }) => <b data-tag={emblem ?? ''}>{`${name}|${time}`}</b> }));
const { useBaseSignals } = await import('../src/api/queries.js');

const NOW = Date.now();
const MIN = 60_000;
const at = (minutes: number) => new Date(NOW + minutes * MIN);
const signal = (over: Partial<BaseSignal> = {}): BaseSignal => ({ id: 's-1', at: { x: 400, y: 0, z: 0 }, status: 'open', appearedAt: at(-20), expiresAt: at(100.5), minutes: 8, ...over });
const FUEL: Partial<BaseSignal> = { kind: 'FUEL', amount: { deuterium: 28 } };

beforeEach(async () => { localStorage.clear(); await i18n.changeLanguage('tr'); });
afterEach(async () => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); await i18n.changeLanguage('en'); });

describe('the server’s answer', () => {
  it('reads what each radar level leaves in it', () => {
    const wire = { id: 's-1', at: { x: 1, y: 2, z: 3 }, status: 'open', appearedAt: at(0).toISOString(), expiresAt: at(120).toISOString(), minutes: 8 };
    const [unknown, kind, all] = [{}, { kind: 'CARGO' }, { kind: 'CARGO', amount: { alloy: 5, crystal: 4 } }].map((more) => baseSignalsSchema.parse({ radar: 1, signals: [{ ...wire, ...more }] }).signals[0]!);
    expect([unknown!.kind, unknown!.amount]).toEqual([undefined, undefined]);
    expect([kind!.kind, kind!.amount]).toEqual(['CARGO', undefined]);
    expect(all!.amount).toEqual({ alloy: 5, crystal: 4 });
    expect(baseSignalsSchema.parse({ radar: 4, signals: [{ ...wire, kind: 'WRECK', amount: { ship: 'SWARM' } }] }).signals[0]!.amount).toEqual({ ship: 'SWARM' });
  });

  const Probe = ({ enabled = true }: { enabled?: boolean }) => { const q = useBaseSignals(enabled); return <p>{q.isError ? 'none' : String(q.data?.signals.length ?? '…')}</p>; };
  const show = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

  it('a server from before signals: none, asked once', async () => {
    api.baseSignals.mockRejectedValue(new ApiError('NOT_FOUND', 'Not found', 404));
    show(<Probe />);
    await waitFor(() => { expect(screen.getByText('none')).toBeInTheDocument(); });
    expect(api.baseSignals).toHaveBeenCalledTimes(1);
  });

  it('is not asked outside the base game', () => {
    show(<Probe enabled={false} />);
    expect(api.baseSignals).not.toHaveBeenCalled();
  });

  it('a radar that rises and a flight that turns are read again; what came home is in the store', () => {
    expect(readsForPrivateEvent('private:sensors', true)).toContain(keys.unknownSignals);
    expect(readsForPrivateEvent('private:unknown-signal', true)).toEqual(expect.arrayContaining([keys.unknownSignals, keys.v2Base]));
    // What it found is said the moment it is there: the news is read again, and a fresh one is a toast (`useLiveAlerts`).
    expect(readsForPrivateEvent('private:unknown-signal', true)).toContain(keys.notifications);
    expect(readsForPrivateEvent('private:unknown-signal')).not.toContain(keys.v2Base);
  });
});

describe('the marker', () => {
  const marker = (s: BaseSignal, focusedId: string | null = null) => {
    const onSelect = vi.fn();
    render(<BaseSignals signals={[s]} focusedId={focusedId} onSelect={onSelect} />);
    return onSelect;
  };
  const tag = () => document.querySelector('[data-tag]')?.textContent ?? null;
  const thing = () => document.querySelector('[data-thing]')?.getAttribute('data-thing') ?? null;

  it('says as much as is known: nothing, the kind, the amount', () => {
    const said = (s: BaseSignal) => { marker(s); const words = tag()!.split('|')[0]; cleanup(); return words; };
    expect(said(signal())).toBe('Bilinmeyen sinyal');
    expect(said(signal({ kind: 'FUEL' }))).toBe('Yakıt tankı');
    expect(said(signal(FUEL))).toBe('Yakıt tankı · 28');
    expect(said(signal({ kind: 'CARGO', amount: { alloy: 3_000, crystal: 2_200 } }))).toMatch(/^Kargo · 5[.,]2/);
    expect(said(signal({ kind: 'WRECK', amount: { ship: 'SWARM' } }))).toBe(`Terk edilmiş gemi · ${i18n.t('base2.ships.SWARM')}`);
  });

  /** Design audit 2026-12-30 (B8): it was a flat icon, and a bare time beside it. */
  it('is a thing in the galaxy as far as the radar knows it: an unknown one is the same whatever it holds, an empty echo is no thing', () => {
    for (const [kind, look] of [[undefined, 'ECHO'], ['CARGO', 'CARGO'], ['FUEL', 'FUEL'], ['WRECK', 'WRECK'], ['EMPTY', 'NONE']] as const) {
      marker(signal(kind ? { kind } : {}));
      expect([kind, thing()]).toEqual([kind, look]);
      cleanup();
    }
  });

  /** Owner 2026-12-31: boxes, brackets and words over the picture stayed as large as near when the camera went away. */
  it('is all in the scene: its tag is the pirates\' tag without their skull, and nothing of it is laid over the picture', () => {
    marker(signal());
    expect(document.querySelector('[data-tag]')!.getAttribute('data-tag')).toBe('');
    expect(document.querySelectorAll('button, p, div[class]')).toHaveLength(0);
  });
  it('counts down while it waits; with the Prospector on its way, the flight has the time and the tag only the name', () => {
    marker(signal());
    expect(tag()).toMatch(/\|1 sa 40 dk$/);
    cleanup();
    marker(signal({ status: 'outbound', departAt: at(-4.5), arriveAt: at(3.5) }));
    expect(tag()).toBe('Bilinmeyen sinyal|');
  });
  it('selected, its card says all of this and the tag is gone', () => {
    marker(signal(), 's-1');
    expect(tag()).toBeNull();
    expect(thing()).toBe('ECHO');
  });

  it('goes with the galaxy: near, its echo runs out from round it; far, thing and tag are gone and a small echo is left to find and touch', () => {
    const near = signalSizes(120), far = signalSizes(4);
    expect(near.echo).toBeGreaterThan(120);
    expect(near.hit).toBeGreaterThanOrEqual(120);
    expect(far.echo).toBeLessThanOrEqual(30);
    expect(far.echo).toBeGreaterThanOrEqual(20);
    expect(far.hit).toBeGreaterThanOrEqual(36);
    expect(tagLook(4, tagTall(false)).alpha).toBe(0);
    // One size of writing for every tag: the plate alone, without the air for an emblem.
    expect(tagHeight(false) / tagTall(false)).toBeCloseTo(tagHeight(true) / tagTall(true), 9);
  });

  it('a press opens it; one whose time is up or whose Prospector has been there is not drawn', () => {
    const onSelect = marker(signal());
    fireEvent.click(document.querySelector('[data-thing]')!);
    expect(onSelect).toHaveBeenCalledWith('s-1');
    cleanup();
    for (const gone of [signal({ expiresAt: at(-1) }), signal({ status: 'returning', arriveAt: at(-1), returnAt: at(7) }), signal({ status: 'recalled', arriveAt: at(3), returnAt: at(2) })]) {
      marker(gone);
      expect(thing()).toBeNull();
      cleanup();
    }
    marker(signal({ status: 'outbound', expiresAt: at(-1), arriveAt: at(3) }));
    expect(thing()).toBe('ECHO');
  });

  it('the first one ever is the first until it is opened', () => {
    expect(firstSignal('s-1')).toBe(true);
    expect(firstSignal('s-1')).toBe(true);
    // The next signal is not the first, whether or not the first was opened.
    expect(firstSignal('s-2')).toBe(false);
    firstSignalMet();
    expect(firstSignal('s-1')).toBe(false);
  });
});

describe('the card', () => {
  const card = (s: BaseSignal, over: Partial<Parameters<typeof SignalFocus>[0]> = {}) => {
    const [onSend, onRecall] = [vi.fn(), vi.fn()];
    render(<SignalFocus signal={s} now={NOW} miner="HOME" backAt={null} bayFree room={{ ALLOY: 4_000, CRYSTAL: 3_000, DEUTERIUM: 80 }} hangar={5} busy={false}
      open onToggle={vi.fn()} onClose={vi.fn()} onSend={onSend} onRecall={onRecall} {...over} />);
    return { onSend, onRecall };
  };
  const words = () => document.querySelector('[data-focus-rail]')?.textContent ?? '';

  /** Owner 2026-12-31: over the picture the line lay on the pirates beside it. */
  it('the first one ever says what to do with it, on its card', () => {
    const LINE = 'Radarın bir sinyal buldu. Kazıcını gönder, içinde ne olduğunu gör.';
    card(signal(), { first: true, open: false });
    expect(words()).toContain(LINE);
    cleanup();
    card(signal(), { first: true });
    expect(words()).toContain(LINE);
    cleanup();
    // A radar that has told the amount leaves nothing to go and see; an echo known to be empty asks for nothing.
    card(signal(FUEL), { first: true });
    expect(words()).toContain('Radarın bir sinyal buldu. Kazıcını gönder, içindekini getirsin.');
    cleanup();
    card(signal({ kind: 'EMPTY' }), { first: true });
    expect(words()).not.toContain('Radarın bir sinyal buldu');
    cleanup();
    card(signal());
    expect(words()).not.toContain(LINE);
  });

  it('radar 1: unknown, the time left, the flight, and that radar 2 shows the kind', () => {
    const { onSend } = card(signal());
    expect(words()).toContain('Bilinmeyen sinyal');
    expect(words()).toContain('Radar 2: türünü gösterir');
    expect(words()).not.toContain('Radar 4');
    // Whatever it holds, how much room there is stands here before the press.
    expect(document.querySelector('[data-signal-room]')?.textContent).toBe('Depondaki boş yer: 4K alaşım, 3K kristal ve 80 Döteryum. Sığmayan kaybolur.');
    fireEvent.click(screen.getByRole('button', { name: /Kazıcıyı gönder/ }));
    expect(onSend).toHaveBeenCalledOnce();
  });

  it('has a picture of what is known, and says what its time is', () => {
    const art = () => document.querySelector('.gk-focus__toggle img')?.getAttribute('src') ?? null;
    for (const [kind, file] of [[undefined, 'echo'], ['CARGO', 'cargo'], ['FUEL', 'fuel'], ['WRECK', 'wreck']] as const) {
      card(signal(kind ? { kind } : {}), { open: false });
      expect(art()).toBe(`/assets/v2base/signals/${file}.webp`);
      expect(existsSync(join(process.cwd(), 'public', art()!))).toBe(true);
      expect(words()).toContain('1 sa 40 dk sonra kaybolur');
      cleanup();
    }
    card(signal({ kind: 'EMPTY' }), { open: false });
    expect(art()).toBeNull();
  });

  it('radar 2 and 3: the kind, and that radar 4 shows the amount', () => {
    card(signal({ kind: 'FUEL' }));
    expect(words()).toContain('Yakıt tankı');
    expect(words()).toContain('Radar 4: miktarını gösterir');
    expect(document.querySelector('[data-signal-room]')?.textContent).toMatch(/80/);
    expect(document.querySelector('[data-signal-room]')?.textContent).not.toMatch(/alaşım/i);
  });

  it('radar 4: the amount, what would not fit, and nothing left for the radar to show', () => {
    card(signal({ kind: 'FUEL', amount: { deuterium: 100 } }));
    expect(words()).toMatch(/100/);
    expect(words()).not.toMatch(/Radar \d/);
    const room = () => document.querySelector('[data-signal-room]');
    expect(room()?.textContent).toMatch(/80 Döteryum.*20 Döteryum sığmaz/);
    expect(room()).toHaveAttribute('data-tone', 'warn');
    cleanup();
    card(signal(FUEL));
    expect(room()?.textContent).toMatch(/80 Döteryum\. Hepsi sığar/);
  });

  it('an empty echo says so, at any level that knows', () => {
    card(signal({ kind: 'EMPTY' }));
    expect(words()).toContain('Boş yankı');
    expect(words()).not.toMatch(/Radar \d/);
    expect(document.querySelector('[data-signal-room]')).toBeNull();
  });

  it('a derelict: whether the hangars have room for it', () => {
    card(signal({ kind: 'WRECK', amount: { ship: 'SWARM' } }), { hangar: 0 });
    expect(document.querySelector('[data-signal-room]')?.textContent).toMatch(/yer yok/);
    expect(document.querySelector('[data-signal-room]')?.textContent).toMatch(/30/);
    cleanup();
    card(signal({ kind: 'WRECK', amount: { ship: 'SWARM' } }), { hangar: 5 });
    expect(document.querySelector('[data-signal-room]')?.textContent).not.toMatch(/yer yok/);
  });

  it.each(['HOOK', 'MIRROR', 'COLOSSUS'] as const)('a derelict %s has its name and its picture, and needs its own room', (ship) => {
    card(signal({ kind: 'WRECK', amount: { ship } }), { hangar: SHIPS[ship].housing - 1 });
    const holds = document.querySelector('.base-signal-holds')!, art = holds.querySelector('img')!.getAttribute('src')!;
    expect(holds.textContent).toContain(i18n.t(`base2.ships.${ship}`));
    expect(existsSync(join(process.cwd(), 'public', art.replace(/\?.*$/, '')))).toBe(true);
    expect(document.querySelector('[data-signal-room]')?.textContent).toMatch(/yer yok/);
    cleanup();
    card(signal({ kind: 'WRECK', amount: { ship } }), { hangar: SHIPS[ship].housing });
    expect(document.querySelector('[data-signal-room]')?.textContent).not.toMatch(/yer yok/);
  });

  it('folded, it shows its one key too: to send, and to call back; why it cannot go stands on it', () => {
    const { onSend } = card(signal(), { open: false });
    fireEvent.click(screen.getByRole('button', { name: /Kazıcıyı gönder/ }));
    expect(onSend).toHaveBeenCalledOnce();
    expect(document.querySelector('[data-signal-room]')).toBeNull();
    cleanup();
    card(signal({ status: 'outbound', arriveAt: at(3.5), departAt: at(-4.5) }), { open: false, miner: 'OUT', backAt: at(11.5) });
    expect(screen.getByRole('button', { name: /^Kazıcıyı geri çağır/ })).toBeInTheDocument();
    cleanup();
    card(signal(), { open: false, miner: 'OUT', backAt: at(12.5) });
    expect(screen.getByRole('button', { name: /12 dk \d+ sn sonra döner/ })).toBeDisabled();
  });

  it('says why it cannot go: the Prospector is out until then, there is none, every bay is taken', () => {
    const refusal = (over: Partial<Parameters<typeof SignalFocus>[0]>) => { cleanup(); card(signal(), over); return screen.getByRole('button', { name: /Kazıcı|yuva/ }); };
    const out = refusal({ miner: 'OUT', backAt: at(12.5) });
    expect(out).toBeDisabled();
    expect(out.textContent).toMatch(/12 dk \d+ sn sonra döner/);
    expect(refusal({ miner: 'NONE' }).textContent).toContain(i18n.t('base2.items.MINING_DOCK'));
    expect(refusal({ bayFree: false }).textContent).toContain('yuva');
  });

  it('on its way: when it is there, and it can be called back', () => {
    card(signal({ status: 'outbound', arriveAt: at(3.5), departAt: at(-4.5) }), { miner: 'OUT', backAt: at(11.5) });
    expect(words()).toMatch(/3 dk \d+ sn/);
    expect(screen.queryByRole('button', { name: /Kazıcıyı gönder/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Kazıcıyı geri çağır/ })).toBeInTheDocument();
  });

  it('never judges it, in any language', async () => {
    for (const lng of ['tr', 'en', 'de', 'fr', 'es', 'ja']) {
      await i18n.changeLanguage(lng);
      cleanup();
      card(signal(FUEL));
      expect(words()).not.toMatch(/değer|worth|lohnt|vaut|merece|価値|base2\.|\{\{/);
    }
  });
});

describe('the chip among the galaxy’s events', () => {
  it.each([['tr', 'Sinyal'], ['en', 'Signal'], ['de', 'Signal'], ['fr', 'Signal'], ['es', 'Señal'], ['ja', '信号']])('is named in %s', async (lng, name) => {
    await i18n.changeLanguage(lng);
    const onFocus = vi.fn();
    render(<BaseSignalChip data={{ radar: 1, signals: [signal()] }} onFocus={onFocus} onDetected={vi.fn()} />);
    expect(document.querySelector('[data-base-signal-chip] .gk-status')?.textContent).toMatch(new RegExp(`^${name} · .*\\d`));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name} · `) }));
    expect(onFocus).toHaveBeenCalledWith('s-1');
  });
});

describe('where the one Prospector is', () => {
  const run = (over: Partial<MiningRun>): MiningRun => ({ id: 'r', targetKind: 'asteroid', asteroidId: null, debrisFieldId: null, status: 'outbound', craft: 1, departAt: at(-2), arriveAt: at(3), homeAt: null,
    intercept: { x: 0, y: 0, z: 0 }, minedAlloy: 0, minedCrystal: 0, minedDeuterium: 0, ...over });

  it('is back as long after its target as it took to get there, or when the flight home says', () => {
    expect(minerBackAt([], [])).toBeNull();
    expect(minerBackAt([run({})], [])).toEqual(at(8));
    expect(minerBackAt([run({ status: 'returning', homeAt: at(4) })], [])).toEqual(at(4));
    expect(minerBackAt([run({ status: 'done', homeAt: at(-4) })], [])).toBeNull();
    expect(minerBackAt([], [signal({ status: 'outbound', departAt: at(-2), arriveAt: at(6) })])).toEqual(at(14));
    expect(minerBackAt([], [signal({ status: 'recalled', returnAt: at(1) }), signal()])).toEqual(at(1));
  });
});

describe('its flight and its news', () => {
  const thread = (leg: 'outbound' | 'return', fleet: PendingThread['fleet']): PendingThread => ({ id: 's-1', kind: 'unknown_signal', targetName: 'UNKNOWN_SIGNAL', leg, arriveAt: at(5), minutesRemaining: 5, recallable: leg === 'outbound', ...(fleet ? { fleet } : {}) });

  it('is the Prospector’s, and is called back on the base game’s own road; the old game’s keeps its own', () => {
    expect(flightTitle(thread('outbound', { PROSPECTOR: 1 }))).toBe('Kazıcı → sinyal');
    expect(flightTitle(thread('return', { PROSPECTOR: 1 }))).toBe('Kazıcı sinyalden dönüyor');
    expect(flightTitle(thread('outbound', { DART: 1, COURIER: 1 }))).toBe('Filon → bilinmeyen sinyal');
    expect(flightRecallInput(thread('outbound', { PROSPECTOR: 1 }), NOW)).toEqual({ missionId: 's-1', baseSignal: true });
    expect(flightRecallInput(thread('outbound', { DART: 1, COURIER: 1 }), NOW)).toEqual({ missionId: 's-1', unknownSignal: true });
  });

  const note = (kind: NotificationView['kind'], payload: Record<string, unknown>): NotificationView => ({ id: 'n', kind, refId: 's-1', at: new Date(NOW), payload, seen: false });
  const found = (find: Record<string, unknown>) => note('unknown_signal_result', { signalId: 's-1', find, returnAt: at(8).toISOString() });
  const line = (n: NotificationView) => describeNotification(n, NOW);

  it('what was found, in one line', () => {
    expect(line(found({ kind: 'FUEL', deuterium: 28 }))).toBe('Sinyal: yakıt tankı, 28 Döteryum yolda');
    expect(line(found({ kind: 'EMPTY' }))).toBe('Sinyal boş çıktı');
    expect(line(found({ kind: 'CARGO', alloy: 300, crystal: 200 }))).toMatch(/^Sinyal: kargo, 300 .* 200 .* yolda$/);
    expect(line(found({ kind: 'WRECK', ship: 'SWARM', damageBp: 4_000 }))).toBe(`Sinyal: terk edilmiş gemi, ${i18n.t('base2.ships.SWARM')} yolda`);
    expect(signalFamily(found({ kind: 'FUEL', deuterium: 28 }))).toBe('gain');
    expect(signalFamily(found({ kind: 'EMPTY' }))).toBe('note');
  });

  it('what came home: the find, what had no room, the derelict and why it was broken up, or nothing', () => {
    const home = (more: Record<string, unknown>) => line(note('fleet_returned', { trip: 'signal', craft: 1, alloy: 0, crystal: 0, deuterium: 0, ...more }));
    expect(home({ deuterium: 28 })).toMatch(/Kazıcı.*28 Döteryum/);
    expect(home({ deuterium: 10, wasted: 18 })).toMatch(/10 Döteryum.*18/);
    expect(home({ wasted: 18 })).toMatch(/18/);
    expect(home({})).toMatch(/boş/);
    expect(home({ recalled: true })).toMatch(/geri çağ/);
    expect(home({ wreck: 'SWARM' })).toContain(i18n.t('base2.ships.SWARM'));
    expect(home({ wreck: 'SWARM', scrapped: true, alloy: 15 })).toMatch(/yer yok.*15/);
  });

  it('a send is counted by its name', () => {
    expect(analyticsCommand('/api/v2/signals/:id/launch')).toBe('unknown_signal');
    expect(analyticsCommand('/api/v2/signals/00000000-0000-4000-8000-000000000001/recall')).toBe('recall');
  });
});

describe('the Radar Station’s own card', () => {
  const SIGNALS = ['signalFound', 'signalKind', 'signalAmount'];
  const notes = (level: number) => infoOf('RADAR_STATION', level).notes.filter((n) => SIGNALS.includes(n.key)).map((n) => [n.key, n.level]);

  it('says what its level shows of a signal, and which level shows the rest', () => {
    expect(notes(1)).toEqual([['signalFound', undefined], ['signalKind', 2], ['signalAmount', 4]]);
    expect(notes(2)).toEqual([['signalFound', undefined], ['signalKind', undefined], ['signalAmount', 4]]);
    expect(notes(4)).toEqual([['signalFound', undefined], ['signalKind', undefined], ['signalAmount', undefined]]);
  });

  it('is drawn on its information', () => {
    render(<InfoSheet type="RADAR_STATION" level={1} onClose={vi.fn()} />);
    expect(screen.getByText('Sinyalin türünü söyler').textContent).toBe('Seviye 2 · Sinyalin türünü söyler');
  });

  it('the upgrade says what the next level shows, and nothing where it shows nothing new', () => {
    const upgrade = (level: number) => {
      cleanup();
      const start = starterBase(NOW);
      const doc: BaseDoc = { ...start, econ: { ...start.econ, buildings: [...start.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 8 } : b)), { id: 'rs', type: 'RADAR_STATION', level }] }, placed: { ...start.placed, rs: { x: 8, y: 8 } } };
      render(<UpgradeSheet type="RADAR_STATION" card={cardOf(doc, 'rs', NOW)!} held={{ ALLOY: 1e7, CRYSTAL: 1e7, DEUTERIUM: 1e5 }} gems={0} onConfirm={vi.fn()} onClose={vi.fn()} />);
      return document.body.textContent;
    };
    expect(upgrade(1)).toContain('Sinyalin türünü söyler');
    expect(upgrade(1)).not.toContain('Sinyalin miktarını söyler');
    expect(upgrade(2)).not.toMatch(/Sinyalin/);
    expect(upgrade(3)).toContain('Sinyalin miktarını söyler');
  });
});
