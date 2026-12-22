import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BaseBuilding } from '@astera/rules/base2d';
import { planets, v2Bases } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * MIGRATION 0286 (owner 2026-12-22, D4-2): Shipyard levels that opened no ship are gone. Old 1, 2, 5–10 are the new 1–8;
 * what was paid for old 3, 4, 11 and 12 goes back, and a build on its way to one of them stops.
 */
const STEP = resolve('drizzle/0286_v2_shipyard_levels.sql');
const END = 1_800_000_000_000;

describe('the Shipyard level migration', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  beforeEach(async () => { t = await v2App(); });
  afterEach(async () => { await t.close(); });

  const cases = [
    { was: 1, rising: true, now: 1, still: true, back: 0 },
    { was: 2, rising: false, now: 2, still: false, back: 0 },
    { was: 2, rising: true, now: 2, still: false, back: 2_500 },
    { was: 3, rising: false, now: 2, still: false, back: 2_500 },
    { was: 3, rising: true, now: 2, still: false, back: 7_500 },
    { was: 4, rising: true, now: 2, still: true, back: 7_500 },
    { was: 5, rising: false, now: 3, still: false, back: 7_500 },
    { was: 10, rising: true, now: 8, still: false, back: 2_607_500 },
    { was: 12, rising: false, now: 8, still: false, back: 6_307_500 },
  ];

  it('moves every level, stops a build with nowhere to go, and gives back what the empty levels cost', async () => {
    const kept: { who: Awaited<ReturnType<typeof t.commander>>; crystal: number; version: number; rest: BaseBuilding[]; c: (typeof cases)[number] }[] = [];
    for (const [i, c] of cases.entries()) {
      const who = await t.commander(`Yard${String(i)}`);
      await who.call('GET', '/api/v2/base');
      const row = await t.row(who);
      const rest = row.doc.econ.buildings.filter((b) => b.type !== 'SHIPYARD');
      const yard: BaseBuilding = { id: 'sy', type: 'SHIPYARD', level: c.was, ...(c.rising ? { upgradeEndsAt: END } : {}) };
      await t.db.update(v2Bases).set({ doc: { ...row.doc, econ: { ...row.doc.econ, buildings: [rest[0]!, yard, ...rest.slice(1)] } } }).where(eq(v2Bases.accountId, row.accountId));
      const [planet] = await t.db.select().from(planets).where(eq(planets.id, row.planetId));
      kept.push({ who, crystal: planet!.crystal, version: row.version, rest, c });
    }
    const none = await t.commander('NoYard');
    await none.call('GET', '/api/v2/base');
    const before = await t.row(none);

    await t.db.transaction(async (tx) => {
      for (const step of readFileSync(STEP, 'utf8').split('--> statement-breakpoint')) await tx.execute(sql.raw(step));
    });

    for (const { who, crystal, version, rest, c } of kept) {
      const label = `${String(c.was)}${c.rising ? ' rising' : ''}`;
      const row = await t.row(who);
      const [first, yard, ...others] = row.doc.econ.buildings;
      expect(yard, label).toEqual({ id: 'sy', type: 'SHIPYARD', level: c.now, ...(c.still ? { upgradeEndsAt: END } : {}) });
      expect([first, ...others], label).toEqual(rest);
      expect(row.version, label).toBe(version + 1);
      const [planet] = await t.db.select().from(planets).where(eq(planets.id, row.planetId));
      expect(planet!.crystal - crystal, label).toBe(c.back);
    }
    expect((await t.row(none)).doc).toEqual(before.doc);
  });
});
