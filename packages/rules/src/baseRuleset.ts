/**
 * THE BASE SEASON (owner 2026-12-03). Every capital of it carries a base: the world's resources and ships are the
 * base's, an attack is fought on it by hand from orbit, and its eight warships are the only ones. A galaxy dealt
 * before it plays on as it was.
 */
export const BASE_RULESET_VERSION = 23;

export const baseApplies = (rulesetVersion: number): boolean => rulesetVersion >= BASE_RULESET_VERSION;

/**
 * G8, THE BASE SEASON'S PACE (owner 2026-12-04; base season only, owner 2026-12-11). Its Prospector flies 3× faster
 * and comes home laden at full speed; its probe flies 10 % slower. A galaxy dealt before it keeps the constants.
 */
export const BASE_PACE = { prospectorSpeed: 3, prospectorReturnSpeedFactor: 1, probeSpeed: 0.9 } as const;
