import { cosmeticsInCategory, isRetiredCosmetic, type CosmeticCategory, type CosmeticDefinition, type CosmeticId } from '@astera/rules';

/** How much of the window a look takes: six columns wide. */
export type TileSize = 'wide' | 'big' | 'side' | 'half' | 'third';

/** What a store shelf holds: nothing off sale, except to a commander who has it (owner 2026-12-19). What comes with the game stands last. */
export const shopShelf = (category: CosmeticCategory, owned: readonly string[]): readonly CosmeticDefinition[] =>
  cosmeticsInCategory(category).filter((item) => owned.includes(item.id) || !isRetiredCosmetic(item.id)).sort((a, b) => Number(a.free) - Number(b.free));

/** How a room lays its shelf: a full row each, never one look alone on the last. */
export const roomTile = (category: CosmeticCategory, index: number, count: number): TileSize =>
  category === 'ENGINE' ? (index === 0 && count % 2 === 1 ? 'wide' : 'half') : index < ((3 - (count % 3)) % 3) * 2 ? 'half' : 'third';

/** The looks the shop puts first, the most striking of each kind; a look already owned gives its place to the next. */
const HEADLINERS: readonly CosmeticId[] = ['planet-horizon', 'ring-dragon', 'ship-red-dragon', 'planet-sovereign', 'ring-arcadia', 'ship-skull', 'ring-inferno', 'engine-tempest', 'planet-lava', 'flag-oni', 'probe-ufo', 'ring-aurora', 'planet-ice', 'flag-kraken', 'engine-titan'];
const HEADLINE_COUNT = 5;

export const headliners = (owned: readonly string[]): readonly CosmeticId[] =>
  HEADLINERS.filter((id) => !owned.includes(id)).slice(0, HEADLINE_COUNT);

/** Each kind's own arrangement in the window, and the looks that fill it first. */
const WINDOW: readonly { category: CosmeticCategory; sizes: readonly TileSize[]; first: readonly CosmeticId[] }[] = [
  { category: 'PLANET', sizes: ['big', 'side', 'side', 'third', 'third', 'third'], first: ['planet-prism', 'planet-helios', 'planet-voideye', 'planet-tempest', 'planet-ice', 'planet-toxic', 'planet-turkey', 'planet-japan'] },
  { category: 'RING', sizes: ['wide', 'third', 'third', 'third'], first: ['ring-chronos', 'ring-whales', 'ring-blades', 'ring-sakura', 'ring-aurora', 'ring-nebula', 'ring-saturn', 'ring-singularity'] },
  { category: 'SHIP', sizes: ['half', 'half'], first: ['ship-red-dragon', 'ship-skull'] },
  { category: 'PROBE', sizes: ['wide'], first: [] },
  { category: 'ENGINE', sizes: ['wide', 'half', 'half'], first: ['engine-titan', 'engine-singularity', 'engine-aurora'] },
  { category: 'FLAG', sizes: ['big', 'side', 'side', 'third', 'third', 'third'], first: ['flag-kraken', 'flag-phoenix', 'flag-sovereign', 'flag-reaper', 'flag-valkyrie', 'flag-tiger'] },
];

export interface WindowShelf {
  category: CosmeticCategory;
  total: number;
  tiles: readonly { id: CosmeticId; size: TileSize }[];
}

/** The shelves of the window: what can still be bought stands before what is owned. */
export const shopWindow = (owned: readonly string[]): readonly WindowShelf[] => WINDOW.map(({ category, sizes, first }) => {
  const shelf = shopShelf(category, owned).filter((item) => !item.free).map((item) => item.id);
  const ranked = [...first.filter((id) => shelf.includes(id)), ...shelf.filter((id) => !first.includes(id))];
  const order = [...ranked.filter((id) => !owned.includes(id)), ...ranked.filter((id) => owned.includes(id))];
  return { category, total: shopShelf(category, owned).length, tiles: sizes.flatMap((size, i) => { const id = order[i]; return id ? [{ id, size }] : []; }) };
});
