import {
  COMBAT2D_RULESET_VERSION,
  HULLS,
  FLEET_V2_HULLS,
  MULTI_WORLD,
  type TechLevels,
} from '@astera/rules';
import { describe, expect, it } from 'vitest';
import {
  allHullIdSchema,
  mobileFleetSchema,
  onboardingIntentSchema,
} from '../src/schemas/fleet.js';
import { assertHullProductionAccess, hullProductionAccessible } from '../src/services/hullAccess.js';
import { launchAttack } from '../src/services/mission.js';
import { settlementFleet } from '../src/services/movement.js';

// BULWARK came back as the v2 Early Game armored tank (Faz 2, 2026-12-14).
const retired = ['WASP', 'LANCE', 'HAULER', 'RUNNER', 'BREACHER'] as const;

describe('Fleet V2 server boundary', () => {
  it('accepts every current hull and rejects every retired ordinary hull', () => {
    for (const id of FLEET_V2_HULLS) expect(allHullIdSchema.safeParse(id).success).toBe(true);
    for (const id of ['BASTION', 'HARPOON', 'THORN', 'PROSPECTOR']) {
      expect(allHullIdSchema.safeParse(id).success).toBe(true);
    }
    for (const id of retired) expect(allHullIdSchema.safeParse(id).success).toBe(false);
  });

  it('parses an exhaustive mobile manifest and refuses unknown/ground keys', () => {
    const fleet = Object.fromEntries(FLEET_V2_HULLS.map((id) => [id, 1]));
    expect(mobileFleetSchema.safeParse(fleet).success).toBe(true);
    expect(mobileFleetSchema.safeParse({ ...fleet, WASP: 1 }).success).toBe(false);
    expect(mobileFleetSchema.safeParse({ ...fleet, ALIEN_DREADNOUGHT: 1 }).success).toBe(false);
    expect(mobileFleetSchema.safeParse({ BASTION: 1 }).success).toBe(false);
    expect(mobileFleetSchema.safeParse({ HARPOON: 1 }).success).toBe(false);
  });

  it('lets onboarding stage exactly two Darts but never a retired hull', () => {
    expect(onboardingIntentSchema.safeParse({ kind: 'build', hull: 'DART', count: 2 }).success)
      .toBe(true);
    expect(onboardingIntentSchema.safeParse({ kind: 'build', hull: 'WASP', count: 2 }).success)
      .toBe(false);
  });
});

describe('authoritative Fleet V2 production access', () => {
  const LEGACY_RS = COMBAT2D_RULESET_VERSION - 1;
  /**
   * BUILT FROM THE CATALOGUE, NOT FROM REMEMBERED RUNGS. The gate redesign (plan 2B.2) narrowed
   * tier 4 to one role-relevant doctrine, and a hand-written tech fixture turned that into a red
   * test about a server rule that was behaving exactly as it should. Read the requirement off the
   * hull and the fixture follows the game.
   */
  const cataclysmTech: TechLevels = Object.fromEntries(
    HULLS.CATACLYSM.requiredResearch.map(({ project, level }) => [project, level]),
  );

  const accessError = (run: () => void): unknown => {
    try {
      run();
      return null;
    } catch (error: unknown) {
      return error && typeof error === 'object' && 'code' in error ? error.code : error;
    }
  };

  it('requires both the authoritative Shipyard and every research rung', () => {
    expect(accessError(() => { assertHullProductionAccess('CATACLYSM', 6, cataclysmTech, LEGACY_RS); }))
      .toBeNull();
    expect(accessError(() => { assertHullProductionAccess('CATACLYSM', 5, cataclysmTech, LEGACY_RS); }))
      .toBe('SHIPYARD_TOO_LOW');
    // One rung short on ANY requirement the hull names is still a refusal.
    for (const { project, level } of HULLS.CATACLYSM.requiredResearch) {
      expect(accessError(() => {
        assertHullProductionAccess('CATACLYSM', 6, { ...cataclysmTech, [project]: level - 1 }, LEGACY_RS);
      }), project).toBe('NEEDS_HULL_RESEARCH');
    }
  });

  it('keeps level-one hulls available without research', () => {
    expect(accessError(() => { assertHullProductionAccess('DART', 0, {}, LEGACY_RS); })).toBeNull();
  });

  /** Step 2.1 K7 (docs/muharebe-temel-plani-2026-11-27.md §8.4.1): the season decides the line. */
  it('builds only the warship line the season was dealt', () => {
    const RS = COMBAT2D_RULESET_VERSION;
    expect(accessError(() => { assertHullProductionAccess('SNIPER', 1, {}, RS); })).toBeNull();
    expect(accessError(() => { assertHullProductionAccess('SNIPER', 1, {}, RS - 1); })).toBe('HULL_NOT_IN_SEASON');
    expect(accessError(() => { assertHullProductionAccess('DART', 1, {}, RS); })).toBe('HULL_NOT_IN_SEASON');
    // The season gate speaks before the yard: no Shipyard level would make a Dart buildable here.
    expect(accessError(() => { assertHullProductionAccess('DART', 0, {}, RS); })).toBe('HULL_NOT_IN_SEASON');
    expect(accessError(() => { assertHullProductionAccess('COURIER', 1, {}, RS); })).toBeNull();
    expect(accessError(() => { assertHullProductionAccess('THORN', 1, {}, RS); })).toBeNull();
    expect(accessError(() => { assertHullProductionAccess('EMP', 3, {}, RS); })).toBe('SHIPYARD_TOO_LOW');
    expect(hullProductionAccessible('SNIPER', 1, {}, RS)).toBe(true);
    expect(hullProductionAccessible('SNIPER', 1, {}, RS - 1)).toBe(false);
    expect(hullProductionAccessible('DART', 1, {}, RS)).toBe(false);
  });
});

describe('mission role boundaries', () => {
  it('builds settlement from the exact shared two-Courier requirement', () => {
    expect(settlementFleet()).toEqual({
      [MULTI_WORLD.settlement.transportHull]: MULTI_WORLD.settlement.transports,
    });
    expect(settlementFleet()).toEqual({ COURIER: 2 });
  });

  it('rejects support-only attacks before touching persistence', async () => {
    const db = {
      transaction: () => {
        throw new Error('persistence reached');
      },
    };
    await expect(launchAttack(
      db as never,
      'origin',
      'target',
      { COURIER: 1 },
      { now: () => new Date('2026-09-01T00:00:00Z') },
    )).rejects.toMatchObject({ code: 'NOT_A_WARSHIP' });
  });
});
