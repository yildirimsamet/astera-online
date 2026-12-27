import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import i18n from '../src/i18n/index.js';
import { ArmySheet } from '../src/v2base/ArmySheet.js';
import { armyView } from '../src/v2base/armyModel.js';
import { PartDialog } from '../src/v2base/PartDialog.js';
import { ShopTile } from '../src/game-ui/index.js';
import { tileFacts } from '../src/v2base/infoModel.js';
import { SHOP_TABS } from '../src/v2base/shopModel.js';

/**
 * ONE WORD FOR ONE THING, in every language (owner 2026-12-22, D11-2, D11-3, D10-4): a part's level is written as every
 * other level, what flies is a ship, and the lessons call a base and a building what the rest of the game calls them.
 */
const T0 = Date.UTC(2026, 11, 22);
const LANGUAGES = ['tr', 'en', 'de', 'fr', 'es', 'ja'] as const;
const ABANDONED: Readonly<Record<(typeof LANGUAGES)[number], RegExp>> = {
  tr: /terk edilmiş üs/i, en: /abandoned base/i, de: /verlassenen? basis/i, fr: /base abandonnée/i, es: /base abandonada/i, ja: /放棄された基地/,
};
const OLD_NAMES = /karakol|outpost|außenposten|avant-poste|puesto neutral|前哨/i;

afterEach(async () => { cleanup(); await i18n.changeLanguage('en'); });

const workshop = (): BaseDoc => {
  const start = starterBase(T0);
  return settleDoc({ ...start, modules: { POWER_CORE: 1 }, econ: { ...start.econ,
    buildings: [...start.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 6 } : b)), { id: 'mw', type: 'MODULE_WORKSHOP' as const, level: 2 }] } }, T0);
};
const words = (value: unknown): string[] => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(words) : []);

const ONE: Record<(typeof LANGUAGES)[number], { miners: string; charges: string; capsuleSlots: string }> = {
  tr: { miners: 'kazıcı', charges: 'atış', capsuleSlots: 'kapsül' },
  en: { miners: 'miner', charges: 'shot', capsuleSlots: 'capsule' },
  de: { miners: 'Bohrer', charges: 'Schuss', capsuleSlots: 'Kapsel' },
  fr: { miners: 'foreuse', charges: 'tir', capsuleSlots: 'capsule' },
  es: { miners: 'minero', charges: 'disparo', capsuleSlots: 'cápsula' },
  ja: { miners: '採掘機', charges: '発', capsuleSlots: '枠' },
};

describe('one word for one thing', () => {
  it.each(LANGUAGES)('%s: the workshop writes a part’s level as the game writes levels', async (language) => {
    await i18n.changeLanguage(language);
    const doc = workshop();
    render(<ArmySheet view={armyView(doc, T0)} now={T0} tab="WORKSHOP" held={{ alloy: 0, crystal: 0, deuterium: 0, gem: 0 }}
      onTab={vi.fn()} onOpenTree={vi.fn()} onBuild={() => undefined} onCommand={vi.fn()} onClose={vi.fn()} />);
    // the part's card shows its level as stars (owner 2026-12-09 M5) and says it in the game's words
    expect(screen.getByRole('button', { name: new RegExp(`^${i18n.t('base2.modules.items.POWER_CORE.name')}\\. ${i18n.t('base2.army.levelShort', { level: 1 }).replace('.', '\\.')}\\.`) })).toBeInTheDocument();
    cleanup();
    render(<PartDialog module="POWER_CORE" level={1} onClose={vi.fn()} />);
    expect(screen.getByText(new RegExp(`^${i18n.t('base2.army.levelShort', { level: 2 }).replace('.', '\\.')}:`))).toBeInTheDocument();
    if (language !== 'en') expect(document.body.textContent).not.toMatch(/\bLv \d/);
  });

  it.each(LANGUAGES)('%s: the lessons attack an "abandoned base" and build the tower by its name', async (language) => {
    await i18n.changeLanguage(language);
    const lessons = i18n.t('base2.tutorial', { returnObjects: true }) as { goals?: unknown };
    expect(words(lessons).filter((line) => OLD_NAMES.test(line))).toEqual([]);
    expect(words(lessons).filter((line) => ABANDONED[language].test(line)).length).toBeGreaterThanOrEqual(2);
    const tower = i18n.t('base2.items.BASTION').toLocaleLowerCase(language);
    const says = words(lessons).map((line) => line.toLocaleLowerCase(language)).filter((line) => /basti|tabya|バスティオン|砦/.test(line));
    expect(says.length).toBeGreaterThanOrEqual(3);
    for (const line of says) expect(line).toContain(tower);
  });

  it.each(LANGUAGES)('%s: what flies is a ship, one or many', async (language) => {
    await i18n.changeLanguage(language);
    const [one, many] = [i18n.t('pendingStrip.craftCount', { count: 1 }), i18n.t('pendingStrip.craftCount', { count: 17 })];
    const ship: Readonly<Record<string, readonly [string, string]>> = {
      tr: ['1 gemi', '17 gemi'], en: ['1 ship', '17 ships'], de: ['1 Schiff', '17 Schiffe'], fr: ['1 vaisseau', '17 vaisseaux'], es: ['1 nave', '17 naves'], ja: ['1隻', '17隻'],
    };
    expect([one, many]).toEqual(ship[language]);
    expect([i18n.t('focus.contact.craftCount', { count: 1 }), i18n.t('focus.contact.craftCount', { count: 17 })]).toEqual(ship[language]);
  });

  it.each(LANGUAGES)('%s: every figure on a shop card has its name in one short word (D10-2)', async (language) => {
    await i18n.changeLanguage(language);
    for (const type of Object.values(SHOP_TABS).flat()) for (const fact of tileFacts(type, i18n.t)) {
      expect(fact.short, `${type} ${fact.label}`).toMatch(/^\S{1,9}$/);
    }
    // One of a thing is said in the singular: "1 miner", never "1 miners".
    for (const id of ['miners', 'charges', 'capsuleSlots'] as const) expect(i18n.t(`base2.info.short.${id}`, { count: 1 })).toBe(ONE[language][id]);
    expect(tileFacts('MINING_DOCK', i18n.t).find((f) => f.value === '1')?.short).toBe(ONE[language].miners);
    render(<ShopTile tile="BASTION" art="" name="B" cost="" facts={tileFacts('BASTION', i18n.t)} onPress={vi.fn()} />);
    expect(screen.getByText(i18n.t('base2.info.short.hp'))).toBeInTheDocument();
  });

  /** Measured at 350 px on 2026-12-21: longer words ran into each other (D10-4). */
  it.each(LANGUAGES)('%s: an army tab’s name has at most 12 letters', async (language) => {
    await i18n.changeLanguage(language);
    for (const tab of ['SHIPYARD', 'LAB', 'REPAIR', 'CAPSULES', 'WORKSHOP'] as const) expect(i18n.t(`base2.army.tabs.${tab}`).length, tab).toBeLessThanOrEqual(12);
  });
});
