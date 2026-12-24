# Faz 5: one scale for the siege (engine v4.1), the raider's edge, and fair defence

- **Date:** 2026-12-16
- **Parent plan:** [filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md](filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md) §5 Faz 5 (K6)
- **Status:** plan, waiting for the owner's answers in §7. No code yet.
- **Handbook:** DI-02 (fair failure), SB-04 and SB-18 (one stat pipeline), SB-19 (time to kill), PE-01 (front-loaded levels), DI-08 (control fades).

## 0. Owner orders (verbatim)

1. "Faz 5 önemli tamam önce faz 5'i yap. Yalnız şuanki yapımızda saldıran'a bir avantaj, buff, boost vs. gibi bir şeyler düşünmeliyiz. Yoksa savunan her türlü çok avantajlı oluyor çünkü savunanda hem filo var hem yer savunması var (yer topları, surlar vs.) Akıl edecegimiz şey: savunan için çok fazla adaletsiz hissettirmemeli, oyuncular bu fikre okey olmalı. Sence ne yapabiliriz? Kapsül kullanımını yaygınlaştırmak mesela nasıl fikir? Yada başka fikrin var mı?"
2. "1 ve 4 yapalım bence, çünkü yedek dalga'yı kimsenin kullanacagını düşünmüyorum. muhtemelen şöyle olacak: oyuncular bütün varını savaşın ilk aşamasında sahaya dökecekler çünkü yenmek isteyecekler. Yani yedek dalga ile nöbet filosunu şuanlık boşverim diye düşünüyorum. Sen ne düşünüyorsun? Kapsüller için: filo ile farklı taktiksel uyum sağlayabilecek yeni kapsüller ekleyebiliriz, gerekli ise var olan kapsüllerin özelliklerinde değişikligede gidebiliriz. Dedigin gibi default hep olan ve paralı kapsüllere göre biraz daha zayıf ücretsiz bir kapsül ekleyebiliriz. || Kapsül buff'ına ek olarak: üs binalarının canlarını, sur'ların canlarını düşürebiliriz diye düşünüyorum. Hatta yer toplarının saldırı gücünüde düşürebiliriz. Böylece herkes için adil olur. Mantık şuna döner -> meydan savaş'ını kazandıktan sonra -> üs savaşı biraz daha kolay geçer. (aşırı basit olsun demiyorum ama belki yarı yarıya kolaylaştırabiliriz diye düşünüyorum) Sen bu konuda ne düşünüyorsun?"
3. "Okey, notlarını al başla"
4. Answers to §7: "1. Gemilerin farklı davranması olayını iptal etsek olmaz mı? Yani bir gemi neyse o olsun. Meydan'da farklı, üs savaşında farklı davranmasın istiyorum. Böyle yapamaz mıyız? Böyle yapsak zor mu olur sıkıntı mı olur? 2. Kaplama dedigin ne anlayamadım. 3. Duman olabilir. Tarayıcı gereksiz -> gemiler cogunlukla otomatik hareket ediyor, gizli tuzaklar vs kimsenin umrunda değil. Saha onarımı olabilir. Diger var olan kapsüllerinde özelliklerine biraz buff verebiliriz. 4. Hedefler doğru gibi"
5. "Kapsül lab km3'te açılsın, fiyatlar yarıya insin okey. Ayrıca kapsül effectleride baştan doğru düzgün kaliteli seçilmeli. Şuanda basit kalmışlar. Oyuncuya geçen his sıfır."

Agreed in chat on 2026-12-16:
- (1) Capsules are the raider's edge.
- (4) The defender fairness package.
- The base gets easier after a won field. This is tuned to a target inside Faz 5, not by a flat ×0.5.
- Target: a field winner averages about 2 stars in the siege. 3 stars is hard but possible. A defence upgrade still visibly changes the result.
- Parked: the reserve wave and the guard fleet.

## 1. What is wrong today (measured 2026-12-16)

### 1.1 One ship, two different ships

The field reads `FIELD_ROLE` (field.ts). The siege reads CoC archetype rows (`shipLevelStats`, `combatOf`). At level 1:

| Ship | Field hp / dps / reach | Siege hp / dps / reach | Siege at max level |
|---|---|---|---|
| SNIPER | 112 / 17.3 / 27 | 22 / 8 / 3.5 | 40 / 20 |
| BOMBER | 155 / 13.5 / 16 | 75 / 50 / 3 | 165 / 170 |
| VORTEX | 300 / 5.9 / 15 | 750 / 94 / 0.5 | 950 / 119 |
| EMP | 290 / 6.0 / 16.5 | 750 / 94 / 0.5 | 950 / 119 |
| HUNTER | 210 / 24.4 / 6 | 120 / 24 / 1 | 264 / 82 |
| BULWARK | 475 / 9.7 / 5.5 | 480 / 16 / 1 | 1080 / 41 |

Other gaps:
- **Armour and barriers:** flat armour, the facing barrier, the Shredder's armour break and the Swarm lock cap do not exist in the siege.
- **Hidden multipliers:** the siege still carries `DAMAGE_VS` (HUNTER ×0.3 against buildings, LANCER ×2.5 against defences) and the Guardian's −35 % aura. Plan rule 1 ("sıfır gizli çarpan") removed both from the field.
- **Level growth:** the field grows ×1.32 by level 5 (`LEVEL_STEP 0.08`); the siege grows ×2.3 (CoC Barbarian 45 → 105 hp).

The result: a player learns a ship on the field and meets a different ship at the walls.

### 1.2 Defences outgrow the fleet

The template base for each KM (`templateBase`, every defence at its KM's top level), against the fleet room at that KM:

| KM | Fleet room | Defences | Total defence dps | dps per fleet room | Building hp (no defences, no walls) |
|---|---|---|---|---|---|
| 1 | 30 | 1 | 5 | 0.17 | 3,459 |
| 2 | 30 | 3 | 28 | 0.93 | 6,624 |
| 3 | 90 | 4 | 43 | 0.48 | 13,190 |
| 4 | 95 | 5 | 75 | 0.79 | 20,148 |
| 5 | 160 | 8 | 152 | 0.95 | 24,177 |
| 6 | 180 | 10 | 209 | 1.16 | 28,259 |
| 7 | 240 | 16 | 427 | 1.78 | 31,609 |
| 8 | 230 | 20 | 726 | 3.16 | 38,907 |
| 10 | 275 | 25 | 1,270 | 4.62 | 45,780 |

A fleet's power per room grows only by ship level (×1.32), research and parts. Defence dps per fleet room grows ×19 from KM1 to KM10, and ×2.7 from KM6 to KM8 alone. Fleet Hangar level 7 opens only at KM9, so the fleet room barely moves from KM6 to KM8. This, together with the 230 and 300 wall pieces, is why KM7–8 sieges stall (65 % and 52 % destruction).

### 1.3 The defender is favoured by structure

Equal fleets on the field are a coin flip by design (the mirror rule). The field winner then meets the walls and guns with what is left. Raiding an equal player is therefore a losing bet before any number is tuned.

## 2. Goals and success criteria (each becomes a test)

| # | Criterion | Proof |
|---|---|---|
| G1 | One ship has one stat line in both battles: hp, damage per hit, hit interval, armour, barrier, cleave, armour break and level growth come from one source. | Unit test: `shipProfile` and the siege unit equal the field ship for every ship at levels 1 and max. |
| G2 | No hidden multiplier in the siege: `DAMAGE_VS` and `GUARDIAN_AURA` are gone. | grep test plus the siege suites. |
| G3 | Siege reach and pace come from the field by one stated conversion, and the three reach bands stay three bands. | Test: every ship's siege reach is its field reach × `SIEGE_REACH`; the long band stays inside the longest gun's range. |
| G4 | Defences, buildings and walls follow one curve tied to the fleet a KM can field, not CoC rows. | Test: dps per fleet room and hp per fleet dps stay within a stated band from KM1 to KM10. |
| G5 | Siege target: a realistic field winner averages 1.7–2.3 stars at KM 2–8; 3 stars in 5–25 % of runs; 0 stars in at most 15 %. | Tournament test, 6 seeds per KM (short; the wider probe stays outside the suite). |
| G6 | Upgrades matter: the same base with every defence one level lower gives the same fleet at least 8 points more destruction. | Tournament test. |
| G7 | Capsules: the free capsule is in every raid, and each new capsule wins a fight its absence loses in a named set-up. | Rules tests per capsule, field and siege. |
| G8 | The defender sees what they got: the defence report shows the shield and guard granted, the production boost, the ships sent to the Repair Yard with rebuild cost and time, and the loot taken against the cap. | Server test on the report payload plus a 350 px screenshot. |
| G9 | The field's balance does not move: the KM 2 and KM 3 early-balance tournaments stay green, and the mirror stays bit-exact. | Existing `siege2d-early-balance` and mirror tests. |

## 3. Design

### 3.1 One ship (G1, G2)

**Stats.** The siege unit takes `FIELD_ROLE` hp, `blow`, `every`, `armor` and `barrier`, scaled by the same `levelMult` and the same stat pipeline (`resolveUnitStats`: level, then flat, then one additive pct bucket for research and parts, then clamp, then round). `shipLevelStats` and the `combat` overrides in `ships.ts` go away.

**Damage.** Defence shots against ships use the field formula: `max(raw × 0.20, raw − armour)`.

**Barrier.** A SHIELD's facing barrier soaks defence shots that come from its front arc. The arc, down time and refill are the field's (`BARRIER`). The siege view draws the arc the same way the field does.

**Siege verbs** (shown on the ship card, no hidden numbers):

| Ship | Verb |
|---|---|
| SWARM | Jumps walls (kept). |
| BOMBER | Breaks walls; `wallMult` is kept as the stated verb "breaks walls ×4". |
| EMP | Locks defences (kept). |
| VORTEX | Slows defence reload (kept). |
| ASSASSIN | Stealth (kept). |
| GUARDIAN | Escort (kept). The −35 % aura is replaced by armour 7, as on the field. |
| HUNTER | Loses ×0.3 against buildings. In Faz 6 it gets the point-defence verb. |
| LANCER | Loses ×2.5 against defences. Its 95-damage blow pierces plating (§3.3), which gives the same job without a hidden number. |
| REPAIR | Mends hull with the field's fatigue curve (SB-03). |
| SHREDDER | Its armour break works on plating (§3.3), so the Shredder has a job at the walls. |

### 3.2 Reach and pace (G3)

The field is 48 × 64 tiles; the base is 42 tiles with guns reaching 7–11 tiles. One conversion: `SIEGE_REACH = 0.25` and `SIEGE_PACE = 0.75` (tuned in step 5.2, stated in one place).

| Band | Field reach | Siege reach |
|---|---|---|
| Close | 5–6 | 1.25–1.5 |
| Mid | 12–18 | 3–4.5 |
| Long | 24–28 | 6–7 |

The long band stays under the Bastion (9), Harpoon (10) and Mortar (11), so artillery still has to step into gun range.

### 3.3 Defences, buildings and walls on one curve (G4, G5, G6)

**Kept from CoC:** costs, times, counts per KM, gate KMs, reload times and ranges.

**Replaced:** the battle values.
- Defence dps per level becomes `FLEET_POWER(km of that level) × DEFENCE_SHARE(type)`.
- Building and wall hp per level become `FLEET_DPS(km) × SECONDS_TO_BREAK(type)`.
- `FLEET_POWER(km)` is the realistic fleet a KM fields: room × the average field dps per room × the level that KM's lab reaches.
- The per-type shares and seconds are the tuning knobs.
- `GUN_TUNE`, `BUILDING_HP_TUNE` and today's `WALL_HP` fold into this curve and disappear.

**Plating (recommended).** Walls and defences get flat armour, buildings get none. Example: walls 6, Bastion 3, Harpoon 4, Thorn 5, Arc Pylon 6, Mortar 2; tuned by tournament.

The early-game rock-paper-scissors then carries into the siege with no new rule:
- Swarm strips storages and the Command Center fast but bounces off plated guns.
- Sniper and Lancer pierce plating.
- Shredder breaks plating so the Swarm can bite.
- Bomber breaks walls.

Players then plan a raid with the same knowledge they use on the field. Cost: one more number on the building card ("Kaplama 4").

**Order of tuning** (owner wish "yer toplarının saldırı gücünü de düşürebiliriz"):
1. Gun damage first, so the raider's fleet lives longer and the battle length stays.
2. Then building hp.
3. Then walls, only at KM7–8 if the gate still fails.

**Measuring fleet.** The siege is measured with a realistic field winner, not a full hangar:
1. The KM's fleet fights an equal-room home fleet on the field (both at that KM's lab level, the plan's mix).
2. Whatever wins goes into the siege.
3. Seeds where the defender wins the field count as 0 stars in a separate "raid success" line. They are not part of G5.

### 3.4 Capsules: the raider's edge (G7)

**Rule.** A capsule may not copy a ship's verb (plan rule 5).
- No barrier overload: EMP jams barriers.
- No taunt decoy: Bulwark and Shield taunt.
- No pull or slow well: Vortex does that.

**New capsules (owner 2026-12-16: SMOKE and FIELD MEND yes; SCANNER dropped, "gizli tuzaklar vs kimsenin umrunda değil"):**

| Capsule | Field | Siege | Why it fits the fleet |
|---|---|---|---|
| **SMOKE** (Duman), 3.5 tiles, 8 s | Enemy ships inside see nothing beyond 6 tiles. | Defences inside cannot fire past the cloud. | Close-band ships (Bulwark, Swarm) walk up to a Sniper line or a gun nest without being shot on the way. It answers the long band without a stat change. |
| **FIELD MEND** (Saha Onarımı), free, 1 per raid, no slot, no lab needed | A weak MEND: 2 %/s for 6 s, 3.5 tiles (owner 2026-12-24; it was 2.5). Field Repair research makes it 3, 4 or 5 %/s. | Same. | Every raider, even at KM1–3 before the Capsule Lab, has one decision to make with a capsule and learns the tool. Paid MEND stays clearly better (4 %/s, 8 s, 3 tiles). |

**Existing five, reviewed on the single scale and buffed a little (owner: "Diger var olan kapsüllerinde özelliklerine biraz buff verebiliriz"; each buff measured in 5.6):**
- **PLASMA:** fixed bolt damage 180 is too much at KM4 and too little at KM8. It becomes a share of the target's max hp (or a KM-scaled figure).
- **BLIGHT:** keeps its percentage.
- **BREAKER:** keeps its percentages and also removes plating in the zone for 6 s.
- **RAGE and MEND:** unchanged.

**Wider use:**
- Capsule Lab level 1 at KM3 instead of KM4.
- Slots 2/3/4/4/5.
- Paid capsule price about half of today's; build time 3 min.
- Numbers to tune with the economy notes (`astera-v2-economy-1209`).
- Owner 2026-12-16 (§0 item 5): lab at KM3 and half prices approved.

**Capsule effects, redone from the start (owner: "Şuanda basit kalmışlar. Oyuncuya geçen his sıfır").** Every capsule, old and new, gets:
- a 3-line VFX brief: what physically happens in the world at that moment, which library asset (path), and why it tells this event;
- a search of the asset library (`game-assets/find.py`), comparing 2–3 candidates per effect before picking;
- three beats: the throw (the capsule flies from the fleet and lands), the zone (what lives inside it for its whole duration), and the bite (the frame where it hits something);
- one sound of 1.5 s or less;
- a check on the phone (S22) and at 350 px.

No soft round glow and no growing halo. This is step 5.8b.

### 3.5 Fair defence (G8)

The rules already grant the defender, after a defence:
- 4 h of shield at 25–49 % destruction;
- 8 h of shield, 1 h of guard and 6 h of ×2 production at 50 % or more, or when the Command Center falls.

Dead home ships become wrecks for the Repair Yard. Loot is capped per raid.

None of this is on the defence report. The report gets one compact block (350 px, kit parts only):
- the shield and guard granted, with time left;
- the production boost;
- "N ships to the Repair Yard", with rebuild cost and time;
- loot taken against the cap.

No rule change. If the playtest shows defenders still feel robbed, the next lever is a softer wreck rebuild price. That is owner's call later.

### 3.6 Client and server

**Rules:**
- `BATTLE_ENGINE = 'v4.1'`.
- Goldens are re-pinned with a short note.

**Server:**
- Replays from v4.0.x are marked not replayable (existing path).
- The neutral garrison stays 35 % but uses the new ship values automatically.
- The free capsule is added to `brought` by the server, never trusted from the client.

**Web:**
- Ship cards and the info sheets read the one profile.
- The siege view draws the barrier arc, deflect sparks and plating chips on defences.
- The capsule tray shows the free capsule.
- The new capsule art follows the asset library first.
- One VFX brief per new effect.

**i18n:** 6 languages for the new capsule and plating strings. No bot wording.

## 4. What does not change

- Field balance (`FIELD_ROLE`) does not change.
- The mirror rule does not change.
- Wall counts per KM (`WALLS_AT`, owner 2026-12-04) do not change.
- Economy costs and times do not change, except the capsule prices in §3.4.
- The reserve wave and the guard fleet stay parked.

## 5. Steps (TDD each: failing test, code, passing test)

| Step | Work | Check |
|---|---|---|
| 5.1 | One profile: siege units built from `FIELD_ROLE` + `levelMult` + pipeline; drop `combat` overrides and `shipLevelStats` growth. | G1 tests; field suites unchanged (G9). |
| 5.2 | Siege reach and pace conversion; damage formula with armour; barrier arc against defence shots; remove `DAMAGE_VS` and the aura. | G2, G3 tests; siege AI suites (steady, flow, ways). |
| 5.3 | Plating on walls and defences; Shredder break and Breaker on plating. Only if the owner says yes (§7 Q2). | Rules tests per verb. |
| 5.4 | Defence and building curve; drop `GUN_TUNE`, `BUILDING_HP_TUNE`, `WALL_HP`. | G4 test. |
| 5.5 | Realistic-fleet tournament; tune shares and seconds to G5 and G6. | G5, G6 tests; probe across 12 seeds outside the suite. |
| 5.6 | Capsules: free capsule, the owner's picks, PLASMA rescale, lab and slot changes. | G7 tests; server `brought` test. |
| 5.7 | Server: engine v4.1, replays, neutral garrison, free capsule; defence report payload. | Server v2 suite on its own `_test` DB; G8 payload test. |
| 5.8 | Web: profile cards, siege barrier and plating visuals, capsule tray, defence report block; VFX briefs; i18n. | Web suites; 350 px screenshots. |
| 5.8b | Capsule effects redone, all seven: brief, library pick from 2–3 candidates, throw, zone and bite beats, sound. | Briefs in the delivery note; S22 and 350 px look. |
| 5.9 | Full gate: rules, web and server suites, typecheck, lint; review doc and parent plan updated. | `pnpm verify` result reported honestly. |

## 6. Risks

- **The field and siege interact through carried hp.** A change in siege hp scale changes the share carried. The share is already a ratio (`hp / maxHp`), so it holds.
- **Neutral bases and practice samples** rebalance with the curve. The practice presets are re-checked by playing them.
- **Plating adds one number per building.** If it reads as clutter in the 350 px sheet, it shows only on defences and walls.
- **The tournament is a model of players, not players.** G5 numbers are a starting point; the owner's playtest decides.

## 7. Questions for the owner

Answers 2026-12-16 (§0 item 4): Q1 yes, the owner asks for exactly this ("bir gemi neyse o olsun"); Q2 explained again, waiting; Q3 SMOKE + FIELD MEND, no SCANNER, buff the five, lab at KM3 and half price (item 5); Q4 yes. Capsule effects redone (item 5, step 5.8b).

1. **The 2026-12-02 decision "CoC numbers verbatim" changes.** Steps 5.1 and 5.4 replace the CoC battle values (ship hp and dps, defence dps, building and wall hp) with one Astera scale. Costs, times, counts and KM gates stay CoC. Benefits:
   - a ship is the same ship in both battles;
   - KM7–8 stop stalling;
   - the "easier after a won field" target can be tuned at all.

   Do we change it?
2. **Plating** on walls and defences (§3.3): yes or no?
3. **Capsules:** which of SMOKE, SCANNER and FIELD MEND? Is the Capsule Lab moved to KM3 at half price?
4. **Target:** 1.7–2.3 stars average, 3 stars in 5–25 % of runs, defence upgrade worth at least 8 points. Right?

## 8. Notebook

- 2026-12-16: measurements in §1 were taken with scratch probes `zz-scale` and `zz-power` (in the session scratchpad, not in the repo). The template base carries no wall pieces, so wall hp is measured separately when tuning.
- 2026-12-16: the siege runs on a 42-tile grid at 30 ticks/s with a 180 s limit; the field is 48 × 64.
- 2026-12-16: the Capsule Lab opens at KM4 today (`CAPSULE_LAB_LEVELS` km = level + 3); slots 2/3/3/4/5; capsules work on the field (`throwCapsule`) and in the siege.
- 2026-12-16: defender protection already exists in `protectionAfterDefence` (trophies.ts); only the report lacks it.
- 2026-12-16 (after 5.1–5.2, engine v4.1): tournament probe `zz-tour` (scratchpad `probes/`; template base per KM, 6 seeds, the KM's lab levels, attack mix Shield 18 / Bulwark 12 / Sniper 30 / Swarm 10 / Repair 10 / Bomber 10 / Shredder 5 / Hunter 5 % of room, home mix without Bomber).
  - Home fleet of equal room: the field is a near mirror; the winner enters the siege with 7–35 % of its hull, and the siege gives 0★ from KM5 to KM8 (KM3 1.67★). At KM4 the attack mix loses every field.
  - Home fleet of half the room (a raider who picks a target it beats clearly): the winner enters with 70–80 %. Stars by KM 2–8: 3.00, 3.00, 3.00, 3.00, 2.67, 1.83, 0.50.
  - So the defences are too weak for the target at KM2–5 and too strong at KM8: the curve, not the level, is wrong (§1.2). G5 is measured on the half-room winner; the equal-room winner is reported apart as the pyrrhic line.
  - `siege2d-fleet-duel` (G9 open-space counter thresholds) is removed: it measured `DAMAGE_VS`, which G2 removes. The open-space and garrison code it ran stays until the owner decides (dead in production since 2026-12-13).
- 2026-12-16 step 5.4a (guns): §3.3's `FLEET_POWER(km) × DEFENCE_SHARE(type)` is wrong as written. A ready base's gun count grows about as fast as the fleet's room × level (KM2 3 guns at room 40, KM8 ~16 at 240), so a per-gun value tied to the fleet multiplies the count in again. A gun now grows as a ship grows: `GUN_BASE[type] × levelMult(level)` (+8 % a level). The type ratios come from CoC's KM8 rows. Guns per unit of fleet: CoC rows ×6.6 from KM3 to KM10, the ship rule ×2.2. The rest of the rise is the Fleet Hangar standing at 240 room through KM7–8 (level 7 opens at KM9).
- 2026-12-16: after 5.2 the guns barely matter. Half-room winner, B (Bastion L1 dps) = 20:
  - the fleet ends the siege with 53–70 % of its hull at KM2–7, and every gun falls;
  - one level lower on every gun changes nothing (KM7 94 % to 90 %, KM8 51 % to 53 %);
  - share of ship time aimed at walls / guns / other buildings: KM2 1/20/79, KM5 16/23/54, KM7 29/23/42, KM8 45/27/21;
  - KM7–8 run into the siege's time limit (about 150 s), held by walls.
  So the gun base goes up (ships now carry field hulls, 3–5× the CoC rows'), and walls are the KM7–8 knob (owner order: guns, then building hp, then walls).
- 2026-12-16 gun base sweep (half-room winner, stars KM2–8): B 20 → 3, 3, 3, 3, 3, 2.33, 0.5; B 80 → 0.33, 2.33, 0.17, 1.0, 0.17, 0, 0; B 45 → 2.5, 3.0, 1.83, 2.5, 2.17, 0.67, 0.17. The response is steep; KM7–8 hit the time limit at any B.
- 2026-12-16 building and wall hp against the fleet (`zz-hp`, template base seed 1): building hp per unit of fleet strength stays flat, 121–192 from KM1 to KM10. CoC's building rows already track the fleet's room, so BUILDING_HP_TUNE stays and step "building hp" changes nothing. Wall hp per unit of fleet: KM2 175, KM5 411, KM6 716, KM8 1351, KM10 1934 (pieces 35 → 370, piece hp 200 → 2400). A piece is broken by the few ships at it, whose blows grow +8 % a level. So a piece now grows as a ship grows: `WALL_BASE × levelMult(level)`, with WALL_BASE 450 (L1 450, L5 594, L8 702, L11 810; was 100 … 2400). WALL_HP is gone.
- 2026-12-16, B 45 with the wall curve (half-room winner), stars KM2–8: 2.5, 3.0, 1.5, 2.5, 2.33, 1.17, 0.5.
  - Mean 1.93 ✓; 0★ 12 % ✓; 3★ 45 % ✗ (target 5–25 %).
  - KM8 wall share fell from 50 % to 32 %.
  - KM7–8 stay hard: the fleet ends with 6–12 %, the guns 18–38 % up, and the clock runs out (the siege gets about 150 s after a longer field).
  - More room at KM7–8 (260 / 280, as if hangar L7 and L8 opened there) moves KM7 to 1.33 and leaves KM8 at 0.5, so the hangar stall is not the main cause.
  - Next: capsules (5.6) go into the tournament — the free Field Mend in every raid, and the lab ones from KM3. Then B and the late guns (Arc 1.44, Thorn 0.61 weights) are re-tuned to G5 in 5.5.
- 2026-12-16 ready-base gun dps per unit of fleet (B 45), KM1–10: 1.50, 3.80, 1.77, 2.06, 2.03, 2.04, 2.63, 3.40, 3.66, 3.88. Flat over KM3–6, then the gun count jumps (KM6 10 guns, KM7 16, KM8 20; the Arc Pylon arrives) while the fleet barely grows (hangar room 240 at KM7 and KM8, lab +1). This is the structural cause of the KM7–8 stars; it is tuned in 5.5 with the capsules in the tournament.
- 2026-12-16 5.4 committed: GUN_BASE × levelMult, WALL_BASE × levelMult, fleetStrength; the goldens re-pinned on v4.1 (not shipped). Fixture raids got much harder: km5Mixed 100 % 3★ → 45 % 0★, g9SynergyRaid 100 % → 19 %. These are pins, not targets; G5 is judged by the tournament.
- 2026-12-16 step 5.6 (rules), decided:
  - SMOKE: one rule for both battles instead of §3.4's "6 tiles on the field, the cloud in the siege". A defender's sight never crosses the cloud's edge: from inside it sees only inside, from outside never in. Raiders see through their own smoke. Throwing it on your fleet hides the fleet from guns outside; throwing it on a gun nest keeps those guns from firing out. Lab level 2, 2 500 crystal, 3.5 tiles, 8 s. Helper `smokeParts` in roles.ts. It applies to guns, siege defenders and field defenders (choice, kept target, taunt pull, aim and fire).
  - FIELD_MEND: the free capsule. Every raid carries one (`withFreeCapsules`). It is never made (MAKE_CAPSULE takes a `LabCapsuleType`; the server route parses `LAB_CAPSULES`), never kept (`takeCapsules` refuses it; `returnCapsules` and `capsulesAfter` skip it) and takes no slot (`capsulesCount`). 2 %/s, 6 s, 3.5 tiles (owner 2026-12-24; it was 2.5): under half of a paid MEND's heal × time × area. Field Repair research makes it 3, 4 or 5 %/s.
  - Buffs: RAGE +35 % damage / +25 % speed (was 30/20); MEND 5 %/s (was 4); BLIGHT 6 %/s (was 5); BREAKER 40 % walls / 10 % buildings (was 30/8). PLASMA bolts take 12 % of the max hp of what they hit (was a flat 180), so one capsule is worth the same at KM 3 and KM 8.
  - Prices halved; every paid capsule takes 3 min. Lab levels 1–5 at KM 3–7; slots 2/3/4/4/5.
  - Web compile only: the six locales carry the new names and numbers. SMOKE and FIELD_MEND use stand-in icons (capsule-veil, repair) and stand-in zones (the ring; FIELD_MEND reuses the MEND particles). Step 5.8b replaces all of them. Nothing ships before 5.8b.
- 2026-12-16 step 5.5, tournament with capsules (CAPS=1: lab slots filled RAGE, BREAKER, MEND, SMOKE, RAGE, PLASMA plus the free one; thrown by a simple player model, one at most every 3 s). Capsules land (KM5: 3–4 a raid) but move stars little: B 45 KM2–8 2.5, 3.0, 1.33, 2.33, 2.5, 1.5, 0.33.
- 2026-12-16 KM7–8 cannot reach G5 by gun numbers alone. Ready-base gun dps per unit of fleet (B 45 / g 0.08) is 1.78, 2.06, 2.03, 2.03, 2.63, 3.41 at KM3–8. A smaller per-level growth (g 0.03) leaves KM8/KM6 at 1.58. Even Arc 20 dps and Thorn 10 leave KM8 at 2.84 against KM3 at 1.92. The cause: Bastion and Harpoon go from 3+3 to 5+5 and the Arc arrives, while hangar room stays 240 from KM7 to KM8. Owner question: hangar room / gun counts at KM7+, or leave KM7–8 to the mid and end-game ships of Faz 6/7.
- 2026-12-16 B 55 (KM2–6): 1.5, 2.83, 1.17, 2.33, 2.0. Mean 1.97 ✓; 3★ 50 % ✗; 0★ 20 % ✗. The outcome is all or nothing: a fleet either snowballs to 100 % as guns fall or dies early. Next try: softer guns (fewer 0★) with sturdier buildings (the clock ends more raids between 50 and 99 %).
- 2026-12-16 B 45 with BUILDING_HP_TUNE 1.0 (KM2–6): 2.0, 2.83, 1.33, 2.17, 1.5. Mean 1.97 ✓; 0★ 10 % ✓; 3★ 40 % ✗. Most 3★ come from the small KM2–3 bases, where the clock never binds. Reverted to 0.85: raising it undoes the owner's "Üs çok kuvvetli" (2026-12-16), so it goes to the owner as a question. Hangar data: levels 1–6 at KM1–6 (30…60 room), level 7 at KM9; hangars allowed per KM 1 1 2 2 3 3 4 4 4 4.
- **Owner decisions 2026-12-16 (evening), on the 5.5 questions:**
  - KM7–8: "Faz 6/7 gemilerini bekle". G5 is measured on KM2–6 now; KM7–8 are measured again when the mid and end-game ships come.
  - Building hp: "Hayır, %85 kalsın". BUILDING_HP_TUNE stays 0.85.
  - Kaplama (step 5.3): "Hayır, şimdilik ekleme". Step 5.3 is dropped; BREAKER keeps no plating clause.
  - Legacy siege garrison code (releaseGarrisons, actDefender, openSpace, fixtures/fleetDuel.ts, tools/fleet-duel-v2.ts): "Evet, sil".
- 2026-12-16 legacy siege garrison code removed (owner "Evet, sil"): `releaseGarrisons`, `actDefender`, `actOpenSpace`, `openSpace`, siege `garrisons` (state, input, hash, `garrisonsAfter`), the defender flow fields (`defenderField`, `nextDefenderStep`, `homeExit`), `homeIdx`/`lastFieldTile`, `deployShip`'s `team`, `TAKEOFF_TICKS`/`ALARM_TILES`/`SCRAMBLE_TILES_PER_SEC`, `test/fixtures/fleetDuel.ts`, `tools/fleet-duel-v2.ts`. Siege units are raiders only. Proof: battle-golden unchanged; siege goldens re-pinned (they had garrisons). Found on the way and put to the owner:
  - BLIGHT in the siege acted only on home ships, so since 2026-12-13 it does nothing there. It still works on the field (new field test).
  - The SCRAMBLE research node (alarm range and takeoff cadence) acted only on garrisons, so it does nothing since 2026-12-13.
  - `tools/economy-v2-audit.ts` still runs the siege alone; its home-fleet rows now equal the empty ones until it moves to createBattle (note in the file).
- **Owner answers 2026-12-16 (evening):** BLIGHT in the siege: "Kuşatmada toplara etki etsin" — guns inside the cloud fire 20 % slower (fireSlowPct), as home ships do on the field. SCRAMBLE: "Düğümü kaldır. Oyun daha çıkmadı. Kime ne iade edicez :D" — remove the node outright, no refund migration.
- 2026-12-16 done: BLIGHT in the siege now slows the guns it touches (reload × 1.2, edge distance like PLASMA; defenses.ts `blighted`); the copy in six languages says "eritir, topları yavaşlatır". SCRAMBLE removed from the tree (rules, web tree model and copy, its icon, the 'sec' unit, `scrambleSecs`/`takeoffTicks` boosts); Defence now holds 22 levels and the tip still asks 15. `apps/web/src/api/v2Schemas.ts` still accepts the two optional boost keys (not my file; harmless).
- 2026-12-16 B 45, WALL_BASE 700 (KM2–6, CAPS=1): 2.5, 3.0, 1.0, 1.67, 2.17. Mean 2.07 ✓; 0★ 13 % ✓; 3★ 50 % ✗ (WALL 450 gave 2.33 / 10 % / 63 %). 11 of the 15 3★ are KM2–3.
- 2026-12-16 structural finding: difficulty zigzags with hangar room, not with guns. Room KM2–8 is 40, 90, 100, 165, 180, 240, 240 (hangars 1 1 2 2 3 3 4 4, the same count pattern as CoC's army camps), a ×2.25 jump at KM3 and ×1.1 at KM4, while defences grow about ×1.2 a KM. KM3 is 3★ in every run (fleet ends with 60 % hp); KM4 is 1.0–1.33 in every run. Gun power and walls move the mean but not the KM3/KM4 gap. Put to the owner.
- **Owner 2026-12-16 (evening):** "KM2–3 kolay kalsın". KM2–3 are the learning tier where 3★ is common; G5 is measured and tuned on KM4–6 (KM7–8 wait for Faz 6/7 ships). No hangar or progression change.
- 2026-12-16 B 40, WALL 800, KM4–6 × 10 seeds: 1.7, 2.3, 2.3. Mean 2.10 ✓; 0★ 10 % ✓; 3★ 37 % ✗. Fleets end with 37–55 % hp, so the clock, not the guns, holds the 3★ back: next WALL 1100.
- 2026-12-16 B 40, WALL 1100, KM4–6 × 10: 1.6, 1.8, 1.4. Mean 1.60 ✗; 3★ 20 % ✓; 0★ 20 % ✗. Walls trade 3★ for 0★ (fleets die at the walls); the window is narrow. Next WALL 950.
- 2026-12-16 **G5 met** at B 40 (GUN_BASE BASTION 40, HARPOON 39.4, MORTAR 8.4, THORN 24.5, ARC_PYLON 57.6), WALL_BASE 950, BUILDING_HP_TUNE 0.85; KM4–6 × 10 seeds with capsules: 1.6, 2.2, 1.5 (pct 67.6, 83.2, 74.8). Mean 1.77 ✓; 3★ 23 % ✓; 0★ 13 % ✓. Next: G6 with LOWER=1.
- 2026-12-16 G6, guns one level lower (same seeds, B 40 / WALL 950): pct KM4 68.5 (+0.9), KM5 91.9 (+8.7), KM6 80.0 (+5.2); mean +4.9 ✗ (target ≥ 8). A gun level is +8 % dps, the same as a ship level (levelMult), and guns are only part of the fight. Measuring next with walls and traps lowered too (LOWER=all).
- 2026-12-16 G6 with guns, walls and traps one level lower (LOWER=all): pct KM4 69.3 (+1.7), KM5 93.6 (+10.4), KM6 85.6 (+10.8); mean +7.6. **Owner: "Yeterli say"** — upgrades are felt at KM5–6; KM4's small gain is the hangar-room gap (its fleet is small for its base). Guns keep growing as ships do (one scale).
- 2026-12-16 **Step 5.5 done.** Pinned: `base2d-defence-curve` holds GUN_BASE/WALL_BASE; `siege2d-tournament-g5.test.ts` (fixture `test/fixtures/tournament.ts`) checks G5 and G6 (≥ 7 points, the owner-accepted level) on KM4–6 × 10 seeds — long test, runs only with ASTERA_INCLUDE_LONG_TESTS=1 (~20 s). Goldens re-pinned (`siege2d-golden`, `siege2d-battle-golden` v4.1). Rules suite: only the known T8 and field-v4 CPU reds; server v2 siege/raid/capsule/tech/army/base/neutral 73/73. Also fixed `v2base-tree-screen` (the tree's `sec` unit left with SCRAMBLE).
- 2026-12-16 **Step 5.7 (G8 payload) done.** A player raid's `result.defence` (`V2DefenceReport`, schema.ts) carries the shield/guard/boost granted (ISO), the wrecks this defence added, their rebuild bill (`rebuildBill` in rules/army.ts: the same price and line time `rebuildShips` charges, at the yard's level), the loot the defender really lost and the most the raid could take (`snapshot.loot.total`). Neutral raids carry none. Both sides' battle log shows it (the raider fought those ships; the shield is public). Replays from older engines already answer `replayable: false` (`raidReplay`). Tests: `base2d-rebuild-bill`, server `v2-defence-report`. The web block waits for step 5.8 (`v2Schemas.ts` is the scout agent's file while uncommitted).
- 2026-12-16 **Step 5.8 — defence report block done** (`DefenceReport.tsx` under a DEFENDER row of `BattleLogSheet`): shield and ×2 production as `StatusChip`s with time left (the guard shows only once the shield is down — it follows the shield, and three chips did not fit the 248 px text column), "N ships down, rebuild" + `CostLine` with the yard time, "Taken" + `CostLine` + "N % of the cap", or "Nothing taken". Gallery view `battle-log` for the camera; checked at 350 px in TR and JA, no overflow, no console errors. Handbook: DI-02 (legible consequence), UI-13 (hierarchy). Owner 2026-12-16 "Alayını commitle devam et": the other agents' work was committed in cfc76375 (zz-* scripts, __pycache__ and the 1.3 GB `assets/source/models/buildings` left out).
- 2026-12-16 **Step 5.8 — siege barrier visuals done.** The siege's Shield barrier (5.2) now shows as on the field: its sprite carries `guard` (the bar over the hull), `siegeRings` stands its arc round it facing its nose (no lure: the siege has no taunt), and `SiegeWatcher` reads GUARD (a stopped shot, from the nearest gun that fired), SHATTER and RAISE from frame to frame. VFX brief (reuse, K1/K1b 2026-12-07): what happens — a gun's bolt ends on the Shield's hex barrier, not its hull; assets `BARRIER` (`t-hexagongrid02` band), `HEX`, `SPARK` (`t-impact02`), `STREAK`/`ELECTRIC` on the break; why — the same wall as on the field, so a player reads the siege with what they learned there. Checked in the KM5 practice at 350 px (GPU Chromium): arcs and the hex flash in the siege. Plating is dropped (5.3), so no plating chips. Ship cards already read `shipProfile` (5.1). The tray shows the free FIELD_MEND from the server's `brought` (no change needed).
- 2026-12-16 **Step 5.8b — capsule beats and sounds done (icons left).** Every capsule now has the three beats:
  - Throw: `CapsuleWatcher` (battleView) sees a new zone and emits DROP from the nearest of my ships (or from the sky); `siegeFx` `dropOf` flies a burning canister (`COMET`) there in `DROP_S` 0.25 s and lands it with the capsule's own look. Plasma has no canister (its first bolt strikes on the throw): its mark is painted at once and each strike is a BOLT from orbit.
  - Zone: `CapsuleZones` waits for the landing, opens the ring, and counts the time left in 32 ticks round the edge (`zoneLeft`; blinking in the last quarter). Smoke has a body now (`synty-fog-cloud` banks, covering).
  - Bite: `zoneBites` puts Rage's sparks and the mends' crosses on my hulls inside, Blight's vapour on the enemy hulls inside and on the guns it reaches (the rules' tests).
  - Sound: six new cues (`capRage`, `capMend`, `capPlasma`, `capBlight`, `capBreaker`, `capSmoke`), cut by `tools/v2-battle-audio.mjs` with a skip so each peak meets the landing; the free mend plays `capMend` softer. Light on the deck per capsule; Breaker and bolts shake the view.
  - VFX briefs and the 2–3 candidates per effect are in `siegeFx.ts` (THE CAPSULES' BEATS) and `CapsuleZones.tsx` (SMOKE); sound picks in the audio tool. Checked in the KM5 practice at 350 px (the lab now brings one of each capsule); no console errors. The S22 look is the owner's playtest.
  - Left: SMOKE and FIELD_MEND still use stand-in icons (`art.ts`).
- 2026-12-16 **Step 5.9 — full gate** (at 5274a951, with another agent's uncommitted fleet-mind work, engine v4.2, in the tree):
  - Server, 4 shards on own `_test` DBs: 7,238 passed; red: `asterium-schema` (known enum order), `clan-war-battle` (known flaky), `probe-defence` "one charge shoots down exactly one of two probes" (flaky under load: 36/36 alone).
  - Rules: red only in the uncommitted v4.2 work (goldens on v4.2, `siege2d-fleet-craft`, `combat2d-determinism`, `siege2d-early-balance`) and the known `combat2d-core` T8 and field-v4 300 ms CPU check.
  - Web: 14,233 passed; red only the known foreign set (`v2base-pipeline-model` 28, `v2base-building-models` 3, `v2base-ship-look` 3, `v2base-info-sheets`, `v2base-siege-fx` JET, `game-ui/type-scale`) plus `v2/tokens` (raw colours in `FxLab.tsx` and `RocketLab.tsx`, other agents' labs).
  - Typecheck and lint clean on every file Faz 5 touched.
  - Faz 5 is done except the painted icons for SMOKE and FIELD_MEND (stand-ins in `art.ts`).
