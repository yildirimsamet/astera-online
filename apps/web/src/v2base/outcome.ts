import { SHIP_TYPES, type ShipType, type StoredResource } from '@astera/rules/base2d';

export interface Loot { resource: StoredResource; amount: number }
export interface Outcome {
  win: boolean;
  /** A battle on the field alone, a pirate fleet's (owner 2026-12-26): no stars and no share destroyed to tell. */
  fieldOnly: boolean;
  stars: number;
  percent: number;
  /** Whether the Command Center fell, and how much of its hull was taken (0–100; at most 99 while standing). */
  commandCenterDestroyed: boolean;
  ccDamagePct: number;
  /** What was taken, in store order; a resource with nothing taken is left out. */
  loot: Loot[];
  trophies: number;
  /** The attacker gave up in the battle's first 30 s (owner 2026-12-08): the fleet is upset, the target off limits. */
  quit: boolean;
  /** Commander Ship battle outcome when deployed on this raid. */
  commanderSurvived?: boolean | undefined;
  commanderXp?: number | undefined;
}

const ORDER: readonly StoredResource[] = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'];

/** Whether the attacker won it: over a pirate fleet the field alone decides, over a base its first star does. */
export const attackWon = (result: { stars?: number | undefined; won?: boolean | undefined } | null | undefined): boolean => result?.won ?? (result?.stars ?? 0) > 0;

/**
 * Each of the three stars' honest fill fraction (0–1): left = 50 % destruction, middle (large) = Command Center hull
 * damage, right = 50 → 100 % full clear. An unearned star caps at 0.99 so 1 HP left never reads as earned.
 */
export function starFillsOf(o: Pick<Outcome, 'percent' | 'commandCenterDestroyed' | 'ccDamagePct' | 'stars'>): [number, number, number] {
  const pct = Math.max(0, Math.min(100, o.percent));
  const left = pct >= 50 ? 1 : Math.min(0.99, Math.round((pct / 50) * 100) / 100);
  const middle = o.commandCenterDestroyed ? 1 : Math.min(0.99, Math.round((Math.max(0, Math.min(99, o.ccDamagePct)) / 100) * 100) / 100);
  const right = pct >= 100 ? 1 : pct <= 50 ? 0 : Math.min(0.99, Math.round(((pct - 50) / 50) * 100) / 100);
  return [left, middle, right];
}

/** The end of a raid as its screen shows it: a star is a win (CoC), and over a pirate fleet `won` says it. Missing figures read as nothing. */
export function outcomeOf(result: { stars?: number | undefined; won?: boolean | undefined; percent?: number | undefined; commandCenterDestroyed?: boolean | undefined; ccDamagePct?: number | undefined; loot?: Partial<Record<StoredResource, number>> | undefined; trophies?: number | undefined; quit?: boolean | undefined; commanderSurvived?: boolean | undefined; commanderXp?: number | undefined } | null): Outcome {
  const stars = result?.stars ?? 0;
  const percent = result?.percent ?? 0;
  const inferredCc = result?.commandCenterDestroyed ?? (stars > (percent >= 50 ? 1 : 0) + (percent >= 100 ? 1 : 0));
  const ccDamagePct = inferredCc ? 100 : Math.max(0, Math.min(99, Math.floor(result?.ccDamagePct ?? 0)));
  return {
    win: attackWon(result),
    fieldOnly: result?.won !== undefined,
    stars,
    percent,
    commandCenterDestroyed: inferredCc,
    ccDamagePct,
    loot: ORDER.flatMap((resource) => {
      const amount = result?.loot?.[resource] ?? 0;
      return amount > 0 ? [{ resource, amount }] : [];
    }),
    trophies: result?.trophies ?? 0,
    quit: result?.quit === true,
    ...(result?.commanderSurvived !== undefined ? { commanderSurvived: result.commanderSurvived } : {}),
    ...(result?.commanderXp !== undefined ? { commanderXp: result.commanderXp } : {}),
  };
}

/** The rocket came home full, so something stayed behind; `hold` is its room as the loot is counted, Wide Hold included. */
export const rocketFull = (loot: Partial<Record<StoredResource, number>> | undefined, hold: Readonly<Record<StoredResource, number>> | undefined): boolean =>
  hold !== undefined && ORDER.some((r) => hold[r] > 0) && ORDER.every((r) => (loot?.[r] ?? 0) >= hold[r]);

/** Each kind sent into the field: how many, and how many did not come back (`survivors` is the whole fleet that did). */
export function fleetReport(
  fleet: readonly { ship: ShipType }[], drops: readonly { ship: ShipType }[], survivors: readonly { ship: ShipType }[],
): { ship: ShipType; used: number; lost: number }[] {
  const count = (list: readonly { ship: ShipType }[], ship: ShipType) => list.filter((s) => s.ship === ship).length;
  return SHIP_TYPES.flatMap((ship) => {
    const used = count(drops, ship);
    return used === 0 ? [] : [{ ship, used, lost: Math.max(0, count(fleet, ship) - count(survivors, ship)) }];
  });
}

/** The same from the battle log, which keeps the ships that came back and, by type, those that did not. */
export function loggedFleet(survivors: readonly { ship: ShipType }[], lost: Readonly<Record<string, number>>): { ship: ShipType; used: number; lost: number }[] {
  return SHIP_TYPES.flatMap((ship) => {
    const fell = lost[ship] ?? 0;
    const used = survivors.filter((s) => s.ship === ship).length + fell;
    return used === 0 ? [] : [{ ship, used, lost: fell }];
  });
}

/** Of what was taken, how much the stores have room for now; only the resources some of which would be lost. */
export function lootFit(loot: readonly Loot[], room: Readonly<Record<StoredResource, number>>): Partial<Record<StoredResource, number>> {
  return Object.fromEntries(loot.flatMap((l) => (l.amount > room[l.resource] ? [[l.resource, Math.max(0, Math.floor(room[l.resource]))]] : [])));
}
