import { ECONOMY_PROFILE, FLEET_SPEED_FACTOR, SUPPORT_ROUND_TRIP, profileBuilding, profileFlightSpeed, SETTLEMENT_CAPITAL, SETTLEMENT_FEE, SETTLEMENT_CHARGE } from './economy-profile.js';
import { RESOURCE_VALUE } from './valuation.js';
import type { BuildingId, FaultKind, InstrumentId, MobileHullId, Resources, SatelliteId } from './types.js';
import { ECONOMY_ADJUSTMENT, ECONOMY_TEMPO, rebalanceHullPrice, scalePrice } from './tempo.js';

/** Public chat is partitioned so a commander can read in the language they choose. */
export const CHAT_LANGUAGES = ['tr', 'en', 'fr', 'de', 'es', 'ja'] as const;
export type ChatLanguage = (typeof CHAT_LANGUAGES)[number];

/**
 * Every number the design can be wrong about, in one place.
 *
 * Values marked PROVISIONAL are settled by the Phase 8 playtest, not by argument.
 * Values marked INVARIANT have a stated relationship that must never be broken;
 * `test/invariants.test.ts` enforces each one.
 */

export const ECON = {
  /**
   * PRODUCTION IS `base × L × growth^L`, NOT `base × growth^L`. Economy v2.
   *
   * The shape changed, and it is the one shape change in the rewrite. It is the
   * only common form that delivers both halves of the brief from a single
   * formula: L1 → L2 MULTIPLIES OUTPUT BY 2.2, which is the day-zero dopamine a
   * fourteen-day season needs, while the MARGINAL rate decays from +120% to +16%
   * per level, which is the season brake. A pure exponential has one growth rate
   * for ever — to buy the early jump you must accept a late explosion.
   *
   * It is OGame's shape (`30 · L · 1.1^L`), re-derived for a 14-day round rather
   * than copied.
   *
   * THE GROWTH IS DERIVED, NOT PICKED. A season must carry a commander from about
   * 145/h to about 13,000/h — a 91× span over seventeen levels — and
   * `18 · g^17 = 91` gives `g = 1.100`.
   *
   * THE BASES CARRY THE CURRENT TEMPO PROFILE. Scale passive production here,
   * never in the growth terms: changing a growth term changes the economy's
   * shape, not merely its pace. Prices and storage have their own explicit tempo
   * levers so every ratio is measured rather than accidentally coupled.
   */
  /**
   * D161 MOVED ALL THREE BASES AND NOTHING ELSE. Owner instruction: alloy down a
   * tenth, crystal up a tenth, deuterium up 15%.
   *
   * Written as `132 x 0.9` rather than folded into 118.8 on purpose — the factor
   * IS the decision, and the next person to read this needs to see which way the
   * dial was turned and by how much, not a number with no history.
   *
   * WHAT IT CHANGES IN PLAY. Crystal was the resource every upgrade waited on
   * while alloy piled up unspent, and deuterium — which is also fuel, and so
   * decides whether a session can end with something in the air — was the tightest
   * of the three. The shape is untouched: same `base x L x growth^L`, same growth
   * terms, same relative ladders. Only the three heights moved.
   *
   * `crystalCostBase` IS DERIVED FROM THIS PAIR AND HAD TO MOVE WITH IT. See its
   * own note: the crystal share of an UPGRADE tracks the crystal share of INCOME,
   * or the scarce resource stops being scarce.
   */
  alloyBase: 132 * 0.9 * ECONOMY_TEMPO.passiveIncome,
  alloyMult: 1.10,
  crystalBase: 48 * 1.1 * ECONOMY_TEMPO.passiveIncome,
  crystalMult: 1.09,
  /**
   * THE THIRD PRODUCER, TRIPLED. D176, owner instruction.
   *
   * Scaled by `passiveIncome` like the other two, so a tempo change moves all
   * three together rather than leaving deuterium behind. The `× 3` is written as
   * its own factor rather than folded into the 4.15: that number was swept
   * against the ladder below and against `docs/balance.md`, and hiding a
   * threefold change inside it would leave nobody able to re-derive either.
   *
   * WHAT IT RETIRES, SAID OUT LOUD. This block used to read "the floor, never the
   * ceiling: if the two ever meet, the whole Frontier act becomes dead content",
   * and the flat 1.04 curve existed to keep the plant under the rocks. It no
   * longer does. Two craft on an isotope rock carry home about 105, and the plant
   * now reads
   *
   *   L1  10/h    L3  34/h    L6  76/h    L9  128/h    L15  271/h
   *
   * so it passes a single miner's run at level 8 and ends at about two and a half
   * times it. The rocks keep what a plant cannot copy — they are contested, and
   * they arrive in one lump a fleet has to be in position for — but they are no
   * longer the bigger number, and that is the owner's decision rather than drift.
   * `deuterium.test.ts` asserts the crossing so it cannot move unnoticed.
   *
   * THE CURVE ITSELF IS UNTOUCHED. Only the base moved, so every level rises by
   * the same factor and the ladder keeps the shape the rest of the economy was
   * measured against.
   */
  deuteriumBase: 4.15 * 1.15 * 3 * ECONOMY_TEMPO.passiveIncome,
  deuteriumMult: 1.04,

  costBase: 52 * ECONOMY_TEMPO.upgradePrice,
  costMult: ECONOMY_TEMPO.upgradeGrowth,
  /**
   * INVARIANT: the crystal share of an upgrade must track the crystal share of
   * INCOME, or the scarce resource is not scarce.
   *
   * BOTH OF THESE ARE DERIVED. `crystalCostMult` is `costMult × (crystalMult /
   * alloyMult)` and `crystalCostBase` WAS `costBase × 0.79 × (crystalBase /
   * alloyBase)` — 0.2895 against the pre-D161 pair of 48 / 132.
   *
   * D161 MOVED THE INCOME PAIR TO 52.8 / 118.8 AND THIS FIGURE STAYED. Re-deriving
   * it (0.3538, holding the charge at 0.79 of income) was tried first and refused
   * by measurement, not by taste: it pushes `producerPaybackHours('REFINERY', 1)` from 0.98 to 1.03,
   * and the first upgrade repaying inside a single session is the day-zero promise
   * the opening is built on. So the charged share falls to 0.65 of the income
   * share — still inside the 0.6–1.0 band `invariants.test.ts` enforces, and on
   * the loose side of it, which is the direction D161 was asking for: crystal is
   * supposed to have got EASIER. Below 0.6 it would start piling up unspendably,
   * and at that point the answer is the price curve, not this ratio. Two independently hand-picked multipliers drift: the shipped
   * game once ran 1.58 against a 1.55 alloy curve and the crystal cost share
   * climbed from 0.21 to 0.37 across ten levels WHILE THE INCOME SHARE FELL,
   * quietly inverting which resource was scarce. Tying it to the income curve
   * holds the ratio at 0.796 at every level, and `test/invariants.test.ts`
   * enforces exactly that.
   *
   * THE 0.79 RATHER THAN PARITY IS A PvP CONSTRAINT, NOT AN ECONOMIC ONE.
   * Charging crystal as fast as it arrives empties the stores, and an empty store
   * is nothing to raid — raid returns fell through their floor and the informed
   * archetype lost the ladder. Crystal must be spent AND worth stealing.
   *
   * CHARGED FROM LEVEL 0, unlike the shipped curve which started at 1. A crystal
   * cost that begins one rung late leaves a fresh commander watching a resource
   * accumulate that buys nothing, which is decoration rather than scarcity.
   */
  crystalCostBase: 52 * ECONOMY_TEMPO.upgradePrice * 0.2895,
  crystalCostMult: ECONOMY_TEMPO.upgradeGrowth * (1.09 / 1.10),
  crystalCostFromLevel: 0,

  /**
   * STORAGE IS `capHours + capHoursPerVault × vaultLevel` HOURS OF PRODUCTION,
   * AND THE VAULT IS THE BANK. Economy v2, and this change was FORCED.
   *
   * `upgradeCost` grows at 1.54 while a flat-hours store grows at `L · 1.10^L`.
   * THEY CROSS. Above the crossing point one upgrade costs more alloy than a full
   * store can hold, the player simply cannot buy it, and progression stops for a
   * reason nothing in the interface explains.
   *
   * THIS WAS ALREADY LIVE AND NOBODY HAD NOTICED. On the shipped curves,
   * `200 · 1.70^L` against `12 · 80 · 1.45^L` crosses at L10 — 40,320 alloy of
   * upgrade against a 39,441 alloy store — which is well inside the range a real
   * season reaches.
   *
   * Letting the store grow with the Vault fixes it with no new building and no
   * new system, and it hands the Vault a reason to exist a player can feel: how
   * big a purchase can I hold for? The active tempo curve requires 13.2 base
   * hours plus 0.88 per Vault; measured, `costAlloy / storageCap` peaks at
   * 0.906 at L20, so every legal upgrade remains reachable without suppressing
   * raidable stock behind unused headroom.
   *
   * THE PRODUCTION CAP IS STILL THE WORKS, so a bigger store is not a bigger
   * cushion for an absent commander: nothing accrues past `worksHours` while
   * nobody is collecting. A tall store is only reachable by somebody who keeps
   * emptying the works into it — which is one more thing active play buys.
   */
  /**
   * BOTH DIVIDED BY 0.9 AT D161, AND THAT IS A CORRECTION RATHER THAN A CHANGE.
   *
   * The store is denominated in HOURS OF PRODUCTION, so dropping alloy income a
   * tenth shrank every alloy store by a tenth while `upgradeCost` did not move —
   * and the crossing this whole note is about arrived immediately: at L20 an
   * upgrade cost 307,331 alloy against a 305,258 store, so the purchase became
   * unbuyable with nothing in the interface to explain it. `tempo.test.ts` caught
   * it in the same run.
   *
   * Dividing by the same 0.9 restores the measured margin exactly — `costAlloy /
   * storageCap` peaks at 0.906 at L20 again, the figure this note was written
   * against. Crystal and deuterium stores grow with it, which is the direction
   * D161 wanted anyway: a bigger store is more ore in the open, and the vault
   * floor below did not follow it up.
   */
  /**
   * D169 REPLACED THE PAIR WITH A TABLE, AND THE VAULT BECAME A REAL BUILDING.
   *
   * The store used to open at 14.7 hours before anybody built a Vault and grow by
   * 0.98 an hour after — which meant the first ten Vault levels bought about two
   * thirds of what a commander already had for free. A building whose first ten
   * levels are a rounding error on the thing they improve is a building nobody has
   * a reason to think about.
   *
   * The owner's table opens at THREE hours and reaches forty, so the Vault is the
   * whole difference between a store that holds an afternoon and one that holds
   * two days. It is priced to match — see `VAULT_PRICE` in `economy.ts`, which is
   * the same table's other half and the reason the Vault left the shared building
   * curve entirely.
   *
   * WHAT THIS COSTS, STATED PLAINLY: at Vault 0 a world now holds a fifth of what
   * it held, so the opening is far more exposed and far less able to bank for an
   * upgrade. That is the direction the owner asked for. `tempo.test.ts` still
   * refuses an upgrade no reachable store can hold — but it now measures against a
   * Vault kept ONE level behind the Core rather than three, because with this
   * table the Vault is the store and a commander who ignores it stalls.
   *
   * PAST THE TABLE the last step continues: +4 hours a level, forever, because the
   * Command Core has no ceiling and a store that stopped growing would re-create
   * the crossing this whole note exists to prevent.
   */
  storageHoursLadder: [
    3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    13, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40,
  ] as const,

  /**
   * WHAT ONE STEP OF THAT TABLE IS WORTH IN ORE. D171, owner instruction.
   *
   * THE BUG IT FIXES WAS LIVE AND THE OWNER FOUND IT: *"Depoların kapasitesi çok
   * düşmüş ya."* D169 opened the store at three hours while `collectorHours` sat
   * at ten — so the WORKS were deeper than the STORE, and a commander with no
   * Vault produced 6,697 alloy and could bank 2,009 of it. The remaining 4,688 had
   * nowhere to go: it stayed in the works, in the open, where every raid reaches
   * it. Nothing was LOST to a full store, which is why no test caught it; what was
   * lost was the point of producing.
   *
   * TWO DIALS RATHER THAN ONE REWRITTEN TABLE, and that separation is the design.
   * The ladder above is the Vault's progression — 4 hours at L1, one step a level,
   * 40 at the top — which the owner authored and which nothing may reshape. This
   * is how much ore a step is worth, which is an economy dial. Fold the scale into
   * the table and the progression is destroyed to move a number unrelated to it.
   *
   * MEASURED, AT 2.5 AGAINST A SIX-HOUR WORKS:
   *   · the works are smaller than the store at EVERY Vault level, zero included
   *     (6 against 7.5), so everything a world makes can be banked;
   *   · `costAlloy / storageCap` peaks at 0.305 rather than 0.906, so no upgrade
   *     can outgrow what a world holds — the crossing this ladder was written to
   *     prevent is now far away rather than narrowly avoided;
   *   · the vault floor stays `protectedShare` OF the store, so the protected and
   *     the RAIDABLE amounts both grow with it. A raid is worth more flying, which
   *     is the direction D161 asked for.
   *
   * 2.5 → 3.125 AT D181, a flat +25% at every level on the owner's instruction and
   * ahead of a fuller look at the economy. It lands here rather than on the ladder
   * precisely because of the separation above: the owner wants deeper stores, not a
   * different Vault. Every consequence D171 measured moves with it in the same
   * direction — the works fall further below the store, `costAlloy / storageCap`
   * falls further from the crossing, and the floor stays the same SHARE of a bigger
   * pile, so both the protected and the raidable amounts grow.
   */
  // Owner, 2026-10-13: keep resource capacity as output falls; one hour now makes less.
  storageScale: 5.25 * ECONOMY_ADJUSTMENT.producerCapacityTime,

  /**
   * A Vault kept level with a producer must hold the producer's next upgrade,
   * plus enough headroom that rounding or a small queued expense cannot turn the
   * advertised purchase window into a hard stop.
   */
  producerUpgradeStorageMargin: 1.10,

  /**
   * Hours the works hold before they STOP. D16, restored to ten at D190.
   *
   * Production does not flow into storage on its own: it fills a buffer inside the
   * Refinery and the Extractor, and when that buffer is full the works stand idle
   * until the player empties them. One tap, and they start again. Nothing is ever
   * LOST to a full works — `collect` takes `min(buffer, room)` and leaves the
   * remainder where it is — so this dial costs unmade production, never stored ore.
   *
   * TEN HOURS IS A NIGHT PLUS A MARGIN, and it is the number that decides whether a
   * working commander's midday check-in has a job. The audience is out of the house
   * for eleven hours; at twelve the check-in bought nothing, at ten the last hour of
   * the working day is only produced if somebody looked. D16 measured the same
   * figure from the other side: a commander who opens the game twice a day throws
   * away 28.8% of their production against an active player's 6.5%, and that gap IS
   * the effort gradient. Raise it to twelve and the waste goes to nearly zero — the
   * economy cutover did exactly that, and this restores it.
   *
   * IT MUST STAY SMALLER THAN THE STORE AT EVERY VAULT LEVEL, INCLUDING ZERO. That
   * is D171's rule, and the reason cutting this alone was once refused: a works
   * bigger than the store strands ore it cannot bank — a salvage haul with nowhere
   * to land on a young world, a clan share refused for want of room. Ten against a
   * Vault-0 store of 15.75 clears it at both ends; `economy.test.ts` holds the whole
   * ladder. The 2026-10-13 slowdown preserves those resource amounts; at 80%
   * output the same Works hold 12.5 hours instead of ten. The 60-day season's
   * additional 15% output cut preserves that resource capacity at about 14.706 hours.
   */
  collectorHours: ECONOMY_PROFILE.collectorHours * ECONOMY_ADJUSTMENT.producerCapacityTime,

  /**
   * THE VAULT FLOOR IS DENOMINATED IN HOURS OF THAT RESOURCE'S OWN PRODUCTION,
   * and that shape is what makes D61's bug unrepresentable.
   *
   * The shipped floor was a flat alloy figure applied to crystal as well. Crystal
   * income is about 35% of alloy income, so the same number covered 88% of a
   * young planet's crystal store and crystal was unraidable for the whole
   * opening — measured on the live shard, 13 of 26 raids took nothing at all.
   * There is no single number that can be sized against one resource and
   * misapplied to another once the floor is priced in hours.
   *
   * Deuterium's floor falls out as zero, correctly, because it has no passive
   * rate. That is not a special case any more; it is the same rule.
   *
   * INVARIANT, REPLACING `vaultMult < alloyMult`:
   *   `protectedHoursPerVault / capHoursPerVault < 0.5`
   * At most half a store may ever be safe. At 0.55 / 1.5 the protected share
   * measures 48% for a brand-new planet and 17-27% for everybody else. Nobody is
   * farmed to zero; nobody is ever unraidable.
   *
   * THE FLAT TERM BELOW IS LOAD-BEARING AND WAS MEASURED TO BE. It was removed once
   * — expressing the whole floor in hours, which is tidier — and the five-seed gate
   * refused it twice over: `TI` fell under its floor and **the informed archetype
   * stopped topping the ladder**, which is the claim the whole design rests on. A
   * young planet's two hours of production is a small number, and a galaxy where
   * the weakest worlds can be stripped to nothing is one where being present beats
   * being clever. Do not remove it again without re-running `pnpm sim`.
   *
   * It moved from 0.55 with `capHoursPerVault` because it is denominated against
   * it — a constant priced in another constant has to move with it. D161 cut it
   * again, to 0.2, on the owner's instruction that a raid must be worth flying;
   * the ratio it is measured by (0.2 / 0.889 = 0.225) is further inside the half-a-
   * store rule than the pair it replaces, not closer to it.
   *
   * The old rule guarded exactly this failure and guarded it silently: a vault
   * that compounds faster than the stock it protects eventually covers 100% of
   * storage with no other symptom. The first draft shipped 1.50 against an
   * `alloyMult` of 1.45 and killed the entire PvP economy for a whole season
   * before the simulator caught it.
   */
  /**
   * CUT A QUARTER AND A THIRD AT D161. Owner instruction: *"Yağmalanabilir miktar
   * bir şekilde artmalı. Kasa hacmini küçültsek nasıl olur?"*
   *
   * THE VAULT IS THE RIGHT DIAL FOR THAT QUESTION and the loot share is not. A
   * wider `lootDecisive` pays the attacker more for the same fight and changes
   * nothing about the defender's exposure; a lower floor changes what is AT STAKE,
   * which is the side of the trade the complaint is about — a commander flew at a
   * world showing 50,000 and came home with three hundred.
   *
   * WHAT IT MEASURES TO. Against the D161 store the protected share of a full
   * store falls from 1/6 to about 1/9 at Vault 0, and from a QUARTER to under a
   * sixth at Vault 10 — the old pair grew faster than the store it sat in, so
   * raiding got steadily worse as a season went on, which is backwards for a game
   * whose late act is meant to be its most dangerous. `raidable.test.ts` holds the
   * new ceiling; `invariants.test.ts` still holds the half-a-store rule above it.
   *
   * THE FLAT TERM IS REDUCED, NEVER REMOVED — see the paragraph below, and the
   * simulator run that refused its removal outright.
   */
  /**
   * D169: ONE SHARE OF THE STORE, AT EVERY LEVEL, AND THE INVARIANT IS NOW SHAPE.
   *
   * It was two hour figures — a flat base plus a per-Vault term — held against the
   * store by a test (`protectedHoursPerVault / capHoursPerVault < 0.5`). That test
   * existed because two independent ladders can drift, and the docblock above
   * records what happened the one time they did: a vault that compounded faster
   * than the stock it protected covered 100% of storage and killed a season's PvP
   * economy with no other symptom.
   *
   * The store is a table now, and a flat 1.65 hours against a 3-hour opening store
   * would have protected 55% of it — the exact failure, arrived at from the other
   * side. So the floor is denominated in the STORE rather than in hours: 15% of
   * whatever the Vault holds. D61's half-a-store rule and D161's fifth-of-a-store
   * ceiling are both true by construction now rather than by measurement, which is
   * the only way a derived constant stops being a trap.
   *
   * 0.15 WAS THE MIDDLE OF WHAT THE OLD PAIR MEASURED and it was measured against
   * the wrong thing. 0.10 AT D193, owner instruction, and the reason is the one
   * number this share was never checked against: THE WORKING DAY.
   *
   * The audience is out of the house for eleven hours (D188). A share of STORAGE
   * HOURS grows with the store — three hours to forty across the ladder — while
   * that absence stays eleven, so protection eventually covers the whole of it. At
   * 0.15 the crossing is Vault 11, the middle of a season, and past it a raid on a
   * world with NO DEFENCE AT ALL whose commander was at work carried home NOTHING.
   * Measured, and raising the attacker's hold to twenty-four thousand changed
   * nothing, because the hold was never the binding constraint.
   *
   * A commander learns that in two attempts and never flies a third, which is the
   * quiet death of the information layer: nobody pays for a probe to find a target
   * that cannot pay. It is also why `ARR` would not move for any economy dial —
   * fleets are not held because raids do not pay.
   *
   * AT 0.10 THE FLOOR STAYS UNDER ELEVEN HOURS AT EVERY VAULT LEVEL A SEASON
   * REACHES, so an absence is always partly exposed, and a raid returns roughly
   * half an hour of the target's production — a quarter of that again with
   * `CARGO_HOLDS` bought. It pays the fuel and the risk; it does not out-earn a
   * building, which is the whole point: this is a development game with raiding in
   * it. `raidable.test.ts` holds both halves.
   */
  protectedShare: 0.10,

  /**
   * AND IT NEVER COVERS MORE THAN A NIGHT. D193.
   *
   * A SHARE ALONE CANNOT STATE THIS RULE, which is why lowering it only moved the
   * problem: the store runs from three hours to forty and the commander's absence
   * does not, so any fixed percentage eventually covers the whole of it. At 0.15
   * the crossing was Vault 11; at 0.10 it is Vault 15. Later is not fixed.
   *
   * Eight hours is a NIGHT, and that is the promise in words: sleep and your ore is
   * safe; go to work and some of it is not. Under the eleven-hour working day D188
   * measured, so an absence is always partly exposed — at Vault 20 the store holds
   * 210 hours and eight of them are covered, which is under four per cent and
   * therefore still inside D61's half-a-store and D161's fifth-of-a-store ceilings
   * by a wide margin.
   *
   * THE VAULT DOES NOT STOP SELLING ANYTHING. Its first job is DEPTH (D190) and
   * that grows for ever; this caps only the second. A commander who wants more ore
   * out of reach buys a bigger store and keeps less of it collected, which is a
   * decision rather than a level.
   */
  protectedHoursCap: 8,
  /**
   * The floor a brand-new planet gets, in alloy, before the hours rule outgrows it
   * — cut a quarter with the two hour figures above at D161, so the opening's
   * protection moves with the rest of the vault rather than quietly becoming the
   * binding term for longer than it used to. It follows the current
   * price profile so the protected opening moves with the purchases it protects.
   *
   * It binds only below about Refinery 3. While it binds the Vault buys no extra
   * PROTECTION, so `buildingGain` switches that row to what the Vault does move —
   * the storage ceiling — exactly as the Shipyard row switches metric once its own
   * headline flattens. A row that quotes the same figure twice and still charges is
   * the one thing an upgrade screen must never do.
   *
   * The crystal figure is derived from the income ratio, never picked.
   */
  /**
   * SCALED WITH THE STORE AT D169, for the same reason as `collectorHours`.
   *
   * It is a flat alloy figure measured against a store that opened at 14.7 hours —
   * where it covered about 80% of a brand-new world's alloy, which is what makes
   * the opening survivable. Against a 3-hour store the same figure covers 390%,
   * so the floor exceeded the store and the vault protected ore the world could
   * not hold. Multiplied by the same 0.2045 the store moved by, it covers the same
   * 80% of the same young world, and the measurement it was chosen for is intact.
   */
  openingFloorAlloy: scalePrice(129, ECONOMY_TEMPO.upgradePrice),
} as const;

/**
 * Deuterium has no passive rate. The Extractor only determines how much of the
 * volatile material its works and storage can contain. D92.
 *
 * PROVISIONAL: the integration sweep may move this inside the measured 0.35–0.60
 * band, but there is one value for every player and season.
 */
export const DEUTERIUM = {
  containmentRatio: 0.5,
  /**
   * HOW MANY PLANT LEVELS ONE RESEARCH RUNG OPENS. T5 — owner's shape.
   *
   * This is the Command Core's rule said a second time, and that is the whole
   * point of choosing it: no building may pass its Core, and no plant may pass its
   * research. A player who has already met one ceiling has nothing new to learn
   * about the other, so the mechanic costs zero teaching.
   */
  plantLevelsPerResearch: 3,
  /**
   * THE PLANT COSTS A MULTIPLE OF AN ORDINARY BUILDING, STEEPEST AT THE BOTTOM.
   * D170, owner report: *"Döteryum rafinerisi level atlatmak için çok az kaynak
   * istiyor, özellikle ilk 3 5 level çok düşük."*
   *
   * It sat on the shared `upgradeCost` curve, which prices a building against the
   * ore that building helps produce — and the plant does not produce ore, it
   * produces the one resource a world cannot mine at all. Its first rungs came in
   * under a hundred alloy behind a research ladder costing thousands: the gate was
   * the research and the building was change found down the side of it.
   *
   * FIVE AT THE OPENING, DECAYING TOWARD `plantCostFloor`. The opening rungs are
   * the ones actually bought in the act where deuterium is new, so they carry the
   * whole of the change; multiplying the top of an already-steep curve by five
   * would price the resource out of the late game rather than into it. The decay
   * is geometric so the premium falls smoothly rather than stepping.
   */
  plantCostOpening: 5,
  plantCostFloor: 1.25,
  /**
   * The opening rungs pay the full five, flat, before the decay starts — the
   * owner named the first three to five levels specifically, and a premium that
   * begins decaying at L0 has already given a third of itself away by L3.
   */
  plantCostFullLevels: 3,
  /** How fast the premium decays after that. 0.85 reaches about 1.9x by L15. */
  plantCostDecay: 0.85,
  /**
   * The Frontier act begins simultaneously for the whole galaxy. D93.
   *
   * 42 → 35 hours: this is a game-clock moment, so it takes the INVERSE of the
   * ×1.20 speed factor. The act must open at the same point in the season's
   * shape, not at the same wall-clock hour.
   */
  frontierStartsAtMinutes: 35 * 60,
  /** One rich index per five-index lane, plus one extra seam every ten lanes: 11/50. D204. */
  isotopeCadence: 5,
  isotopeBonusCadence: 10,
  isotopeRate: 11 / 50,
  /** Inclusive seeded range; replaces ore rather than increasing total value. D102. */
  isotopeShareMin: 0.12,
  isotopeShareMax: 0.28,
  /** A shield must absorb this share of normal outgoing damage to reveal D95. */
  graviticDiscoveryShieldShare: 0.25,
} as const;

/** A specialist profile, not a fourth counter class. D95 · D148. */
export const SHIELD_BREAKER = {
  /** Four bonus copies plus the ordinary hit make five against a live shield. */
  bonusShieldDamageMult: 4,
} as const;

/**
 * THE OPENING GRANT. D22, and MEASURED AGAINST by D29.
 *
 * What a commander is holding the second their planet exists — and it is the ONLY
 * thing they are given. No warships arrive with the planet.
 *
 * WHY THE FLEET WENT. Twelve Wasps was 6,240 alloy of military handed over before
 * the player had made a single decision, and it made the first hour a tour rather
 * than a choice: the one thing the game asks — what do you spend on — had already
 * been answered for them, in favour of the least interesting option. A planet that
 * starts undefended is also honest about what this game is. Everyone starts that
 * way, and the bash limit already stops a developed player
 * farming a fresh one.
 *
 * THE FIGURE IS DERIVED, NOT PICKED. It is exactly the cost of the opening the
 * design wants a new commander to be able to complete in their first sitting:
 *
 *   Command Core 1 → 2      340 alloy ·  92 crystal
 *   Alloy Refinery 1 → 2    340 alloy ·  92 crystal
 *   Crystal Extractor 1 → 2 340 alloy ·  92 crystal
 *   two Wasps               520 alloy ·   0 crystal
 *   ────────────────────────────────────────────────
 *                         1,540 alloy · 276 crystal
 *
 * THE ALLOY FIGURE MOVED AT D61 AND THE ARITHMETIC DID NOT. Hull prices were
 * halved on the owner's instruction, so two Wasps cost 520 rather than 1,040 and
 * this grant is re-derived from the same four lines. It is a smaller number
 * buying exactly the same opening — not a tightening.
 *
 * THE CORE IS FIRST BECAUSE NOTHING ELSE CAN BE. No building may exceed it, and a
 * new planet holds the Core and the Refinery both at L1 — so `1 >= 1` refuses the
 * very first upgrade a commander reaches for. All three upgrades are therefore
 * mandatory in that order, and together they consume **all 276 crystal exactly**.
 *
 * SO CRYSTAL IS WHAT BINDS THE OPENING, NOT ALLOY, and that is the whole reason
 * the first session used to close with nothing in the air: the cheapest flight in
 * the game is a probe at 50 alloy and 25 crystal (D59), and after three mandatory
 * upgrades there is no crystal left to buy one. The two Wasps are the flight the
 * grant actually funds — sending them is what fills a bay, and `firstOrders` now
 * says so in as many words.
 *
 * DO NOT ENLARGE IT TO FIX THAT. Measured across EIGHT seasons at 50 players,
 * adding exactly one probe's worth (2,110 / 326) reads:
 *
 *                       informed archetype tops   RR      TAX
 *   2,060 / 276              7 of 8            1.28     0.073
 *   2,110 / 326              5 of 8            1.49     0.106
 *   3,660 / 516              3 of 5            1.17     0.075
 *
 * A looser opening genuinely improves raid returns and the tax on peaceful players
 * — everyone can act sooner — and it does so by eroding the edge the informed
 * player has. `informedArchetypeWins` is the design's central claim, so that trade
 * is refused. **The opening grant is a lever on how much thinking is worth, and
 * tightening it is the direction that favours the player who thinks.**
 */
export const START = {
  /**
   * RE-DERIVED FROM THE OPENING'S INVOICES. Economy v2.
   *
   *   Command Core 1 → 2       90 alloy · 26 crystal
   *   Alloy Refinery 1 → 2     90 alloy · 26 crystal
   *   Crystal Extractor 1 → 2  90 alloy · 26 crystal
   *   two Darts               600 alloy ·  0 crystal
   *   ─────────────────────────────────────────────
   *                           870 alloy · 78 crystal
   *
   * The figures above are historical. The derivation stays three level-two
   * upgrades plus two Darts; the owner's +30% flying-hull metal pass also applies
   * to those Darts. OPENING_BONUS keeps PLANET_START's total grant fixed.
   */
  alloy: (['CORE', 'REFINERY', 'EXTRACTOR'] as const)
    .reduce((sum, id) => sum + profileBuilding(id, 2).cost.alloy,
      2 * rebalanceHullPrice(
        Math.ceil(300 * ECONOMY_ADJUSTMENT.hullMetalPrice),
        Math.ceil(60 * ECONOMY_ADJUSTMENT.hullMetalPrice), 1,
      ).alloy),
  crystal: (['CORE', 'REFINERY', 'EXTRACTOR'] as const)
    .reduce((sum, id) => sum + profileBuilding(id, 2).cost.crystal,
      2 * rebalanceHullPrice(
        Math.ceil(300 * ECONOMY_ADJUSTMENT.hullMetalPrice),
        Math.ceil(60 * ECONOMY_ADJUSTMENT.hullMetalPrice), 1,
      ).crystal),
  deuterium: 0,
} as const satisfies Resources;

/**
 * A CUSHION ON TOP OF THE ARITHMETIC — OWNER DECISION, D58.
 *
 * `START` above is exactly what the opening COSTS, and it is spent to the last
   * crystal by the time the rehearsal ends: three mandatory upgrades and the two
   * Darts, which then leave. A commander who has just finished onboarding therefore
 * lands on a world with no ships at home, no resources, and a flight forty minutes
 * out — nothing to press, at the one moment the game has the least credit with
 * them. That is the problem this fixes and it is a real one.
 *
 * IT IS ALSO EXACTLY WHAT THE PARAGRAPH ABOVE REFUSES, and that refusal was
 * measured. The owner's call overrides it knowingly, so the evidence stays where
 * the next reader will find it rather than being quietly deleted: a looser opening
 * buys raid returns and a kinder tax by eroding the informed player's edge, and
 * `informedArchetypeWins` is the design's central claim. Watch it.
 *
 * KEPT SEPARATE FROM `START` RATHER THAN FOLDED INTO IT, for two reasons. The
 * arithmetic is load-bearing documentation — it is what explains why the first
 * three upgrades are mandatory and in that order — and it would be lost inside a
 * single larger number. And a cushion that is its own constant can be tuned, or
 * withdrawn, without re-deriving anything.
 *
 * The current 1,277-alloy planet grant is below the 5,611-alloy Vault-0 store, so
 * the works can be collected immediately. Nothing clamps stored resources
 * downward; the cap only gates what may be collected out of the works.
 */
export const OPENING_BONUS = {
  /**
   * SIZED AS FOUR HOURS OF A FRESH WORLD'S PRODUCTION, rather than picked. That
   * ties the cushion to the economy: it moves with passive production and with
   * any future rate change, and it stays the same thing — an evening's output the
   * commander did not have to wait for.
   */
  alloy: 1500 - START.alloy,
  crystal: 400 - START.crystal,
  /**
   * THE STARTING TANK. T6.
   *
   * Zero until fuel existed, because there was nothing to put in it. A world now
   * opens with enough for a real run of early launches and no way to make more
   * until it researches one — which is the chain the opening has to teach, in the
   * order it has to teach it: I have fuel · it is running out · I need a refinery ·
   * the refinery needs research.
   *
   * NOT SIZED IN LAUNCHES, sized in fuel, and `test/fuel.test.ts` holds the ratio.
   * A figure written as "ten launches" stops meaning ten launches the first time
   * `FUEL.scale` moves.
   */
  deuterium: 50,
} as const satisfies Resources;

/**
 * WHAT A NEW PLANET IS ACTUALLY CREATED WITH. One answer, four callers.
 *
 * The server writes it, the claim's idempotency guard recognises an untouched
 * world by it, the simulator opens every bot on it, and the rehearsal predicts
 * against it. Those four MUST agree: a rehearsal that predicts a different opening
 * from the one the server hands out is a screen that contradicts itself at the
 * last step, and a simulator that models a different one is measuring a game that
 * is not shipping.
 */
export const PLANET_START = {
  alloy: START.alloy + OPENING_BONUS.alloy,
  crystal: START.crystal + OPENING_BONUS.crystal,
  deuterium: START.deuterium + OPENING_BONUS.deuterium,
} as const satisfies Resources;

/**
 * WHAT A FRESH PLANET IS BUILT WITH, before the grant above is spent on anything.
 *
 * The Core and the Refinery are BOTH at 1, which is what makes the first three
 * upgrades mandatory and ordered: no building may exceed the Core, so `1 >= 1`
 * refuses the Refinery until the Core moves. That is not a quirk to be worked
 * around — it is the arithmetic the paragraph above describes, and the opening the
 * player is taught.
 *
 * IT LIVES HERE BECAUSE THREE PLACES NEED THE SAME ANSWER. The server writes these
 * rows when a planet is created, the simulator starts its bots on them, and the
 * onboarding rehearsal (D56) shows a visitor a planet that does not exist yet — and
 * a rehearsal whose opening differs by one level from the world it turns into is
 * the interface contradicting itself at the moment it asks to be trusted.
 */
export const START_BUILDINGS = {
  CORE: 1,
  REFINERY: 1,
  EXTRACTOR: 1,
  VAULT: 0,
  SHIPYARD: 0,
  /** No plant, and no research to allow one. Deuterium is earned before it flows. */
  DEUTERIUM_PLANT: 0,
  /** The base rung: room for the opening fleet, and no more. See `HANGAR`. */
  HANGAR: 1,
} as const satisfies Record<BuildingId, number>;

/**
 * HOW MUCH FLEET A WORLD MAY HOLD, AND WHAT OPENS MORE. 2026-09-18, owner design.
 *
 * Commanders held their Command Core low to stay inside the beginners' tier band
 * (`coreTier`, `ABUSE.tierBand`) and printed an unbounded fleet there. The Hangar
 * bounds a world's fleet in ROOM (`hullBulk`), and its rungs open only where a
 * development tier changes — Core 4, 7, 10, 13, 16 — so staying small now means
 * staying few. Past Core 16 rungs 7–10 are bought with resources alone.
 *
 * THE LADDER IS DERIVED, THEN FROZEN. Each rung is what the Refinery and Extractor
 * at the gate Core buy in combat hulls over a day count that widens as it climbs
 * (1 at Core 3 for the base, then 2, 3, 5, 8, 12 and 17, 23, 30, 38), deuterium
 * ignored, room averaged over the tiers that stage builds. Widening days are what
 * keep the ladder climbing: one day's output buys roughly the same room from Core
 * 7 upward because dearer tiers cost more per berth. Adjacent rungs stay within
 * ×2.6 of each other so the ±1 tier band never pits a fleet against one five
 * times its size. `test/hangar.test.ts` holds the frozen figures to the
 * derivation, so a producer retune fails there instead of moving every ceiling.
 *
 * OVERFLOW IS LEGAL. A capture, a strike or the migration can leave a world above
 * its room; nothing is deleted, the world only builds and receives nothing more.
 */
export const HANGAR = {
  /** Room per rung; index is the rung, and rung 0 (no row) reads as the base. */
  capacity: [80, 80, 180, 470, 810, 1550, 2290, 3250, 4400, 5740, 7270],
  /**
   * THE DEVELOPMENT STAGE EACH RUNG BELONGS TO; index is the rung.
   *
   * IT IS NO LONGER A PURCHASE GATE. Owner decision, 2026-09-22: a commander may raise the Hangar
   * at any Core, so a fleet-path player is not forced up the tier band to buy room they have
   * already paid for in ore (`hangarCeiling` carries the measurement that made that safe).
   *
   * What the table still answers is what a world is GIVEN rather than what it may buy —
   * `hangarSeedLevel` sizes a neutral template and a migrating world by it — and which combat tier
   * a rung is sized for, which is where `NAVY_RUNG_TIER` and the bankability reference read it.
   */
  coreGate: [0, 1, 4, 7, 10, 13, 16, 16, 16, 16, 16],
  /** The last rung a Core opens by itself; above it every rung is purchased. */
  seedTop: 6,
  /** Prices live with every other price, in `profileBuilding` — including `HANGAR_LATE_COST`. */
  maxLevel: 10,
} as const;

/**
 * WHAT AN INSTRUMENT COSTS, RELATIVE TO A BUILDING. D22, narrowed by D25.
 *
 * The four ground instruments are not rationed by anything but price — any of them,
 * in any order, at any time. A slot cap says NO; a price says *not this and that as
 * well*, which is the same trade-off without a refusal, and it stays a live
 * decision at every level. The orbit slots that D25 brought back ration SATELLITES,
 * which is a different list and a different kind of object.
 *
 * The multiplier scales `upgradeCost` at every level, so the ratio between an
 * instrument and a building is constant all season and no curve has to be
 * re-derived.
 *
 *   TELESCOPE ×3 — HARD. It sells the single most valuable fact in the game and it
 *     is the one thing the whole design is built to make you want. Something that
 *     good has to cost enough that a player feels the reach for it; free vision is
 *     the fastest way to make a fog layer decorative.
 *   RADAR · AEGIS · VEIL ×2 — MEDIUM-HARD. Each buys one real capability — warning,
 *     absorption, concealment — and none of them is the game.
 *
 * Owner call, and the ratio between the two tiers is the part that matters rather
 * than the absolute numbers.
 */
/**
 * HOW MANY BUILDING LEVELS ONE INSTRUMENT LEVEL IS WORTH. D30.
 *
 * `instrumentCost(id, L) = upgradeCost(L * this) * INSTRUMENT_COST_MULT[id]`.
 *
 * IT IS 1, WHICH IS A NO-OP — AND IT IS HERE ANYWAY, because this is the lever
 * somebody will reach for next and the map of what it does is expensive to
 * re-derive. Read the numbers below before moving it.
 *
 * THE PROBLEM IT WAS ADDED TO FIX WAS REAL AT D30. Buildings ran past L12 while
 * instruments stopped at L5 because their effect tables ended there. At parity an
 * instrument's TOP rung was therefore priced like a building's
 * FIFTH rung while the player's income sits at a building's tenth — so all four
 * instruments at maximum cost 42,219, which is LESS than a single building step at
 * L10→L11 (49,315) and about ten hours of production for a developed planet. A
 * determined player can own the entire information layer, at maximum, for ten
 * hours of output in a 336-hour season.
 *
 * THE OBVIOUS FIX IS MEASURED TO BREAK THE GAME. Eight seasons at 50 players, then
 * the five-seed gate, moving nothing else:
 *
 *   worth   four@L5    vs a L10 step   informed   gate
 *   1.0      42,219        0.86x         7/8      PASSES  (47/47)
 *   1.1      49,482        1.00x          —       TAX on 3 assertions
 *   1.2      58,194        1.18x          —       TAX + ARR
 *   1.5      96,480        1.96x         8/8      ARR on every seed + RR
 *   2.0     235,962        4.78x         8/8      ARR on every seed + TAX
 *   2.5     605,016       12.27x         7/8      ARR + RR + TAX
 *
 * WHY IT BREAKS, AND IT IS NOT THE OBVIOUS REASON. Dearer instruments do not stop
 * anyone buying them — adoption is FLAT at every value tested: 34% of the galaxy
 * owns a telescope and 100% own at least one instrument, whatever they cost. What
 * moves is where the rest of the money goes. Measured, the wealth split shifts from
 * 15% instruments / 57% buildings to 7% / 60%, and buildings are the one thing a
 * raid can never take — so the share of wealth actually at risk (`ARR`) falls
 * through its floor, and the extra production dilutes `TAX` at the same time.
 *
 * Raising the price of the un-losable thing pushes wealth into the OTHER un-losable
 * thing. That is the opposite of what the design wants.
 *
 * THE MULTIPLIER IS NOT THE ALTERNATIVE LEVER. Raising `INSTRUMENT_COST_MULT` lifts
 * the whole ladder including L1 and shuts the door D22 priced open on purpose. Note
 * `upgradeCost(0)` is unchanged by this constant whatever it is set to, so a
 * Telescope L1 stays at 600 at every value in the table above.
 *
 * WHAT WOULD HAVE TO CHANGE FIRST. `TAX` currently reads 0.100 against a floor of
 * 0.10 — it passes on the last digit, so ANY perturbation tips it, which is why
 * even 1.1 fails. Give `TAX` real headroom and this becomes measurable again.
 */
/**
 * RAISED FROM 1, AND THIS CONTRADICTS D30's MEASUREMENT. Economy v2.
 *
 * At 1, all four instruments at maximum cost less than a third of a mid-game
 * building step, so the entire information layer is bought out by day 2 — the fog
 * becomes uniform, which makes it decoration. At 2 the four cost about one L15
 * step, so owning the set is a real trade, while Telescope L1 still costs 156
 * alloy and the door D22 priced open stays open.
 *
 * D30 MEASURED THAT RAISING THIS BREAKS THE GATE — not through adoption, which is
 * flat at every price, but because it pushes wealth into the OTHER un-losable
 * holding and drops `ARR` through its floor. That measurement was taken against an
 * economy whose `TAX` sat on its floor at 0.100. This economy measures `TAX` at
 * 0.18-0.34 and `ARR` ABOVE its band, so the direction of the risk is reversed.
 *
 * THAT ARGUMENT IS REASONED, NOT MEASURED. It is the single most likely thing in
 * the rewrite to fail the five-seed gate. If it does, put it back to 1.
 */
/**
 * DEAD SINCE THE ECONOMY PROFILE LANDED, AND KEPT FOR ITS MEASUREMENTS. D187.
 *
 * `instrumentCost` no longer reads this or `INSTRUMENT_COST_MULT` below — it prices
 * every instrument from `profileIncome((level + 1) * 2)` against `2 ** level` hours.
 * The tables above are eight seasons of measurement and are the reason this is not
 * simply deleted, but nothing in the running game consults either constant.
 *
 * THE MEASUREMENT STILL APPLIES TO THE PRICE THAT REPLACED THEM, and points at the
 * open ARR problem: four instruments at L5 now cost 276,848 — MORE than the 235,962
 * the table above records as failing ARR on every seed. Re-pricing the information
 * layer is an owner decision (see `docs/balance.md`, 2026-09-10), so this is
 * reported here rather than changed.
 */
export const INSTRUMENT_LEVEL_WORTH = 2;

/**
 * THE RATIO BETWEEN THE FOUR, AND IT IS LIVE. D191.
 *
 * `instrumentCost` normalises on the cheap three, so what this actually states is
 * that a Telescope is half again a detector's price at every rung. The docblock
 * here called it dead for a release, which was true only between the economy
 * cutover and D191 restoring the read.
 */
export const INSTRUMENT_COST_MULT = {
  TELESCOPE: 3,
  RADAR: 2,
  AEGIS: 2,
  VEIL: 2,
} as const satisfies Record<InstrumentId, number>;

/**
 * THE TWO INSTRUMENTS THAT LOOK COST LESS; the Aegis and Veil stay untouched.
 * Applied last to the already-ceiled invoice. Telescope keeps a premium over Radar
 * because it identifies what the wider detector only marks.
 */
export const INSTRUMENT_COST_DISCOUNT = {
  TELESCOPE: 0.7,
  RADAR: 0.6,
  AEGIS: 1,
  VEIL: 1,
} as const satisfies Record<InstrumentId, number>;

/** Sensor-only price growth; keeps the new L6–L8 reach upgrades attainable. */
export const SENSOR_INSTRUMENT_COST_GROWTH = 1.75;

/** Owner-approved Aegis table, 2026-10-12. Opening price and per-upgrade growth. */
export const AEGIS_COST = {
  alloy: 197,
  crystal: 148,
  growth: 1.6,
} as const;

/**
 * WHAT EACH SATELLITE COSTS, AND WHAT IT DOES. D25.
 *
 * PRICED WELL BELOW THE SHIPPED RATIO, AND THAT WAS MEASURED. The shipped game
 * held the three commitments at four to five times a mid building step; these sit
 * at about half of one. Restoring the old multiple was tried — a satellite is one
 * of the few holdings `ARR` counts as AT RISK, so it looked like the lever for the
 * one metric still out of band. **It moved `ARR` by 0.006 and cost `VFR` on one
 * seed and the Core band on another.** The cheap price stays; see
 * `docs/balance.md` for the five levers that were tried and what each one cost.
 *
 * THE UPLINK IS A DOOR, NOT A COMMITMENT. It has to be reachable from what a
 * commander is holding on turn one — `test/invariants.test.ts` holds it under
 * `PLANET_START.alloy` — because the whole fog layer hangs off it.
 *
 * Four bodies in orbit, one slot each, bought once and never raised. They are the
 * planet-wide multipliers — each one changes a different number, so what you can
 * run at the same time is who you are.
 *
 * PRICED AS A COMMITMENT, NOT AS A STEP. A satellite has no ladder to climb, so its
 * whole value arrives with the purchase and its price has to match: these are
 * roughly what a mid Core level costs, which is a real evening's production.
 *
 * THE BONUSES ARE DELIBERATELY LARGE. A binary you can only own once has to be
 * felt the moment it lands, or the choice between four of them is a shrug. A tenth
 * of a percent is a spreadsheet; a quarter more production is a decision.
 */
export const SATELLITES = {
  /**
   * More of everything the works produce.
   *
   * SIX PER CENT LOOKS TIMID AND IS NOT. PROVISIONAL. A production multiplier
   * compounds twice: it raises the stock a planet holds, and the bots buy ground
   * defence as a ratio OF that stock — so a fat Foundry quietly buys Bastions as
   * well as ore. Measured across the three gate seeds, +8% and above put TURTLE on
   * top of the Dominion ladder on every one of them and +6% put GRINDER back on
   * top of all three. That is the wealth-ladder failure `docs/balance.md` was
   * written about, arriving through a satellite instead of through a score. Raise
   * this and re-run the season gate, or do not raise it.
   */
  FOUNDRY: {
    alloy: scalePrice(2000, ECONOMY_TEMPO.fixedPrice),
    crystal: scalePrice(700, ECONOMY_TEMPO.fixedPrice),
    production: 1.06,
  },
  /**
   * The comms relay the two seeing instruments hang off.
   *
   * It gates the Telescope and the Radar, which is the one place a satellite is
   * allowed to gate anything: it is what makes the FIRST slot a real decision — do
   * you open your eyes, or do you take production, or speed for your drills.
   */
  /*
    PRICED BY HAND AT D209, owner instruction: 1,000 alloy and 500 crystal, built in
    five minutes (`UPLINK_BUILD_MINUTES`). It was 50 / 25 off the gateway tempo —
    cheap enough that the fog layer's door cost nothing but the slot. It still
    stays inside a commander's opening store (`invariants.test.ts`).
  */
  UPLINK: {
    alloy: 1_000,
    crystal: 500,
  },
  /** Services every mining craft the planet owns: bigger hold, faster crossing. */
  DERRICK: {
    alloy: scalePrice(2200, ECONOMY_TEMPO.fixedPrice),
    crystal: scalePrice(800, ECONOMY_TEMPO.fixedPrice),
    hold: 2,
    speed: 1.5,
  },
  /** A navigation beacon. Every fleet that leaves here flies faster. */
  BEACON: {
    alloy: scalePrice(3000, ECONOMY_TEMPO.fixedPrice),
    crystal: scalePrice(1000, ECONOMY_TEMPO.fixedPrice),
    speed: 1.2,
  },
} as const;

/**
 * THE UPLINK'S BUILD TIME, IN MINUTES, BEFORE AI ROBOTS. D209, owner instruction.
 *
 * Every other satellite is quoted off its price (`buildMinutes`); the Uplink is the
 * one the owner set by hand. `satelliteMinutes` is the only reader, and it still
 * applies the Construction queue's robot discount (D198 — no exceptions).
 */
export const UPLINK_BUILD_MINUTES = 5;

/** Every satellite has a price, and the map is total. Checked, not assumed. */
const _priced: Record<SatelliteId, { readonly alloy: number; readonly crystal: number }> = SATELLITES;
void _priced;

/**
 * HOW LONG A THING TAKES TO BUILD. Economy v2, and it overrides D4.
 *
 * D4 ruled out build timers and its reasoning was sound AT THE TIME: a timer is a
 * weak return hook and a permanent temptation to sell speed-ups. That was measured
 * against forty-minute flights. Since D63 a raid is a round trip a player can sit
 * through, and CLAUDE.md already records Design Law #6 — *every session must end
 * with something in flight* — as needing re-deriving because the long clock it hung
 * on is gone. **A build queue is the clock that replaced it**, and it is the one
 * pacing mechanism that touches neither the fog, nor combat, nor the ladder.
 *
 * D4'S SECOND ARGUMENT SURVIVES AND CONSTRAINS THIS TABLE. Instant construction is
 * what makes panic defence possible, and `docs/balance.md` sells the radar as *the
 * window to ARM*. So `defence` is not a flourish — it is DERIVED from that promise:
 *
 *   INVARIANT: one ground gun must finish faster than a Radar L3 warning at the
 *   median raid distance. Measured, a Thorn at Shipyard 0 takes 45 seconds against
 *   a 2.0-minute L3 warning, and about eight fit inside an L5 one.
 *
 * TIME IS PRICED IN RESOURCES, which is why there is no per-level table. A constant
 * priced in another constant moves with it, so no price change can ever leave a
 * build time behind, and one formula covers buildings, instruments, satellites,
 * hulls, ground defence and research.
 *
 * THROUGHPUTS ARE CALIBRATED SEPARATELY. Construction, research, the shipyard and
 * emergency defence each make a different gameplay promise; one global speed
 * factor cannot preserve all four.
 */
export const BUILD = {
  /** Resource units per minute. `min(capMinutes, costTotal / throughput)`. */
  conBase: ECONOMY_TEMPO.constructionBase,
  conPerCore: ECONOMY_TEMPO.constructionPerCore,
  yardBase: ECONOMY_TEMPO.yardBase,
  yardPerYard: 0.35,
  defBase: ECONOMY_TEMPO.defenceBase,
  defPerYard: 0.35,
  /** Research is deliberate work, not assembly. */
  researchTimeMult: ECONOMY_TEMPO.researchWork,
  /**
   * The authored eight-hour work ceiling follows the shared timer dial:
   * 585 minutes × 1.15 = 672.75 minutes before robots, including capped orders.
   */
  capMinutes: ECONOMY_TEMPO.buildCapMinutes * ECONOMY_ADJUSTMENT.buildTime,
  /**
   * How many orders may be pending in ONE queue. There are two — construction and
   * the yard — and they run independently.
   */
  queueDepth: 3,
  /**
   * What cancelling gives back.
   *
   * NOT A CONVENIENCE NUMBER — it prices an exploit. Resources committed to a queue
   * are out of a raider's reach, so "dump everything into the queue when the radar
   * fires" is a real defensive play. Three slots cap how much can be hidden and
   * half the value is the fee for undoing it. The alternative — making queued
   * resources raidable — costs a whole new concept for one edge case.
   *
   * An order the SERVER abandons refunds in full; that is a fault, not a choice.
   */
  cancelRefund: 0.5,
} as const;

export const COMBAT = {
  /** Combat v3, owner 2026-10-25: eight rounds; retreats after rounds 1–7 only. */
  rounds: 8,
  /**
   * One target per shot (combat v3). A shooter takes the class it counters first, then
   * neutral, then the class that counters it, at random within a class; a kill carries
   * the overflow, at base value, to the next target chosen by the same rule. Spreading a
   * shot over many targets made the result depend on ship count (3 ships hit everyone,
   * 100 ships a tenth), which the owner's "same power, different count" test forbids.
   */
  targetsPerShot: 1,
  /**
   * SAVAŞ TEMPOSU. Every hit in a battle is scaled by one factor, fixed at entry, so the
   * geometric mean of the two sides' per-round loss (fire ÷ the other line's hit points)
   * is this share. Hull profiles kill 5× apart: without it a Cataclysm mirror ended in one
   * round and a Citadel mirror never, and retreat worked for one and not the other.
   * Counters, research and the ratio between the sides are untouched.
   */
  tempo: 0.2,
  /** KRİTİK HASAR: a ship hit this round below this hull share breaks apart with chance 1 − share. */
  criticalBelow: 0.7,
  /**
   * ÜSTÜNLÜK TÖRPÜSÜ, owner K1: the stronger side's fire × R^−exponent, R the battle-entry
   * matchup ratio, the exponent read by linear interpolation over `ratios` and 0 past the
   * last. Natural rules let the stronger side lose almost nothing (1:2 → 3%) because the
   * retreating weak side takes its fire home with it; the exponents are fitted
   * (tools/combat-v3-calibration.ts) so it loses the owner's share instead. Never above 2,
   * where the stronger side would lose a larger share per round than the weaker; fading
   * out past the 3× fleet escape so a crushing fleet still wins.
   */
  handicap: {
    ratios: [1, 1.2, 1.4, 1.6, 1.8, 2, 2.5, 3, 4],
    // Fitted 2026-10-26 to 63/48/37/27/19/10/5% strong loss, eased wherever any scenario would
    // have the weaker side out-trade the stronger one (owner K8): never more than the weaker
    // side in absolute terms. What it then measured is `outcomeTargets.strongLost`.
    exponents: [1.35, 1.35, 1.3, 1.35, 1.35, 1.25, 1.3, 1.2, 0],
  } as { readonly ratios: readonly number[]; readonly exponents: readonly number[] },
  /** Tier edges by the WEAKER side's matchup power: 0–25k, 25–100k, 100–300k, 300k+. */
  retreatTiers: [25_000, 100_000, 300_000],
  /** Matchup ratios the retreat table is anchored at; read by linear interpolation. */
  retreatRatios: [1, 1.2, 1.4, 1.6, 1.8, 2, 2.5, 3],
  /**
   * SAVAŞ İÇİ KAÇIŞ, per tier per ratio: a weak ship at or below `threshold` of its hull
   * leaves with `chance` at each round end. The 1:1 column is both sides'; the stronger
   * side's chance fades to nothing by 1:1.2. Fitted by tools/combat-v3-calibration.ts to
   * the owner's table: the weak side keeps 10/15/20/25% at 1:1 by tier, then 20, 25, 30,
   * 40, 50% to 1:2 and 60, 70% at 1:2.5 and 1:3 (docs/evidence/combat-v3-calibration-2026-10-26.json).
   */
  retreatWindows: [
    [{ threshold: 0.30, chance: 0.05 }, { threshold: 0.60, chance: 0.60 }, { threshold: 0.60, chance: 0.85 }, { threshold: 0.60, chance: 0.90 },
      { threshold: 0.75, chance: 0.65 }, { threshold: 0.75, chance: 0.90 }, { threshold: 0.90, chance: 0.70 }, { threshold: 0.90, chance: 0.90 }],
    [{ threshold: 0.60, chance: 0.05 }, { threshold: 0.60, chance: 0.65 }, { threshold: 0.60, chance: 0.85 }, { threshold: 0.60, chance: 0.95 },
      { threshold: 0.75, chance: 0.70 }, { threshold: 0.75, chance: 1.00 }, { threshold: 0.90, chance: 0.70 }, { threshold: 0.90, chance: 0.90 }],
    [{ threshold: 0.75, chance: 0.15 }, { threshold: 0.60, chance: 0.65 }, { threshold: 0.60, chance: 0.90 }, { threshold: 0.75, chance: 0.50 },
      { threshold: 0.75, chance: 0.85 }, { threshold: 0.90, chance: 0.70 }, { threshold: 0.90, chance: 0.75 }, { threshold: 1.00, chance: 0.50 }],
    [{ threshold: 0.75, chance: 0.25 }, { threshold: 0.60, chance: 0.95 }, { threshold: 0.60, chance: 0.85 }, { threshold: 0.60, chance: 0.95 },
      { threshold: 0.75, chance: 0.85 }, { threshold: 0.90, chance: 0.65 }, { threshold: 0.90, chance: 0.80 }, { threshold: 1.00, chance: 0.50 }],
  ] as readonly (readonly { readonly threshold: number; readonly chance: number }[])[],
  /** The stronger side stops retreating at this ratio. */
  strongRetreatUntil: 1.2,
  /**
   * THE OWNER'S TABLE (2026-10-25) the windows and the handicap are fitted to: on average, the
   * share of its fleet the weaker side keeps and the share the stronger side loses, by entry
   * ratio. At 1:1 both sides keep their tier's even share.
   *
   * STRONG LOSS REDRAWN 2026-10-26 (owner K8). The first column (80/65/50/40/30/15/8%) was a
   * share of a fleet R times the weaker one, so from 1:1.2 to 1:2 the stronger side lost ~1.2×
   * what the weaker side did — attacking a bigger fleet paid. The fit aimed at 95% of the weaker
   * side's loss at 1:1.2 falling to half at 1:3 (63/48/37/27/19/10/5%), with no scenario allowed
   * past 100%; that guard eased the handicap, so the column is what the held-out validation
   * measured (docs/evidence/combat-v3-calibration-2026-10-26.json) — the attack sheet shows it.
   */
  outcomeTargets: {
    evenKept: [0.10, 0.15, 0.20, 0.25],
    ratios: [1.2, 1.4, 1.6, 1.8, 2, 2.5, 3],
    weakKept: [0.20, 0.25, 0.30, 0.40, 0.50, 0.60, 0.70],
    strongLost: [0.54, 0.39, 0.30, 0.22, 0.13, 0.08, 0.03],
  } as { readonly evenKept: readonly number[]; readonly ratios: readonly number[]; readonly weakKept: readonly number[]; readonly strongLost: readonly number[] },
  shipShieldFraction: 0.25,
  varianceMin: 0.92,
  varianceMax: 1.08,

  /** Counter cycle: SKIRMISHER ▸ BULWARK ▸ LANCE ▸ SKIRMISHER. */
  strongMult: 1.6,
  weakMult: 0.625,

  /**
   * Value-loss share below DECISIVE that still earns a partial haul.
   *
   * LOWERED 0.45 → 0.42 AT D62, on the owner's instruction to tip the odds a
   * little toward the attacker. It is the only honest lever for that: the variance
   * band is locked at ±8% (below it randomness drowns the intel layer, D8) and the
   * counter cycle is what makes composition a decision. This number is the one
   * that DEFINES whether an attack counted — a raid that breaks 42% of the
   * defending fleet now comes home with a partial haul instead of nothing at all.
   *
   * 0.38 WAS TRIED FIRST AND REFUSED BY THE MEASUREMENT. A lower bar helps the
   * BLIND attacker more than the informed one — an informed attacker already picks
   * fights it wins outright — and at 0.38 the informed archetype lost the ladder
   * again, which is the claim the whole design rests on. 0.42 keeps it.
   *
   * IT CHANGES ALMOST NOTHING TODAY, and that is worth writing down. Measured on
   * the live shard: 30 DECISIVE against 1 REPELLED, because the whole galaxy is
   * defended by 22 Wasps and one Thorn and almost nobody has a shield. The
   * attacker already wins 97% of the time. This is a lever for the point where
   * people start building defence, not for this week.
   */
  partialThreshold: 0.42,
  /**
   * RAISED AT D61 — 0.5 → 0.65 and 0.25 → 0.35. Owner instruction: the game is
   * PvP-first and winning a fight has to feel like winning one.
   *
   * `docs/balance.md` records the loot dial as INERT, and that finding stands: it
   * was tried as a way to change WHO wins a season and it does not, because what a
   * loss costs cannot fix what an attack achieves. That is exactly why it is the
   * right dial to move here. The complaint was never about the ladder — it was
   * that a commander sends a fleet, wins, and is handed 22 resources. Inert on the
   * outcome is precisely what makes it safe to spend on the reward.
   */
  /**
   * 0.65 → 0.70. The brief asked for a high rate because the game is PvP-first,
   * and `docs/balance.md` records the loot dial as INERT on who wins a season —
   * which is precisely what makes it safe to spend on reward feel.
   *
   * The 2026-09-18 cut to 0.60 is 14.3% less than the previous 0.70. The partial
   * share moves from 0.35 to 0.30 with it, preserving its half-sized payout.
   * Successive decisive raids now take 60%, then 24%, then 9.6% of the original
   * exposed pile, with no cooldown table or extra state.
   */
  lootDecisive: 0.60,
  lootPartial: 0.30,

  /**
   * PROVISIONAL. How much of an UNCOLLECTED buffer a raid can take, relative to
   * what it takes from storage. D16.
   *
   * Ore still sitting in the works is half as easy to carry off as ore in the
   * store. Not free, and not safe.
   *
   * Both extremes were rejected for the same reason: they remove a decision.
   * Full immunity would make the Vault pointless and would teach every player to
   * leave everything uncollected, which deletes the raidable stock the whole PvP
   * economy is built on (D13). Full exposure would make collecting a chore with no
   * upside rather than a choice. At a half share, "empty the works before you
   * close the app" costs you nothing but a tap and buys you real cover — and
   * forgetting costs you something without wiping you out.
   */
  lootBufferShare: 0.5,

  /**
   * Share of destroyed ground defence rebuilt free from wreckage.
   *
   * With consumable defence the simulator resolved ~95% of attacks as DECISIVE,
   * and if blind raiding never fails there is nothing for information to reduce.
   * Only safe because the ladder is Dominion — under a wealth ladder, durable
   * defence recreates the turtle exploit.
   */
  defenceSalvage: 0.6,

  /**
   * HOW LONG A LANDING TAKES. D44, owner's figure.
   *
   * A fleet reaches its target at `arriveAt` and the outcome is settled ten
   * seconds later. In between, the squadron is over the world firing on it — that
   * is the whole of the engagement, and it is the only moment in the game a player
   * can watch a decision they made forty minutes ago actually land.
   *
   * IT IS A REAL SERVER WINDOW, NOT AN ANIMATION LENGTH, and that distinction is
   * the point. If the battle resolved at `arriveAt` and the client merely played
   * something afterwards, the picture would be a re-enactment of a fact already
   * recorded — and the ten seconds would be a lie about when the fleet fought.
   * Instead `mission_arrival` is scheduled at `arriveAt + this`: the mission is
   * genuinely still `in_flight`, the ships are genuinely still committed, and
   * nothing has been decided. The client draws the state; it does not invent it.
   *
   * WHY IT IS SAFE AGAINST EVERYTHING THE WINDOW TOUCHES. It cannot be used to
   * dodge a raid — a launched fleet cannot be recalled and the defender may not
   * act inside it either, because nothing they could do lands in ten seconds. It
   * does not move the radar ladder, which warns at `arriveAt − lead` and is
   * unchanged. And it is far below the granularity of every clock the player
   * reads: ETAs are whole minutes.
   *
   * SECONDS, NOT MINUTES, because it is the one duration in the game shorter than
   * a minute and rounding it into the travel model would make it either free or
   * an entire minute of standing still.
   */
  engagementSeconds: 10,
} as const;

/**
 * A FLIGHT IS DISTANCE AND SPEED. NOTHING ELSE. D121.
 *
 * THE LAUNCH OVERHEAD IS GONE, AND WITH IT A WHOLE SYSTEM. There were three of
 * them — `TRAVEL.baseMinutes` at 1 minute for warships, `PROSPECTOR.launchMinutes`
 * at 0.13 for drills, and a third about to be added for probes — each with its own
 * travel function, and the only rule binding them was "do not let a craft read the
 * wrong one" (D48). Three constants, three functions and a hazard, in service of a
 * flat charge added to every leg.
 *
 * WHAT IT WAS FOR, AND WHY NEITHER REASON SURVIVED.
 *
 *   · WEIGHT. A fleet does not reach cruise instantly. True, and it read as 8% of
 *     a raid, which is to say it read as nothing. Nobody has ever made a decision
 *     because of it.
 *   · THE MINING LEAD. D48's argument, and the serious one: the rock keeps moving
 *     while the craft is on the pad, so the overhead widens the angle a drill has
 *     to aim ahead by. But it never CREATED that angle — the rock also moves for
 *     the whole flight, which is what makes interception a solve rather than a
 *     straight line. Removing the overhead narrows the lead; it does not delete
 *     the decision. The generated-field sweep in `invariants.test.ts` still finds
 *     every rock reachable through 90% of its life with the term at zero.
 *
 * WHAT FORCED IT was the probe. Three speed increases in a row — ×4, ×12, ×36 —
 * each moved a term that was already small, because at 36× a Wasp the fixed minute
 * was 86% of the flight and no speed divides a constant. The choice was a third
 * overhead constant or none, and none is the one that removes a system.
 *
 * WHAT IT COSTS, MEASURED. Round trips on a typical neighbourhood leg shorten by
 * 7–14%: Wasp 14.6 → 12.6 minutes, Lance 18.4 → 16.4, Bulwark 27.2 → 25.2, Hauler
 * 21.3 → 19.3. The heavier the hull the smaller the share, so the composition
 * decision D63 was protecting gets slightly SHARPER rather than flatter.
 *
 * `distanceFactor` stays. It is the tempo dial — the one number that scales every
 * flight in the game against the map — and it is a multiplier, so a speed change
 * moves through it instead of being swallowed by it.
 */
export const TRAVEL = {
  distanceFactor: ECONOMY_PROFILE.distanceFactor,
  /**
   * HOW LONG A COMMANDER MAY CHOOSE TO STAY IN THE AIR. Owner decision, 2026-09-21.
   *
   * Twelve hours is a night and a working day, which is exactly the player this item is for:
   * the chat logs lose people when their FLEET dies, not when their mines are emptied, and the
   * ones losing it are asleep or at work when the raid lands.
   *
   * IT IS A CEILING ON THE CHOICE, NEVER ON THE FLIGHT. A crossing of a thousand-seat galaxy can
   * already run past this at full speed; `allowedPaces` therefore never refuses full speed. Without
   * the ceiling the slowest rung turns any distance into indefinite safety — a fleet parked in
   * space is a fleet removed from the game while its owner still owns it.
   */
  pacedFlightCapMinutes: 12 * 60,
} as const;

/**
 * HOW MUCH OF A CRAFT'S MOTION THE GALAXY IS TOLD, AND HOW OFTEN IT IS ASKED.
 *
 * These three used to be private constants inside the server's traffic
 * projection, and one of them silently referred to a number that lives on the
 * CLIENT — the poll interval. When that interval moved, nothing here moved with
 * it, and the result was the largest fog leak in the intel layer.
 *
 * WHAT WENT WRONG, because it is the reason this block exists. A published window
 * is floored at "one refetch" so a craft never freezes between reads. The floor
 * was written as a flat sixty seconds, which was the poll interval at the time. A
 * probe's whole flight is between three and sixty-two seconds (D121 made it
 * thirty-six times a fleet's speed), so the floor covered ALL of it — and a window
 * clamped to the arrival has the DESTINATION as its far end. Every probe in the
 * game therefore published the world it was flying to, to everyone who could see
 * it, for its entire life. Its return leg published the scout's home the same way,
 * which is precisely what Radar L5 is sold for.
 *
 * The floor is the refetch cadence, so it is written down once and both sides read
 * it. D63's lesson, applied to the third constant it had not reached yet: a rule
 * measured in absolute time breaks when speeds change; a rule measured against the
 * thing it is actually about does not.
 */
export const TRAFFIC = {
  /**
   * How often a client asks for the contact list, in milliseconds.
   *
   * NOT A SAFETY NET, unlike every other read's interval. Under the three-zone
   * model a craft outside the caller's circles is not in the payload at all, so
   * when it crosses in the client holds no record to solve a crossing instant
   * from. Nothing can announce that without telling the caller something is coming
   * before it arrives, so this asks often enough that the entry is not felt.
   */
  refreshMs: 5_000,

  /**
   * How far ahead a contact's motion is published, in minutes.
   *
   * Long enough that a missed read does not freeze a craft mid-flight, and short
   * enough that the window is a heading rather than a route.
   */
  bearingMinutes: 4,

  /**
   * AND NEVER MORE THAN THIS SHARE OF WHAT IS LEFT TO FLY. D63.
   *
   * The ceiling above is an absolute duration, and an absolute duration stops
   * being a heading the moment flights get shorter than it. Expressed as a share
   * so it holds at any speed: whatever the tempo, an observer is shown where a
   * craft will be part of the way from here, never where it stops.
   */
  bearingShare: 0.5,
} as const;

export const INTEL = {
  /**
   * WHAT A WORLD CATCHES WHEN ITS RADAR MATCHES THE SCOUT'S SHIPYARD. Owner's figure.
   *
   * Detection is a RACE, not a threshold: `base + slope * (radar - shipyard)`. The
   * base is therefore what a defender catches against an equally developed scout,
   * and — because a missing radar reads as level 0 — it is also what a world with
   * NO radar at all catches from a beginner. It was 0.25, which made the first two
   * rungs of the ladder feel like they unlocked nothing: a quarter of every probe
   * was already being caught by hardware nobody had bought.
   *
   * At 0.15 the bare world still notices SOMETHING, which is deliberate — the
   * `scan_detected` notification is what teaches a new commander that the Radar
   * exists at all (Design Law #2) — but noticing is now the exception rather than
   * the rule, and the instrument is what turns it into a habit.
   */
  detectBase: 0.15,
  /**
   * AND THE STEP PER LEVEL, CHOSEN SO THE LAST RUNG STILL SELLS SOMETHING. D36.
   *
   * `detectMax` is 0.80, so a slope of 0.13 reaches the probability ceiling at L5:
   * `0.15 + 5 * 0.13 = 0.80`. L6–L8 continue buying physical reach.
   * The old 0.18 saturated at L4 — `0.15 + 4 * 0.18 = 0.87`, clamped — which meant
   * Radar 5 bought nothing over Radar 4 against half the galaxy. That is the exact
   * failure `INSTRUMENT_MAX_LEVEL` exists to prevent, arriving through the clamp
   * instead of through the table length.
   */
  detectSlope: 0.13,
  detectMin: 0.05,
  /**
   * AND NOBODY EVER CATCHES EVERYTHING. Owner's figure, lowered from 0.95.
   *
   * A one-in-five chance of getting away is what keeps scouting a decision against
   * a fortified world rather than an arithmetic refusal. It also leaves the Veil
   * and the Shipyard something to buy at the top of the ladder.
   */
  detectMax: 0.80,

  accuracyBase: 0.55,
  accuracySlope: 0.12,
  accuracyMin: 0.3,
  /**
   * NO PROBE READS EXACTLY. Owner, 2026-10-25 (combat v3): counts, class shares and research
   * are always ranges, at best ±20% / ±10 points / a two-level window. The slope is
   * unchanged, so a Shipyard three rungs over the Veil already reads at the ceiling.
   */
  accuracyMax: 0.80,

  /**
   * WHAT A PROBE CAN TELL ABOUT THE SHAPE OF A WALL. D199.
   *
   * A par probe — the sending Shipyard level with the target's Veil — names the
   * class holding the majority; one two rungs ahead reads the whole split, the
   * same bar `DEATH_STAR.probeVisibilityAccuracy` sets for seeing a weapon on the
   * pad. Anything weaker reads no shape at all.
   */
  classMajorityAccuracy: 0.55,
  classSharesAccuracy: 0.75,
  /** "Mostly Bulwark" means MORE than half the firepower. Exactly half is no majority. */
  classMajority: 0.5,
  /** The split is printed in these steps and always adds up to a hundred. */
  classShareStep: 10,

  /** Clarity 0: a reading refreshes at most this often... */
  intermittentRefreshMin: 20,
  /** ...and this share of refreshes are silently dropped. */
  intermittentDropRate: 0.25,
  /** Clarity −1: reads UNKNOWN this often. */
  degradedUnknownRate: 0.7,

  /**
   * HOW FAR A RADAR REACHES, in game units, by level. D49, owner's ladder.
   *
   * THIS REPLACES A COUNTDOWN, and the replacement is the whole point. The radar
   * used to fire at `arriveAt − lead` off a table of minutes, which made its
   * effective REACH depend on the attacker's hull rather than on the defender's
   * instrument: at the old top rung of twelve minutes it caught a Wasp fleet 460
   * units out and a Bulwark fleet 210, so the heaviest, most dangerous thing in
   * the game was also the thing a radar saw latest. That is backwards.
   *
   * A RADIUS FIXES BOTH HALVES AT ONCE. The warning fires when the fleet crosses
   * inside the circle, so how much NOTICE it buys falls out of how fast the fleet
   * is moving: a Bulwark siege crossing the same shell as a Wasp swarm hands over
   * twice the minutes, because it takes twice as long to cover the distance. So
   * surprise is something an attacker BUYS WITH SPEED.
   *
   * EVERY RUNG NOW REACHES, AND THAT IS THE CHANGE. Indices 0–2 used to be zero,
   * inherited verbatim from the pre-D49 ladder where fleet warning began at L3.
   * The consequence was two rungs that sold almost nothing — a slightly better
   * probe-catch roll and a compass bearing in a log — for 1,100 alloy, while the
   * disc stayed empty for every commander below Radar 3. Under the three-zone
   * model (see `sensorZone`) the radar circle is what makes the galaxy VISIBLE at
   * all, so a rung with no radius is a rung with no product.
   *
   * AND IT OUT-REACHES THE TELESCOPE AT EVERY LEVEL, which is the owner's rule and
   * was not true before: Radar 4 reached 1,500 against a Telescope 4 that saw
   * 1,525, so the instrument that trades detail for range was the narrower of the
   * two. An instrument that detects must reach further than one that identifies,
   * or the ring it draws is inside out.
   *
   *     level   telescope   radar   margin
   *       1       1,425     1,800     +375
   *       2       1,725     2,175     +450
   *       3       1,875     2,550     +675
   *       4       2,175     2,850     +675
   *       5       2,400     3,300     +900
   *       6       3,750     4,350     +600
   *       7       5,100     5,400     +300
   *       8       6,600     6,600        0
   *
   * BOTH LADDERS TAKE THE SAME FACTOR AS THE RADIUS. L8 keeps reaching the full
   * authored span while the lower rungs retain the same share of the map.
   */
  radarRange: [0, 2700, 3262.5, 3825, 4275, 4950, 6525, 8100, 9900] as readonly number[],

  /**
   * HOW FAR A RADAR KNOWS SOMETHING IS COMING FOR YOU. D126, MERGED FOR NOW.
   *
   * These were two circles with two different jobs, and the split is a real design
   * decision that is being TEMPORARILY collapsed on the owner's instruction while
   * the visibility engine is rebuilt — one circle is one thing to draw, one thing
   * to explain and one thing to test.
   *
   * WHAT THE SPLIT WAS FOR, so it can be put back deliberately rather than
   * rediscovered. The wide circle said "something is coming" and carried NO CLOCK;
   * the tight one said "and it lands in fourteen minutes". Notice is
   * `oneWay × min(1, range / distance)`, so a circle wider than a typical leg
   * hands over the ENTIRE flight — and `docs/balance.md` puts the 10th nearest
   * world at 707 units and the 25th at 994. At 2,200 that minimum saturates for
   * the whole neighbourhood, so every local raid is now fully telegraphed and the
   * raidable store the PvP economy stands on (D9, D13) is exposed.
   *
   * THAT COST IS ACCEPTED FOR NOW AND IS NOT A BUG. Splitting the two again is
   * editing this one table back to a tighter ladder — nothing else in the codebase
   * assumes they are equal, because both functions are still separate.
   */
  radarContactRange: [0, 2700, 3262.5, 3825, 4275, 4950, 6525, 8100, 9900] as readonly number[],

  /**
   * PROVISIONAL. How far a telescope can see, in game units, by level. D18.
   *
   * The galaxy has radius 4,500, so the furthest two worlds can be 9,000 apart.
   * The raw table remains the watch-slot ladder; moving-contact sight is separately
   * floored and capped by `sensorReach` below.
   *
   * This is the constraint the shipped version was missing entirely. Distance
   * decided how long a fleet took to arrive but never decided what you were
   * allowed to KNOW, so a brand-new commander could read the far rim of the galaxy
   * as easily as the planet next door. Range is what makes "who are my neighbours"
   * a real question, and what makes the far half of the disc something you have to
   * earn your way into rather than something you already have.
   */
  /**
   * IT ENDS AT A NUMBER NOW, AND IT USED TO END AT `Infinity`.
   *
   * The top rung was unbounded because this table originally only decided WATCH
   * RANGE — how far a slot may be pointed — and slots are rationed by count and
   * cooldown rather than by distance (D18). Reading the same table for traffic
   * sight quietly turned it into "one maxed Telescope identifies every craft in
   * the galaxy for the rest of the season", which is why `SENSOR.maxRadius` was
   * bolted on top as a cap.
   *
   * A cap over an infinity is two statements of one limit, and they drifted: the
   * L4 rung sat at 1,525 while the cap was 1,800, so the last rung of a five-rung
   * ladder bought 275 units. The ceiling is the owner's figure and the ladder is
   * spread to reach it, so every rung buys a real step and the table says its own
   * ceiling out loud.
   */
  telescopeRange: [0, 2137.5, 2587.5, 2812.5, 3262.5, 3600, 5625, 7650, 9900] as readonly number[],

  /**
   * PROVISIONAL. Hours a telescope slot is locked after being RE-POINTED. D18.
   *
   * Assigning a slot that is empty is free — the cost is switching, not looking.
   *
   * Without this the fog was optional. A Telescope L1 has one slot and re-pointing
   * it was instant and free, so a player could read the fleet status of all two
   * hundred planets in half a minute by moving that one slot down the list. Every
   * word in D6 about a clarity gradient producing judgement assumed you had to
   * CHOOSE who to look at, and nothing in the code made you.
   *
   * Scaled by level rather than flat, on the owner's decision: a low telescope is
   * both narrow and slow to re-aim, and levelling buys slots, range and agility at
   * once. That is what lets it compete with levelling anything else.
   */
  /**
   * SCALED DOWN AT D63, from [0, 24, 20, 15, 10, 6].
   *
   * The cooldown exists so choosing who to watch costs something. It still does —
   * but at twelve-minute round trips six hours was thirty raids long, so a player
   * picked one target and the galaxy turned over completely before they were
   * allowed to look anywhere else. These keep the "several flights" weight the
   * ladder was designed with.
   */
  /**
   * WHOLE HOURS, AND THAT IS A CONSTRAINT RATHER THAN A COINCIDENCE.
   *
   * The first draft of this ladder read `[0, 4, 3, 2, 1.5, 1]`, and `gains.ts`
   * hands the figure straight to `{{hours}}` — which i18next stringifies with
   * `String()`, so a Turkish player upgrading to Telescope L4 was shown "1.5 saat"
   * where the language writes "1,5". Every number a player reads is supposed to go
   * through `format.ts` for exactly that reason. Five whole hours down to one keeps
   * five distinct rungs and takes the decimal out of the problem entirely.
   */
  telescopeCooldownHours: [0, 5, 4, 3, 2, 1, 1, 1, 1] as readonly number[],
} as const;

/**
 * WHAT A COMMANDER CAN SEE MOVING, AND WHAT A SILHOUETTE SAYS. D123.
 *
 * THE GALAXY WAS PAYING FOR THE INTEL LADDER AND KEEPING THE CHANGE. `traffic.ts`
 * wrote the failure down before it happened — "a departure is visible now and was
 * not before, and a composition is readable where it used to cost Radar L4… this
 * is the first thing to re-read if a playtest says scouting stopped mattering" —
 * and the first real play session said exactly that. Telescope and Radar were
 * selling what a logged-in player already had, so there was no asymmetry left for
 * a tactic to live in, and the only strategy the numbers rewarded was mass.
 *
 * TELESCOPE IDENTIFIES; RADAR DETECTS. The Telescope says what a craft is inside
 * its finite reach. The wider Radar makes it a moving question mark and adds a
 * size/kind disclosure on its upper rungs; its warning ladder separately attributes
 * an inbound threat. `sensorZone` is the only place those radii become an answer.
 *
 * `baseRadius` IS THE FLOOR, AND IT IS LOAD-BEARING. `INTEL.telescopeRange` starts
 * at zero, so a ladder with no floor would open on a dead galaxy for every new
 * commander. This is the naked-eye neighbourhood: generous enough that the galaxy
 * is busy where you live, small enough against a 2,000 radius that the far side is
 * something you buy your way into.
 */
export const SENSOR = {
  /**
   * PROVISIONAL. The neighbourhood every commander sees for free, in game units.
   *
   * Settled by playtest, not by argument: the one thing that can go wrong here is
   * a disc that reads as empty, and no test can see that. `node tools/visual.mjs`
   * and a phone are the instruments.
   */
  baseRadius: 1125,

  /**
   * THE AUTHORED FULL-SPAN CEILING. At L8 a commander who could not place a colony
   * on the far side can still earn galaxy-wide moving-contact reach. Watch slots,
   * probes and Veil clarity continue to ration detailed world intelligence.
   */
  maxRadius: 9900,


  /**
   * WHERE A SILHOUETTE CHANGES SIZE, in total hull value.
   *
   * Three steps rather than a ramp, for the same reason `worldWeight` has three:
   * a continuous size no eye can separate communicates nothing. LIGHT is a scout
   * party or a probe screen, MEDIUM is a working raid, HEAVY is somebody
   * committing. That is the whole of what a stranger is entitled to.
   *
   * Read against `fleetValue`, which is the quantity the hull table is priced on,
   * so the buckets move with prices instead of drifting away from them.
   */
  /**
   * HOW MANY CRAFT MAKE A WING, AND WHICH TIER EACH WORD MEANS. D197.
   *
   * These replaced `scalePrice(8_000 / 40_000, ECONOMY_TEMPO.hullPrice)`, which had
   * stopped tracking anything: `ECONOMY_TEMPO.hullPrice` ceased pricing hulls when
   * the executable economy took over, so two figures that the docblock above
   * promises "move with prices" were frozen against a table that had moved. The
   * figures were still RIGHT — swept across the whole catalogue — and nothing
   * connected them to it, which is a trap rather than a bug: the next price change
   * would have moved every hull and left both buckets behind, in silence.
   *
   * The thresholds themselves are `massMediumValue()` and `massHeavyValue()` in
   * `intel.ts`, because a value read off `HULLS` cannot be computed in this file —
   * the hull table imports it. What stays here is the DIAL: a wing is ten craft,
   * and the words separate which tier those ten are.
   */
  massWing: 10,
  massMediumTier: 2,
  massHeavyTier: 4,
} as const;

/**
 * Explorer probes.
 *
 * Fast and cheap relative to a fleet, because the decision they exist to create is
 * "spend 7 minutes to know, or strike blind now" — not "can I afford to look".
 * Shipyard level supplies BOTH probe accuracy and probe stealth: one building
 * gates the whole active-intel path, which keeps the player's model small.
 *
 * `maxInFlight` USED TO LIVE HERE and is deliberately gone. A paid probe may be
 * launched every five seconds even while earlier probes are still flying; probes
 * no longer consume ordinary fleet bays.
 */
export const PROBE = {
  /**
   * Owner price: 65 alloy and 40 crystal.
   *
   * The old price was a fifth of a Wasp and still bought nothing at all in the
   * first hour of an account — which is exactly the hour the player is deciding
   * whether this is a game about looking or a game about hitting. Charging a
   * little of BOTH resources is what keeps it a decision after the opening: alloy
   * alone is the resource nobody is ever short of.
   *
   * HOW MANY may be in the air at once is not capped. Affordability and the
   * target-scoped five-second interval below are the only launch limits.
   */
  alloy: 65,
  /**
   * Set to 40 on the owner's instruction.
   *
   * The pair of changes has one purpose: make looking the thing a player reaches
   * for first. Crystal is the binding resource in the opening — the three
   * mandatory upgrades consume all of it — so it is the half of this price that
   * decides whether a probe is affordable at the moment somebody is deciding what
   * kind of game this is.
   */
  crystal: 40,
  /**
   * ×12 AT D121, ON THE OWNER'S INSTRUCTION: 260 → 3120. ×4 WAS TRIED FIRST.
   *
   * THE HISTORY, BECAUSE IT IS THE REASON THIS NUMBER HAS A CEILING. D59 tripled
   * it from 90 because the answer arrived long after the decision it was meant to
   * inform and players raided blind instead. D63 then scaled every hull by 9.46,
   * and the two compounded to 2554 — at which point EVERY PROBE IN THE GALAXY
   * LANDED IN EXACTLY TWO MINUTES, measured across five legs from the closest pair
   * on the disc to the furthest: 2, 2, 2, 2, 2. Distance had stopped meaning
   * anything to a scout, and "who is near enough to look at cheaply" is a gradient
   * the whole intel layer is built on. 2554 was rejected for that and only that.
   *
   * 3120 IS PAST THAT NUMBER, AND THE DISC IS WHY IT IS NOT THAT OUTCOME. D101
   * widened the galaxy 2.5×, so `GALAXY_SPAN` is 5036 against the ~2010 those five
   * legs were measured on; 2554 on today's map is not the speed 2554 was.
   *
   * ×36 WAS TRIED AND WALKED BACK, AND THE MEASUREMENT IS THE REASON. At 9360 the
   * one-way legs were 1.03 / 1.16 / 1.65 minutes — closest pair, neighbourhood,
   * widest crossing — because `TRAVEL.baseMinutes` was 86% of the flight and speed
   * could not touch it. Tripling the speed bought twenty seconds and flattened the
   * distance gradient to 1.6×, which is D59's failure arriving by the front door.
   * The fix was never a bigger number here; it was `launchMinutes` below.
   *
   * WITH THE OVERHEAD GONE, THIS NUMBER IS THE WHOLE MODEL AGAIN — a probe's
   * flight is exactly `distance ÷ speed`, and every unit of distance is paid for.
   * The gradient is 22× at any speed now, because with no fixed term the ratio is
   * exactly `GALAXY_SPAN / minSeparation` and nothing here can move it: 4 seconds
   * to the closest legal pair, 20 to the neighbourhood a commander actually
   * watches, 78 to cross the whole disc. That is a WIDER spread than the probe has
   * ever had, and it is faster everywhere — the fixed cost was what had been
   * flattening it all along.
   *
   * 4680 remains far above every Fleet V2 hull: a scout outruns the fastest thing
   * anyone can send at you by a wide, stated margin. Probe behavior itself is
   * deliberately untouched by D148.
   *
   * ×0.75 AT D153, ON THE OWNER'S INSTRUCTION: 4680 → 3510. It is the other half of
   * D152, which lifted every Fleet V2 hull a quarter and left the probe out — so the
   * distance between "how fast can I look" and "how fast can I hit" grew by a
   * quarter in the scout's favour, on top of the ×12 above. Looking was becoming
   * free in the one currency the intel layer is meant to charge in, which is time.
   * The two changes close the same gap from both ends.
   *
   * D121'S CEILING IS UNTOUCHED, BECAUSE IT IS A CEILING ON FLATNESS. The failure it
   * recorded was every probe in the galaxy landing in exactly two minutes; with no
   * fixed launch term the gradient is exactly `GALAXY_SPAN / minSeparation` and no
   * speed anyone picks can move it. A slower probe pays MORE for distance, which is
   * the direction that rule wants — and at 3510 it is still an order of magnitude
   * clear of the fastest hull anyone can send at you.
   *
   * IT NO LONGER RATIONS SCOUTING, AND IT WAS NEVER SUPPOSED TO. Repeated taps are
   * paced by the five-second interval below; probes do not consume ordinary fleet
   * bays and an airborne probe does not close the target to another paid look.
   * What rations a look at a DEFENDED world is its probe battery (`PROBE_DEFENCE`,
   * 2026-11-24): each charged shot costs the sender a probe and a report.
   */
  // October probe slowdown, then 10% at the 60-day season boundary. A base-season galaxy flies it 10% slower still
  // (G8, owner 2026-12-04 night; base season only, owner 2026-12-11): read it through `probeSpeed(rulesetVersion)`.
  speed: 2632.5 * 0.90,
  /** Five-second, commander-and-target scoped double-tap guard, measured at launch. */
  retargetCooldownMinutes: 5 / 60,
} as const;

/**
 * The Prospector — the drill craft. D19, rebuilt by D25.
 *
 * ONE CRAFT, AND NO LADDER. Its speed and hold used to come from a DRILL satellite's
 * LEVEL, which is a structure D25 removed: a drill is a craft you build at the
 * Shipyard, and the thing that improves it is the DERRICK in orbit — one satellite,
 * owned or not, lifting every craft the planet has at once.
 *
 * SPEED IS THE LOAD-BEARING NUMBER. D74 set the pre-scaling base to 330; the
 * wider-disc unit change made that 825. The owner's 2026-09-25 fleet pass then
 * slowed every leg of this craft by 25%. The 2026-10-04 owner instruction then
 * raised mining speed 2.5x; on 2026-10-06 the owner found that too much and set it
 * to 2x the September figure: 1237.5 before a Derrick and 1856.25 with its 1.5x
 * lift; rocks retain the September speed band.
 *
 * It was 62 against rocks that run at 140-300, and the mathematics of that were
 * never wrong — a closed orbit means a slower craft still has a meeting, it simply
 * has to wait for the rock to come back round. What was wrong is what it LOOKED
 * like. Measured over 3,483 launches across twelve planets and a day of clock, the
 * average meeting was 1.10 REVOLUTIONS ahead: the player tapped a rock, and the
 * squadron set off for a point a median of 686 game units away from it, routinely
 * on the far side of the disc. Every one of those flights was exact. Not one of
 * them was legible, and the owner reported it as craft going somewhere unrelated.
 *
 * D43 temporarily put it at 3x the mean rock speed. D74 halves that figure by
 * owner instruction. Across the five gate seeds the widest measured base lead is
 * 1.006 revolutions; the Derrick stays at 0.666.
 *
 * The base is below the old monotonic-root threshold of 360. The circular solver
 * was built for slower craft, and the generated field is measured directly:
 * neither the base nor boosted craft misses a live rock through 90% of its life.
 *
 * WHY THIS IS NOT A MINING BUFF. Income is `hold ÷ round trip` per craft, but the
 * GALAXY's mining income is bounded by the ore that exists — about 6,700 an hour
 * across every player, against a demand of two craft x 200 hold per planet per
 * trip. Supply has always been the binding constraint by two orders of magnitude,
 * so a shorter trip changes WHO reaches a rock first and how long a flight bay is
 * held, not how much ore the field yields. What it sharpens is D19's race, which
 * is the point of the feature.
 *
 * THE HOLD IS WHAT SETS A CRAFT'S OWN INCOME, not the size of the rock. Income is
 * `hold ÷ round trip`, and a rock has always held several loads, so shrinking rocks
 * alone changes how OFTEN a field is exhausted and not what a miner earns in an
 * hour. The base is the old first rung and the Derrick lands it near the old top,
 * so the ceiling a developed miner reaches is where it always was.
 */
/**
 * HOW MANY EMPLACEMENTS A WORLD MAY STAND. T4b.
 *
 * This ships with the Hangar and cannot be deferred, because the Hangar is what
 * creates the need for it: before T4 a commander's surplus could go into ships OR
 * turrets, and after it ships are capped and turrets are not — so the only place
 * left for a surplus is the ground, and the turtle becomes the dominant strategy
 * through a slope the fleet cap itself cut.
 *
 * D27 is the second reason and the better one. Two opposing ground classes exist to
 * turn "how much defence" into "what KIND", which is the question only the
 * information layer can answer — and an uncapped "how much" refuses it: buy enough
 * and you own both classes and never choose. Bounding the total is what makes the
 * choice real.
 *
 * A SEPARATE POOL FROM A SEPARATE SOURCE, deliberately. Sharing one pool with the
 * Hangar would bind attack and defence to a single slider and collapse two
 * decisions into one. The Command Core is the right source because it already means
 * "how big is this world" — it opens flight bays, orbit slots and colony capacity —
 * and it needs no seventh building.
 *
 * CALIBRATED AGAINST THE GAME'S OWN FORTRESS, because the simulator cannot see this
 * one: its bots build almost no ground defence at all (median zero, ninety-ninth
 * percentile twelve units), so there is no distribution to fit. `MULTI_WORLD.neutral[3]`
 * is the design's own statement of a FORTIFIED world — 50 units of guns at Core 8 —
 * and the ceiling there is 100. The hardest thing the game builds for itself sits at
 * half of what a player may stand, which leaves room to out-fortify it without
 * leaving room to become unraidable.
 */
/**
 * THE ONE DIAL ON FUEL. T6.
 *
 * `missionFuel` is mass × distance ÷ this, rounded up, once per leg. The figure is
 * fitted to the two ends of the game rather than picked:
 *
 *   · A fresh commander's raid — ten Wasps at a neighbour 600 units away — costs
 *     two, so the opening is not taxed and `PLANET_START.deuterium` covers a real
 *     run of them. The chain the opening teaches is "I have fuel, it is running
 *     out, I need a refinery"; a tank that emptied on the second launch would
 *     teach panic instead.
 *   · A committed fleet at the far rim costs real money, so distance is a decision
 *     rather than a formality.
 *
 * IT IS THE LEVER THAT MOVES IF THE BANDS BREAK. Loot and `COMBAT.defenceSalvage`
 * are inert on attack effectiveness, and the health bands are never widened to
 * admit a feature — so if fuel pushes ARR under its floor, this number comes down
 * and nothing else does.
 */
/**
 * WHAT RESEARCH IS ALLOWED TO BE WORTH. T8 · T9.
 *
 * EVERY EFFECT IS A TYPED LADDER NOW, AND THE LADDER IS THE DESIGN. D169.
 *
 * These were derived figures — a per-level share, a ceiling split in half, a
 * square root — and they produced rungs like 1.0225651825635729. D124's rule is
 * that a rule the player cannot SEE is not a usable rule, and a research screen
 * quoting +2.3% for a rung that cost eleven thousand alloy is that failure wearing
 * a percentage sign. The owner's tables replace them: five rungs a commander can
 * read off the row and predict from, written out rather than computed.
 *
 * WHAT THAT COST, STATED PLAINLY. The power ceiling moved with them:
 *
 *   information (the counter cycle)  1.6 / 0.625 = 2.56x   =  156% advantage
 *   technology  (Power x Armor)      1.25 x 1.25 = 1.5625x =   56% advantage
 *
 * These compare the Power × Armor stat product with the counter multiplier.
 * Personal shield research (owner, 2026-10-20) adds personal shield protection on a
 * separate ladder. Neither this product nor its test bounds total combat power
 * or promises the outcome of an equal-budget battle.
 *
 * The economy ladders are separate. `cargoLadder` is the one that moves ARR —
 * `fleetCargo` caps what a raid carries home — and it now reaches 2.5x, which is
 * the largest single change in this table.
 */
/** The last rung of a ladder, which is what it is worth at the top. */
const ladderTop = (ladder: readonly number[]): number => ladder[ladder.length - 1] ?? 1;

/** Build time left on the yard, by rung. Three tenths off at the top. */
const YARD_SPEED_LADDER = [0.90, 0.85, 0.80, 0.75, 0.70] as const;
/**
 * INDUSTRIAL: THE SHARE OF A REPAIR'S BILL AND TIME THAT IS LEFT, IN WHOLE PERCENT.
 * Owner table, 2026-09-29: level 1 is 75%, level 2 is 50%. Whole numbers because the
 * repair invoice is ceiled in integers (`shipRepairInvoice`).
 */
const REPAIR_LADDER = [75, 50] as const;
/**
 * Build time left on the SURFACE, by rung. A quarter off at the top. D198.
 *
 * The Yard's opposite number, and deliberately the shallower of the two. It
 * reaches further — six buildings, four instruments and four satellites, on every
 * world a commander holds — and a Command Core that lands sooner brings forward
 * everything standing behind it, so the same figure would not be the same price.
 */
const ROBOT_SPEED_LADDER = [0.95, 0.90, 0.85, 0.80, 0.75] as const;
/** What one mining craft carries, by rung. */
const HOLD_LADDER = [1.25, 1.50, 1.75, 2.00, 2.50] as const;
/** What one hull carries home from a raid, by rung. */
const CARGO_LADDER = [1.25, 1.50, 1.75, 2.00, 2.50] as const;
/** Attack (Power) or hit points (Armor) on a Fleet V2 hull, by rung. */
const FLEET_STAT_LADDER = [1.05, 1.10, 1.15, 1.20, 1.25] as const;
/** Both stats on a ground emplacement, by rung. */
const DOCTRINE_LADDER = [1.05, 1.10, 1.15, 1.20, 1.25] as const;

export const RESEARCH_TECH = {
  /**
   * Product of the Power and Armor stat ladders. Personal shield research has its
   * own ladder; this number bounds ATK × hull HP, not total battle endurance.
   */
  powerCeiling: ladderTop(FLEET_STAT_LADDER) * ladderTop(FLEET_STAT_LADDER),
  /** Rungs on a weapon doctrine, and on each economy project — the tables' own lengths. */
  engineeringMaxLevel: 2,
  weaponMaxLevel: FLEET_STAT_LADDER.length,
  economyMaxLevel: YARD_SPEED_LADDER.length,
  /** The six tables above, and they are the only statement of each effect. */
  yardSpeedLadder: YARD_SPEED_LADDER,
  robotSpeedLadder: ROBOT_SPEED_LADDER,
  holdLadder: HOLD_LADDER,
  cargoLadder: CARGO_LADDER,
  fleetStatLadder: FLEET_STAT_LADDER,
  /** Personal combat shield / researched maximum hull. Cumulative, not compounded. */
  shipShieldLadder: [1.25, 1.5, 1.7, 2] as const,
  doctrineLadder: DOCTRINE_LADDER,
  repairLadder: REPAIR_LADDER,
  /** Remaining source intensity; never a percentage of the ship's HP. */
  radiationDamageLadder: [0.84, 0.68, 0.52, 0.42] as const,
  /**
   * FOUR PROPULSION RUNGS ADD A QUARTER EACH, AND THE FOURTH DOUBLES THE FLEET.
   * D152, owner instruction. Existing arrival timestamps never move.
   *
   * IT USED TO BE FIVE RUNGS OF TWO PERCENT. Ten percent at the top of a ladder
   * priced beside `SHIP_POWER` is a rung nobody could feel: a Dart bought all five
   * and arrived twelve seconds earlier across the neighbourhood it actually
   * watches. D124's rule is that a rule the player cannot SEE is not a usable
   * rule, and a bonus this small was that failure wearing a percentage sign.
   *
   * A SEPARATE CEILING FROM `weaponMaxLevel`, and that is the load-bearing part.
   * Power and Armor share `powerCeiling` because they multiply into equal-budget
   * power; speed is not a combat statistic and takes no share of that product, so
   * it needs its own top rather than borrowing the weapon ladder's. Four rungs
   * at a quarter each read as 1.25 / 1.50 / 1.75 / 2.00 — the ladder is legible
   * from the number itself, which is what the old one never was.
   *
   * WHAT IT DOES NOT REACH: the probe, the Prospector and the Death Star. Speed
   * research is a `hullTech` factor and those three are not Fleet V2 hulls, which
   * is the same boundary D101 drew when it named what took the disc's factor.
   */
  propulsionPerLevel: ECONOMY_PROFILE.propulsionPerLevel,
  /** Rungs on Propulsion. Its own, because speed takes no share of `powerCeiling`. */
  propulsionMaxLevel: 4,
} as const;

/**
 * Release switch for the strategic pair's forge and battery.
 *
 * `STRATEGIC_RESEARCH_ENABLED` stood beside it until 2026-10-01 and kept three
 * research projects closed that no longer gated anything. The protocol is gone and the
 * two capacities are live research, so there is nothing left for it to hold shut.
 */
export const FEATURE_FLAGS: Readonly<Record<'STRATEGIC_CRAFTING_ENABLED', boolean>> = {
  STRATEGIC_CRAFTING_ENABLED: true,
};

/**
 * THE WEAPON THAT ANSWERS THE WEAPON. T10.
 *
 * A Death Star is 88,000 resources, an hour of build, a Command Core of twelve and a
 * Shipyard of five. An interceptor that stopped it cheaply would throw every bit of
 * D113's work away, so the two are priced against each other rather than separately.
 *
 * IT FIRES ON THE RADAR CIRCLE, AND THAT IS THE DESIGN. A check at arrival would be
 * an INVISIBLE rule — you would only ever meet its result, which D124 forbids in as
 * many words. The timed radar ring is already drawn on the disc (D126), so a weapon
 * dying on it is a rule with a picture: the explosion happens in space, over the
 * ring, beside the world; the Radar rung suddenly buys something enormous; and an
 * attacker who scouts can read the reach and price the risk before launching.
 *
 * MORE CHARGES THAN WEAPONS, AT EVERY RUNG. Owner, 2026-10-01: *"bu tarz oyunlarda
 * savunma şarjları hep daha fazla oluyor"*. One charge downs one weapon, and it fires
 * only from the TARGET world's pad — while each of the attacker's worlds keeps a pad
 * of its own. So a loaded world is broken by volume from several worlds, or a clan,
 * and the probe that counts the charges is what tells an attacker how many.
 */
export const ANTI_STRATEGIC = {
  /**
   * THE FIRST RADAR RUNG THAT CAN ENGAGE A STRATEGIC WEAPON.
   *
   * General Radar contact and warning circles already exist at L1/L2. Only
   * `interceptionRange` is zero below this rung; a grid installed there could
   * never fire and its owner would have no way of knowing why — the "I built the
   * expensive thing and it never went off" trap, stated as a build refusal.
   */
  requiredRadar: 3,
  /**
   * HOW MANY CHARGES ONE WORLD'S PAD HOLDS. Owner, 2026-10-01.
   *
   * Two without research; each of two Interception Grid levels adds two, up to six.
   * Read through `interceptorCapacity` so partial research keeps its own capacity.
   */
  charges: { base: 2, perLevel: 2, researched: 6 },
  /** Immediate launch, with enough screen time for every entitled client to join the scene. */
  flightSeconds: 8,
  /**
   * Half-price owner retune; still cheaper and faster than the weapon it stops. OWNER, 2026-11-24:
   * a quarter off, rounded to tens — 24,910 in all, still about 38% of the 66,000 weapon.
   */
  cost: {
    alloy: 16_160,
    crystal: 8_080,
    deuterium: 670,
  },
  buildMinutes: 30 * ECONOMY_ADJUSTMENT.buildTime,
} as const;

/**
 * THE PROBE DEFENCE BATTERY. Owner decisions K1–K8, 2026-11-24
 * (`docs/sonda-bataryasi-plani-2026-11-24.md`).
 *
 * "A battery with a ready charge catches probes more easily and shoots down what it
 * catches; once its charges are gone the world is as if it had no battery."
 *
 * IT ADDS NO ROLL. The probe's own detection roll decides; a ready charge only lifts
 * its base and turns "caught" into "shot down". So the scout's Shipyard stays the
 * stealth it always was, and an empty battery leaves the Radar ladder selling what
 * it sold before.
 *
 * THE CHARGES REFILL FOR FREE (K1). Draining a battery is paid by the attacker alone,
 * in probes; a paid charge would let a stream of 105-resource probes bill the defender.
 * The interval is per commander and target across all their worlds, so colonies do
 * not raise the rate.
 */
export const PROBE_DEFENCE = {
  /** The effective rung a battery needs to install and to fire (K4): a mid-game system. */
  requiredRadar: ANTI_STRATEGIC.requiredRadar,
  /**
   * FOUR LEVELS (owner, 2026-11-24, after the first playtest). Charges 5/10/15/20; a full
   * refill takes about thirty minutes at every level; each level after the first asks one
   * Radar rung more. Cheap to open, slowly dearer. Built outside every queue, real minutes.
   */
  levels: [
    { capacity: 5, refillMinutes: 6, requiredRadar: 3, cost: { alloy: 3_000, crystal: 1_800, deuterium: 150 }, buildMinutes: 20 },
    { capacity: 10, refillMinutes: 3, requiredRadar: 4, cost: { alloy: 6_000, crystal: 3_600, deuterium: 300 }, buildMinutes: 40 },
    { capacity: 15, refillMinutes: 2, requiredRadar: 5, cost: { alloy: 10_000, crystal: 6_000, deuterium: 500 }, buildMinutes: 60 },
    { capacity: 20, refillMinutes: 1.5, requiredRadar: 6, cost: { alloy: 15_000, crystal: 9_000, deuterium: 800 }, buildMinutes: 90 },
  ],
  /**
   * Replaces `INTEL.detectBase` at level 1 while a charge is ready; slope and floor are the roll's own. 0.65 since
   * 2026-12-27 (owner): a base's Radar stands one or two levels under its rivals' Shipyards, so a hit is about one in two.
   */
  catchBase: 0.65,
  /** Each level past the first adds a little (owner: "+%2-3 gibi"). */
  catchPerLevel: 0.03,
  /** Above `INTEL.detectMax`, below certainty at every level: a probe always has a way through (SB-09). */
  catchMax: 0.9,
  /** Shots on one world inside this window share one notification (K7). */
  noticeWindowMinutes: 10,
  /** How long a shot stays on the galaxy for a Telescope that identifies the world (plan §3.5). */
  witnessMinutes: 10,
  /**
   * WHERE IT FIRES: this many target radii from the world's centre, out on the probe's own
   * approach, like an interception (owner playtest: "biraz geriden vurmalı"). A probe holds
   * at two radii, so the shot comes three radii before it would have stopped.
   */
  reachRadii: 5,
  /**
   * The battery opens fire this long before its last round reaches the craft (owner playtest,
   * 2026-11-25: "ateş başlar başlamaz sonda yok oluyor"): every screen hears of the shot while
   * the craft still flies and plays the rounds climbing to it. The round trip hides inside it.
   */
  fireLeadSeconds: 2.4,
} as const;

export const FUEL = {
  scale: 10_000,
  /**
   * WHAT THE LANE DOES TO THE PRICE. Owner decision, 2026-09-21: half, and only homeward.
   *
   * A GLOBAL FUEL CUT WAS MEASURED AND KILLED. Fuel is linear in distance, so cutting it
   * everywhere cuts the price of REACH — distance stops being protection, and every merchant
   * quote moves with it. What the chat logs actually ask for is narrower: people leave when their
   * FLEET dies while they are asleep, and the flight that answers that reaches nobody else —
   * a commander moving their own ships between their own worlds.
   *
   * HALF RATHER THAN FREE. A nightly fleetsave has to be affordable or the mobility package is a
   * control nobody can use; free would take the decision out of it entirely and make parking the
   * fleet in the air the costless default.
   *
   * Personal raids and transfers additionally apply the chosen-pace discount below.
   * Prepaid joint clan strikes retain full-speed fuel pricing.
   */
  laneShare: { HOSTILE: 1, HOMEWARD: 0.5 } as const,
  /** Owner, 2026-10-11: save half the speed reduction; 50% speed saves 25% before leg rounding. */
  paceDiscountShare: 0.5,
  /** What a hurried fleet burns (owner, 2026-12-03: "ek döteryum tüketen seçenekler"); to be calibrated in play. */
  boostShare: { 1.25: 1.6, 1.5: 2.3 } as const,
  /**
   * WHAT A UNIT OF HULL VALUE COSTS TO MOVE. D195, owner instruction, replacing
   * D153's tier ladder outright.
   *
   * D153 charged `bulk x tierMass` with the rungs x1/x2/x4/x5, and the tier-1 rung
   * of x1 was written as a protection for the opening. Measured at D195 it was
   * doing the opposite of its job: power per unit of fuel ran 13.4 at tier 1, 10.6
   * at tier 2, 8.2 at tier 3 and 10.6 at tier 4, so the ENTRY hull was the most
   * fuel-efficient warship in the game and the mid-game the least. The owner named
   * the consequence exactly — *"bu sefer tier 1 karli diye full ondan uretiyorlar"*
   * — and a ladder that makes the cheapest hull the efficient one is a ladder that
   * deletes the catalogue above it.
   *
   * SO THE BASE IS PRICED OFF THE HULL. What a craft costs to move starts as a
   * fixed fraction of what it cost to build, which keeps price and thirst aligned.
   * The base mass has no later tier surcharge.
   *
   * D208 weights value at A + 2C + 32D. The fraction preserves the opening's
   * per-hull fuel masses; later recipes and mission bills are measured explicitly.
   * Total season fuel is not guaranteed unchanged when commanders change fleets.
   *
   * IT STILL MULTIPLIES FUEL MASS AND NOTHING ELSE. `bulk` survives as GROUND ROOM
   * (`groundSlots`) and is no longer the fuel basis for anything that flies, so the
   * two can no longer re-rate each other. Prices are still `atk x hp / value^2` and
   * do not read fuel; the counter cycle and the research ceiling are untouched.
   */
  /**
   * Economic hull value at 32:16:1.
   *
   * HALVED FROM 0.011. Owner instruction, 2026-09-14: *"Yakıt tüketen bütün
   * gemilerin Deuterium tüketimini %50 azalt."* The rate is the only dial the
   * change needed, because D195 already routed every flying hull through it —
   * which is the property that makes a one-line halving safe and a per-hull table
   * unsafe. The Garbage Collector is the single exception and moves beside it in
   * `SALVAGE.fuelMass`; leaving that behind would have halved "every ship" except
   * the one hull whose thirst a player complained about first.
   *
   * The 2026-09-26 fleet-speed pass lowered this rate another 10%, from 0.0055
   * to 0.00495. The Garbage Collector's hand-set mass moved by the same share.
   */
  perValue: 0.00495,
  /**
   * THE ROUND TRIP A FUEL CHARGE IS NEUTRAL AT. D195, owner instruction.
   *
   * *"hizli olanlar biraz daha cok yaksin, yavaslar biraz daha az"* — so thirst is
   * scaled by `pivotRoundTrip / referenceRoundTrip`, and this is the trip that
   * scales by exactly one. It is the LANCE's own figure, the middle of the three
   * combat classes, so the Skirmisher pays 4/3 and the Bulwark 4/5 around a centre
   * that is a real hull's number rather than an average of them.
   *
   * D153 said fuel is explicitly NOT speed, and that is now half-reversed by
   * instruction. The reasoning D153 gave still holds for DISTANCE — a slow hull
   * already pays by being slow — which is why the factor is small and bounded by
   * the three authored trips instead of being a free function of `speed`.
   */
  pivotRoundTrip: 20,
  /**
   * THE SPAN A PER-CRAFT FUEL FIGURE IS QUOTED OVER. Owner report — a ship card
   * has to say what one of these costs to fly.
   *
   * A READING UNIT, NOT A DIAL, and the difference is load-bearing: `scale` is the
   * price of every launch in the game, this is the width of the yardstick a card
   * holds up against a hull. Moving it changes no charge anywhere.
   *
   * A THOUSAND, because that is a distance the disc actually has — the map is four
   * thousand across and a neighbour is six hundred away — and because it puts the
   * whole hull table on one readable scale: a Wasp at a tenth, a Bulwark at more
   * than one. A hundred would print `0.01` for the most common ship in the game.
   */
  reference: 1_000,
} as const;

export const EMPLACEMENT = {
  base: 20,
  perLevel: 10,
} as const;

export const PROSPECTOR = {
  /**
   * Game units per minute, before a Derrick.
   *
   * September's wider-disc profile was 618.75 after its 25% slowdown. Owner
   * instruction on 2026-10-04 raised the craft alone 2.5x (1546.875); on
   * 2026-10-06 the owner called that too much and set it to 2x the September
   * figure, 1237.5. The 2026-10-13 slowdown takes another 20%, to 990;
   * the 60-day season takes a further 10%, to 891. A base-season galaxy lifts it 3× (G8, owner 2026-12-04;
   * base season only, owner 2026-12-11), so flights read `prospectorSpeed(orbit, rulesetVersion)`, never this alone.
   * Rocks retain 262.5–562.5. Both mining and salvage read this one base speed.
   */
  speed: 990 * 0.90,
  /**
   * HOW MUCH SLOWER A LADEN CRAFT FLIES HOME. Owner's figure: twice, from three
   * (2026-09-14). The brake stays a brake — a full craft is still the slowest
   * thing its owner will fly that hour — but the trip it prices now sits beside a
   * hold that carries a third more, so the wait per unit came down twice over.
   *
   * A RATIO, and it has to be one. D63 moved hull speeds by 9.46 and nine tests
   * failed at once, none because the thing they tested had broken — every rule
   * written as an absolute number of minutes stops being the fraction it was meant
   * to be the moment the tempo changes. This is the share of its outbound speed a
   * craft keeps on the way back, so it survives the next time `speed` moves.
   *
   * IT MULTIPLIES THE SPEED, NOT THE TRIP. D121 removed the launch overhead from
   * every craft in the game, so a trip is now `distance ÷ speed` and this ratio
   * scales the whole of it. Before that it scaled only the travel term, because a
   * flat overhead was not a function of speed — the shape changed with the term
   * that made it necessary.
   *
   * WHAT IT COSTS THE PLAYER IS VISIBLE THE WHOLE TIME, which is why it is this
   * rather than a cooldown. A craft is drawn for its owner and for the whole
   * galaxy for every minute of the trip, it holds a flight bay while it flies, and
   * `PROSPECTOR.max` already rations how many a planet may own. A lockout after
   * landing would ration the same thing a second time, and it would do it as a
   * timer with nothing on screen — which is the one thing the product's second
   * test forbids outright.
   *
   * THAT ARGUMENT HAS EXACTLY ONE HOLE, AND D183 PATCHES IT. Every brake named
   * above is a function of DISTANCE, and a battle over your own world leaves its
   * wreckage at zero distance — so the ratio scales nothing, the bay is held for
   * nothing, and the craft are never away. `shortTripMinutes` is the width of that
   * hole and `shortTripCooldownMinutes` is what fills it; both are below, and the
   * cooldown is DRAWN, which is what the objection above actually asks for.
   *
   * A base-season galaxy drops the brake (G8, owner 2026-12-04; base season only, owner 2026-12-11): there a laden
   * craft flies home at its outbound speed. `prospectorReturnSpeed(orbit, laden, rulesetVersion)` applies it.
   */
  returnSpeedFactor: 1 / 2,
  /**
   * Resource units one craft carries home, before a Derrick.
   *
   * 400 → 200 (owner instruction, 2026-09-20). This halves every Prospector's
   * effective capacity without changing the Derrick or Prospector Holds ladders:
   * both remain multipliers over this base. One bare craft now carries one current
   * 200-unit ore packet.
   */
  hold: 200,
  /**
   * HOW MANY A PLANET MAY EVER OWN. Owner's figure.
   *
   * Mining is a side errand, not a career. Uncapped, the only question a miner ever
   * faces is "how many more can I afford" — the answer is always "more", the fleet
   * scales linearly with wealth, and mining income decouples from every decision
   * the game is actually about. Two makes the interesting question the one D19
   * wanted: WHICH rock, and WHEN, given that a squadron is away for a round trip
   * and holds one of a handful of flight bays while it is.
   *
   * It also bounds the throughput D31 deliberately capped by planet size: two
   * craft is `2 x hold` per round trip and no more, whatever a season's wealth
   * curve does.
   *
   * Counted across EVERY location, not just the ones sitting at home — craft in
   * flight are still owned, and a cap that a launch could dodge is not a cap.
   */
  max: 2,
  /**
   * A TRIP SHORTER THAN THIS COST THE COMMANDER NOTHING TO MAKE. D183.
   *
   * Owner report: *"Kendi gezegenimde oluşan debris'i kazıcılarımla tak tak tak
   * sürekli beklemeden toplayabiliyorum."* A raid resolved over your own world
   * drops its wreckage AT your own world, so the salvage leg is zero units long —
   * and every brake mining has is written against a distance. `returnSpeedFactor`
   * scales one, the flight bay is held for the length of one, and `max` rations
   * craft that are AWAY for one. At zero all three are free, and the field comes
   * home by tapping.
   *
   * ONE MINUTE, AND IT IS THE OUTBOUND LEG THAT IS MEASURED — the trip the player
   * actually chose. ONLY DEBRIS RUNS earn this rest (owner correction, 2026-09-13):
   * an asteroid interception may also be under a minute, but never adds a cooldown.
   */
  shortTripMinutes: 4 / 3,
  /**
   * AND HOW LONG THE CRAFT ARE HELD FOR HAVING MADE ONE. D183.
   *
   * A SEPARATE FIGURE FROM `shortTripMinutes` on purpose. "Too short to have cost
   * anything" and "how long that answer lasts" are different questions, and one
   * constant answering both is how a later tuning pass changes a rule while
   * appearing to change a number.
   *
   * A minute is the smallest lockout that reads as one on screen, and it is the
   * whole brake: the run itself is still free, still public, and still landing ore
   * in the works. What it ends is the tap-tap-tap — one salvage cycle a minute
   * instead of as many as a thumb can manage, which puts a field over a world back
   * on the same clock a field in open space was always on.
   */
  shortTripCooldownMinutes: 1,
  /**
   * THE RUNG THAT BUYS A THIRD CRAFT. D170, owner request.
   *
   * Prospector Holds already lifts what each craft carries; its third rung now
   * also lifts how many a world may stand. Three of the five rungs are therefore
   * pure capacity and the third is the one that changes the shape of a mining
   * operation, which is what makes it worth its 6,000 alloy.
   */
  thirdCraftRung: 3,
} as const;

/**
 * Owner-approved Aegis capacity curve, 2026-10-12: 150 HP at level 1, then
 * +50% per level. Capacity is rounded once from the exponential, not repeatedly.
 * Migration 0152 preserves existing charge ratios and historical investment.
 * Aegis still requires a defending line and regenerates without spending resources.
 */
export const SHIELD = {
  depletedDelayMinutes: 15,
  /** Capacity at level 1; absent hardware still has zero capacity. */
  base: 150,
  mult: 1.5,
  /**
   * 0.05 → 0.40 AT D63, and it is the same decision as everything else on this
   * page: the number was right against forty-minute flights and is meaningless
   * against six-minute ones.
   *
   * At 5% an hour a stripped shield took twenty hours to come back — a hundred
   * raids at the new tempo, so the shield was permanently at zero and the live
   * shard already showed it: two planets in thirty-nine had any shield at all.
   * At 40% it recovers in two and a half hours, which is what twenty hours used
   * to be worth in raids.
   */
  /**
   * 0.40 → 0.35. Full recovery in about three hours, which at the new tempo is
   * eleven to sixteen raid round trips: a defender hit hard stays soft for a few
   * hours, and a defender hit once is whole again before they next log in.
   */
  regenPerHour: 0.35,
} as const;

/**
 * LEGACY RAID-DISRUPTION FIGURES.
 *
 * PvP no longer writes a production deadline: recovery protection and its boosted
 * output are the comeback mechanic. These values remain while old report payloads
 * and already-persisted `disrupted_until` rows age out safely across mixed clients.
 */
export const DISRUPTION = {
  /**
   * 40 → 15 and 15 → 5 AT D73.
   *
   * Disruption is priced against what a raid COSTS to mount. At forty-minute
   * flights three hours of a victim's works was 3.3× the attacker's effort; at
   * twelve-minute round trips it became 15×, so raiding stopped being rewarding
   * and became disproportionately efficient — a defender hit twice was capped out
   * for four hours on twenty-four minutes of somebody's attention.
   */
  decisiveMinutes: 20,
  partialMinutes: 7,
  /** You can never be disrupted more than this far into the future. */
  maxPendingMinutes: 25,
} as const;

/**
 * The two protections that survive, and the one that does not.
 *
 * Both of these scale with the situation: the tier band stops a large player
 * farming a small one, and the bash limit stops anyone being hit over and over.
 * The newcomer grace period — four hours of immunity for being freshly joined —
 * was removed by owner decision (D14). Nothing is protected for merely being new.
 */
export const ABUSE = {
  bashLimit: 2,
  bashWindowMinutes: 720,
  /** Ordinary raids only; the clock starts when combat resolves, not at launch. */
  personalRaidProtectedTier: 4,
  personalRaidCooldownMinutes: 720,

  /**
   * HOW MANY DEVELOPMENT TIERS APART TWO COMMANDERS MAY STILL FIGHT. D168.
   *
   * One, so a tier reaches the tier below it, its own, and the tier above — three
   * tiers wide out of the seven the ladder has (`coreTier` buckets Core levels in
   * threes and the Core tops out at `CORE_TOP_LEVEL`). It is a COMMANDER's number
   * and not a world's: both sides are measured on the tallest Core they hold, so a
   * developed commander cannot reach down through a small colony.
   *
   * D49 set it at 2 on a public tier, D127 removed it with the public tier, and
   * D168 restores it narrower on the owner's instruction. Widening it is a gameplay
   * decision rather than a tuning knob: it is the whole of what keeps a finished
   * commander off a fresh one, and `bashLimit` only caps repetition inside it.
   */
  tierBand: 1,

  /**
   * HOW LONG A COMMANDER'S FIRST DAY IN A GALAXY IS SAFE. D183, owner instruction:
   * *"Server'a da gezegenini yeni oluşturan herkes: ilk 1 gün saldırılamaz kalkanı
   * olmalı... Bu ilk kez gelen kullanıcılar için değil, herkes için, her sezon."*
   *
   * THIS REVERSES D14, AND THE ARGUMENT IT REVERSES IS STILL TRUE. That decision
   * removed a four-hour shield because "a world where a new arrival is untouchable
   * is a world where the first hours are safe, and this game's first hours are
   * supposed to teach you that they are not". The cost is real and it is paid on
   * purpose, because the shield is no longer a gift — it is a POSITION. Taking a
   * shot drops it (`SHIELD_WOULD_DROP` asks first, once), so the commander who
   * wants a dangerous first day makes it dangerous and the one who wants to build
   * gets a day to build. What D14 refused was a beginner who could not be reached;
   * what this is, is a beginner who has chosen not to reach out yet.
   *
   * TWENTY-FOUR HOURS BECAUSE THAT IS THE SESSION SHAPE. This game is played in
   * gaps: a shorter window expires while the commander is asleep and protects the
   * hours they were not there for, which is the opposite of what it is for.
   *
   * IT IS THE COMMANDER'S, NOT THE WORLD'S — a per-world shield would be bought
   * with a colony, the exact hole D168 moved the attack band onto the commander to
   * close.
   */
  newcomerShieldHours: 24,

  /** One prospective first-game grant per new human account. Owner, 2026-10-07. */
  firstGameShieldHours: 72,

  /**
   * HOW LONG A COMMANDER IS SAFE AFTER A HEAVY DEFEAT. Owner instruction,
   * 2026-09-14: *"Ağır bir PvP kaybından sonra 4 saatlik saldırı koruması ver."*
   * Raised to EIGHT on 2026-09-20, with `recoveryProductionMult`, so the window
   * is now a rebuild the struck world is actively paid for rather than only a pause.
   * Extended to TWELVE hours by owner instruction, 2026-10-21.
   *
   * IT IS THE FIRST-DAY SHIELD'S CONTRACT, NOT A SECOND MECHANISM. Same scope —
   * the commander and every world they hold, against raids and strategic strikes —
   * and the same forfeit: attacking another commander gives it up, once, after a
   * confirmation. What makes it a different DECISION from D183's is that it can be
   * earned again, so it answers the question a beginner's window cannot: what
   * happens to somebody who has already committed to the war and just lost badly.
   *
   * A raid resolves in minutes and this game is played in gaps; the window gives
   * the commander time to return and rebuild. The loss bar remains independent.
   *
   * IT LIVES IN ITS OWN COLUMN. `players.recoveryShieldUntil` is nullable and
   * separate from `newcomerShieldUntil` on purpose: overloading one column would
   * make "has this commander ever fired" — which the first-day rule answers by
   * PRESENCE — unanswerable the first time a recovery shield was granted and spent.
   */
  recoveryShieldHours: 12,

  /**
   * WHAT THE STRUCK WORLD'S WORKS MAKE WHILE THE RECOVERY SHIELD STANDS. Owner
   * Owner revision, 2026-09-20: the struck world's output is boosted by 50%.
   *
   * THE WORLD THAT WAS HIT, NOT EVERY WORLD. The shield is the commander's (a raider
   * cannot reach any of their worlds), but the boost belongs to the world whose
   * defeat earned it: `planets.recovery_boost_until` is stamped on that one row.
   *
   * IT ENDS WITH THE SHIELD, INCLUDING WHEN THE SHIELD IS SPENT. Firing on another
   * commander gives up the window, and the boost goes with it at that instant —
   * the owner's words are "while this shield is active".
   *
   * THE COLLECTOR DOES NOT GROW. The works fill the same vessel 50% faster; a
   * ceiling that grew for twelve hours would shrink back and clamp away ore the
   * commander had already made. `productionHours` is the one statement of the rule.
   */
  recoveryProductionMult: 1.5,

  /**
   * HOW MUCH WORK A DEFEAT HAS TO COST TO BE WORTH A WINDOW. Owner's design,
   * 2026-09-15, replacing the two thresholds that shipped the day before.
   *
   * MEASURED IN THE DEFENDER'S OWN PRODUCTION HOURS: everything the battle took —
   * resources carried off PLUS hulls destroyed that did not rebuild from their own
   * wreckage. Alloy, Crystal and Deuterium are divided by their own hourly output
   * across every world, then those three durations are averaged. *"Belirli bir emek
   * varsa kalkanı direkt verebiliriz."* It is the honest definition of heavy: how
   * long you must work to stand where you stood.
   *
   * WHAT IT REPLACES, AND WHY THAT HAD TO GO. The first rule asked for half of the
   * struck world's raidable stock AND a twentieth of the commander's total STORAGE.
   * Both halves measured the wrong thing, and the live field said so within a day:
   *
   *   · storage is a ceiling nobody reaches — the median commander sits at 24% of
   *     it — so "a twentieth of capacity" meant a different fraction of a different
   *     quantity for every player, and one caught with an empty store could lose
   *     everything they had and clear nothing (measured: a defender who lost 100%
   *     of his raidable stock scored 0.53% of the bar);
   *   · and neither half could see a FLEET. Across 97 live battles the median
   *     defender lost 100% of the ships standing on the world. The loudest thing a
   *     raid does was worth zero to the rule meant to notice a heavy defeat.
   *
   * THREE RESOURCE CLOCKS. Loot and permanently lost fleet cost are added for each
   * resource, divided by that resource's hourly production across all worlds, then
   * the Alloy, Crystal and Deuterium durations are averaged.
   *
   * FOUR HOURS, AND THE BAR ITSELF COUNTS. Owner revision, 2026-09-20. The shield
   * duration remains independent; this number defines only how much net loss earns it.
   *
   * NET, OVER `recoveryLookbackHours`. The loss is no longer one battle's: see there.
   */
  recoveryLossHours: 3,

  /**
   * HOW FAR BACK A DEFEAT KEEPS COUNTING TOWARD THE NEXT SHIELD. Owner instruction,
   * 2026-09-18: *"Ufak ufak saldırı yemeye devam ederse oyuncu hiç gelişme şansı
   * bulamıyor."*
   *
   * On every defeat the bar is asked of the whole window — every PvP defeat in it,
   * this one included, LESS the profit of every raid this commander made on another
   * commander in it (a raid that lost money subtracts nothing). Five raids that each
   * stayed under the bar now add up to the one heavy raid they cost as much as.
   *
   * SIX, NOW SHORTER THAN THE EIGHT-HOUR SHIELD, stops shields chaining. A commander
   * cannot be hit while shielded, so by the time protection ends every defeat that
   * bought it has aged out of the lookback — unless they drop it themselves by
   * attacking, in which case those defeats rightly still count.
   */
  recoveryLookbackHours: 6,
} as const;

/**
 * TAKTİK GERİ ÇEKİLME — THE FLEET ESCAPE. Owner decision, 2026-09-23.
 *
 * OGame's tactical retreat, corrected twice by this engine's own numbers. The ships
 * in a defending line lift off instead of fighting when the arriving wing fires at
 * least `ratio` times what the line fires, the line would have been wiped out
 * anyway, and the world's tank pays for the lift. The guns and the Aegis stay. The
 * whole rule is `escape.ts`; these are its public dials.
 *
 * NOT A BULLY SWITCH ALONE. Owner, rejecting a commander-wide version: fights at
 * 1–3× between equals stay ordinary, and a raider who keeps sending just under the
 * line meets the bash limit and the recovery shield instead. Measured 2026-09-23: an
 * attacker whose Shipyard is one level above the target's Veil can size a wing
 * inside the window every time, so this rule stops blind overkill, not a careful
 * killer. The Veil is the defender's lever against that.
 */
/**
 * KALICI GEMİ HASARI — HOW MUCH OF A HULL IS GONE, AND WHAT THAT MEANS. Owner
 * decision, 2026-09-29 (`plan.md` K1–K5). See `damage.ts`.
 *
 * Damage is a share of the ship's maximum hull in whole basis points, so a SHIP_ARMOR
 * rung finished while a ship waits in the dock changes nothing about how damaged it is.
 * Up to `autoRepairMaxBp` — exactly twenty percent included, the owner's line — a ship
 * is patched for free the moment it is judged. Above it the ship waits in the Repair
 * Station until its commander pays. At `destroyedBp` it no longer exists.
 */
export const SHIP_DAMAGE = {
  autoRepairMaxBp: 2000,
  destroyedBp: 10_000,
  /** The most lots one hand-picked repair may name; "repair all" is its own request. */
  repairLotsPerOrder: 50,
} as const;

export const ESCAPE = {
  /** A token garrison is not a fleet to save. Applies from ruleset 13. */
  minimumCombatShips: 5,
  /**
   * 3× THE MATCHUP POWER. Owner K3, 2026-10-25 (combat v3): the ratio the battle is fought
   * with — counters, research, wounds, guns and Aegis — not resource value, which called a
   * counter wall outmatched. Below it the in-battle retreat keeps the weak side its share
   * (70% at 1:3), so the lift continues that curve. Whether running could forfeit a fight
   * the line might have held is the DECISIVE guard's job in `resolveRaid`. A RANDOM
   * threshold was measured and refused: a raider plays the bottom of any range and a
   * defender can only count on the top.
   */
  ratio: 3,
  /**
   * THE LIFT IS A LAUNCH, SO IT BURNS LIKE ONE (T6). Owner: *"yakıt yetmedi,
   * kaçamadı"*. The ships pay `missionFuel` for a round trip of this many units —
   * 52 deuterium for a 48k T2 line, about two hours of a level-6 plant. A short hop
   * would round to a drop and the gate would never close, which is a rule with no
   * decision in it.
   */
  fuelDistance: 600,
} as const;

/**
 * THE MARKS A COMMANDER MAY KEEP ON THE DISC. D183, owner instruction:
 * *"Rival 5 kişiye kadar olsun. Farklı renklerde olsun. İnsanlar birden fazla
 * kişiyi işaretlemek istiyor."*
 *
 * D103 made the mark free to move — a bookmark rather than a declaration — and
 * left it at ONE. That is the right shape for a duel and the wrong one for the
 * game actually being played: a commander with three colonies has three
 * neighbours worth watching before they have an enemy, and the one mark meant
 * choosing which of them to forget.
 *
 * FIVE, WHICH IS THE CLAN'S OWN NUMBER (`CLAN.maxMembers`) AND NOT BY ACCIDENT.
 * The ceiling exists so the disc stays readable: every mark is a reticle, a
 * colour and a place in a legend, and a disc of three hundred worlds where
 * twenty wear one is a disc with no marks on it at all. Five is a set a player
 * can hold in their head, which is the whole job of a bookmark.
 *
 * The mark still buys nothing and reveals nothing — it is a memory aid, and D127
 * still decides what any of those worlds will tell you.
 */
export const RIVAL = {
  max: 5,
} as const;

/**
 * THE FIVE-MINUTE RULE (owner, 2026-11-20; plan docs/inis-sonrasi-ilk-saat-plani-2026-11-20.md §5.6). A
 * building or instrument upgrade whose whole time is this or less takes no time at all, for everyone.
 * Ships, defence, research and satellites keep their clocks: panic defence is priced in seconds already.
 */
export const INSTANT_BUILD = {
  maxMinutes: 5,
} as const;

/**
 * KURULUŞ SAATİ (owner, 2026-11-20; plan docs/inis-sonrasi-ilk-saat-plani-2026-11-20.md §5.1). A first
 * game's first hour in the main galaxy, on the wall clock from the landing: the capital's alloy and
 * crystal works run at five times their rate. Deuterium is not boosted. A new newcomer perk is one more
 * key here and the one place it is applied.
 */
export const NEWCOMER_HOUR = {
  minutes: 60,
  /** Added to the ordinary rate: 4 makes it five-fold (owner, 2026-11-20). */
  productionBonus: 4,
} as const;

/** Personal radar discoveries for early-tier commanders; owner decisions, 2026-10-17. */
export const UNKNOWN_SIGNAL = {
  tiers: [1, 2, 3],
  gapMinutes: [120, 240],
  /** A first game's first signal (owner, 2026-10-20): soon, and never pirates. */
  firstGameGapMinutes: [2, 10],
  lifetimeMinutes: 60,
  /** Sinyal 4× (owner, 2026-11-20; plan §5.4): out, back and home from a recall, four times as fast. Fuel unchanged. */
  speedMultiplier: 4,
  minFromCapital: 400,
  minFromAnyPlanet: 250,
  noRadarRangeLevel: 1,
  placementAttempts: 40,
  warshipHulls: ['DART', 'PIKE', 'RAMPART', 'WARDEN'],
  cargoHull: 'COURIER',
  outcomeWeights: { RESOURCES: 56, ENERGY: 15, DERELICT: 12, PIRATES: 16, SKIN: 1 },
  resources: { totalMax: 1000, alloyMin: 200, crystalMin: 100, deuteriumMin: 10, deuteriumMax: 100 },
  derelictTierWeights: { 1: { 1: 80, 2: 15, 3: 5 }, 2: { 2: 90, 3: 10 }, 3: { 3: 100 } },
  derelictDamagePct: [20, 60],
  energyHours: [1, 2, 3, 4],
  energyProductionBonus: 1,
  skinCategoryWeights: { FLAG: 70, PLANET_ELEMENT: 15, RING: 15 },
  planetElementSkins: ['planet-lava', 'planet-ice', 'planet-desert', 'planet-toxic'],
} as const;

export const GALAXY = {
  /**
   * The playable volume is one sphere centred on the origin.
   *
   * 2000 → 3000 on 2026-09-18 with the seat count 300 → 1000. ×1.5 rather than ×2
   * because the shell the commanders stand on is what has to hold a thousand of
   * them, and ∛(1000/300) ≈ 1.49 keeps its spacing close to what was played. Hull
   * speeds, radar and telescope reach did NOT take the factor — a doubled disc
   * would have doubled every flight to the centre and halved every sensor's share
   * of the map. The orbit bands of rocks, pirates and the merchant DID, because
   * they are geometry: left at 2000 no rock would ever cross the commander shell.
   */
  radius: 4500,
  minSeparation: 450,
  defaultSlots: 200,

  /**
   * THE GALAXY IS LAYERED, RIM TO CORE. Owner instruction, 2026-09-18. Shares of
   * `radius`; every band is sampled uniformly by VOLUME inside its limits.
   *
   *   · commander — every person's capital, on the outer shell. Widened to the
   *     outer 35% on 2026-09-19 (owner) so a thousand people spread out; where you
   *     were seeded moves the prize by at most that third, never across the disc;
   *   · bot — the server's commanders, one band deeper. Scattered all the way
   *     round, so a raider looking inward meets one before the neutral field and
   *     the pressure on any single person is diluted (owner: *"abartmadan"*);
   *   · neutral — the search pool neutral worlds are chosen from, inside the bots;
   *   · t1 / t2Share / t3Share — where each tier is aimed within that pool. T3 is the
   *     contested core, T2 a ring around it, T1 the outer neutral band. Each tier is
   *     chosen only inside its own band (T3 below `t3Outer`, T2 up to `t1.inner`).
   *
   * THE ORDER IS THE CONTRACT: every commander outside every bot, every bot
   * outside every neutral, T1 outside T2 outside T3 (`galaxy-strata.test.ts`).
   */
  strata: {
    commander: { inner: 0.65, outer: 1 },
    bot: { inner: 0.58, outer: 0.65 },
    neutral: { inner: 0, outer: 0.56 },
    t1: { inner: 0.4, outer: 0.56 },
    t2Share: 0.28,
    t3Share: 0.13,
    /** Where T3's band ends and T2's begins. T2's ends at `t1.inner`. */
    t3Outer: 0.2,
  },

  /**
   * ASTEROIDS ORBIT. They were briefly put on straight passes, and that was wrong.
   *
   * The reasoning for a straight line was that it makes interception a closed-form
   * quadratic, and it does. What it also does is force the rocks to be SLOW: on a
   * one-way path, a craft can only ever meet a rock it is faster than, so the speed
   * band had to sit under the slowest Prospector. At those speeds a rock moved a
   * tenth of a planet-width in twenty seconds — the disc looked frozen — and
   * because lifetime is path over speed, they also lived for hours and piled up
   * fifty at a time.
   *
   * A CLOSED ORBIT REMOVES THE CONSTRAINT ENTIRELY. The rock comes back round, so
   * a craft slower than the rock still has a meeting available to it — it aims at
   * a point the rock will reach on a later pass. Interception stops being a
   * speed comparison and becomes a root find, which is a few hundred cheap
   * iterations and exact enough that the two coincide to a fraction of a unit.
   *
   * So the rocks can be as fast as they need to be to read as moving.
   */

  /**
   * New rocks entering the disc per hour. PROVISIONAL.
   *
   * RAISED 50% FROM 10.35 TO 15.525, owner decision. A denser sky: more of the
   * disc is worth looking at, both during an Asteroid Shower and between events.
   *
   * WHAT IT MOVES, BECAUSE THE FIELD IS DERIVED AND NOT STORED (A5). The existing
   * 10.35/hour field and every event lane keep their indices, rolls and appearance
   * times. The extra 5.175/hour and its matching event bonus are independent lanes
   * after that established field, so a live target never jumps or disappears.
   *
   * It is safe for a run already in the air: `resolveMiningArrival` finds its rock
   * by INDEX and does not re-check `asteroidActive`; all established indices still
   * name the same orbit. The claim rows keyed by index stay coherent for the same
   * reason.
   */
  asteroidSpawnPerHour: 15.525,

  /**
   * Game units per minute along the orbit, random inside this band and INDEPENDENT
   * OF LEVEL — a rich rock is not automatically a slow one.
   *
   * Owner instruction on 2026-09-25 slowed the established 350–750 band by 25%,
   * exactly with the Prospector. Richness remains independent from speed and the
   * period remains derived from radius and speed. The field is sampled through
   * 90% of every rock's unchanged lifetime in `invariants.test.ts`; expiry near
   * the final instant remains an ordinary CANNOT_INTERCEPT outcome.
   */
  asteroidSpeedMin: 262.5,
  asteroidSpeedMax: 562.5,

  /** How far out they run. The whole tilted orbit stays inside the playable sphere. */
  asteroidOrbitMin: 900,
  asteroidOrbitMax: 4500,
  /**
   * THE SEAT COUNT THE STATIC FIELD'S ORE BUDGET IS PRICED FOR, pinned at the 300
   * it was balanced at. The static schedule's rock COUNT is a fixed hourly rate, so
   * letting its budget follow `SERVERS.capacity` to 1000 would have made every rock
   * ~3× richer without a single balance decision (D99: capacity work may not
   * quietly rebalance). The per-player dynamic field is what scales with people.
   */
  asteroidBudgetSeats: 300,

  /**
   * Hours a rock stays in the disc before it is gone for good. PROVISIONAL.
   *
   * This is what "the asteroid got away" means, and it is now a real deadline
   * rather than a consequence of arithmetic: three to six hours is several
   * revolutions to watch it go round, long enough that an async player who checks
   * in twice a day meets a few, and short enough that the field turns over instead
   * of accumulating.
   */
  asteroidLifeHoursMin: 1,
  asteroidLifeHoursMax: 2,

  /**
   * Ore carried, by level. PROVISIONAL.
   *
   * CUT BY ROUGHLY SEVEN. The first pass sized these against the field's own total
   * and never once compared them to a refinery, which is the comparison that
   * decides whether the building half of the game has a point. It did not: a
   * single Prospector at Drill 1 brought home 3,651 an hour against a planet's
   * entire 156, so the correct play was to stop upgrading anything and mine. The
   * owner spotted it from the feel of it before any of this was measured.
   *
   * Now a rock is worth four to twenty bare Prospector loads — a prize a squadron cannot
   * empty in one trip, so two players arriving minutes apart both come home with
   * something and both know they were beaten to it. That is the race D19 is for.
   *
   * The FIELD now produces about 6,700 an hour across every player in the galaxy,
   * against a single developed planet's 674. Mining is deliberately scarce at that
   * ratio: there is not enough ore for everyone to live on it, which is what makes
   * arriving first worth anything.
   *
   * EVERY RUNG IS NOW A WHOLE NUMBER OF PACKETS. Owner instruction, 2026-09-14:
   * the ladder moved from `800 · 1600 · 3200 · 6000 · 11000` onto multiples of
   * `asteroidOreQuantum`, and it was flattened at both ends while it moved. The
   * old top was thirteen bare holds and the old bottom was two, which is not a
   * ladder of prizes so much as one prize and four consolations; five even steps
   * from four holds to twenty read as a choice at every rung. The 2026-09-18 ore
   * halving first made that two through ten; the 2026-09-20 hold halving restores
   * the ladder to four through twenty bare holds. Owner's 2026-10-12 rebalance
   * halves it again to two through ten for newly opened hours.
   */
  asteroidOreByLevel: [0, 400, 800, 1200, 1600, 2000] as readonly number[],

  /**
   * THE UNIT A ROCK'S YIELD IS COUNTED IN. Owner instruction, 2026-09-14.
   *
   * The original packet was one bare Prospector hold (400), so no trip was made
   * for a tiny remainder. The resource halving made this packet 200, and the
   * later Prospector hold halving makes it one bare hold again.
   *
   * IT BINDS THE BUDGET, NOT ONLY THE TABLE, and that is the half the first
   * attempt at this missed. The level table was never the whole story — a day's
   * yields are rescaled to fit `monthlySupply('mining', …)`, and a continuous
   * rescale turns 1,600 into 337 whatever the table says. `quantiseDailyOre` in
   * `galaxy.ts` is where the rule is actually enforced; this is the figure it
   * enforces.
   *
   * The 2026-09-18 halving took the packet from one bare 400-unit hold to half
   * a hold. The daily ore budget was halved alongside it; otherwise the old
   * cap would refill the smaller level table and leave actual rocks unchanged.
   * The 2026-09-20 hold cut changes capacity, not the field budget.
   *
   * Upgraded holds may also leave a partial final load; this packet keeps that
   * remainder in predictable 200-unit steps.
   */
  asteroidOreQuantum: 200,
  asteroidOreBudgetShare: 0.5,

  /** Legacy derived-field weights. Kept stable so an existing old-season rock never changes. */
  asteroidLevelWeights: [0, 0.4, 0.27, 0.18, 0.1, 0.05] as readonly number[],

  /**
   * Share of a rock's ore that comes back as crystal, rolled per asteroid.
   *
   * Deliberately wide. The original 25–65% band is reduced by 30% while preserving
   * its shape: rocks still differ enough to create a route choice, but contested
   * mining supplies less of the scarce resource than passive Extractors do.
   */
  asteroidCrystalShareMin: 0.175,
  asteroidCrystalShareMax: 0.455,
} as const;

/**
 * TİCARET GEMİSİ — THE SECOND PUBLIC MOMENT IN THE SKY. D156.
 *
 * A merchant rides a closed orbit four times a day and swaps one resource for
 * another at ONE fixed, published rate. It is the first thing in the galaxy that
 * turns a surplus into a shortage without a fight, and it is deliberately not a
 * market: no price discovery, no order book, no quota, no fee. A rate a player
 * can hold in their head is a rate they can plan a convoy against.
 *
 * WHAT LIMITS IT IS THE CONVOY, AND NOTHING ELSE. There is no merchant quota and
 * no one-visit-per-world rule, because the brakes already exist and are the ones
 * the rest of the game is made of: cargo capacity, a flight bay, and prepaid fuel
 * (D136). Adding a fourth brake would only make the decision less legible.
 *
 * UNLIKE A PIRATE, ITS POSITION IS PUBLIC. It is an ANNOUNCED event, so its
 * orbital elements may be published and the three-zone craft fog does not apply
 * to it — the fog rule protects pre-decision knowledge, never a public live
 * moment. Only the ACTIVE occurrence is ever published; the future calendar stays
 * on the server exactly as D149 requires of every galaxy event.
 */
export const TRADE = {
  /**
   * D208: 32 alloy = 16 crystal = 1 deuterium; unit values are 1, 2, 32.
   * This is an owner-selected, rounded L12 production reference, not a dynamic
   * scarcity estimate for every player's producers and research.
   * A live calendar keeps its persisted occurrence rate; only newly dealt fixed
   * calendars use this definition. Historical random-calendar definitions are
   * pinned separately in galaxyEvents.ts. Restamping is an explicit operator action.
   */
  rate: RESOURCE_VALUE,

  /**
   * HALF AN ARGOSY'S AUTHORED PACE, ON THE ARGOSY'S OWN SCALE. The holds took a
   * 2.5x lift on 2026-10-06 (`TRANSPORT_SPEED_MULT`) and the merchant did not, so
   * every hold now leads it five-fold. D155's lesson, applied before
   * it could be repeated: a hull's catalogue figure is divided by
   * `TRAVEL.distanceFactor` to reach units per minute, and this number already IS
   * units per minute. Measured against a rock instead — rocks run 262.5–562.5 — the
   * merchant would outrun every cargo hull in the game, and `interceptOrbit`'s
   * earliest meeting would be a lap of waiting rather than a lead. That is exactly
   * the bug the pirate lane shipped with and D155 removed.
   *
   * The Argosy is the SLOWEST cargo hull in the catalogue, so anchoring on it means
   * every hold in the game leads the merchant and the convoy decision is about how
   * much you can carry, never about whether you can catch it.
   *
   * `constants.ts` cannot import `hulls.ts` — `hulls.ts` imports this file — so
   * the anchor is written as the conversion rather than as its result, exactly as
   * `PIRATE.speedMin` names a Cataclysm. `trade.test.ts` binds it to `HULLS`.
   */
  speed: profileFlightSpeed(SUPPORT_ROUND_TRIP.at(-1)!)
    * FLEET_SPEED_FACTOR / TRAVEL.distanceFactor / 2,

  /**
   * How far out it runs. NARROWER THAN THE ROCKS' 400-2,000 ON PURPOSE.
   *
   * The fourth-power draw exists to equalise sensor OPPORTUNITY across a disc
   * where player worlds fill a volume, and a public position has no sensor
   * opportunity to equalise — everyone sees this one. What is left is distance
   * fairness, and both ends of the rocks' band hurt it: a merchant glued to the
   * centre is a free trip for whoever was seeded near the origin, and one hugging
   * the rim is a free trip for the opposite rim and an expedition for everybody
   * else. Pulling both ends in costs nothing and makes the worst case survivable.
   *
   * THE WORST CASE, VERIFIED IN `trade.test.ts`: a rim world at 4,500 and a ship
   * at 1,600 on the far side is 6,100 units. The slowed Argosy reaches that
   * rendezvous in under 130 minutes, leaving more than 50 minutes of the three-hour
   * window. Only rendezvous must precede expiry; the return may land afterwards.
   * The band deliberately stays narrow rather than scaling to the outer rim.
   */
  orbitMin: 1050,
  orbitMax: 1600,

  /**
   * Seconds a convoy is alongside before it turns for home.
   *
   * The same shape as a raid's ten-second engagement: a swap that resolved
   * instantly would have no moment to draw, and a public event with nothing to
   * watch is a menu entry rather than a moment.
   */
  dockSeconds: 10,
} as const;

/** D201's shared convoy clocks and quote limits. Route/reward math lives in rules. */
export const INTERGALACTIC_CONVOY = {
  /**
   * Owner instruction on 2026-09-25: the 4,500-radius galaxy keeps a three-hour
   * crossing. The formation traverses the complete 9,000-unit diameter at 50
   * units per minute and passes the centre halfway through the window.
   */
  durationMinutes: 180,
  /** Applies only inside the convoy intercept solver; return travel uses normal speed. */
  outboundSpeedMultiplier: 2,
  engagementSeconds: 5,
  quoteToleranceSeconds: 5,
  /**
   * HOW LONG A CONFIRMATION SHEET MAY STAY OPEN. D201.
   *
   * 15 → 45. This is the only real staleness bound (see
   * `intergalacticConvoyQuoteIsFresh`), so it has to be a window a person can
   * actually read a commitment inside of: the sheet states fuel, ETA, the whole
   * reward table and a ship chance, and fifteen seconds refused players who were
   * doing nothing but reading it. Forty-five seconds of convoy is 25 of the 4,000
   * units it crosses — six tenths of one per cent of the route — so nothing the
   * player was shown has meaningfully moved.
   */
  maxQuoteAgeSeconds: 45,
  formation: {
    // Gaps are authored per neighbouring pair: small hulls remain packed near
    // the nose while capital ranks get the full length their 2x models need.
    // Index 0 is the Rank 1 → Rank 2 centre distance, and so on.
    lateralSpacing: 64,
    rankGaps: [22, 28, 34, 34, 41, 54, 56, 68, 76, 72],
    ranks: [
      ['DART', 'PIKE'],
      ['RAMPART', 'WARDEN'],
      ['COURIER', 'VIPER'],
      ['TALON', 'STRONGHOLD'],
      ['SENTINEL', 'WAYFARER'],
      ['TEMPEST', 'BALLISTA'],
      ['LEVIATHAN', 'PRAETORIAN'],
      ['ATLAS', 'NULLIFIER'],
      ['GARBAGE_COLLECTOR', 'CATACLYSM'],
      ['CORSAIR', 'CITADEL'],
      ['PALADIN', 'ARGOSY'],
    ] satisfies readonly (readonly [MobileHullId, MobileHullId])[],
  },
  rewardPool: [
    'DART', 'COURIER', 'VIPER', 'WAYFARER', 'TEMPEST', 'ATLAS', 'CORSAIR', 'ARGOSY',
  ] satisfies readonly MobileHullId[],
} as const;

/**
 * Public galaxy moments dealt for ruleset 8+. D201.
 *
 * Every window is pinned to UTC+03:00 and half-open, and since 2026-09-16 a window
 * may name the kind of day it runs on (`days`). Lanes are allowed to overlap each
 * other and several do on purpose — the weekday convoy runs under the 21:00
 * merchant, the weekend ones under the 13:00 and 20:00 showers — because a
 * commander with one fleet and two opportunities is the choice these windows exist
 * to create. Old
 * random schedules are frozen in `galaxyEventConfigForRuleset()` and never
 * inferred from this current object.
 */
export const GALAXY_EVENTS = {
  version: 4,
  calendar: {
    /** Human-facing schedule zone; arithmetic uses the pinned offset below. */
    timeZone: 'Europe/Istanbul',
    /** Versioned TRT offset. A future legal clock change requires a new config version. */
    utcOffsetMinutes: 180,
    lowPriorityWindow: {
      startsAtLocalMinute: 0,
      endsAtLocalMinute: 8 * 60,
      targetShare: 0.2,
      overflowWeight: 0.25,
      maxDailyCount: 2,
    },
    candidateAttempts: 512,
  },
  definitions: {
    ASTEROID_SHOWER: {
      schedule: 'FIXED_DAILY',
      /**
       * VERSION 12: weekday x2/x2, weekend x2/x4 (owner, 2026-10-10).
       * Thirty-minute windows and weekday/weekend starts stay unchanged.
       * The definition version lets calendar adoption identify stale future rows.
       *
       * A SHOWER NO LONGER SIZES A LANE OF ITS OWN. Under the dynamic field
       * (`ASTEROID_DYNAMIC`) the multiplier scales the hour's per-player spawn for
       * the part of the hour the window covers, which is why a window may open on a
       * half hour: 12:30–13:00 multiplies only the second half of that hour.
       *
       * A LIVE SEASON DOES NOT GAIN IT ON DEPLOY. Calendars are dealt once at
       * creation; the running galaxy adopts this shape through the operator command
       * `pnpm season adopt-event-calendar`, which never touches a window that opened.
       */
      version: 12,
      windows: [
        { days: 'WEEKDAY', startsAtLocalMinute: 12 * 60 + 30, endsAtLocalMinute: 13 * 60,
          effect: { asteroidSpawnMultiplier: 2 } },
        { days: 'WEEKDAY', startsAtLocalMinute: 20 * 60, endsAtLocalMinute: 20 * 60 + 30,
          effect: { asteroidSpawnMultiplier: 2 } },
        { days: 'WEEKEND', startsAtLocalMinute: 13 * 60, endsAtLocalMinute: 13 * 60 + 30,
          effect: { asteroidSpawnMultiplier: 2 } },
        { days: 'WEEKEND', startsAtLocalMinute: 20 * 60, endsAtLocalMinute: 20 * 60 + 30,
          effect: { asteroidSpawnMultiplier: 4 } },
      ],
    },
    TRADE_SHIP: {
      schedule: 'FIXED_DAILY',
      /**
       * VERSION 6: every window is three hours, owner instruction 2026-09-25.
       * At radius 4,500 the slowed Argosy's worst outbound rendezvous remains under
       * 130 minutes, leaving more than 50 minutes to launch. Calendars are dealt at
       * creation, so this reaches new seasons only.
       */
      version: 6,
      windows: [
        { startsAtLocalMinute: 60, endsAtLocalMinute: 4 * 60, effect: { rate: TRADE.rate } },
        { startsAtLocalMinute: 7 * 60, endsAtLocalMinute: 10 * 60,
          effect: { rate: TRADE.rate } },
        { startsAtLocalMinute: 15 * 60, endsAtLocalMinute: 18 * 60,
          effect: { rate: TRADE.rate } },
        { startsAtLocalMinute: 21 * 60, endsAtLocalMinute: 24 * 60,
          effect: { rate: TRADE.rate } },
      ],
    },
    INTERGALACTIC_CONVOY: {
      schedule: 'FIXED_DAILY',
      /**
       * VERSION 4 IS THE WORKING WEEK AND A FOUR-HOUR PRIZE. Owner instruction,
       * 2026-09-16: weekdays 21:00–23:00, weekends 12:00–14:00 and 20:00–22:00, and
       * *"artık convoy -> saatlik üretim miktarının 4 katına kadar verecek."*
       *
       * EVERY WINDOW IS `durationMinutes` LONG (three hours in VERSION 6,
       * 2026-09-25), and that is the route contract rather than a preference: the
       * formation's speed is `2 x GALAXY.radius / durationMinutes`, so it enters one
       * rim as the window opens and clears the far rim as it closes, and
       * `intergalacticConvoySpec` refuses any other duration outright. The weekday
       * crossing now runs 21:00–24:00, which the calendar allows (a window may end
       * exactly at the day boundary).
       */
      version: 6,
      windows: ([
        ['WEEKDAY', 21 * 60],
        ['WEEKEND', 12 * 60],
        ['WEEKEND', 20 * 60],
      ] as const).map(([days, startsAtLocalMinute]) => ({
        days,
        startsAtLocalMinute,
        endsAtLocalMinute: startsAtLocalMinute + INTERGALACTIC_CONVOY.durationMinutes,
        effect: {
          routeVersion: 1 as const,
          formationVersion: 1 as const,
          resourceCapHours: 4 as const,
          fullRewardForceRatio: 1 as const,
          /** Frozen pre-D208 `combatValue({ CATACLYSM: 1 })`; hull discounts do not retune this event. */
          shipDropFullFirepower: 5_780,
          shipDropChanceAtFullQuality: 0.15 as const,
          shipCountWeights: [0.80, 0.17, 0.03] as const,
          shipTierWeights: [0.55, 0.27, 0.13, 0.05] as const,
          rewardPoolVersion: 1 as const,
        },
      })),
    },
    /**
     * ASTERYUM FIRTINASI (plan 2026-11-24 §3.2, K3). Every day 21:00–22:00 TRT the Yarık seeds
     * Asteryum; outside it none spawns. A live season gains it from `season activate-synthesis`.
     */
    ASTERIUM_STORM: {
      schedule: 'FIXED_DAILY',
      version: 1,
      windows: [
        { startsAtLocalMinute: 21 * 60, endsAtLocalMinute: 22 * 60, effect: { fieldVersion: 1 as const } },
      ],
    },
    /**
     * YARIK SAATİ (owner 2026-11-27). The Yarık is open only twice a day: in this window and in the storm.
     * It seeds no Asteryum; it only opens the room. A live season gains it from `season sync-events --kind RIFT_HOUR`.
     */
    RIFT_HOUR: {
      schedule: 'FIXED_DAILY',
      version: 1,
      windows: [
        { startsAtLocalMinute: 17 * 60, endsAtLocalMinute: 18 * 60, effect: { roomVersion: 1 as const } },
      ],
    },
  },
  mutuallyExclusive: [] as readonly (readonly [string, string])[],
} as const;

/**
 * WHEN AN ASTEROID SHOWER IS ACTUALLY FELT. Owner report, 2026-09-14:
 * *"Asteroid Shower başladığında etkinin ilk dakikalarda belirginleşmesini
 * istiyorum."*
 *
 * THE COMPLAINT WAS NOT ABOUT THE NOTIFICATION. A shower's bonus rocks were spread
 * evenly over the whole sixty minutes, so at the instant the banner appeared the
 * field held exactly as many rocks as it had a second earlier — and a commander who
 * opened the game on the announcement, looked, and saw nothing had been told the
 * truth by the copy and lied to by the disc. Measured over a hundred deterministic
 * samples the raw field grew 4.6% / 8.7% / 19.8% in the first five minutes at the
 * x3 / x5 / x10 windows; fog and sensor reach then made one commander's share of
 * that smaller still.
 *
 * HALF THE WINDOW'S BONUS IN THE FIRST TEN MINUTES (owner, 2026-10-10); the rest
 * remains sampled across the whole window. The TOTAL does not move — this is a redistribution,
 * not a bigger event — so nothing about the season's supply, the monthly allowance
 * or the shower's own multiplier changes.
 *
 * SPREAD ACROSS TEN MINUTES RATHER THAN DROPPED AT MINUTE ZERO. A single
 * instant carrying half an hour's rocks is a lottery for whoever happens to be
 * looking at the second it fires, and `interface.md`'s "Now" is about the moment
 * arriving on time, not about one commander winning it. Ten minutes is long enough
 * to open the game and short enough that the growth reads as sudden.
 *
 * IT IS GATED ON THE OCCURRENCE'S DEFINITION VERSION, NOT ON A DATE. A calendar is
 * dealt once at season creation (D149) and each row carries the version it was
 * stamped with, so a window that has already opened keeps the arrival times its
 * rocks were derived under — which is what `restampFutureOccurrences` exists to
 * respect, and what stops a lane resize moving a claim or a drill in flight.
 */
export const ASTEROID_SHOWER_FRONT_LOAD = {
  /** Occurrences stamped at or above this definition version are front-loaded. */
  fromDefinitionVersion: 5,
  /** Legacy calendars before v12 keep their original five-minute distribution. */
  tenMinuteFromDefinitionVersion: 12,
  /** Share of a window's bonus rocks that arrive inside `minutes`. */
  share: 0.5,
  /** How long the front of the window is, in minutes from its start. */
  minutes: 10,
} as const;

/**
 * THE FIELD FOLLOWS THE PEOPLE PLAYING IT. Owner instruction, 2026-09-16:
 * *"Aktif oyuncu azalınca bedava farm yapmamalı, çok oyuncu olunca asteroid yok
 * denilmemeli."*
 *
 * The derived field (`GALAXY.asteroidSpawnPerHour`, a fixed rate for the whole disc)
 * paid the same sky to three commanders at four in the morning as to forty at nine
 * in the evening: a free farm for the first and an empty disc for the second. So at
 * every hour boundary the worker counts the commanders who played in the hour just
 * gone and fixes that hour's spawn at `perPlayerPerHour` for each of them, multiplied
 * by any Asteroid Shower for the part of the hour it covers. The count is stored with
 * the hour together with the level weights used to generate it, which keeps a
 * rock's identity stable across later balance changes.
 *
 * ORE IS THE LEVEL TABLE, UNCAPPED. Owner decision, same day: the monthly allowance
 * was sized for a fixed-rate field and would shrink every rock to one packet exactly
 * when the galaxy is busiest. The table is gated by season day instead
 * (`levelUnlockByDay`), so the first days cannot flood a young economy with 8,000-ore
 * rocks.
 */
export const ASTEROID_DYNAMIC = {
  /** Rocks per active commander per hour, before any shower. Owner's number. */
  perPlayerPerHour: 0.75,
  /** A commander counts as active for the next hour if they played in this window. */
  activeWindowMinutes: 60,
  /**
   * WHO COUNTS TOWARD THE SKY, AND HOW FAST THAT FIGURE MAY MOVE. Plan §15.6 — *"Sybil sınırı
   * şart"*.
   *
   * Paying the galaxy per active commander is the right rule and an open door: accounts
   * are free, so a raw headcount of whoever logged in pays for accounts rather than for players.
   *
   * BOTH GATES, NOT EITHER. The plan writes "24 saat / küçük Core eşiği"; read as OR it defends
   * nothing, because a throwaway account passes the clock by doing nothing for a day and a
   * scripted one passes a small Core in minutes. Required together they cost a day AND real
   * production per fake commander, which is the defence.
   *
   * A NEW COMMANDER STILL GETS THE FIELD — this is about what they ADD to the global supply, never
   * about what they may fly at.
   *
   * AND THE FIGURE IS ROLLING. A raw hour lets one coordinated login move the whole galaxy's sky
   * and one quiet hour empty it; averaging over `windowHours` divides a spike by the window while
   * still letting a genuine rise arrive, over hours instead of in one.
   */
  supply: {
    /**
     * Time in the season before a commander adds to the global supply — unless they were there
     * when it opened, or their account is older than the season (2026-09-27). Also the FOUNDING
     * DAY: an hour that opens inside it spawns against its own raw count, never the rolling mean.
     */
    graceMinutes: 24 * 60,
    /** …and the Core they must have reached. Both are required. */
    coreLevel: 3,
    /** Hours averaged into the figure an hour spawns against. */
    windowHours: 6,
  },
  /**
   * The highest level a rock may roll, by season day: *"İlk gün sadece level 1-2,
   * ikinci gün level 1-2-3, üçüncü gün 1-2-3-4, dördüncü gün artık hepsi."* The last
   * entry holds for every later day.
   */
  levelUnlockByDay: [2, 3, 4, 5] as readonly number[],
  /**
   * Current spawn chances by level. Higher levels taper a little more sharply than
   * the legacy derived field: L5 moves from 5% to 4% (twenty percent rarer), with
   * the released share flowing mostly to L1. Kept here so old derived seasons retain
   * their byte-stable `GALAXY.asteroidLevelWeights` schedule.
   */
  levelWeights: [0, 0.44, 0.26, 0.17, 0.09, 0.04] as readonly number[],
  /**
   * WHERE DYNAMIC ROCKS ARE NUMBERED, CLEAR OF THE DERIVED FIELD. The legacy field of
   * a thirty-day season stops near twelve thousand indices; ten million leaves it
   * room forever. Each hour owns `indexSpanPerHour` indices, so a rock's hour is
   * readable from its index and no two hours can collide. A thirty-one-day season's
   * last index is ~84 million, well inside a Postgres integer.
   */
  indexBase: 10_000_000,
  indexSpanPerHour: 100_000,
  /**
   * AN HOUR OPENED LATE STILL GETS ITS WHOLE HOUR if the worker reached it within
   * this many minutes; later than that, only the minutes that are left are paid, so
   * a worker coming back from an outage does not drop a missed hour's rocks at once.
   */
  lateStartGraceMinutes: 5,
} as const;

/**
 * WRECKAGE. D32.
 *
 * A resolved battle leaves a field of debris at the DEFENDER's coordinates, holding
 * a share of the resource value of every non-ground hull destroyed on both sides.
 * It is public, it decays, and anybody can fly out and take what is left.
 *
 * WHY THIS IMPORT IS SAFE WHEN EXPEDITIONS ARE NOT. The single mechanic most
 * blamed for emptying OGame's PvP layer is the expedition: it creates resources out
 * of nothing, so it competes with war and eventually replaces it. **Debris is made
 * of ships, and ships only die because somebody attacked.** It is strictly
 * downstream of combat — if raiding stops, the wreckage stops — and no
 * implementation decision may break that property.
 *
 * WHAT IT BUYS, and it is four things at once:
 *   · the loser is partly refunded, so a lost fleet is not a total write-off
 *   · a private fight becomes a PUBLIC, TIMED, CONTESTED second event
 *   · somebody who is not in the war gets a reason to watch other people's
 *   · a big battle becomes a landmark on the map
 *
 * GROUND UNITS CONTRIBUTE NOTHING. They already have `COMBAT.defenceSalvage` at
 * 60%, and counting them here would return about 85% of a defender's losses — a
 * fortress that profits from being attacked.
 *
 * IT IS WEALTH, NEVER DOMINION. Dominion is exactly zero-sum across the galaxy and
 * only combat generates it (D2). Wreckage was not taken FROM anybody, so crediting
 * it to the ladder would create score from nothing.
 *
 * BOTH NUMBERS ARE PROVISIONAL and neither has a simulation behind it — there is no
 * combat in the mining model and no mining in the season model. `share` is the one
 * to watch: if harvesting out-earns raiding it has become an expedition after all.
 */
export const DEBRIS = {
  /** Share of destroyed non-ground hull value that becomes wreckage. PROVISIONAL. */
  share: 0.30,
  /**
   * Minutes until a field is worthless. PROVISIONAL.
   *
   * 180 → 20 AT D63, which is the "come DOWN to make the race sharp" this comment
   * predicted, arriving for a reason it did not: at the new hull speeds a field
   * lasted thirty crossings of the whole disc, so every player in the galaxy could
   * reach it several times over and there was no race at all. Twenty minutes is
   * about five legs — near enough that being close matters, far enough that a
   * commander who sees it can still get there.
   */
  decayMinutes: 40,
  /**
   * Below this a field is not worth creating; it would be noise on the disc.
   *
   * HALVED WITH THE HULLS AT D61. This threshold is denominated in ship value, so
   * leaving it at 200 while every hull price halved would have doubled it in real
   * terms — and it did, immediately: five debris tests went from a field to no
   * field at all. A constant priced in another constant has to move with it.
   */
  minimum: 250,
} as const;

/**
 * WHAT A GARBAGE COLLECTOR LIFTS OFF ITS OWN BATTLE. D200, owner instruction.
 *
 * *"Savaş bitiminde geri dönerken debris oluşmuşsa 15k debris'ten alır."* Each
 * collector in the attacking wing that SURVIVES the fight takes up to this much of
 * the wreck the fight made, split the way the wreck is split, before the rest is
 * left in orbit as the ordinary public field. `settleWreck` is the only statement.
 *
 * NOT A HOLD. The owner's words again — *"ambar kapasitesi olarak değil de başka
 * bir şey"* — and it matters: `fleetCargo` is the loot ceiling, and a collector
 * that lifted it would be a transport in disguise at three times a transport's
 * price. It carries nothing a raid takes from a store, and nothing a store holds.
 *
 * STILL DOWNSTREAM OF COMBAT, which is what keeps D32's import safe. A collector
 * can only ever lift what the battle it flew into destroyed: it cannot be aimed at a
 * field, a rock or anything but a fight, and it collects at the instant that fight
 * resolves. Wreckage stays Wealth and never Dominion (D2), whoever takes it.
 */
export const SALVAGE = {
  /**
   * WRECK ONE SURVIVING COLLECTOR LIFTS, in resource units. Owner's number, halved 2026-09-22.
   *
   * IT WAS 15,000, AND THAT MADE THE HULL FREE MONEY. Measured: a collector cost 26,000 AE, lifted
   * 15,000 a trip against 1,920 AE of fuel, and so repaid itself in TWO trips and then ran for
   * ever at no cost. The chat logs' complaint — *"eşit güçteysek bile adam kafa atıp geçiyor,
   * hurdacı ile toplayıp geçiyor"* — is that arithmetic, not the wreck rule: the owner closed the
   * origin-split fix on 2026-09-21 and sent the question here instead (*"Hurdacıyı düzenleriz
   * kalibre ederiz"*).
   *
   * Halved, with the thirst tripled and the room it occupies raised to 40, a fleet of collectors
   * is a real commitment of hangar space, ore and deuterium. The wreck is still public and still
   * the attacker's to take; what changed is what taking it costs.
   */
  perCollector: 7_500,
  /**
   * ITS FUEL MASS, SET BY HAND — THE ONE EXCEPTION TO D195. Owner instruction,
   * 2026-09-20 and recalibrated 2026-10-07 from 90 to 20 deuterium on the card.
   * `hullFuelRate` reads one tenth of this 200 mass; mission charges use the same mass.
   * `hullFuelMass` reads it; nothing else may derive it from price.
   */
  fuelMass: 200,
} as const;

/**
 * THE GALAXY'S CONVERSATION, IN THE ONE PLACE BOTH ENDS READ. D77.
 *
 * The route and the composer have to agree about the ceiling or the composer lets a
 * player type a message the server then refuses. It lived as a literal `280` in
 * `routes/chat.ts` and a second literal in the client, and when the clan channel was
 * added the client quietly started reading `CLAN.chatMaxChars` for BOTH channels —
 * which coupled the galaxy's limit to a constant that has nothing to do with it.
 */
export const CHAT = {
  maxChars: 280,
  burst: 5,
  windowSeconds: 10,
} as const;

export const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '👏'] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

/**
 * THE PLANNED MAINTENANCE WINDOW. Scaling plan F0.9, owner K5 (2026-10-28) and K7
 * (2026-10-28, additions 2026-10-30): a midnight 30–60 minute stop for load tests on
 * production hardware. Nothing hostile may land inside it.
 */
export const MAINTENANCE = {
  /** It is announced this long before it opens, and the refusal starts with it. */
  noticeHours: 24,
  /** Shutting down and starting up take minutes: an arrival this near either edge is refused too. */
  guardMinutes: 5,
  minMinutes: 15,
  maxMinutes: 120,
  /** Never this near a season's end (K7.2). */
  seasonEndClearHours: 24,
  /**
   * Never this near a big galaxy event (K7.2). Big means contested and time-boxed
   * (owner, 2026-10-30): the trade ship sails four times a day and may overlap.
   */
  eventClearHours: 1,
  bigEvents: ['INTERGALACTIC_CONVOY', 'ASTEROID_SHOWER'],
} as const;

export const SEASON = {
  days: ECONOMY_PROFILE.seasonDays,
  /** Frozen finale before the next world opens. D88. */
  afterglowMinutes: 5,
  /** Above this, an upgrade no longer repays before the wipe — the sunset phase. */
  investmentHorizonShare: 0.7,
  /** The three public transitions after the opening act. D96. */
  actBoundaries: [
    // Preserve the 30-day season's absolute act and research opening times.
    { id: 'war', share: 1 / 7 },
    { id: 'consolidation', share: 2 / 7 },
    { id: 'sunset', share: 3 / 7 },
  ],
} as const;

/**
 * THE SHAPE OF THE WORLD ABOVE ONE GALAXY. D21, superseded in capacity by D99.
 *
 * At most two live galaxies exist; each admits three hundred commanders. A player owns one
 * seasonal identity in exactly one of them, and galaxies fill strictly in order —
 * nobody may take a slot in the second until the first has none left.
 *
 * D99 keeps the sequential frontier as the empty-shard mitigation while raising
 * the one supported active galaxy to 300. The disc radius and every travel/intel
 * constant stay fixed: capacity work may make the implementation cheaper, but it
 * may not quietly rebalance the game. The denser neighbourhood is a playtest
 * consequence recorded in the decision.
 */
export const SERVERS = {
  /** How many galaxies may be advertised and opened at once. D100. */
  count: 2,
  /**
   * Commander seats per galaxy — also the number of reserved capital slots.
   * 300 → 1000 on 2026-09-18, owner instruction, with the radius taken ×1.5 so the
   * rim keeps roughly today's neighbour spacing (`GALAXY.radius`).
   */
  capacity: 1000,
  /**
   * How long a player counts as "in game" after their last authenticated request.
   *
   * Only ever used for the population figure on the server list. Generous on
   * purpose: this game is played in gaps, and a commander reading a battle report
   * for four minutes has not left.
   */
  onlineWindowMinutes: 5,

  /**
   * THE OTHER POPULATION WINDOW: how far back "was here today" reaches.
   *
   * A live five-minute count is the honest answer to "who is at the controls" and
   * a misleading answer to "is this galaxy alive". Astera is played in gaps of
   * hours across a whole day, so at any given minute most of a full galaxy is
   * offline by construction — and a commander who opens the disc at four in the
   * morning, sees four people and concludes the game is dead has been told the
   * truth and misled by it.
   *
   * A DAY RATHER THAN A SESSION, because the thing being counted is the population
   * of a place, not the length of a visit. It is counted off the same
   * `players.lastActiveAt` column the live figure reads, over the same index, so
   * the second figure costs one more `count(*)` on a query that was already being
   * made — no table, no cache, and nothing to keep in step.
   */
  dayWindowMinutes: 24 * 60,

  /**
   * HOW LONG A COMMANDER MAY BE AWAY BEFORE THEIR WORLD IS RECLAIMED. Owner
   * instruction: *"bir oyuncu 3 gün boyunca oyuna girmezse gezegeni silinsin ve
   * böylece serverlarda yer açılır. Pasif hesaplar birikmez."*
   *
   * THE SEAT IS THE SCARCE THING AND THIS IS WHAT KEEPS IT MOVING. A galaxy holds
   * three hundred commander seats and galaxies fill strictly in order, which is the mitigation
   * the empty-shard risk has — and it works exactly backwards once the seats are
   * held by people who signed up on day one and never returned. Three hundred commanders
   * of whom most are inert is not a populated galaxy; it is an empty one that
   * cannot be joined.
   *
   * THREE DAYS IS SHORT, AND IT IS SHORT ON PURPOSE. A season is fourteen days,
   * flights are minutes, and this game is played in gaps of a few hours — somebody
   * still playing simply cannot cross three days without opening it. The number is
   * measured from `players.lastActiveAt`, which every authenticated request
   * advances (throttled to once a minute), so it means "has not opened the game"
   * and not "has not acted".
   *
   * THE ACCOUNT SURVIVES. Only the season presence is reclaimed: the record folds
   * into `accounts.lifetime` exactly as a wipe folds it, and the commander can
   * sign in and take a seat in whatever galaxy is open. Owner decision, and it is
   * why this is called reclaiming rather than deleting.
   */
  idleDays: 3,
} as const;

/**
 * THE PIRATE LANE'S THREE RATES, AND WHY THERE ARE THREE RATHER THAN ONE.
 *
 * Density has been raised twice and each raise APPENDED a lane instead of moving
 * the dial, for the reason written over `generatePirateSchedule`: a pirate is
 * derived from the season key on every read, so squeezing the interval moves the
 * appearance time, orbit and index of every target already in the sky — including
 * the one a commander has a fleet in the air toward. Keeping the earlier rates
 * named is what lets each lane be rebuilt byte for byte.
 *
 *   · 0.02 — the original lane;
 *   · 0.03 — the 2026-09-14 +50%, its own seed-shifted lane;
 *   · 0.06 — the owner's *"korsan yoğunluğunu 2 katına çıkar"* on the same day,
 *     a third lane carrying the whole 0.03 difference.
 *
 * Only the last figure is the galaxy's actual candidate rate; the first two exist
 * so the composer can subtract.
 */
const PIRATE_ESTABLISHED_SPAWN_PER_SEAT_PER_HOUR = 0.02;
const PIRATE_INCREASED_SPAWN_PER_SEAT_PER_HOUR =
  PIRATE_ESTABLISHED_SPAWN_PER_SEAT_PER_HOUR * 1.5;
const PIRATE_SPAWN_PER_SEAT_PER_HOUR = PIRATE_INCREASED_SPAWN_PER_SEAT_PER_HOUR * 2;

/**
 * KORSAN FİLOLARI — THE GALAXY'S THIRD TARGET CLASS. D150.
 *
 * Every number here is PROVISIONAL and closes by playtest, not by argument. What
 * is NOT provisional is which dials may be turned: `docs/balance.md` records the
 * VFR blocker, and a pirate is a brand-new resource tap sitting right on top of
 * it. Spawn rate, fleet size, level weights, `hoardValueMult`, the one-raid-per-
 * world rule and the flight-bay cost are all legitimate throttles. Loot grade,
 * hull HP, `defenceSalvage`, the Hangar constants and any acceptance band are NOT
 * — widening one of those to make this feature pay would be the exact move
 * CLAUDE.md forbids.
 *
 * THE REAL THROTTLE IS NOT A NUMBER AT ALL. Loot is capped by
 * `fleetCargo(survivors)`, so carrying the prize home costs combat power on the
 * way out. That is `game-design.md`'s raid decision — how much cargo you bring
 * depends on what you believe is there — moved onto a target that cannot shoot
 * first. The tap itself is a decision.
 */
const PIRATE_SPEED_MULT = 0.70;

export const PIRATE = {
  /**
   * Owner's 2026-10-12 budget. Captured in newly opened hours, so the running
   * season can adopt it without changing a contact or a raid already in flight.
   * Ore is Alloy + Crystal. The decisive 60% share caps L4 ore at 3k and D at 199.
   * Actual profit still pays fleet losses, repair and both flight legs.
   */
  balanced: {
    oreValueMult: 0.4,
    oreByLevel: [0, 600, 1200, 2500, 5000] as readonly number[],
    deuteriumByLevel: [0, 50, 100, 200, 333] as readonly number[],
    alloyShare: 0.65,
    fuelMult: 40,
  },
  /**
   * HOW FAR THE REAL RENDEZVOUS MAY SIT FROM THE ONE THE PLAYER READ. D183.
   *
   * Owner report: *"Bir kullanıcı gönderirken 10dk yazıyordu, gönderme tuşuna
   * bastım 40dk'ya çıktı."* Measured, and it is real and worse than reported: a
   * quote half a minute old drifts by more than a minute in about 1.5% of solves,
   * and the worst case in a 20,000-solve sweep went from 5.1 minutes to 56.3.
   *
   * WHY IT JUMPS RATHER THAN SLIDES. `interceptOrbit` finds the FIRST meeting, and
   * a wing slower than the pirate does not chase it — it waits for the orbit to
   * come round. That meeting is a narrow window, and a fleet that leaves a moment
   * too late misses it entirely and is quoted the NEXT lap. Nothing is wrong with
   * either answer; they are answers to two different instants.
   *
   * SO THE LAUNCH CHECKS THE QUOTE. A raid cannot be recalled (P3), so committing a
   * fleet to a number the player never saw is the one thing this surface may not
   * do. A minute is wide enough that ordinary staleness never trips it and narrow
   * enough that a missed lap always does.
   */
  quoteToleranceMinutes: 1,
  /**
   * WHAT A PIRATE'S GUNS ACTUALLY DO, by level, against the table's own figures.
   *
   * The ONLY combat modifier in the feature, and it lives on ATTACK alone. D11
   * locks combat simple, so this is not a fifth axis: it rides the existing
   * `CombatSide` interface, applies once inside `statsFor`, and is therefore
   * honoured identically in the damage pool and in the casualty arithmetic —
   * which is the one bug `combat.ts` would hide best.
   *
   * HP IS DELIBERATELY UNTOUCHED. A level 4 pirate flies a Cataclysm: 800 attack
   * becomes 680, and all 448 hit points remain. It has to stay genuinely
   * dangerous while you are shooting at it, or the ship it is guarding is not a
   * prize.
   */
  damageMult: { 1: 0.5, 2: 0.65, 3: 0.75, 4: 0.85 },

  /**
   * Chance one of its hulls comes home with you, on a DECISIVE win only.
   *
   * The inverse of the damage table, and that inversion IS the decision: the
   * pirate that is cheapest to beat carries the ship worth least. Anything short
   * of DECISIVE pays nothing here — survivors fly away with their own ships.
   *
   * The 2026-09-18 reduction makes the weighted chance across the pirate level
   * distribution 30.12% on a decisive win, while preserving the easier target's
   * better odds. A non-decisive result still pays no hull.
   */
  captureChance: { 1: 0.4, 2: 0.28, 3: 0.16, 4: 0.12 },

  /** Ships in one pirate. Small on purpose: this is a fight you can read. */
  sizeMin: 2,
  sizeMax: 5,

  /** How often each level turns up. Must sum to 1 across levels 1-4. */
  levelWeights: [0, 0.45, 0.3, 0.18, 0.07] as readonly number[],

  /**
   * The hoard, as a multiple of what the pirate's own hulls are worth.
   *
   * Above 1 by construction: a prize smaller than its escort makes "never launch"
   * the only rational line. It is swept so `E[net]` is positive for a correctly
   * composed fleet and negative for a wrong one — see `docs/balance.md`.
  * D204 raises the shared multiplier from 1.4 to 1.82, increasing Alloy,
  * Crystal and Deuterium by 30% without changing their relative shares.
   */
  hoardRewardScale: 1.3,
  hoardValueMult: 1.82,
  /**
   * WHAT A PIRATE PAYS IN DEUTERIUM: this multiple of what its OWN hulls burn over one
   * `FUEL.reference` span. Owner decision, 2026-09-22.
   *
   * THE DEUTERIUM WAS A SHARE OF THE HOARD AND THAT WAS THE DEFECT. Fuel is what makes a raid cost
   * something (D136), so the rule has always been that a hoard must not refill the tank it
   * emptied — but the share was measured against the HOARD (1.3%, comfortably "a garnish") instead
   * of against the FLIGHT. Measured against the flight, a level-4 hoard paid 1,155 deuterium for a
   * raid burning 294: the lane refuelled itself nearly four times over, silently, for twelve days.
   *
   * PRICING IT OFF THE PIRATE'S OWN THIRST puts the reward and the cost in the same unit, so
   * over-committing is punished by arithmetic rather than by a cap: bring twice the pirate's
   * strength and the prize roughly doubles your fuel back; bring five times and it pays nothing;
   * bring eight and the raid costs you deuterium.
   *
   * FIVE, chosen across the owner's stated 4–6 by measuring that curve — at four a two-times wing
   * returns only 1.6x, at six a five-times wing still breaks even.
   */
  hoardFuelMult: 5,
  /** Frozen admission valuation; reward tuning must not re-index a live pirate field. */
  hoardAdmissionValueMult: 1.4,
  /**
   * How the hoard splits. Deuterium is the smallest share: it is also fuel.
   *
   * CUT TWICE AND THEN RAISED ONCE, ALL THREE ON OWNER INSTRUCTION: 0.15 → 0.075
   * → 0.008 → 0.01125 (D176). At the old 1.4 multiplier the richest level-4
   * hoard paid about 700 deuterium. D204 leaves this share intact and raises the
   * common multiplier instead, taking every resource — including that ceiling —
   * up by 30% while preserving the ladder.
   *
   * WHY A SHARE AND NOT A CAP. A flat `min(deuterium, 500)` was the obvious shape
   * and it flattens the ladder: levels 2, 3 and 4 would all have paid 500 at the
   * top, and the level badge is exactly the number a commander prices the fight
   * against. Scaling keeps each hoard proportional to what the pirate is worth,
   * which is the property the whole hoard is built on. D176's measured ceilings
   * were 64 · 192 · 401 · 699; D204 scales the same ladder by 1.3.
   *
   * WHY IT IS THIS SMALL AT ALL. Fuel is what makes a raid cost something (D136):
   * it is paid in full at launch and never refunded. A hoard that hands the tank
   * back turns the pirate lane into a loop that funds its own next trip, which is
   * the one thing this reward may not become. Deuterium is now a garnish; alloy
   * and crystal are the prize.
   *
   * NOT REDISTRIBUTED, on purpose. Moving the freed share onto alloy and crystal
   * would have kept the lane paying what it always paid, in a currency that is
   * easier to spend — the opposite of the instruction. So these no longer sum to
   * 1 and `hoardValueMult` is not the whole multiplier: a hoard is worth
   * `hoardValueMult × 0.86125` of the pirate's hulls. D204 deliberately moves
   * `hoardValueMult` to 1.82 because all three resources must rise together.
   * `pirates.test.ts` reads both numbers and asserts their product, and samples
   * the ceiling rather than trusting this comment.
   */
  hoardShare: { alloy: 0.55, crystal: 0.3, deuterium: 0.01125 },

  /**
   * New pirates per SEAT per hour, and the galaxy-wide rate that follows.
   *
   * Per seat because content that does not scale with the galaxy dies when the
   * galaxy grows: a fixed rate that feels alive at 40 commanders is an empty sky
   * at 300. The absolute figure is derived here once so the lane generator stays
   * a pure function of the season key rather than of a live population count.
   */
  spawnPerSeatPerHour: PIRATE_SPAWN_PER_SEAT_PER_HOUR,
  /**
   * THE SEATS THE DERIVED (LEGACY) LANE IS PRICED FOR, pinned at 300. Since ruleset
   * 9 (2026-09-19) a new season spawns pirates per ACTIVE commander (`dynamic`
   * below), so this lane only ever serves a season created before it — and those
   * were 300-seat galaxies. Following `SERVERS.capacity` to 1000 would have tripled
   * such a season's pirates and its external supply without a decision.
   */
  legacySeats: 300,
  spawnPerHour: PIRATE_SPAWN_PER_SEAT_PER_HOUR * 300,
  establishedSpawnPerHour: PIRATE_ESTABLISHED_SPAWN_PER_SEAT_PER_HOUR * 300,
  /** The first two lanes together: the field as it stood before the doubling. */
  increasedSpawnPerHour: PIRATE_INCREASED_SPAWN_PER_SEAT_PER_HOUR * 300,

  /**
   * THE DYNAMIC PIRATE FIELD. Owner instruction, 2026-09-19: pirates spawn like the
   * rocks — per commander who actually played, not per seat. Every hour the worker
   * counts active eligible people plus half of active bots (`countEligibleCommanders`)
   * and that hour spawns `activePlayers × perActivePlayerPerHour` pirates,
   * and never fewer than `floorPerHour`, so a commander alone at four in the morning
   * still has a target. A 1000-seat galaxy with 200 people on is ~50 an hour; a
   * quiet night is one.
   *
   * THE RATE IS THE THROTTLE, NOT A DAILY BUDGET. The derived lane admitted pirates
   * against a per-seat monthly allowance because its count was fixed in advance. An
   * hour here is sized to who is actually playing, so the allowance's job — keeping
   * external supply proportional to the population — is done by the rate itself.
   * Each pirate's roster, hoard and capture rules are exactly the derived lane's.
   *
   * Indices live above every derived lane's (`indexBase`) and each hour owns a
   * span of them, so a pirate's handle and its `pirate_state` row are stable the
   * moment its hour is written.
   */
  dynamic: {
    perActivePlayerPerHour: 0.25,
    floorPerHour: 1,
    indexBase: 1_000_000,
    indexSpanPerHour: 1_000,
  },

  /** Hours a pirate rides its orbit before it is gone for good. */
  lifeHoursMin: 2,
  lifeHoursMax: 4,

  /**
   * Game units per minute along the orbit, OFF THE HULL TABLE'S OWN SCALE. D155/D203.
   *
   * THIS WAS THE ONE NUMBER IN THE FEATURE THAT WAS MEASURED AGAINST THE WRONG
   * THING. It read 200-420 and called itself "deliberately under the rocks", which
   * it was — rocks now run 262.5–562.5. But the craft that chases a rock is a
   * Prospector at 618.75, and the craft that chases a pirate is a warship. A hull's
   * catalogue figure is divided by `TRAVEL.distanceFactor` to get units per minute
   * and a pirate's speed already IS units per minute, so on one scale the old band
   * was 240-504: faster than every ship in the game, the Dart included.
   *
   * `interceptOrbit` was right the whole time and that was the problem. A closed
   * orbit comes back round, so a rendezvous exists at any speed — but when the
   * target outruns the chaser the earliest one is not a lead, it is the far side of
   * the circle after a lap of waiting. Measured over the generated lane, a Dart's
   * median meeting sat a third of a revolution away with three quarters of them
   * PAST the pirate's current position. That is the exact complaint D40 and D121
   * answered for the rocks — "the craft sets off in an unrelated direction" — and
   * it was live on this lane from the day it shipped.
   *
   * SO BOTH ENDS ARE READ OFF THE CATALOGUE. The player's catalogue takes the
   * shared 25% fleet slowdown, then the owner-selected pirate factor removes a
   * further 30%. The multiplier is shared so the range cannot distort:
   *
   *   · TOP — 70% of the slowed Dart's pace. Every Skirmisher outruns the fastest
   *     pirate, so whether you can catch one is never a question about your wallet.
   *   · FLOOR — 70% of the slowed Cataclysm's pace. The Citadel now outruns this
   *     end as a deliberate consequence of slowing every pirate by the same share.
   *
   * A pirate now moves like the fleet it is rather than like a rock, which is also
   * the honest reading of what a player is looking at. `pirates.test.ts` asserts
   * both anchors against `HULLS` and re-measures the lead over the generated lane.
   * The orbital period follows from this and the radius — about twenty minutes at
   * the inner edge and two hours thirteen minutes at the outer — and that shortest period is
   * what sets the ceiling on `bearingMs` below.
   */
  speedMin: profileFlightSpeed(20) * FLEET_SPEED_FACTOR
    * PIRATE_SPEED_MULT / TRAVEL.distanceFactor,
  speedMax: profileFlightSpeed(15) * FLEET_SPEED_FACTOR
    * PIRATE_SPEED_MULT / TRAVEL.distanceFactor,

  /** How far out they run. Same band and same draw as the rocks. */
  orbitMin: 900,
  orbitMax: 4500,

  /**
   * HOW FAR AHEAD A PIRATE'S MOTION IS PUBLISHED. Derived, never typed.
   *
   * `TRAFFIC.bearingMinutes` is four minutes and it was written for a STRAIGHT
   * leg. A pirate's shortest revolution is about twenty minutes since D203 slowed
   * the lane to fleet pace, so four minutes of a closed orbit is a quarter of a
   * lap: the straight chord the client draws between the two published points
   * would visibly cut through the middle of the orbit.
   *
   * Ten seconds is under three degrees of arc at the very worst radius, which no
   * eye separates from the curve, and the client's own coasting margin covers a
   * late read. It was under seven before D155 and the slower lane only widened the
   * margin — this floor is set by the refetch interval, never by the speed. IT MAY NEVER GO BELOW `TRAFFIC.refreshMs`: a window shorter than
   * one refetch is a window that names a destination, and CLAUDE.md records that
   * this project has already shipped that bug once. Written as a MULTIPLE of the
   * poll interval so the two cannot drift apart again.
   */
  bearingMs: TRAFFIC.refreshMs * 2,
} as const;

/**
 * THE PAUSE AFTER A SQUADRON LANDS ON ONE OF YOUR OWN WORLDS. Owner plan, Faz 2A.3.
 *
 * Recall and a chosen pace together make a fleet very hard to catch; without a floor they make it
 * impossible. Bounce a wing between two of your own worlds with an instant turnaround and it is
 * never on the ground when a raid arrives — so the one counter-play a raider has, the moment of
 * landing, has to last long enough to BE a moment.
 *
 * FIVE MINUTES, ON ARRIVAL RATHER THAN ON LAUNCH. Raid waves land fifteen to twenty minutes apart,
 * so this does not break a chase; it closes the bounce, which needs the turnaround to be instant
 * to work at all. It holds the TRANSFER lane only: reinforcing a world is not a reason that world
 * may not fight from there, and a recall is not a launch.
 */
export const TRANSFER_COOLDOWN_MINUTES = 5;

export const MULTI_WORLD = {
  /**
   * THE RULESET A NEW SEASON IS CREATED AT. 7 → 8 at D201, with the authored
   * fixed public-event calendar and Intergalactic Convoy. Older seasons retain
   * their persisted random calendars; this default affects new seasons only.
   * 10 → 11 on 2026-09-23 with the fleet escape (`fleetEscapeRulesetVersion`).
   * 12 → 13 adds its five-combat-ship floor for newly dealt seasons.
   * 13 → 14 on 2026-09-30: persistent ship damage, the Repair Station, Industrial and
   * radiation (`shipDamageRulesetVersion`, owner decision K5 — with the next season).
   * 14 → 15 on 2026-10-02: Klan Savunma Desteği and the defence posture
   * (`clanDefenseRulesetVersion`, owner decision K11 — with the next season).
   * 15 → 16 on 2026-10-04: monuments and fixed HP radiation, for new seasons only.
   * 16 → 17: shared two-axis monument motion and entity radiation in new seasons.
   * Live v16 seasons adopt the same behavior through a separate explicit idle cutover.
   * 17 → 18: calibrated fixed radiation levels and four-rung Radiation Shielding.
   * Older live seasons adopt them through a separate idle cutover, preserving all other rules.
   * 18 → 19 on 2026-10-26: the commander ship escorts fleets (`ADMIRAL_RULESET`). A live v18
   * season takes it through `season activate-admiral`, from one explicit instant.
   * 19 → 20 on 2026-11-24: moons (`MOON.rulesetVersion`, owner). A live v19 season takes them
   * through `season activate-moons`, from one explicit instant (V62).
   */
  rulesetVersion: 20,
  /** Monument and fixed HP radiation are dealt together, after every adapter is complete. */
  monumentRulesetVersion: 16,
  /**
   * TAKTİK GERİ ÇEKİLME ARRIVES WITH A SEASON, NEVER INSIDE ONE. Owner decision,
   * 2026-09-23. A live season keeps the battle rule it was dealt: a fleet its owner
   * left home against a 10× raid under the old rule is not told mid-season that it
   * would now have run. See `ESCAPE` and `escape.ts`.
   */
  fleetEscapeRulesetVersion: 11,
  /** The five-combat-ship floor is dealt to new seasons only. */
  fleetEscapeMinimumRulesetVersion: 13,
  /**
   * KALICI GEMİ HASARI ARRIVES WITH A SEASON, NEVER INSIDE ONE. Owner decision,
   * 2026-09-29 (`plan.md` K5). Persistent damage, the Repair Station, Industrial and
   * radiation all read this one boundary. `rulesetVersion` itself is raised to meet it
   * only once the whole feature is in (`plan.md` F13), so no season is dealt half of it.
   */
  shipDamageRulesetVersion: 14,
  /**
   * KLAN ORTAK SAVAŞI, AND ITS OWN BOUNDARY. Owner design, 2026-09-20.
   *
   * Clan level, the clan treasury and the joint war operation exist only in a
   * season created at or above this ruleset. A live season is never backfilled:
   * its clans keep `level = null`, every treasury and war mutation refuses, and
   * its Dominion, reports and raid loot semantics stay exactly as they were dealt.
   */
  clanJointWarRulesetVersion: 10,
  /**
   * KLAN SAVUNMA DESTEĞİ, AND ITS OWN BOUNDARY. Owner decisions, 2026-10-01
   * (`docs/clan-defense-support-plan.md`).
   *
   * Clanmates' support waves, the per-world defence posture (escape / support /
   * hold) and the multi-defender battle exist only in a season dealt at or above
   * this ruleset. Below it the posture is never read and the fleet escape stays
   * the automatic rule the season was dealt.
   */
  clanDefenseRulesetVersion: 15,
  /**
   * 9 · 2026-09-19: pirates spawn per ACTIVE commander, hour by hour (`PIRATE.dynamic`),
   * instead of the per-seat lane derived from the key. A season created below this
   * keeps its derived lane for life — a pirate is never re-dealt under a live season.
   */
  dynamicPirateRulesetVersion: 9,
  /** D2's uncapped additive Dominion. Earlier seasons retain the bounded curve. */
  dominionLinearRulesetVersion: 7,
  /** Old hull rows may exist only before this offline season boundary. D148. */
  fleetCatalogRulesetVersion: 4,
  /** Persisted galaxy-event calendars exist only on freshly created seasons at this boundary. */
  galaxyEventsRulesetVersion: 4,
  /**
   * THE TRADE SHIP'S OWN BOUNDARY, AND WHY IT IS NOT `galaxyEventsRulesetVersion`.
   * D156.
   *
   * A season's event calendar is dealt ONCE, at creation, and persisted. A live
   * season therefore has no TRADE_SHIP rows and can never grow any, which is the
   * whole of "ships only in new seasons" — so the gate has to be a second
   * constant rather than a bump of the first.
   *
   * RAISING `galaxyEventsRulesetVersion` TO 5 WOULD HAVE KILLED THE ASTEROID
   * SHOWER OUTRIGHT, and it is written down here because it is not visible from
   * either constant on its own. `seedGalaxyEventCalendar` returns early when
   * `season.rulesetVersion < MULTI_WORLD.galaxyEventsRulesetVersion`, and
   * `season.rulesetVersion` defaults to `rulesetVersion` — so moving both to 5
   * looks like a no-op and is one, while moving only the gate leaves every new
   * season with NO calendar at all. The gate stays at 4; the ruleset moves to 5;
   * the trade lane reads the constant below.
   */
  /**
   * D166 RESHAPED THE MERCHANT'S CALENDAR (four a day, one of them at night), and a
   * calendar is dealt once at creation and persisted (D149). So the gate moves with
   * it: seasons already running keep the three-a-day schedule they were dealt, and
   * only seasons created past this boundary get the new one.
   */
  tradeShipRulesetVersion: 6,
  /** D201 replaces both legacy random lanes with authored fixed daily windows. */
  fixedGalaxyEventScheduleRulesetVersion: 8,
  /** D201's convoy lane exists only in seasons created at the fixed-calendar boundary. */
  intergalacticConvoyRulesetVersion: 8,
  /**
   * A SEASON CREATED AT OR ABOVE THIS RULESET IS ON THE DYNAMIC ASTEROID FIELD FROM
   * ITS FIRST INSTANT (`ASTEROID_DYNAMIC`). 2026-09-16. It is 8 rather than a new 9
   * because nothing else about a season changed: the one ruleset-8 season that was
   * already live adopts the field by operator command, at an hour boundary, and every
   * season created afterwards is dealt it at creation. `seasons.asteroid_dynamic_from`
   * is the stored answer; this only decides what creation writes there.
   */
  dynamicAsteroidFieldRulesetVersion: 8,
  /** Neutral worlds and colonies remain the v2 boundary. */
  neutralWorldRulesetVersion: 2,
  /** Staged neutral supply is dealt only to newly-created seasons. */
  neutralCensusRulesetVersion: 12,
  /** D114 clan state exists only in a freshly created v3 season. */
  clanRulesetVersion: 3,
  /**
   * THE PIRATE LANE'S OWN BOUNDARY. D150.
   *
   * Pirates ship INSIDE a live season, and that is safe for one reason only:
   * the lane is entirely independent. Its own seed, its own indices, its own
   * table — it does not move a single rock, so D143's "a new deterministic
   * distribution must begin at a season boundary" is not engaged. This version
   * exists so that the NEXT change, the one that redraws a distribution players
   * are already flying at, has a boundary to bind to.
   */
  pirateRulesetVersion: 1,
  /** Coupled to admission: every seat needs one collision-free capital address. D99. */
  capitalSlots: SERVERS.capacity,
  /**
   * Addresses reserved for the server's commanders, right after the capitals and on
   * `GALAXY.strata.bot`. This is an address ceiling; the bot worker seats toward
   * real-player demand under its operator limit, never all 100 at once.
   */
  botSlots: 100,
  /** Every address corresponds to a world that can really exist this season. */
  neutralSlotPool: SERVERS.capacity + 100 + 76 + 38 + 16,
  /**
   * Owner instruction, 2026-09-19: doubled for the thousand-seat galaxy. D209's
   * 38/19/8 was sized for three hundred commanders.
   */
  neutralCounts: { 1: 76, 2: 38, 3: 16 },
  /**
   * THE COMMAND CORE EACH COLONY SLOT OPENS AT. D209, owner instruction;
   * thresholds revised by the owner on 2026-09-13.
   *
   * The first colony at Core 9, the second at 13, the third at 16. The prior
   * 6 / 9 / 12 ladder still let the first snowball begin before the capital had
   * crossed the opening progression band.
   * `colonyCapacity` counts the thresholds reached and the settle control names the
   * next one, so the number a player reads and the number the server enforces are
   * this one list.
   */
  colonyCoreThresholds: [9, 13, 16],
  /**
   * `claimMinutes` IS NOT HERE: the public claim window is
   * `SETTLEMENT_CLAIM_MINUTES` in `strategic.ts` — a fixed ninety minutes since
   * 2026-10-06, guarded there against the widest settlement flight (D111).
   */
  occupationMinutes: 6 * 60,
  /**
   * How long a struck world is dark: no production, no regeneration, no
   * collection, no purchase, no launch. TWO HOURS AT D113, from six.
   *
   * ONE FIGURE AGAIN AT D179, AND THE COLLAPSE IS THE POINT. D167 split this by
   * world kind — two hours for a capital, eight for a colony — because for a colony
   * the window had become a DEADLINE: land a ship inside it or the world stops
   * being yours. Eight hours was sized to be answerable, not to be endured.
   *
   * THE DEADLINE IS GONE (D179, owner instruction after sustained player
   * complaint), so the reason for the asymmetry went with it. What is left is an
   * OUTAGE, and an outage is the same injury whichever world takes it: two hours in
   * the dark with the bays sealed. Written as one number rather than two identical
   * ones, because two would only be waiting to drift apart.
   *
   * IT IS ALSO THE DEFENDER'S SHIELD NOW, and that is deliberate rather than
   * accidental: `startAttack` refuses a raid on a recovering world, so a commander
   * whose fleet just survived a strike (D179 stopped the weapon destroying it)
   * cannot be picked off while they are unable to launch or spend.
   */
  recoveryMinutes: 2 * 60,
  settlement: {
    /**
     * `cost` rides as cargo and `fee` as escrow: both come home if the race is lost, and
     * both are spent whole on a successful landing — the world opens on its tier's
     * `captureStock`, never on this cargo (D209).
     */
    cost: SETTLEMENT_CAPITAL,
    fee: SETTLEMENT_FEE,
    charge: SETTLEMENT_CHARGE,
    transportHull: 'COURIER',
    transports: 2,
  },
  /**
   * THE CARETAKER WORLDS. D209 re-armed every tier, owner instruction; the
   * owner's subsequent 30% economy experiment raises the mobile guard counts;
   * the follow-up gives T1 an Aegis 1, one Viper and one Stronghold as well.
   *
   * `buildings` are unchanged. `instruments.AEGIS` is the dome the world is seeded
   * with and rebuilt towards — read by `createNeutralWorld`, `reinforceNeutral` and
   * the simulator, never restated as a literal. `ground` must fit
   * `groundSlots(buildings.CORE)`: tier 3 was asked for five Bastions, which is 120
   * of Core 8's 100, and the owner chose three.
   *
   * `captureStock` IS WHAT A SETTLED WORLD OPENS WITH, and nothing else. Before D209
   * the settler inherited whatever the caretaker was holding — full stores, a
   * season's worth of deuterium — plus the founding cargo on top. Now the stores are
   * SET to this on a successful landing and the founding charge is spent whole.
   *
   * Owner, 2026-12-04: alloy and crystal cut by 85 % and the deuterium removed. A colony that
   * lapsed paid this grant again to whoever settled it next, which made it farmable.
   */
  neutral: {
    1: {
      buildings: { CORE: 2, REFINERY: 2, EXTRACTOR: 2, VAULT: 0, SHIPYARD: 0, DEUTERIUM_PLANT: 0, HANGAR: 1 },
      instruments: { AEGIS: 1 },
      fleet: { DART: 12, PIKE: 6, VIPER: 1, STRONGHOLD: 1 },
      ground: { THORN: 1 },
      /** Owner follow-up: a neutral raid takes 70% less of its normal D haul. */
      deuteriumLootMultiplier: 0.30,
      /** Owner, 2026-11-27: T1 is left as it was; its stockpile only falls. */
      deuteriumPerHour: 0,
      captureStock: { alloy: 150, crystal: 75, deuterium: 0 },
      reinforcementMinutes: null,
    },
    2: {
      buildings: { CORE: 5, REFINERY: 5, EXTRACTOR: 5, VAULT: 0, SHIPYARD: 2, DEUTERIUM_PLANT: 0, HANGAR: 2 },
      instruments: { AEGIS: 2 },
      fleet: { DART: 20, PIKE: 20, VIPER: 8, STRONGHOLD: 8 },
      ground: { THORN: 2, BASTION: 2 },
      /** Owner follow-up: a neutral raid takes 50% less of its normal D haul. */
      deuteriumLootMultiplier: 0.50,
      /**
       * Owner, 2026-11-27: the seeded stockpile refills slowly so a raid every 12-18 h is worth
       * its fuel and non-stop raiding is not. Steady haul = rate x hours between raids, against
       * a reference round-trip fuel of about 250; break-even sits near 10 h
       * (`neutral-deuterium-trickle.test.ts`).
       */
      deuteriumPerHour: 24,
      captureStock: { alloy: 750, crystal: 375, deuterium: 0 },
      reinforcementMinutes: 6 * 60,
    },
    3: {
      buildings: { CORE: 8, REFINERY: 8, EXTRACTOR: 8, VAULT: 0, SHIPYARD: 4, DEUTERIUM_PLANT: 0, HANGAR: 3 },
      instruments: { AEGIS: 4 },
      fleet: {
        VIPER: 15, STRONGHOLD: 15, TEMPEST: 5, BALLISTA: 5, SENTINEL: 5, LEVIATHAN: 5, PRAETORIAN: 5,
      },
      ground: { THORN: 5, BASTION: 3 },
      /** Owner follow-up: a neutral raid takes 30% less of its normal D haul. */
      deuteriumLootMultiplier: 0.70,
      /** Owner, 2026-11-27: see tier 2; reference round-trip fuel here is about 350. */
      deuteriumPerHour: 34,
      captureStock: { alloy: 2_250, crystal: 750, deuterium: 0 },
      reinforcementMinutes: 4 * 60,
    },
  },
} as const;

/**
 * THE STRATEGIC WEAPON, RE-SPECIFIED AT D113 — owner instruction.
 *
 * The tactical payload drains Aegis charge and disables ground defences for one
 * hour. It changes no levels, destroys no units or resources, and does not stop
 * production. A second hit restarts the one-hour EMP window. On a colony it also
 * costs loyalty (`colonyLoyaltyLoss`), which is the one way it can end an ownership.
 */
export const DEATH_STAR = {
  type: 'DEATH_STAR',
  /**
   * THE WEAPON'S CORE GATE (D113), and the Stockpile research reads the same figure.
   *
   * Measured on the five gate seeds: every simulated commander finishes at Core
   * 17-18 and 41 of 50 also hold Shipyard 5, so this is a late gate rather than
   * dead content. `RESEARCH_PROJECTS.STRATEGIC_STOCKPILE.requiredCore` reads it
   * from here.
   */
  requiredCore: 13,
  requiredShipyard: 5,
  /**
   * HOW MANY WEAPONS ONE WORLD'S PAD HOLDS. Owner, 2026-10-01.
   *
   * One with no research; two once the commander holds the Strategic Stockpile. The
   * Death Star Protocol that used to authorise the weapon is gone — Core 13 and
   * Shipyard 5 are the whole door. Read through `strategicStockpile`.
   */
  perWorld: { base: 1, researched: 2 },
  /**
   * OWNER FIGURES, 2026-10-01, kept as an explicit final price: 88,000 in all, so the
   * 33,220 charge that stops it was about 38% of it rather than 30%. OWNER, 2026-11-24:
   * a quarter off ("%25 civarı") — 66,000 in all; the battery fell with it, so the share holds.
   */
  cost: { alloy: 37_500, crystal: 26_250, deuterium: 2_250 },
  /**
   * ONE HOUR. Owner instruction, 2026-09-11: *"ölüm yıldızı üretim süresi 1 saat
   * olmalı"*. The economy table had taken it to four. Retains the current 73.125
   * minutes at the 60-day boundary; interceptor work takes the ordinary 15% increase.
   */
  buildMinutes: 60 * ECONOMY_ADJUSTMENT.strategicBuildTime,
  /**
   * Owner, 2026-10-13: 20% below the approved 1,250-unit strategic speed — then 50% faster on
   * 2026-10-16 (*"Ölüm yıldızının hızını şu anki hızından %50 daha fazla yap"*).
   */
  speed: 1_000 * 1.5,
  /** EMP blackout duration: Aegis cannot regenerate and ground guns stay offline. */
  empMinutes: 60,
  /**
   * WHAT A HIT TAKES FROM A COLONY'S LOYALTY. Owner, 2026-10-01: *"her ölüm yıldızı
   * vuruşunda %20 sadakat puanı düşer"*.
   *
   * Every colony, like `FAULT.battleLoyaltyLoss`, whatever its Core. A colony at twenty
   * or less reaches zero and secedes through the ordinary loyalty path — the world goes
   * NEUTRAL, not to the attacker. Capitals have no loyalty and lose none.
   */
  colonyLoyaltyLoss: 20,
  /** Ignore sub-hundredth regeneration residue after a strike; five rapid hits can finish a colony. */
  colonyLoyaltyZeroTolerance: 0.01,
  /**
   * WHAT A HIT BREAKS ON A COLONY THAT SURVIVES IT. Owner, 2026-10-15: *"Koloniye atılan
   * her ölüm yıldızı 1 adet random arıza çıkartmalı (çıkartabiliyorsa yani hala kolonide
   * aktif olmayan arıza varsa)."*
   *
   * Drawn from all eight, unlike a heavy defeat's `FAULT.attackSpares`: no recovery boost
   * follows a strike, so there is no output to protect. Nothing breaks where `breakFaults`
   * refuses — a capital, a colony under the fault gate or under fault protection, one with
   * every fault standing — nor on the hit that takes the colony, which goes NEUTRAL.
   */
  colonyFaults: 1,
  /** Recent resolved impacts remain public this long so reconnecting tabs see the event. */
  impactSeconds: 8,
  probeVisibilityAccuracy: 0.75,
} as const;

/**
 * KOLONİ ARIZALARI — every number the fault system has. `docs/colony-faults-plan.md`.
 *
 * A colony that is not looked after BREAKS. Eight faults, drawn at random, each
 * shutting one capability off; the longer they stand the faster the world's loyalty
 * falls, and at zero the colony secedes and goes NEUTRAL. What that buys the design
 * is a price on DEVELOP — three colonies is three colonies' upkeep — and a neglected
 * world turning into a prize on somebody else's map.
 *
 * TWO NUMBERS ARE THE OWNER'S AND THE REST ARE DERIVED FROM THEM:
 * eight faults standing together empty loyalty in twelve hours, and a world nobody
 * touches collects all eight in seventy-two. Everything below is what those two
 * force, measured rather than guessed.
 *
 * THE SECOND ONE MOVED ON 2026-09-18: forty-eight → seventy-two, because players found the
 * faults too frequent. The owner kept the loyalty speed exactly as it was, so a colony
 * with its faults standing falls just as fast — it only takes longer to reach that point.
 */
export const FAULT = {
  /** Accepted building orders protect only their colony against new faults. */
  developmentProtectionMinutes: 12 * 60,
  /** Faults start here. Below it a colony cannot break and has no loyalty. */
  minCoreLevel: 6,

  /* ── the rhythm ────────────────────────────────────────────────────── */
  /**
   * A FIXED CADENCE WAS REFUSED, and the owner's reason is the whole design of this
   * block: *"Yoksa kullanıcı 6 saatte bir açıp bakar oyuna."* A game is not an alarm
   * clock. The gap is drawn from a two-armed mixture whose mean is nine hours —
   * `8 × 9h = 72h`, the owner's figure — and whose shape carries no learnable period.
   */
  burstChance: 0.30,
  /** The burst arm: roughly three faults in ten land right behind the last one. */
  burstMeanMinutes: 25,
  /**
   * The calm arm, and it is GAMMA(2) rather than exponential.
   *
   * An exponential's mode is zero, so several very short calm gaps in a row were
   * likelier than they should be — and that tail is exactly what took a colony in
   * twenty hours. Gamma(2) is two exponentials added, keeps the long upper tail, and
   * cuts the lower one: measured over 40k runs the worst 5% of collapses moved from
   * 25 hours to 29, and the median from 47.3 to 49.
   *
   * 8.4 → 12.7 ON 2026-09-18, and this is the only rhythm number that moved. The burst
   * arm stays, so faults still sometimes come back to back; they are just rarer overall.
   * `0.3 × 25min + 0.7 × 12.7h ≈ 9h`, measured 9.00h over 200k draws.
   */
  calmMeanHours: 12.7,
  /** Two faults never land in the same second; anything shorter reads as one event. */
  minGapSeconds: 60,
  /**
   * WHAT A HEAVY DEFEAT BREAKS. Owner instruction: *"kalkan verilmesine sebep olmuş kadar
   * bir saldırı yemişse: eklenebiliyorsa direk en az 2 tane arıza rastgele eklensin.
   * eklenemiyorsa 1 eklensin, tüm arızalar zaten varsa bişey olmasın."*
   *
   * Two if two fit, one if one does, none if the world is already fully broken. The
   * trigger is the recovery-shield bar rather than a second threshold of its own: the game
   * already has one statement of "this blow was heavy", and a fault bar that disagreed
   * with it would give a commander twelve hours of immunity for a raid that left their
   * colony running — or break a colony over a raid the shield called a scratch.
   */
  attackFaults: 2,
  /** Owner 2026-11-24 (K4): colony fault threshold stays at 4 hours even as Tier 4+ recovery shield drops to 3. */
  heavyDefeatLossHours: 4,
  /**
   * WHAT A HEAVY DEFEAT MAY NOT BREAK, AND THE REASON IS ANOTHER RULE'S PROMISE.
   *
   * `ABUSE.recoveryShieldHours` hands the struck world twelve hours of cover and
   * `recoveryProductionMult` hands it fifty per cent more output for the whole of them —
   * *"a rebuild the struck world is actively paid for"*. `attackFaults` above fires on the SAME
   * trigger, and three of the eight kinds shut a producer off: measured over the draw, a 64%
   * chance that at least one of the two lands on the very line the shield just promised to boost.
   *
   * So the defeat kept its punishment and the recovery kept its name, and the player was handed
   * both at once. Reported exactly that way: *"akın yedim üretim 15 dk durdu diyor, millete boost
   * bana anti boost sanırım"* (2026-09-21).
   *
   * THE NARROWING IS ONLY THE ATTACK LANE. The clock's own fault (`fault_spawn`, one at a time)
   * still draws from all eight: a colony nobody looks after must still be able to lose its
   * refinery, which is the whole of what loyalty models. What changed is that a BATTLE may no
   * longer be the cause of it.
   *
   * A blow still breaks two things — the Vault, the Core, the Telescope, the Shipyard or the
   * drills. The world is still visibly hurt; it is simply not hurt in the one place it was just
   * told it would be helped.
   *
   * IT IS A LIST RATHER THAN A PREDICATE because `faults.ts` branches on no fault's identity
   * anywhere else (see its header), and one named exception a reader can enumerate is cheaper to
   * keep honest than a rule spread across three files.
   */
  attackSpares: ['REFINERY_OUTAGE', 'EXTRACTOR_OUTAGE', 'PLANT_OUTAGE'] as readonly FaultKind[],

  /* ── loyalty ───────────────────────────────────────────────────────── */
  loyaltyMax: 100,
  /** A colony loses loyalty when its defender loses a battle, even below the fault gate. */
  battleLoyaltyLoss: { DECISIVE: 30, PARTIAL: 15, REPELLED: 0 },
  /** Eight faults standing → zero in exactly this. OWNER'S NUMBER. */
  loyaltyCollapseHours: 12,
  /** No fault standing → full in this. */
  loyaltyRecoverHours: 12,
  /**
   * HOW STEEPLY THE LOSS ACCELERATES WITH THE FAULT COUNT, and it is what makes the
   * owner's two numbers compatible.
   *
   * A LINEAR fall satisfied both constants and still took a neglected colony in 35.5
   * hours on average — BEFORE the 48-hour mark at which the fault table is supposed
   * to fill. The world was gone before the system it models had finished happening.
   * Measured over 40k Monte Carlo runs against the gap distribution above:
   *
   *   exponent 1 → 35.5h mean · 33.5 median · 20.0 worst-5%
   *   exponent 2 → 45.1h      · 42.6        · 23.4
   *   exponent 3 → 49.8h      · 49.0        · 29.0      ← owner's ~46-48h target
   *   exponent 4 → 52.6h      · 49.8        · 26.2
   *
   * THOSE ROWS ARE THE OLD 48-HOUR RHYTHM. At the 72-hour rhythm (2026-09-18) the same
   * cube, untouched by owner decision, gives 67.8h mean · 65.8 median · 36.6 worst-5%
   * over 40k runs: a neglected world now secedes around two days and three-quarters.
   *
   * Said plainly on the screen: EVERY FAULT ACCELERATES THE LOSS MORE THAN THE ONE
   * BEFORE IT. Four faults cost 1.04 loyalty an hour, six cost 3.52, eight cost 8.33.
   *
   * THE FLOOR IS TWELVE HOURS AND CANNOT BE RAISED. Eight faults arriving back to
   * back — which the burst arm permits — collapse a world twelve hours later, because
   * that is the owner's constant. Measured worst run: 13.2 hours; 1st percentile 23.
   */
  loyaltyCurveExponent: 3,
  /**
   * WHERE A FALLING WORLD SAYS SOMETHING. Koloni arızaları.
   *
   * LOSING A COLONY MUST NEVER BE A SURPRISE — `CLAUDE.md`'s Predictability rule, and
   * the only one of the four a fault system can fail silently. The warnings delay
   * nothing and forgive nothing; they make the loss READABLE, which is the difference
   * between a bet and an accident.
   *
   * Three, and they get closer together as the fall accelerates: at a full eight faults
   * the first is six hours out, the last under an hour and a half. That spacing is the
   * cube's doing and it is the right shape — the warnings arrive faster exactly when
   * there is less time to act.
   */
  loyaltyWarnAt: [50, 25, 10],

  /* ── the vault leak ────────────────────────────────────────────────── */
  /**
   * Hours for a FULL store to drain. The owner's figure, and on its own it was a
   * wipe rather than a leak — see `leakIncomeCap`.
   */
  // Keep the current drain clock independent of the new capacity compensation.
  leakDrainHours: 60,
  /**
   * THE SECOND CLAUSE, AND IT IS WHAT MAKES THE FIRST ONE MEAN THE SAME THING AT
   * EVERY LEVEL. Owner instruction: *"üretim hızı 8bin iken milyonlarca sızıntı hızı
   * olmasın."*
   *
   * Storage hours grow far faster than production does (`storageHours` carries the
   * same-level purchase guarantee), so `store / 48h` alone measured:
   *
   *   core 6  · produces 1,265/h · leaked 1,422/h
   *   core 18 · produces 4,565/h · leaked 18,600/h
   *   core 30 · produces 8,878/h · leaked 2,421,694/h
   *
   * Capped, the rule reads the same way on every world: AN HOUR OF NEGLECT PUTS TWO
   * HOURS OF PRODUCTION INTO ORBIT, where anybody who can see it may fly out and
   * take it. It also fixes deuterium for free — that store is sized off the crystal
   * rate, some thirty times its own production, so its column used to empty first.
   */
  leakIncomeCap: 2,
  /** A single leak can never cost more than this many full stores, per column. */
  leakTotalStores: 1,
  /**
   * How often what has leaked becomes a real, PUBLIC field in orbit.
   *
   * Not lazy, and that is the point: a field decays in forty minutes and belongs to
   * whoever reaches it. Writing it only when the owner next opens the game would put
   * a day of leakage into one fresh pile nobody could have raced for.
   */
  leakFlushMinutes: 20,

  /* ── repair ────────────────────────────────────────────────────────── */
  /** Three lanes, running at the same time, unlike every other queue in the game. */
  repairSlots: 3,
  repairMinMinutes: 5 / ECONOMY_ADJUSTMENT.workRate,
  repairMaxMinutes: 15 / ECONOMY_ADJUSTMENT.workRate,
  /**
   * WHICH FAULTS COST WHAT. Three bands; the id decides the band and nothing else.
   */
  tiers: {
    REFINERY_OUTAGE: 1,
    EXTRACTOR_OUTAGE: 1,
    PLANT_OUTAGE: 1,
    TELESCOPE_FAULT: 2,
    PROSPECTOR_FAULT: 2,
    VAULT_LEAK: 3,
    CORE_OUTAGE: 3,
    SHIPYARD_REVOLT: 3,
  },
  /** Band 1 is alloy only; the other two ask for crystal beside it. */
  tierCrystalShare: [0, 0.4, 0.5],
  /**
   * THE PRICE OF ONE REPAIR, IN ALLOY, BY BAND — AUTHORED, NOT DERIVED. Index 0 is
   * `minCoreLevel`; past the end the last row stands for ever.
   *
   * A formula was tried and does not fit. The owner gave three anchors — 25/50/100 at
   * core 6, 300/500/800 at 12, 1000/1500/2000 at 18 — and the SPREAD BETWEEN BANDS
   * COMPRESSES across them (1:2:4 at the bottom, 1:1.5:2 at the top). No single
   * multiplier produces that, and the same is true of `ECON.storageHoursLadder`,
   * which is authored for the same reason.
   *
   * Scale check: core 18 band 3 is 2,000 alloy against 3,000/h of income — forty
   * minutes. Core 30 is 7,790 against 8,878/h. Small, as instructed, and never in
   * competition with an upgrade.
   */
  priceLadder: [
    [25, 50, 100],        // 6
    [40, 75, 140],
    [60, 110, 190],
    [90, 155, 260],
    [130, 220, 360],
    [200, 330, 530],
    [300, 500, 800],      // 12
    [400, 640, 980],
    [510, 790, 1180],
    [630, 950, 1390],
    [760, 1120, 1610],
    [880, 1300, 1800],
    [1000, 1500, 2000],   // 18
    [1120, 1680, 2240],
    [1250, 1880, 2510],
    [1400, 2110, 2810],
    [1570, 2360, 3150],
    [1760, 2640, 3520],
    [1970, 2960, 3950],   // 24
    [2210, 3320, 4420],
    [2480, 3710, 4950],
    [2770, 4160, 5550],
    [3110, 4660, 6210],
    [3480, 5220, 6960],
    [3900, 5840, 7790],   // 30 — and every level above it
  ],
} as const;
