import { describe, expect, it } from 'vitest';
import { BATTLE_ENGINE, battleResult, createBattle, hashBattle, stepBattle, type BattleInput } from '../src/siege2d/index.js';
import { BATTLE_SCENARIOS, ONE_SHIP_SCENARIOS, TWO_SHIP_SCENARIOS } from './fixtures/battleScenarios.js';

/**
 * R2 D1 + S4. Golden two-phase battles: these hashes pin every bit of the field and the siege after every tick, so any
 * change to how a battle plays shows up here (and in `node tools/combat2d-cross-engine.mjs`, the same battles in four JS
 * engines). A stored raid replays only on the engine it was fought on: when these hashes must change, the change is a new
 * engine. Add its key, move `BATTLE_ENGINE` to it, and leave the old pins as the record.
 */
const GOLDEN: Record<string, Record<string, string>> = {
  'v3.2': {
    fieldAndSiege: '579a651d@1797 ATTACK 100% 3★',
    emptySky: '9b431a89@1332 ATTACK 100% 3★',
    homeHolds: 'b7352fe4@461 DEFENSE 0% 0★',
  },
  'v3.3': {
    fieldAndSiege: '034f1c60@1827 ATTACK 100% 3★',
    emptySky: '40f1a5a1@1363 ATTACK 100% 3★',
    homeHolds: 'ae9bdcfa@486 DEFENSE 0% 0★',
  },
  'v3.4': {
    fieldAndSiege: 'e7b438e4@1883 ATTACK 100% 3★',
    emptySky: '04089175@1385 ATTACK 100% 3★',
    homeHolds: '9893e57e@502 DEFENSE 0% 0★',
  },
  'v3.5': {
    fieldAndSiege: '50fd7f59@1800 ATTACK 100% 3★',
    emptySky: 'dd17d70e@1402 ATTACK 100% 3★',
    homeHolds: 'c459a929@484 DEFENSE 0% 0★',
  },
  'v3.6': {
    fieldAndSiege: '89cb089f@1821 ATTACK 100% 3★',
    emptySky: 'dd17d70e@1402 ATTACK 100% 3★',
    homeHolds: '38d283ea@544 DEFENSE 0% 0★',
  },
  // 2026-12-11: the Fleet Hangar is 4 × 3; a Guardian flies back only to the edge of its slack.
  'v3.7': {
    fieldAndSiege: 'c232357c@1825 ATTACK 100% 3★',
    emptySky: '1e561b9d@1388 ATTACK 100% 3★',
    homeHolds: '38d283ea@544 DEFENSE 0% 0★',
  },
  // 2026-12-13: walls restored in the siege phase.
  'v3.8': {
    fieldAndSiege: 'df8cbbf4@1925 ATTACK 100% 3★',
    emptySky: 'bffddd1c@1602 ATTACK 100% 3★',
    homeHolds: '91a539aa@544 DEFENSE 0% 0★',
  },
  // 2026-12-14: Meydan v4.0 (Faz 1 + Faz 2) — zero FIELD_VS, flat armor, true u.face barrier, K9 3-band ranges (5–6 / 12–18 / 24–28), Early 6 ships.
  'v4.0': {
    fieldAndSiege: 'dca8a378@1924 ATTACK 100% 3★',
    emptySky: '5db37e02@1449 ATTACK 100% 3★',
    homeHolds: 'b620483b@410 DEFENSE 0% 0★',
  },
  // 2026-12-15: v4.0.1 — the fleet mind (docs/filo-zekasi-plani-2026-12-14.md): groups advance at their nearest foe,
  // no team march; flankers round the open end; guns stop backing off short of the wall; Bulwark cleaves 3 at 3.2 for 17.
  'v4.0.1': {
    fieldAndSiege: '069f61c2@1853 ATTACK 100% 3★',
    emptySky: '5db37e02@1449 ATTACK 100% 3★',
    homeHolds: 'eb5b9187@435 DEFENSE 0% 0★',
  },
  // 2026-12-15: v4.0.2 — the Bomber flies in the mid band (range 16, near 8.5, mid rank); the field ends only once its
  // last shells and bolts have landed (owner: "son kurşun düşünce bitmeli").
  'v4.0.2': {
    fieldAndSiege: '916ea25e@1917 ATTACK 100% 3★',
    emptySky: '86a376f2@1601 ATTACK 100% 3★',
    homeHolds: '3b11c488@451 DEFENSE 0% 0★',
  },
  // 2026-12-15: v4.0.3 — in the siege, ships striking a wall take places round the piece or the pieces beside it; a
  // walking ship is no longer pushed straight back against its walk; a mender holds inside its reach (no shake).
  'v4.0.3': {
    fieldAndSiege: 'b2322657@1888 ATTACK 100% 3★',
    emptySky: 'fab846d3@1544 ATTACK 100% 3★',
    homeHolds: '3b11c488@451 DEFENSE 0% 0★',
  },
  // 2026-12-16: v4.0.4 — softer walls (WALL_HP) and CoC buildings (×0.85); in the siege a ship keeps its aim at a
  // corner, strikes a wall in its way to an ordered building, never stands in a breach, and finds room near itself.
  'v4.0.4': {
    fieldAndSiege: 'dd3445dc@1709 ATTACK 100% 3★',
    emptySky: '46497a56@1496 ATTACK 100% 3★',
    homeHolds: 'c7f34488@451 DEFENSE 0% 0★',
  },
  // 2026-12-16: v4.1 (Faz 5) — one ship in both battles: the siege takes the field's hp, blow, reload, armour, barrier
  // and mender fatigue; reach × 0.25 and pace × 0.75; the class multipliers and the Guardian aura are gone. The field
  // is untouched. Faz 5.4 (same engine, not yet shipped): guns and walls grow +8 % a level like a ship (GUN_BASE,
  // WALL_BASE), so the siege layout's numbers move every pin. Faz 5.5: the tournament tuned guns to B 40 and walls to 950.
  'v4.1': {
    fieldAndSiege: 'a0f08cd8@2685 ATTACK 100% 3★',
    emptySky: '5c757ab2@1855 ATTACK 100% 3★',
    homeHolds: '110e7488@451 DEFENSE 0% 0★',
  },
  // 2026-12-16: v4.2 — the fleet's craft (docs/savas-zekasi-plani-2026-12-16.md). F1: a ship sticks with its pick, drones
  // keep their locks, a pressed gun stays on its threat, the nose has weight, a mend shows what it put back. Not yet
  // shipped: F2–F4 move these pins as they land. 2026-12-17, F2: the side's commander (menders, Guardians, peel) at
  // 2 Hz, a taunt on every decision, foes ranged by time to fire, the nose weighed between flight and mark, a gun back
  // onto its stop line, a mend lands where it can, no shot at a ship the ledger (in flight and aimed, after armour)
  // already finishes; in the siege a ship keeps its aim through a breach whose way turns back. F3: each gun weighs its
  // foes by what its weapon does where its shot lands (mind/utility.ts), the Bomber leads its mark (plan Z5), the clocks
  // run down before anything reads the field, a drone peeling the tank it is locked on keeps its lock. F4: a Shield
  // screens the ship the far guns strike (it leaves the march for it), every ship picks its mark before any picks its
  // place; the commitment measured (a ship holds its pick half again as firmly, a mender a quarter), and a Shield keeps
  // screening a ship whose far fire its taunt draws. The siege begins as the field is won, each ship flying on from where
  // it stood at its own pace (owner 2026-12-17). F6: the siege's menders and Guardians take the field's commander (who
  // mends whom, where each Guardian's dome sits; mind/siegeCommander.ts), a mend lands as on the field (`mendLanding`).
  // Owner 2026-12-17 (questions 1–17): a Bomber's shell flies at least 0.75 s and a Bomber weighs a dome on its way, a
  // Shredder weighs armour nobody strikes yet half a gun, a fighter holds a peel twice as firmly.
  'v4.2': {
    fieldAndSiege: 'c55853f9@5301 ATTACK 100% 3★',
    emptySky: 'c243e0ee@4299 ATTACK 100% 3★',
    homeHolds: 'af998a97@436 DEFENSE 0% 0★',
  },
  // 2026-12-22: v4.2.1 — a Swarm is four drones, not five, each with a blow of 11.5, not 11 (owner), on a square on the
  // field and a ring in the siege. Every other ship, the guns and the mind are untouched.
  'v4.2.1': {
    fieldAndSiege: 'c0275e9f@5203 ATTACK 100% 3★',
    emptySky: '9b048a1c@4228 ATTACK 100% 3★',
    homeHolds: '6ac5df30@497 DEFENSE 0% 0★',
  },
  // 2026-12-22: v4.3 — a ship's armour and a Shredder's armour break grow with its level (owner); a Guardian strikes the
  // building its ship strikes, looks the way it flies and does not wait on a Repair ship. These battles hold no Guardian
  // and no ship whose armour rounds to more at levels 2–3, so none of that moves a pin. An Assassin's cloak runs only over
  // the base (owner 2026-12-22): emptySky brings two whole to the base, and only it moves from v4.2.1.
  'v4.3': {
    fieldAndSiege: 'c0275e9f@5203 ATTACK 100% 3★',
    emptySky: 'e149baf5@4386 ATTACK 100% 3★',
    homeHolds: '6ac5df30@497 DEFENSE 0% 0★',
  },
  // 2026-12-24: v4.4 — ships sent at a building closed in on every side break through to it. No pinned battle orders one, so
  // no pin moves. Also in v4.4, and moving none, as no pinned battle has research or throws a capsule: a Fortress Shield counts
  // from the first hit on a building, the base owner's Ship Guns and Hull Plate raise the home fleet, the free capsule heals
  // by its thrower's research, and the field takes no Shield Breaker.
  'v4.4': {
    fieldAndSiege: 'c0275e9f@5203 ATTACK 100% 3★',
    emptySky: 'e149baf5@4386 ATTACK 100% 3★',
    homeHolds: '6ac5df30@497 DEFENSE 0% 0★',
  },
  // 2026-12-25: ships keep off their own side's hulls, and a Swarm is three drones: the fleet that meets an empty sky brings
  // one drone a ship less down on the base and runs out of time at 96 %.
  'v4.5': {
    fieldAndSiege: '9401a372@4211 ATTACK 100% 3★',
    emptySky: '8abe90bd@5400 ATTACK 96% 2★',
    homeHolds: '1873f1e1@386 DEFENSE 0% 0★',
  },
  // 2026-12-24: v5.0 — the mid and end game (docs/orta-son-oyun-savas-plani-2026-12-24.md). `lateGame` is new: the three new
  // ships and the six new parts. The other pins move by the Lancer alone (each hull a lance runs through leaves it 0.6
  // of its blow; hp 130, blow 85, 4.8 s) and, in homeHolds, the Vortex's stronger, closing well.
  'v5.0': {
    fieldAndSiege: 'de3a9d33@5236 ATTACK 100% 3★',
    emptySky: '8a5d53ce@5400 ATTACK 96% 2★',
    homeHolds: 'e7acab42@419 DEFENSE 0% 0★',
    lateGame: 'd8bdd1bb@5400 ATTACK 87% 2★',
  },
  // 2026-12-29: v5.1 — a base's guns deal and stand a tenth more (GUN_DAMAGE_TUNE, GUN_HP_TUNE). Nothing else moves a pin:
  // with the two at 1 and 0.85 every battle ends as on v5.0.
  'v5.1': {
    fieldAndSiege: '3469e954@5400 ATTACK 67% 1★',
    emptySky: '233b7334@4669 ATTACK 100% 3★',
    homeHolds: '844f6b42@419 DEFENSE 0% 0★',
    lateGame: '9829de66@5132 ATTACK 100% 3★',
  },
  // 2026-12-29: v5.2 — the Commander Ship. A battle without one ends bit for bit as on v5.1: the same four pins.
  'v5.2': {
    fieldAndSiege: '3469e954@5400 ATTACK 67% 1★',
    emptySky: '233b7334@4669 ATTACK 100% 3★',
    homeHolds: '844f6b42@419 DEFENSE 0% 0★',
    lateGame: '9829de66@5132 ATTACK 100% 3★',
  },
  // 2026-12-30: v5.3 — the siege's blows and shots fly and hurt as they land (rounds.ts); the hash holds the rounds in the
  // air. The field is v5.1's tick for tick: homeHolds never reaches the base and keeps its pin.
  'v5.3': {
    fieldAndSiege: '40697ec5@4764 ATTACK 100% 3★',
    emptySky: 'e04cadf6@5400 ATTACK 58% 1★',
    homeHolds: '844f6b42@419 DEFENSE 0% 0★',
    lateGame: '260c1a3e@5400 ATTACK 87% 2★',
  },
  // 2027-01-02: v5.4 — EMP Trap arms a 0.7 s (21-tick) telegraph fuse before detonating (Phase 1 item 2.4a);
  // battles that never trigger an EMP Trap keep their exact v5.3 bit-for-bit pins.
  'v5.4': {
    fieldAndSiege: '40697ec5@4764 ATTACK 100% 3★',
    emptySky: 'e04cadf6@5400 ATTACK 58% 1★',
    homeHolds: '844f6b42@419 DEFENSE 0% 0★',
    lateGame: '260c1a3e@5400 ATTACK 87% 2★',
  },
};

/** v5.3 with a Commander Ship on one side. */
const ONE_SHIP: Record<string, string> = {
  'AKINCI v -': 'fa4a7c6c@3765 ATTACK 100% 3★',
  'HISAR v -': 'a4a32bdf@3865 ATTACK 100% 3★',
  'KILAVUZ v -': '0368219d@3490 ATTACK 100% 3★',
  '- v AKINCI': '0373305c@5200 ATTACK 100% 3★',
  '- v HISAR': '118ad619@5400 ATTACK 48% 0★',
  '- v KILAVUZ': 'e8c2917f@5400 ATTACK 51% 1★',
};
/** v5.3 with one on both sides, where one hunts the other (`quarryOf`, 2026-12-30). */
const TWO_SHIPS: Record<string, string> = {
  'HISAR v AKINCI': '0b7580ec@3849 ATTACK 100% 3★',
  'AKINCI v KILAVUZ': 'dbcdceef@3688 ATTACK 100% 3★',
  'KILAVUZ v HISAR': '84ba430c@4434 ATTACK 100% 3★',
  'AKINCI v HISAR': '87900420@5400 ATTACK 54% 1★',
  'KILAVUZ v AKINCI': 'a8d82996@4227 ATTACK 100% 3★',
  'HISAR v KILAVUZ': '69a36599@4349 ATTACK 100% 3★',
};
/** Every bit of the battle after every tick, and how it ended. */
const pinOf = (build: () => BattleInput): string => {
  const b = createBattle(build());
  let h = 0x811c9dc5;
  while (!b.finished) { stepBattle(b); h = Math.imul(h ^ Number.parseInt(hashBattle(b), 16), 0x01000193); }
  const r = battleResult(b);
  return `${(h >>> 0).toString(16).padStart(8, '0')}@${String(b.tick)} ${b.field.winner ?? '-'} ${String(r.percent)}% ${String(r.stars)}★`;
};

describe('siege2d golden battles', () => {
  it('v5.2 fights a battle without a Commander Ship bit for bit as v5.1', () => { expect(GOLDEN['v5.2']).toEqual(GOLDEN['v5.1']); });
  it('the engine in play has its pins', () => {
    expect(Object.keys(GOLDEN[BATTLE_ENGINE] ?? {}).sort()).toEqual(Object.keys(BATTLE_SCENARIOS).sort());
  });
  for (const [name, build] of Object.entries(BATTLE_SCENARIOS)) {
    it(`${name} ends the same way every time, on engine ${BATTLE_ENGINE}`, () => { expect(pinOf(build)).toBe(GOLDEN[BATTLE_ENGINE]?.[name]); });
  }
  it.each(Object.entries(ONE_SHIP_SCENARIOS))('one Commander Ship, %s: its pin', (name, build) => { expect(pinOf(build)).toBe(ONE_SHIP[name]); });
  it.each(Object.entries(TWO_SHIP_SCENARIOS))('two Commander Ships, %s: its pin', (name, build) => { expect(pinOf(build)).toBe(TWO_SHIPS[name]); });
});
