import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { NotificationView } from '../src/api/schemas.js';
import { useLiveAlerts } from '../src/session/useLiveAlerts.js';
import { dispatchAttention, resetAttentionForTests } from '../src/shell/attention/store.js';

let notifications: NotificationView[] = [];
const say = vi.fn();
vi.mock('../src/api/queries.js', () => ({ useNotifications: () => ({ data: { notifications } }) }));
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => say }));
const telemetry = vi.hoisted(() => ({ observe: vi.fn(), analyticsRecording: vi.fn(() => true), ANALYTICS_READY_EVENT: 'astera:analytics-ready' }));
vi.mock('../src/lib/playerAnalytics/runtime.js', () => telemetry);
const event = (id: string, valid = true): NotificationView => ({ id, kind: 'raid_result', seen: false,
  at: new Date('2026-10-15T13:02:37.112Z'), payload: valid ? {
    targetKind: 'MONUMENT', monumentId: '68af7958-61b8-4f14-a5c1-34f692be7987', monumentOrdinal: 4,
    attacking: true, grade: 'REPELLED', control: 'DEFENDER', survivors: 3, unitsLost: 0, lootDeuterium: 0, dominion: 7040,
  } : { targetKind: 'MONUMENT', monumentId: '68af7958-61b8-4f14-a5c1-34f692be7987' } });

beforeEach(() => { notifications = []; say.mockClear(); telemetry.observe.mockClear(); resetAttentionForTests(); });

it('keeps the first snapshot silent, then announces a fresh result only once', () => {
  notifications = [event('old')];
  const view = renderHook(() => { useLiveAlerts(true); });
  expect(say).not.toHaveBeenCalled();
  notifications = [event('new'), ...notifications];
  view.rerender();
  expect(say).toHaveBeenCalledTimes(1);
  notifications = [...notifications];
  view.rerender();
  expect(say).toHaveBeenCalledTimes(1);
});

it('says what a Prospector found at a signal the moment it gets there', () => {
  const view = renderHook(() => { useLiveAlerts(true); });
  notifications = [{ id: 'find', kind: 'unknown_signal_result', refId: 's-1', seen: false, at: new Date(), payload: { signalId: 's-1', find: { kind: 'FUEL', deuterium: 28 }, returnAt: new Date().toISOString() } }];
  view.rerender();
  expect(say.mock.calls).toEqual([['Signal: fuel tank, 28 Deuterium on the way', 'info']]);
});

it('does not let unreadable results consume the three alert slots', () => {
  const view = renderHook(() => { useLiveAlerts(true); });
  notifications = [event('broken1', false), event('broken2', false), event('broken3', false), event('battle')];
  view.rerender();
  expect(say).toHaveBeenCalledTimes(1);
  expect(say.mock.calls[0]?.[0]).toMatch(/not captured/i);
});

it('still caps valid batches and never marks overflow read', () => {
  const view = renderHook(() => { useLiveAlerts(true); });
  notifications = [event('a'), event('b'), event('c'), event('d')];
  view.rerender();
  expect(say).toHaveBeenCalledTimes(3);
  expect(notifications.every(n => !n.seen)).toBe(true);
  notifications = [...notifications];
  view.rerender();
  expect(say).toHaveBeenCalledTimes(3);
});

it('holds news back while a surface or scenario has the screen, but still warns of a fleet on its way', () => {
  dispatchAttention({ kind: 'lock', allow: [] });
  const view = renderHook(() => { useLiveAlerts(true); });
  const inbound: NotificationView = { id: 'inbound', kind: 'incoming_fleet', seen: false, at: new Date('2026-10-15T13:03:00.000Z'), payload: { etaMinutes: 5 } };
  notifications = [inbound, event('news')];
  view.rerender();
  expect(say).toHaveBeenCalledTimes(1);
  expect(say.mock.calls[0]?.[1]).toBe('error');
  dispatchAttention({ kind: 'lock', allow: null });
  notifications = [...notifications];
  view.rerender();
  expect(say).toHaveBeenCalledTimes(1);
});

it('tells the measurement which results it showed, under the server ids, and none it dropped', () => {
  const view = renderHook(() => { useLiveAlerts(true); });
  const ref = (id: string, refId: string | null) => ({ ...event(id), refId });
  notifications = [ref('a', 'a1f3c3f4-41a7-4d5e-9a40-5a6e43c5b001'), ref('b', null), ref('c', 'not-a-server-id'),
    ref('d', 'a1f3c3f4-41a7-4d5e-9a40-5a6e43c5b004')];
  view.rerender();
  expect(say).toHaveBeenCalledTimes(3);
  expect(telemetry.observe.mock.calls).toEqual([
    ['outcome_visible', { refId: 'a1f3c3f4-41a7-4d5e-9a40-5a6e43c5b001', surface: 'toast', code: 'raid_result' }, 'live'],
  ]);
});

it('batches galaxy_event_started alerts held during a scenario lock into one toast when the lock lifts', () => {
  dispatchAttention({ kind: 'lock', allow: ['arrival_card'] });
  const view = renderHook(() => { useLiveAlerts(true); });
  const ev1: NotificationView = { id: 'ge-1', kind: 'galaxy_event_started', seen: false, at: new Date('2026-10-15T13:03:00.000Z'), payload: { kind: 'ASTEROID_SHOWER' } };
  const ev2: NotificationView = { id: 'ge-2', kind: 'galaxy_event_started', seen: false, at: new Date('2026-10-15T13:03:10.000Z'), payload: { kind: 'TRADE_SHIP' } };
  notifications = [ev2, ev1];
  view.rerender();
  expect(say).not.toHaveBeenCalled();

  dispatchAttention({ kind: 'lock', allow: null });
  view.rerender();
  expect(say).toHaveBeenCalledTimes(1);
  expect(say.mock.calls[0]?.[0]).toMatch(/2/);
});
