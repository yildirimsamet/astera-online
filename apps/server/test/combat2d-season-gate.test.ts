import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { COMBAT2D_RULESET_VERSION } from '@astera/rules';
import { seasons } from '../src/db/schema.js';
import { buildUnits } from '../src/services/build.js';
import { loadLocked } from '../src/services/planet.js';
import { completeResearch } from '../src/services/research.js';
import { researchView } from '../src/services/researchState.js';
import { grant, levelWorld, seedWorld, setLevel, testDb, type Fixture } from './helpers.js';

/**
 * STEP 2.1 K7 (docs/muharebe-temel-plani-2026-11-27.md §8.4.1). A season fields one warship
 * line, and the server is the gate: the physical eight exist only from ruleset 22, the legacy
 * warships only before it, and the combat research that would buy nothing is not sold.
 */

afterAll(async () => {
  const { close } = await testDb();
  await close();
});

const RS = COMBAT2D_RULESET_VERSION;
const CLOSED = ['STARSHIP_ENGINEERING', 'SHIP_POWER', 'SHIP_ARMOR', 'SHIP_SHIELDS', 'EMPLACEMENT_DOCTRINE'];

describe('the physical season gate', () => {
  let f: Fixture;
  let mine: string;

  const ruleset = (version: number) =>
    f.db.update(seasons).set({ rulesetVersion: version }).where(eq(seasons.id, f.seasonId));
  const view = () => f.db.transaction(async (tx) => researchView(tx, await loadLocked(tx, mine, f.clock)));

  beforeEach(async () => {
    f = await seedWorld(1);
    mine = f.planetIds[0]!;
    await levelWorld(f.db, f.planetIds);
    await setLevel(f.db, mine, 'SHIPYARD', 4);
    await grant(f.db, mine, 400_000, 200_000);
  });

  it('builds a physical warship in a ruleset-22 season and refuses a legacy one', async () => {
    await ruleset(RS);
    await buildUnits(f.db, mine, 'SNIPER', 2, f.clock);
    await expect(buildUnits(f.db, mine, 'DART', 1, f.clock))
      .rejects.toMatchObject({ code: 'HULL_NOT_IN_SEASON' });
    // Transports belong to every season.
    await buildUnits(f.db, mine, 'COURIER', 1, f.clock);
  });

  it('sells Swarm drones in packs of five (owner 2026-11-28)', async () => {
    await ruleset(RS);
    await setLevel(f.db, mine, 'HANGAR', 10);
    await expect(buildUnits(f.db, mine, 'SWARM', 3, f.clock))
      .rejects.toMatchObject({ code: 'BUILD_PACK' });
    await buildUnits(f.db, mine, 'SWARM', 10, f.clock);
  });

  it('refuses a physical warship in a season dealt before it', async () => {
    await ruleset(RS - 1);
    await expect(buildUnits(f.db, mine, 'SNIPER', 1, f.clock))
      .rejects.toMatchObject({ code: 'HULL_NOT_IN_SEASON' });
    await buildUnits(f.db, mine, 'DART', 1, f.clock);
  });

  it('neither lists nor sells the five legacy combat projects in a ruleset-22 season', async () => {
    await ruleset(RS);
    const ids = (await view()).map((row) => row.id);
    for (const id of CLOSED) expect(ids).not.toContain(id);
    expect(ids).toContain('SHIP_PROPULSION');
    await expect(completeResearch(f.db, mine, 'SHIP_POWER', f.clock))
      .rejects.toMatchObject({ code: 'NO_SUCH_RESEARCH' });

    await ruleset(RS - 1);
    const legacy = (await view()).map((row) => row.id);
    for (const id of CLOSED) expect(legacy).toContain(id);
  });
});
