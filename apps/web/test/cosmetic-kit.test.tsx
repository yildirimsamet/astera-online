import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../src/i18n/index.js';
import { CosmeticCategories } from '../src/screens/CosmeticCategories.js';
import { CosmeticCollection } from '../src/screens/CosmeticCollection.js';
import { SkinShopContent } from '../src/screens/SkinsScreen.js';
import { CosmeticNavigation } from '../src/screens/CosmeticNavigation.js';
import { skins as tr } from '../src/i18n/locales/tr/skins.js';
import { skins as en } from '../src/i18n/locales/en/skins.js';
import { skins as de } from '../src/i18n/locales/de/skins.js';
import { skins as es } from '../src/i18n/locales/es/skins.js';
import { skins as fr } from '../src/i18n/locales/fr/skins.js';
import { skins as ja } from '../src/i18n/locales/ja/skins.js';

vi.mock('../src/screens/CosmeticPreview.js', () => ({ CosmeticPreview: ({ id }: { id: string }) => <div data-testid="cosmetic-preview">{id}</div> }));
const { heard, buzz } = vi.hoisted(() => ({ heard: vi.fn(), buzz: vi.fn() }));
vi.mock('../src/lib/sound.js', async (actual) => ({ ...await actual<Record<string, unknown>>(), playSound: heard }));
vi.mock('../src/lib/haptics.js', async (actual) => ({ ...await actual<Record<string, unknown>>(), haptic: buzz }));

beforeEach(async () => { heard.mockClear(); buzz.mockClear(); await i18n.changeLanguage('en'); });

const V2_LOOK = /(^|\s)(text|bg|border|font|from|via|to)-v2-|rounded-control|(^|\s)text-(micro|body|caption|figure|dim)(\s|$)|cosmetic-stage-glow|cosmetic-collection|cosmetic-navigation/;
const oldPaint = (root: Element): string[] =>
  [root, ...root.querySelectorAll('[class]')].map((el) => el.getAttribute('class') ?? '').filter((name) => V2_LOOK.test(name));

const wardrobe = (over: Partial<Parameters<typeof CosmeticCollection>[0]> = {}) => {
  const onEquip = vi.fn();
  const view = render(<CosmeticCollection category="RING" owned={['ring-aurora']} equipment={{}} onOpenShop={vi.fn()} onEquip={onEquip} {...over} />);
  return { onEquip, view };
};
const shop = (over: Partial<Parameters<typeof SkinShopContent>[0]> = {}) => {
  const onOpenInventory = vi.fn();
  const view = render(<SkinShopContent collection={{ ownedSkinIds: [], ownedCosmeticIds: [], planets: [] }} commander="Samet" onOpenInventory={onOpenInventory} initialId="ring-aurora" {...over} />);
  return { onOpenInventory, view };
};

/**
 * C37 (2026-11-16): THE COSMETIC SHELVES ON THE KIT. The store/inventory switch is the kit's tabs,
 * each category a plate with its own painting and count, every product a kit card that answers
 * the thumb, the stage a lit plate, and putting a look on is the kit's one lit press. What is
 * sold, owned, worn and who may wear a clan standard are unchanged.
 */
describe('the cosmetic shelves on the kit', () => {
  /** G-12 (visual audit 2026-12-22): one row of tabs for the shop's three rooms, not two rows. */
  it('the looks, the gems and the inventory are one row of tabs', () => {
    const onGems = vi.fn();
    render(<CosmeticNavigation active="shop" onShop={vi.fn()} onGems={onGems} onInventory={vi.fn()} />);
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([i18n.t('skins.looksTab'), i18n.t('skins.gemsTab'), i18n.t('menu.skinsInventoryLabel')]);
    fireEvent.click(screen.getByRole('tab', { name: i18n.t('skins.gemsTab') }));
    expect(onGems).toHaveBeenCalledTimes(1);
  });

  it('switches between the store and the inventory on the kit tabs', () => {
    const onInventory = vi.fn();
    render(<CosmeticNavigation active="shop" onShop={vi.fn()} onInventory={onInventory} />);
    const inventory = screen.getByRole('tab', { name: i18n.t('menu.skinsInventoryLabel') });
    expect(inventory).toHaveClass('gk-tab');
    expect(screen.getByRole('tab', { name: i18n.t('menu.skinsShopLabel') })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(inventory);
    expect(onInventory).toHaveBeenCalledTimes(1);
    expect(heard).toHaveBeenCalledWith('tab');
  });

  /** Owner 2026-12-24: the strip of chips ran off the phone's edge; every kind stands in one rail now. */
  it('draws each category as a painting with its name that answers the thumb', () => {
    const onChange = vi.fn();
    render(<CosmeticCategories active="PLANET" onChange={onChange} />);
    const nav = screen.getByRole('navigation', { name: i18n.t('skins.categories') });
    expect(oldPaint(nav)).toEqual([]);
    const rings = within(nav).getByRole('button', { name: i18n.t('skins.categoryRING') });
    expect(rings).toHaveTextContent(i18n.t('skins.shortRING'));
    expect(rings.querySelector('img')).toHaveAttribute('src', expect.stringContaining('cos-ring'));
    fireEvent.pointerDown(rings);
    fireEvent.click(rings);
    expect(onChange).toHaveBeenCalledWith('RING');
    expect(heard).toHaveBeenCalledWith('tab');
    expect(within(nav).getByRole('button', { name: i18n.t('skins.categoryPLANET') })).toHaveAttribute('aria-pressed', 'true');
  });

  it('has no shop window among the inventory\'s kinds', () => {
    render(<CosmeticCategories active="RING" onChange={vi.fn()} owned={['ring-aurora']} />);
    expect(screen.queryByRole('button', { name: i18n.t('skins.showcase') })).toBeNull();
    expect(screen.getByRole('button', { name: i18n.t('skins.categoryRING') })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows a product on a lit stage with kit cards and no old paint', () => {
    const { view } = shop();
    const shelf = view.container.querySelector('.gk-shop');
    if (!shelf) throw new Error('the shelf is not on the kit');
    expect(shelf.closest('.gk')).not.toBeNull();
    expect(oldPaint(shelf)).toEqual([]);
    expect(shelf.querySelector('.gk-lookstage')).not.toBeNull();
    const helios = screen.getByRole('button', { name: /^helios/i });
    expect(helios).toHaveClass('gk-shop__card');
    fireEvent.pointerDown(helios);
    fireEvent.click(helios);
    expect(helios).toHaveAttribute('aria-pressed', 'true');
    expect(heard).toHaveBeenCalledWith('tap');
    expect(screen.getByTestId('cosmetic-preview')).toHaveTextContent('ring-helios');
  });

  it('puts a look on with the one lit press, and says when it is already worn', () => {
    const { onEquip } = wardrobe();
    const equip = screen.getByRole('button', { name: i18n.t('skins.equip') });
    expect(equip).toHaveClass('gk-btn', 'gk-btn--action');
    fireEvent.click(equip);
    expect(onEquip).toHaveBeenCalledWith('RING', 'ring-aurora');
    expect(screen.getByRole('button', { name: i18n.t('skins.restoreDefault') })).toBeDisabled();
  });

  it('is heard and felt when the look lands on the one being looked at', () => {
    const { view } = wardrobe();
    expect(heard).not.toHaveBeenCalledWith('confirm');
    view.rerender(<CosmeticCollection category="RING" owned={['ring-aurora']} equipment={{ RING: 'ring-aurora' }} onOpenShop={vi.fn()} onEquip={vi.fn()} />);
    expect(heard).toHaveBeenCalledWith('confirm');
    expect(buzz).toHaveBeenCalledWith('commit');
  });

  it('takes a worn look off with the steel press', () => {
    const { onEquip } = wardrobe({ equipment: { RING: 'ring-aurora' } });
    expect(screen.getByRole('button', { name: i18n.t('skins.equipped') })).toBeDisabled();
    const restore = screen.getByRole('button', { name: i18n.t('skins.restoreDefault') });
    expect(restore).toHaveClass('gk-btn');
    expect(restore).not.toHaveClass('gk-btn--action');
    fireEvent.click(restore);
    expect(onEquip).toHaveBeenCalledWith('RING', null);
  });

  it('tells a commander who does not lead a clan why a standard cannot be worn, and a refusal on a banner', () => {
    wardrobe({ category: 'FLAG', owned: [], canEquipFlag: false, error: 'Refused' });
    expect(screen.getByText(i18n.t('skins.flagLeaderOnly')).closest('.gk-note')).not.toBeNull();
    expect(screen.getByRole('alert')).toHaveClass('gk-banner', 'gk-banner--warn');
  });

  it('sends an owned product in the store to the inventory on a kit press', () => {
    const { onOpenInventory } = shop({ collection: { ownedSkinIds: [], ownedCosmeticIds: ['ring-aurora'], planets: [] } });
    const go = screen.getByRole('button', { name: i18n.t('menu.skinsInventoryLabel') });
    expect(go).toHaveClass('gk-btn--self');
    fireEvent.click(go);
    expect(onOpenInventory).toHaveBeenCalledTimes(1);
  });

  it('keeps every word of the try-on strip\'s compare press short enough for its half of a phone (G6 close, 2026-11-16)', () => {
    for (const [lng, copy] of Object.entries({ tr, en, de, es, fr, ja })) {
      const words = copy.trialCompare.split(/\s+/);
      expect(words.filter((word) => word.length > 12), lng).toEqual([]);
    }
  });
});

/** Owner 2026-12-19: the Scorpion, Whale and Stingray are off sale; the Dragon stays. Owners keep theirs. */
describe('retired ship looks in the store', () => {
  const ships = (...owned: ('ship-shark')[]) => {
    shop({ initialId: 'ship-red-dragon', collection: { ownedSkinIds: [], ownedCosmeticIds: owned, planets: [] } });
    return document.querySelector('.gk-shop')?.textContent ?? '';
  };
  it('shows only the Dragon in the ship room to a commander who owns none', () => {
    const names = ships();
    expect(names).toContain('Dragon');
    for (const gone of ['Scorpion', 'Whale', 'Stingray']) expect(names).not.toContain(gone);
  });

  it('still shows a retired look its owner bought', () => {
    const names = ships('ship-shark');
    expect(names).toContain('Whale');
    expect(names).not.toContain('Scorpion');
  });
});
