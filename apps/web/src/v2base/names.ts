import { isBaseItemType, type BaseItemType } from '@astera/rules/base2d';

/** The keys `base2.items` and `base2.refuse` hold, so a code from the wire maps to a known line. */
const OBSTACLE_KINDS = ['DEBRIS', 'WRECK', 'ICE_SHARD', 'SPORE', 'ASTEROID'] as const;
const REFUSALS = ['NOT_ENOUGH', 'NOT_ENOUGH_GEMS', 'NO_BUILDER', 'KM_TOO_LOW', 'MAX_LEVEL', 'BUSY', 'BAD_PLACE', 'NO_MORE_DOCKS', 'NETWORK',
  'LOCKED', 'NO_ROOM', 'NO_LAB', 'LAB_TOO_LOW', 'NO_YARD', 'NOTHING_TO_REPAIR', 'NOT_ENOUGH_SHIPS',
  'NOT_A_TARGET', 'TARGET_LOW', 'TARGET_SHIELDED', 'TARGET_RESTING', 'TARGET_BESIEGED', 'TARGET_UNDER_ATTACK', 'PIRATES_GONE', 'PIRATES_LEAVE_FIRST', 'TARGET_CLANMATE', 'PROBE_FLYING', 'PROBES_OUT', 'NO_TARGET', 'RAID_IN_PROGRESS', 'TOO_LATE',
  'RED_ZONE', 'NO_SHIP_CHOSEN', 'NO_SHIP_LEFT', 'NOT_COMMITTED', 'NO_CAPSULE_LEFT', 'NOT_IN_ORBIT', 'TARGET_BUSY', 'NOT_ACTIVE', 'BAD_COMMANDS', 'BAD_POSITION', 'FIELD_FIRST', 'SIEGE_ONLY', 'NO_CAPSULE_CHOSEN', 'CHOOSE_FIRST', 'REPAIR_ORDER', 'NOT_HERE',
  'ENEMY_IN_ORBIT', 'UNDER_ATTACK', 'NO_WRECK', 'NEEDS_BUILDING', 'BUILD_FIRST', 'GATE_LIMIT', 'WALL_LIMIT', 'BRANCH_LOCKED', 'CHAIN_LOCKED', 'TIP_LOCKED', 'NOT_RESEARCHING', 'NO_PAD', 'CAPSULE_AWAY',
  'NO_ATTACKS', 'WEEK_OVER', 'TUTORIAL', 'NOT_FINAL', 'NO_REWARD', 'BATTLE_OPEN', 'NOT_CLANMATE', 'NO_SHIPS', 'NO_COMMAND_PAD', 'COMMANDER_CHOSEN', 'NO_COMMANDER', 'OTHER'] as const;

export type ItemKey = BaseItemType | (typeof OBSTACLE_KINDS)[number];
export type RefusalKey = (typeof REFUSALS)[number];

/** An unknown thing reads as debris rather than as a raw code. */
export const itemKey = (type: string): ItemKey => (isBaseItemType(type) ? type : OBSTACLE_KINDS.find((k) => k === type) ?? 'DEBRIS');
export const refusalKey = (code: string): RefusalKey => REFUSALS.find((r) => r === code) ?? 'OTHER';
