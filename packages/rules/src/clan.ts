import { TRANSFER_CARGO_HULLS } from './strategic.js';
import { cargoMult } from './tech.js';
import type { TechLevels } from './tech.js';
import { ALL_HULLS, HULLS, MOBILE_HULLS, fleetEntries } from './hulls.js';
import type { Fleet, Resources } from './types.js';

/** The complete, deliberately bounded clan ruleset. D114. */
export const CLAN = {
  maxMembers: 5,
  founderCoreLevel: 7,
  /** v2 base seasons (KM max 10): KM 3 matches early-game clan founding alongside the 2k A / 1k C fee. */
  founderKmLevel: 3,
  /** The owner's price (2026-10-16), fixed rather than an income multiple. */
  creationCost: { alloy: 2_000, crystal: 1_000, deuterium: 0 },
  nameMinChars: 3,
  nameMaxChars: 24,
  tagMinChars: 2,
  tagMaxChars: 5,
  descriptionMaxChars: 160,
  adaptationMinutes: 12 * 60,
  membershipLockMinutes: 24 * 60,
  /** How long former clan mates may not attack each other (owner 2026-12-26; 24 h before). */
  ceasefireMinutes: 12 * 60,
  requestExpiryMinutes: 24 * 60,
  maxPlayerApplications: 3,
  maxClanApplications: 5,
  maxClanInvitations: 5,
  maxLeaderInvitationsPerDay: 10,
  aidPolicyCooldownMinutes: 12 * 60,
  aidWindowMinutes: 24 * 60,
  aidProductionHours: 4,
  aidDeuteriumCapacityShare: 0.20,
  aidSpeedMultiplier: 1.10,
  extraAidBays: 1,
  attackWindowMinutes: 12 * 60,
  attackLimit: 3,
  /**
   * HOW LONG A MARKED JOINT-WAR TARGET STAYS MARKED. Owner decision, 2026-09-20.
   *
   * Twenty-four hours, exactly, and it is the clock the whole operation is built
   * on: long enough that members in different time zones can each get one fleet
   * to the staging world, short enough that a clan cannot sit on a claim over a
   * target and deny it to everybody else indefinitely. If the strike has not
   * launched by then the operation cancels itself and every wave flies home.
   */
  warTargetMinutes: 24 * 60,
  raidLootShare: 0.10,
  minimumLootRoster: 2,
  purseProductionHours: 2,
  purseDeuteriumCapacityShare: 0.10,
  maxProtectedStorageShare: 0.49,
  chatMaxChars: 280,
  chatBurst: 5,
  chatWindowSeconds: 10,
} as const;

export const CLAN_TRANSFERABLE_HULLS = MOBILE_HULLS;

const RESOURCE_KEYS = ['alloy', 'crystal', 'deuterium'] as const;

const finiteFloor = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

const resourceMap = (
  map: (key: keyof Resources) => number,
): Resources => ({
  alloy: finiteFloor(map('alloy')),
  crystal: finiteFloor(map('crystal')),
  deuterium: finiteFloor(map('deuterium')),
});

/** NFKC is the display form persisted for a clan name. */
export function normaliseClanName(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
}

/**
 * The comparison key deliberately folds accents and Turkish dotted/dotless I.
 * It prevents visually equivalent names taking two rows without changing display text.
 */
export function clanNameKey(value: string): string {
  return normaliseClanName(value)
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ı/gu, 'i');
}

const RESERVED_CLAN_NAME_KEYS = new Set([
  'admin',
  'administration',
  'astera',
  'destek',
  'moderator',
  'staff',
  'support',
  'system',
  'sistem',
  'yonetim',
]);

export function clanNameIsReserved(value: string): boolean {
  return RESERVED_CLAN_NAME_KEYS.has(clanNameKey(value));
}

export function clanNameIsValid(value: string): boolean {
  const name = normaliseClanName(value);
  const length = Array.from(name).length;
  return length >= CLAN.nameMinChars
    && length <= CLAN.nameMaxChars
    && !/[\p{Cc}<>]/u.test(name)
    && !clanNameIsReserved(name);
}

export function normaliseClanTag(value: string): string {
  return value.normalize('NFKC').trim().toUpperCase();
}

export function clanTagIsValid(value: string): boolean {
  const tag = normaliseClanTag(value);
  return tag.length >= CLAN.tagMinChars
    && tag.length <= CLAN.tagMaxChars
    && /^[A-Z0-9]+$/u.test(tag);
}

/** Every Fleet V2 mobile hull may fly as clan aid or change owner as a gift. */
export function clanTransferFleetIsValid(fleet: Fleet): boolean {
  let count = 0;
  for (const id of ALL_HULLS) {
    const quantity = fleet[id] ?? 0;
    if (!Number.isInteger(quantity) || quantity < 0) return false;
    if (quantity === 0) continue;
    if (!(CLAN_TRANSFERABLE_HULLS as readonly string[]).includes(id)) return false;
    count += quantity;
  }
  return count > 0;
}

/**
 * Only dedicated transports carry resources on clan aid.
 *
 * READ OFF `TRANSFER_CARGO_HULLS`, NEVER RETYPED. The three carriers used to be
 * named here by hand, and D196's fourth arrived invisible: an Argosy loaded with
 * ore for a teammate measured as a hold of ZERO, so the largest transport in the
 * game could move ore between a commander's own worlds and not to an ally. One
 * list, both lanes, or the next hull repeats it.
 *
 * IT TAKES `CARGO_HOLDS` SINCE D197, closing the inconsistency D181 recorded and
 * left open. D181's own argument applies here unchanged — a commander who buys a
 * project called Cargo Holds and watches a hold carry exactly what it carried
 * yesterday has not learned a subtlety, they have learned the game lied — and
 * leaving clan aid out made that lie smaller rather than gone: the hold grew for
 * your own worlds and not for a teammate's.
 *
 * ONE MULTIPLIER, FLOOR AFTER THE MULTIPLY, exactly as the other two capacities do
 * it, so the three can never round apart. `tech` is REQUIRED for the reason D180
 * gives about flight modifiers: an optional argument is how a caller silently
 * keeps the unlifted number.
 */
export function clanTransferCargoCapacity(fleet: Fleet, tech: TechLevels): number {
  const base = TRANSFER_CARGO_HULLS.reduce(
    (sum, id) => sum + finiteFloor(fleet[id] ?? 0) * HULLS[id].cargo,
    0,
  );
  return Math.floor(base * cargoMult(tech));
}

/** Full value of a ship gift; resource-delivery commitments use cargo alone. */
export function clanAidValue(fleet: Fleet, cargo: Resources): Resources {
  const value: Resources = resourceMap((key) => cargo[key]);
  for (const [id, quantity] of fleetEntries(fleet)) {
    const hull = HULLS[id];
    value.alloy += quantity * hull.alloy;
    value.crystal += quantity * hull.crystal;
    value.deuterium += quantity * hull.deuterium;
  }
  return resourceMap((key) => value[key]);
}

export interface ClanAidAllowanceInput {
  alloyPerHour: number;
  crystalPerHour: number;
  deuteriumCapacity: number;
}

/** Receiver-wide allowance for the rolling 24-hour commitment window. */
export function clanAidAllowance(input: ClanAidAllowanceInput): Resources {
  return {
    alloy: finiteFloor(input.alloyPerHour * CLAN.aidProductionHours),
    crystal: finiteFloor(input.crystalPerHour * CLAN.aidProductionHours),
    deuterium: finiteFloor(input.deuteriumCapacity * CLAN.aidDeuteriumCapacityShare),
  };
}

export function clanAidRemaining(allowance: Resources, committed: Resources): Resources {
  return resourceMap((key) => allowance[key] - committed[key]);
}

/** The extra seat can be consumed by clan aid and by no other mission kind. */
export function clanBayAvailable(baseBays: number, baysInUse: number, clanAid: boolean): boolean {
  const ceiling = finiteFloor(baseBays) + (clanAid ? CLAN.extraAidBays : 0);
  return finiteFloor(baysInUse) < ceiling;
}

/** Applying the aid speed multiplier to a duration; ordinary world speed is already in it. */
export function clanAidTravelMinutes(ordinaryTravelMinutes: number): number {
  return Math.max(0, ordinaryTravelMinutes) / CLAN.aidSpeedMultiplier;
}

export interface ClanPurseInput {
  alloyPerHour: number;
  crystalPerHour: number;
  deuteriumCapacity: number;
  storageCapacity: Resources;
  vaultProtection: Resources;
  unclaimed: Resources;
}

/**
 * How much more may be credited now. Existing shares are never clamped away when
 * worlds are lost; a negative ceiling therefore becomes zero remaining capacity.
 */
export function clanPurseRemaining(input: ClanPurseInput): Resources {
  const candidate: Resources = {
    alloy: finiteFloor(input.alloyPerHour * CLAN.purseProductionHours),
    crystal: finiteFloor(input.crystalPerHour * CLAN.purseProductionHours),
    deuterium: finiteFloor(input.deuteriumCapacity * CLAN.purseDeuteriumCapacityShare),
  };

  return resourceMap((key) => {
    const safeUnclaimedCeiling = finiteFloor(
      input.storageCapacity[key] * CLAN.maxProtectedStorageShare
        - input.vaultProtection[key],
    );
    const purseCeiling = Math.min(candidate[key], safeUnclaimedCeiling);
    return purseCeiling - input.unclaimed[key];
  });
}

export interface ClanLootRecipient {
  playerId: string;
  capacityRemaining: Resources;
}

export interface ClanLootCredit {
  playerId: string;
  resources: Resources;
}

export interface ClanLootSplit {
  pool: Resources;
  offerPerMember: Resources;
  credited: Resources;
  attackerLanding: Resources;
  credits: ClanLootCredit[];
}

/**
 * Allocates a return without minting or burning resources. Only actually credited
 * shares leave the attacker's landing; rounding and full purses stay with them.
 */
export function splitClanRaidLoot(
  returned: Resources,
  recipients: readonly ClanLootRecipient[],
): ClanLootSplit {
  const unique: ClanLootRecipient[] = [];
  const seen = new Set<string>();
  for (const recipient of recipients) {
    if (seen.has(recipient.playerId)) continue;
    seen.add(recipient.playerId);
    unique.push(recipient);
  }

  const eligible = unique.length >= CLAN.minimumLootRoster;
  const pool = resourceMap((key) => eligible ? returned[key] * CLAN.raidLootShare : 0);
  const offerPerMember = resourceMap((key) => eligible ? pool[key] / unique.length : 0);
  const credits = unique.map((recipient): ClanLootCredit => ({
    playerId: recipient.playerId,
    resources: resourceMap((key) => Math.min(
      offerPerMember[key],
      recipient.capacityRemaining[key],
    )),
  }));
  const credited = resourceMap((key) => credits.reduce(
    (total, credit) => total + credit.resources[key],
    0,
  ));
  const attackerLanding = resourceMap((key) => returned[key] - credited[key]);

  return { pool, offerPerMember, credited, attackerLanding, credits };
}

export function clanChatMessageIsValid(value: string): boolean {
  const length = Array.from(value.trim()).length;
  return length >= 1 && length <= CLAN.chatMaxChars;
}

/** Convenience for API checks without allowing one resource to subsidise another. */
export function resourcesFit(required: Resources, available: Resources): boolean {
  return RESOURCE_KEYS.every((key) => finiteFloor(required[key]) <= finiteFloor(available[key]));
}
