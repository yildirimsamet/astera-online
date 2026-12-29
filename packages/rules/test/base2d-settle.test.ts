import { describe, expect, it } from 'vitest';
import { COC_BUILDINGS, COC_TRAPS } from '../src/base2d/cocData.generated.js';
import {
  RAID_BOOST_PERCENT, collect, commandCenterLevel, finishNow, levelsOf, madePerHour, msToMake, settleBaseAt, startUpgrade, stockOf, storageCapacity,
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
/** The rest of what Command Center 1 allows, built: the Command Center rises only over a built base (owner 2026-12-15). */
const KM1_REST: BaseBuilding[] = (['CRYSTAL_EXTRACTOR', 'CRYSTAL_STORAGE', 'SHIPYARD', 'FLEET_HANGAR', 'BASTION', 'REPAIR_YARD', 'MINING_DOCK', 'LAUNCH_PAD'] as const)
  .map((type, i) => ({ id: `k${String(i)}`, type, level: 1 }));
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
    expect(stockOf(mine(settleBaseAt(base(), T0 + 13 * H)))).toBe(2400);   // twelve hours' hold (owner 2026-12-09)
  });

  it('settling in 1 000 small steps gives exactly the same base as settling once', () => {
    let s = base();
    for (let i = 1; i <= 1000; i++) s = settleBaseAt(s, T0 + i * 7_777);
    expect(s).toEqual(settleBaseAt(base(), T0 + 1000 * 7_777));
  });

  it('the boost after a raid is a tenth more, and counts only the part of the gap it covers (owner 2026-12-29)', () => {
    expect(RAID_BOOST_PERCENT).toBe(10);
    const s = settleBaseAt(base([], { boostUntil: T0 + H }), T0 + 2 * H);
    expect(stockOf(mine(s))).toBe(420);
    expect(stockOf(mine(settleBaseAt(base([], { boostUntil: T0 - 1 }), T0 + H)))).toBe(200);
  });

  it('under the boost too, small steps give exactly the same base as one: a drill\'s boosted rate is a whole number', () => {
    const start = base([{ id: 'dr', type: 'DEUTERIUM_DRILL', level: 1 }], { boostUntil: T0 + 5_000_000 });
    let s = start;
    for (let i = 1; i <= 1000; i++) s = settleBaseAt(s, T0 + i * 7_777);
    expect(s).toEqual(settleBaseAt(start, T0 + 1000 * 7_777));
    expect(madePerHour(start, 'DEUTERIUM')).toBe(13);
  });

  it('the rate and the time to make an amount are what the base then really makes, the boost counted (audit 2026-12-24)', () => {
    for (const boost of [0, H / 2, 8 * H]) {
      const s = base([], { boostUntil: T0 + boost });
      expect(madePerHour(s, 'ALLOY')).toBe(boost > 0 ? 220 : 200);
      const ms = Math.ceil(msToMake(s, 'ALLOY', 700));
      expect(stockOf(mine(settleBaseAt(s, T0 + ms)))).toBe(700);
      expect(stockOf(mine(settleBaseAt(s, T0 + ms - 1_000)))).toBe(699);
    }
    expect(madePerHour(base(), 'CRYSTAL')).toBe(0);
    expect(msToMake(base(), 'CRYSTAL', 1)).toBe(Infinity);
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
    expect(storageCapacity(base())).toEqual({ ALLOY: 3000, CRYSTAL: 2500, DEUTERIUM: 100 });   // CC 1 holds 1 500 / 2 500 (c014a771)
    const full = settleBaseAt(base([], { resources: { ALLOY: 2500, CRYSTAL: 0, DEUTERIUM: 0 } }), T0 + 4 * H);
    const after = collect(full, 'm1');
    expect(after.resources.ALLOY).toBe(3000);
    expect(stockOf(mine(after))).toBe(300);
    const fresh = collect(settleBaseAt(base(), T0 + H), 'm1');
    expect(fresh.resources.ALLOY).toBe(700);
    expect(stockOf(mine(fresh))).toBe(0);
  });

  it('starting an upgrade pays, takes a builder and sets the timer; refusals say why', () => {
    const r = startUpgrade(base(KM1_REST, { resources: { ALLOY: 2000, CRYSTAL: 500, DEUTERIUM: 0 } }), 'cc', T0);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.resources.ALLOY).toBe(1000);
    expect(r.state.buildings.find((b) => b.id === 'cc')?.upgradeEndsAt).toBe(T0 + 10_000);
    const withSite: BaseState = { ...r.state, buildings: [...r.state.buildings, { id: 'site', type: 'BASTION', level: 0 }] };
    expect(startUpgrade(withSite, 'site', T0)).toEqual({ ok: false, code: 'NO_BUILDER' });   // a new building needs one too
    expect(startUpgrade(r.state, 'cc', T0)).toEqual({ ok: false, code: 'BUSY' });
    expect(startUpgrade(base(KM1_REST), 'cc', T0)).toEqual({ ok: false, code: 'NOT_ENOUGH' });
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

  it('guns are paid in alloy, the Mortar and traps in crystal, with unchanged amounts; walls accept either at every level (G6; owner 2026-12-22)', () => {
    for (const gun of ['BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON'] as const) {
      const levels = levelsOf(gun);
      expect(levels.map((l) => l.cost)).toEqual(COC_BUILDINGS[gun].levels.map((l) => l.cost));
      expect(new Set(levels.map((l) => l.resource)), gun).toEqual(new Set([gun === 'MORTAR' ? 'CRYSTAL' : 'ALLOY']));
    }
    for (const trap of ['PLASMA_MINE', 'PULSE_SPRING', 'EMP_TRAP'] as const) {
      const levels = levelsOf(trap);
      expect(levels.map((l) => l.cost)).toEqual(COC_TRAPS[trap].levels.map((l) => l.cost));
      expect(levels.every((l) => l.resource === 'CRYSTAL')).toBe(true);
    }
    const walls = levelsOf('ENERGY_WALL');
    expect(walls[0]).toMatchObject({ level: 1, resource: 'ALLOY', altResource: 'CRYSTAL' });
    expect(walls[7]).toMatchObject({ level: 8, resource: 'ALLOY', altResource: 'CRYSTAL' });
    expect(walls.every((l) => l.resource === 'ALLOY' && l.altResource === 'CRYSTAL')).toBe(true);
  });

  it('a wall at any level may be paid in alloy or crystal, and wrong resources are refused (G6)', () => {
    const cc2: BaseBuilding = { id: 'cc', type: 'COMMAND_CENTER', level: 2 };
    const w1 = base([{ id: 'w', type: 'ENERGY_WALL', level: 1 }], { resources: { ALLOY: 0, CRYSTAL: 5000, DEUTERIUM: 1000 } });
    w1.buildings[0] = cc2;
    const r1 = startUpgrade(w1, 'w', T0, 'CRYSTAL');
    expect(r1.ok && r1.state.resources.CRYSTAL).toBe(4000);
    expect(r1.ok && r1.state.buildings.find((b) => b.id === 'w')?.level).toBe(2);

    const cc8: BaseBuilding = { id: 'cc', type: 'COMMAND_CENTER', level: 8 };
    const w7 = base([{ id: 'w', type: 'ENERGY_WALL', level: 7 }], { resources: { ALLOY: 0, CRYSTAL: 75_000, DEUTERIUM: 1000 } });
    w7.buildings[0] = cc8;
    const r8 = startUpgrade(w7, 'w', T0, 'CRYSTAL');
    expect(r8.ok && r8.state.resources.CRYSTAL).toBe(0);
    expect(r8.ok && r8.state.buildings.find((b) => b.id === 'w')?.level).toBe(8);

    expect(startUpgrade(w1, 'w', T0, 'DEUTERIUM')).toEqual({ ok: false, code: 'WRONG_RESOURCE' });
    const gun = base([{ id: 'g', type: 'BASTION', level: 1 }], { resources: { ALLOY: 5000, CRYSTAL: 5000, DEUTERIUM: 0 } });
    gun.buildings[0] = cc2;
    expect(startUpgrade(gun, 'g', T0, 'CRYSTAL')).toEqual({ ok: false, code: 'WRONG_RESOURCE' });
  });

  it('a finished Command Center raises the level the base counts as', () => {
    const s = base(KM1_REST, { resources: { ALLOY: 2000, CRYSTAL: 0, DEUTERIUM: 0 } });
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
