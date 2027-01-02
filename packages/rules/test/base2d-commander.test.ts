import { describe, expect, it } from 'vitest';
import {
  COMMAND_CENTER_LEVELS,
  COMMAND_PAD_SPEC,
  COMMANDER_HULLS,
  COMMANDER_HULL_SPECS,
  applyCommand,
  cargoHold,
  commanderAbilityScale,
  commanderArmorMult,
  commanderBattleXp,
  commanderDmgMult,
  commanderHome,
  commanderHpMult,
  commanderPromotionCost,
  commanderStatsAt,
  grantCommanderXp,
  isCommanderHull,
  kmOfCommanderLevel,
  levelsOf,
  limitAt,
  maxCommanderLevel,
  probeReport,
  starterBase,
  xpForNextCommanderLevel,
  type BaseDoc,
  type CommanderHull,
} from '../src/base2d/index.js';

const T0 = 1_700_000_000_000;

function baseAtKm(km: number, extra: Partial<BaseDoc> = {}): BaseDoc {
  const base = starterBase(T0);
  const cc = base.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b));
  return {
    ...base,
    econ: {
      ...base.econ,
      buildings: km >= COMMAND_PAD_SPEC.km ? [...cc, { id: 'pad', type: 'COMMAND_PAD', level: 1 }] : cc,
      resources: { ALLOY: 5_000_000, CRYSTAL: 5_000_000, DEUTERIUM: 50_000 },
    },
    ...extra,
  };
}

function realStorageAlloy(km: number): number {
  if (km <= 10) {
    const cc = COMMAND_CENTER_LEVELS[km - 1]?.storage?.ALLOY ?? 0;
    const count = limitAt('ALLOY_STORAGE', km);
    const lv = levelsOf('ALLOY_STORAGE').filter((l) => l.km <= km).at(-1);
    return cc + count * (lv?.storage?.ALLOY ?? 0);
  }
  return Math.round(realStorageAlloy(10) * Math.pow(1.24, km - 10));
}

function projectedPadAlloy(km: number): number {
  if (km <= 10) return cargoHold(km).ALLOY;
  return Math.round(cargoHold(10).ALLOY * Math.pow(1.16, km - 10));
}

describe('Commander Ship open-ended KM4–KM20+ scaling', () => {
  it('unlocks at KM4 with Lv1..3 and adds +2 levels per KM forever without a hardcoded KM10 cap', () => {
    expect(maxCommanderLevel(1)).toBe(0);
    expect(maxCommanderLevel(3)).toBe(0);
    expect(maxCommanderLevel(4)).toBe(3);
    expect(maxCommanderLevel(5)).toBe(5);
    expect(maxCommanderLevel(6)).toBe(7);
    expect(maxCommanderLevel(10)).toBe(15);
    expect(maxCommanderLevel(11)).toBe(17);
    expect(maxCommanderLevel(13)).toBe(21);
    expect(maxCommanderLevel(15)).toBe(25);
    expect(maxCommanderLevel(20)).toBe(35);

    expect(kmOfCommanderLevel(1)).toBe(4);
    expect(kmOfCommanderLevel(3)).toBe(4);
    expect(kmOfCommanderLevel(4)).toBe(5);
    expect(kmOfCommanderLevel(15)).toBe(10);
    expect(kmOfCommanderLevel(16)).toBe(11);
    expect(kmOfCommanderLevel(25)).toBe(15);
  });

  it('defines the 6x3 rectangular Command Pad contract (single resource, KM4, 15 min)', () => {
    expect(COMMAND_PAD_SPEC).toMatchObject({
      span: { w: 6, h: 3 },
      km: 4,
      cost: 35_000,
      resource: 'ALLOY',
      seconds: 900,
      hp: 900,
    });
  });

  it('has three hulls', () => {
    expect(COMMANDER_HULLS).toEqual(['AKINCI', 'HISAR', 'KILAVUZ']);
    expect(isCommanderHull('AKINCI')).toBe(true);
    expect(isCommanderHull('MUHAFIZ')).toBe(false); // renamed to HISAR to avoid GUARDIAN collision
  });

  it('scales HP/DPS/armor smoothly and caps ability scaling asymptotically below x1.35', () => {
    expect(commanderHpMult(1)).toBe(1);
    expect(commanderDmgMult(1)).toBe(1);
    expect(commanderArmorMult(1)).toBe(1);
    expect(commanderAbilityScale(1)).toBe(1);

    for (let l = 2; l <= 35; l++) {
      expect(commanderHpMult(l)).toBeGreaterThan(commanderHpMult(l - 1));
      expect(commanderDmgMult(l)).toBeGreaterThan(commanderDmgMult(l - 1));
      expect(commanderArmorMult(l)).toBeGreaterThan(commanderArmorMult(l - 1));
      expect(commanderAbilityScale(l)).toBeGreaterThan(commanderAbilityScale(l - 1));
      expect(commanderAbilityScale(l)).toBeLessThan(1.35);
    }
    expect(commanderAbilityScale(1000)).toBeLessThan(1.35);

    const ak = commanderStatsAt('AKINCI', 1);
    const hi = commanderStatsAt('HISAR', 1);
    const ki = commanderStatsAt('KILAVUZ', 1);
    for (const [hull, at1] of [['AKINCI', ak], ['HISAR', hi], ['KILAVUZ', ki]] as const) {
      const { hp, blow, armor } = COMMANDER_HULL_SPECS[hull];
      expect(at1).toMatchObject({ hp, blow, armor, passiveBarrier: 0, initialCdS: 6, activeCdS: 24 });
    }
    // Measured in full fleets (coordinator 2026-12-30).
    expect(COMMANDER_HULL_SPECS.AKINCI).toMatchObject({ hp: 1720, blow: 13, speed: 5, range: 8.8 });
    expect(COMMANDER_HULL_SPECS.HISAR).toMatchObject({ hp: 1350, blow: 19, range: 10.5, armor: 8, shock: { blow: 7 }, aegis: { wall: 300 } });
    expect(COMMANDER_HULL_SPECS.KILAVUZ).toMatchObject({ hp: 1550, blow: 51, range: 16.5 });
    expect([2, 5, 6, 9].map(commanderHpMult).map((m) => +m.toFixed(4))).toEqual([1.184, 1.736, 1.9545, 2.61]);
    expect([2, 5, 6, 9].map(commanderDmgMult).map((m) => +m.toFixed(4))).toEqual([1.2, 1.8, 2.02, 2.68]);
    expect(COMMANDER_HULL_SPECS.HISAR.aegisArcDeg).toBe(160);
  });
});

it('over the base, what grows with the level is at level 5 what it was before the steeper growth', () => {
  const { HISAR, KILAVUZ } = COMMANDER_HULL_SPECS;
  const was = 1.4;
  expect(HISAR.shock.siegeBlow * commanderDmgMult(5)).toBeCloseTo(45 * was, 0);
  expect(KILAVUZ.breaker.siegeScan * commanderDmgMult(5)).toBeCloseTo(32 * was, 0);
  expect(KILAVUZ.breaker.siegeBlow * commanderDmgMult(5)).toBeCloseTo(65 * was, 0);
});

describe('Commander Ship monotonic promotion economy (KM4–KM20)', () => {
  it('produces strictly increasing promotion costs that stay <=25% storage and <=2.15x pad hold through KM20', () => {
    let prevAlloy = 0;
    let prevDeut = 0;
    for (let nextL = 2; nextL <= 35; nextL++) {
      const cost = commanderPromotionCost(nextL);
      const km = kmOfCommanderLevel(nextL);
      expect(cost.ALLOY).toBeGreaterThan(prevAlloy);
      expect(cost.CRYSTAL).toBe(cost.ALLOY);
      if (km < 5) {
        expect(cost.DEUTERIUM).toBe(0);
      } else {
        expect(cost.DEUTERIUM).toBeGreaterThan(prevDeut);
      }
      expect(cost.ALLOY).toBeLessThanOrEqual(realStorageAlloy(km) * 0.25 + 1000);
      expect(cost.ALLOY / projectedPadAlloy(km)).toBeLessThanOrEqual(2.15);
      prevAlloy = cost.ALLOY;
      prevDeut = cost.DEUTERIUM;
    }
    // Check Pass 4 anchor values
    expect(commanderPromotionCost(2)).toEqual({ ALLOY: 55_000, CRYSTAL: 55_000, DEUTERIUM: 0 });
    expect(commanderPromotionCost(4).DEUTERIUM).toBeGreaterThan(0);
  });

  it('derives XP requirements from smooth target raid count that plateaus gently past KM10', () => {
    expect(xpForNextCommanderLevel(1)).toBe(500);
    expect(xpForNextCommanderLevel(2)).toBe(800);
    expect(xpForNextCommanderLevel(14)).toBe(1900);
    expect(xpForNextCommanderLevel(24)).toBe(2100);
    for (let l = 1; l <= 40; l++) {
      expect(xpForNextCommanderLevel(l)).toBeLessThanOrEqual(2700);
      if (l > 1) expect(xpForNextCommanderLevel(l)).toBeGreaterThanOrEqual(xpForNextCommanderLevel(l - 1));
    }
  });
});

describe('Commander Ship exploit-proof combat XP (PE-02, PE-06, PE-08)', () => {
  it('awards 2x combat XP on real player raids & revenge vs base XP on neutral/pirate (2.2c WoW framing)', () => {
    // Real player raids & revenge keep the full calibrated 100 / 125 XP pace (2x base)
    expect(commanderBattleXp({
      mode: 'PLAYER_RAID', attackerKm: 5, defenderKm: 5, destructionPct: 100, stars: 3, commanderSurvived: false,
    })).toBe(100);
    expect(commanderBattleXp({
      mode: 'PLAYER_RAID', attackerKm: 5, defenderKm: 5, destructionPct: 100, stars: 3, commanderSurvived: true,
    })).toBe(125);
    // Neutral & Pirate raids earn half base (50 / 63), so PvP displays an honest 2x boost
    expect(commanderBattleXp({
      mode: 'NEUTRAL', attackerKm: 5, defenderKm: 5, destructionPct: 100, stars: 3, commanderSurvived: false,
    })).toBe(50);
    expect(commanderBattleXp({
      mode: 'NEUTRAL', attackerKm: 5, defenderKm: 5, destructionPct: 100, stars: 3, commanderSurvived: true,
    })).toBe(63);
    expect(commanderBattleXp({
      mode: 'PIRATE', attackerKm: 5, defenderKm: 5, destructionPct: 100, stars: 1, commanderSurvived: true,
    })).toBe(44);
    // KM13 vs KM13 gives identical normalized XP (no inflation!)
    expect(commanderBattleXp({
      mode: 'PLAYER_RAID', attackerKm: 13, defenderKm: 13, destructionPct: 100, stars: 3, commanderSurvived: true,
    })).toBe(125);
  });

  it('closes all 4 XP exploits (0★ neutral, <20% player, early quit, lossless/defense modes)', () => {
    // 1) Neutral 0-star 49% farm -> 0 XP!
    expect(commanderBattleXp({
      mode: 'NEUTRAL', attackerKm: 5, defenderKm: 5, destructionPct: 49, stars: 0, commanderSurvived: true,
    })).toBe(0);
    // Neutral >= 1 star earns normal XP
    expect(commanderBattleXp({
      mode: 'NEUTRAL', attackerKm: 5, defenderKm: 5, destructionPct: 60, stars: 1, commanderSurvived: true,
    })).toBeGreaterThan(0);

    // 2) Player raid <20% destruction or 0% -> 0 XP; >=20% earns partial XP (PE-06)
    expect(commanderBattleXp({
      mode: 'PLAYER_RAID', attackerKm: 5, defenderKm: 5, destructionPct: 19, stars: 0, commanderSurvived: true,
    })).toBe(0);
    expect(commanderBattleXp({
      mode: 'PLAYER_RAID', attackerKm: 5, defenderKm: 5, destructionPct: 20, stars: 0, commanderSurvived: false,
    })).toBeGreaterThan(0);

    // 3) Early quit (<30s) -> 0 XP even if destruction occurred
    expect(commanderBattleXp({
      mode: 'PLAYER_RAID', attackerKm: 5, defenderKm: 5, destructionPct: 45, stars: 0, commanderSurvived: true, quit: true,
    })).toBe(0);

    // 4) Lossless / repeatable / offline defense modes -> always 0 XP
    for (const mode of ['FRIENDLY', 'PRACTICE', 'WEEKLY_CHALLENGE', 'DEFENSE'] as const) {
      expect(commanderBattleXp({
        mode, attackerKm: 6, defenderKm: 6, destructionPct: 100, stars: 3, commanderSurvived: true,
      }), mode).toBe(0);
    }

    // Revenge counts like a real player raid
    expect(commanderBattleXp({
      mode: 'REVENGE', attackerKm: 5, defenderKm: 5, destructionPct: 100, stars: 3, commanderSurvived: true,
    })).toBe(125);
  });

  it('scales down XP against lower-KM targets and gives capped punch-up bonus against higher-KM targets', () => {
    const peer = commanderBattleXp({ mode: 'PLAYER_RAID', attackerKm: 6, defenderKm: 6, destructionPct: 100, stars: 3, commanderSurvived: false });
    const minus2 = commanderBattleXp({ mode: 'PLAYER_RAID', attackerKm: 6, defenderKm: 4, destructionPct: 100, stars: 3, commanderSurvived: false });
    const plus1 = commanderBattleXp({ mode: 'PLAYER_RAID', attackerKm: 6, defenderKm: 7, destructionPct: 100, stars: 3, commanderSurvived: false });
    const plus3 = commanderBattleXp({ mode: 'PLAYER_RAID', attackerKm: 6, defenderKm: 9, destructionPct: 100, stars: 3, commanderSurvived: false });
    expect(minus2).toBe(Math.round(peer * 0.5));
    expect(plus1).toBe(115);
    expect(plus3).toBe(130); // capped at +30%
  });

  it('handles NaN / negative / out-of-range inputs safely', () => {
    expect(commanderBattleXp({
      mode: 'PLAYER_RAID', attackerKm: 5, defenderKm: 5, destructionPct: Number.NaN, stars: 0, commanderSurvived: true,
    })).toBe(0);
    expect(commanderBattleXp({
      mode: 'PLAYER_RAID', attackerKm: 5, defenderKm: 5, destructionPct: -50, stars: -1, commanderSurvived: true,
    })).toBe(0);
  });

  it('blocks XP banking at maxCommanderLevel(km) (PE-03)', () => {
    const capped = grantCommanderXp({ hull: 'AKINCI', level: 3, xp: 0 }, 4, 250);
    expect(capped).toEqual({ hull: 'AKINCI', level: 3, xp: 0 });

    // B2: what the next level asks is all it holds, however many battles come first
    const full = xpForNextCommanderLevel(1);
    expect(grantCommanderXp({ hull: 'AKINCI', level: 1, xp: full - 10 }, 4, 125).xp).toBe(full);
    expect(grantCommanderXp({ hull: 'AKINCI', level: 1, xp: full }, 4, 125).xp).toBe(full);

    const growing = grantCommanderXp({ hull: 'AKINCI', level: 1, xp: 200 }, 4, 125);
    expect(growing).toEqual({ hull: 'AKINCI', level: 1, xp: 325 });

    // Negative / NaN XP is ignored
    expect(grantCommanderXp(growing, 4, -100)).toEqual(growing);
    expect(grantCommanderXp(growing, 4, Number.NaN)).toEqual(growing);
  });
});

describe('BaseCommand integration: SELECT_COMMANDER & PROMOTE_COMMANDER', () => {
  it('refuses below KM4 and refuses while commanderAway is true', () => {
    expect(applyCommand(baseAtKm(3), { kind: 'SELECT_COMMANDER', hull: 'AKINCI' }, T0)).toEqual({ ok: false, code: 'NO_COMMAND_PAD' });
    expect(applyCommand(baseAtKm(3), { kind: 'PROMOTE_COMMANDER' }, T0)).toEqual({ ok: false, code: 'KM_TOO_LOW' });

    const away = baseAtKm(6, { commander: { hull: 'AKINCI', level: 1, xp: 600 }, commanderAway: true });
    expect(applyCommand(away, { kind: 'PROMOTE_COMMANDER' }, T0)).toEqual({ ok: false, code: 'COMMANDER_AWAY' });
  });

  it('chooses any of the three hulls from KM 4 with the runway, once and for good (B6, owner 2026-12-29)', () => {
    const base = baseAtKm(COMMAND_PAD_SPEC.km);
    for (const hull of COMMANDER_HULLS) {
      const r = applyCommand(base, { kind: 'SELECT_COMMANDER', hull }, T0);
      if (!r.ok) throw new Error(r.code);
      expect(r.doc.commander).toEqual({ hull, level: 1, xp: 0 });
      for (const other of COMMANDER_HULLS) expect(applyCommand(r.doc, { kind: 'SELECT_COMMANDER', hull: other }, T0)).toEqual({ ok: false, code: 'COMMANDER_CHOSEN' });
      expect(applyCommand({ ...r.doc, commanderAway: true }, { kind: 'SELECT_COMMANDER', hull }, T0)).toEqual({ ok: false, code: 'COMMANDER_CHOSEN' });
    }
    expect(base.commander).toBeUndefined(); // input never mutated
    expect(applyCommand(base, { kind: 'SELECT_COMMANDER', hull: 'BAD' as CommanderHull }, T0)).toEqual({ ok: false, code: 'BAD_HULL' });
    for (const hull of COMMANDER_HULLS) expect(applyCommand(baseAtKm(COMMAND_PAD_SPEC.km - 1), { kind: 'SELECT_COMMANDER', hull }, T0)).toEqual({ ok: false, code: 'NO_COMMAND_PAD' });
  });

  it('needs the Command Runway built (B1): to choose, to promote, to stand at home', () => {
    const with_ = (level: number | null, extra: Partial<BaseDoc> = {}): BaseDoc => {
      const doc = baseAtKm(6, extra), others = doc.econ.buildings.filter((b) => b.type !== 'COMMAND_PAD');
      return { ...doc, econ: { ...doc.econ, buildings: level === null ? others : [...others, { id: 'pad', type: 'COMMAND_PAD', level, ...(level === 0 ? { upgradeEndsAt: T0 + 60_000 } : {}) }] } };
    };
    const ship = { commander: { hull: 'AKINCI' as const, level: 2, xp: 900 } };
    for (const level of [null, 0]) {
      for (const hull of COMMANDER_HULLS) expect(applyCommand(with_(level), { kind: 'SELECT_COMMANDER', hull }, T0)).toEqual({ ok: false, code: 'NO_COMMAND_PAD' });
      expect(applyCommand(with_(level, ship), { kind: 'PROMOTE_COMMANDER' }, T0)).toEqual({ ok: false, code: 'NO_COMMAND_PAD' });
      expect(commanderHome(with_(level, ship))).toBeNull();
      expect(probeReport(with_(level, ship), 6).commander).toBeUndefined();
    }
    expect(applyCommand(with_(1), { kind: 'PROMOTE_COMMANDER' }, T0)).toEqual({ ok: false, code: 'NO_COMMANDER' });
    expect(commanderHome(with_(1))).toBeNull();
    expect(commanderHome(with_(1, ship))).toEqual({ hull: 'AKINCI', level: 2 });
    expect(commanderHome(with_(1, { ...ship, commanderAway: true }))).toBeNull();
    // B9: a probe reads the ship on its runway, and none while it is out
    expect(probeReport(with_(1, ship), 6).commander).toEqual({ hull: 'AKINCI', level: 2 });
    expect(probeReport(with_(1, { ...ship, commanderAway: true }), 6).commander).toBeUndefined();
  });

  it('promotes atomically, deducts resources, carries excess XP, and clears excess XP upon hitting KM cap', () => {
    // Missing XP
    const lowXp = baseAtKm(4, { commander: { hull: 'AKINCI', level: 1, xp: 499 } });
    expect(applyCommand(lowXp, { kind: 'PROMOTE_COMMANDER' }, T0)).toEqual({ ok: false, code: 'NOT_ENOUGH_XP' });

    // Missing resources
    const poor = baseAtKm(4, { commander: { hull: 'AKINCI', level: 1, xp: 500 } });
    poor.econ.resources.ALLOY = 10_000;
    expect(applyCommand(poor, { kind: 'PROMOTE_COMMANDER' }, T0)).toEqual({ ok: false, code: 'NOT_ENOUGH' });

    // Happy path Lv1 -> Lv2 at KM4 (carries 120 excess XP!)
    const ready = baseAtKm(4, { commander: { hull: 'AKINCI', level: 1, xp: 620 } });
    const cost2 = commanderPromotionCost(2);
    const r1 = applyCommand(ready, { kind: 'PROMOTE_COMMANDER' }, T0);
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.doc.commander).toEqual({ hull: 'AKINCI', level: 2, xp: 120 });
      expect(r1.doc.econ.resources.ALLOY).toBe(5_000_000 - cost2.ALLOY);
      expect(r1.doc.econ.resources.CRYSTAL).toBe(5_000_000 - cost2.CRYSTAL);
      expect(r1.doc.econ.resources.DEUTERIUM).toBe(50_000);
    }

    // Promoting into KM4 cap (Lv2 -> Lv3) zeroes leftover XP (no cap banking)
    const toCap = baseAtKm(4, { commander: { hull: 'AKINCI', level: 2, xp: 950 } });
    const r2 = applyCommand(toCap, { kind: 'PROMOTE_COMMANDER' }, T0);
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.doc.commander).toEqual({ hull: 'AKINCI', level: 3, xp: 0 });
      // Trying again at cap -> MAX_LEVEL
      expect(applyCommand(r2.doc, { kind: 'PROMOTE_COMMANDER' }, T0)).toEqual({ ok: false, code: 'MAX_LEVEL' });
    }

    // KM5 Lv3 -> Lv4 deducts Deuterium too!
    const km5 = baseAtKm(5, { commander: { hull: 'HISAR', level: 3, xp: 1000 } });
    const cost4 = commanderPromotionCost(4);
    const r3 = applyCommand(km5, { kind: 'PROMOTE_COMMANDER' }, T0);
    expect(r3.ok).toBe(true);
    if (r3.ok) {
      expect(r3.doc.commander).toEqual({ hull: 'HISAR', level: 4, xp: 0 });
      expect(r3.doc.econ.resources.DEUTERIUM).toBe(50_000 - cost4.DEUTERIUM);
    }
  });
});
