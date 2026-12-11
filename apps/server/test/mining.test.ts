import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  GALAXY,
  HULLS,
  PROSPECTOR,
  activeAsteroids,
  alloyRate,
  asteroidPosition,
  collectorCap,
  crystalRate,
  distance,
  prospectorHold,
  prospectorReturnSpeed,
  prospectorSpeed,
  surfaceStandoff,
  travelExact,
  visualLeg,
  worldRadius,
  type AsteroidSpec,
  MULTI_WORLD,
} from '@astera/rules';
import {
  asteroidClaims,
  legacyFacts,
  legacyActivityDays,
  debrisFields,
  galaxyEvents,
  miningRuns,
  notifications,
  planets,
  seasons,
  scheduledEvents,
  satellites,
  units,
} from '../src/db/schema.js';
import {
  launchHarvest, launchMining, prospectorsRestingUntil, recallMining,
  resolveMiningArrival, visibleAsteroids,
} from '../src/services/mining.js';
import { buildUnits } from '../src/services/build.js';
import { transferPlanetControl } from '../src/services/ownership.js';
import { EventWorker } from '../src/worker/loop.js';
import { abandon, strandedFlightCount, sweepStranded } from '../src/worker/abandon.js';
import { secedeColony } from '../src/services/loyalty.js';
import {
  giveResearch,
  giveUnits,
  grant,
  placeAt,
  seedWorld,
  settleBuilds,
  setLevel,
  testDb,
  type Fixture,
  giveDebris
} from './helpers.js';

const silent = pino({ level: 'silent' });
const worker = (f: Fixture) =>
  new EventWorker(f.db, f.clock, { pollMs: 1000, batch: 100, staleMinutes: 5 }, silent);

afterAll(async () => {
  const { close } = await testDb();
  await close();
});

/**
 * MINING — D19.
 *
 * Two things here are worth more than the rest put together. The INTERCEPTION has
 * to actually put the craft and the rock in the same place, because a version that
 * misses still flies, still arrives, and just quietly never meets anything. And
 * the RACE has to be decided by arrival time under contention, because "first to
 * reach it takes what it can carry" is the entire decision the system exists to
 * create.
 */
describe('mining', () => {
  let f: Fixture;
  let mine: string;
  let other: string;

  it('preserves existing Prospector wounds while mining and when the craft returns', async () => {
    const { landHpShips } = await import('../src/services/shipDamage.js');
    const { readHomeHealth } = await import('../src/services/homeHealth.js');
    await giveUnits(f.db, mine, { PROSPECTOR: 0 });
    const damage = [{ hull: 'PROSPECTOR' as const, count: 1, damageBp: 7000, remainderBp: 0.25 }];
    await f.db.transaction(tx => landHpShips(tx, { planetId: mine, ownerPlayerId: f.playerIds[0]!,
      fleet: { PROSPECTOR: 1 }, damage, at: f.clock.now() }));
    const launched = await launchMining(f.db, mine, waitForRock().index, 1, f.clock);
    expect((await readHomeHealth(f.db, mine)).damage).toEqual([]);
    f.clock.set(launched.arriveAt);
    await worker(f).tick();
    const [run] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, launched.runId));
    if (!run?.homeAt) throw new Error('mining return was not scheduled');
    f.clock.set(run.homeAt);
    await worker(f).tick();
    expect((await readHomeHealth(f.db, mine)).damage).toEqual(damage);
  });

  it('preserves Prospector wounds when a failed return is recovered by the worker sweep', async () => {
    const { landHpShips } = await import('../src/services/shipDamage.js');
    const { readHomeHealth } = await import('../src/services/homeHealth.js');
    const damage = [{ hull: 'PROSPECTOR' as const, count: 1, damageBp: 7000, remainderBp: 0.25 }];
    await f.db.transaction(tx => landHpShips(tx, { planetId: mine, ownerPlayerId: f.playerIds[0]!,
      fleet: { PROSPECTOR: 1 }, damage, at: f.clock.now() }));
    const launched = await launchMining(f.db, mine, waitForRock().index, 1, f.clock);
    const recalled = await recallMining(f.db, launched.runId, f.clock, f.playerIds[0]!);
    f.clock.set(recalled.homeAt);
    const [event] = await f.db.select().from(scheduledEvents).where(and(eq(scheduledEvents.refId, launched.runId),
      eq(scheduledEvents.kind, 'mining_return')));
    if (!event) throw new Error('missing mining return');
    await abandon(f.db, event, f.clock);
    expect((await readHomeHealth(f.db, mine)).damage).toEqual(damage);
    await abandon(f.db, event, f.clock);
    expect((await readHomeHealth(f.db, mine)).fleet.PROSPECTOR).toBe(1);
  });

  /** A rock that is in the disc at the fixture's clock, with its whole spec. */
  const rockNow = (): AsteroidSpec => {
    const minutes = (f.clock.now().getTime() - new Date('2026-01-01T00:00:00.000Z').getTime()) / 60_000;
    const live = activeAsteroids(f.asteroids, minutes);
    const rock = live[0];
    if (!rock) throw new Error('no asteroid in the disc at this instant — fixture assumption broke');
    return rock;
  };

  /** Advance until at least one rock is crossing, so tests never race the schedule. */
  const waitForRock = (): AsteroidSpec => {
    for (let i = 0; i < 400; i++) {
      const minutes =
        (f.clock.now().getTime() - new Date('2026-01-01T00:00:00.000Z').getTime()) / 60_000;
      const live = activeAsteroids(f.asteroids, minutes);
      /**
       * Enough life left for a test's own round trip, and no more.
       *
       * This asked for 200 minutes when rocks lived about seven hours. They now
       * cross the disc in one to two (D19 raised their speed so they visibly move
       * and the field stops piling up), so 200 was unsatisfiable and every mining
       * test failed on the fixture rather than on the code. Forty-five is several
       * times the longest flight any test here launches.
       */
      const usable = live.find((a) => a.expiresAt - minutes > 45);
      if (usable) return usable;
      f.clock.advance(30);
    }
    throw new Error('no usable asteroid found');
  };

  beforeEach(async () => {
    f = await seedWorld(3);
    [mine, other] = f.planetIds as [string, string];
    for (const id of f.planetIds) await setLevel(f.db, id, 'CORE', 10);
    await setLevel(f.db, mine, 'SHIPYARD', 4);
    await setLevel(f.db, other, 'SHIPYARD', 4);
    // Near the middle of the disc, so rocks pass within reach.
    await placeAt(f.db, mine, { x: 0 });
    await placeAt(f.db, other, { x: 120 });
  });

  /* ── building the craft ───────────────────────────────────── */

  describe('the Prospector', () => {
    it('needs a Shipyard, and nothing in orbit — a drill is a craft', async () => {
      /**
       * D25. It used to demand a DRILL satellite, which no longer exists: a drill
       * is a craft, the Shipyard builds craft, and the DERRICK in orbit is what
       * makes one better rather than what makes one possible.
       */
      await setLevel(f.db, mine, 'SHIPYARD', 0);
      await expect(buildUnits(f.db, mine, 'PROSPECTOR', 1, f.clock)).rejects.toMatchObject({
        code: 'SHIPYARD_TOO_LOW',
      });

      await setLevel(f.db, mine, 'SHIPYARD', 1);
      await grant(f.db, mine, HULLS.PROSPECTOR.alloy, HULLS.PROSPECTOR.crystal);
      await expect(buildUnits(f.db, mine, 'PROSPECTOR', 1, f.clock)).resolves.toMatchObject({
        hull: 'PROSPECTOR',
      });
    });

    /**
     * TWO, AND ONLY EVER TWO. `PROSPECTOR.max`.
     *
     * Mining is a side errand. Uncapped, the only question a miner faces is "how
     * many more can I afford", the answer is always "more", and mining income
     * scales with wealth instead of with the decisions D19 wanted — which rock,
     * and when, given a squadron is away for a round trip.
     */
    describe('is rationed to two', () => {
      it('refuses the third, and says how many you hold', async () => {
        await grant(f.db, mine, 500_000, 200_000);
        await expect(
          buildUnits(f.db, mine, 'PROSPECTOR', PROSPECTOR.max, f.clock),
        ).resolves.toMatchObject({ built: PROSPECTOR.max });

        await expect(buildUnits(f.db, mine, 'PROSPECTOR', 1, f.clock)).rejects.toMatchObject({
          code: 'PROSPECTOR_CAP',
          params: { max: 2, have: 2, context: 'atLimit' },
        });
      });

      /** The boundary itself: `max` is allowed, `max + 1` is not, in one order. */
      it('allows exactly the cap in a single build and refuses one more', async () => {
        await grant(f.db, mine, 500_000, 200_000);
        await expect(
          buildUnits(f.db, mine, 'PROSPECTOR', PROSPECTOR.max + 1, f.clock),
        ).rejects.toMatchObject({ code: 'PROSPECTOR_CAP' });

        // And the refusal charged nothing — a rejected build must not bill.
        const [before] = await f.db.select().from(planets).where(eq(planets.id, mine));
        await expect(
          buildUnits(f.db, mine, 'PROSPECTOR', PROSPECTOR.max, f.clock),
        ).resolves.toBeDefined();
        const [after] = await f.db.select().from(planets).where(eq(planets.id, mine));
        expect(after!.alloy).toBeLessThan(before!.alloy);
      });

      /**
       * THE ONE THAT MAKES IT A REAL CAP.
       *
       * Craft that are away mining are still craft this planet owns. Counted off
       * `homeFleet` — which is what every other build path reads — a player builds
       * three, sends them out, and builds three more while the first squadron is in
       * the air. Repeat, and the cap is decoration.
       */
      it('counts craft that are away, not just the ones standing at home', async () => {
        await grant(f.db, mine, 500_000, 200_000);
        await buildUnits(f.db, mine, 'PROSPECTOR', PROSPECTOR.max, f.clock);
        await settleBuilds(f, mine);

        const rock = waitForRock();
        await launchMining(f.db, mine, rock.index, PROSPECTOR.max, f.clock);

        // Nothing at home now — and still no room for a third.
        const home = await f.db
          .select()
          .from(units)
          .where(and(eq(units.planetId, mine), eq(units.location, 'home'), eq(units.hull, 'PROSPECTOR')));
        expect(home[0]?.count ?? 0).toBe(0);

        await expect(buildUnits(f.db, mine, 'PROSPECTOR', 1, f.clock)).rejects.toMatchObject({
          code: 'PROSPECTOR_CAP',
        });
      });

      /**
       * The check reads a count and then writes, so it is a check-then-act — the
       * same shape `assertFreeBay` exists for. It is taken under the planet row
       * lock, and this is what proves the lock is doing the work.
       */
      it('two simultaneous builds cannot both take the last slot', async () => {
        await grant(f.db, mine, 500_000, 200_000);
        await buildUnits(f.db, mine, 'PROSPECTOR', PROSPECTOR.max - 1, f.clock);

        const results = await Promise.allSettled([
          buildUnits(f.db, mine, 'PROSPECTOR', 1, f.clock),
          buildUnits(f.db, mine, 'PROSPECTOR', 1, f.clock),
        ]);
        expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
        await settleBuilds(f, mine);

        const owned = await f.db
          .select()
          .from(units)
          .where(and(eq(units.planetId, mine), eq(units.hull, 'PROSPECTOR')));
        expect(owned.reduce((s, u) => s + u.count, 0)).toBe(PROSPECTOR.max);
      });

      /** The cap is on Prospectors alone; nothing else in the yard is rationed. */
      it('does not ration any other hull', async () => {
        await setLevel(f.db, mine, 'HANGAR', 2);
        await grant(f.db, mine, 900_000, 400_000);
        await expect(buildUnits(f.db, mine, 'DART', 40, f.clock)).resolves.toMatchObject({
          built: 40,
        });
        await expect(buildUnits(f.db, mine, 'COURIER', 10, f.clock)).resolves.toMatchObject({
          built: 10,
        });
      });
    });

    /**
     * D19, and the reason it is a rule rather than a nicety: the telescope sells
     * exactly one fact, and mining traffic must not pollute it.
     */
    it('never makes a planet read AWAY when it leaves', async () => {
      const { fleetTruthFor } = await import('../src/services/intel.js');

      await giveUnits(f.db, mine, { PROSPECTOR: 3, DART: 10 });
      const rock = waitForRock();

      await launchMining(f.db, mine, rock.index, 3, f.clock);

      const truth = await fleetTruthFor(f.db, [mine], f.clock.now());
      expect(truth.get(mine)!.status).toBe('HOME');
    });

    it('cannot be sent on an attack by any route', async () => {
      const { launchAttack } = await import('../src/services/mission.js');
      await giveUnits(f.db, mine, { PROSPECTOR: 5 });
      await expect(
        launchAttack(f.db, mine, other, { PROSPECTOR: 2 }, f.clock),
      ).rejects.toMatchObject({ code: 'NOT_A_WARSHIP' });
    });
  });

  /* ── the interception ─────────────────────────────────────── */

  describe('interception', () => {
    /**
     * THE ONE THAT MATTERS. The craft flies a straight line to a fixed point; the
     * rock arrives there on its own schedule. If those disagree the whole system
     * is theatre.
     */
    it('aims where the rock will be, and both arrive together', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 2 });
      const rock = waitForRock();

      await f.db.delete(legacyActivityDays);
      const run = await launchMining(f.db, mine, rock.index, 2, f.clock);
      expect(await f.db.select().from(legacyActivityDays)).toEqual([expect.objectContaining({ accountId: f.accountIds[0] })]);
      const seasonStart = new Date('2026-01-01T00:00:00.000Z');
      const meetMinutes = (run.arriveAt.getTime() - seasonStart.getTime()) / 60_000;

      const rockThen = asteroidPosition(rock, meetMinutes);
      expect(distance(rockThen, run.intercept)).toBeLessThan(0.5);

      /**
       * And the craft's own straight-line trip really does take that long.
       *
       * Read from the rules rather than repeated as literals — a hard-coded 62
       * silently stopped testing the interception the moment D43 moved the speed,
       * and `travelMinutes` silently stopped matching it when D48 gave a mining
       * craft its own launch overhead. Both figures now come from the one helper
       * the solver itself uses, so the tolerance can be exact.
       */
      const [home] = await f.db.select().from(planets).where(eq(planets.id, mine));
      const flight = travelExact(distance(home!, run.intercept), prospectorSpeed([], MULTI_WORLD.rulesetVersion));
      expect(Math.abs(flight - run.flightMinutes)).toBeLessThan(1e-6);
    });

    it('refuses a rock that will leave before the craft could reach it', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const rock = waitForRock();

      // Jump to one minute before it goes.
      const seasonStart = new Date('2026-01-01T00:00:00.000Z');
      f.clock.set(new Date(seasonStart.getTime() + (rock.expiresAt - 1) * 60_000));

      await expect(launchMining(f.db, mine, rock.index, 1, f.clock)).rejects.toMatchObject({
        code: 'CANNOT_INTERCEPT',
      });
    });

    it('refuses a rock that is not in the disc at all', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      await expect(launchMining(f.db, mine, 999_999, 1, f.clock)).rejects.toMatchObject({
        status: 404,
      });
    });
  });

  /* ── the round trip ───────────────────────────────────────── */

  describe('a complete run', () => {
    it('takes ore home into the works, where it can still be raided', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 2 });
      // Big enough works that the store can actually hold a full haul — otherwise
      // this measures the storage cap rather than the delivery. The overflow case
      // has its own test below.
      await setLevel(f.db, mine, 'REFINERY', 8);
      await setLevel(f.db, mine, 'EXTRACTOR', 8);
      const rock = waitForRock();

      const [before] = await f.db.select().from(planets).where(eq(planets.id, mine));
      const storedBefore = before!.alloy + before!.crystal;

      const run = await launchMining(f.db, mine, rock.index, 2, f.clock);

      // The craft are demonstrably not at home while they are out.
      const out = await f.db.select().from(units).where(eq(units.planetId, mine));
      expect(out.find((u) => u.hull === 'PROSPECTOR' && u.location === 'home')!.count).toBe(0);

      f.clock.set(run.arriveAt);
      await worker(f).tick();

      const [claimed] = await f.db.select().from(asteroidClaims);
      expect(claimed!.oreTaken).toBeGreaterThan(0);

      const [midRun] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, run.runId));
      expect(midRun!.status).toBe('returning');

      f.clock.set(midRun!.homeAt!);
      await worker(f).tick();

      const [after] = await f.db.select().from(planets).where(eq(planets.id, mine));
      const [done] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, run.runId));

      /**
       * MINED ORE LANDS IN THE WORKS, NOT IN STORAGE. D31.
       *
       * This test used to assert the opposite, and the reasoning was: ore was not
       * produced, so the collector has nothing to do with it, and a player should
       * not press a second button to be paid for a mission they already flew.
       *
       * That is an argument about convenience, and it was measured to be wrong on
       * the axis that matters. Ore banked straight to spendable, un-raidable stock
       * is risk-free income decoupled from the war economy — one Prospector returns
       * 589/h and about eleven of them lift the galaxy's entire ore supply, with no
       * exposure at all. Being asked to collect IS the point: it is what makes
       * mined ore raidable at `lootBufferShare`, and what re-couples throughput to
       * the size of the planet rather than to the number of craft.
       *
       * Storage must therefore be UNCHANGED, and the whole haul must be findable
       * in the buffer.
       */
      expect(Math.round(after!.alloy + after!.crystal)).toBe(Math.round(storedBefore));
      const bufferGain =
        after!.bufferAlloy + after!.bufferCrystal - (before!.bufferAlloy + before!.bufferCrystal);
      expect(Math.round(bufferGain)).toBeGreaterThanOrEqual(
        Math.round(done!.minedAlloy + done!.minedCrystal),
      );
      expect(done!.minedAlloy + done!.minedCrystal).toBeGreaterThan(0);

      const home = await f.db.select().from(units).where(eq(units.planetId, mine));
      expect(home.find((u) => u.hull === 'PROSPECTOR' && u.location === 'home')!.count).toBe(2);
      // The in-flight row is gone, not merely zeroed.
      expect(home.some((u) => u.location.startsWith('mine:'))).toBe(false);
      const receipts = await f.db.select().from(legacyFacts).where(eq(legacyFacts.metric, 'ASTEROIDS_MINED'));
      expect(receipts).toEqual([expect.objectContaining({ sourceKey: `asteroid:${String(rock.index)}`, amount: 1 })]);
    });

    it('never takes more than the squadron can carry', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const rock = waitForRock();

      const run = await launchMining(f.db, mine, rock.index, 1, f.clock);
      f.clock.set(run.arriveAt);
      await worker(f).tick();

      const [claim] = await f.db.select().from(asteroidClaims);
      expect(claim!.oreTaken).toBeLessThanOrEqual(prospectorHold([], {}));
    });

    /**
     * A haul bigger than the store.
     *
     * The overflow IS lost — but it is reported, never silently dropped. That is
     * the same principle the collector runs on: a ceiling paces the session
     * honestly only if the player can see what it cost them, and "you left 1,700
     * alloy in space because your store was full" is a reason to spend before the
     * next run lands.
     */
    it('reports what would not fit rather than losing it silently', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 3 });
      // Deliberately small works: three full holds cannot possibly fit. Since D31
      // the ceiling is `collectorCap` rather than `storageCap`, which is smaller
      // still — so this case got MORE common, not less, and the launch panel has
      // to warn about it before a player commits a squadron.
      await setLevel(f.db, mine, 'REFINERY', 1);
      await setLevel(f.db, mine, 'EXTRACTOR', 1);
      const rock = waitForRock();

      const run = await launchMining(f.db, mine, rock.index, 3, f.clock);
      f.clock.set(run.arriveAt);
      await worker(f).tick();

      const [mid] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, run.runId));
      const { resolveMiningReturn } = await import('../src/services/mining.js');
      // Fill both Works piles to their current, rules-derived ceilings. The old
      // fixture relied on three holds being larger than L1 capacity; economy v2
      // legitimately made that assumption false and stopped testing overflow.
      await f.db.update(planets).set({
        bufferAlloy: collectorCap(alloyRate(1)),
        bufferCrystal: collectorCap(crystalRate(1)),
      }).where(eq(planets.id, mine));
      f.clock.set(mid!.homeAt!);
      const delivery = await f.db.transaction((tx) => resolveMiningReturn(tx, run.runId, f.clock));

      expect(delivery).not.toBeNull();
      const wasted = delivery!.wasted.alloy + delivery!.wasted.crystal;
      const got = delivery!.delivered.alloy + delivery!.delivered.crystal;
      expect(wasted).toBeGreaterThan(0);
      expect(Math.round(got + wasted)).toBe(Math.round(mid!.minedAlloy + mid!.minedCrystal));
    });

    /** Retried events must not pay twice. */
    it('is idempotent — resolving an arrival twice claims ore once', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const rock = waitForRock();

      const run = await launchMining(f.db, mine, rock.index, 1, f.clock);
      f.clock.set(run.arriveAt);
      await worker(f).tick();
      const [once] = await f.db.select().from(asteroidClaims);

      const { resolveMiningArrival } = await import('../src/services/mining.js');
      await f.db.transaction((tx) => resolveMiningArrival(tx, run.runId, f.clock.now()));

      const [twice] = await f.db.select().from(asteroidClaims);
      expect(twice!.oreTaken).toBe(once!.oreTaken);
    });
  });

  describe('an outbound Prospector recall', () => {
    it('belongs to the current controller when its launch world changes hands', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const launched = await launchMining(f.db, mine, waitForRock().index, 1, f.clock);
      await f.db.transaction((tx) => transferPlanetControl(tx, {
        targetPlanetId: mine,
        newPlayerId: f.playerIds[1]!,
        expectedControllerPlayerId: f.playerIds[0]!,
        now: f.clock.now(),
        protectedUntil: f.clock.now(),
      }));

      await expect(recallMining(f.db, launched.runId, f.clock, f.playerIds[1]!))
        .resolves.toMatchObject({ runId: launched.runId });
      await expect(recallMining(f.db, launched.runId, f.clock, f.playerIds[0]!))
        .rejects.toMatchObject({ code: 'MINING_RUN_NOT_FOUND', status: 404 });
    });

    it('merges a failed recalled return after a concurrent home-garrison update', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 2 });
      const launched = await launchMining(f.db, mine, waitForRock().index, 1, f.clock);
      const recalled = await recallMining(f.db, launched.runId, f.clock, f.playerIds[0]!);
      f.clock.set(recalled.homeAt);
      const [event] = await f.db.select().from(scheduledEvents).where(and(
        eq(scheduledEvents.refId, launched.runId), eq(scheduledEvents.kind, 'mining_return'),
      ));
      let announceLocked!: () => void;
      const locked = new Promise<void>((resolve) => { announceLocked = resolve; });
      let releasePlanet!: () => void;
      const released = new Promise<void>((resolve) => { releasePlanet = resolve; });
      const concurrent = f.db.transaction(async (tx) => {
        await tx.select().from(planets).where(eq(planets.id, mine)).for('update');
        announceLocked();
        await released;
        await tx.update(units).set({ count: 4 }).where(and(
          eq(units.planetId, mine), eq(units.hull, 'PROSPECTOR'), eq(units.location, 'home'),
        ));
      });
      await locked;
      const landing = abandon(f.db, event!, f.clock);
      const outcomes = Promise.allSettled([concurrent, landing]);
      await new Promise((resolve) => setTimeout(resolve, 100));
      releasePlanet();
      expect((await outcomes).map((outcome) => outcome.status)).toEqual(['fulfilled', 'fulfilled']);
      const [home] = await f.db.select().from(units).where(and(
        eq(units.planetId, mine), eq(units.hull, 'PROSPECTOR'), eq(units.location, 'home'),
      ));
      expect(home?.count).toBe(5);
    });

    it('does not mutate an outbound flight in a frozen season', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const launched = await launchMining(f.db, mine, waitForRock().index, 1, f.clock);
      await f.db.update(seasons).set({ status: 'frozen' }).where(eq(seasons.id, f.seasonId));
      await expect(recallMining(f.db, launched.runId, f.clock, f.playerIds[0]!))
        .rejects.toMatchObject({ code: 'SEASON_FROZEN', status: 409 });
      const [run] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, launched.runId));
      expect(run).toMatchObject({ status: 'outbound', recalledAt: null, homeAt: null });
    });

    it('does not let an obsolete arrival failure teleport the recalled craft home', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const launched = await launchMining(f.db, mine, waitForRock().index, 1, f.clock);
      const [arrival] = await f.db.select().from(scheduledEvents).where(and(
        eq(scheduledEvents.refId, launched.runId),
        eq(scheduledEvents.kind, 'mining_arrival'),
      ));
      f.clock.set(new Date(f.clock.now().getTime()
        + (launched.arriveAt.getTime() - f.clock.now().getTime()) / 3));
      const recalled = await recallMining(f.db, launched.runId, f.clock, f.playerIds[0]!);

      expect(await abandon(f.db, arrival!, f.clock)).toBe(false);
      const [run] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, launched.runId));
      expect(run).toMatchObject({ status: 'returning', homeAt: recalled.homeAt });
      const [home] = await f.db.select().from(units).where(and(
        eq(units.planetId, mine), eq(units.hull, 'PROSPECTOR'), eq(units.location, 'home'),
      ));
      expect(home?.count ?? 0).toBe(0);
      f.clock.set(recalled.homeAt);
      await worker(f).tick();
      expect(await f.db.select().from(asteroidClaims)).toEqual([]);
      const [landed] = await f.db.select().from(units).where(and(
        eq(units.planetId, mine), eq(units.hull, 'PROSPECTOR'), eq(units.location, 'home'),
      ));
      expect(landed?.count).toBe(1);
    });

    it('a stale outbound event cannot hide a recalled run whose return event is missing', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const launched = await launchMining(f.db, mine, waitForRock().index, 1, f.clock);
      const recalled = await recallMining(f.db, launched.runId, f.clock, f.playerIds[0]!);
      await f.db.delete(scheduledEvents).where(and(
        eq(scheduledEvents.refId, launched.runId), eq(scheduledEvents.kind, 'mining_return'),
      ));
      f.clock.set(new Date(recalled.homeAt.getTime() + 6 * 60_000));
      expect(await strandedFlightCount(f.db, f.clock.now())).toBe(1);
    });

    it('rechecks target contact after waiting for the origin planet lock', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const launched = await launchMining(f.db, mine, waitForRock().index, 1, f.clock);
      let announceLocked!: () => void;
      const locked = new Promise<void>((resolve) => { announceLocked = resolve; });
      let releasePlanet!: () => void;
      const released = new Promise<void>((resolve) => { releasePlanet = resolve; });
      const blocking = f.db.transaction(async (tx) => {
        await tx.select().from(planets).where(eq(planets.id, mine)).for('update');
        announceLocked();
        await released;
      });
      await locked;
      const recalling = recallMining(f.db, launched.runId, f.clock, f.playerIds[0]!);
      const outcome = Promise.allSettled([recalling]);
      await new Promise((resolve) => setTimeout(resolve, 100));
      f.clock.set(launched.arriveAt);
      releasePlanet();
      await blocking;
      const [result] = await outcome;
      expect(result.status).toBe('rejected');
      if (result.status === 'rejected') {
        expect(result.reason).toMatchObject({ code: 'MINING_ALREADY_ARRIVED', status: 409 });
      }
      const [run] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, launched.runId));
      expect(run).toMatchObject({ status: 'outbound', recalledAt: null, homeAt: null });
    });

    it('takes the season lock before the flight row and does not deadlock season administration', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const launched = await launchMining(f.db, mine, waitForRock().index, 1, f.clock);
      let announceLocked!: () => void;
      const locked = new Promise<void>((resolve) => { announceLocked = resolve; });
      let continueSeason!: () => void;
      const continued = new Promise<void>((resolve) => { continueSeason = resolve; });
      const administrative = f.db.transaction(async (tx) => {
        await tx.select().from(seasons).where(eq(seasons.id, f.seasonId)).for('update');
        announceLocked();
        await continued;
        await tx.select().from(miningRuns).where(eq(miningRuns.id, launched.runId)).for('update');
      });
      await locked;
      const recalling = recallMining(f.db, launched.runId, f.clock, f.playerIds[0]!);
      const outcomes = Promise.allSettled([administrative, recalling]);
      await new Promise((resolve) => setTimeout(resolve, 100));
      continueSeason();
      expect((await outcomes).map((outcome) => outcome.status)).toEqual(['fulfilled', 'fulfilled']);
    });

    it('serializes duplicate recalls without creating two return jobs or two craft', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const launched = await launchMining(f.db, mine, waitForRock().index, 1, f.clock);
      const outcomes = await Promise.allSettled([
        recallMining(f.db, launched.runId, f.clock, f.playerIds[0]!),
        recallMining(f.db, launched.runId, f.clock, f.playerIds[0]!),
      ]);
      expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
      const rejected = outcomes.find((outcome) => outcome.status === 'rejected');
      if (rejected?.status === 'rejected') {
        expect(rejected.reason).toMatchObject({ code: 'MINING_ALREADY_ARRIVED' });
      }
      const returns = await f.db.select().from(scheduledEvents).where(and(
        eq(scheduledEvents.refId, launched.runId), eq(scheduledEvents.kind, 'mining_return'),
      ));
      expect(returns).toHaveLength(1);
      f.clock.set(returns[0]!.resolveAt);
      await worker(f).tick();
      const [landed] = await f.db.select().from(units).where(and(
        eq(units.planetId, mine), eq(units.hull, 'PROSPECTOR'), eq(units.location, 'home'),
      ));
      expect(landed?.count).toBe(1);
    });

    it('turns at its current position, flies home, and never claims the asteroid', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const rock = waitForRock();
      const launched = await launchMining(f.db, mine, rock.index, 1, f.clock);
      const originalArrival = launched.arriveAt;
      const departedAt = f.clock.now();
      const recallAt = new Date(
        departedAt.getTime() + (originalArrival.getTime() - departedAt.getTime()) / 3,
      );
      f.clock.set(recallAt);

      const recalled = await recallMining(
        f.db,
        launched.runId,
        f.clock,
        f.playerIds[0]!,
      );
      const [home] = await f.db.select().from(planets).where(eq(planets.id, mine));
      const [turning] = await f.db
        .select()
        .from(miningRuns)
        .where(eq(miningRuns.id, launched.runId));
      const progress = (recallAt.getTime() - departedAt.getTime())
        / (originalArrival.getTime() - departedAt.getTime());
      const outbound = visualLeg(
        home!,
        launched.intercept,
        surfaceStandoff(worldRadius(10)),
        0,
      );

      expect(turning).toMatchObject({
        status: 'returning',
        recalledAt: recallAt,
        arriveAt: recallAt,
      });
      expect(turning!.interceptX).toBeCloseTo(
        outbound.from.x + (outbound.to.x - outbound.from.x) * progress,
        2,
      );
      expect(turning!.interceptY).toBeCloseTo(
        outbound.from.y + (outbound.to.y - outbound.from.y) * progress,
        2,
      );
      expect(turning!.interceptZ).toBeCloseTo(
        outbound.from.z + (outbound.to.z - outbound.from.z) * progress,
        2,
      );
      const turn = {
        x: turning!.interceptX,
        y: turning!.interceptY,
        z: turning!.interceptZ,
      };
      const expectedHomeAt = recallAt.getTime()
        + travelExact(distance(turn, outbound.from), prospectorReturnSpeed([], false, MULTI_WORLD.rulesetVersion)) * 60_000;
      expect(Math.abs(recalled.homeAt.getTime() - expectedHomeAt)).toBeLessThanOrEqual(1);

      const stillAway = await f.db.select().from(units).where(and(
        eq(units.planetId, mine),
        eq(units.hull, 'PROSPECTOR'),
      ));
      expect(stillAway.find((row) => row.location === 'home')?.count ?? 0).toBe(0);

      // Both the obsolete arrival job and the new return job are now due. The
      // obsolete one must not win ore merely because the worker sees it later.
      f.clock.set(new Date(Math.max(originalArrival.getTime(), recalled.homeAt.getTime())));
      await worker(f).tick();
      expect(await f.db.select().from(asteroidClaims)).toEqual([]);
      const [done] = await f.db
        .select()
        .from(miningRuns)
        .where(eq(miningRuns.id, launched.runId));
      expect(done!.status).toBe('done');
      const landed = await f.db.select().from(units).where(and(
        eq(units.planetId, mine),
        eq(units.hull, 'PROSPECTOR'),
        eq(units.location, 'home'),
      ));
      expect(landed[0]!.count).toBe(1);
      const [news] = await f.db
        .select()
        .from(notifications)
        .where(eq(notifications.refId, launched.runId));
      expect(news?.payload).toMatchObject({ trip: 'mining_recalled', craft: 1 });
    });

    it('cannot be recalled at the target instant, even if its worker is late', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const launched = await launchMining(f.db, mine, waitForRock().index, 1, f.clock);
      f.clock.set(launched.arriveAt);

      await expect(recallMining(
        f.db,
        launched.runId,
        f.clock,
        f.playerIds[0]!,
      )).rejects.toMatchObject({ code: 'MINING_ALREADY_ARRIVED', status: 409 });
    });

    it('cannot be recalled after it has mined or by another commander', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const launched = await launchMining(f.db, mine, waitForRock().index, 1, f.clock);

      await expect(recallMining(
        f.db,
        launched.runId,
        f.clock,
        f.playerIds[1]!,
      )).rejects.toMatchObject({ code: 'MINING_RUN_NOT_FOUND', status: 404 });

      f.clock.set(launched.arriveAt);
      await worker(f).tick();
      await expect(recallMining(
        f.db,
        launched.runId,
        f.clock,
        f.playerIds[0]!,
      )).rejects.toMatchObject({ code: 'MINING_ALREADY_ARRIVED', status: 409 });
    });

    it('can recall a debris run without taking wreckage or earning a short-run rest', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const field = await giveDebris(f.db, f.seasonId, other, {
        alloy: 10_000,
        crystal: 0,
        createdAt: f.clock.now(),
      });
      const launched = await launchHarvest(f.db, mine, field.id, 1, f.clock);
      f.clock.set(new Date(
        f.clock.now().getTime()
          + (launched.arriveAt.getTime() - f.clock.now().getTime()) / 2,
      ));
      const recalled = await recallMining(
        f.db,
        launched.runId,
        f.clock,
        f.playerIds[0]!,
      );

      f.clock.set(new Date(Math.max(launched.arriveAt.getTime(), recalled.homeAt.getTime())));
      await worker(f).tick();
      const [wreck] = await f.db.select().from(debrisFields).where(eq(debrisFields.id, field.id));
      expect(wreck).toMatchObject({ takenAlloy: 0, takenCrystal: 0, takenDeuterium: 0 });
      expect(await prospectorsRestingUntil(f.db, mine, f.clock.now())).toBeNull();
    });
  });

  /* ── the race ─────────────────────────────────────────────── */

  describe('the race for a rock', () => {
    /**
     * SOMEBODY ELSE FINISHED THE ROCK WHILE THE DRILL WAS IN THE AIR.
     *
     * The craft was not recalled before contact and does not turn early now, so it
     * flies the whole outbound leg, finds an empty rock and
     * flies home. THE PART THAT MUST NEVER REGRESS is that it comes home at all: a
     * craft can never disappear, and this lane has no fight to lose it in.
     *
     * WHAT WAS MISSING WAS THE SENTENCE. The trip was already silent at the moment
     * it became pointless — the commander found out when the drill landed and the
     * haul row said "eli boş", by which time the whole round trip had been spent
     * waiting for news that already existed. The arrival now says so when it is
     * true, which is what makes the next launch a decision rather than a guess.
     */
    it('turns a drill for home and says so when the rock is already empty', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 2 });
      const rock = waitForRock();
      const run = await launchMining(f.db, mine, rock.index, 2, f.clock);

      // Another commander emptied it while this squadron was in the air.
      await f.db.insert(asteroidClaims).values({
        seasonId: f.seasonId,
        index: rock.index,
        oreTaken: rock.ore,
        updatedAt: f.clock.now(),
      });

      f.clock.set(run.arriveAt);
      await worker(f).tick();

      const [mid] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, run.runId));
      expect(mid!.status).toBe('returning');
      expect(mid!.homeAt).not.toBeNull();
      expect(mid!.minedAlloy + mid!.minedCrystal + mid!.minedDeuterium).toBe(0);

      const told = await f.db
        .select()
        .from(notifications)
        .where(and(
          eq(notifications.playerId, f.playerIds[0]!),
          eq(notifications.kind, 'target_gone'),
        ));
      expect(told).toHaveLength(1);
      expect(told[0]!.payload).toMatchObject({ targetKind: 'ASTEROID', craft: 2 });

      // Redelivery must not tell them twice.
      await worker(f).tick();
      expect(await f.db
        .select()
        .from(notifications)
        .where(eq(notifications.kind, 'target_gone'))).toHaveLength(1);

      // And the drills are actually standing at home again.
      f.clock.set(mid!.homeAt!);
      await worker(f).tick();
      const [home] = await f.db
        .select()
        .from(units)
        .where(and(
          eq(units.planetId, mine),
          eq(units.location, 'home'),
          eq(units.hull, 'PROSPECTOR'),
        ));
      expect(home!.count).toBe(2);
    });

    /** A rock that still has ore says nothing — the sentence is about an empty trip. */
    it('says nothing when the rock still had ore in it', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const rock = waitForRock();
      const run = await launchMining(f.db, mine, rock.index, 1, f.clock);
      f.clock.set(run.arriveAt);
      await worker(f).tick();

      expect(await f.db
        .select()
        .from(notifications)
        .where(eq(notifications.kind, 'target_gone'))).toHaveLength(0);
    });

    it('chronicles an exhausted isotope without naming who took its Deuterium', async () => {
      const rich = f.asteroids.find((rock) => rock.isotopeRich);
      expect(rich).toBeDefined();
      const minute = rich!.appearsAt + 1;
      f.clock.set(new Date(new Date('2026-01-01T00:00:00.000Z').getTime() + minute * 60_000));
      await placeAt(f.db, mine, asteroidPosition(rich!, minute));
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      await giveResearch(f.db, mine, 'ISOTOPE_SPECTROMETRY');
      await f.db.insert(asteroidClaims).values({
        seasonId: f.seasonId,
        index: rich!.index,
        oreTaken: rich!.ore - 1,
        updatedAt: f.clock.now(),
      });

      const run = await launchMining(f.db, mine, rich!.index, 1, f.clock);
      f.clock.set(run.arriveAt);
      await worker(f).tick();

      const events = await f.db
        .select()
        .from(galaxyEvents)
        .where(eq(galaxyEvents.kind, 'isotope_exhausted'));
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        subjectPlanetId: null,
        payload: {},
      });
      expect(Object.keys(events[0]!.payload)).toEqual([]);
    });

    /**
     * The instant one squadron strips the rock, every other squadron still flying
     * at it makes a U-turn from its CURRENT position. It must not spend the rest
     * of the outbound leg travelling to a rendezvous that no longer exists.
     */
    it('turns every later squadron around the instant the first strips the rock', async () => {
      const rock = waitForRock();

      // Enough craft between them to strip it several times over.
      const each = Math.ceil(rock.ore / prospectorHold([], {}));
      await giveUnits(f.db, mine, { PROSPECTOR: each });
      await giveUnits(f.db, other, { PROSPECTOR: each });

      const first = await launchMining(f.db, mine, rock.index, each, f.clock);
      const second = await launchMining(f.db, other, rock.index, each, f.clock);

      const [early, late] =
        first.arriveAt <= second.arriveAt ? [first, second] : [second, first];
      expect(early.arriveAt.getTime()).toBeLessThan(late.arriveAt.getTime());

      f.clock.set(early.arriveAt);
      await worker(f).tick();

      const [claim] = await f.db.select().from(asteroidClaims);
      // However the two are ordered, the rock cannot give up more than it had.
      expect(claim!.oreTaken).toBeLessThanOrEqual(rock.ore);

      const runs = await f.db.select().from(miningRuns);
      const total = runs.reduce((s, r) => s + r.minedAlloy + r.minedCrystal, 0);
      expect(Math.round(total)).toBeLessThanOrEqual(Math.ceil(rock.ore));
      // The early one stripped it, so the late one is already flying home from
      // wherever it was at that instant — before its old contact time.
      const lateRun = runs.find((r) => r.id === late.runId)!;
      expect(lateRun.status).toBe('returning');
      expect(lateRun.arriveAt.getTime()).toBe(early.arriveAt.getTime());
      expect(lateRun.arriveAt.getTime()).toBeLessThan(late.arriveAt.getTime());
      expect(lateRun.homeAt).not.toBeNull();
      expect(lateRun.recalledAt).toBeNull();
      expect(lateRun.minedAlloy + lateRun.minedCrystal).toBe(0);

      const latePlayer = lateRun.planetId === mine ? f.playerIds[0]! : f.playerIds[1]!;
      const told = await f.db
        .select()
        .from(notifications)
        .where(and(
          eq(notifications.playerId, latePlayer),
          eq(notifications.kind, 'target_gone'),
        ));
      expect(told).toHaveLength(1);
      expect(told[0]!.refId).toBe(late.runId);

      // The obsolete arrival may still be in the queue. It is a no-op: it cannot
      // mine, turn again or send a duplicate warning.
      f.clock.set(late.arriveAt);
      await worker(f).tick();
      expect(await f.db
        .select()
        .from(notifications)
        .where(and(
          eq(notifications.playerId, latePlayer),
          eq(notifications.kind, 'target_gone'),
        ))).toHaveLength(1);

      f.clock.set(lateRun.homeAt!);
      await worker(f).tick();
      const [home] = await f.db
        .select()
        .from(units)
        .where(and(
          eq(units.planetId, lateRun.planetId),
          eq(units.location, 'home'),
          eq(units.hull, 'PROSPECTOR'),
        ));
      expect(home!.count).toBe(each);
    });

    it('allows a second independent run at a rock already being worked', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 4 });
      const rock = waitForRock();

      await launchMining(f.db, mine, rock.index, 2, f.clock);
      await expect(launchMining(f.db, mine, rock.index, 2, f.clock)).resolves.toMatchObject({
        craft: 2,
      });
    });

    it('refuses a rock that has already been stripped', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const rock = waitForRock();

      await f.db.insert(asteroidClaims).values({
        seasonId: f.seasonId,
        index: rock.index,
        oreTaken: rock.ore,
        updatedAt: f.clock.now(),
      });

      await expect(launchMining(f.db, mine, rock.index, 1, f.clock)).rejects.toMatchObject({
        code: 'ASTEROID_EMPTY',
      });
    });
  });

  /* ── what the field looks like ────────────────────────────── */

  describe('the visible field', () => {
    it('shows only rocks that can already be mined', async () => {
      waitForRock();
      const field = await visibleAsteroids(f.db, f.seasonId, f.clock.now());
      expect(field.length).toBeGreaterThan(0);

      const minutes =
        (f.clock.now().getTime() - new Date('2026-01-01T00:00:00.000Z').getTime()) / 60_000;
      for (const a of field) {
        expect(a.active).toBe(true);
        expect(a.appearsAt).toBeLessThanOrEqual(minutes);
        expect(a.expiresAt).toBeGreaterThan(minutes);
        expect(a.oreRemaining).toBeGreaterThan(0);
      }
    });

    it('drops a rock from the field once it has been stripped', async () => {
      const rock = waitForRock();
      await f.db.insert(asteroidClaims).values({
        seasonId: f.seasonId,
        index: rock.index,
        oreTaken: rock.ore,
        updatedAt: f.clock.now(),
      });

      const field = await visibleAsteroids(f.db, f.seasonId, f.clock.now());
      expect(field.some((a) => a.index === rock.index)).toBe(false);
    });

    it('carries ore sized by level, and a level in range', async () => {
      waitForRock();
      const field = await visibleAsteroids(f.db, f.seasonId, f.clock.now());
      for (const a of field) {
        expect(a.level).toBeGreaterThanOrEqual(1);
        expect(a.level).toBeLessThanOrEqual(5);
        expect(a.ore).toBeGreaterThan(0);
        expect(a.ore).toBeLessThanOrEqual(GALAXY.asteroidOreByLevel[a.level]!);
      }
    });
  });

  it('rockNow agrees with the generated field', () => {
    waitForRock();
    expect(rockNow().index).toBeGreaterThanOrEqual(0);
  });

  /**
   * THE TRIP HOME IS SLOWER THAN THE TRIP OUT. D117.
   *
   * A laden craft keeps `PROSPECTOR.returnSpeedFactor` of its outbound speed, and
   * `resolveMiningArrival` is the only line that decides it. Everything else reads
   * the `homeAt` it writes — the owner's craft interpolates to it, the public
   * contact is built from it, the countdown comes off it, and the return event is
   * scheduled at it — so asserting on the stored instant is asserting on all of
   * them at once.
   *
   * D121 removed fixed overhead. Empty craft retain normal speed; any positive
   * haul pays the slowdown (owner correction, 2026-09-13).
   */
  /**
   * A RUN WHOSE LAUNCH WORLD FELL TO NOBODY. Owner report, 2026-09-24: "Sadakat düştükten
   * sonra koloni nötr olunca kazıcılar ne oluyor? Bir kullanıcıda 6 tane birikmiş."
   *
   * The return landed the craft on the launch world with `setUnits`, which reads the
   * owner off the world — and a seceded world has none, so the landing threw, the
   * transaction rolled back and the run stayed `returning` for ever. The recovery path
   * (`abandonMiningRun`) made the same call and failed the same way. Secession's own rule
   * is that a fleet in the air still belongs to its commander and lands somewhere that
   * is still theirs; the drills are no exception. (A world TAKEN by a commander keeps its
   * drills — "belongs to the current controller when its launch world changes hands".)
   */
  describe('a run whose launch world seceded', () => {
    let colony: string;
    let capital: string;

    beforeEach(async () => {
      capital = mine;
      colony = f.planetIds[2]!;
      await f.db.update(planets).set({ kind: 'COLONY', controllerPlayerId: f.playerIds[0]! })
        .where(eq(planets.id, colony));
      await setLevel(f.db, colony, 'SHIPYARD', 4);
      await placeAt(f.db, colony, { x: 10 });
      await giveUnits(f.db, colony, { PROSPECTOR: 1 });
    });

    const secede = () => f.db.transaction((tx) => secedeColony(tx, colony, f.clock.now(), randomUUID()));

    const prospectorsAt = async (planetId: string): Promise<number> => {
      const [row] = await f.db.select().from(units).where(and(
        eq(units.planetId, planetId), eq(units.hull, 'PROSPECTOR'), eq(units.location, 'home'),
      ));
      return row?.count ?? 0;
    };

    it('lands its craft and its ore at the commander’s capital, and closes', async () => {
      const launched = await launchMining(f.db, colony, waitForRock().index, 1, f.clock);
      await secede();
      f.clock.set(launched.arriveAt);
      await worker(f).tick();
      const [mid] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, launched.runId));
      expect(mid!.status).toBe('returning');
      const [before] = await f.db.select().from(planets).where(eq(planets.id, capital));

      f.clock.set(mid!.homeAt!);
      await worker(f).tick();

      const [run] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, launched.runId));
      expect(run!.status).toBe('done');
      expect(await prospectorsAt(capital)).toBe(1);
      expect(await prospectorsAt(colony)).toBe(0);
      const inFlight = await f.db.select().from(units).where(eq(units.location, `mine:${launched.runId}`));
      expect(inFlight).toEqual([]);
      const [after] = await f.db.select().from(planets).where(eq(planets.id, capital));
      expect(after!.bufferAlloy + after!.bufferCrystal).toBeGreaterThan(before!.bufferAlloy + before!.bufferCrystal);
      const [told] = await f.db.select().from(notifications).where(and(
        eq(notifications.refId, launched.runId), eq(notifications.kind, 'fleet_returned'),
      ));
      expect(told?.playerId).toBe(f.playerIds[0]);
    });

    it('leaves nothing for a neutral world: the caretaker is given no craft and no ore', async () => {
      const launched = await launchMining(f.db, colony, waitForRock().index, 1, f.clock);
      await secede();
      f.clock.set(launched.arriveAt);
      await worker(f).tick();
      const [neutral] = await f.db.select().from(planets).where(eq(planets.id, colony));
      const [mid] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, launched.runId));
      f.clock.set(mid!.homeAt!);
      await worker(f).tick();
      const [after] = await f.db.select().from(planets).where(eq(planets.id, colony));
      expect(after!.bufferAlloy).toBe(neutral!.bufferAlloy);
      expect(after!.bufferCrystal).toBe(neutral!.bufferCrystal);
      const onNeutral = await f.db.select().from(units).where(and(eq(units.planetId, colony), eq(units.hull, 'PROSPECTOR')));
      expect(onNeutral.every((row) => row.count === 0)).toBe(true);
    });

    it('is recovered by the stranded sweep once its return event is gone — the runs already stuck in a live galaxy', async () => {
      const launched = await launchMining(f.db, colony, waitForRock().index, 1, f.clock);
      await secede();
      f.clock.set(launched.arriveAt);
      await worker(f).tick();
      const [mid] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, launched.runId));
      // What five failed attempts leave behind: the return event parked as failed.
      await f.db.update(scheduledEvents).set({ status: 'failed' }).where(and(
        eq(scheduledEvents.refId, launched.runId), eq(scheduledEvents.kind, 'mining_return'),
      ));
      f.clock.set(new Date(mid!.homeAt!.getTime() + 10 * 60_000));

      expect(await sweepStranded(f.db, f.clock)).toBe(1);
      const [run] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, launched.runId));
      expect(run!.status).toBe('done');
      expect(await prospectorsAt(capital)).toBe(1);
      expect(await f.db.select().from(units).where(eq(units.location, `mine:${launched.runId}`))).toEqual([]);
    });

    it('recovers through the failed-event path too', async () => {
      const launched = await launchMining(f.db, colony, waitForRock().index, 1, f.clock);
      await secede();
      f.clock.set(launched.arriveAt);
      await worker(f).tick();
      const [event] = await f.db.select().from(scheduledEvents).where(and(
        eq(scheduledEvents.refId, launched.runId), eq(scheduledEvents.kind, 'mining_return'),
      ));
      expect(await abandon(f.db, event!, f.clock)).toBe(true);
      expect(await prospectorsAt(capital)).toBe(1);
    });
  });

  describe('the trip home', () => {
    it('admits a laden round trip only when it fits before season end', async () => {
      await placeAt(f.db, other, { x: 1000 });
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const field = await giveDebris(f.db, f.seasonId, other, {
        alloy: 1000, crystal: 0, createdAt: f.clock.now(),
      });
      const now = f.clock.now().getTime();
      const outboundMs = travelExact(1000, prospectorSpeed([], MULTI_WORLD.rulesetVersion)) * 60_000;
      const roundTripMs = outboundMs + travelExact(1000, prospectorReturnSpeed([], true, MULTI_WORLD.rulesetVersion)) * 60_000;
      // Past outbound arrival, yet still short of the full round trip.
      const tooShort = Math.floor(roundTripMs - 1_000);
      const enough = Math.ceil(roundTripMs + 1_000);
      expect(tooShort).toBeGreaterThan(outboundMs);
      await f.db.update(seasons).set({ endsAt: new Date(now + tooShort) })
        .where(eq(seasons.id, f.seasonId));
      await expect(launchHarvest(f.db, mine, field.id, 1, f.clock))
        .rejects.toMatchObject({ code: 'SEASON_ENDS_BEFORE_RETURN' });
      expect(await f.db.select().from(miningRuns)).toEqual([]);
      await f.db.update(seasons).set({ endsAt: new Date(now + enough) })
        .where(eq(seasons.id, f.seasonId));
      const launched = await launchHarvest(f.db, mine, field.id, 1, f.clock);
      f.clock.set(launched.arriveAt);
      await worker(f).tick();
      const [back] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, launched.runId));
      expect(back!.minedAlloy).toBe(200);
      expect(back!.homeAt!.getTime() - now).toBeLessThan(enough);
      expect(back!.homeAt!.getTime() - now).toBeGreaterThan(tooShort);
    });

    it('keeps a stored legacy arrival and starts its laden return at the new speed', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const field = await giveDebris(f.db, f.seasonId, other, {
        alloy: 1000, crystal: 0, createdAt: f.clock.now(),
      });
      const launched = await launchHarvest(f.db, mine, field.id, 1, f.clock);
      const legacyArrival = new Date(f.clock.now().getTime() + travelExact(120, 618.75) * 60_000);
      await f.db.update(miningRuns).set({ arriveAt: legacyArrival })
        .where(eq(miningRuns.id, launched.runId));
      await f.db.update(scheduledEvents).set({ resolveAt: legacyArrival })
        .where(and(eq(scheduledEvents.refId, launched.runId), eq(scheduledEvents.kind, 'mining_arrival')));
      f.clock.set(new Date(legacyArrival.getTime() - 1));
      await worker(f).tick();
      const [outbound] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, launched.runId));
      expect(outbound).toMatchObject({ status: 'outbound', arriveAt: legacyArrival, homeAt: null });
      f.clock.set(legacyArrival);
      await worker(f).tick();
      const [back] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, launched.runId));
      expect(back!.minedAlloy).toBe(200);
      const expectedHome = legacyArrival.getTime() + travelExact(120, prospectorReturnSpeed([], true, MULTI_WORLD.rulesetVersion)) * 60_000;
      expect(Math.abs(back!.homeAt!.getTime() - expectedHome)).toBeLessThanOrEqual(1);
    });

    it('lands an already returning legacy craft at its persisted home instant', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const field = await giveDebris(f.db, f.seasonId, other, {
        alloy: 1000, crystal: 0, createdAt: f.clock.now(),
      });
      const launched = await launchHarvest(f.db, mine, field.id, 1, f.clock);
      f.clock.set(launched.arriveAt);
      await worker(f).tick();
      const legacyHome = new Date(launched.arriveAt.getTime() + travelExact(120, 309.375) * 60_000);
      await f.db.update(miningRuns).set({ homeAt: legacyHome })
        .where(eq(miningRuns.id, launched.runId));
      await f.db.update(scheduledEvents).set({ resolveAt: legacyHome })
        .where(and(eq(scheduledEvents.refId, launched.runId), eq(scheduledEvents.kind, 'mining_return')));
      f.clock.set(new Date(legacyHome.getTime() - 1));
      await worker(f).tick();
      const [back] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, launched.runId));
      expect(back).toMatchObject({ status: 'returning', homeAt: legacyHome, minedAlloy: 200 });
      f.clock.set(legacyHome);
      await worker(f).tick();
      const [done] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, launched.runId));
      expect(done).toMatchObject({ status: 'done', minedAlloy: 200 });
      const [craft] = await f.db.select().from(units).where(and(
        eq(units.planetId, mine), eq(units.location, 'home'), eq(units.hull, 'PROSPECTOR'),
      ));
      expect(craft!.count).toBe(1);
    });

    it.each(['alloy', 'crystal', 'deuterium'] as const)(
      'keeps a partial %s-only haul at laden speed', async (resource) => {
        await giveUnits(f.db, mine, { PROSPECTOR: 1 });
        const field = await giveDebris(f.db, f.seasonId, other, {
          alloy: 0, crystal: 0, deuterium: 0, [resource]: 10, createdAt: f.clock.now(),
        });
        const run = await launchHarvest(f.db, mine, field.id, 1, f.clock);
        f.clock.set(run.arriveAt);
        await worker(f).tick();
        const [back] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, run.runId));
        const hauled = back!.minedAlloy + back!.minedCrystal + back!.minedDeuterium;
        expect(hauled).toBeGreaterThan(0);
        expect(hauled).toBeLessThan(back!.holdEach);
        const expected = run.arriveAt.getTime()
          + travelExact(120, prospectorSpeed([], MULTI_WORLD.rulesetVersion) * PROSPECTOR.returnSpeedFactor) * 60_000;
        expect(Math.abs(back!.homeAt!.getTime() - expected)).toBeLessThanOrEqual(1);
      },
    );

    it('puts no cooldown on a real asteroid trip shorter than a minute', async () => {
      const rock = waitForRock();
      const minutes = (f.clock.now().getTime() - Date.UTC(2026, 0, 1)) / 60_000;
      await placeAt(f.db, mine, asteroidPosition(rock, minutes));
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const run = await launchMining(f.db, mine, rock.index, 1, f.clock);
      expect(run.flightMinutes).toBeLessThan(PROSPECTOR.shortTripMinutes);
      f.clock.set(run.arriveAt);
      await worker(f).tick();
      const [back] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, run.runId));
      f.clock.set(back!.homeAt!);
      await worker(f).tick();
      expect(await prospectorsRestingUntil(f.db, mine, f.clock.now())).toBeNull();
      const field = await giveDebris(f.db, f.seasonId, mine, {
        alloy: 1_000, crystal: 0, createdAt: f.clock.now(),
      });
      await expect(launchHarvest(f.db, mine, field.id, 1, f.clock)).resolves.toMatchObject({ craft: 1 });
    });

    it.each(['asteroid', 'debris'] as const)(
      'returns empty from an exhausted %s at normal speed, even after a restart',
      async (kind) => {
        await giveUnits(f.db, mine, { PROSPECTOR: 1 });
        const rock = waitForRock();
        const field = await giveDebris(f.db, f.seasonId, other, {
          alloy: 5_000, crystal: 1_200, createdAt: f.clock.now(),
        });
        const run = kind === 'asteroid'
          ? await launchMining(f.db, mine, rock.index, 1, f.clock)
          : await launchHarvest(f.db, mine, field.id, 1, f.clock);
        if (kind === 'asteroid') {
          await f.db.insert(asteroidClaims).values({
            seasonId: f.seasonId, index: rock.index, oreTaken: rock.ore, updatedAt: run.arriveAt,
          });
        } else {
          await f.db.update(debrisFields).set({ takenAlloy: 5_000, takenCrystal: 1_200 })
            .where(eq(debrisFields.id, field.id));
        }
        // Hardware installed mid-flight must still lift the empty return.
        await f.db.insert(satellites).values({ planetId: mine, slot: 0, type: 'DERRICK', level: 1 });
        f.clock.set(new Date(run.arriveAt.getTime() + 10 * 60_000));
        await worker(f).tick();
        const [back] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, run.runId));
        const [home] = await f.db.select().from(planets).where(eq(planets.id, mine));
        expect(back!.minedAlloy + back!.minedCrystal + back!.minedDeuterium).toBe(0);
        const dist = Math.hypot(back!.interceptX - home!.x, back!.interceptY - home!.y, back!.interceptZ - home!.z);
        expect(dist).toBeGreaterThan(0);
        const expected = run.arriveAt.getTime() + travelExact(dist, prospectorSpeed(['DERRICK'], MULTI_WORLD.rulesetVersion)) * 60_000;
        expect(Math.abs(back!.homeAt!.getTime() - expected)).toBeLessThanOrEqual(1);
        const [event] = await f.db.select().from(scheduledEvents).where(and(
          eq(scheduledEvents.refId, run.runId), eq(scheduledEvents.kind, 'mining_return'),
        ));
        expect(event!.resolveAt).toEqual(back!.homeAt);
        await f.db.transaction(async (tx) => resolveMiningArrival(tx, run.runId, f.clock.now()));
        const [duplicate] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, run.runId));
        expect(duplicate!.homeAt).toEqual(back!.homeAt);
        f.clock.set(back!.homeAt!);
        await worker(f).tick();
        const [done] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, run.runId));
        expect(done!.status).toBe('done');
      },
    );

    it('starts from the promised meeting instant after a delayed worker restart', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 1 });
      const rock = waitForRock();
      const run = await launchMining(f.db, mine, rock.index, 1, f.clock);

      // Simulate a process that was unavailable when the craft met the rock. The
      // queue still carries that authoritative meeting instant and must replay
      // history from it; downtime is not extra flight time for the player.
      f.clock.set(new Date(run.arriveAt.getTime() + 10 * 60_000));
      await worker(f).tick();

      const [turned] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, run.runId));
      const [home] = await f.db.select().from(planets).where(eq(planets.id, mine));
      const back = Math.hypot(
        turned!.interceptX - home!.x,
        turned!.interceptY - home!.y,
        turned!.interceptZ - home!.z,
      );
      const expectedHomeAt = run.arriveAt.getTime()
        + travelExact(back, prospectorReturnSpeed([], true, MULTI_WORLD.rulesetVersion)) * 60_000;

      expect(turned!.status).toBe('returning');
      expect(Math.abs(turned!.homeAt!.getTime() - expectedHomeAt)).toBeLessThanOrEqual(1);
    });

    it('is flown at a third of the outbound speed', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 2 });
      const rock = waitForRock();
      const run = await launchMining(f.db, mine, rock.index, 2, f.clock);

      f.clock.set(run.arriveAt);
      await worker(f).tick();

      const [turned] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, run.runId));
      expect(turned!.status).toBe('returning');

      const [home] = await f.db.select().from(planets).where(eq(planets.id, mine));
      const back = Math.hypot(
        turned!.interceptX - home!.x,
        turned!.interceptY - home!.y,
        turned!.interceptZ - home!.z,
      );
      const orbit: [] = [];
      const expected = travelExact(back, prospectorReturnSpeed(orbit, true, MULTI_WORLD.rulesetVersion));
      // Compared in MILLISECONDS with a one-millisecond tolerance, not as a
      // fractional minute: `homeAt` is a Date, so the stored instant is quantised
      // to the millisecond and no closeness in minutes is tighter than that.
      expect(
        Math.abs(turned!.homeAt!.getTime() - (run.arriveAt.getTime() + expected * 60_000)),
      ).toBeLessThanOrEqual(1);

      /*
        THE RETURN LEG SCALES BY `PROSPECTOR.returnSpeedFactor` (1 since G8, so
        outbound and laden return match for the same distance).
      */
      const actual = (turned!.homeAt!.getTime() - run.arriveAt.getTime()) / 60_000;
      const outbound = travelExact(back, prospectorSpeed(orbit, MULTI_WORLD.rulesetVersion));
      expect(actual).toBeCloseTo(outbound / PROSPECTOR.returnSpeedFactor, 4);
    });

    /**
     * A WRECK FIELD IS NOT A FASTER WAY HOME. Owner decision.
     *
     * Both kinds of run turn around through the same line in
     * `resolveMiningArrival`, so this holds without a branch — and this test is
     * what would notice if somebody added one.
     */
    it('is just as slow coming back from a wreck field', async () => {
      await giveUnits(f.db, mine, { PROSPECTOR: 2 });
      const field = await giveDebris(f.db, f.seasonId, other, {
          alloy: 5_000,
          crystal: 1_200,
          createdAt: f.clock.now(),
        });
      const run = await launchHarvest(f.db, mine, field.id, 2, f.clock);

      f.clock.set(run.arriveAt);
      await worker(f).tick();

      const [turned] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, run.runId));
      expect(turned!.status).toBe('returning');

      const [home] = await f.db.select().from(planets).where(eq(planets.id, mine));
      const back = Math.hypot(
        turned!.interceptX - home!.x,
        turned!.interceptY - home!.y,
        turned!.interceptZ - home!.z,
      );
      const orbit: [] = [];
      const expected = travelExact(back, prospectorReturnSpeed(orbit, true, MULTI_WORLD.rulesetVersion));
      expect(
        Math.abs(turned!.homeAt!.getTime() - (run.arriveAt.getTime() + expected * 60_000)),
      ).toBeLessThanOrEqual(1);
      const actual = (turned!.homeAt!.getTime() - run.arriveAt.getTime()) / 60_000;
      expect(actual).toBeCloseTo(travelExact(back, prospectorSpeed(orbit, MULTI_WORLD.rulesetVersion)) / PROSPECTOR.returnSpeedFactor, 4);
    });
  });
});
