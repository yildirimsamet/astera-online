import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CLAN } from '@astera/rules';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * THE FOUND PAGE COUNTS WHAT THE BASE REALLY HOLDS (owner 2026-12-22: the button stayed shut with every condition met).
 * Resources stand on the planet, not in the base's document, and the page read the document: always 0.
 */
describe('founding a clan from a base', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  beforeEach(async () => { t = await v2App(); });
  afterEach(async () => { await t.close(); });

  it('opens when the store holds the price, stays shut one unit short, and the founding then takes the price', async () => {
    const me = await t.commander('Kurucu');
    expect((await me.call('GET', '/api/v2/base')).statusCode).toBe(200);
    const stand = (alloy: number) => t.setHome(me, {
      doc: (d) => ({ ...d, econ: { ...d.econ, buildings: d.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: CLAN.founderKmLevel } : b)) } }),
      resources: { ALLOY: alloy, CRYSTAL: CLAN.creationCost.crystal },
    });
    const creation = async () => (await me.call('GET', '/api/clan/me')).json<{ creation: { affordable: boolean; coreLevel: number } }>().creation;

    await stand(CLAN.creationCost.alloy - 1);
    expect(await creation()).toMatchObject({ affordable: false, coreLevel: CLAN.founderKmLevel });
    await stand(CLAN.creationCost.alloy);
    expect(await creation()).toMatchObject({ affordable: true, coreLevel: CLAN.founderKmLevel });

    const founded = await t.app.inject({ method: 'POST', url: '/api/clan/create', headers: { ...me.headers, 'idempotency-key': randomUUID() },
      payload: { name: 'Kuzey Hattı', tag: 'KZY', description: '', recruiting: true } });
    expect(founded.statusCode, founded.body).toBeLessThan(300);
    expect((await t.view(me)).doc.econ.resources).toMatchObject({ ALLOY: 0, CRYSTAL: 0 });
  });
});
