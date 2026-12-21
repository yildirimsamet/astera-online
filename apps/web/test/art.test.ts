import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BUILDING_IDS,
  GROUND_HULLS,
  INSTRUMENT_IDS,
  ALL_HULLS,
  RESEARCH_PROJECT_IDS,
  type BuildingId,
  type InstrumentId,
} from '@astera/rules';
import {
  BUILDING_ART,
  HULL_ART,
  LOGO,
  RESEARCH_ART,
  buildingArt,
  groundArt,
  instrumentArt,
  nextBuildingArt,
  nextGroundArt,
  nextInstrumentArt,
  artTier,
} from '../src/ui/assets.js';

/**
 * THE 2D ART, AND THE ONE FAILURE IT HAS.
 *
 * `model.test.ts` guards the models; nothing guarded the images, and they fail the
 * same way: a path is a plain string, a typo or a renamed file is a 404 the console
 * swallows, and what the player sees is an empty well next to a price. It looks
 * exactly like a thing that was never given art, which is what half of these rows
 * genuinely were until the renders arrived — so nobody would have looked twice.
 *
 * Every path this file produces is therefore resolved against `public/`, which is
 * what the browser actually fetches.
 */

// A content version (`?v=`) is the cache key, not part of the file's path.
const served = (url: string): string => resolve(process.cwd(), 'public', url.replace(/^\//, '').replace(/\?.*$/, ''));

/**
 * Every tier an uncapped ladder can be in, and levels that land in each. The three
 * renders used to change at L3 and L5 and never again on ladders that climb past
 * twenty; the owner spread them (2026-09-24): 1–8, 9–14, 15 and up.
 */
const LEVELS_PER_TIER: readonly [1 | 2 | 3, number[]][] = [
  [1, [0, 1, 8]],
  [2, [9, 14]],
  [3, [15, 40]],
];

/**
 * WHERE A LADDER'S THREE RENDERS CHANGE. Owner, 2026-09-24: "ortalama bir şekilde
 * dağıtmalıyız". A ladder with a top splits it in thirds, so the last picture is
 * reached; one without uses the owner's breakpoints.
 */
describe('the tier ladder', () => {
  it('puts an uncapped level in the tier the owner named', () => {
    for (const [tier, levels] of LEVELS_PER_TIER) {
      for (const level of levels) {
        expect(artTier(level, null), `L${String(level)} should be tier ${String(tier)}`).toBe(tier);
      }
    }
  });

  it('splits a ladder with a top into thirds, the top in the last', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((level) => artTier(level, 10))).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 3]);
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((level) => artTier(level, 8))).toEqual([1, 1, 2, 2, 2, 3, 3, 3]);
    expect(artTier(0, 10)).toBe(1);
    expect(artTier(12, 10)).toBe(3);
  });
});

describe('the building renders', () => {
  /**
   * FIVE BUILDINGS, NONE OF THEM BLANK. The Shipyard was the last `null` in this
   * table and drew a line-art mark on the busiest tab in the game.
   */
  it('give every building a picture at every tier', () => {
    for (const id of BUILDING_IDS) {
      for (const [, levels] of LEVELS_PER_TIER) {
        for (const level of levels) {
          const url = buildingArt(id, level);
          expect(url, `${id} has no render at L${String(level)}`).not.toBeNull();
          expect(existsSync(served(url ?? '')), `${id} L${String(level)} → ${String(url)}`).toBe(
            true,
          );
        }
      }
    }
    expect(Object.keys(BUILDING_ART)).toHaveLength(BUILDING_IDS.length);
  });

  /**
   * THE BUILDING, NOT WHAT IT MAKES (owner, 2026-09-24). The Refinery and the
   * Extractor wore the alloy rock and the crystal while their own three renders sat
   * in the repo; on the Production tab that put two resources where two buildings
   * should be. The Deuterium Plant has its three renders too now (carried over from
   * master's work in progress, 2026-09-25), on the same cadence as the other two.
   */
  it('draws all three producers as buildings, tier by tier', () => {
    for (const [tier, levels] of LEVELS_PER_TIER) {
      for (const level of levels) {
        expect(buildingArt('REFINERY', level)).toContain(`resources/alloy_refinery_${String(tier)}.png`);
        expect(buildingArt('EXTRACTOR', level)).toContain(`resources/crystal_extractor_${String(tier)}.png`);
        expect(buildingArt('DEUTERIUM_PLANT', level)).toContain(`resources/deuterium_refinery_${String(tier)}.webp`);
      }
    }
    expect(BUILDING_ART.REFINERY).toContain('alloy_refinery_1.png');
    expect(BUILDING_ART.EXTRACTOR).toContain('crystal_extractor_1.png');
    expect(BUILDING_ART.DEUTERIUM_PLANT).toContain('deuterium_refinery_1.webp');
  });

  it('resolves the untiered fallback table too', () => {
    for (const [id, url] of Object.entries(BUILDING_ART)) {
      expect(url, `BUILDING_ART.${id} is blank`).not.toBeNull();
      expect(existsSync(served(url ?? '')), `BUILDING_ART.${id} → ${String(url)}`).toBe(true);
    }
  });

  /**
   * A LADDER THAT LIGHTS UP. The Shipyard used to have one look, so `ItemSheet`
   * listed it as a building that never changes; it tiers now, and the sheet's
   * `TIERED_BUILDINGS` has to agree or the rung that brings new hardware arrives
   * unmarked.
   */
  it('promise the next tier only where the picture actually changes', () => {
    const uncapped: BuildingId[] = ['CORE', 'VAULT', 'SHIPYARD', 'REFINERY', 'EXTRACTOR', 'DEUTERIUM_PLANT'];
    for (const id of uncapped) {
      expect(nextBuildingArt(id, 7), `${id} L7→L8 stays inside tier 1`).toBeNull();
      expect(nextBuildingArt(id, 8), `${id} L8→L9 crosses into tier 2`).toBe(buildingArt(id, 9));
      expect(nextBuildingArt(id, 13), `${id} L13→L14 stays inside tier 2`).toBeNull();
      expect(nextBuildingArt(id, 14), `${id} L14→L15 crosses into tier 3`).toBe(buildingArt(id, 15));
      expect(nextBuildingArt(id, 20), `${id} is at its last picture`).toBeNull();
    }
    // The Hangar tops out at 10: its thirds.
    expect(nextBuildingArt('HANGAR', 2)).toBeNull();
    expect(nextBuildingArt('HANGAR', 3)).toBe(buildingArt('HANGAR', 4));
    expect(nextBuildingArt('HANGAR', 6)).toBe(buildingArt('HANGAR', 7));
    expect(nextBuildingArt('HANGAR', 9)).toBeNull();
  });
});

describe('the instrument renders', () => {
  /** The Veil was the one instrument drawn rather than rendered. It is not now. */
  it('give every instrument a picture at every tier', () => {
    for (const id of INSTRUMENT_IDS) {
      for (const [, levels] of LEVELS_PER_TIER) {
        for (const level of levels) {
          const url = instrumentArt(id, level);
          expect(url, `${id} has no render at L${String(level)}`).not.toBeNull();
          expect(existsSync(served(url ?? '')), `${id} L${String(level)} → ${String(url)}`).toBe(
            true,
          );
        }
      }
    }
  });

  it('give each instrument three distinct renders along its ladder', () => {
    for (const id of INSTRUMENT_IDS) {
      const seen = new Set(Array.from({ length: 20 }, (_, index) => instrumentArt(id, index + 1)));
      expect(seen.size, `${id} repeats a render across tiers`).toBe(3);
    }
  });

  /** Four instruments, four sets of art. A shared file is a borrow (D25). */
  it('never lends one instrument the render of another', () => {
    const owners = new Map<string, InstrumentId>();
    for (const id of INSTRUMENT_IDS) {
      for (const [, levels] of LEVELS_PER_TIER) {
        const url = instrumentArt(id, levels[0] ?? 0) ?? '';
        const other = owners.get(url);
        expect(other ?? id, `${id} and ${String(other)} share ${url}`).toBe(id);
        owners.set(url, id);
      }
    }
  });

  /** The Telescope and the Radar top out at 8 (their range tables); the Aegis and the Veil do not. */
  it('promise the next tier only where the picture actually changes', () => {
    for (const id of ['TELESCOPE', 'RADAR'] as const) {
      expect(nextInstrumentArt(id, 1)).toBeNull();
      expect(nextInstrumentArt(id, 2)).toBe(instrumentArt(id, 3));
      expect(nextInstrumentArt(id, 5)).toBe(instrumentArt(id, 6));
      expect(nextInstrumentArt(id, 7)).toBeNull();
    }
    for (const id of ['AEGIS', 'VEIL'] as const) {
      expect(nextInstrumentArt(id, 7)).toBeNull();
      expect(nextInstrumentArt(id, 8)).toBe(instrumentArt(id, 9));
      expect(nextInstrumentArt(id, 14)).toBe(instrumentArt(id, 15));
    }
  });
});

/**
 * A GROUND BATTERY IS THE ONE LADDER READ OFF A COUNT.
 *
 * The ground guns have three renders each and no level, so their tier comes from how
 * many are standing. The risk this guards is the off-by-one that would make the
 * row advertise the battery you already own as the one you are about to buy.
 */
describe('the ground gun renders', () => {
  it('gives every gun a picture at every size of battery', () => {
    for (const id of GROUND_HULLS) {
      for (const standing of [1, 2, 3, 4, 5, 12, 60]) {
        const url = groundArt(id, standing);
        expect(existsSync(served(url)), `${id} × ${String(standing)} → ${url}`).toBe(true);
      }
    }
  });

  it('climbs a tier at three guns and again at five', () => {
    for (const id of GROUND_HULLS) {
      expect(groundArt(id, 1)).toBe(groundArt(id, 2));
      expect(groundArt(id, 3)).toBe(groundArt(id, 4));
      expect(groundArt(id, 5)).toBe(groundArt(id, 30));
      expect(new Set([groundArt(id, 1), groundArt(id, 3), groundArt(id, 5)]).size).toBe(3);
    }
  });

  /** Distinct counter classes must never wear one another's art. */
  it('keeps all three gun families apart', () => {
    for (const standing of [1, 3, 5]) {
      expect(groundArt('BASTION', standing)).not.toBe(groundArt('THORN', standing));
      expect(groundArt('HARPOON', standing)).not.toBe(groundArt('THORN', standing));
      expect(groundArt('HARPOON', standing)).not.toBe(groundArt('BASTION', standing));
    }
  });

  /**
   * The anticipation hook, and the exact boundary it fires on: two guns standing
   * means the NEXT one changes the emplacement; three means it does not.
   */
  it('shows what one more gun would build, only when it would change', () => {
    for (const id of GROUND_HULLS) {
      expect(nextGroundArt(id, 0), 'an empty plate is not promised a new tier').toBeNull();
      expect(nextGroundArt(id, 1)).toBeNull();
      expect(nextGroundArt(id, 2)).toBe(groundArt(id, 3));
      expect(nextGroundArt(id, 3)).toBeNull();
      expect(nextGroundArt(id, 4)).toBe(groundArt(id, 5));
      expect(nextGroundArt(id, 5)).toBeNull();
      expect(nextGroundArt(id, 40)).toBeNull();
    }
  });
});

describe('the hull renders', () => {
  /**
   * The ground guns were the last `null`s here, on the grounds that a turret
   * drawn as a ship claims it can leave. They have turret art now, so the table is
   * total — and a caller that only knows a hull id gets the tier-1 emplacement.
   */
  it('resolve for every hull, ground guns included', () => {
    for (const id of ALL_HULLS) {
      const url = HULL_ART[id];
      expect(url, `${id} has no render`).not.toBeNull();
      expect(existsSync(served(url ?? '')), `HULL_ART.${id} → ${String(url)}`).toBe(true);
    }
  });

  it('agrees with the first tier of the battery ladder', () => {
    for (const id of GROUND_HULLS) {
      expect(HULL_ART[id]).toBe(groundArt(id, 1));
    }
  });
});

/**
 * THE RESEARCH RENDERS, WHICH THIS FILE DID NOT COVER AT ALL.
 *
 * Every other art table here is resolved against `public/` — buildings,
 * instruments, ground guns, hulls, the wordmark — and `RESEARCH_ART` was the one
 * that was not. It went unnoticed while nine of its fifteen rows BORROWED a
 * picture from a table that was covered, so a broken path was impossible by
 * construction. The moment the owner's lab renders landed, fifteen fresh
 * filenames arrived with nothing checking them, and three of them carry spellings
 * that are easy to "fix" into a 404: `bullwark`, `syntesis`, `grind`.
 *
 * A missing research render is not a crash. It is a blank frame beside a price on
 * the one screen where a player is choosing between fifteen things — which is why
 * it needs a test rather than a glance.
 */
describe('the research renders', () => {
  it('give every project a picture that exists', () => {
    for (const id of RESEARCH_PROJECT_IDS) {
      const url = RESEARCH_ART[id];
      expect(url, `${id} has no render`).toBeTruthy();
      expect(existsSync(served(url)), `RESEARCH_ART.${id} → ${url}`).toBe(true);
    }
  });

  /**
   * TWO ROWS WITH ONE PICTURE ARE TWO ROWS THE EYE CANNOT TELL APART.
   *
   * Three projects used to share the Death Star render and five more wore hull or
   * building art belonging to another screen. The protocol that wore the weapon is
   * gone (2026-10-01), and the weapon's picture now lives with the weapon.
   */
  it('give each project its own render', () => {
    const shared = new Map<string, string[]>();
    for (const id of RESEARCH_PROJECT_IDS) {
      shared.set(RESEARCH_ART[id], [...(shared.get(RESEARCH_ART[id]) ?? []), id]);
    }
    const collisions = [...shared.values()].filter((ids) => ids.length > 1);
    expect(collisions, `projects sharing one picture: ${JSON.stringify(collisions)}`)
      .toEqual([]);
  });

  /** Each research render belongs to the dedicated premium research collection. */
  it('draws every research project from the premium research collection', () => {
    for (const id of RESEARCH_PROJECT_IDS) {
      expect(RESEARCH_ART[id]).toMatch(/^\/assets\/images\/premium\/research\/[a-z0-9-]+\.webp$/u);
    }
  });
});

describe('the identity', () => {
  /**
   * The wordmark is on the first frame of every session, so a broken path here is
   * not a blank well beside a price — it is the game opening with no name on it.
   *
   * Both files are DERIVED and committed — the supplied art is a glow on a solid
   * black plate, and these are the same pixels with that plate lifted into an alpha
   * channel. Nothing regenerates them on a build, so the only thing standing
   * between a deleted file and a nameless front door is this assertion.
   */
  it('resolves both forms of the mark', () => {
    for (const [form, url] of Object.entries(LOGO)) {
      expect(existsSync(served(url)), `LOGO.${form} → ${url}`).toBe(true);
      // Production serves /assets/ as immutable for a year. New pixels need a new URL.
      const digest = createHash('sha256').update(readFileSync(served(url))).digest('hex').slice(0, 12);
      expect(url).toContain(`/logos/${digest}/`);
    }
  });

  /** The front page's square art is the app icon itself, so a new icon (owner 2026-12-09 S5) cannot leave the old one there. */
  it('shows the current app icon as the front page lockup', () => {
    expect(readFileSync(served(LOGO.lockup)).equals(readFileSync(served('/icons/icon-512.png')))).toBe(true);
  });

  /** Every icon the manifest and the document head hand to a browser. */
  it('resolves every installed icon', () => {
    for (const name of [
      'icon-192.png',
      'icon-512.png',
      'icon-512-maskable.png',
      'icon-180.png',
      'favicon-32.png',
      'favicon-64.png',
    ]) {
      expect(existsSync(served(`/icons/${name}`)), name).toBe(true);
    }
  });
});

/**
 * THE SCORE'S FILE, GUARDED THE SAME WAY EVERY OTHER ASSET IS.
 *
 * `music.ts` names a path as a plain string, and a missing or renamed file fails
 * the way every asset in this project fails: silently. There is no empty well to
 * notice here — the game simply plays in silence, which is indistinguishable from
 * a browser that refused autoplay, and that is a real state the player can be in.
 * So nothing would ever be investigated.
 *
 * The path is read out of the module rather than written down twice: a test that
 * asserts its own copy of a constant proves only that it can copy.
 */
/**
 * THE PLAYLIST IS BUILT FROM A COUNT, NOT FROM A DIRECTORY LISTING — which is the
 * right call for the runtime (no HTTP round trip to find out what music exists)
 * and exactly the thing that can silently drift. Nothing in the app would notice
 * a tenth file nobody references, or a ninth entry pointing at an upload that
 * never landed: `preload` is `none`, so the 404 only happens once that track comes
 * up, on some player's phone, eight minutes in.
 *
 * So the check runs BOTH WAYS. Every path the array names must be on disk, and
 * every mp3 on disk must be named by the array.
 */
describe('the ambient score', () => {
  it('names files that are actually served', async () => {
    const { MUSIC_TRACKS } = await import('../src/lib/music.js');
    const { BATTLE_MUSIC } = await import('../src/lib/battleMusic.js');
    expect(MUSIC_TRACKS.length).toBeGreaterThan(1);
    for (const track of [...MUSIC_TRACKS, ...Object.values(BATTLE_MUSIC)]) {
      expect(existsSync(served(track)), `${track} is not in public/`).toBe(true);
    }
  });

  it('leaves no music in public that the playlist cannot reach', async () => {
    const fs = await import('node:fs/promises');
    const { MUSIC_TRACKS } = await import('../src/lib/music.js');
    const { BATTLE_MUSIC } = await import('../src/lib/battleMusic.js');
    const root = resolve(process.cwd(), 'public/assets/musics');
    const found: string[] = [];
    const walk = async (dir: string): Promise<void> => {
      for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
        const full = `${dir}/${entry.name}`;
        if (entry.isDirectory()) await walk(full);
        else if (entry.name.endsWith('.mp3')) found.push(full);
      }
    };
    await walk(root);

    const reachable = new Set([...MUSIC_TRACKS, ...Object.values(BATTLE_MUSIC)].map((track) => served(track)));
    const orphans = found.filter((file) => !reachable.has(file));
    expect(orphans, 'shipped but never played — either wire it up or delete it')
      .toEqual([]);
  });
});
