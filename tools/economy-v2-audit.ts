/**
 * G5 — Astera v2 Economy Audit (read-only measurement, single process, no DB, deterministic).
 * Run: npx tsx tools/economy-v2-audit.ts
 *
 * Stale since 2026-12-13: the home fleet fights on the field (siege2d/battle.ts createBattle), not in the siege, and
 * the siege's garrison code is gone (owner 2026-12-16). This audit still runs the siege alone, so `garrisons` reaches
 * no battle and the 50 % home-fleet rows equal the 0 % rows until it moves to createBattle.
 */
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import {
  ASTERA_BUILDINGS,
  COC_BUILDINGS,
  COC_LOOT_PER_KM,
  COC_TRAPS,
  SHIPS,
  SHIP_TYPES,
  armyCapacity,
  buildSeconds,
  buildingStorage,
  canDeployAt,
  collectorPerHour,
  defenders,
  deployMask,
  landFleet,
  levelsOf,
  limitAt,
  lootTable,
  lootTaken,
  miningDockCraft,
  miningDockDerrick,
  neutralFleet,
  neutralKm,
  neutralLoot,
  repairSpeed,
  researchStep,
  shipMaxHp,
  starterBase,
  storageCapacity,
  templateBase,
  topLevelAt,
  trainSeconds,
  type ArmyShip,
  type BaseBuilding,
  type BaseDoc,
  type BaseItemType,
  type BaseState,
  type LayoutItem,
  type LootTable,
  type ShipType,
  type StoredResource,
  type TreeLevels,
} from '../packages/rules/src/base2d/index.js';
import {
  SIEGE,
  createSiege,
  fleetAfter,
  queueDrops,
  siegeResult,
  stepSiege,
  validateDrops,
  type DropCommand,
} from '../packages/rules/src/siege2d/index.js';
import {
  ASTEROID_DYNAMIC,
  GALAXY,
  MULTI_WORLD,
  PROSPECTOR,
  SATELLITES,
  UNAIDED,
  claimOre,
  currentAsteroidGeneration,
  distance,
  fleetTravelExact,
  generateAsteroidHour,
  generateGalaxy,
  interceptAsteroid,
  missionFuel,
  mulberry32,
  planAsteroidHour,
  prospectorHold,
  prospectorReturnSpeed,
  prospectorSpeed,
  travelExact,
  type Fleet,
  type NeutralTier,
  type SatelliteSet,
} from '../packages/rules/src/index.js';

const KMS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
/** Neutral bases use 4 seeds (×4 sides = 16 battles/KM) to keep total audit runtime under 60 s. */
const NEUTRAL_SEEDS = [1, 2, 3, 4] as const;
const HOUR_MS = 3_600_000;
const DAY_SEC = 86_400;
const ORBIT_WAIT_MIN = 1;
const GALAXY_SEED = 7919 * 1 + 104_729;

const ALL_ITEM_TYPES: readonly BaseItemType[] = [
  ...(Object.keys(COC_BUILDINGS) as BaseItemType[]).filter((t) => t !== 'BUILDER_DOCK'),
  ...(Object.keys(COC_TRAPS) as BaseItemType[]),
  ...(Object.keys(ASTERA_BUILDINGS) as BaseItemType[]),
];

type Res3 = Record<StoredResource, number>;
const STORED = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const;
const zeroRes = (): Res3 => ({ ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 });
const scaleRes = (r: Res3, k: number): Res3 => ({
  ALLOY: r.ALLOY * k,
  CRYSTAL: r.CRYSTAL * k,
  DEUTERIUM: r.DEUTERIUM * k,
});

const countAt = (type: BaseItemType, km: number): number =>
  topLevelAt(type, km) > 0 ? limitAt(type, km) : 0;

function shipLevelAtKm(ship: ShipType, km: number): number {
  const lab = topLevelAt('RESEARCH_LAB', km);
  let level = 1;
  for (let step = researchStep(ship, level); step && step.lab <= lab; step = researchStep(ship, level)) {
    level = step.toLevel;
  }
  return level;
}

/**
 * The levelled research tree (2846114b) replaced the per-lab tech list this audit summed, and a tree's levels are the
 * player's own picks, not a function of the KM: the "with research" columns now measure an untouched tree.
 */
function producerTechsAt(_km: number): TreeLevels {
  return {};
}

function docksForKm(km: number): number {
  if (km <= 3) return 2;
  if (km <= 5) return 3;
  return 5;
}

const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  if (s.length === 0) return 0;
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

const mean = (xs: readonly number[]): number =>
  xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length;

const r0 = (n: number): number => Math.round(n);
const r1 = (n: number): number => Math.round(n * 10) / 10;
const r2 = (n: number): number => Math.round(n * 100) / 100;

/* ── Galaxy geometry (nearest neighbour & neutral distances) ──────────── */

interface GalaxyMetrics {
  nearestCommanderMedian: number;
  nearestCommanderMean: number;
  nearestAnyWorldMedian: number;
  nearestNeutralMedian: Record<NeutralTier, number>;
  galaxy: ReturnType<typeof generateGalaxy>;
}

function measureGalaxy(): GalaxyMetrics {
  const galaxy = generateGalaxy(GALAXY_SEED, MULTI_WORLD.neutralSlotPool);
  const commanders = galaxy.slots.slice(0, MULTI_WORLD.capitalSlots);
  const bots = galaxy.slots.slice(MULTI_WORLD.capitalSlots, MULTI_WORLD.capitalSlots + MULTI_WORLD.botSlots);
  const t1Start = MULTI_WORLD.capitalSlots + MULTI_WORLD.botSlots;
  const t2Start = t1Start + MULTI_WORLD.neutralCounts[1];
  const t3Start = t2Start + MULTI_WORLD.neutralCounts[2];
  const neutrals: Record<NeutralTier, typeof galaxy.slots> = {
    1: galaxy.slots.slice(t1Start, t2Start),
    2: galaxy.slots.slice(t2Start, t3Start),
    3: galaxy.slots.slice(t3Start),
  };

  const nnCommander: number[] = [];
  const nnAny: number[] = [];
  const nnNeutral: Record<NeutralTier, number[]> = { 1: [], 2: [], 3: [] };

  // Sample every 5th commander slot (200 seats) for a fast deterministic distance distribution.
  for (let i = 0; i < commanders.length; i += 5) {
    const me = commanders[i]!;
    let bestCmd = Infinity;
    for (const other of commanders) {
      if (other.index === me.index) continue;
      const d = distance(me, other);
      if (d < bestCmd) bestCmd = d;
    }
    nnCommander.push(bestCmd);

    let bestAny = bestCmd;
    for (const other of bots) {
      const d = distance(me, other);
      if (d < bestAny) bestAny = d;
    }
    nnAny.push(bestAny);

    for (const tier of [1, 2, 3] as const) {
      let bestN = Infinity;
      for (const n of neutrals[tier]) {
        const d = distance(me, n);
        if (d < bestN) bestN = d;
      }
      nnNeutral[tier].push(bestN);
    }
  }

  return {
    nearestCommanderMedian: median(nnCommander),
    nearestCommanderMean: mean(nnCommander),
    nearestAnyWorldMedian: median(nnAny),
    nearestNeutralMedian: {
      1: median(nnNeutral[1]),
      2: median(nnNeutral[2]),
      3: median(nnNeutral[3]),
    },
    galaxy,
  };
}

/* ── Section 1: Passive income & Storage ──────────────────────────────── */

interface PassiveRow {
  km: number;
  refineries: string;
  extractors: string;
  drills: string;
  baseIncome: Res3;
  techIncome: Res3;
  techs: TreeLevels;
  baseStorage: Res3;
  techStorage: Res3;
  hoursToFillAlloy: number;
  hoursToFillDeut: number;
}

function measurePassive(): PassiveRow[] {
  return KMS.map((km) => {
    const techs = producerTechsAt(km);
    const refN = countAt('ALLOY_REFINERY', km);
    const refL = topLevelAt('ALLOY_REFINERY', km);
    const extN = countAt('CRYSTAL_EXTRACTOR', km);
    const extL = topLevelAt('CRYSTAL_EXTRACTOR', km);
    const drlN = countAt('DEUTERIUM_DRILL', km);
    const drlL = topLevelAt('DEUTERIUM_DRILL', km);

    const baseIncome: Res3 = {
      ALLOY: refN * collectorPerHour('ALLOY_REFINERY', refL),
      CRYSTAL: extN * collectorPerHour('CRYSTAL_EXTRACTOR', extL),
      DEUTERIUM: drlN * collectorPerHour('DEUTERIUM_DRILL', drlL),
    };
    const techIncome: Res3 = {
      ALLOY: refN * collectorPerHour('ALLOY_REFINERY', refL, techs),
      CRYSTAL: extN * collectorPerHour('CRYSTAL_EXTRACTOR', extL, techs),
      DEUTERIUM: drlN * collectorPerHour('DEUTERIUM_DRILL', drlL, techs),
    };

    const storBuildings: BaseBuilding[] = [
      { id: 'cc', type: 'COMMAND_CENTER', level: km },
      ...Array.from({ length: countAt('ALLOY_STORAGE', km) }, (_, i): BaseBuilding => ({
        id: `as${String(i)}`, type: 'ALLOY_STORAGE', level: topLevelAt('ALLOY_STORAGE', km),
      })),
      ...Array.from({ length: countAt('CRYSTAL_STORAGE', km) }, (_, i): BaseBuilding => ({
        id: `cs${String(i)}`, type: 'CRYSTAL_STORAGE', level: topLevelAt('CRYSTAL_STORAGE', km),
      })),
      ...Array.from({ length: countAt('DEUTERIUM_STORAGE', km) }, (_, i): BaseBuilding => ({
        id: `ds${String(i)}`, type: 'DEUTERIUM_STORAGE', level: topLevelAt('DEUTERIUM_STORAGE', km),
      })),
    ];

    const baseStorage: Res3 = {
      ALLOY: storBuildings.reduce((n, b) => n + buildingStorage(b.type, b.level, 'ALLOY'), 0),
      CRYSTAL: storBuildings.reduce((n, b) => n + buildingStorage(b.type, b.level, 'CRYSTAL'), 0),
      DEUTERIUM: storBuildings.reduce((n, b) => n + buildingStorage(b.type, b.level, 'DEUTERIUM'), 0),
    };
    const techStorage: Res3 = {
      ALLOY: storBuildings.reduce((n, b) => n + buildingStorage(b.type, b.level, 'ALLOY', techs), 0),
      CRYSTAL: storBuildings.reduce((n, b) => n + buildingStorage(b.type, b.level, 'CRYSTAL', techs), 0),
      DEUTERIUM: storBuildings.reduce((n, b) => n + buildingStorage(b.type, b.level, 'DEUTERIUM', techs), 0),
    };

    return {
      km,
      refineries: `${String(refN)}×L${String(refL)}`,
      extractors: `${String(extN)}×L${String(extL)}`,
      drills: drlN > 0 ? `${String(drlN)}×L${String(drlL)}` : '0',
      baseIncome,
      techIncome,
      techs,
      baseStorage,
      techStorage,
      hoursToFillAlloy: baseIncome.ALLOY > 0 ? baseStorage.ALLOY / baseIncome.ALLOY : 0,
      hoursToFillDeut: baseIncome.DEUTERIUM > 0 ? baseStorage.DEUTERIUM / baseIncome.DEUTERIUM : 0,
    };
  });
}

/* ── Section 2: Upgrade cost, builder time, wall-clock days ───────────── */

interface UpgradeRow {
  km: number;
  buildingCost: Res3;
  wallCostAlloy: number;
  wallAltCrystalEligible: number;
  totalCost: Res3;
  ccSeconds: number;
  totalBuilderSeconds: number;
  techBuilderSeconds: number;
  docks: number;
  builderDays: number;
  builderDaysZeroGem1Dock: number;
  builderDaysTech: number;
  passiveDaysAlloy: number;
  passiveDaysCrystal: number;
  passiveDaysBottleneck: number;
  passiveDaysOptimalWallSplit: number;
  passiveDaysTech: number;
  wallClockDays: number;
  wallClockDaysZeroGem1Dock: number;
  wallClockDaysOptimalWallSplit: number;
}

function measureUpgrades(passive: readonly PassiveRow[]): UpgradeRow[] {
  const startCounts = new Map<BaseItemType, { count: number; level: number }>();
  for (const b of starterBase(0).econ.buildings) {
    if (b.type === 'BUILDER_DOCK') continue;
    const prev = startCounts.get(b.type);
    startCounts.set(b.type, { count: (prev?.count ?? 0) + 1, level: Math.max(prev?.level ?? 0, b.level) });
  }

  return KMS.map((km, idx) => {
    const buildingCost = zeroRes();
    let wallCostAlloy = 0;
    let wallAltCrystalEligible = 0;
    let ccSeconds = 0;
    let totalBuilderSeconds = 0;
    let techBuilderSeconds = 0;
    const techs = producerTechsAt(km);

    if (km > 1) {
      const ccLevel = levelsOf('COMMAND_CENTER')[km - 1]!;
      if (ccLevel.resource !== 'GEMS') buildingCost[ccLevel.resource] += ccLevel.cost;
      ccSeconds = ccLevel.seconds;
      totalBuilderSeconds += ccLevel.seconds;
      techBuilderSeconds += buildSeconds('COMMAND_CENTER', km, techs);
    }

    for (const type of ALL_ITEM_TYPES) {
      if (type === 'COMMAND_CENTER') continue;
      const curCount = countAt(type, km);
      const curTop = topLevelAt(type, km);
      const prevCount = km === 1 ? (startCounts.get(type)?.count ?? 0) : countAt(type, km - 1);
      const prevTop = km === 1 ? (startCounts.get(type)?.level ?? 0) : topLevelAt(type, km - 1);
      const levels = levelsOf(type);

      const addRange = (copies: number, fromLv: number, toLv: number) => {
        if (copies <= 0 || toLv < fromLv) return;
        for (let lv = fromLv; lv <= toLv; lv++) {
          const row = levels[lv - 1]!;
          if (row.resource === 'GEMS') continue;
          const cost = row.cost * copies;
          if (type === 'ENERGY_WALL') {
            wallCostAlloy += cost;
            if (row.altResource === 'CRYSTAL') wallAltCrystalEligible += cost;
          } else {
            buildingCost[row.resource] += cost;
          }
          totalBuilderSeconds += row.seconds * copies;
          techBuilderSeconds += buildSeconds(type, lv, techs) * copies;
        }
      };

      addRange(prevCount, prevTop + 1, curTop);
      addRange(curCount - prevCount, 1, curTop);
    }

    const totalCost: Res3 = {
      ALLOY: buildingCost.ALLOY + wallCostAlloy,
      CRYSTAL: buildingCost.CRYSTAL,
      DEUTERIUM: buildingCost.DEUTERIUM,
    };

    const docks = docksForKm(km);
    const remSec = totalBuilderSeconds - ccSeconds;
    const ccTechSec = km > 1 ? buildSeconds('COMMAND_CENTER', km, techs) : 0;
    const remTechSec = techBuilderSeconds - ccTechSec;

    const builderDays = (ccSeconds + remSec / docks) / DAY_SEC;
    const builderDaysZeroGem1Dock = totalBuilderSeconds / DAY_SEC;
    const builderDaysTech = (ccTechSec + remTechSec / docks) / DAY_SEC;

    const inc = passive[idx]!.baseIncome;
    const incTech = passive[idx]!.techIncome;
    const passiveDaysAlloy = inc.ALLOY > 0 ? totalCost.ALLOY / (inc.ALLOY * 24) : 0;
    const passiveDaysCrystal = inc.CRYSTAL > 0 ? totalCost.CRYSTAL / (inc.CRYSTAL * 24) : 0;
    const passiveDaysBottleneck = Math.max(passiveDaysAlloy, passiveDaysCrystal);

    const shiftable = Math.min(wallAltCrystalEligible, Math.max(0, (totalCost.ALLOY - totalCost.CRYSTAL) / 2));
    const optAlloy = totalCost.ALLOY - shiftable;
    const optCrystal = totalCost.CRYSTAL + shiftable;
    const passiveDaysOptimalWallSplit = Math.max(
      inc.ALLOY > 0 ? optAlloy / (inc.ALLOY * 24) : 0,
      inc.CRYSTAL > 0 ? optCrystal / (inc.CRYSTAL * 24) : 0,
    );

    const passiveDaysTech = Math.max(
      incTech.ALLOY > 0 ? totalCost.ALLOY / (incTech.ALLOY * 24) : 0,
      incTech.CRYSTAL > 0 ? totalCost.CRYSTAL / (incTech.CRYSTAL * 24) : 0,
    );

    return {
      km,
      buildingCost,
      wallCostAlloy,
      wallAltCrystalEligible,
      totalCost,
      ccSeconds,
      totalBuilderSeconds,
      techBuilderSeconds,
      docks,
      builderDays,
      builderDaysZeroGem1Dock,
      builderDaysTech,
      passiveDaysAlloy,
      passiveDaysCrystal,
      passiveDaysBottleneck,
      passiveDaysOptimalWallSplit,
      passiveDaysTech,
      wallClockDays: Math.max(builderDays, passiveDaysBottleneck),
      wallClockDaysZeroGem1Dock: Math.max(builderDaysZeroGem1Dock, passiveDaysBottleneck),
      wallClockDaysOptimalWallSplit: Math.max(builderDays, passiveDaysOptimalWallSplit),
    };
  });
}

/* ── Section 3: Army mix & Lab research ───────────────────────────────── */

interface BuiltArmy {
  cap: number;
  used: number;
  counts: Partial<Record<ShipType, number>>;
  levels: Partial<Record<ShipType, number>>;
  ships: ArmyShip[];
  cost: Res3;
  trainSec: number;
  trainSecTech: number;
}

function buildArmyForCapacity(km: number, cap: number): BuiltArmy {
  const unlocked = (s: ShipType): boolean => SHIPS[s].unlockKm <= km;
  const shares: Partial<Record<ShipType, number>> = {
    SHIELD: unlocked('SHIELD') ? 35 : 0,
    BOMBER: unlocked('BOMBER') ? 25 : 0,
    SNIPER: unlocked('SNIPER') ? 20 : 0,
  };

  let remaining = cap;
  const counts: Partial<Record<ShipType, number>> = {};
  for (const ship of ['SHIELD', 'BOMBER', 'SNIPER'] as const) {
    const pct = shares[ship] ?? 0;
    if (pct <= 0) continue;
    const h = SHIPS[ship].housing;
    const n = Math.min(Math.floor(Math.floor((cap * pct) / 100) / h), Math.floor(remaining / h));
    if (n > 0) {
      counts[ship] = n;
      remaining -= n * h;
    }
  }
  const swarms = Math.floor(remaining / SHIPS.SWARM.housing);
  if (swarms > 0) {
    counts.SWARM = (counts.SWARM ?? 0) + swarms;
    remaining -= swarms * SHIPS.SWARM.housing;
  }
  if (remaining >= SHIPS.SNIPER.housing && unlocked('SNIPER')) {
    const extra = Math.floor(remaining / SHIPS.SNIPER.housing);
    counts.SNIPER = (counts.SNIPER ?? 0) + extra;
    remaining -= extra * SHIPS.SNIPER.housing;
  }

  const levels: Partial<Record<ShipType, number>> = {};
  const ships: ArmyShip[] = [];
  const cost = zeroRes();
  let trainSec = 0;
  let trainSecTech = 0;

  for (const ship of SHIP_TYPES) {
    const n = counts[ship] ?? 0;
    if (n <= 0) continue;
    const lv = shipLevelAtKm(ship, km);
    levels[ship] = lv;
    const spec = SHIPS[ship];
    for (const r of STORED) cost[r] += spec.trainCost[lv - 1]![r] * n;
    trainSec += spec.trainSeconds * n;
    trainSecTech += trainSeconds(ship) * n;
    for (let i = 0; i < n; i++) ships.push({ ship, level: lv, hpLost: 0 });
  }

  return { cap, used: cap - remaining, counts, levels, ships, cost, trainSec, trainSecTech };
}

interface ArmyResearchRow {
  km: number;
  labLevel: number;
  army: BuiltArmy;
  stepResearchCost: Res3;
  stepResearchSec: number;
  cumResearchCost: Res3;
  cumResearchSec: number;
}

function measureArmyAndResearch(): ArmyResearchRow[] {
  return KMS.map((km) => {
    const hangars = countAt('FLEET_HANGAR', km);
    const hangarLv = topLevelAt('FLEET_HANGAR', km);
    const cap = hangars * (levelsOf('FLEET_HANGAR')[hangarLv - 1]?.housing ?? 0);
    const army = buildArmyForCapacity(km, cap);
    const lab = topLevelAt('RESEARCH_LAB', km);
    const prevLab = km > 1 ? topLevelAt('RESEARCH_LAB', km - 1) : 0;

    const stepResearchCost = zeroRes();
    let stepResearchSec = 0;
    const cumResearchCost = zeroRes();
    let cumResearchSec = 0;

    for (const ship of SHIP_TYPES) {
      for (let lv = 1; lv < SHIPS[ship].maxLevel; lv++) {
        const step = researchStep(ship, lv);
        if (!step || step.lab > lab || step.resource === 'GEMS') continue;
        cumResearchCost[step.resource] += step.cost;
        cumResearchSec += step.seconds;
        if (step.lab > prevLab) {
          stepResearchCost[step.resource] += step.cost;
          stepResearchSec += step.seconds;
        }
      }
    }

    return { km, labLevel: lab, army, stepResearchCost, stepResearchSec, cumResearchCost, cumResearchSec };
  });
}

/* ── Sections 4 & 5: Raid simulation via siege2d (worker-thread sharded) ─ */

type Side = 'N' | 'S' | 'E' | 'W';
const SIDES: readonly Side[] = ['N', 'S', 'E', 'W'];
const WAVE_TICK: Record<ShipType, number> = {
  SHIELD: 0,
  GUARDIAN: 30,
  REPAIR: 90,
  SWARM: 120,
  HUNTER: 120,
  BOMBER: 180,
  LANCER: 180,
  SNIPER: 210,
  ASSASSIN: 150,
  VORTEX: 150,
  EMP: 150,
};
const DROP_SPACING_TICKS = 4;

function dropPointOnSide(mask: Uint8Array, side: Side, along: number): { x: number; y: number } {
  if (side === 'N') {
    let bestY = 1.5;
    for (let y = 1; y <= 18; y++) {
      if (canDeployAt(mask, along, y + 0.5)) bestY = y + 0.5;
      else break;
    }
    return { x: along, y: bestY };
  }
  if (side === 'S') {
    let bestY = 40.5;
    for (let y = 40; y >= 23; y--) {
      if (canDeployAt(mask, along, y + 0.5)) bestY = y + 0.5;
      else break;
    }
    return { x: along, y: bestY };
  }
  if (side === 'W') {
    let bestX = 1.5;
    for (let x = 1; x <= 18; x++) {
      if (canDeployAt(mask, x + 0.5, along)) bestX = x + 0.5;
      else break;
    }
    return { x: bestX, y: along };
  }
  let bestX = 40.5;
  for (let x = 40; x >= 23; x--) {
    if (canDeployAt(mask, x + 0.5, along)) bestX = x + 0.5;
    else break;
  }
  return { x: bestX, y: along };
}

function buildSideDrops(fleet: readonly ArmyShip[], mask: Uint8Array, side: Side): DropCommand[] {
  const byType = new Map<ShipType, number>();
  for (const s of fleet) byType.set(s.ship, (byType.get(s.ship) ?? 0) + 1);

  const cmds: DropCommand[] = [];
  for (const [ship, count] of byType) {
    const baseTick = WAVE_TICK[ship];
    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0.5 : i / (count - 1);
      const along = 12 + frac * 18;
      const pt = dropPointOnSide(mask, side, along);
      cmds.push({ tick: baseTick + i * DROP_SPACING_TICKS, ship, x: pt.x, y: pt.y });
    }
  }
  cmds.sort((a, b) => a.tick - b.tick);
  return cmds;
}

function templateEconWithStock(layout: readonly LayoutItem[]): BaseState {
  const buildings: BaseBuilding[] = layout
    .filter((i): i is Extract<LayoutItem, { kind: 'BUILDING' }> => i.kind === 'BUILDING')
    .map((b) => {
      const colMax = levelsOf(b.type)[b.level - 1]?.collectorMax;
      return colMax !== undefined
        ? { id: b.id, type: b.type, level: b.level, stockUnits: Math.floor(colMax * 0.5) * HOUR_MS }
        : { id: b.id, type: b.type, level: b.level };
    });
  const base: BaseState = { buildings, resources: zeroRes(), gems: 0, boostUntil: 0, settledAt: 0 };
  const cap = storageCapacity(base);
  return {
    ...base,
    resources: {
      ALLOY: Math.floor(cap.ALLOY * 0.6),
      CRYSTAL: Math.floor(cap.CRYSTAL * 0.6),
      DEUTERIUM: Math.floor(cap.DEUTERIUM * 0.6),
    },
  };
}

function templateGarrison(layout: readonly LayoutItem[], km: number, fillShare: number) {
  if (fillShare <= 0) return [];
  const buildings: BaseBuilding[] = layout
    .filter((i): i is Extract<LayoutItem, { kind: 'BUILDING' }> => i.kind === 'BUILDING')
    .map((b) => ({ id: b.id, type: b.type, level: b.level }));
  const cap = Math.floor(armyCapacity(buildings) * fillShare);
  const defArmy = buildArmyForCapacity(km, cap);
  const fakeDoc: BaseDoc = {
    econ: { buildings, resources: zeroRes(), gems: 0, boostUntil: 0, settledAt: 0 },
    placed: {},
    obstacles: [],
    army: defArmy.ships,
    nextId: 1,
    obstaclesCleared: 0,
    training: [],
    research: {},
    researching: null,
    repair: null,
    clanHangar: [],
  };
  return defenders(fakeDoc);
}

interface SingleBattleMetrics {
  stars: number;
  percent: number;
  ticks: number;
  battleMin: number;
  grossLoot: Res3;
  lossCost: Res3;
  repairCost: Res3;
  fuelCost: number;
  net: Res3;
  shipsSent: number;
  shipsLost: number;
  shipsWoundedPaid: number;
  replaceTrainMin: number;
  repairMin: number;
  roundTripMin: number;
  attackerMin: number;
}

function runSingleSide(input: {
  attackerKm: number;
  attackerArmy: BuiltArmy;
  layout: readonly LayoutItem[];
  mask: Uint8Array;
  garrisons: readonly { buildingId: string; ships: readonly ArmyShip[] }[];
  loot: LootTable;
  seed: number;
  side: Side;
  distanceUnits: number;
}): SingleBattleMetrics {
  const { attackerKm, attackerArmy, layout, mask, loot, seed, side, distanceUnits } = input;
  const cmds = buildSideDrops(attackerArmy.ships, mask, side);
  const checked = validateDrops(cmds, attackerArmy.ships, mask);
  if (!checked.ok) {
    throw new Error(`Invalid drop at KM ${String(attackerKm)} seed ${String(seed)} side ${side}: ${checked.code}`);
  }
  const siege = createSiege({
    layout,
    seed: seed * 10 + SIDES.indexOf(side),
    reserve: checked.drops.length,
  });
  queueDrops(siege, checked.drops);
  while (!siege.finished) stepSiege(siege);

  const fought = siegeResult(siege);
  const rawSurvivors = fleetAfter(attackerArmy.ships, cmds, fought);
  const taken = lootTaken(loot, fought.destroyed).total;

  const survByType = new Map<ShipType, number>();
  for (const s of rawSurvivors) survByType.set(s.ship, (survByType.get(s.ship) ?? 0) + 1);
  const lossCost = zeroRes();
  let shipsLost = 0;
  let replaceTrainSec = 0;
  for (const ship of SHIP_TYPES) {
    const sent = attackerArmy.counts[ship] ?? 0;
    const lived = survByType.get(ship) ?? 0;
    const dead = Math.max(0, sent - lived);
    if (dead <= 0) continue;
    shipsLost += dead;
    const lv = attackerArmy.levels[ship] ?? 1;
    const spec = SHIPS[ship];
    for (const r of STORED) lossCost[r] += spec.trainCost[lv - 1]![r] * dead;
    replaceTrainSec += spec.trainSeconds * dead;
  }

  const landedDoc = landFleet(starterBase(0), rawSurvivors);
  const wounded = landedDoc.army.filter((s) => s.hpLost > 0);
  const repairCost = zeroRes();
  let repairSec = 0;
  for (const s of wounded) {
    const share = Math.min(1, s.hpLost / shipMaxHp(s.ship, s.level));
    const spec = SHIPS[s.ship];
    for (const r of STORED) repairCost[r] += Math.ceil(spec.trainCost[s.level - 1]![r] * share);
    repairSec += spec.trainSeconds * share;
  }
  const yardLevel = topLevelAt('REPAIR_YARD', attackerKm);
  const repairMin = repairSec > 0 ? Math.ceil(repairSec / repairSpeed(yardLevel)) / 60 : 0;

  const fleetMap: Fleet = attackerArmy.counts;
  const fuelCost = missionFuel(fleetMap, distanceUnits, 2, 'HOSTILE', 1);
  const roundTripMin = 2 * fleetTravelExact(distanceUnits, fleetMap, UNAIDED);
  const battleMin = fought.ticks / SIEGE.tickRate / 60;
  const attackerMin = roundTripMin + ORBIT_WAIT_MIN + battleMin;

  const net: Res3 = {
    ALLOY: taken.ALLOY - lossCost.ALLOY - repairCost.ALLOY,
    CRYSTAL: taken.CRYSTAL - lossCost.CRYSTAL - repairCost.CRYSTAL,
    DEUTERIUM: taken.DEUTERIUM - lossCost.DEUTERIUM - repairCost.DEUTERIUM - fuelCost,
  };

  return {
    stars: fought.stars,
    percent: fought.percent,
    ticks: fought.ticks,
    battleMin,
    grossLoot: taken,
    lossCost,
    repairCost,
    fuelCost,
    net,
    shipsSent: attackerArmy.ships.length,
    shipsLost,
    shipsWoundedPaid: wounded.length,
    replaceTrainMin: replaceTrainSec / 60,
    repairMin,
    roundTripMin,
    attackerMin,
  };
}

function pickBestSide(sides: readonly SingleBattleMetrics[]): SingleBattleMetrics {
  let best = sides[0]!;
  for (const m of sides.slice(1)) {
    const mAc = m.grossLoot.ALLOY + m.grossLoot.CRYSTAL;
    const bAc = best.grossLoot.ALLOY + best.grossLoot.CRYSTAL;
    if (m.stars > best.stars || (m.stars === best.stars && (m.percent > best.percent || (m.percent === best.percent && mAc > bAc)))) {
      best = m;
    }
  }
  return best;
}

interface RaidSummary {
  stars: number;
  percent: number;
  lossPct: number;
  grossLoot: Res3;
  lossCost: Res3;
  repairCost: Res3;
  fuelCost: number;
  netPerRaid: Res3;
  attackerMin: number;
  replaceTrainMin: number;
  repairMin: number;
  netPerHour: Res3;
  sustainableNetPerHour: Res3;
  vsPassiveAC: number;
  vsPassiveCrystal: number;
  vsPassiveDeut: number;
}

function summarizeBattles(rows: readonly SingleBattleMetrics[], passiveIncome: Res3): RaidSummary {
  const avg = (fn: (m: SingleBattleMetrics) => number): number => mean(rows.map(fn));
  const avgRes = (fn: (m: SingleBattleMetrics) => Res3): Res3 => ({
    ALLOY: avg((m) => fn(m).ALLOY),
    CRYSTAL: avg((m) => fn(m).CRYSTAL),
    DEUTERIUM: avg((m) => fn(m).DEUTERIUM),
  });

  const grossLoot = avgRes((m) => m.grossLoot);
  const lossCost = avgRes((m) => m.lossCost);
  const repairCost = avgRes((m) => m.repairCost);
  const fuelCost = avg((m) => m.fuelCost);
  const netPerRaid = avgRes((m) => m.net);
  const attackerMin = avg((m) => m.attackerMin);
  const replaceTrainMin = avg((m) => m.replaceTrainMin);
  const repairMin = avg((m) => m.repairMin);

  const netPerHour = scaleRes(netPerRaid, 60 / attackerMin);
  const cycleMin = Math.max(attackerMin, replaceTrainMin, repairMin);
  const sustainableNetPerHour = scaleRes(netPerRaid, 60 / cycleMin);

  const passiveAC = passiveIncome.ALLOY + passiveIncome.CRYSTAL;
  const netACPerHour = netPerHour.ALLOY + netPerHour.CRYSTAL;

  return {
    stars: avg((m) => m.stars),
    percent: avg((m) => m.percent),
    lossPct: avg((m) => (m.shipsSent > 0 ? (100 * m.shipsLost) / m.shipsSent : 0)),
    grossLoot,
    lossCost,
    repairCost,
    fuelCost,
    netPerRaid,
    attackerMin,
    replaceTrainMin,
    repairMin,
    netPerHour,
    sustainableNetPerHour,
    vsPassiveAC: passiveAC > 0 ? netACPerHour / passiveAC : 0,
    vsPassiveCrystal: passiveIncome.CRYSTAL > 0 ? netPerHour.CRYSTAL / passiveIncome.CRYSTAL : 0,
    vsPassiveDeut: passiveIncome.DEUTERIUM > 0 ? netPerHour.DEUTERIUM / passiveIncome.DEUTERIUM : 0,
  };
}

type BattleTask =
  | { kind: 'PVP'; km: number; seed: number; attackerArmy: BuiltArmy; distanceUnits: number }
  | { kind: 'NEUTRAL'; pairIndex: number; attackerKm: number; tier: NeutralTier; seed: number; attackerArmy: BuiltArmy; distanceUnits: number };

type BattleTaskResult =
  | {
    kind: 'PVP';
    km: number;
    seed: number;
    offeredLoot: Res3;
    best0: SingleBattleMetrics;
    sides0: SingleBattleMetrics[];
    best50: SingleBattleMetrics;
    sides50: SingleBattleMetrics[];
  }
  | {
    kind: 'NEUTRAL';
    pairIndex: number;
    seed: number;
    offeredLoot: Res3;
    best: SingleBattleMetrics;
    sides: SingleBattleMetrics[];
  };

function executeTask(task: BattleTask): BattleTaskResult {
  if (task.kind === 'PVP') {
    const layout = templateBase(task.km, task.seed);
    const mask = deployMask(layout);
    const loot = lootTable(templateEconWithStock(layout), task.km);
    const sides0 = SIDES.map((side) =>
      runSingleSide({ attackerKm: task.km, attackerArmy: task.attackerArmy, layout, mask, garrisons: [], loot, seed: task.seed, side, distanceUnits: task.distanceUnits }),
    );
    const garr50 = templateGarrison(layout, task.km, 0.5);
    const sides50 = SIDES.map((side) =>
      runSingleSide({ attackerKm: task.km, attackerArmy: task.attackerArmy, layout, mask, garrisons: garr50, loot, seed: task.seed, side, distanceUnits: task.distanceUnits }),
    );
    return {
      kind: 'PVP',
      km: task.km,
      seed: task.seed,
      offeredLoot: loot.total,
      best0: pickBestSide(sides0),
      sides0,
      best50: pickBestSide(sides50),
      sides50,
    };
  }
  const nKm = neutralKm(task.tier);
  const layout = templateBase(nKm, task.seed);
  const mask = deployMask(layout);
  const garrisons = neutralFleet(nKm, task.seed, layout);
  const loot = neutralLoot(layout, nKm, task.attackerKm);
  const sides = SIDES.map((side) =>
    runSingleSide({ attackerKm: task.attackerKm, attackerArmy: task.attackerArmy, layout, mask, garrisons, loot, seed: task.seed, side, distanceUnits: task.distanceUnits }),
  );
  return {
    kind: 'NEUTRAL',
    pairIndex: task.pairIndex,
    seed: task.seed,
    offeredLoot: loot.total,
    best: pickBestSide(sides),
    sides,
  };
}

async function runTasksInWorkers(tasks: readonly BattleTask[]): Promise<BattleTaskResult[]> {
  // Cap at 4 workers: matches physical cores and avoids hyperthread/cache thrash on 8-logical-CPU hosts.
  const workerCount = Math.min(4, Math.max(1, availableParallelism()), tasks.length);
  if (workerCount <= 1) return tasks.map(executeTask);

  // Longest-processing-time-first dynamic queue eliminates straggler workers.
  const order = tasks
    .map((task, index) => ({
      index,
      weight: task.kind === 'PVP' ? task.km * 2 : task.attackerKm + neutralKm(task.tier),
    }))
    .sort((a, b) => b.weight - a.weight || a.index - b.index)
    .map((x) => x.index);

  let cursor = 0;
  const results = new Array<BattleTaskResult>(tasks.length);
  const scriptHref = new URL(import.meta.url).href;
  const bootstrap = `import { register } from 'tsx/esm/api'; register(); await import(${JSON.stringify(scriptHref)});`;

  await Promise.all(
    Array.from({ length: workerCount }, () =>
      new Promise<void>((resolve, reject) => {
        const worker = new Worker(bootstrap, {
          eval: true,
          resourceLimits: { maxOldGenerationSizeMb: 512 },
        });
        const nextJob = () => {
          if (cursor < order.length) {
            const index = order[cursor++]!;
            worker.postMessage({ index, task: tasks[index]! });
          } else {
            worker.postMessage(null);
          }
        };
        worker.on('message', (msg: 'READY' | { index: number; result: BattleTaskResult }) => {
          if (msg !== 'READY') results[msg.index] = msg.result;
          nextJob();
        });
        worker.on('error', reject);
        worker.on('exit', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`Worker stopped with exit code ${String(code)}`));
        });
      }),
    ),
  );
  return results;
}

const NEUTRAL_PAIRS: readonly (readonly [number, NeutralTier])[] = [
  [1, 1],
  [2, 1],
  [3, 1],
  [4, 1],
  [5, 2],
  [6, 2],
  [7, 3],
  [8, 3],
];

/* ── Section 6: Asteroid mining (MINING_DOCK) ─────────────────────────── */

interface MiningRow {
  km: number;
  dockLevel: number;
  craft: number;
  derrick: boolean;
  holdPerCraft: number;
  maxTripHold: number;
  avgTripYieldTotal: number;
  avgTripAlloy: number;
  avgTripCrystal: number;
  avgRoundTripMin: number;
  maxTripsPerHour: number;
  miningPerHourTotal: number;
  miningPerHourAlloy: number;
  miningPerHourCrystal: number;
  passiveACPerHour: number;
  tripVsPassiveHourPct: number;
  miningHourVsPassivePct: number;
}

function measureMining(passive: readonly PassiveRow[], galaxyMetrics: GalaxyMetrics): MiningRow[] {
  const gen = currentAsteroidGeneration();
  const day4StartMin = 4 * 24 * 60;
  const rocks = [0, 1, 2].flatMap((h) => {
    const start = day4StartMin + h * 60;
    const lanes = planAsteroidHour({
      activePlayers: 60,
      hourStartsAtMinute: start,
      spawnFromMinute: start,
      seasonEndsAtMinute: start + 10_000,
      showers: [],
    });
    return generateAsteroidHour({
      hourOrdinal: 96 + h,
      lanes,
      levelWeights: ASTEROID_DYNAMIC.levelWeights,
      generation: gen,
      rng: mulberry32(GALAXY_SEED + 1000 + h),
      isotopeSeed: GALAXY_SEED,
    });
  });

  const nowMin = day4StartMin + 90;
  // In v2, ISOTOPE_SPECTROMETRY research is absent, so isotopeRich rocks are refused (`mining.ts:508`).
  const mineable = rocks.filter((a) => !a.isotopeRich && a.appearsAt <= nowMin && a.expiresAt > nowMin + 20);
  const sampleCommanders = galaxyMetrics.galaxy.slots.slice(0, MULTI_WORLD.capitalSlots).filter((_, idx) => idx % 25 === 0);

  return KMS.map((km, idx) => {
    const dockLevel = topLevelAt('MINING_DOCK', km);
    const craft = miningDockCraft(dockLevel);
    const derrick = miningDockDerrick(dockLevel);
    const orbit: SatelliteSet = derrick ? ['DERRICK'] : [];
    const holdPerCraft = prospectorHold(orbit, {});
    const maxTripHold = craft * holdPerCraft;
    const passiveAC = passive[idx]!.baseIncome.ALLOY + passive[idx]!.baseIncome.CRYSTAL;

    if (craft === 0) {
      return {
        km, dockLevel, craft, derrick, holdPerCraft, maxTripHold,
        avgTripYieldTotal: 0, avgTripAlloy: 0, avgTripCrystal: 0,
        avgRoundTripMin: 0, maxTripsPerHour: 0,
        miningPerHourTotal: 0, miningPerHourAlloy: 0, miningPerHourCrystal: 0,
        passiveACPerHour: passiveAC, tripVsPassiveHourPct: 0, miningHourVsPassivePct: 0,
      };
    }

    const outSpeed = prospectorSpeed(orbit);
    const retSpeed = prospectorReturnSpeed(orbit, true);
    const tripMins: number[] = [];
    const yieldsA: number[] = [];
    const yieldsC: number[] = [];

    for (const pos of sampleCommanders) {
      let best: { totalMin: number; alloy: number; crystal: number } | null = null;
      for (const rock of mineable) {
        const hit = interceptAsteroid(pos, outSpeed, rock, nowMin);
        if (!hit) continue;
        const outMin = hit.meetsAtMinutes - nowMin;
        const retMin = travelExact(distance(hit.at, pos), retSpeed);
        const totalMin = outMin + retMin;
        if (!best || totalMin < best.totalMin) {
          const claim = claimOre(rock.ore, maxTripHold, rock.crystalShare, rock.deuteriumShare);
          best = { totalMin, alloy: claim.alloy, crystal: claim.crystal };
        }
      }
      if (best) {
        tripMins.push(best.totalMin);
        yieldsA.push(best.alloy);
        yieldsC.push(best.crystal);
      }
    }

    const avgRoundTripMin = mean(tripMins);
    const avgTripAlloy = mean(yieldsA);
    const avgTripCrystal = mean(yieldsC);
    const avgTripYieldTotal = avgTripAlloy + avgTripCrystal;
    const maxTripsPerHour = avgRoundTripMin > 0 ? 60 / avgRoundTripMin : 0;
    const miningPerHourAlloy = avgTripAlloy * maxTripsPerHour;
    const miningPerHourCrystal = avgTripCrystal * maxTripsPerHour;
    const miningPerHourTotal = avgTripYieldTotal * maxTripsPerHour;

    return {
      km,
      dockLevel,
      craft,
      derrick,
      holdPerCraft,
      maxTripHold,
      avgTripYieldTotal,
      avgTripAlloy,
      avgTripCrystal,
      avgRoundTripMin,
      maxTripsPerHour,
      miningPerHourTotal,
      miningPerHourAlloy,
      miningPerHourCrystal,
      passiveACPerHour: passiveAC,
      tripVsPassiveHourPct: passiveAC > 0 ? (100 * avgTripYieldTotal) / passiveAC : 0,
      miningHourVsPassivePct: passiveAC > 0 ? (100 * miningPerHourTotal) / passiveAC : 0,
    };
  });
}

function formatRaidSummary(s: RaidSummary) {
  return {
    stars: r2(s.stars),
    pct: r1(s.percent),
    lossPct: r1(s.lossPct),
    grossA: r0(s.grossLoot.ALLOY),
    grossC: r0(s.grossLoot.CRYSTAL),
    grossD: r1(s.grossLoot.DEUTERIUM),
    lossC: r0(s.lossCost.CRYSTAL),
    repairC: r0(s.repairCost.CRYSTAL),
    fuelD: r1(s.fuelCost),
    netA: r0(s.netPerRaid.ALLOY),
    netC: r0(s.netPerRaid.CRYSTAL),
    netD: r1(s.netPerRaid.DEUTERIUM),
    netAC: r0(s.netPerRaid.ALLOY + s.netPerRaid.CRYSTAL),
    atkMin: r1(s.attackerMin),
    trainMin: r1(s.replaceTrainMin),
    repairMin: r1(s.repairMin),
    netA_h: r0(s.netPerHour.ALLOY),
    netC_h: r0(s.netPerHour.CRYSTAL),
    netD_h: r1(s.netPerHour.DEUTERIUM),
    netAC_h: r0(s.netPerHour.ALLOY + s.netPerHour.CRYSTAL),
    sustAC_h: r0(s.sustainableNetPerHour.ALLOY + s.sustainableNetPerHour.CRYSTAL),
    sustC_h: r0(s.sustainableNetPerHour.CRYSTAL),
    vsPassiveAC: r2(s.vsPassiveAC),
    vsPassiveC: r2(s.vsPassiveCrystal),
    vsPassiveD: r2(s.vsPassiveDeut),
  };
}

async function main(): Promise<void> {
  const t0 = Date.now();
  const galaxyMetrics = measureGalaxy();
  const passive = measurePassive();
  const upgrades = measureUpgrades(passive);
  const armies = measureArmyAndResearch();

  const tasks: BattleTask[] = [];
  for (let i = 0; i < KMS.length; i++) {
    const km = KMS[i]!;
    for (const seed of SEEDS) {
      tasks.push({
        kind: 'PVP',
        km,
        seed,
        attackerArmy: armies[i]!.army,
        distanceUnits: galaxyMetrics.nearestCommanderMedian,
      });
    }
  }
  for (let pairIndex = 0; pairIndex < NEUTRAL_PAIRS.length; pairIndex++) {
    const [attackerKm, tier] = NEUTRAL_PAIRS[pairIndex]!;
    for (const seed of NEUTRAL_SEEDS) {
      tasks.push({
        kind: 'NEUTRAL',
        pairIndex,
        attackerKm,
        tier,
        seed,
        attackerArmy: armies[attackerKm - 1]!.army,
        distanceUnits: galaxyMetrics.nearestNeutralMedian[tier],
      });
    }
  }

  const results = await runTasksInWorkers(tasks);

  const pvpByKm = new Map<number, Extract<BattleTaskResult, { kind: 'PVP' }>[]>();
  const neutralByPair = new Map<number, Extract<BattleTaskResult, { kind: 'NEUTRAL' }>[]>();
  for (const res of results) {
    if (res.kind === 'PVP') {
      const list = pvpByKm.get(res.km) ?? [];
      list.push(res);
      pvpByKm.set(res.km, list);
    } else {
      const list = neutralByPair.get(res.pairIndex) ?? [];
      list.push(res);
      neutralByPair.set(res.pairIndex, list);
    }
  }

  const pvp = ([0, 50] as const).flatMap((homeFleetPct) =>
    KMS.map((km, idx) => {
      const rows = (pvpByKm.get(km) ?? []).sort((a, b) => a.seed - b.seed);
      const offeredLoot: Res3 = {
        ALLOY: mean(rows.map((r) => r.offeredLoot.ALLOY)),
        CRYSTAL: mean(rows.map((r) => r.offeredLoot.CRYSTAL)),
        DEUTERIUM: mean(rows.map((r) => r.offeredLoot.DEUTERIUM)),
      };
      const bestRows = rows.map((r) => (homeFleetPct === 0 ? r.best0 : r.best50));
      const allRows = rows.flatMap((r) => (homeFleetPct === 0 ? r.sides0 : r.sides50));
      return {
        km,
        homeFleetPct,
        offeredLoot: { ALLOY: r0(offeredLoot.ALLOY), CRYSTAL: r0(offeredLoot.CRYSTAL), DEUTERIUM: r0(offeredLoot.DEUTERIUM) },
        best: formatRaidSummary(summarizeBattles(bestRows, passive[idx]!.baseIncome)),
        avg4: formatRaidSummary(summarizeBattles(allRows, passive[idx]!.baseIncome)),
      };
    }),
  );

  const neutral = NEUTRAL_PAIRS.map(([attackerKm, tier], pairIndex) => {
    const rows = (neutralByPair.get(pairIndex) ?? []).sort((a, b) => a.seed - b.seed);
    const offeredLoot: Res3 = {
      ALLOY: mean(rows.map((r) => r.offeredLoot.ALLOY)),
      CRYSTAL: mean(rows.map((r) => r.offeredLoot.CRYSTAL)),
      DEUTERIUM: mean(rows.map((r) => r.offeredLoot.DEUTERIUM)),
    };
    const bestRows = rows.map((r) => r.best);
    const allRows = rows.flatMap((r) => r.sides);
    return {
      attackerKm,
      tier,
      neutralKm: neutralKm(tier),
      dist: r0(galaxyMetrics.nearestNeutralMedian[tier]),
      offeredLoot: { ALLOY: r0(offeredLoot.ALLOY), CRYSTAL: r0(offeredLoot.CRYSTAL), DEUTERIUM: r0(offeredLoot.DEUTERIUM) },
      best: formatRaidSummary(summarizeBattles(bestRows, passive[attackerKm - 1]!.baseIncome)),
      avg4: formatRaidSummary(summarizeBattles(allRows, passive[attackerKm - 1]!.baseIncome)),
    };
  });

  const mining = measureMining(passive, galaxyMetrics);
  const elapsedMs = Date.now() - t0;

  const summary = {
    meta: {
      elapsedMs,
      galaxySeed: GALAXY_SEED,
      galaxyRadius: GALAXY.radius,
      minSeparation: GALAXY.minSeparation,
      nearestCommanderMedian: r1(galaxyMetrics.nearestCommanderMedian),
      nearestCommanderMean: r1(galaxyMetrics.nearestCommanderMean),
      nearestAnyWorldMedian: r1(galaxyMetrics.nearestAnyWorldMedian),
      nearestNeutralMedian: {
        T1: r1(galaxyMetrics.nearestNeutralMedian[1]),
        T2: r1(galaxyMetrics.nearestNeutralMedian[2]),
        T3: r1(galaxyMetrics.nearestNeutralMedian[3]),
      },
      prospectorBaseHold: PROSPECTOR.hold,
      derrickHoldMult: SATELLITES.DERRICK.hold,
      derrickSpeedMult: SATELLITES.DERRICK.speed,
      cocLootPerKm: Object.fromEntries(KMS.map((km) => [km, COC_LOOT_PER_KM[km]])),
    },
    passive: passive.map((p) => ({
      ...p,
      hoursToFillAlloy: r1(p.hoursToFillAlloy),
      hoursToFillDeut: r1(p.hoursToFillDeut),
    })),
    upgrades: upgrades.map((u) => ({
      km: u.km,
      buildingAlloy: u.buildingCost.ALLOY,
      buildingCrystal: u.buildingCost.CRYSTAL,
      wallAlloy: u.wallCostAlloy,
      wallAltCrystalEligible: u.wallAltCrystalEligible,
      totalAlloy: u.totalCost.ALLOY,
      totalCrystal: u.totalCost.CRYSTAL,
      totalBuilderDays1Dock: r2(u.builderDaysZeroGem1Dock),
      docks: u.docks,
      builderDays: r2(u.builderDays),
      builderDaysTech: r2(u.builderDaysTech),
      passiveDaysAlloy: r2(u.passiveDaysAlloy),
      passiveDaysCrystal: r2(u.passiveDaysCrystal),
      passiveDaysBottleneck: r2(u.passiveDaysBottleneck),
      passiveDaysOptimalWallSplit: r2(u.passiveDaysOptimalWallSplit),
      passiveDaysTech: r2(u.passiveDaysTech),
      wallClockDays: r2(u.wallClockDays),
      wallClockDaysZeroGem1Dock: r2(u.wallClockDaysZeroGem1Dock),
      wallClockDaysOptimalWallSplit: r2(u.wallClockDaysOptimalWallSplit),
    })),
    armies: armies.map((a) => ({
      km: a.km,
      lab: a.labLevel,
      cap: a.army.cap,
      used: a.army.used,
      counts: a.army.counts,
      levels: a.army.levels,
      trainCrystal: a.army.cost.CRYSTAL,
      trainMin: r1(a.army.trainSec / 60),
      trainMinTech: r1(a.army.trainSecTech / 60),
      stepResCrystal: a.stepResearchCost.CRYSTAL,
      stepResDeut: a.stepResearchCost.DEUTERIUM,
      stepResDays: r2(a.stepResearchSec / DAY_SEC),
      cumResCrystal: a.cumResearchCost.CRYSTAL,
      cumResDeut: a.cumResearchCost.DEUTERIUM,
      cumResDays: r2(a.cumResearchSec / DAY_SEC),
    })),
    pvp,
    neutral,
    mining: mining.map((m) => ({
      km: m.km,
      dockLevel: m.dockLevel,
      craft: m.craft,
      derrick: m.derrick,
      maxTripHold: m.maxTripHold,
      avgTripAlloy: r0(m.avgTripAlloy),
      avgTripCrystal: r0(m.avgTripCrystal),
      avgTripTotal: r0(m.avgTripYieldTotal),
      avgRoundTripMin: r1(m.avgRoundTripMin),
      miningPerHourTotal: r0(m.miningPerHourTotal),
      passiveACPerHour: m.passiveACPerHour,
      tripVsPassiveHourPct: r2(m.tripVsPassiveHourPct),
      miningHourVsPassivePct: r2(m.miningHourVsPassivePct),
    })),
  };

  console.log(JSON.stringify(summary, null, 2));
}

if (isMainThread) {
  await main();
} else if (parentPort) {
  const port = parentPort;
  port.on('message', (item: { index: number; task: BattleTask } | null) => {
    if (item === null) {
      port.close();
      return;
    }
    port.postMessage({ index: item.index, result: executeTask(item.task) });
  });
  port.postMessage('READY');
}
