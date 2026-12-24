import { existsSync } from 'node:fs';
import { PART_ART } from '../src/v2base/art.js';
import { SHOP_TABS } from '../src/v2base/shopModel.js';
import { describe, expect, it } from 'vitest';
import { starterBase, type BaseDoc } from '@astera/rules/base2d';
import { commandRequest } from '../src/api/v2Commands.js';
import { baseDocSchema, battleViewSchema, raidViewSchema } from '../src/api/v2Schemas.js';
import { itemArt } from '../src/v2base/art.js';
import { modelOf } from '../src/v2base/buildingModels.js';
import { KIT_MODELS } from '../src/v2base/kitModels.js';
import { base2 as de } from '../src/i18n/locales/de/base2.js';
import { base2 as en } from '../src/i18n/locales/en/base2.js';
import { base2 as es } from '../src/i18n/locales/es/base2.js';
import { base2 as fr } from '../src/i18n/locales/fr/base2.js';
import { base2 as ja } from '../src/i18n/locales/ja/base2.js';
import { base2 as tr } from '../src/i18n/locales/tr/base2.js';

/**
 * FAZ 3 — THE MODULE WORKSHOP ON THE CLIENT (docs/filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md §4.1, K7, C1).
 * It wears the Weapons Workshop's models; its orders go to /api/v2/modules/*; and the parts a battle is fought with reach
 * the client whole, or the battle the client plays would not be the battle the server scored.
 */
describe('the Module Workshop on the client', () => {
  it('sends its three orders to /api/v2/modules', () => {
    expect(commandRequest({ kind: 'START_MODULE', module: 'FRACTURE_AMP' })).toEqual({ method: 'POST', path: '/api/v2/modules/start', body: { module: 'FRACTURE_AMP' } });
    expect(commandRequest({ kind: 'FINISH_MODULE' })).toEqual({ method: 'POST', path: '/api/v2/modules/finish', body: {} });
    expect(commandRequest({ kind: 'SET_LOADOUT', ship: 'SNIPER', modules: ['POWER_CORE', 'FRACTURE_AMP'] }))
      .toEqual({ method: 'POST', path: '/api/v2/modules/loadout', body: { ship: 'SNIPER', modules: ['POWER_CORE', 'FRACTURE_AMP'] } });
  });

  it('each part has its own painted icon on disk (owner 2026-12-14)', () => {
    for (const [id, url] of Object.entries(PART_ART)) {
      expect(url, id).toMatch(/^\/assets\/v2base\/parts\/[a-z-]+\.webp$/);
      expect(existsSync(`${process.cwd()}/public${url}`), id).toBe(true);
    }
  });

  it('is sold in the shop’s Army tab, next to the Capsule Lab (Faz 4: its shelf exists now)', () => {
    expect(SHOP_TABS.ARMY).toContain('MODULE_WORKSHOP');
    expect(SHOP_TABS.ARMY.indexOf('MODULE_WORKSHOP')).toBe(SHOP_TABS.ARMY.indexOf('CAPSULE_LAB') + 1);
  });

  it('wears the Weapons Workshop’s model, one look per level (1, 2, 3), its painting and its kit model', () => {
    expect(modelOf('MODULE_WORKSHOP', 1)?.url).toBe(modelOf('WEAPONS_WORKSHOP', 1)?.url);
    expect(modelOf('MODULE_WORKSHOP', 2)?.url).toMatch(/weapons_workshop_2\.glb$/);
    expect(modelOf('MODULE_WORKSHOP', 3)?.url).toMatch(/weapons_workshop_3\.glb$/);
    expect(itemArt('MODULE_WORKSHOP')).toBe('/assets/v2base/icons/model/MODULE_WORKSHOP.webp');
    expect(KIT_MODELS.MODULE_WORKSHOP).toEqual(KIT_MODELS.WEAPONS_WORKSHOP);
  });

  it('has a name in every language', () => {
    for (const [lng, b] of Object.entries({ tr, en, de, es, fr, ja })) {
      const items: Record<string, string> = b.items;
      expect(items.MODULE_WORKSHOP, lng).toMatch(/\S/);
      expect(items.MODULE_WORKSHOP, lng).not.toBe(items.WEAPONS_WORKSHOP);
    }
  });

  it('keeps the parts the base owns, the one in work and the loadouts', () => {
    const doc: BaseDoc = { ...starterBase(0), modules: { POWER_CORE: 2 }, moduleQueue: { module: 'FRACTURE_AMP', toLevel: 1, endsAt: 9 }, loadouts: { SNIPER: ['POWER_CORE'] } };
    const parsed = baseDocSchema.parse(JSON.parse(JSON.stringify(doc)));
    expect(parsed.modules).toEqual({ POWER_CORE: 2 });
    expect(parsed.moduleQueue).toEqual({ module: 'FRACTURE_AMP', toLevel: 1, endsAt: 9 });
    expect(parsed.loadouts).toEqual({ SNIPER: ['POWER_CORE'] });
  });

  it('keeps every ship’s parts in the raider’s fleet and the defender’s garrisons, so the client fights the same battle', () => {
    const worn = { ship: 'SNIPER', level: 1, hpLost: 0, modules: [{ id: 'FRACTURE_AMP', level: 2 }] };
    const raid = raidViewSchema.parse({ ...RAID, fleet: [worn] });
    expect(raid.fleet).toEqual([worn]);
    const battle = battleViewSchema.parse({
      ...RAID, seed: 1,
      base: { layout: [], garrisons: [{ buildingId: 'h1', ships: [worn] }], loot: { perBuilding: {}, total: NONE, cap: NONE } },
    });
    expect(battle.base.garrisons[0]!.ships).toEqual([worn]);
  });
});

const NONE = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
const RAID = {
  id: 'r', role: 'ATTACKER', status: 'ACTIVE', missionId: 'm', planetId: 'p', opponent: 'Keeper',
  arrivesAt: '2026-12-14T00:00:00.000Z', orbitExpiresAt: '2026-12-14T00:10:00.000Z', busy: false, aborted: null, result: null,
};
