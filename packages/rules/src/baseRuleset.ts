/**
 * THE BASE SEASON (owner 2026-12-03). Every capital of it carries a base: the world's resources and ships are the
 * base's, an attack is fought on it by hand from orbit, and its eight warships are the only ones. A galaxy dealt
 * before it plays on as it was.
 */
export const BASE_RULESET_VERSION = 23;

export const baseApplies = (rulesetVersion: number): boolean => rulesetVersion >= BASE_RULESET_VERSION;
