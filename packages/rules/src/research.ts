import { profileResearch } from './economy-profile.js';
import { researchMinutes } from './economy.js';
import { MOON } from './moon.js';
import { ANTI_STRATEGIC, DEATH_STAR, DEUTERIUM, RESEARCH_TECH, SEASON } from './constants.js';
import { ECONOMY_TEMPO, scalePrice } from './tempo.js';
import { cargoMult, hullTech, prospectorHoldMult, radiationDamageMult, repairPct, robotSpeedMult, shipShieldMult, yardSpeedMult } from './tech.js';
import { RESEARCH_PROJECT_IDS, type ResearchProjectId, type Resources } from './types.js';

export interface ResearchProject {
  id: ResearchProjectId;
  /**
   * ONE FOR A PERMISSION, MORE FOR A LADDER. T7.
   *
   * The four seasonal projects are permissions — you hold Dense Fuel Cells or you
   * do not, and a second purchase would buy nothing. What comes after them are
   * multipliers, and those have levels. The model carries the ceiling now so that
   * adding a ladder is a table entry rather than a schema migration.
   */
  maxLevel: number;
  /**
   * What it costs to REACH `level`, one-based: level 1 is what an unowned project
   * costs. A function rather than a figure so a ladder can price its own rungs
   * without a second table for prices, and `flat` keeps a permission honest — it
   * quotes the same number at every level it has, which is one.
   */
  costAt: (level: number) => Resources;
  availableAtMinutes: number;
  prerequisite: ResearchProjectId | null;
  /**
   * THE RUNG OF THE PREREQUISITE THIS PROJECT NEEDS. Absent means any rung at all, which
   * is what every project before Industrial asked for. Read only through
   * `researchPrerequisiteMet`, so the server, the simulator and the screen agree.
   */
  prerequisiteLevel?: number;
  requiredCore?: number;
  /**
   * AN OWNER-SET PRICE AND TIME (Ay V28). The project costs exactly `costAt` — no economy profile, no crystal
   * discount — and takes exactly this long whatever the Core's construction speed. Read through
   * `researchOrderMinutes`, so the server, the simulator and the screen agree.
   */
  fixedMinutes?: number;
}

/** Whether `levelOf` (held, or held-plus-queued) clears this project's prerequisite. */
export const researchPrerequisiteMet = (
  project: Pick<ResearchProject, 'prerequisite' | 'prerequisiteLevel'>,
  levelOf: (id: ResearchProjectId) => number,
): boolean => project.prerequisite === null
  || levelOf(project.prerequisite) >= (project.prerequisiteLevel ?? 1);

/*
  THE THREE EFFECTS THAT ARE NOT IN `tech.ts`, HOISTED ABOVE THEIR READER.

  They belong beside the project rather than with the multipliers — one limits a
  building, two count assets on a pad — and all are read by the ceiling walk
  below, which runs at module evaluation. A `const` arrow declared after it is in
  the temporal dead zone at exactly that moment, so the order here is load-bearing
  rather than tidy.
*/
/**
 * HOW MANY DEATH STARS ONE WORLD MAY HOLD AT ONCE, from the Stockpile rung. Owner, 2026-10-01.
 *
 * One by default, two with the research. Each weapon is still built and paid for
 * separately, one after the other.
 */
export const strategicStockpile = (stockpileLevel: number): number =>
  stockpileLevel >= 1 ? DEATH_STAR.perWorld.researched : DEATH_STAR.perWorld.base;

/**
 * HOW MANY INTERCEPTION CHARGES ONE WORLD MAY HOLD, from the Grid rung. Owner, 2026-10-01.
 *
 * Two by default, then four and six across two Grid levels. The effect clamps so
 * research-ceiling discovery offers exactly the two useful levels.
 */
export const interceptorCapacity = (gridLevel: number): number =>
  Math.min(ANTI_STRATEGIC.charges.researched,
    ANTI_STRATEGIC.charges.base + Math.max(0, Math.floor(gridLevel)) * ANTI_STRATEGIC.charges.perLevel);

/**
 * THE HIGHEST DEUTERIUM PLANT A COMMANDER MAY STAND, from their research rung.
 *
 * Lives beside the project rather than in `economy.ts` because it is a property of
 * the RESEARCH: the plant is the thing being limited, and the limit is the rung.
 *
 * CLAMPED AT THE LADDER'S OWN TOP, and it was not — T12 found it. `costAt` stopped
 * charging at rung five while this went on granting three more plant levels
 * forever, which is D36's bug written the other way round: an effect that outruns
 * the price it is sold at. Nothing could reach rung six through the queue, so it
 * never paid out — but the ceiling walk in `RESEARCH_MAX_LEVEL` reads this
 * function to decide where the ladder ENDS, and an unclamped effect told it the
 * ladder was thirty-two rungs long.
 */
export const plantCeiling = (researchLevel: number): number =>
  Math.max(0, Math.min(RESEARCH_TECH.economyMaxLevel, Math.floor(researchLevel)))
    * DEUTERIUM.plantLevelsPerResearch;

/**
 * WHAT ONE RUNG OF A PROJECT BUYS, AS A SINGLE NUMBER. T12.
 *
 * Every project has an effect and every effect already lives in exactly one
 * exported function. This is the index of them, and it exists so the CEILING can
 * be found rather than typed — see `RESEARCH_MAX_LEVEL` below for why that
 * distinction has already cost this code base a wrong number on screen.
 *
 * A PERMISSION IS NOT A SPECIAL CASE HERE. It reports 1 when held and 0 when not,
 * which is exactly what "held or not held" means as a number, and it is what makes
 * a permission fall out of the same walk as a five-rung ladder instead of needing
 * a flag that says which kind it is.
 *
 * Fleet-system projects report through one representative Fleet V2 hull. The
 * Engineering permission reports its useful rung directly because it changes a
 * build gate rather than a combat statistic.
 */
export function researchEffectAt(id: ResearchProjectId, level: number): number {
  const rung = Math.max(0, Math.floor(level));
  switch (id) {
    case 'DEUTERIUM_SYNTHESIS':
      return plantCeiling(rung);
    case 'YARD_AUTOMATION':
      return yardSpeedMult({ YARD_AUTOMATION: rung });
    case 'AI_ROBOTS':
      return robotSpeedMult({ AI_ROBOTS: rung });
    case 'PROSPECTOR_HOLDS':
      return prospectorHoldMult({ PROSPECTOR_HOLDS: rung });
    case 'CARGO_HOLDS':
      return cargoMult({ CARGO_HOLDS: rung });
    case 'STARSHIP_ENGINEERING':
      return Math.min(RESEARCH_TECH.engineeringMaxLevel, rung);
    case 'SHIP_POWER':
      return hullTech({ SHIP_POWER: rung }, 'DART').atk;
    case 'SHIP_ARMOR':
      return hullTech({ SHIP_ARMOR: rung }, 'DART').hp;
    case 'SHIP_SHIELDS':
      return shipShieldMult({ SHIP_SHIELDS: rung });
    case 'SHIP_PROPULSION':
      return hullTech({ SHIP_PROPULSION: rung }, 'DART').speed;
    case 'EMPLACEMENT_DOCTRINE':
      return hullTech({ EMPLACEMENT_DOCTRINE: rung }, 'BASTION').atk;
    case 'STRATEGIC_STOCKPILE':
      return strategicStockpile(rung);
    case 'INTERCEPTION_GRID':
      return interceptorCapacity(rung);
    case 'INDUSTRIAL':
      return repairPct({ INDUSTRIAL: rung });
    case 'RADIATION_SHIELDING':
      return radiationDamageMult({ RADIATION_SHIELDING: rung });
    /*
      THE PERMISSIONS. Each opens a door and opening it twice opens nothing: the
      isotope reveals the rocks, dense cells and gravitic charges each unlock a hull.
    */
    case 'ISOTOPE_SPECTROMETRY':
    case 'DENSE_FUEL_CELLS':
    case 'GRAVITIC_CHARGES':
    case 'LUNAR_CAPTURE':
      return rung > 0 ? 1 : 0;
  }
}

/**
 * Far above any ceiling the game has. Every effect above clamps its own rung, so
 * the walk below is looking for where the number stops moving, and this only has
 * to be past that point.
 */
const CEILING_SEARCH = 32;

/**
 * WHERE EACH PROJECT STOPS SELLING ANYTHING. T12, and it is D36's rule again.
 *
 * D36 recorded what a typed ceiling costs: the Telescope's range table ended at L5
 * while the interface went on offering L6 and CHARGING for it, reporting
 * "500 -> 500" as it took the money. `INSTRUMENT_MAX_LEVEL` fixed that by reading
 * the table's length instead of restating it, and this is the same fix for
 * research — with the one difference that an instrument's effect is a lookup table
 * whose length IS the answer, while a research effect is a function. So the
 * ceiling is WALKED: the last rung that changes the number is the last rung worth
 * selling.
 *
 * Every project reads its `maxLevel` from here, so the cost ladder and the effect
 * cannot part company — extend one without the other and `test/research-ceiling`
 * goes red rather than the screen quoting a price for nothing.
 */
export const RESEARCH_MAX_LEVEL: Readonly<Record<ResearchProjectId, number>> =
  Object.fromEntries(RESEARCH_PROJECT_IDS.map((id) => {
    let top = 1;
    for (let level = 1; level <= CEILING_SEARCH; level++) {
      if (researchEffectAt(id, level) !== researchEffectAt(id, level - 1)) top = level;
    }
    return [id, top];
  })) as Record<ResearchProjectId, number>;

/** Whether this project has nothing left to sell at `level`. */
export const researchMaxed = (id: ResearchProjectId, level: number): boolean =>
  level >= RESEARCH_MAX_LEVEL[id];

/** The instant the war act opens, shared by every project that belongs to it. */
const RESEARCH_PROJECTS_WAR_OPENS =
  SEASON.actBoundaries.find((boundary) => boundary.id === 'war')!.share
  * SEASON.days * 24 * 60;

/** A project with one rung: the same price whatever level it is asked about. */
const flat = (cost: Resources) => (): Resources => cost;

/**
 * THE EIGHT HAND-PRICED LADDERS. D169, and the tables are the owner's own.
 *
 * These used to be two generators — `economyLadder` at 2.2x a rung and
 * `weaponLadder` at 2.0x — each then scaled by `ECONOMY_TEMPO.fixedPrice` and
 * biased toward Crystal by `researchCostMix`. Four multiplications stood between
 * the number a person chose and the number on the screen, which is fine while
 * nobody wants to choose the number on the screen. The owner does.
 *
 * SO THESE ARE THE OWNER'S OWN FIGURES. No tempo scale, no Crystal mix — both
 * would move them, and `RESEARCH_COST_MIX_EXEMPTIONS` below is what keeps the mix
 * off. `test/research-tables` holds every cell of it.
 *
 * AND NONE OF THESE CELLS REACHES A PLAYER ANY MORE. `withResearchCostMix` quotes
 * `profileResearch` for all sixteen projects; what membership of this table still
 * does is keep the Crystal bias off (`RESEARCH_COST_MIX_EXEMPTIONS`) and give
 * `priced()` a shape to clamp into. The one live multiplication on top of the
 * quote is `RESEARCH_CRYSTAL_DISCOUNT`, applied where all sixteen meet rather than
 * typed into any table, so it stays one auditable step rather than a rewrite.
 *
 * The rung count is NOT stated here. `RESEARCH_MAX_LEVEL` walks the effect to find
 * where a project stops selling anything, and `test/research-ceiling` fails if a
 * price table and its effect ever part company — which is D36's bug, and the whole
 * reason this file walks a ceiling instead of typing one.
 */
const PRICE_TABLES = {
  YARD_AUTOMATION: [
    { alloy: 1500, crystal: 850, deuterium: 0 },
    { alloy: 3500, crystal: 2000, deuterium: 0 },
    { alloy: 7500, crystal: 4000, deuterium: 0 },
    { alloy: 16_500, crystal: 9000, deuterium: 0 },
    { alloy: 30_500, crystal: 17_000, deuterium: 0 },
  ],
  PROSPECTOR_HOLDS: [
    { alloy: 1500, crystal: 1000, deuterium: 0 },
    { alloy: 3500, crystal: 2250, deuterium: 0 },
    { alloy: 6000, crystal: 3500, deuterium: 0 },
    { alloy: 10_000, crystal: 7500, deuterium: 0 },
    { alloy: 15_000, crystal: 10_000, deuterium: 0 },
  ],
  CARGO_HOLDS: [
    { alloy: 2500, crystal: 1500, deuterium: 0 },
    { alloy: 5000, crystal: 3500, deuterium: 0 },
    { alloy: 7500, crystal: 5000, deuterium: 0 },
    { alloy: 10_000, crystal: 7500, deuterium: 0 },
    { alloy: 12_500, crystal: 10_000, deuterium: 0 },
  ],
  STARSHIP_ENGINEERING: [
    { alloy: 5000, crystal: 3500, deuterium: 0 },
    { alloy: 7500, crystal: 5000, deuterium: 500 },
  ],
  SHIP_POWER: [
    { alloy: 4500, crystal: 2500, deuterium: 0 },
    { alloy: 7500, crystal: 4500, deuterium: 250 },
    { alloy: 11_500, crystal: 6500, deuterium: 500 },
    { alloy: 17_500, crystal: 10_500, deuterium: 750 },
    { alloy: 26_000, crystal: 15_500, deuterium: 1000 },
  ],
  SHIP_ARMOR: [
    { alloy: 4500, crystal: 2500, deuterium: 0 },
    { alloy: 7500, crystal: 4500, deuterium: 250 },
    { alloy: 11_500, crystal: 6500, deuterium: 500 },
    { alloy: 17_500, crystal: 10_500, deuterium: 750 },
    { alloy: 26_000, crystal: 15_500, deuterium: 1000 },
  ],
  /** The fourth rung is the one that doubles the fleet, so it is priced like it. */
  SHIP_PROPULSION: [
    { alloy: 4500, crystal: 2500, deuterium: 0 },
    { alloy: 7500, crystal: 4500, deuterium: 500 },
    { alloy: 11_500, crystal: 6500, deuterium: 750 },
    { alloy: 17_500, crystal: 10_500, deuterium: 1000 },
  ],
  EMPLACEMENT_DOCTRINE: [
    { alloy: 4500, crystal: 2500, deuterium: 0 },
    { alloy: 7500, crystal: 4500, deuterium: 250 },
    { alloy: 11_500, crystal: 6500, deuterium: 500 },
    { alloy: 17_500, crystal: 10_500, deuterium: 750 },
    { alloy: 26_000, crystal: 15_500, deuterium: 1000 },
  ],
  /**
   * D198, AND WHAT THIS ROW IS ACTUALLY FOR.
   *
   * Every figure in this object is superseded: `withResearchCostMix` below quotes
   * `profileResearch` for all sixteen projects, so no cell here reaches a player.
   * What membership of this table still DOES is put a project in
   * `RESEARCH_COST_MIX_EXEMPTIONS` — an authored ladder that something else then
   * biases toward Crystal is not an authored ladder — and give `priced()` a shape
   * to clamp into. The real price of this one lives in `economy-profile.ts` as
   * `{ stage: 6, hours: 3.5, growth: 1.8 }`: Yard Automation's family, a sixth
   * dearer at every rung. Shallower at the top (a quarter against three tenths)
   * and dearer anyway, because it reaches the whole surface rather than one queue
   * and a Core that lands sooner pulls everything behind it forward.
   *
   * The figures below are that ladder's own shape at 1/5 scale, so a reader who
   * does reach this row is not handed a number that contradicts the game.
   */
  AI_ROBOTS: [
    { alloy: 1843, crystal: 1417, deuterium: 0 },
    { alloy: 3317, crystal: 2551, deuterium: 0 },
    { alloy: 5970, crystal: 4592, deuterium: 0 },
    { alloy: 10_745, crystal: 8266, deuterium: 0 },
    { alloy: 19_341, crystal: 14_878, deuterium: 0 },
  ],
} as const satisfies Partial<Record<ResearchProjectId, readonly Resources[]>>;

type PricedProjectId = keyof typeof PRICE_TABLES;

/** A project whose price is a table: clamp into it, and read. Open from minute one. */
const priced = (id: PricedProjectId): ResearchProject => {
  const table = PRICE_TABLES[id];
  return {
    id,
    maxLevel: RESEARCH_MAX_LEVEL[id],
    costAt: (level: number): Resources => {
      const rung = Math.max(1, Math.min(table.length, Math.floor(level)));
      return table[rung - 1] ?? table[0];
    },
    availableAtMinutes: 0,
    prerequisite: null,
  };
};

/**
 * The eight hand-priced projects quote FINAL figures, so nothing may bias them.
 *
 * It used to name the three economy ladders alone — they kept their own
 * Alloy/Crystal split while the generated ones were pushed 25% toward Crystal.
 * D169 put every one of the eight on an authored table, and an authored table that
 * something else then multiplies is not an authored table.
 */
const RESEARCH_COST_MIX_EXEMPTIONS = new Set<ResearchProjectId>(
  Object.keys(PRICE_TABLES) as ResearchProjectId[],
);

/**
 * Bias a research price toward Crystal without changing its Deuterium component.
 * Applied after tempo scaling so the requested percentages hold for every quoted
 * rung and the public price remains an integer resource amount.
 */
export function researchCostMix(id: ResearchProjectId, cost: Resources): Resources {
  if (RESEARCH_COST_MIX_EXEMPTIONS.has(id)) return cost;
  return {
    alloy: Math.round(cost.alloy * 0.75),
    crystal: Math.round(cost.crystal * 1.25),
    deuterium: cost.deuterium,
  };
}

/**
 * A FIFTH OFF THE CRYSTAL OF EVERY RESEARCH RUNG IN THE GAME. Owner instruction,
 * 2026-09-14: *"Bütün araştırma seviyelerinin kristal maliyetini %20 azalt."*
 *
 * APPLIED WHERE ALL SIXTEEN PROJECTS MEET, which is `withResearchCostMix` below
 * and nowhere else. A project reaches its price by one of two roads — eight are
 * the authored `PRICE_TABLES` ladders and eight are generated — and both roads now
 * end at `profileResearch`. Typing a fifth off either table alone would move half
 * the research screen and leave the other half exactly where it was, which is not
 * what "all research" means.
 *
 * IT REPLACES A CONSTANT THAT HAD STOPPED BEING READ. `RESEARCH_CRYSTAL_UPLIFT`
 * stood here at 1.25 and this docblock claimed it reached every rung; the economy
 * profile cutover had quietly routed `costAt` past it some releases earlier, so
 * the game's actual prices had not carried the uplift for as long as the comment
 * had claimed they did. A named constant that multiplies nothing is worse than no
 * constant, because it is the first thing a later tuning pass reaches for. This
 * one is wired into the quote, and `balance-tempo-2026-09-14.test.ts` compares the
 * quote against `profileResearch` so it cannot come loose again.
 *
 * ALLOY AND DEUTERIUM DO NOT MOVE. The change is one column wide. Prerequisites,
 * effects, ceilings and unlock times are untouched — but TIMERS are not, and that
 * is deliberate: `researchMinutes` is priced off the total bill, so a cheaper rung
 * is also a quicker one. See `docs/balance-tempo-change-plan-2026-09-14.md` §3.
 */
export const RESEARCH_CRYSTAL_DISCOUNT = 0.80;

/** Every project's authored price, so the tests can hold both halves. */
const BASE_COST = new Map<ResearchProjectId, (level: number) => Resources>();

/**
 * What a rung cost on its authored ladder, before the economy profile took over.
 *
 * Exported for `research-tables.test.ts`, which asserts relationships as RATIOS
 * against this rather than as a list of new numbers — so the assertion keeps
 * meaning the same thing the next time a rung is re-priced.
 */
export const researchBaseCostAt = (id: ResearchProjectId, level: number): Resources => {
  const base = BASE_COST.get(id);
  if (!base) throw new Error(`No base price for ${id}`);
  return base(level);
};

const withResearchCostMix = (
  projects: Record<ResearchProjectId, ResearchProject>,
): Record<ResearchProjectId, ResearchProject> => {
  for (const id of RESEARCH_PROJECT_IDS) {
    const project = projects[id];
    const baseCostAt = project.costAt;
    if (project.fixedMinutes !== undefined) {
      BASE_COST.set(id, baseCostAt);
      continue;
    }
    const priced = (level: number) => researchCostMix(id, baseCostAt(level));
    BASE_COST.set(id, priced);
    projects[id] = {
      ...project,
      costAt: (level: number) => {
        const cost = profileResearch(id, Math.min(project.maxLevel, Math.max(1, level))).cost;
        /*
          THE ONE PLACE THE CRYSTAL DISCOUNT LANDS, AND IT IS THE ONE PLACE EVERY
          CALLER ARRIVES AT. The server debits `costAt`, the cancel refund reads it,
          Wealth totals it and the client previews it; a discount applied anywhere
          else would be a second opinion about what a rung costs. Rounded, so the
          quote stays a whole resource amount — `profileInvoice` already ceiled it.
        */
        return {
          ...cost,
          crystal: Math.round(cost.crystal * RESEARCH_CRYSTAL_DISCOUNT),
        };
      },
    };
  }
  return projects;
};

/** Three short seasonal projects; each door points back into public play. D93–D95. */
export const RESEARCH_PROJECTS: Record<ResearchProjectId, ResearchProject> = withResearchCostMix({
  ISOTOPE_SPECTROMETRY: {
    id: 'ISOTOPE_SPECTROMETRY',
    maxLevel: RESEARCH_MAX_LEVEL.ISOTOPE_SPECTROMETRY,
    costAt: flat({ alloy: 0, crystal: scalePrice(900, ECONOMY_TEMPO.fixedPrice), deuterium: 0 }),
    availableAtMinutes: DEUTERIUM.frontierStartsAtMinutes,
    prerequisite: null,
  },
  DENSE_FUEL_CELLS: {
    id: 'DENSE_FUEL_CELLS',
    maxLevel: RESEARCH_MAX_LEVEL.DENSE_FUEL_CELLS,
    costAt: flat({
      alloy: 0,
      crystal: scalePrice(1400, ECONOMY_TEMPO.fixedPrice),
      deuterium: scalePrice(150, ECONOMY_TEMPO.deuteriumPrice),
    }),
    availableAtMinutes: DEUTERIUM.frontierStartsAtMinutes,
    prerequisite: 'ISOTOPE_SPECTROMETRY',
  },
  GRAVITIC_CHARGES: {
    id: 'GRAVITIC_CHARGES',
    maxLevel: RESEARCH_MAX_LEVEL.GRAVITIC_CHARGES,
    costAt: flat({
      alloy: 0,
      crystal: scalePrice(1900, ECONOMY_TEMPO.fixedPrice),
      deuterium: scalePrice(350, ECONOMY_TEMPO.deuteriumPrice),
    }),
    availableAtMinutes: DEUTERIUM.frontierStartsAtMinutes,
    prerequisite: 'ISOTOPE_SPECTROMETRY',
  },
  /**
   * THE FUEL CHAIN'S FIRST LINK, AND THE FIRST LADDER IN THE GAME. T5.
   *
   * OPEN FROM THE FIRST MINUTE, with no prerequisite, and that is not a softening.
   * The other four projects belong to the Frontier act and are DISCOVERED — by the
   * season clock, by a cargo-limited raid, by a shield that held. This one is the
   * only way to make deuterium at all, and from T6 every launch spends it: gate it
   * behind an act break and a commander who ran their tank dry in hour three has
   * nothing to do until hour thirty-five.
   *
   * LEVEL ONE COSTS NO DEUTERIUM, and that is a deadlock guard rather than a price.
   * The only source of deuterium is the plant and the only door to the plant is
   * this rung; charging deuterium for it would seal the door from the inside.
   *
   * IT CLIMBS STEEPLY ON PURPOSE. Each rung roughly triples, so rung one is an
   * opening decision a new commander can actually make and rung five is a season's
   * project. `DEUTERIUM.plantLevelsPerResearch` turns each rung into three plant
   * levels, and the plant is Core-bound on top of that — so the ceiling is always
   * the smaller of what you researched and how far you built.
   */
  DEUTERIUM_SYNTHESIS: {
    id: 'DEUTERIUM_SYNTHESIS',
    maxLevel: RESEARCH_MAX_LEVEL.DEUTERIUM_SYNTHESIS,
    costAt: (level: number) => {
      const rung = Math.max(1, Math.min(RESEARCH_TECH.economyMaxLevel, Math.floor(level)));
      /*
        2.6 PER RUNG, AND THE CEILING IS WHY IT IS NOT 3.

        At ×3 the top rung priced out at a build time of exactly `BUILD.capMinutes`
        — and at the cap, further cost stops being felt as time at all, which makes
        the last rung partly free in the one currency a queue actually charges.
        2.6 still more than doubles every rung and leaves the top one comfortably
        under the clamp.
      */
      const step = Math.pow(2.6, rung - 1);
      return {
        alloy: scalePrice(400 * step, ECONOMY_TEMPO.fixedPrice),
        crystal: scalePrice(700 * step, ECONOMY_TEMPO.fixedPrice),
        // Nothing on the first rung — see above. After it, a plant already exists.
        deuterium: rung === 1
          ? 0
          : scalePrice(120 * Math.pow(2.6, rung - 2), ECONOMY_TEMPO.deuteriumPrice),
      };
    },
    availableAtMinutes: 0,
    prerequisite: null,
  },

  /**
   * THE THREE ECONOMY LADDERS. T8.
   *
   * Each is a plain multiplier on one number a commander already reads, and each
   * effect lives in exactly one exported function in `tech.ts`. Open from the
   * first minute like the refinery: they are not Frontier content, they are the
   * things a player improves while they play.
   *
   * PRICED AS PAID ONCE. Research belongs to the commander since T7, so a ladder
   * bought at the capital is a ladder every colony has — these cost what a
   * three-world commander should feel, not what one world can shrug off.
   */
  YARD_AUTOMATION: priced('YARD_AUTOMATION'),
  /**
   * THE YARD PROJECT'S OPPOSITE NUMBER. D198, owner instruction.
   *
   * Yard Automation shortens what FLIES; this shortens what STANDS. Between them
   * the two build queues each have exactly one speed ladder, which is what keeps
   * either of them worth buying — and it is why `robotSpeedMult` is forbidden from
   * `shipMinutes` and `yardSpeedMult` from the surface.
   *
   * Open from the first minute with no prerequisite, like the other economy
   * ladders: it is not Frontier content, it is something a commander improves
   * while they play.
   */
  AI_ROBOTS: priced('AI_ROBOTS'),
  /**
   * THE REPAIR STATION'S LADDER. Kalıcı gemi hasarı, owner K6 (2026-09-29).
   *
   * Behind Shipyard Automation 2 — the yard's own know-how, taken one step further —
   * and priced like that ladder's first two rungs (`researchWork`). The authored figure
   * here is the profile's own quote, so a reader of this row sees the real price.
   */
  INDUSTRIAL: {
    id: 'INDUSTRIAL',
    maxLevel: RESEARCH_MAX_LEVEL.INDUSTRIAL,
    costAt: (level: number) => profileResearch('INDUSTRIAL', Math.max(1, Math.floor(level))).cost,
    availableAtMinutes: 0,
    prerequisite: 'YARD_AUTOMATION',
    prerequisiteLevel: 2,
  },
  PROSPECTOR_HOLDS: priced('PROSPECTOR_HOLDS'),
  RADIATION_SHIELDING: {
    id: 'RADIATION_SHIELDING',
    maxLevel: RESEARCH_MAX_LEVEL.RADIATION_SHIELDING,
    costAt: level => profileResearch('RADIATION_SHIELDING', Math.max(1, Math.floor(level))).cost,
    availableAtMinutes: 0,
    prerequisite: null,
    requiredCore: 3,
  },
  /**
   * Dearest of the three, because it is the only one that moves ARR: `fleetCargo`
   * is what caps a raid's loot. A player buying raid income should feel it.
   */
  CARGO_HOLDS: priced('CARGO_HOLDS'),

  /** Fleet V2 permissions and bounded stat ladders. D148, re-priced at D169. */
  STARSHIP_ENGINEERING: priced('STARSHIP_ENGINEERING'),
  SHIP_POWER: {
    ...priced('SHIP_POWER'),
    prerequisite: 'STARSHIP_ENGINEERING',
  },
  SHIP_ARMOR: {
    ...priced('SHIP_ARMOR'),
    prerequisite: 'STARSHIP_ENGINEERING',
  },
  SHIP_SHIELDS: {
    id: 'SHIP_SHIELDS',
    maxLevel: RESEARCH_MAX_LEVEL.SHIP_SHIELDS,
    costAt: level => profileResearch('SHIP_SHIELDS', level).cost,
    availableAtMinutes: 0,
    prerequisite: 'STARSHIP_ENGINEERING',
  },
  SHIP_PROPULSION: {
    ...priced('SHIP_PROPULSION'),
    prerequisite: 'DENSE_FUEL_CELLS',
  },
  EMPLACEMENT_DOCTRINE: priced('EMPLACEMENT_DOCTRINE'),

  /**
   * THE TWO STRATEGIC CAPACITIES, AND THEY ARE EACH OTHER'S ANSWER. Owner, 2026-10-01.
   *
   * The Grid takes charges from two to four to six; the Stockpile takes weapons
   * from one to two. Both sit in the war act with the weapon itself,
   * because a defence that arrived before the thing it defends against would be a
   * solution looking for its problem.
   */
  INTERCEPTION_GRID: {
    id: 'INTERCEPTION_GRID',
    maxLevel: RESEARCH_MAX_LEVEL.INTERCEPTION_GRID,
    costAt: flat({
      alloy: scalePrice(9000, ECONOMY_TEMPO.fixedPrice),
      crystal: scalePrice(5000, ECONOMY_TEMPO.fixedPrice),
      deuterium: scalePrice(700, ECONOMY_TEMPO.deuteriumPrice),
    }),
    availableAtMinutes: RESEARCH_PROJECTS_WAR_OPENS,
    /* Learning to break a shield is what teaches you to break a hull at range. */
    prerequisite: 'GRAVITIC_CHARGES',
  },
  /**
   * AT THE WEAPON'S OWN CORE: there is nothing to keep a second of until you can
   * build the first. It stood behind the Death Star Protocol until the owner retired
   * that project (2026-10-01), and now stands behind the protocol's own prerequisite.
   */
  STRATEGIC_STOCKPILE: {
    id: 'STRATEGIC_STOCKPILE',
    maxLevel: RESEARCH_MAX_LEVEL.STRATEGIC_STOCKPILE,
    costAt: flat({
      alloy: scalePrice(14_000, ECONOMY_TEMPO.fixedPrice),
      crystal: scalePrice(6000, ECONOMY_TEMPO.fixedPrice),
      deuterium: scalePrice(1400, ECONOMY_TEMPO.deuteriumPrice),
    }),
    availableAtMinutes: RESEARCH_PROJECTS_WAR_OPENS,
    prerequisite: 'GRAVITIC_CHARGES',
    requiredCore: DEATH_STAR.requiredCore,
  },
  /**
   * AY ÇEKİMİ (Ay S7, V28). The door to a moon: build one, and see one born over your world in battle (S9).
   * Open from the first minute behind Core 9 alone; only a galaxy with moons offers it (server and screen).
   */
  LUNAR_CAPTURE: {
    id: 'LUNAR_CAPTURE',
    maxLevel: RESEARCH_MAX_LEVEL.LUNAR_CAPTURE,
    costAt: flat(MOON.capture.cost),
    availableAtMinutes: 0,
    prerequisite: null,
    requiredCore: MOON.capture.requiredCore,
    fixedMinutes: MOON.capture.minutes,
  },
});

/** How long an order for a rung takes: the Core's construction speed, unless the owner set the time (V28). */
export const researchOrderMinutes = (id: ResearchProjectId, cost: Resources, coreLevel: number): number =>
  RESEARCH_PROJECTS[id].fixedMinutes ?? researchMinutes(cost, coreLevel);

export const researchAvailable = (id: ResearchProjectId, nowMinutes: number): boolean =>
  nowMinutes >= RESEARCH_PROJECTS[id].availableAtMinutes;

/**
 * A separate integer hash, not another draw from the asteroid RNG. D93.
 *
 * Adding an isotope cannot move any existing rock's orbit, level, lifetime or
 * crystal share. The avalanche is deliberately made only from unsigned integer
 * operations so server, simulator and browser agree bit-for-bit.
 */
const isotopeHash = (seed: number, index: number): number => {
  let value = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ 0x6d2b79f5) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x85ebca6b) >>> 0;
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35) >>> 0;
  return (value ^ (value >>> 16)) >>> 0;
};

export interface IsotopeProfile {
  rich: boolean;
  deuteriumShare: number;
}

/** The isotope inputs are persisted with dynamic asteroid hours. Preserve the v1 hash above. */
export interface IsotopeGenerationParameters {
  frontierStartsAtMinutes: number;
  isotopeCadence: number;
  isotopeBonusCadence: number;
  isotopeShareMin: number;
  isotopeShareMax: number;
  /**
   * A dynamic rock's index grows 100 000 an hour, a multiple of the cadence and its bonus cycle, so the lane alone never
   * moves between hours. Set (base galaxies, review 2026-12-14), the hour turns it, so one rock in five is rich every
   * season rather than all of them in some and none in others. Absent on the live galaxy's frozen generation.
   */
  rotateByHour?: true;
}

export function isotopeProfile(
  seed: number,
  asteroidIndex: number,
  appearsAtMinutes: number,
  parameters: IsotopeGenerationParameters = DEUTERIUM,
): IsotopeProfile {
  const eligible = appearsAtMinutes >= parameters.frontierStartsAtMinutes;
  // The primary lane preserves the bounded one-in-five field. One seed-shifted
  // bonus seam every ten lanes raises spawn supply without remapping the whole
  // galaxy or creating an unlucky drought. The index keeps this stateless.
  const lane = isotopeHash(seed, 0) % parameters.isotopeCadence;
  const primary = asteroidIndex % parameters.isotopeCadence === lane;
  const bonusCycle = isotopeHash(seed, 1) % parameters.isotopeBonusCadence;
  const bonusSlot = (lane + Math.floor(parameters.isotopeCadence / 2))
    % parameters.isotopeCadence;
  const bonus = asteroidIndex % (
    parameters.isotopeCadence * parameters.isotopeBonusCadence
  ) === bonusCycle * parameters.isotopeCadence + bonusSlot;
  const rich = eligible && (primary || bonus);
  const scale = parameters.isotopeShareMin < 0.01 || parameters.isotopeShareMax < 0.01 ? 1000 : 100;
  const minUnits = Math.round(parameters.isotopeShareMin * scale);
  const maxUnits = Math.round(parameters.isotopeShareMax * scale);
  const concentration = minUnits
    + isotopeHash(seed ^ 0xa341316c, asteroidIndex) % (maxUnits - minUnits + 1);
  return { rich, deuteriumShare: rich ? concentration / scale : 0 };
}
