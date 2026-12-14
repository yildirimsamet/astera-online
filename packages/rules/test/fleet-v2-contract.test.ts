import { describe, expect, it } from 'vitest';
import {
  UNAIDED,
  COMBAT,
  GROUND_HULLS,
  HULLS,
  MULTI_WORLD,
  NON_COMBATANT_HULLS,
  OPENING_BONUS,
  PLANET_START,
  PROSPECTOR,
  REWARD_CHAINS,
  RESEARCH_PROJECT_IDS,
  START,
  counterMult,
  fleetCargo,
  fleetSpeed,
  hullBulk,
  hullBuildable,
  hullRequirementsMet,
  resolveCombat,
  transferCargoCapacity,
  buildingCost,
} from '../src/index.js';
import { LIVE_HULLS, LIVE_MOBILE_HULLS } from './fixtures/liveLine.js';

const fleetV2 = [
  { id: 'DART', tier: 1, family: 'OFFENSIVE', profile: 'RAIDER', cls: 'SKIRMISHER' },
  { id: 'PIKE', tier: 1, family: 'OFFENSIVE', profile: 'STRIKER', cls: 'LANCE' },
  { id: 'RAMPART', tier: 1, family: 'DEFENSIVE', profile: 'FORTRESS', cls: 'BULWARK' },
  { id: 'WARDEN', tier: 1, family: 'DEFENSIVE', profile: 'ESCORT', cls: 'BULWARK' },
  { id: 'COURIER', tier: 1, family: 'CARGO', profile: 'TRANSPORT', cls: 'SUPPORT' },
  { id: 'VIPER', tier: 2, family: 'OFFENSIVE', profile: 'RAIDER', cls: 'SKIRMISHER' },
  { id: 'TALON', tier: 2, family: 'OFFENSIVE', profile: 'STRIKER', cls: 'LANCE' },
  { id: 'STRONGHOLD', tier: 2, family: 'DEFENSIVE', profile: 'FORTRESS', cls: 'BULWARK' },
  { id: 'SENTINEL', tier: 2, family: 'DEFENSIVE', profile: 'ESCORT', cls: 'BULWARK' },
  { id: 'WAYFARER', tier: 2, family: 'CARGO', profile: 'TRANSPORT', cls: 'SUPPORT' },
  { id: 'TEMPEST', tier: 3, family: 'OFFENSIVE', profile: 'RAIDER', cls: 'SKIRMISHER' },
  { id: 'BALLISTA', tier: 3, family: 'OFFENSIVE', profile: 'STRIKER', cls: 'LANCE' },
  { id: 'LEVIATHAN', tier: 3, family: 'DEFENSIVE', profile: 'FORTRESS', cls: 'BULWARK' },
  { id: 'PRAETORIAN', tier: 3, family: 'DEFENSIVE', profile: 'ESCORT', cls: 'BULWARK' },
  { id: 'ATLAS', tier: 3, family: 'CARGO', profile: 'TRANSPORT', cls: 'SUPPORT' },
  { id: 'NULLIFIER', tier: 3, family: 'SPECIALIST', profile: 'SHIELD_BREAKER', cls: 'LANCE' },
  // D200: the second Special hull, and the first one that fires nothing.
  { id: 'GARBAGE_COLLECTOR', tier: 3, family: 'SPECIALIST', profile: 'COLLECTOR', cls: 'SUPPORT' },
  { id: 'CATACLYSM', tier: 4, family: 'OFFENSIVE', profile: 'STRIKER', cls: 'LANCE' },
  { id: 'CORSAIR', tier: 4, family: 'OFFENSIVE', profile: 'RAIDER', cls: 'SKIRMISHER' },
  { id: 'CITADEL', tier: 4, family: 'DEFENSIVE', profile: 'FORTRESS', cls: 'BULWARK' },
  { id: 'PALADIN', tier: 4, family: 'DEFENSIVE', profile: 'ESCORT', cls: 'BULWARK' },
  { id: 'ARGOSY', tier: 4, family: 'CARGO', profile: 'TRANSPORT', cls: 'SUPPORT' },
] as const;

const fleetV2Ids = fleetV2.map(({ id }) => id);
const preservedIds = ['BASTION', 'HARPOON', 'THORN', 'PROSPECTOR'] as const;
const retiredIds = ['WASP', 'LANCE', 'BULWARK', 'HAULER', 'RUNNER', 'BREACHER'] as const;
const shipyardGate = {
  DART: 0,
  PIKE: 0,
  RAMPART: 0,
  WARDEN: 0,
  COURIER: 1,
  VIPER: 2,
  TALON: 2,
  STRONGHOLD: 2,
  SENTINEL: 2,
  WAYFARER: 2,
  TEMPEST: 4,
  BALLISTA: 4,
  LEVIATHAN: 4,
  PRAETORIAN: 4,
  ATLAS: 4,
  NULLIFIER: 4,
  GARBAGE_COLLECTOR: 4,
  CATACLYSM: 6,
  CORSAIR: 6,
  CITADEL: 6,
  PALADIN: 6,
  ARGOSY: 6,
} as const;

const researchGate: Record<string, readonly { project: string; level: number }[]> = {
  DART: [],
  PIKE: [],
  RAMPART: [],
  WARDEN: [],
  COURIER: [],
  VIPER: [],
  TALON: [],
  STRONGHOLD: [],
  SENTINEL: [],
  WAYFARER: [],
  TEMPEST: [
    { project: 'STARSHIP_ENGINEERING', level: 1 },
    { project: 'SHIP_POWER', level: 2 },
  ],
  BALLISTA: [
    { project: 'STARSHIP_ENGINEERING', level: 1 },
    { project: 'SHIP_POWER', level: 2 },
  ],
  LEVIATHAN: [
    { project: 'STARSHIP_ENGINEERING', level: 1 },
    { project: 'SHIP_ARMOR', level: 2 },
  ],
  PRAETORIAN: [
    { project: 'STARSHIP_ENGINEERING', level: 1 },
    { project: 'SHIP_ARMOR', level: 2 },
  ],
  ATLAS: [
    { project: 'STARSHIP_ENGINEERING', level: 1 },
    { project: 'SHIP_PROPULSION', level: 2 },
  ],
  NULLIFIER: [
    { project: 'STARSHIP_ENGINEERING', level: 1 },
    { project: 'GRAVITIC_CHARGES', level: 1 },
  ],
  GARBAGE_COLLECTOR: [
    { project: 'STARSHIP_ENGINEERING', level: 1 },
  ],
  /*
    ONE ROLE-RELEVANT DOCTRINE, AT THE OPENING RUNG. Plan 2B.2, 2026-09-22.

    These four carried two doctrines each and three of them carried one at level 4, so unlocking
    the tier-4 wall meant buying most of the research tree — a quarter of the whole measured fleet
    path. The architecture is now one gate per question: Shipyard for size, Engineering for
    permission, one family doctrine for role. `gate-architecture.test.ts` states it as a rule; this
    table is the catalogue's own copy of the answer.
  */
  CATACLYSM: [
    { project: 'STARSHIP_ENGINEERING', level: 2 },
    { project: 'SHIP_POWER', level: 2 },
  ],
  CITADEL: [
    { project: 'STARSHIP_ENGINEERING', level: 2 },
    { project: 'SHIP_ARMOR', level: 2 },
  ],
  CORSAIR: [
    { project: 'STARSHIP_ENGINEERING', level: 2 },
    { project: 'SHIP_POWER', level: 2 },
  ],
  PALADIN: [
    { project: 'STARSHIP_ENGINEERING', level: 2 },
    { project: 'SHIP_ARMOR', level: 2 },
  ],
  ARGOSY: [
    { project: 'STARSHIP_ENGINEERING', level: 2 },
    { project: 'SHIP_PROPULSION', level: 2 },
  ],
};

const hullByRuntimeId = (id: string) =>
  Object.entries(HULLS).find(([candidate]) => candidate === id)?.[1];

const runtimeProperty = (value: object, property: string): unknown =>
  Object.entries(value).find(([candidate]) => candidate === property)?.[1];

describe('Fleet V2 catalog contract — D148', () => {
  it('replaces every retired ordinary hull with all twenty-two supplied craft', () => {
    expect([...LIVE_HULLS].sort()).toEqual([...fleetV2Ids, ...preservedIds].sort());
    expect([...LIVE_MOBILE_HULLS].sort()).toEqual([...fleetV2Ids].sort());
    expect(GROUND_HULLS).toEqual(['BASTION', 'HARPOON', 'THORN']);
    expect(NON_COMBATANT_HULLS).toEqual(['PROSPECTOR']);

    for (const retired of retiredIds) {
      // BULWARK was re-introduced strictly as a Base-season (`family: 'BASE'`) hull in v2 Early Game, never in Fleet V2.
      const found = hullByRuntimeId(retired);
      expect(found?.family === 'BASE' ? undefined : found, retired).toBeUndefined();
    }
  });

  it('publishes tier, family and tactical profile instead of reconstructing them in callers', () => {
    for (const expected of fleetV2) {
      const hull = hullByRuntimeId(expected.id);
      if (!hull) throw new Error(`missing Fleet V2 hull ${expected.id}`);

      expect(hull.id).toBe(expected.id);
      expect(hull.cls).toBe(expected.cls);
      expect(runtimeProperty(hull, 'tier'), `${expected.id} tier`).toBe(expected.tier);
      expect(runtimeProperty(hull, 'family'), `${expected.id} family`).toBe(expected.family);
      expect(runtimeProperty(hull, 'profile'), `${expected.id} profile`).toBe(expected.profile);
      expect(runtimeProperty(hull, 'requiredResearch'), `${expected.id} requirements`)
        .toBeInstanceOf(Array);
      expect(hull.minShipyard, `${expected.id} Shipyard gate`).toBe(shipyardGate[expected.id]);
      expect(hull.ground).toBe(false);
      expect(hull.speed).toBeGreaterThan(0);

      const requirements = runtimeProperty(hull, 'requiredResearch');
      if (!Array.isArray(requirements)) {
        throw new Error(`invalid research requirements for ${expected.id}`);
      }
      expect(requirements, `${expected.id} research gate`).toEqual(researchGate[expected.id]);
    }

    const nullifier = hullByRuntimeId('NULLIFIER');
    if (!nullifier) throw new Error('missing Fleet V2 hull NULLIFIER');
    expect(runtimeProperty(nullifier, 'requiredResearch')).toEqual(expect.arrayContaining([
      expect.objectContaining({ project: 'GRAVITIC_CHARGES', level: 1 }),
    ]));
  });

  it('answers the full Shipyard and research gate from one shared rule', () => {
    expect(hullRequirementsMet('DART', {})).toBe(true);
    expect(hullBuildable('DART', 0, {})).toBe(true);
    expect(hullBuildable('COURIER', 0, {})).toBe(false);
    expect(hullBuildable('COURIER', 1, {})).toBe(true);

    expect(hullBuildable('TEMPEST', 4, {
      STARSHIP_ENGINEERING: 1,
      SHIP_POWER: 1,
    })).toBe(false);
    expect(hullBuildable('TEMPEST', 3, {
      STARSHIP_ENGINEERING: 1,
      SHIP_POWER: 2,
    })).toBe(false);
    expect(hullBuildable('TEMPEST', 4, {
      STARSHIP_ENGINEERING: 1,
      SHIP_POWER: 2,
    })).toBe(true);

    /*
      THE PERMISSION AND THE ROLE, AND NOTHING ELSE. Both must be present and both must be deep
      enough; a second family's ladder is now specialisation and is not consulted at all.
    */
    expect(hullRequirementsMet('CATACLYSM', {
      STARSHIP_ENGINEERING: 1,
      SHIP_POWER: 2,
    })).toBe(false);
    expect(hullRequirementsMet('CATACLYSM', {
      STARSHIP_ENGINEERING: 2,
      SHIP_POWER: 1,
    })).toBe(false);
    expect(hullRequirementsMet('CATACLYSM', {
      STARSHIP_ENGINEERING: 2,
      SHIP_POWER: 2,
    })).toBe(true);
    // Armour is a Cataclysm's specialisation, never its permission: having none changes nothing.
    expect(hullRequirementsMet('CATACLYSM', {
      STARSHIP_ENGINEERING: 2,
      SHIP_POWER: 2,
      SHIP_ARMOR: 0,
    })).toBe(true);
  });

  it('preserves ground craft and the current mining profile', () => {
    expect(HULLS.BASTION).toMatchObject({
      id: 'BASTION', cls: 'BULWARK', atk: 144, hp: 1000, speed: 0, cargo: 0,
      minShipyard: 1, ground: true,
    });
    expect(HULLS.HARPOON).toMatchObject({
      id: 'HARPOON', cls: 'LANCE', atk: 240, hp: 150, speed: 0, cargo: 0,
      minShipyard: 1, ground: true,
    });
    expect(HULLS.THORN).toMatchObject({
      id: 'THORN', cls: 'SKIRMISHER', atk: 42, hp: 215, speed: 0, cargo: 0,
      minShipyard: 0, ground: true,
    });
    expect(HULLS.PROSPECTOR).toMatchObject({
      id: 'PROSPECTOR', cls: 'SUPPORT', atk: 0, hp: 150, speed: PROSPECTOR.speed, cargo: 200,
      minShipyard: 1, ground: false,
    });
  });

  it('keeps the visible counter cycle and bounded eight-round combat', () => {
    expect(counterMult('SKIRMISHER', 'BULWARK')).toBe(1.6);
    expect(counterMult('BULWARK', 'LANCE')).toBe(1.6);
    expect(counterMult('LANCE', 'SKIRMISHER')).toBe(1.6);
    expect(counterMult('BULWARK', 'SKIRMISHER')).toBe(0.625);
    expect(COMBAT).toMatchObject({
      rounds: 8,
      varianceMin: 0.92,
      varianceMax: 1.08,
      strongMult: 1.6,
      weakMult: 0.625,
    });
  });

  it('derives speed, cargo and price-based bulk from the new catalog partitions', () => {
    const dart = hullByRuntimeId('DART');
    const courier = hullByRuntimeId('COURIER');
    const citadel = hullByRuntimeId('CITADEL');
    if (!dart || !courier || !citadel) throw new Error('missing Fleet V2 derived-mechanic fixture');

    const mixedFleet: Record<string, number> = { DART: 2, COURIER: 3, CITADEL: 1 };
    expect(fleetSpeed(mixedFleet, UNAIDED.tech)).toBe(Math.min(dart.speed, courier.speed, citadel.speed));
    expect(fleetCargo(mixedFleet, {})).toBe(2 * dart.cargo + 3 * courier.cargo + citadel.cargo);
    expect(transferCargoCapacity(mixedFleet, {})).toBe(3 * courier.cargo);
    expect(courier.cargo).toBeGreaterThan(dart.cargo);

    for (const id of fleetV2Ids) {
      const hull = hullByRuntimeId(id);
      if (!hull) throw new Error(`missing Fleet V2 hull ${id}`);
      expect(hullBulk(hull.id), `${id} bulk`).toBeGreaterThan(0);
    }
  });

  it('keeps cargo protected by combat escorts', () => {
    const escorted: Record<string, number> = { DART: 30, COURIER: 10 };
    const result = resolveCombat(
      escorted,
      { BASTION: 1 },
      0,
      () => 0.5,
      { attacker: { tech: {} }, defender: { tech: {} } },
    );
    const firstRound = result.rounds[0];
    if (!firstRound) throw new Error('missing escorted-combat round');
    expect(runtimeProperty(firstRound.attackerLosses, 'COURIER')).toBeUndefined();
  });

  it('exposes support only after its last combat escort is gone', () => {
    const result = resolveCombat(
      { DART: 1, COURIER: 10 },
      { BASTION: 20 },
      0,
      () => 0.5,
      { attacker: { tech: {} }, defender: { tech: {} } },
    );

    const [firstRound, ...laterRounds] = result.rounds;
    if (!firstRound) throw new Error('missing support-order round');
    expect(runtimeProperty(firstRound.attackerLosses, 'DART')).toBe(1);
    expect(Number(runtimeProperty(firstRound.attackerLosses, 'COURIER') ?? 0)).toBeGreaterThan(0);
    expect(laterRounds.length).toBeLessThanOrEqual(2);
  });

  it('makes the scouted counter win the equal-budget exchange in the full resolver', () => {
    const budget = 120_000;
    const favorablePairs = [
      ['DART', 'RAMPART'],
      ['RAMPART', 'PIKE'],
      ['PIKE', 'DART'],
    ] as const;

    for (const [attacker, defender] of favorablePairs) {
      const attackingHull = hullByRuntimeId(attacker);
      const defendingHull = hullByRuntimeId(defender);
      if (!attackingHull || !defendingHull) {
        throw new Error(`missing equal-budget fixture ${attacker}/${defender}`);
      }
      const attackerCost = attackingHull.alloy + attackingHull.crystal + attackingHull.deuterium;
      const defenderCost = defendingHull.alloy + defendingHull.crystal + defendingHull.deuterium;
      const attackCount = Math.max(1, Math.floor(budget / attackerCost));
      const defendCount = Math.max(1, Math.floor(budget / defenderCost));
      const result = resolveCombat(
        { [attacker]: attackCount },
        { [defender]: defendCount },
        0,
        () => 0.5,
        { attacker: { tech: {} }, defender: { tech: {} } },
      );

      expect(
        result.defenderLossValue,
        `${attacker} should exchange favorably into ${defender}`,
      ).toBeGreaterThan(result.attackerLossValue);
    }
  });

  it('moves the shield-only specialist trace to Nullifier without allowing spill', () => {
    const nullifiers: Record<string, number> = { NULLIFIER: 4 };
    const withoutShield = resolveCombat(
      nullifiers, { BASTION: 1 }, 0, () => 0.5, { attacker: { tech: {} }, defender: { tech: {} } },
    );
    const almostEmptyShield = resolveCombat(
      nullifiers, { BASTION: 1 }, 1, () => 0.5, { attacker: { tech: {} }, defender: { tech: {} } },
    );
    const firstRound = almostEmptyShield.rounds[0];
    if (!firstRound) throw new Error('missing Nullifier combat round');

    expect(runtimeProperty(firstRound, 'shieldBreakerDamage')).toBe(1);
    expect(almostEmptyShield.defenderSurvivors).toEqual(withoutShield.defenderSurvivors);
    expect(almostEmptyShield.defenderLosses).toEqual(withoutShield.defenderLosses);
    expect(withoutShield.rounds.every(
      (round) => runtimeProperty(round, 'shieldBreakerDamage') === 0,
    )).toBe(true);
  });

  it('derives the guided opening from exactly two Darts', () => {
    const dart = hullByRuntimeId('DART');
    if (!dart) throw new Error('missing guided-opening hull DART');
    const steps = (['CORE', 'REFINERY', 'EXTRACTOR'] as const).map(id => buildingCost(id, 1));

    expect(START).toEqual({
      alloy: steps.reduce((sum, cost) => sum + cost.alloy, 0) + 2 * dart.alloy,
      crystal: steps.reduce((sum, cost) => sum + cost.crystal, 0) + 2 * dart.crystal,
      deuterium: 0,
    });
    expect(PLANET_START).toEqual({
      alloy: START.alloy + OPENING_BONUS.alloy,
      crystal: START.crystal + OPENING_BONUS.crystal,
      deuterium: START.deuterium + OPENING_BONUS.deuterium,
    });
  });

  it('uses only Fleet V2 hulls in new-season neutral fleets', () => {
    const allowed = new Set<string>(fleetV2Ids);
    const tierOne = MULTI_WORLD.neutral[1].fleet as Record<string, number>;
    const tierTwo = MULTI_WORLD.neutral[2].fleet as Record<string, number>;
    const tierThree = MULTI_WORLD.neutral[3].fleet as Record<string, number>;

    // D209: every tier is guarded now, tier 1 included.
    expect(Object.keys(tierOne).length).toBeGreaterThan(0);
    expect(Object.keys(tierTwo).length).toBeGreaterThan(0);
    expect(Object.keys(tierThree).length).toBeGreaterThan(0);
    for (const fleet of [tierOne, tierTwo, tierThree]) {
      for (const id of Object.keys(fleet)) expect(allowed.has(id), id).toBe(true);
      for (const retired of retiredIds) expect(fleet[retired], retired).toBeUndefined();
    }
  });

  it('expresses settlement as exactly two Couriers without a retired Hauler field', () => {
    expect(runtimeProperty(MULTI_WORLD.settlement, 'transportHull')).toBe('COURIER');
    expect(runtimeProperty(MULTI_WORLD.settlement, 'transports')).toBe(2);
    expect(runtimeProperty(MULTI_WORLD.settlement, 'haulers')).toBeUndefined();
  });

  it('keeps the ship reward generic with an Academy tier for the two opening craft', () => {
    const chain = REWARD_CHAINS.find(({ id }) => id === 'SHIPS');
    expect(chain?.metric).toBe('count');
    expect(chain?.tiers[0]?.goal).toBe(2);
    expect(chain?.tiers.slice(1).every((tier) => tier.goal > 2)).toBe(true);
  });
});

describe('Fleet V2 research identity contract', () => {
  it('replaces four obsolete space projects and preserves Emplacement Doctrine', () => {
    const expected = [
      'ISOTOPE_SPECTROMETRY',
      'DENSE_FUEL_CELLS',
      'GRAVITIC_CHARGES',
      'DEUTERIUM_SYNTHESIS',
      'YARD_AUTOMATION',
      'PROSPECTOR_HOLDS',
      'CARGO_HOLDS',
      'STARSHIP_ENGINEERING',
      'SHIP_POWER',
      'SHIP_ARMOR',
      'SHIP_PROPULSION',
      'EMPLACEMENT_DOCTRINE',
      'INTERCEPTION_GRID',
      'STRATEGIC_STOCKPILE',
      // The surface's own build-speed ladder. D198.
      'AI_ROBOTS',
      // The Repair Station's ladder. Kalıcı gemi hasarı, owner K6 (2026-09-29).
      'INDUSTRIAL',
      'RADIATION_SHIELDING',
      'SHIP_SHIELDS',
      // Ay S7: the permission to build a moon (owner, 2026-11-19).
      'LUNAR_CAPTURE',
    ];

    expect([...RESEARCH_PROJECT_IDS].sort()).toEqual(expected.sort());
    expect(RESEARCH_PROJECT_IDS).toContain('EMPLACEMENT_DOCTRINE');
    for (const retired of [
      'WASP_DOCTRINE', 'LANCE_DOCTRINE', 'BULWARK_DOCTRINE', 'WEAPONS_GENERAL',
      // Owner, 2026-10-01: the weapon never needed it after the EMP rework.
      'DEATH_STAR_PROTOCOL',
    ]) {
      expect(RESEARCH_PROJECT_IDS, retired).not.toContain(retired);
    }
  });
});
