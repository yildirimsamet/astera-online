import { describe, expect, it } from 'vitest';
import {
  collect, commandCenterLevel, finishNow, settleBaseAt, startUpgrade, stockOf, storageCapacity,
  type BaseBuilding, type BaseState,
} from '../src/base2d/settle.js';
import { speedUpGems } from '../src/base2d/gems.js';

/**
 * v2 STEP 1.5 (plan §3.6, §10.4; PE-09). A base is never ticked by a cron: everything that
 * happened since `settledAt` is worked out when the base is read. Production is counted in exact
 * whole units (resource × ms per hour), so settling in many small steps gives the same base as
 * settling once.
 */
const H = 3_600_000;
const T0 = 1_000_000_000_000;
const base = (extra: BaseBuilding[] = [], over: Partial<BaseState> = {}): BaseState => ({
  buildings: [
    { id: 'cc', type: 'COMMAND_CENTER', level: 1 },
    { id: 'd1', type: 'BUILDER_DOCK', level: 1 },
    { id: 'gs', type: 'ALLOY_STORAGE', level: 1 },
    { id: 'm1', type: 'ALLOY_REFINERY', level: 1 },
    ...extra,
  ],
  resources: { ALLOY: 500, CRYSTAL: 500, DEUTERIUM: 0 },
  gems: 500,
  boostUntil: 0,
  settledAt: T0,
  ...over,
});
const mine = (s: BaseState, id = 'm1'): BaseBuilding => s.buildings.find((b) => b.id === id)!;

describe('base2d settle', () => {
  it('a refinery fills at its CoC rate and stops at its own cap', () => {
    expect(stockOf(mine(settleBaseAt(base(), T0 + H)))).toBe(200);
    expect(stockOf(mine(settleBaseAt(base(), T0 + 90 * 60_000)))).toBe(300);
    expect(stockOf(mine(settleBaseAt(base(), T0 + 6 * H)))).toBe(1000);
  });

  it('settling in 1 000 small steps gives exactly the same base as settling once', () => {
    let s = base();
    for (let i = 1; i <= 1000; i++) s = settleBaseAt(s, T0 + i * 7_777);
    expect(s).toEqual(settleBaseAt(base(), T0 + 1000 * 7_777));
  });

  it('the ×2 boost counts only the part of the gap it covers', () => {
    const s = settleBaseAt(base([], { boostUntil: T0 + H }), T0 + 2 * H);
    expect(stockOf(mine(s))).toBe(600);
    expect(stockOf(mine(settleBaseAt(base([], { boostUntil: T0 - 1 }), T0 + H)))).toBe(200);
  });

  it('never runs backwards when the clock reads earlier than the last settle', () => {
    const s = base();
    expect(settleBaseAt(s, T0 - 5000)).toBe(s);
  });

  it('a refinery being upgraded makes nothing, then makes at the new rate from the moment it finishes', () => {
    const s = settleBaseAt(base([{ id: 'm2', type: 'ALLOY_REFINERY', level: 1, upgradeEndsAt: T0 + H }]), T0 + 2 * H);
    const m2 = mine(s, 'm2');
    expect(m2.level).toBe(2);
    expect(m2.upgradeEndsAt).toBeUndefined();
    expect(stockOf(m2)).toBe(400);
  });

  it('storage holds what the Command Center and the storages hold; collecting fills it and keeps the rest', () => {
    expect(storageCapacity(base())).toEqual({ ALLOY: 2500, CRYSTAL: 1000, DEUTERIUM: 100 });
    const full = settleBaseAt(base([], { resources: { ALLOY: 2000, CRYSTAL: 0, DEUTERIUM: 0 } }), T0 + 4 * H);
    const after = collect(full, 'm1');
    expect(after.resources.ALLOY).toBe(2500);
    expect(stockOf(mine(after))).toBe(300);
    const fresh = collect(settleBaseAt(base(), T0 + H), 'm1');
    expect(fresh.resources.ALLOY).toBe(700);
    expect(stockOf(mine(fresh))).toBe(0);
  });

  it('starting an upgrade pays, takes a builder and sets the timer; refusals say why', () => {
    const r = startUpgrade(base([], { resources: { ALLOY: 2000, CRYSTAL: 500, DEUTERIUM: 0 } }), 'cc', T0);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.resources.ALLOY).toBe(1000);
    expect(r.state.buildings.find((b) => b.id === 'cc')?.upgradeEndsAt).toBe(T0 + 10_000);
    const withSite: BaseState = { ...r.state, buildings: [...r.state.buildings, { id: 'site', type: 'BASTION', level: 0 }] };
    expect(startUpgrade(withSite, 'site', T0)).toEqual({ ok: false, code: 'NO_BUILDER' });   // a new building needs one too
    expect(startUpgrade(r.state, 'cc', T0)).toEqual({ ok: false, code: 'BUSY' });
    expect(startUpgrade(base(), 'cc', T0)).toEqual({ ok: false, code: 'NOT_ENOUGH' });
    expect(startUpgrade(base(), 'nope', T0)).toEqual({ ok: false, code: 'NO_SUCH_BUILDING' });
    expect(startUpgrade(base([{ id: 'm9', type: 'ALLOY_REFINERY', level: 2 }], { resources: { ALLOY: 0, CRYSTAL: 5000, DEUTERIUM: 0 } }), 'm9', T0))
      .toEqual({ ok: false, code: 'KM_TOO_LOW' });
    expect(startUpgrade(base([{ id: 'dock', type: 'BUILDER_DOCK', level: 1 }]), 'dock', T0)).toEqual({ ok: false, code: 'MAX_LEVEL' });
    // A dock is bought for gems at its own price (gems.ts), never through an upgrade.
    expect(startUpgrade(base([{ id: 'dock', type: 'BUILDER_DOCK', level: 0 }]), 'dock', T0)).toEqual({ ok: false, code: 'BUY_WITH_GEMS' });
  });

  it('starting a refinery upgrade first collects what it holds', () => {
    const s = settleBaseAt(base([], { resources: { ALLOY: 0, CRYSTAL: 500, DEUTERIUM: 0 } }), T0 + H);
    s.buildings[0] = { id: 'cc', type: 'COMMAND_CENTER', level: 2 };   // refinery level 2 needs KM 2
    const r = startUpgrade(s, 'm1', T0 + H);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.resources).toMatchObject({ ALLOY: 200, CRYSTAL: 200 });
    expect(stockOf(mine(r.state))).toBe(0);
  });

  it('a wall from level 5 may be paid in crystal instead of alloy, and not before', () => {
    const cc5: BaseBuilding = { id: 'cc', type: 'COMMAND_CENTER', level: 5 };
    const s = base([{ id: 'w', type: 'ENERGY_WALL', level: 4 }], { resources: { ALLOY: 0, CRYSTAL: 20_000, DEUTERIUM: 0 } });
    s.buildings[0] = cc5;
    const r = startUpgrade(s, 'w', T0, 'CRYSTAL');
    expect(r.ok && r.state.resources.CRYSTAL).toBe(0);
    expect(r.ok && r.state.buildings.find((b) => b.id === 'w')?.level).toBe(5);   // 0 s: done at once
    const w2 = base([{ id: 'w', type: 'ENERGY_WALL', level: 1 }], { resources: { ALLOY: 0, CRYSTAL: 5000, DEUTERIUM: 0 } });
    expect(startUpgrade(w2, 'w', T0, 'CRYSTAL')).toEqual({ ok: false, code: 'WRONG_RESOURCE' });
  });

  it('a finished Command Center raises the level the base counts as', () => {
    const s = base([], { resources: { ALLOY: 2000, CRYSTAL: 0, DEUTERIUM: 0 } });
    const r = startUpgrade(s, 'cc', T0);
    if (!r.ok) throw new Error(r.code);
    expect(commandCenterLevel(r.state)).toBe(1);
    expect(commandCenterLevel(settleBaseAt(r.state, T0 + 10_000))).toBe(2);
  });

  it('finishing now costs the CoC speed-up price of the time left, rounded up to whole seconds', () => {
    const s = base([{ id: 'm2', type: 'ALLOY_REFINERY', level: 1, upgradeEndsAt: T0 + 2 * H + 1 }]);
    const r = finishNow(s, 'm2', T0);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.gems).toBe(500 - speedUpGems(7201));
    expect(mine(r.state, 'm2')).toMatchObject({ level: 2 });
    expect(finishNow({ ...s, gems: 0 }, 'm2', T0)).toEqual({ ok: false, code: 'NOT_ENOUGH_GEMS' });
    expect(finishNow(s, 'm1', T0)).toEqual({ ok: false, code: 'NOT_UPGRADING' });
  });
});
