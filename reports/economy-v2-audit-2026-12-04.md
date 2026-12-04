# G5 — Astera v2 Economy Measurement Report

**Source script:** `tools/economy-v2-audit.ts` (`npx tsx tools/economy-v2-audit.ts`, deterministic, single process, no DB, runtime ~58 s on 4 worker threads).
**Scope:** Read-only measurement of the current rules in `packages/rules/src/base2d/`, `packages/rules/src/siege2d/`, and galaxy flight/fuel/mining rules for Command Center levels KM 1–8. No game code or tests were changed.

**Galaxy distances measured** (seed `112648`, `GALAXY.radius = 4500`, `GALAXY.minSeparation = 450`, 1,000 commander seats + 100 bot seats + 130 neutral worlds):
- Nearest neighbour (commander-to-commander median): **507.0** units (mean 523.6; nearest any world 502.5).
- Nearest neutral world (commander-to-neutral median): **T1 (KM 3) = 1,625.8**, **T2 (KM 5) = 2,615.0**, **T3 (KM 7) = 3,264.7** units.

**Conventions:**
- All battles use `siege2d` with the KM's full army (Section 3), 4-side edge waves (`SHIELD` t=0, `REPAIR` t=90, `SWARM` t=120, `BOMBER` t=180, `SNIPER` t=210, spaced 4 ticks). "Best side" = highest stars of the 4 sides (ties broken by destruction %, then Alloy+Crystal loot). "Avg 4" = mean across all 4 sides.
- PvP raids use `templateBase(km, seed)` for seeds `1..12` (768 battles), storages at 60%, collectors at 50%, home fleet at 0% and 50%. Neutral raids use `neutral.ts` (`templateBase`, `neutralFleet` at 35% hangar, `neutralLoot` at 50% of KM loot cap) for seeds `1..4` across KM 1–8 nearest tiers (128 battles).
- Ship repair applies `landFleet` (20% auto-mend) followed by `startRepair`. Fuel uses `missionFuel(fleet, dist, 2, 'HOSTILE', 1)`. Attacker time = round-trip flight (`2 × fleetTravelExact`) + 1 min orbit wait + battle duration.
- **A+C** sums Alloy + Crystal (produced 1:1 in v2). Deuterium (**D**) is reported separately because passive D/h is 133×–933× smaller than passive A/h.

---

## 1. Passive Income & Storage Capacity (KM 1–8)

Collectors at the maximum count and level each KM allows. Unlocked PRODUCER techs by Lab level: KM 3+ `RICH_HEARTHS` (+10% income), KM 4+ `DEEP_VAULTS` (+15% storage), KM 6+ `MASTER_DRONES` (−10% build time), KM 8+ `SERIAL_YARD` (−15% train time).

| KM | Refineries / Extractors | Drills | Base Income / h (A / C / D) | With PRODUCER / h (A / C / D) | Base Storage (A / C / D) | With PRODUCER Storage (A / C / D) | Hours to Fill (A / D) |
|---:|---|---|---:|---:|---:|---:|---:|
| 1 | 1×L1 / 1×L1 | 0 | 200 / 200 / 0 | 200 / 200 / 0 | 2,500 / 2,500 / 100 | 2,500 / 2,500 / 100 | 12.5 / — |
| 2 | 2×L4 / 2×L4 | 1×L1 | 1,600 / 1,600 / 12 | 1,600 / 1,600 / 12 | 8,500 / 8,500 / 200 | 8,500 / 8,500 / 200 | 5.3 / 16.7 |
| 3 | 3×L6 / 3×L6 | 1×L1 | 3,900 / 3,900 / 12 | 4,290 / 4,290 / 13 | 100,000 / 100,000 / 300 | 100,000 / 100,000 / 300 | 25.6 / 25.0 |
| 4 | 4×L8 / 4×L8 | 1×L2 | 7,600 / 7,600 / 15 | 8,360 / 8,360 / 17 | 500,000 / 500,000 / 450 | 575,000 / 575,000 / 517 | 65.8 / 30.0 |
| 5 | 5×L10 / 5×L10 | 1×L3 | 14,000 / 14,000 / 18 | 15,400 / 15,400 / 20 | 1,000,000 / 1,000,000 / 700 | 1,150,000 / 1,150,000 / 805 | 71.4 / 38.9 |
| 6 | 6×L10 / 6×L10 | 1×L3 | 16,800 / 16,800 / 18 | 18,480 / 18,480 / 20 | 2,000,000 / 2,000,000 / 1,200 | 2,300,000 / 2,300,000 / 1,380 | 119.0 / 66.7 |
| 7 | 6×L11 / 6×L11 | 1×L6 | 21,000 / 21,000 / 45 | 23,100 / 23,100 / 50 | 4,000,000 / 4,000,000 / 20,000 | 4,600,000 / 4,600,000 / 23,000 | 190.5 / 444.4 |
| 8 | 6×L12 / 6×L12 | 2×L6 | 25,200 / 25,200 / 90 | 27,720 / 27,720 / 100 | 6,000,000 / 6,000,000 / 80,000 | 6,900,000 / 6,900,000 / 92,000 | 238.1 / 888.9 |

---

## 2. Build & Upgrade Cost, Builder Time, and Passive Wall-Clock Days (KM 1–8)

Delta from the previous KM's full base (KM 1 from `starterBase`) to a full base at that KM (all CoC buildings, Astera buildings, traps, and walls; `BUILDER_DOCK` excluded as gem-only). No buildings cost Deuterium. "Builder Days" assumes 2 docks at KM 1–3, 3 at KM 4–5, 5 at KM 6–8 (Command Center upgrades first, then parallel docks). "0 Gems (1 Dock)" assumes strictly 0 gems spent (no extra docks, no speed-ups). "Passive Days" divides cost by that KM's base passive income; "Opt Wall Split" shifts L5+ walls (`altResource: CRYSTAL`) from Alloy to Crystal to balance the two passive timers.

| KM Step | Building Alloy | Wall Alloy | Total Alloy | Total Crystal | Docks | Builder Days | 1-Dock Days (0 Gems) | Passive Days (A / C) | Wall-Clock Days (Base / 0-Gem / Opt-Wall) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 0→1 | 850 | 0 | 850 | 600 | 2 | 0.00 | 0.00 | 0.18 / 0.13 | **0.18** / 0.18 / 0.18 |
| 1→2 | 25,450 | 25,000 | 50,450 | 19,700 | 2 | 0.04 | 0.07 | 1.31 / 0.51 | **1.31** / 1.31 / 1.31 |
| 2→3 | 153,900 | 275,000 | 428,900 | 144,300 | 2 | 0.38 | 0.73 | 4.58 / 1.54 | **4.58** / 4.58 / 4.58 |
| 3→4 | 677,550 | 900,000 | 1,577,550 | 785,550 | 3 | 0.98 | 2.69 | 8.65 / 4.31 | **8.65** / 8.65 / 8.65 |
| 4→5 | 2,991,600 | 2,400,000 | 5,391,600 | 2,301,750 | 3 | 2.26 | 6.29 | 16.05 / 6.85 | **16.05** / 16.05 / 11.45 |
| 5→6 | 5,607,050 | 4,650,000 | 10,257,050 | 3,835,550 | 5 | 2.16 | 8.78 | 25.44 / 9.51 | **25.44** / 25.44 / 17.48 |
| 6→7 | 14,570,800 | 12,050,000 | 26,620,800 | 6,012,200 | 5 | 3.97 | 16.83 | 52.82 / 11.93 | **52.82** / 52.82 / 32.37 |
| 7→8 | 37,278,050 | 22,675,000 | 59,953,050 | 9,770,050 | 5 | 7.50 | 33.51 | 99.13 / 16.15 | **99.13** / 99.13 / 62.96 |
| **Total** | **61,305,250** | **42,975,000** | **104,280,250** | **22,869,700** | — | **17.29** | **68.90** | **208.16 / 50.93** | **208.16** / 208.16 / **138.98** |

*Note:* With `RICH_HEARTHS` (+10% passive) + `MASTER_DRONES` (−10% build time), total passive wall-clock drops from 208.16 d to **189.38 d** (builder time drops from 17.29 d to **15.92 d**). Even with 1 builder dock (zero gems), passive Alloy income is the sole binding bottleneck at every single KM 1–8.

---

## 3. Full Army Mix Cost, Training Time & Lab Ship Research (KM 1–8)

Mix by housing: `SHIELD 35%`, `BOMBER 25%`, `SNIPER 20%`, rest `SWARM` (locked ships replaced by `SWARM`; leftover 2–4 housing filled with `SNIPER` once unlocked). All four ships train in **Crystal**. Research sums all 8 ship types unlocked at that KM's Lab (incremental step and cumulative total).

| KM | Lab | Hangar (Used/Cap) | Army Composition & Levels | Full Army Crystal | Train Time (min) | Step Ship Research (C / D / Days) | Cumul. Ship Research (C / D / Days) |
|---:|---:|---:|---|---:|---:|---:|---:|
| 1 | 0 | 20 / 20 | 4 SW(L1) | 800 | 1.3 | 0 / 0 / 0.00 | 0 / 0 / 0.00 |
| 2 | 0 | 30 / 30 | 5 SN(L1), 4 SW(L1) | 1,700 | 2.6 | 0 / 0 / 0.00 | 0 / 0 / 0.00 |
| 3 | 1 | 69 / 70 | 4 SH(L1), 7 SN(L2), 7 SW(L2) | 7,555 | 6.4 | 30,000 / 0 / 0.06 | 30,000 / 0 / 0.06 |
| 4 | 2 | 80 / 80 | 5 SH(L2), 5 BM(L1), 10 SN(L2), 3 SW(L2) | 14,425 | 8.9 | 40,000 / 0 / 0.08 | 70,000 / 0 / 0.15 |
| 5 | 3 | 135 / 135 | 9 SH(L2), 8 BM(L2), 14 SN(L3), 6 SW(L3) | 29,129 | 14.8 | 250,000 / 0 / 0.29 | 320,000 / 0 / 0.44 |
| 6 | 4 | 150 / 150 | 10 SH(L3), 9 BM(L3), 17 SN(L3), 6 SW(L3) | 40,475 | 16.6 | 450,000 / 0 / 0.38 | 770,000 / 0 / 0.81 |
| 7 | 5 | 200 / 200 | 14 SH(L4), 12 BM(L4), 21 SN(L4), 8 SW(L4) | 67,741 | 22.1 | 1,780,000 / 2,000 / 1.88 | 2,550,000 / 2,000 / 2.69 |
| 8 | 6 | 200 / 200 | 14 SH(L5), 12 BM(L5), 21 SN(L5), 8 SW(L5) | 80,920 | 22.1 *(18.2)* | 3,700,000 / 14,500 / 5.17 | 6,250,000 / 16,500 / 7.85 |

*(At KM 8, `SERIAL_YARD` reduces full-army training time from 22.1 min to 18.2 min. Specialisation techs add 1.67M Alloy per full PRODUCER/DEFENDER branch or 1.67M Crystal per full RAIDER/SCOUT branch, 3.25 Lab days per branch.)*

---

## 4. Equal-KM PvP Raids vs `templateBase(km, seed)` (Seeds 1–12, Nearest Neighbour = 507 u)

Defender has storages at 60% full and collectors at 50% full. Costs = dead ships (Crystal) + wounded repair after 20% auto-mend (Crystal) + round-trip fuel (Deuterium). `Net/h` divides net per raid by attacker time (`roundTrip + 1 min orbit + battle`). `Sust A+C/h` additionally caps raid cadence by replacement training/repair time (`max(atkMin, trainMin, repairMin)`).

### 4a. Defender Home Fleet = 0% — Best Side (Decent Player)

| KM | Stars / % | Loss % | Gross Loot (A / C / D) | Costs (Loss+Rep C / Fuel D) | NET / Raid (A / C / D) | Atk / Train (min) | NET / h (A+C / D) | Sust A+C / h | NET/h vs Passive (A+C / C / D) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 3.00 / 100% | 0.0% | 550 / 550 / 3.0 | 53 / 2 | +550 / +497 / +1.0 | 6.0 / 0.0 | 10,459 / 10 | 10,459 | **26.2×** / 24.8× / — |
| 2 | 3.00 / 100% | 24.1% | 3,222 / 3,312 / 44.0 | 788 / 4 | +3,222 / +2,524 / +40.0 | 7.2 / 0.6 | 47,793 / 333 | 47,793 | **14.9×** / 13.1× / 27.7× |
| 3 | 3.00 / 100% | 4.2% | 24,733 / 23,708 / 47.0 | 1,578 / 10 | +24,733 / +22,130 / +37.0 | 7.4 / 0.3 | 377,480 / 298 | 377,480 | **48.4×** / 45.7× / 24.8× |
| 4 | 3.00 / 100% | 27.5% | 100,417 / 99,167 / 59.0 | 6,057 / 14 | +100,417 / +93,110 / +45.0 | 7.9 / 2.3 | 1,461,232 / 340 | 1,461,232 | **96.1×** / 92.5× / 22.7× |
| 5 | 3.00 / 100% | 35.4% | 232,000 / 229,396 / 78.5 | 12,387 / 20 | +232,000 / +217,009 / +58.5 | 7.7 / 4.5 | 3,518,424 / 458 | 3,518,424 | **125.7×** / 121.5× / 25.5× |
| 6 | 3.00 / 100% | 50.8% | 336,021 / 335,729 / 97.3 | 24,260 / 24 | +336,021 / +311,469 / +73.3 | 8.0 / 8.1 | 4,864,649 / 551 | 4,818,531 | **144.8×** / 139.3× / 30.6× |
| 7 | 3.00 / 100% | 73.6% | 563,075 / 551,567 / 809.5 | 51,740 / 30 | +563,075 / +499,827 / +779.5 | 8.3 / 15.1 | 7,712,150 / 5,656 | 4,228,119 | **183.6×** / 172.7× / 125.7× |
| 8 | 2.00 / 69.2% | 98.9% | 569,657 / 481,989 / 2,190.5 | 80,196 / 30 | +569,657 / +401,793 / +2,160.5 | 8.9 / 21.8 | 6,556,295 / 14,581 | 2,673,885 | **130.1×** / 107.6× / 162.0× |

### 4b. Defender Home Fleet = 0% — Average of 4 Sides (Average Player)

| KM | Stars / % | Loss % | Gross Loot (A / C / D) | Costs (Loss+Rep C / Fuel D) | NET / Raid (A / C / D) | Atk / Train (min) | NET / h (A+C / D) | Sust A+C / h | NET/h vs Passive (A+C / C / D) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 3.00 / 100% | 0.0% | 550 / 550 / 3.0 | 50 / 2 | +550 / +500 / +1.0 | 6.0 / 0.0 | 10,502 / 10 | 10,502 | **26.3×** / 25.0× / — |
| 2 | 2.79 / 94.8% | 38.4% | 3,169 / 3,203 / 41.3 | 954 / 4 | +3,169 / +2,248 / +37.3 | 7.3 / 1.0 | 44,804 / 309 | 44,804 | **14.0×** / 11.6× / 25.7× |
| 3 | 3.00 / 100% | 2.1% | 24,733 / 23,708 / 47.0 | 1,683 / 10 | +24,733 / +22,025 / +37.0 | 7.4 / 0.1 | 377,302 / 299 | 377,302 | **48.4×** / 45.6× / 24.9× |
| 4 | 2.98 / 99.5% | 32.5% | 100,417 / 98,759 / 58.0 | 6,376 / 14 | +100,417 / +92,384 / +44.0 | 8.0 / 2.7 | 1,438,742 / 329 | 1,438,742 | **94.7×** / 90.7× / 21.9× |
| 5 | 3.00 / 100% | 34.6% | 232,000 / 229,396 / 78.5 | 12,360 / 20 | +232,000 / +217,036 / +58.5 | 7.8 / 4.6 | 3,473,107 / 453 | 3,473,107 | **124.0×** / 119.9× / 25.1× |
| 6 | 2.90 / 98.1% | 60.2% | 332,089 / 334,804 / 97.3 | 27,310 / 24 | +332,089 / +307,493 / +73.3 | 8.2 / 9.6 | 4,696,655 / 538 | 3,996,372 | **139.8×** / 134.4× / 29.9× |
| 7 | 2.52 / 89.6% | 83.2% | 518,754 / 500,267 / 744.6 | 57,097 / 30 | +518,754 / +443,169 / +714.6 | 8.7 / 17.7 | 6,601,564 / 4,905 | 3,266,588 | **157.2×** / 144.8× / 109.0× |
| 8 | 1.77 / 60.5% | 99.1% | 499,790 / 451,821 / 1,650.7 | 80,341 / 30 | +499,790 / +371,479 / +1,620.7 | 8.9 / 21.8 | 5,886,783 / 10,951 | 2,393,566 | **116.8×** / 99.6× / 121.7× |

### 4c. Defender Home Fleet = 50% — Best Side (Decent Player)

| KM | Stars / % | Loss % | Gross Loot (A / C / D) | Costs (Loss+Rep C / Fuel D) | NET / Raid (A / C / D) | Atk / Train (min) | NET / h (A+C / D) | Sust A+C / h | NET/h vs Passive (A+C / C / D) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 3.00 / 100% | 35.4% | 550 / 550 / 3.0 | 475 / 2 | +550 / +75 / +1.0 | 6.5 / 0.5 | 5,790 / 9 | 5,790 | **14.5×** / 3.5× / — |
| 2 | 2.00 / 68.5% | 94.4% | 2,273 / 3,110 / 38.4 | 1,647 / 4 | +2,273 / +1,463 / +34.4 | 7.3 / 2.4 | 30,828 / 284 | 30,828 | **9.6×** / 7.6× / 23.7× |
| 3 | 3.00 / 100% | 32.9% | 24,733 / 23,708 / 47.0 | 4,698 / 10 | +24,733 / +19,010 / +37.0 | 8.0 / 2.4 | 329,818 / 279 | 329,818 | **42.3×** / 36.8× / 23.3× |
| 4 | 2.58 / 89.6% | 71.7% | 89,761 / 97,348 / 59.0 | 11,409 / 14 | +89,761 / +85,939 / +45.0 | 8.7 / 6.4 | 1,207,938 / 309 | 1,207,938 | **79.5×** / 77.7× / 20.6× |
| 5 | 2.58 / 93.0% | 80.4% | 228,675 / 214,692 / 69.2 | 24,368 / 20 | +228,675 / +190,324 / +49.2 | 8.5 / 11.6 | 2,950,324 / 346 | 2,158,703 | **105.4×** / 95.7× / 19.2× |
| 6 | 2.25 / 83.6% | 93.3% | 314,310 / 323,457 / 88.0 | 38,052 / 24 | +314,310 / +285,405 / +64.0 | 8.5 / 15.2 | 4,236,355 / 452 | 2,363,842 | **126.1×** / 120.0× / 25.1× |
| 7 | 2.17 / 82.0% | 95.5% | 507,493 / 448,849 / 722.0 | 65,661 / 30 | +507,493 / +383,187 / +692.0 | 8.6 / 21.0 | 6,229,108 / 4,840 | 2,545,644 | **148.3×** / 127.6× / 107.6× |
| 8 | 1.92 / 60.5% | 99.7% | 536,163 / 461,894 / 1,779.3 | 80,833 / 30 | +536,163 / +381,061 / +1,749.3 | 8.7 / 22.0 | 6,297,632 / 12,011 | 2,496,791 | **125.0×** / 103.8× / 133.5× |

### 4d. Defender Home Fleet = 50% — Average of 4 Sides (Average Player)

| KM | Stars / % | Loss % | Gross Loot (A / C / D) | Costs (Loss+Rep C / Fuel D) | NET / Raid (A / C / D) | Atk / Train (min) | NET / h (A+C / D) | Sust A+C / h | NET/h vs Passive (A+C / C / D) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 2.58 / 90.3% | 54.7% | 507 / 521 / 2.7 | 579 / 2 | +507 / **−57** / +0.7 | 6.6 / 0.7 | 4,113 / 6 | 4,113 | **10.3×** / **−2.6×** / — |
| 2 | 0.73 / 40.9% | 98.4% | 1,534 / 1,872 / 22.0 | 1,684 / 4 | +1,534 / +189 / +18.0 | 6.8 / 2.5 | 15,152 / 158 | 15,152 | **4.7×** / 1.0× / 13.2× |
| 3 | 2.83 / 96.5% | 41.6% | 24,048 / 23,248 / 46.2 | 5,003 / 10 | +24,048 / +18,244 / +36.2 | 8.0 / 2.8 | 315,729 / 271 | 315,729 | **40.5×** / 34.9× / 22.5× |
| 4 | 1.67 / 66.1% | 88.6% | 70,327 / 70,822 / 43.1 | 13,312 / 14 | +70,327 / +57,510 / +29.1 | 8.4 / 7.9 | 914,875 / 208 | 914,875 | **60.2×** / 54.2× / 13.9× |
| 5 | 2.25 / 78.4% | 85.9% | 205,579 / 195,274 / 66.1 | 25,820 / 20 | +205,579 / +169,454 / +46.1 | 8.3 / 12.6 | 2,714,672 / 334 | 1,790,456 | **97.0×** / 87.6× / 18.5× |
| 6 | 1.79 / 67.9% | 97.4% | 259,320 / 251,925 / 77.1 | 39,573 / 24 | +259,320 / +212,352 / +53.1 | 8.3 / 16.1 | 3,414,009 / 384 | 1,759,036 | **101.6×** / 91.5× / 21.4× |
| 7 | 1.88 / 68.0% | 98.9% | 430,126 / 400,413 / 635.7 | 67,222 / 30 | +430,126 / +333,192 / +605.7 | 8.4 / 21.8 | 5,424,589 / 4,304 | 2,099,840 | **129.2×** / 112.8× / 95.7× |
| 8 | 1.40 / 52.4% | 99.8% | 440,460 / 419,566 / 1,412.2 | 80,877 / 30 | +440,460 / +338,689 / +1,382.2 | 8.5 / 22.1 | 5,492,689 / 9,744 | 2,118,933 | **109.0×** / 94.8× / 108.3× |

---

## 5. Neutral Base Raids (`neutral.ts`, Seeds 1–4, Actual Galaxy Distances)

Neutral tiers sit at KM 3 (T1, median distance 1,626 u), KM 5 (T2, 2,615 u), and KM 7 (T3, 3,265 u), garrisoned at 35% hangar capacity with a 12 h rest after ≥1 star. Note: excess loot over attacker storage capacity is lost on landing (`homecoming.ts:51`); at KM 1–3, Neutral T1 loot exceeds attacker Crystal and/or Deuterium storage caps.

### 5a. Neutral Raids — Best Side (Decent Player)

| Atk KM → Tier (Def KM) | Dist (u) | Offered (A / C / D) | Stars / % | Loss % | Costs (C / Fuel D) | NET / Raid (A / C / D) | Atk Min | NET / h (A+C / D) | NET/h vs Passive (A+C / C / D) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| KM 1 → T1 (KM 3) | 1,626 | 100k / 100k / 1,000 | 0.00 / 30.8% | 93.8% | 794 / 4 | +2,475 / +20,774* / +244* | 9.8 | 141,638 / 1,484 | **354.1×** / 632.8× / — |
| KM 2 → T1 (KM 3) | 1,626 | 100k / 100k / 1,000 | 0.50 / 38.3% | 100% | 1,700 / 12 | +3,352 / +37,491* / +259* | 11.6 | 211,655 / 1,342 | **66.1×** / 121.4× / 111.9× |
| KM 3 → T1 (KM 3) | 1,626 | 100k / 100k / 1,000 | 3.00 / 100% | 9.7% | 3,045 / 28 | +100,000 / +96,956 / +972* | 13.1 | 898,816 / 4,436 | **115.2×** / 113.5× / 369.7× |
| KM 4 → T1 (KM 3) | 1,626 | 80k / 80k / 800 | 3.00 / 100% | 10.9% | 3,651 / 40 | +80,000 / +76,349 / +760* | 13.1 | 715,957 / 3,480 | **47.1×** / 46.0× / 232.0× |
| KM 5 → T2 (KM 5) | 2,615 | 100k / 100k / 1,000 | 3.00 / 100% | 57.4% | 19,771 / 102 | +100,000 / +80,229 / +898* | 18.4 | 586,408 / 2,922 | **20.9×** / 18.7× / 162.3× |
| KM 6 → T2 (KM 5) | 2,615 | 80k / 80k / 800 | 3.00 / 100% | 34.5% | 17,852 / 118 | +80,000 / +62,148 / +682 | 18.2 | 469,763 / 2,254 | **14.0×** / 12.2× / 125.2× |
| KM 7 → T3 (KM 7) | 3,265 | 180k / 180k / 1,000 | 2.25 / 89.3% | 96.4% | 65,140 / 192 | +163,669 / +78,424 / +808 | 22.6 | 643,767 / 2,149 | **15.3×** / 9.9× / 47.8× |
| KM 8 → T3 (KM 7) | 3,265 | 144k / 144k / 800 | 3.00 / 100% | 55.9% | 52,827 / 192 | +143,999 / +91,172 / +608 | 21.8 | 648,158 / 1,676 | **12.9×** / 10.0× / 18.6× |

*\*Exceeds attacker's full storage capacity on landing (KM 1 cap 2.5k/2.5k/100; KM 2 cap 8.5k/8.5k/200; KM 3 D cap 300; KM 4 D cap 450; KM 5 D cap 700).*

### 5b. Neutral Raids — Average of 4 Sides (Average Player)

| Atk KM → Tier (Def KM) | Stars / % | Loss % | Costs (C / Fuel D) | NET / Raid (A / C / D) | Atk Min | NET / h (A+C / D) | NET/h vs Passive (A+C / C / D) |
|---|---:|---:|---:|---:|---:|---:|---:|
| KM 1 → T1 (KM 3) | 0.00 / 18.4% | 96.9% | 797 / 4 | +720 / +6,747* / +58 | 9.3 | 47,980 / 372 | **120.0×** / 216.8× / — |
| KM 2 → T1 (KM 3) | 0.13 / 23.9% | 99.3% | 1,689 / 12 | +4,373 / +12,512* / +56 | 10.9 | 92,937 / 307 | **29.0×** / 43.0× / 25.6× |
| KM 3 → T1 (KM 3) | 3.00 / 100% | 10.1% | 2,872 / 28 | +100,000 / +97,129 / +972* | 13.2 | 897,700 / 4,426 | **115.1×** / 113.4× / 368.9× |
| KM 4 → T1 (KM 3) | 3.00 / 100% | 8.7% | 3,455 / 40 | +80,000 / +76,545 / +760* | 13.1 | 718,773 / 3,490 | **47.3×** / 46.2× / 232.6× |
| KM 5 → T2 (KM 5) | 2.75 / 92.6% | 68.9% | 21,982 / 102 | +96,095 / +78,018 / +898* | 18.8 | 555,119 / 2,863 | **19.8×** / 17.8× / 159.1× |
| KM 6 → T2 (KM 5) | 3.00 / 100% | 41.2% | 18,486 / 118 | +80,000 / +61,513 / +682 | 18.3 | 464,910 / 2,241 | **13.8×** / 12.0× / 124.5× |
| KM 7 → T3 (KM 7) | 1.94 / 70.9% | 98.2% | 66,687 / 192 | +136,647 / +71,493 / +596 | 22.3 | 560,159 / 1,603 | **13.3×** / 9.2× / 35.6× |
| KM 8 → T3 (KM 7) | 2.75 / 93.2% | 67.6% | 58,701 / 192 | +140,062 / +77,423 / +568 | 22.0 | 592,186 / 1,547 | **11.8×** / 8.4× / 17.2× |

---

## 6. Asteroid Mining (`MINING_DOCK`, Kazı Rıhtımı) vs Passive Income

Simulated against a dynamic Day 4+ asteroid field (60 active commanders, 42 non-isotope rocks active in the sky, fastest intercept per commander across 40 commander slots). Mining burns 0 fuel and yields 0 Deuterium in v2 (isotope-rich rocks require legacy `ISOTOPE_SPECTROMETRY`, which is absent in v2 bases).

| KM | Dock Lv | Craft | Derrick | Max Hold / Trip | Avg Yield / Trip (A / C / Total) | Avg Round Trip (min) | Continuous Mining / h (A+C) | Passive / h (A+C) | 1 Trip vs 1 h Passive | Continuous Mining vs Passive |
|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | 0 | 0 | No | 0 | 0 / 0 / 0 | — | 0 | 400 | 0.00% | 0.0% |
| 2 | 1 | 1 | No | 200 | 142 / 58 / 200 | 4.9 | 2,465 | 3,200 | **6.25%** | 77.0% |
| 3 | 2 | 2 | No | 400 | 284 / 116 / 400 | 4.9 | 4,929 | 7,800 | **5.13%** | 63.2% |
| 4 | 3 | 2 | Yes | 800 | 504 / 206 / 710 | 3.2 | 13,464 | 15,200 | **4.67%** | 88.6% |
| 5 | 4 | 3 | Yes | 1,200 | 604 / 256 / 860 | 3.2 | 16,308 | 28,000 | **3.07%** | 58.2% |
| 6 | 4 | 3 | Yes | 1,200 | 604 / 256 / 860 | 3.2 | 16,308 | 33,600 | **2.56%** | 48.5% |
| 7 | 4 | 3 | Yes | 1,200 | 604 / 256 / 860 | 3.2 | 16,308 | 42,000 | **2.05%** | 38.8% |
| 8 | 4 | 3 | Yes | 1,200 | 604 / 256 / 860 | 3.2 | 16,308 | 50,400 | **1.71%** | 32.4% |

---

## 7. Key Findings & Driving Constants

1. **Raids dwarf passive income by 15×–184× per hour, contradicting the "passive is main income" goal.**
   At KM 5–7, a single 8-minute PvP raid on a 0%-garrison neighbour nets **449k–1.06M A+C** (16–25 hours of passive income in one raid), or **3.52M–7.71M A+C/h** (**126×–184× passive**). Even against a 50% home fleet with an average 4-side drop, KM 5–8 raids yield **97×–129× passive/h** on attacker time (and **42×–64× passive/h** even when throttled by full Shipyard retrain time).
   *Driving constants:* `COC_LOOT_PER_KM` (`packages/rules/src/base2d/cocData.generated.ts:267`), `RESOURCE_PRODUCTION_LOOT_PERCENTAGE: 50` and `RESOURCE_PRODUCTION_LOOT_PERCENTAGE_DARK_ELIXIR: 75` (`packages/rules/src/base2d/cocData.generated.ts:287-288`), `lootTable` (`packages/rules/src/base2d/loot.ts:60-85`), `BASE_LAUNCH_MINUTES: 1.5` (`packages/rules/src/travel.ts:143`), `ALLOY_REFINERY`/`CRYSTAL_EXTRACTOR` `perHour` (`packages/rules/src/base2d/cocData.generated.ts:44-73`).

2. **Passive-only progression KM 1→8 takes 208 days (99 days for KM 7→8 alone), while 5 builders finish in 17.3 days.**
   Because CoC 18.350.7 compressed low-TH build timers while keeping multi-million resource costs, **every single KM 1–8 is passive-income-bottlenecked even with 1 builder dock (0 gems, 68.9 builder days total)**. At KM 8, upgrading everything takes **59.95M Alloy** (37.28M buildings + 22.68M walls) and **9.77M Crystal** — **99.1 passive days** in Alloy vs **7.5 builder days** with 5 docks (builders sit idle 92% of the time). Shifting all eligible L5+ walls to Crystal still leaves KM 7→8 at **63.0 passive days** and KM 1→8 at **139.0 days**.
   *Driving constants:* Building `cost`/`seconds` and `ENERGY_WALL` levels (`packages/rules/src/base2d/cocData.generated.ts:32-261`), Astera building Alloy costs (`packages/rules/src/base2d/asteraBuildings.ts:9-77`), `ALLOY_REFINERY`/`CRYSTAL_EXTRACTOR` `perHour` (`packages/rules/src/base2d/cocData.generated.ts:44-73`).

3. **Severe Alloy-to-Crystal sink imbalance (4.6:1 overall, 6.1:1 at KM 8) against 1:1 passive production.**
   KM 1→8 total upgrades demand **104.28M Alloy** vs **22.87M Crystal** (+ 6.25M Crystal for all Lab ship research = 29.12M Crystal total), yet Refineries and Extractors produce identical amounts per hour. Without spending Crystal on L5+ walls, a passive player overflows Crystal storages for months while waiting on Alloy.
   *Driving constants:* Defense/trap/wall/Astera-building `resource: "ALLOY"` (`packages/rules/src/base2d/cocData.generated.ts:162-260`, `packages/rules/src/base2d/asteraBuildings.ts:11,48,57,68,77`) vs symmetric `ALLOY_REFINERY` and `CRYSTAL_EXTRACTOR` (`packages/rules/src/base2d/cocData.generated.ts:44-73`).

4. **Army replacement cost is so small relative to loot that even a 99.8% army wipe is wildly profitable.**
   A full KM 8 army costs **80,920 Crystal** (3.2 hours of passive Crystal), yet a KM 8 PvP raid with 50% home fleet and **99.8% army losses** (1.40 stars, 52.4% destruction) still steals **440k Alloy + 420k Crystal + 1,412 Deuterium**, netting **+338,689 Crystal** (+4.2× army cost) and **+440,460 Alloy** per suicide run. Only KM 1 with 50% home fleet (avg4) goes slightly negative in Crystal (**−57 C/raid**, still +450 A+C net).
   *Driving constants:* `PLAN` training prices (`packages/rules/src/base2d/ships.ts:15-24`), `AUTO_MEND = 0.2` and `startRepair` (`packages/rules/src/base2d/army.ts:24,143-159`), `COC_LOOT_PER_KM` (`packages/rules/src/base2d/cocData.generated.ts:267`).

5. **Neutral T1 (KM 3) and T2 (KM 5) offer the exact same loot pool, creating a massive KM 1–4 windfall and a KM 6–8 collapse.**
   Because `COC_LOOT_PER_KM` fixes `storageCap: 200,000` and `deuteriumCap: 2,000` flat across KM 1–6, `neutralLoot` (50% of cap) gives **100k A / 100k C / 1,000 D** to both T1 and T2. At KM 3, one T1 raid pays **4× more A+C and 21× more D** than an equal-KM PvP neighbour (and overflows KM 3's 300 D storage by 3.2×); even a KM 1 starter suiciding 4 Swarms grabs 23k A+C + 244 D (mostly lost to KM 1's 2.5k/100 storage cap). Conversely, at KM 7–8, Neutral T3 is **3,265 u away** (22 min, **192 D fuel**) and offers only **144k–180k A/C** — yielding **10× less net/h** than a 507 u neighbour raid.
   *Driving constants:* `COC_LOOT_PER_KM` (`packages/rules/src/base2d/cocData.generated.ts:267`), `KM_BY_TIER` and `LOOT_SHARE = 0.5` (`packages/rules/src/base2d/neutral.ts:21-23,102-117`), `GALAXY.strata` (`packages/rules/src/constants.ts:2592-2601`), landing storage clamp (`apps/server/src/services/v2/homecoming.ts:46-55`).

6. **Deuterium economy jumps 44× between KM 6 and KM 8, while neighbour raid fuel is negligible (2–30 D).**
   At KM 2–6, passive Deuterium is tiny (**12–18 D/h**, storage cap **200–1,200 D**) and neighbour raids cost **4–24 D** while looting **41–97 D** (net +34–73 D). At KM 7–8, `DEUTERIUM_STORAGE` (17.5k→75k) unlocks CoC's 2,000–2,400 D loot cap, so a 30 D neighbour raid nets **606–2,161 D** (**96×–162× passive D/h**). Meanwhile, long-range Neutral T3 flights cost **192 D** (4.3 hours of KM 7 passive D, or 2.1 hours at KM 8).
   *Driving constants:* `CC_DEUTERIUM` and `EARLY_DRILL` (`packages/rules/src/base2d/asteraBuildings.ts:19-30`), `DEUTERIUM_DRILL`/`DEUTERIUM_STORAGE` (`packages/rules/src/base2d/cocData.generated.ts:74-82,109-116`), `FUEL.scale = 10_000` and `FUEL.perValue = 0.00495` (`packages/rules/src/constants.ts:2006,2068`), physical hull fuel-mass recipes (`packages/rules/src/hulls.ts:166-173`), `missionFuel` (`packages/rules/src/fuel.ts:88-110`).

7. **Asteroid mining (`MINING_DOCK`) is still on v1's scale (200–860 ore/trip) and becomes obsolete past KM 4.**
   Mining caps out at Dock L4 (KM 5: 3 Prospectors + Derrick = 1,200 max hold, averaging **860 ore/trip** because 70% of spawned rocks are L1–L2 with 400–800 ore). At KM 2–4, one trip is **4.7%–6.3%** of 1 hour of passive income (continuous micro every 3.2 min reaches 63%–89% of passive). By KM 8, one trip (**604 A + 256 C**) is **1.71%** of 1 hour of passive income and **0.11%** of one PvP raid, and mining produces **0 Deuterium** because v2 lacks legacy `ISOTOPE_SPECTROMETRY` research.
   *Driving constants:* `MINING_DOCK_LEVELS`, `DOCK_CRAFT = [0,1,2,2,3]`, `miningDockDerrick` (`packages/rules/src/base2d/asteraBuildings.ts:55-60`), `PROSPECTOR.hold = 200`, `speed = 891`, `returnSpeedFactor = 0.5` (`packages/rules/src/constants.ts:2116,2155,2164`), `SATELLITES.DERRICK = { hold: 2, speed: 1.5 }` (`packages/rules/src/constants.ts:928-933`), `GALAXY.asteroidOreByLevel = [0,400,800,1200,1600,2000]` (`packages/rules/src/constants.ts:2707`), `ASTEROID_DYNAMIC.levelWeights` (`packages/rules/src/constants.ts:3130`), `ISOTOPE_SPECTROMETRY` refusal (`apps/server/src/services/mining.ts:507-516`).

8. **KM 8 offense stalls on equal-KM bases (99% army wipe, 1.4–2.0 stars), making Shipyard retrain time the real raid throttle at KM 6–8.**
   With `GUN_TUNE = { hp: 0.85, dps: 0.75 }`, equal-KM attackers easily 3-star KM 1–6 empty bases (0%–51% losses), but at KM 7–8 `ARC_PYLON` + `THORN` + L8 walls + 50% garrison kill **95.5%–99.8%** of the standard mix (`1.40–2.00` stars at KM 8). From KM 6 onward, replacing dead ships (**15–22 min**) takes 2×–2.6× longer than the entire raid round-trip + battle (**8–9 min**), cutting sustainable raiding throughput by 50%–62% — though it still stays 42×–101× passive.
   *Driving constants:* `GUN_TUNE = { hp: 0.85, dps: 0.75 }` (`packages/rules/src/base2d/settle.ts:46`), `FLEET_HANGAR` housing staying flat at 200 across KM 7–8 (`packages/rules/src/base2d/cocData.generated.ts:137,264`), `ARC_PYLON` and `THORN` scaling (`packages/rules/src/base2d/cocData.generated.ts:215-235`), `PLAN` `seconds` (`packages/rules/src/base2d/ships.ts:15-24`).
