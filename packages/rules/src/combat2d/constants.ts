import type {
  FleetCounts,
  FleetStackInput,
  FormationPresetId,
  GroundTurretTypeId,
  MobileShipTypeId,
  ResourceCost,
  RetreatThreshold,
  ShipBlueprint,
  ShipEconomyMeta,
  ShipMilestoneMeta,
  ShipTypeId,
  TacticalSlot,
  TeamId,
} from './types.js';

/**
 * Single tunable constants object for Combat 2D (EN-20).
 */
export const COMBAT2D_CONSTANTS = {
  tickRate: 30,
  dt: 1 / 30,
  baseArenaWidth: 22,
  baseArenaHeight: 13,
  maxTicksNormal: 2700, // 90s
  maxTicksLarge: 3600, // 120s for >100 units
  largeBattleUnitThreshold: 100,
  /** 60s Reactor Overheat Endgame Decay (fixes E9 heavy-tank timeout stalemates!). */
  overheatStartSec: 60,
  overheatShieldDecayPerSec: 0.06, // 6% max shield / sec
  overheatArmorDecayDurationSec: 18, // armor degrades linearly to 0 over 18s
  overheatHpDrainPerSec: 0.012, // 1.2% max HP / sec after 70s if still stalled
  overheatHpDrainStartSec: 70,
  armorMinFloorFrac: 0.15,
  empAegisMultiplier: 3,
  aegisRadiusXFrac: 0.34,
  aegisRadiusYFrac: 0.62,
  groundSalvageFrac: 0.7,
  vortexPullCap: 2.65,
  vortexMaxSlow: 0.55,
  spatialGridCellSize: 3.0,
} as const;

export const MOBILE_SHIP_TYPES: readonly MobileShipTypeId[] = [
  'SHIELD',
  'SNIPER',
  'ASSASSIN',
  'SWARM',
  'BOMBER',
  'REPAIR',
  'VORTEX',
  'EMP',
];

export const GROUND_TURRET_TYPES: readonly GroundTurretTypeId[] = ['THORN', 'HARPOON', 'BASTION'];

export const SHIP_TYPE_ORDER: readonly ShipTypeId[] = [
  ...MOBILE_SHIP_TYPES,
  ...GROUND_TURRET_TYPES,
];

const NO_SPECIAL = {
  vortexRadius: 0,
  vortexDuration: 0,
  vortexPull: 0,
  vortexSlow: 0,
  empRadius: 0,
  empShieldBurn: 0,
  empArmorBreakFrac: 0,
  empDuration: 0,
  empJamDuration: 0,
};

export const DEFAULT_SHIP_BLUEPRINTS: Record<ShipTypeId, ShipBlueprint> = {
  SHIELD: {
    id: 'SHIELD',
    code: 'K',
    name: 'Kalkan',
    cost: 200,
    spawnCount: 1,
    radius: 0.45,
    defense: { maxHp: 320, maxShield: 170, shieldArcDeg: 200, armor: 7, tauntRadius: 2.7 },
    weapon: {
      ...NO_SPECIAL,
      damage: 14,
      cooldown: 1.02,
      burst: 2,
      burstSpacing: 0.11,
      range: 2.0,
      minOptimalRange: 0,
      firstStrikeMult: 1,
      splashRadius: 0,
      splashFalloff: 1,
      projectileSpeed: 16,
      projectileStyle: 'PLASMA',
    },
    mobility: { speed: 1.75, turnRate: 2.6, behavior: 'CHARGE', stealthFlank: false },
    support: null,
    targeting: 'NEAREST',
  },
  SNIPER: {
    id: 'SNIPER',
    code: 'N',
    name: 'Nişancı',
    cost: 100,
    spawnCount: 1,
    radius: 0.3,
    defense: { maxHp: 86, maxShield: 0, shieldArcDeg: 0, armor: 0, tauntRadius: 0 },
    weapon: {
      ...NO_SPECIAL,
      damage: 46,
      cooldown: 1.54,
      burst: 1,
      burstSpacing: 0.08,
      range: 7.8,
      minOptimalRange: 2.5,
      firstStrikeMult: 1,
      splashRadius: 0,
      splashFalloff: 1,
      projectileSpeed: 26,
      projectileStyle: 'RAIL',
    },
    mobility: { speed: 1.65, turnRate: 3.6, behavior: 'HOLD_RANGE', stealthFlank: false },
    support: null,
    targeting: 'HEAVIEST',
  },
  ASSASSIN: {
    id: 'ASSASSIN',
    code: 'S',
    name: 'Suikastçı',
    cost: 100,
    spawnCount: 1,
    radius: 0.31,
    defense: { maxHp: 92, maxShield: 0, shieldArcDeg: 0, armor: 1, tauntRadius: 0 },
    weapon: {
      ...NO_SPECIAL,
      damage: 12,
      cooldown: 0.84,
      burst: 2,
      burstSpacing: 0.08,
      range: 1.58,
      minOptimalRange: 0,
      firstStrikeMult: 1.7,
      splashRadius: 0,
      splashFalloff: 1,
      projectileSpeed: 19,
      projectileStyle: 'DAGGER',
    },
    mobility: { speed: 3.85, turnRate: 9.5, behavior: 'FLANK', stealthFlank: true },
    support: null,
    targeting: 'BACKLINE',
  },
  SWARM: {
    id: 'SWARM',
    code: 'D',
    name: 'Sürü',
    cost: 100,
    spawnCount: 5,
    radius: 0.16,
    defense: { maxHp: 28, maxShield: 0, shieldArcDeg: 0, armor: 0, tauntRadius: 0 },
    weapon: {
      ...NO_SPECIAL,
      damage: 5.2,
      cooldown: 0.5,
      burst: 1,
      burstSpacing: 0.06,
      range: 1.55,
      minOptimalRange: 0,
      firstStrikeMult: 1,
      splashRadius: 0,
      splashFalloff: 1,
      projectileSpeed: 18,
      projectileStyle: 'PULSE',
    },
    mobility: { speed: 3.8, turnRate: 11.0, behavior: 'CHARGE', stealthFlank: false },
    support: null,
    targeting: 'NEAREST',
  },
  BOMBER: {
    id: 'BOMBER',
    code: 'B',
    name: 'Bombacı',
    cost: 100,
    spawnCount: 1,
    radius: 0.34,
    defense: { maxHp: 76, maxShield: 0, shieldArcDeg: 0, armor: 0, tauntRadius: 0 },
    weapon: {
      ...NO_SPECIAL,
      damage: 21,
      cooldown: 2.3,
      burst: 1,
      burstSpacing: 0.1,
      range: 6.2,
      minOptimalRange: 2.4,
      firstStrikeMult: 1,
      splashRadius: 2.0,
      splashFalloff: 0.54,
      projectileSpeed: 6.8,
      projectileStyle: 'MORTAR',
    },
    mobility: { speed: 1.5, turnRate: 3.2, behavior: 'HOLD_RANGE', stealthFlank: false },
    support: null,
    targeting: 'DENSEST',
  },
  REPAIR: {
    id: 'REPAIR',
    code: 'T',
    name: 'Tamir',
    cost: 100,
    spawnCount: 1,
    radius: 0.31,
    defense: { maxHp: 84, maxShield: 0, shieldArcDeg: 0, armor: 0, tauntRadius: 0 },
    weapon: {
      ...NO_SPECIAL,
      damage: 7.5,
      cooldown: 1.0,
      burst: 1,
      burstSpacing: 0.08,
      range: 3.4,
      minOptimalRange: 0,
      firstStrikeMult: 1,
      splashRadius: 0,
      splashFalloff: 1,
      projectileSpeed: 18,
      projectileStyle: 'PULSE',
    },
    mobility: { speed: 1.95, turnRate: 5.5, behavior: 'SUPPORT', stealthFlank: false },
    support: { healAmount: 13, shieldRestore: 12, maxEnergy: 320, range: 4.5, cooldown: 0.7 },
    targeting: 'INJURED_ALLY',
  },
  VORTEX: {
    id: 'VORTEX',
    code: 'G',
    name: 'Girdap',
    cost: 100,
    spawnCount: 1,
    radius: 0.32,
    defense: { maxHp: 74, maxShield: 0, shieldArcDeg: 0, armor: 0, tauntRadius: 0 },
    weapon: {
      ...NO_SPECIAL,
      damage: 8,
      cooldown: 3.05,
      burst: 1,
      burstSpacing: 0.1,
      range: 6.9,
      minOptimalRange: 2.0,
      firstStrikeMult: 1,
      splashRadius: 0,
      splashFalloff: 1,
      vortexRadius: 3.05,
      vortexDuration: 2.6,
      vortexPull: 2.35,
      vortexSlow: 0.45,
      projectileSpeed: 15.0,
      projectileStyle: 'VORTEX',
    },
    mobility: { speed: 1.65, turnRate: 3.8, behavior: 'HOLD_RANGE', stealthFlank: false },
    support: null,
    targeting: 'DENSEST',
  },
  EMP: {
    id: 'EMP',
    code: 'E',
    name: 'Bozucu',
    cost: 100,
    spawnCount: 1,
    radius: 0.31,
    defense: { maxHp: 74, maxShield: 0, shieldArcDeg: 0, armor: 0, tauntRadius: 0 },
    weapon: {
      ...NO_SPECIAL,
      damage: 9,
      cooldown: 2.45,
      burst: 1,
      burstSpacing: 0.1,
      range: 7.2,
      minOptimalRange: 2.0,
      firstStrikeMult: 1,
      splashRadius: 0,
      splashFalloff: 1,
      empRadius: 2.6,
      empShieldBurn: 175,
      empArmorBreakFrac: 0.9,
      empDuration: 4.2,
      empJamDuration: 1.9,
      projectileSpeed: 18.0,
      projectileStyle: 'EMP',
    },
    mobility: { speed: 1.7, turnRate: 4.2, behavior: 'HOLD_RANGE', stealthFlank: false },
    support: null,
    targeting: 'SHIELD_ARMOR',
  },
  // ── 3 FIXED PLANETARY GROUND TURRETS (speed = 0, Vortex-immune, 70% free salvage, ~1.35×-1.45× stationary premium) ──
  THORN: {
    id: 'THORN',
    code: 'D1',
    name: 'Kirpi Taret',
    cost: 100,
    spawnCount: 1,
    radius: 0.36,
    isGround: true,
    defense: { maxHp: 195, maxShield: 0, shieldArcDeg: 0, armor: 1, tauntRadius: 0, stealthRadarRadius: 3.3 },
    weapon: {
      ...NO_SPECIAL,
      damage: 8.5,
      cooldown: 0.78,
      burst: 3,
      burstSpacing: 0.07,
      range: 5.5,
      minOptimalRange: 0,
      firstStrikeMult: 1,
      splashRadius: 0.75,
      splashFalloff: 0.65,
      projectileSpeed: 20,
      projectileStyle: 'PULSE',
    },
    mobility: { speed: 0, turnRate: 9.0, behavior: 'HOLD_RANGE', stealthFlank: false },
    support: null,
    targeting: 'NEAREST',
  },
  HARPOON: {
    id: 'HARPOON',
    code: 'Z1',
    name: 'Zıpkın Topu',
    cost: 150,
    spawnCount: 1,
    radius: 0.42,
    isGround: true,
    defense: { maxHp: 165, maxShield: 0, shieldArcDeg: 0, armor: 1, tauntRadius: 0 },
    weapon: {
      ...NO_SPECIAL,
      damage: 62,
      cooldown: 1.55,
      burst: 1,
      burstSpacing: 0.08,
      range: 8.2,
      minOptimalRange: 2.2,
      firstStrikeMult: 1,
      splashRadius: 0,
      splashFalloff: 1,
      projectileSpeed: 28,
      projectileStyle: 'RAIL',
    },
    mobility: { speed: 0, turnRate: 4.4, behavior: 'HOLD_RANGE', stealthFlank: false },
    support: null,
    targeting: 'HEAVIEST',
  },
  BASTION: {
    id: 'BASTION',
    code: 'T1',
    name: 'Tabya Kulesi',
    cost: 300,
    spawnCount: 1,
    radius: 0.56,
    isGround: true,
    defense: { maxHp: 640, maxShield: 320, shieldArcDeg: 220, armor: 8, tauntRadius: 3.5 },
    weapon: {
      ...NO_SPECIAL,
      damage: 18,
      cooldown: 1.02,
      burst: 2,
      burstSpacing: 0.1,
      range: 4.2,
      minOptimalRange: 0,
      firstStrikeMult: 1,
      splashRadius: 0,
      splashFalloff: 1,
      projectileSpeed: 17,
      projectileStyle: 'PLASMA',
    },
    mobility: { speed: 0, turnRate: 3.2, behavior: 'HOLD_RANGE', stealthFlank: false },
    support: null,
    targeting: 'NEAREST',
  },
};

/**
 * Exact unified Astera recipes: Value = A + 2C + 32D = cost × 10.
 */
export const SHIP_ECONOMY: Record<ShipTypeId, ShipEconomyMeta> = {
  SHIELD: { alloy: 1040, crystal: 320, deuterium: 10, shipyardLevel: 1 },
  SNIPER: { alloy: 520, crystal: 240, deuterium: 0, shipyardLevel: 1 },
  ASSASSIN: { alloy: 460, crystal: 190, deuterium: 5, shipyardLevel: 2 },
  SWARM: { alloy: 840, crystal: 80, deuterium: 0, shipyardLevel: 1 },
  BOMBER: { alloy: 520, crystal: 160, deuterium: 5, shipyardLevel: 2 },
  REPAIR: { alloy: 300, crystal: 270, deuterium: 5, shipyardLevel: 3 },
  VORTEX: { alloy: 220, crystal: 230, deuterium: 10, shipyardLevel: 4 },
  EMP: { alloy: 200, crystal: 240, deuterium: 10, shipyardLevel: 4 },
  THORN: { alloy: 700, crystal: 150, deuterium: 0, shipyardLevel: 0 }, // 700 + 300 = 1000 (100p)
  HARPOON: { alloy: 960, crystal: 270, deuterium: 0, shipyardLevel: 1 }, // 960 + 540 = 1500 (150p)
  BASTION: { alloy: 1800, crystal: 600, deuterium: 0, shipyardLevel: 1 }, // 1800 + 1200 = 3000 (300p)
};

export const SHIP_MILESTONES: Record<ShipTypeId, ShipMilestoneMeta> = {
  SHIELD: { lv5: '+0.45 Radar & Taunt (3.15)', lv10: '360° Tam Küre Kalkan' },
  SNIPER: { lv5: '+0.5 Menzil (8.3)', lv10: '+0.5 Menzil · +%25 Mermi Hızı' },
  ASSASSIN: { lv5: '+0.30 Hız (4.15)', lv10: '×2.05 İlk Kritik' },
  SWARM: { lv5: '+2 Dron Canı (30 HP)', lv10: '+1 Ekstra Dron / Paket (6×)' },
  BOMBER: { lv5: '+0.30 Alan Yarıçapı (2.3)', lv10: 'Kenar %74 Hasar' },
  REPAIR: { lv5: '+100 Kapasitör (420)', lv10: '+18 Kalkan Şarjı · +0.5 Menzil' },
  VORTEX: { lv5: '+0.40 Girdap Yarıçapı (3.45)', lv10: '3.1 sn · 2.70 Çekim' },
  EMP: { lv5: '+0.45 EMP Yarıçapı (3.05)', lv10: '%100 Zırh Kırma · 2.6 sn Kesme' },
  THORN: { lv5: '+0.5 Radar (3.8)', lv10: '+0.3 Flak Yarıçapı' },
  HARPOON: { lv5: '+0.5 Menzil (8.7)', lv10: '+%25 Ray Hızı' },
  BASTION: { lv5: '+0.4 Taunt (3.9)', lv10: '360° Kalkan Kulesi' },
};

const GROUND_DEFAULT_SLOTS = {
  BASTION: { depth: 'FRONT', lane: 'CENTER' },
  THORN: { depth: 'MID', lane: 'CENTER' },
  HARPOON: { depth: 'BACK', lane: 'CENTER' },
} as const;

export const FORMATION_PRESETS: Record<
  Exclude<FormationPresetId, 'CUSTOM'>,
  Record<ShipTypeId, TacticalSlot>
> = {
  STANDARD: {
    SHIELD: { depth: 'FRONT', lane: 'CENTER' },
    SWARM: { depth: 'FRONT', lane: 'CENTER' },
    REPAIR: { depth: 'MID', lane: 'CENTER' },
    EMP: { depth: 'MID', lane: 'CENTER' },
    VORTEX: { depth: 'MID', lane: 'CENTER' },
    BOMBER: { depth: 'BACK', lane: 'CENTER' },
    SNIPER: { depth: 'BACK', lane: 'CENTER' },
    ASSASSIN: { depth: 'FRONT', lane: 'SPLIT' },
    ...GROUND_DEFAULT_SLOTS,
  },
  BACK_GUARD: {
    SHIELD: { depth: 'BACK', lane: 'CENTER' },
    SWARM: { depth: 'MID', lane: 'CENTER' },
    REPAIR: { depth: 'BACK', lane: 'CENTER' },
    EMP: { depth: 'MID', lane: 'CENTER' },
    VORTEX: { depth: 'MID', lane: 'CENTER' },
    BOMBER: { depth: 'BACK', lane: 'CENTER' },
    SNIPER: { depth: 'BACK', lane: 'CENTER' },
    ASSASSIN: { depth: 'FRONT', lane: 'SPLIT' },
    ...GROUND_DEFAULT_SLOTS,
  },
  WING_PINCER: {
    SHIELD: { depth: 'FRONT', lane: 'SPLIT' },
    SWARM: { depth: 'FRONT', lane: 'SPLIT' },
    REPAIR: { depth: 'MID', lane: 'SPLIT' },
    EMP: { depth: 'MID', lane: 'SPLIT' },
    VORTEX: { depth: 'MID', lane: 'CENTER' },
    BOMBER: { depth: 'BACK', lane: 'SPLIT' },
    SNIPER: { depth: 'BACK', lane: 'SPLIT' },
    ASSASSIN: { depth: 'FRONT', lane: 'SPLIT' },
    ...GROUND_DEFAULT_SLOTS,
  },
  TOP_HOOK: {
    SHIELD: { depth: 'FRONT', lane: 'TOP' },
    SWARM: { depth: 'FRONT', lane: 'TOP' },
    REPAIR: { depth: 'MID', lane: 'TOP' },
    EMP: { depth: 'MID', lane: 'TOP' },
    VORTEX: { depth: 'MID', lane: 'CENTER' },
    BOMBER: { depth: 'BACK', lane: 'TOP' },
    SNIPER: { depth: 'BACK', lane: 'CENTER' },
    ASSASSIN: { depth: 'FRONT', lane: 'TOP' },
    ...GROUND_DEFAULT_SLOTS,
  },
  CENTER_FORTRESS: {
    SHIELD: { depth: 'FRONT', lane: 'CENTER' },
    SWARM: { depth: 'FRONT', lane: 'CENTER' },
    REPAIR: { depth: 'MID', lane: 'CENTER' },
    EMP: { depth: 'MID', lane: 'CENTER' },
    VORTEX: { depth: 'MID', lane: 'CENTER' },
    BOMBER: { depth: 'BACK', lane: 'CENTER' },
    SNIPER: { depth: 'BACK', lane: 'CENTER' },
    ASSASSIN: { depth: 'MID', lane: 'CENTER' },
    ...GROUND_DEFAULT_SLOTS,
  },
};

export function emptyFleetCounts(): FleetCounts {
  return {
    SHIELD: 0,
    SNIPER: 0,
    ASSASSIN: 0,
    SWARM: 0,
    BOMBER: 0,
    REPAIR: 0,
    VORTEX: 0,
    EMP: 0,
    THORN: 0,
    HARPOON: 0,
    BASTION: 0,
  };
}

export function defaultShipLevels(level = 1): Record<ShipTypeId, number> {
  const lv = Math.max(1, Math.min(10, Math.round(level)));
  return {
    SHIELD: lv,
    SNIPER: lv,
    ASSASSIN: lv,
    SWARM: lv,
    BOMBER: lv,
    REPAIR: lv,
    VORTEX: lv,
    EMP: lv,
    THORN: lv,
    HARPOON: lv,
    BASTION: lv,
  };
}

export function resourceValue(alloy: number, crystal: number, deuterium: number): number {
  return Math.round(alloy + 2 * crystal + 32 * deuterium);
}

export function fleetResourceCost(counts: FleetCounts): ResourceCost {
  let alloy = 0;
  let crystal = 0;
  let deuterium = 0;
  for (const id of SHIP_TYPE_ORDER) {
    const n = Math.max(0, Math.floor(counts[id]));
    if (n <= 0) continue;
    const eco = SHIP_ECONOMY[id];
    alloy += eco.alloy * n;
    crystal += eco.crystal * n;
    deuterium += eco.deuterium * n;
  }
  return { alloy, crystal, deuterium, value: resourceValue(alloy, crystal, deuterium) };
}

export function createStackInput(
  team: TeamId,
  ownerId: string,
  stackId: string,
  counts: FleetCounts,
  options?: {
    formation?: Exclude<FormationPresetId, 'CUSTOM'>;
    slots?: Partial<Record<ShipTypeId, TacticalSlot>>;
    retreatThreshold?: RetreatThreshold;
    levels?: Partial<Record<ShipTypeId, number>>;
    initialHpFraction?: Partial<Record<ShipTypeId, number>>;
  },
): FleetStackInput {
  const formation = options?.formation ?? 'STANDARD';
  const baseSlots = FORMATION_PRESETS[formation];
  const slots = {} as Record<ShipTypeId, TacticalSlot>;
  for (const id of SHIP_TYPE_ORDER) {
    slots[id] = { ...(options?.slots?.[id] ?? baseSlots[id]) };
  }
  return {
    team,
    ownerId,
    stackId,
    counts: { ...counts },
    formation: options?.slots ? 'CUSTOM' : formation,
    slots,
    retreatThreshold: options?.retreatThreshold ?? 1,
    levels: { ...defaultShipLevels(1), ...options?.levels },
    initialHpFraction: options?.initialHpFraction,
  };
}

export function resolveBlueprintForLevel(base: ShipBlueprint, rawLevel: number): ShipBlueprint {
  const level = Math.max(1, Math.min(10, Math.round(rawLevel)));
  if (level <= 1) return base;

  const delta = level - 1;
  const hpMult = 1 + delta * 0.008;
  const outMult = 1 + delta * 0.008;

  const bp: ShipBlueprint = {
    ...base,
    defense: {
      ...base.defense,
      maxHp: Math.round(base.defense.maxHp * hpMult),
      maxShield: Math.round(base.defense.maxShield * hpMult),
    },
    weapon: {
      ...base.weapon,
      damage: +(base.weapon.damage * outMult).toFixed(2),
      empShieldBurn: Math.round(base.weapon.empShieldBurn * outMult),
    },
    mobility: { ...base.mobility },
    support: base.support
      ? {
          ...base.support,
          healAmount: +(base.support.healAmount * outMult).toFixed(2),
          shieldRestore: +(base.support.shieldRestore * outMult).toFixed(2),
        }
      : null,
  };

  if (level >= 5) {
    if (bp.id === 'SHIELD') {
      bp.defense.tauntRadius = +(bp.defense.tauntRadius + 0.45).toFixed(2);
    } else if (bp.id === 'SNIPER') {
      bp.weapon.range = +(bp.weapon.range + 0.5).toFixed(2);
    } else if (bp.id === 'ASSASSIN') {
      bp.mobility.speed = +(bp.mobility.speed + 0.3).toFixed(2);
    } else if (bp.id === 'SWARM') {
      bp.defense.maxHp += 2;
    } else if (bp.id === 'BOMBER') {
      bp.weapon.splashRadius = +(bp.weapon.splashRadius + 0.3).toFixed(2);
    } else if (bp.id === 'REPAIR' && bp.support) {
      bp.support.maxEnergy += 100;
    } else if (bp.id === 'VORTEX') {
      bp.weapon.vortexRadius = +(bp.weapon.vortexRadius + 0.4).toFixed(2);
    } else if (bp.id === 'EMP') {
      bp.weapon.empRadius = +(bp.weapon.empRadius + 0.45).toFixed(2);
    } else if (bp.id === 'THORN') {
      bp.defense.stealthRadarRadius = +((bp.defense.stealthRadarRadius ?? 0) + 0.5).toFixed(2);
    } else if (bp.id === 'HARPOON') {
      bp.weapon.range = +(bp.weapon.range + 0.5).toFixed(2);
    } else if (bp.id === 'BASTION') {
      bp.defense.tauntRadius = +(bp.defense.tauntRadius + 0.4).toFixed(2);
    }
  }

  if (level >= 10) {
    if (bp.id === 'SHIELD') {
      bp.defense.shieldArcDeg = 360;
    } else if (bp.id === 'SNIPER') {
      bp.weapon.range = +(bp.weapon.range + 0.5).toFixed(2);
      bp.weapon.projectileSpeed = +(bp.weapon.projectileSpeed * 1.25).toFixed(1);
    } else if (bp.id === 'ASSASSIN') {
      bp.weapon.firstStrikeMult = 2.05;
    } else if (bp.id === 'SWARM') {
      bp.spawnCount += 1;
    } else if (bp.id === 'BOMBER') {
      bp.weapon.splashFalloff = 0.74;
    } else if (bp.id === 'REPAIR' && bp.support) {
      bp.support.shieldRestore = Math.max(bp.support.shieldRestore, 18);
      bp.support.range = +(bp.support.range + 0.5).toFixed(2);
    } else if (bp.id === 'VORTEX') {
      bp.weapon.vortexDuration = 3.1;
      bp.weapon.vortexPull = 2.7;
    } else if (bp.id === 'EMP') {
      bp.weapon.empArmorBreakFrac = 1.0;
      bp.weapon.empJamDuration = 2.6;
    } else if (bp.id === 'THORN') {
      bp.weapon.splashRadius = +(bp.weapon.splashRadius + 0.3).toFixed(2);
    } else if (bp.id === 'HARPOON') {
      bp.weapon.projectileSpeed = +(bp.weapon.projectileSpeed * 1.25).toFixed(1);
    } else if (bp.id === 'BASTION') {
      bp.defense.shieldArcDeg = 360;
    }
  }

  return bp;
}

export function resolveStackBlueprints(
  base: Record<ShipTypeId, ShipBlueprint>,
  levels: Record<ShipTypeId, number>,
): Record<ShipTypeId, ShipBlueprint> {
  const out = {} as Record<ShipTypeId, ShipBlueprint>;
  for (const id of SHIP_TYPE_ORDER) {
    out[id] = resolveBlueprintForLevel(base[id], levels[id]);
  }
  return out;
}

export function resolveArmorDamage(
  rawDamage: number,
  armor: number,
): { net: number; blocked: number; deflected: boolean } {
  if (armor <= 0) return { net: rawDamage, blocked: 0, deflected: false };
  const minFloor = rawDamage * COMBAT2D_CONSTANTS.armorMinFloorFrac;
  const reduced = rawDamage - armor;
  const net = Math.max(minFloor, reduced);
  const blocked = Math.max(0, rawDamage - net);
  return { net, blocked, deflected: reduced <= minFloor + 0.01 };
}

export function isInsideShieldArc(
  facingAngle: number,
  incomingAngle: number,
  arcDeg: number,
): boolean {
  if (arcDeg <= 0) return false;
  if (arcDeg >= 360) return true;
  let diff = incomingAngle - facingAngle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const halfArcRad = (arcDeg * 0.5 * Math.PI) / 180;
  return Math.abs(diff) <= halfArcRad + 1e-6;
}

export function computeArenaDimensions(
  totalUnits: number,
  maxSideUnits: number,
): { width: number; height: number; scale: number } {
  const { baseArenaWidth, baseArenaHeight } = COMBAT2D_CONSTANTS;
  if (totalUnits <= 75 && maxSideUnits <= 55) {
    return { width: baseArenaWidth, height: baseArenaHeight, scale: 1 };
  }
  const scale = Math.min(2.6, Math.max(1, Math.sqrt(totalUnits / 75) * 0.85));
  return {
    width: +(baseArenaWidth * scale).toFixed(2),
    height: +(baseArenaHeight * scale).toFixed(2),
    scale: +scale.toFixed(3),
  };
}

export function fastDist(dx: number, dy: number): number {
  return Math.sqrt(dx * dx + dy * dy);
}

export function isBacklineClass(bp: ShipBlueprint): boolean {
  return bp.targeting === 'HEAVIEST' || bp.targeting === 'DENSEST' || bp.support !== null || bp.targeting === 'SHIELD_ARMOR';
}
