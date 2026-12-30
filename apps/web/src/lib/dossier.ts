import {
  ALL_HULLS,
  COMBAT_CLASSES,
  COMBAT_RESEARCH_PROJECTS,
  DEATH_STAR,
  PROBE_DEFENCE,
  combatValue,
  distance,
  garrisonOf,
  telescopeSlots,
  telescopeWatchRange,
  vesselSphere,
  withinTelescopeRange,
  type Fleet,
  type ResearchProjectId,
  supportAccepted,
  clanAlarmUnlocked,
  clanCorridorMultiplier,
  tierBandReach,
} from '@astera/rules';
import type {
  GalaxyPlanet,
  IntelView,
  PlanetView,
  ProbeReport,
  Report,
  RivalSummary,
} from '../api/schemas.js';
import i18n from '../i18n/index.js';
import { combatClassLabel, hullLabelFor, researchName, satelliteLabel } from '../i18n/names.js';
import { compact as compactNumber, decimal } from './format.js';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { itemKey } from '../v2base/names.js';

/**
 * WHAT YOU KNOW, AND HOW YOU KNOW IT.
 *
 * The focus panel's whole job. A number on its own is worse than useless in this
 * game — "defence 1,400" invites a player to bet a fleet on it without asking when
 * it was measured, how precisely, or by what. Every line this produces therefore
 * carries its PROVENANCE and its AGE, because in an information game those are not
 * decoration around the fact; they are most of the fact.
 *
 * Four sources, in ascending order of trustworthiness, which is also the order
 * they cost:
 *
 *   · PUBLIC — free, live, and true for as long as you can SEE the world. Since
 *     D127 that means inside a Telescope's reach and nowhere else: owner,
 *     development and orbital hardware are readings like any other, and outside
 *     the reach they arrive through a probe with an age on them, or not at all.
 *   · TELESCOPE — a slot and a cooldown. One fact only, and the most valuable one:
 *     is their combat fleet home. May be stale, and says so.
 *   · PROBE — resources and a round trip, and it may be caught. Bands, never
 *     numbers, and the band widens as the reading ages.
 *   · BATTLE — ships you cannot get back. Ground truth about what they FIELDED,
 *     and the only place a composition ever comes from.
 *
 * Pure. No clock of its own, no fetching — `now` is passed in, so this is
 * testable and cannot drift between renders.
 */

export type Source = 'public' | 'telescope' | 'probe' | 'battle';

export interface Fact {
  key: string;
  label: string;
  value: string;
  source: Source;
  /** Minutes since this was true. Zero means live; null means timeless. */
  ageMinutes: number | null;
  /** 0–1 where the source reports one. Only probes do. */
  accuracy?: number;
  /** One line of context, in the player's terms. */
  note?: string;
  /** True when this is the opportunity the whole game is about. */
  opportunity?: boolean;
}

export interface Gap {
  key: string;
  label: string;
  /** What is missing, stated as a state of the world rather than a failure. */
  missing: string;
  /** Why a player should care enough to close it. */
  why: string;
  /** Which action closes it, for the panel to render a control. */
  closes: 'telescope' | 'probe' | 'battle';
  /** Set when the action exists but cannot be taken yet, and why. */
  blocked?: string;
}

export interface Dossier {
  facts: Fact[];
  gaps: Gap[];
  /** Distance in game units. */
  range: number;
  /*
    NO `inBand` HERE, ON PURPOSE. D168 brought the development band back on the
    COMMANDER, and the dossier can only see a lower bound on the owner's peak, so it
    never answers "may I fight them". The development row carries the inputs — their
    world's tier, yours, and the range yours reaches — and `lib/band.ts` states the
    one refusal fog can prove.
  */
}

/**
 * Where a fact came from, in one word.
 *
 * Keys rather than sentences: a table of finished strings is built once at module
 * load and would still be English after the language changed under it.
 */
const SOURCE_LABEL = {
  public: 'dossier.sourcePublic',
  telescope: 'dossier.sourceTelescope',
  probe: 'dossier.sourceProbe',
  battle: 'dossier.sourceBattle',
} as const satisfies Record<Source, string>;

export const sourceLabel = (source: Source): string => i18n.t(SOURCE_LABEL[source]);

/** A fact's name across sources: `stock` is a probe's pile and a battle's haul, and they differ. */
export const factId = (fact: Fact): string => `${fact.source}:${fact.key}`;

/**
 * WHAT THE DOSSIER PAGE (E2, `v2/hud/TargetDossier`) ALREADY DRAWS: the commander in its
 * header, the probe's pile and its deuterium as the haul, its defence on the ruler, its
 * class reading as the composition bar. Listed again under it, they were the page read twice.
 */
const DRAWN: ReadonlySet<string> = new Set([
  'public:owner', 'probe:owner', 'probe:stock', 'probe:deuterium', 'probe:defence', 'probe:shape',
]);

/** The readings the dossier page does not draw, for the list under it. */
export const beyondDossier = (facts: readonly Fact[]): Fact[] => facts.filter((fact) => !DRAWN.has(factId(fact)));

/**
 * HOW OLD THE RECORD ON A WORLD IS — NULL WHEN THERE IS NO RECORD. D151.
 *
 * The dossier has always stamped this on its fact rows. Two surfaces never did,
 * and between them they are where targets are actually chosen: the label on the
 * disc, and the launch sheet where the fleet stops being recallable. Both printed
 * a `REMEMBERED` world exactly as they print a `RESOLVED` one — same name, same
 * commander, same kind row — so the only thing separating a three-day-old snapshot
 * from a live reading was that the sphere behind it was unlit, which a player
 * reads as art rather than as provenance.
 *
 * `RESOLVED` HAS NO AGE, and that is not the same as zero: it is a live reading,
 * and the honest thing to print beside it is nothing. `UNKNOWN` has no record to
 * be old — its surfaces already say "nobody has looked here".
 *
 * FLOORED AT ZERO. The disc draws on `serverNow()`, and a record written in the
 * same second can reach a render a few milliseconds ahead of it. A negative age
 * would print as a time in the future on the one screen that must not lie.
 */
export const recordAgeMinutes = (
  world: { intel: GalaxyPlanet['intel']; seenAt?: Date },
  now: number,
): number | null =>
  world.intel === 'REMEMBERED' && world.seenAt
    ? Math.max(0, (now - world.seenAt.getTime()) / 60_000)
    : null;

const band = (low: number, high: number): string =>
  low === high
    ? String(Math.round(low))
    : `${Math.round(low)}${i18n.t('units.rangeJoin')}${Math.round(high)}`;

/**
 * "0.5–1.0" — a ratio band, one decimal below ten and whole above it. Under a tenth
 * it is "<0.1": rounding printed "0.0" for a band above zero, which read as "they
 * have nothing" on a world that has something.
 */
const ratioBand = (low: number, high: number): string => {
  const one = (r: number) => (r >= 10 ? String(Math.round(r)) : r < 0.1 ? `<${decimal(0.1, 1)}` : decimal(r, 1));
  return one(low) === one(high) ? one(high) : `${one(low)}${i18n.t('units.rangeJoin')}${one(high)}`;
};

type ProbeShape = NonNullable<IntelView['probeReports'][number]['classReading']>;

/** A probe's reading of the wall's shape, in the player's words. D199. */
function shapeValue(shape: ProbeShape): string {
  switch (shape.kind) {
    case 'DOMINANT':
      return i18n.t('counter.mixMostly', { class: combatClassLabel(shape.cls) });
    case 'SHARES':
      return COMBAT_CLASSES
        .filter((cls) => shape.shares[cls] > 0)
        .map((cls) => `${combatClassLabel(cls)} ${i18n.t('units.percent', { value: shape.shares[cls] })}`)
        .join(' · ');
    case 'RANGES': {
      // Combat v3: every class as the range read, largest first; one the range rules out is left out.
      const { shares } = shape;
      return [...COMBAT_CLASSES]
        .filter((cls) => shares[cls].high > 0)
        .sort((a, b) => shares[b].low + shares[b].high - shares[a].low - shares[a].high)
        .map((cls) => `${combatClassLabel(cls)} ${i18n.t('units.percent', { value: band(shares[cls].low, shares[cls].high) })}`)
        .join(' · ');
    }
    case 'UNREAD':
      return i18n.t('dossier.shapeUnread');
    default:
      return i18n.t('counter.mixEven');
  }
}

/** "3 Wasp · 1 Lance", in the fixed hull order so it reads the same every time. */
export function describeFleet(fleet: Fleet, base?: boolean): string {
  const parts: string[] = [];
  for (const id of ALL_HULLS) {
    const n = fleet[id] ?? 0;
    if (n > 0) parts.push(`${String(n)} ${hullLabelFor(id, base)}`);
  }
  return parts.join(' · ');
}

/**
 * The most anyone has ever SEEN this planet field, from battle reports.
 *
 * Losses, not holdings — a report says what died, which is a floor on what was
 * there and never a ceiling. Phrased that way in the UI too: "at least", because
 * quietly presenting a floor as a total is how a player loses a fleet.
 */
export function fieldedAtLeast(reports: readonly Report[], planetId: string): {
  fleet: Fleet;
  atMinutes: number;
} | null {
  let best: { fleet: Fleet; at: number } | null = null;

  for (const report of reports) {
    if (report.kind === 'STRATEGIC' || report.kind === 'MONUMENT') continue;
    if (report.opponentPlanetId !== planetId) continue;
    // A supported line's losses are partly clanmates' ships; the floor is the HOST's own.
    const host = report.defenseLine?.members.find((member) => member.role === 'HOST');
    const theirs = host?.losses ?? report.theirLosses;
    const total = ALL_HULLS.reduce((s, id) => s + (theirs[id] ?? 0), 0);
    if (total === 0) continue;
    if (!best || report.at.getTime() > best.at) {
      best = { fleet: theirs, at: report.at.getTime() };
    }
  }
  if (!best) return null;
  return { fleet: best.fleet, atMinutes: best.at };
}

export interface DossierInput {
  target: GalaxyPlanet;
  planet: PlanetView;
  intel: IntelView | undefined;
  reports: readonly Report[];
  rival?: RivalSummary;
  /**
   * The caller's tallest Core across every world they hold (`ownPeakCore`), or null
   * while their worlds have not arrived. Optional so a surface that only counts
   * facts need not compute it.
   */
  ownPeakCore?: number | null;
  /** Epoch millis. Passed in so this stays pure. */
  now: number;
  /** A base season (owner 2026-12-03): the telescope is closed and whether a fleet is home is public. */
  publicSight?: boolean;
}

/**
 * A PROBE OVER A BASE (v2 G6b, owner 2026-12-03): what CoC's scouting shows, the loot this sender would find, the
 * guns and the fleet at home (all of it defends), and the battery. The old firepower and shape lines are not a base's.
 */
function baseFacts(report: ProbeReport, base: NonNullable<ProbeReport['base']>, age: number, facts: Fact[]): void {
  // A raid's look (owner 2026-12-26) is the battle's: no probe flew that could have been caught.
  const source: Source = base.raid ? 'battle' : 'probe';
  const seen = base.raid ? '' : ` ${i18n.t(report.detected ? 'dossier.stockCaught' : 'dossier.stockClean')}`;
  const pre = base.blurred === true ? '~' : '';
  facts.push({
    key: 'loot', label: i18n.t('dossier.base.lootLabel'), source, ageMinutes: age,
    value: i18n.t('dossier.base.lootValue', {
      alloy: `${pre}${compactNumber(base.loot.ALLOY)}`,
      crystal: `${pre}${compactNumber(base.loot.CRYSTAL)}`,
      deuterium: `${pre}${compactNumber(base.loot.DEUTERIUM)}`,
    }),
    note: `${i18n.t('dossier.base.lootNote')}${seen}`,
  });
  facts.push({
    key: 'guns', label: i18n.t('dossier.base.gunsLabel'), source, ageMinutes: age,
    value: base.guns.length === 0 ? i18n.t('dossier.base.noGuns')
      : base.guns.map((g) => i18n.t('dossier.base.gun', { name: i18n.t(`base2.items.${itemKey(g.type)}`), level: g.level, count: g.count })).join(' · '),
    note: i18n.t('dossier.base.gunsNote'),
  });
  // A band per type since 2026-12-16 (owner: "tahmini çalışmalı"); an older report's exact count keeps its old line.
  const ships = SHIP_TYPES.flatMap((ship) => {
    const read = base.fleet[ship];
    if (read === undefined) return [];
    if (typeof read !== 'number') return read.high > 0 ? [i18n.t('dossier.base.shipBand', { name: hullLabelFor(ship, true), low: read.low, high: read.high })] : [];
    return read > 0 ? [i18n.t('dossier.base.ship', { name: hullLabelFor(ship, true), count: `${pre}${String(read)}` })] : [];
  });
  facts.push({
    key: 'homeFleet', label: i18n.t('dossier.base.fleetLabel'), source, ageMinutes: age,
    value: ships.length === 0 ? i18n.t('dossier.base.noFleet') : ships.join(' · '),
    note: i18n.t('dossier.base.fleetNote'),
  });
  if (base.commander) {
    facts.push({
      key: 'commanderShip', label: i18n.t('base2.commander.title'), source, ageMinutes: age,
      value: `${i18n.t(`base2.commander.hulls.${base.commander.hull}.name`)} · ${i18n.t('base2.commander.level', { level: base.commander.level })}`,
    });
  }
  if (base.traps !== undefined || base.gates !== undefined) {
    facts.push({
      key: 'trapsGates', label: i18n.t('dossier.base.trapsGatesLabel'), source, ageMinutes: age,
      value: i18n.t('dossier.base.trapsGatesValue', { traps: base.traps ?? 0, gates: base.gates ?? 0 }),
      note: i18n.t('dossier.base.trapsGatesNote'),
    });
  }
  batteryFact(report, age, facts);
}

/** The same readings as lines of the probe's own report (owner 2026-12-31). */
export function baseReadings(report: ProbeReport & { base: NonNullable<ProbeReport['base']> }): Pick<Fact, 'key' | 'label' | 'value'>[] {
  const facts: Fact[] = [];
  baseFacts(report, report.base, 0, facts);
  return facts;
}

/** The probe battery a probe read, exact: the same line over a base and over an old world. */
function batteryFact(report: ProbeReport, age: number, facts: Fact[]): void {
  /*
    THE PROBE BATTERY, EXACT (2026-11-24). While it holds a charge every probe meets its
    higher catch chance and a caught one is shot down; the note turns the count into the
    probes the next look must spend before one meets the world as if no battery stood
    there. Charges refill, which the note says rather than hides.
  */
if (report.probeBattery !== undefined) {
    const battery = report.probeBattery;
    // The report says the capacity; the capacity says the level, and the level its refill pace.
    const pace = new Intl.NumberFormat(i18n.language).format(
      (PROBE_DEFENCE.levels.find((spec) => spec.capacity === battery?.capacity) ?? PROBE_DEFENCE.levels[0]).refillMinutes);
    facts.push({
      key: 'probeBattery',
      label: i18n.t('dossier.probeBatteryLabel'),
      value: battery === null
        ? i18n.t('dossier.probeBatteryNone')
        : i18n.t('dossier.probeBatteryCount', { ready: battery.ready, capacity: battery.capacity }),
      source: report.base?.raid ? 'battle' : 'probe',
      ageMinutes: age,
      note: battery === null
        ? i18n.t('dossier.probeBatteryNoneNote')
        : battery.ready > 0
          ? i18n.t('dossier.probeBatteryCountNote', { count: battery.ready, minutes: pace })
          : i18n.t('dossier.probeBatteryEmptyNote', { minutes: pace }),
      opportunity: battery !== null && battery.ready === 0,
    });
  }
}

/**
 * Everything the player is entitled to know about another world, in one list.
 *
 * The server has already enforced the fog — a planet the caller does not watch
 * arrives with no `fleet` key at all, and probe bands are stored pre-fuzzed. This
 * only ARRANGES what came back; it never infers a value the payload withheld.
 */
export function dossier({ target, planet, intel, reports, rival, ownPeakCore = null, now, publicSight = false }: DossierInput): Dossier {
  const facts: Fact[] = [];
  const gaps: Gap[] = [];
  const range = distance(planet.planet.position, target.position);
  // Another colony ship, or an outpost read from one: nothing here is a world.
  const aShip = target.body === 'VESSEL' || planet.vessel !== undefined;

  /* ── the surface ────────────────────────────────────────── */

  /**
   * "PUBLIC" IS A STATE NOW, NOT A GUARANTEE. D127.
   *
   * Owner, development and orbital hardware used to be free, live and true for
   * every world in the galaxy, which is why they were pushed unconditionally with
   * `source: 'public'` and no age. D127 took all three behind the fog, and leaving
   * this block alone made the dossier LIE in both of the new states — the one
   * thing an intel surface may never do.
   *
   *   · UNKNOWN. The payload omits every one of these fields and the schema fills
   *     the hole with a default, so the panel was printing `Tier 1` and an empty
   *     owner and stamping them PUBLIC. A Core 18 fortress read as a Tier 1 rock
   *     with a free, live, trustworthy label on it. Nothing is pushed now; the
   *     absence becomes a gap a probe closes, which is what it actually is.
   *   · REMEMBERED. These are real facts, but they are a RECORD — what a probe saw
   *     at `seenAt`, possibly hours ago. Same provenance machinery every other
   *     probe line already uses, so the age is printed and the reader can price it.
   *
   * `accuracy` is deliberately absent even on the remembered rows: a probe fuzzes
   * stock and defence into bands, but the outside of a world is simply seen and
   * recorded exactly. Attaching a confidence to it would invent a doubt.
   */
  const surface: Source = target.intel === 'REMEMBERED' ? 'probe' : 'public';
  const surfaceAge = recordAgeMinutes(target, now);

  if (target.intel === 'UNKNOWN') {
    gaps.push({
      key: 'surface',
      label: i18n.t(aShip ? 'starter.dossier.surfaceGapLabel' : 'dossier.surfaceGapLabel'),
      missing: i18n.t(aShip ? 'starter.dossier.surfaceGapMissing' : 'dossier.surfaceGapMissing'),
      why: i18n.t(aShip ? 'starter.dossier.surfaceGapWhy' : 'dossier.surfaceGapWhy'),
      closes: 'probe',
    });
  } else {
    facts.push({
      key: 'owner',
      label: i18n.t('dossier.ownerLabel'),
      value: target.owner,
      source: surface,
      ageMinutes: surfaceAge,
      note: i18n.t(surface === 'probe' ? 'dossier.ownerRecordNote' : 'dossier.ownerNote'),
    });
  }

  /**
   * DEVELOPMENT — EARNED, AND READ AGAINST YOUR OWN. D127 · D168.
   *
   * The figure is not free: D127 made it something the reader earned, live through
   * a Telescope or frozen through a probe. D168 then brought the raid band back on
   * the COMMANDER — each side read on their most developed world — and this row
   * stayed silent about it, so players set the one tier they could see against
   * their own capital and reported the rule as lopsided (owner, 2026-10-01).
   *
   * So on another commander's world the row carries what the player is missing:
   * their OWN tier, which is never fogged, beside the one they are looking at; and
   * one tap deeper, the rule and the range it gives them. NEVER A VERDICT: what is
   * visible is a lower bound on the owner's peak (`lib/band.ts`), so the note is
   * the same sentence whether this world reads above or below — the player forms
   * the expectation and the launch confirms it.
   */
  if (target.intel !== 'UNKNOWN' && planet.vessel === undefined) {
    // The tier band is the old game's matchmaking; a base season has none (owner 2026-12-03).
    const banded = !publicSight && ownPeakCore !== null && target.controller?.kind === 'PLAYER'
      && !target.isSelf && target.isOwned !== true;
    const reach = banded ? tierBandReach(ownPeakCore) : null;
    facts.push({
      key: 'development',
      label: i18n.t('dossier.developmentLabel'),
      value: reach
        ? i18n.t('dossier.developmentVersus', { tier: target.coreTier, mine: reach.tier })
        : i18n.t('dossier.developmentValue', { tier: target.coreTier }),
      source: surface,
      ageMinutes: surfaceAge,
      ...(reach
        ? { note: i18n.t('dossier.developmentBandNote', { mine: reach.tier, low: reach.low, high: reach.high }) }
        : {}),
    });
  }

  if (target.intel !== 'UNKNOWN' && target.satellites.length > 0) {
    facts.push({
      key: 'hardware',
      label: i18n.t('dossier.hardwareLabel'),
      value: target.satellites.map((id) => satelliteLabel(id)).join(' · '),
      source: surface,
      ageMinutes: surfaceAge,
      // D15 in one sentence, in the player's terms — and D127's correction to it
      // when the hardware is something you went and looked at rather than see.
      note: i18n.t(surface === 'probe' ? 'dossier.hardwareRecordNote' : 'dossier.hardwareNote'),
    });
  }

  /* ── telescope ──────────────────────────────────────────── */

  const telescope = planet.instruments.TELESCOPE ?? 0;

  if (target.fleet) {
    const away = target.fleet.status === 'AWAY';
    const unreadable = target.fleet.status === 'UNKNOWN';

    facts.push({
      key: 'fleet',
      label: i18n.t('dossier.fleetLabel'),
      value: unreadable
        ? i18n.t('dossier.fleetUnreadable')
        : away
          ? i18n.t('dossier.fleetAway')
          : i18n.t('dossier.fleetHome'),
      source: publicSight ? 'public' : 'telescope',
      ageMinutes: unreadable ? null : target.fleet.staleMinutes,
      opportunity: away,
      note: unreadable
        ? i18n.t('dossier.fleetVeiledNote')
        : away
          ? target.fleet.etaMinutes === null
            ? i18n.t('dossier.fleetAwayUnknownNote')
            : i18n.t('dossier.fleetAwayNote')
          : i18n.t('dossier.fleetHomeNote'),
    });
  } else if (!publicSight) {
    // Aboard, the ship's own ladder: the main game's first Telescope would cover nearly this whole galaxy.
    const shipReach = planet.vessel ? vesselSphere(planet.planet.position, telescope, 0).identify : null;
    const outOfRange = telescope > 0 && (shipReach === null ? !withinTelescopeRange(telescope, range) : range > shipReach);
    const slots = telescopeSlots(telescope);
    /**
     * THE SOCKETS ON *THIS* WORLD, AND IT USED TO COUNT EVERY WORLD'S.
     *
     * A slot belongs to the world whose Telescope it is, so the denominator here
     * is one world's ladder. The numerator counted the commander's whole watch
     * list, so a capital with a free socket was told "all slots are in use"
     * because a colony had spent one of its own.
     */
    const used = (intel?.watching ?? []).filter(
      (watch) => watch.observerPlanetId === undefined
        || watch.observerPlanetId === planet.planet.id,
    ).length;

    gaps.push({
      key: 'fleet',
      label: i18n.t('dossier.fleetLabel'),
      missing:
        telescope === 0
          ? i18n.t('dossier.fleetGapNoTelescope')
          : outOfRange
            ? i18n.t('dossier.fleetGapOutOfRange')
            : i18n.t('dossier.fleetGapNoSlot'),
      why: i18n.t(aShip ? 'starter.dossier.fleetGapWhy' : 'dossier.fleetGapWhy'),
      closes: 'telescope',
      ...(outOfRange
        ? {
            blocked: i18n.t(aShip ? 'starter.dossier.fleetGapRange' : 'dossier.fleetGapRange', {
              reach: Math.round(shipReach ?? telescopeWatchRange(telescope)),
              distance: Math.round(range),
            }),
          }
        : telescope > 0 && used >= slots
          ? { blocked: i18n.t('dossier.fleetGapSlots', { count: slots }) }
          : {}),
    });
  }

  /* ── probe ──────────────────────────────────────────────── */

  const report = intel?.probeReports.find((r) => r.spatiallyCurrent !== false && r.targetPlanetId === target.id);
  if (report?.base) {
    baseFacts(report, report.base, (now - report.at.getTime()) / 60_000, facts);
  } else if (report) {
    const age = (now - report.at.getTime()) / 60_000;

    facts.push({
      key: 'stock',
      label: i18n.t('dossier.stockLabel'),
      value: band(report.stock.low, report.stock.high),
      source: 'probe',
      ageMinutes: age,
      accuracy: report.accuracy,
      /*
        WHAT THE FIGURE IS, THEN WHETHER THEY SAW YOU. The probe reports raidable
        stock now, not the store, and a reader who is not told that will compare it
        to their own full warehouse and conclude the target is poor.
      */
      note: `${i18n.t('dossier.stockNote')} ${
        report.detected ? i18n.t('dossier.stockCaught') : i18n.t('dossier.stockClean')
      }`,
    });

    /*
      FIREPOWER, AGAINST THE ONE FIGURE THE READER HOLDS EXACTLY. D199.

      "Defence value 11,400 – 13,900" was correct, sourced and aged, and the owner
      reported that nobody knew what it meant. It is firepower — the one unit every
      surface is written in — and the ratio to the reader's own world is what makes
      it a size rather than a number. Left off when their own world has nothing
      that fires, because "×∞" is not a comparison.
    */
    const mine = combatValue(garrisonOf(planet.fleet, planet.ground));
    facts.push({
      key: 'defence',
      label: i18n.t('dossier.defenceLabel'),
      value: band(report.defence.low, report.defence.high),
      source: 'probe',
      ageMinutes: age,
      accuracy: report.accuracy,
      note: mine > 0
        ? `${i18n.t('dossier.defenceNote')} ${i18n.t('dossier.defenceRatio', {
          ratio: ratioBand(report.defence.low / mine, report.defence.high / mine),
          world: planet.planet.name,
        })}`
        : i18n.t('dossier.defenceNote'),
    });

    /*
      THE THREE READINGS THAT MAKE A FIREPOWER FIGURE A FIGHT. D199.

      Each is drawn only when it was taken — an old report has none of them and
      prints none, rather than zeros it never measured.
    */
    const shape = report.classReading;
    if (shape && shape.kind !== 'NONE') {
      facts.push({
        key: 'shape',
        label: i18n.t('dossier.shapeLabel'),
        value: shapeValue(shape),
        source: 'probe',
        ageMinutes: age,
        accuracy: report.accuracy,
        note: i18n.t(shape.kind === 'UNREAD' ? 'dossier.shapeUnreadNote' : shape.kind === 'RANGES' ? 'dossier.shapeRangesNote' : 'dossier.shapeNote'),
      });
    }
    if (report.shield) {
      facts.push({
        key: 'shield',
        label: i18n.t('dossier.shieldLabel'),
        value: band(report.shield.low, report.shield.high),
        source: 'probe',
        ageMinutes: age,
        accuracy: report.accuracy,
        note: i18n.t('dossier.shieldNote'),
      });
    }
    if (report.unarmed && report.unarmed.high > 0) {
      facts.push({
        key: 'unarmed',
        label: i18n.t('dossier.unarmedLabel'),
        value: band(report.unarmed.low, report.unarmed.high),
        source: 'probe',
        ageMinutes: age,
        accuracy: report.accuracy,
        note: i18n.t('dossier.unarmedNote'),
      });
    }

    facts.push({
      key: 'ships',
      label: i18n.t('dossier.shipsLabel'),
      value: band(report.fleetSize.low, report.fleetSize.high),
      source: 'probe',
      ageMinutes: age,
      accuracy: report.accuracy,
      note: report.fleetHome ? i18n.t('dossier.shipsAllHome') : i18n.t('dossier.shipsSomeOut'),
    });

    if (report.repair) {
      facts.push({
        key: 'repair',
        label: i18n.t('starter.reading.repairLabel'),
        value: `${band(report.repair.low, report.repair.high)} %`,
        source: 'probe',
        ageMinutes: age,
        accuracy: report.accuracy,
        note: i18n.t('starter.reading.repairNote'),
      });
    }

    /*
      KLAN SAVUNMA DESTEĞİ (owner K9). The posture is exact — it decides whether the
      world retreats at all — and the clanmates standing there are a reading of their
      own beside the world's fleet, never folded into it. A report from before the rule
      carries neither and prints neither; a world that cannot hold support prints no
      support row, because "none" would claim a look into a bay that does not exist.
    */
    // F1: `stance` is exact; a server before it sent only `posture`, which was exact then.
    const stance = report.stance ?? report.posture;
    if (stance) {
      facts.push({
        key: 'posture',
        label: i18n.t('clanSupport.postureLabel'),
        value: i18n.t(`clanSupport.postureRead.${stance}`),
        source: 'probe',
        ageMinutes: age,
        note: i18n.t('clanSupport.postureNote'),
      });
    }
    if (stance && supportAccepted(stance)) {
      const support = report.support;
      facts.push({
        key: 'support',
        label: i18n.t('clanSupport.supportLabel2'),
        // The server writes an empty bay as zero supporters: that is "nobody", not "0 of them".
        value: support && support.supporters > 0
          ? i18n.t('clanSupport.supportRead', {
            count: support.supporters,
            power: band(support.defence.low, support.defence.high),
            ships: band(support.fleetSize.low, support.fleetSize.high),
          })
          : i18n.t('clanSupport.supportNone'),
        source: 'probe',
        ageMinutes: age,
        accuracy: report.accuracy,
        note: i18n.t('clanSupport.supportNote'),
      });
    }

    /*
      F2 E5: THE RAIDER SEES THE RISK. The target clan's level at the look, read as what it
      buys the defender — whether the clan hears the raid, and how fast its help flies.
    */
    if (report.clanLevel !== undefined) {
      facts.push({
        key: 'clanLevel',
        label: i18n.t('clanSupport.clanLevelLabel'),
        value: i18n.t(clanAlarmUnlocked(report.clanLevel) ? 'clanSupport.clanLevelAlarm' : 'clanSupport.clanLevelNoAlarm', {
          level: report.clanLevel, speed: clanCorridorMultiplier(report.clanLevel),
        }),
        source: 'probe',
        ageMinutes: age,
        note: i18n.t('clanSupport.clanLevelNote'),
      });
    }

    /**
     * THE FOUR READINGS THE PROBE TOOK AND NOTHING EVER PRINTED.
     *
     * Every one of them was collected on arrival, stored on the report and then
     * dropped: two never left the server at all, and two reached the client and
     * were parsed by a schema no surface read. A commander paid alloy, a flight
     * bay, a round trip and the risk of being caught for readings the game then
     * refused to show them.
     *
     * They are pushed with `source: 'probe'` and the report's age, like every
     * other line here, because all four are frozen at the look — the target may
     * have finished a doctrine or loaded a charge since.
     *
     * ABSENT IS NOT ZERO, and each branch is written to say so. A missing
     * `doctrines` means the reading was never taken (a caretaker world, or a
     * report older than the field); an EMPTY one means the probe looked and found
     * none. Printing "no doctrines" for the first would be the dossier inventing
     * a fact, which is the one thing this file may not do.
     */
    if (report.deuteriumStock) {
      facts.push({
        key: 'deuterium',
        label: i18n.t('dossier.deuteriumLabel'),
        value: band(report.deuteriumStock.low, report.deuteriumStock.high),
        source: 'probe',
        ageMinutes: age,
        accuracy: report.accuracy,
        note: i18n.t('dossier.deuteriumNote'),
      });
    }

    if (report.deathStar !== undefined && report.deathStar !== 'NONE') {
      facts.push({
        key: 'strategic',
        label: i18n.t('dossier.strategicLabel'),
        value: i18n.t(
          report.deathStar === 'READY'
            ? 'dossier.strategicReady'
            : report.deathStar === 'BUILDING'
              ? 'dossier.strategicBuilding'
              : 'dossier.strategicUnknown',
        ),
        source: 'probe',
        ageMinutes: age,
        note: i18n.t(
          report.deathStar === 'UNKNOWN'
            ? 'dossier.strategicUnknownNote'
            : 'dossier.strategicNote',
        ),
        // A finished strategic weapon pointed at the galaxy is the loudest thing
        // a probe can come home with.
        opportunity: report.deathStar === 'READY',
      });
    }

    /*
      HOW MANY, AND WHAT BEATS THEM. One charge downs one Death Star and fires only from
      this world's pad (owner, 2026-10-01), so the note turns the count into the number
      of weapons that must arrive together — the figure the attacker plans with.
    */
    if (report.interceptors !== undefined) {
      const charges = report.interceptors;
      facts.push({
        key: 'interceptor',
        label: i18n.t('dossier.interceptorLabel'),
        value: charges > 0
          ? i18n.t('dossier.interceptorCount', { count: charges })
          : i18n.t('dossier.interceptorEmpty'),
        source: 'probe',
        ageMinutes: age,
        note: charges > 0
          ? i18n.t('dossier.interceptorCountNote', { needed: charges + 1 })
          : i18n.t('dossier.interceptorEmptyNote'),
      });
    }

    batteryFact(report, age, facts);

    /*
      A COLONY'S LOYALTY, AS HITS. A Death Star takes `colonyLoyaltyLoss` and a colony at
      that or less goes NEUTRAL (owner, 2026-10-01). A percentage alone does not say what
      to do; "two hits" does. It is the loyalty AT THE LOOK — it climbs back while the
      colony has nothing broken, which the note says rather than hides.
    */
    if (report.loyalty !== undefined) {
      const hits = Math.max(1, Math.ceil(report.loyalty / DEATH_STAR.colonyLoyaltyLoss));
      facts.push({
        key: 'loyalty',
        label: i18n.t('dossier.loyaltyLabel'),
        value: i18n.t('dossier.loyaltyValue', { value: report.loyalty }),
        source: 'probe',
        ageMinutes: age,
        note: i18n.t('dossier.loyaltyNote', { count: hits, loss: DEATH_STAR.colonyLoyaltyLoss }),
        opportunity: hits === 1,
      });
    }

    /*
      COMBAT v3 READS RESEARCH AS WINDOWS (owner 2026-10-25): two levels wide at the 80% ceiling,
      the true level inside. A window closed at zero is a project they do not hold.
    */
    if (report.research !== undefined) {
      const held = COMBAT_RESEARCH_PROJECTS
        .flatMap((id) => {
          const window = report.research?.[id];
          return window && window.high > 0 ? [`${researchName(id)} ${band(window.low, window.high)}`] : [];
        });
      facts.push({
        key: 'doctrines',
        label: i18n.t('dossier.doctrinesLabel'),
        value: held.length > 0 ? held.join(' · ') : i18n.t('dossier.doctrinesNone'),
        source: 'probe',
        ageMinutes: age,
        accuracy: report.accuracy,
        note: i18n.t(held.length > 0 ? 'dossier.researchWindowNote' : 'dossier.doctrinesNoneNote'),
      });
    } else if (report.doctrines !== undefined) {
      const held = Object.entries(report.doctrines)
        .filter(([, level]) => level > 0)
        .map(([id, level]) => `${researchName(id as ResearchProjectId)} ${String(level)}`);
      facts.push({
        key: 'doctrines',
        label: i18n.t('dossier.doctrinesLabel'),
        value: held.length > 0 ? held.join(' · ') : i18n.t('dossier.doctrinesNone'),
        source: 'probe',
        ageMinutes: age,
        note: i18n.t(held.length > 0
          ? 'dossier.doctrinesNote'
          : 'dossier.doctrinesNoneNote'),
      });
    }
  } else {
    /**
     * AND IT MUST NOT CLAIM AN IGNORANCE THE PLAYER DOES NOT HAVE.
     *
     * A REMEMBERED world is one this commander HAS probed — that is what put the
     * silhouette on the map and the age under it. If the detailed report is not in
     * hand, the reading has aged out of the history, which is a different fact
     * from never having looked. Saying the wrong one is the worst class of bug an
     * information surface can have: asserting an ignorance the player does not
     * have, on the exact screen they use to decide where to send a fleet.
     */
    gaps.push({
      key: 'stock',
      label: i18n.t('dossier.probeGapLabel'),
      missing: i18n.t(target.intel === 'REMEMBERED'
        ? aShip ? 'starter.dossier.probeGapAged' : 'dossier.probeGapAged'
        : 'dossier.probeGapMissing'),
      why: i18n.t(aShip ? 'starter.dossier.probeGapWhy' : 'dossier.probeGapWhy'),
      closes: 'probe',
    });
  }

  /* ── battle ─────────────────────────────────────────────── */

  const fought = rival?.lastKnownFleet && rival.lastKnownAt
    ? { fleet: rival.lastKnownFleet, atMinutes: rival.lastKnownAt.getTime() }
    : fieldedAtLeast(reports, target.id);
  if (fought) {
    facts.push({
      key: 'composition',
      label: i18n.t('dossier.compositionLabel'),
      value: i18n.t('dossier.compositionValue', { fleet: describeFleet(fought.fleet, publicSight ? true : undefined) }),
      source: 'battle',
      ageMinutes: (now - fought.atMinutes) / 60_000,
      note: i18n.t('dossier.compositionNote'),
    });
  } else if (!publicSight) {
    // A base is fought on its own field and scouted from orbit (G5): no old battle report to wait for.
    gaps.push({
      key: 'composition',
      label: i18n.t('dossier.compositionGapLabel'),
      missing: i18n.t('dossier.compositionGapMissing'),
      why: i18n.t('dossier.compositionGapWhy'),
      closes: 'battle',
    });
  }

  return { facts, gaps, range };
}

/**
 * THE ONE LINE THE COLLAPSED RAIL SHOWS.
 *
 * It used to be computed from `target.fleet` alone, and said "Never looked" for
 * anything with no telescope reading — including a world the player had probed an
 * hour earlier and fought a war with last night. That is the worst class of bug an
 * information game can have: the interface asserting ignorance the player does not
 * have, on the exact surface they use to decide where to send a fleet.
 *
 * So the headline is now drawn from everything known, in the order the facts are
 * worth: a live fleet reading first, then the most recent thing that ever looked,
 * and only then the genuine absence. `none` really does mean nothing has ever been
 * learned about this world beyond what is public.
 *
 * Returned as a shape rather than a string so it stays pure — ages are formatted
 * by the panel, which owns the clock.
 */
export type Headline =
  | { kind: 'fleet-away' }
  | { kind: 'fleet-home' }
  /** You looked, and their Veil beat your Telescope. Information, not absence. */
  | { kind: 'veiled' }
  | { kind: 'probed'; ageMinutes: number }
  | { kind: 'fought'; ageMinutes: number }
  | { kind: 'none' };

export function headline(read: Dossier, target: GalaxyPlanet): Headline {
  if (target.fleet) {
    if (target.fleet.status === 'AWAY') return { kind: 'fleet-away' };
    if (target.fleet.status === 'UNKNOWN') return { kind: 'veiled' };
    return { kind: 'fleet-home' };
  }

  const probe = read.facts.find((f) => f.source === 'probe' && f.ageMinutes !== null);
  if (probe?.ageMinutes != null) return { kind: 'probed', ageMinutes: probe.ageMinutes };

  const battle = read.facts.find((f) => f.source === 'battle' && f.ageMinutes !== null);
  if (battle?.ageMinutes != null) return { kind: 'fought', ageMinutes: battle.ageMinutes };

  return { kind: 'none' };
}

/**
 * How much to trust a line, as a word.
 *
 * Deliberately coarse. A percentage invites arithmetic the player has no way to do
 * — the underlying band is already fuzzed — whereas "roughly" and "precisely" are
 * exactly as precise as the reading deserves.
 */
export function confidenceWord(accuracy: number | undefined): string | null {
  if (accuracy === undefined) return null;
  if (accuracy >= 0.9) return i18n.t('dossier.confidencePrecise');
  if (accuracy >= 0.7) return i18n.t('dossier.confidenceGood');
  if (accuracy >= 0.5) return i18n.t('dossier.confidenceRough');
  return i18n.t('dossier.confidenceVague');
}

/**
 * Whether a reading is old enough that acting on it is a gamble.
 *
 * Twenty minutes is not arbitrary: it is `INTEL.intermittentRefreshMin`, the
 * window the telescope's own seeding uses. Inside it a reading is as fresh as the
 * game will ever let it be; past it, the fleet may have moved twice.
 */
export const isStale = (ageMinutes: number | null): boolean =>
  ageMinutes !== null && ageMinutes >= 20;
