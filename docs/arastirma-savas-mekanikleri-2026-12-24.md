# Araştırma: gemi, parça ve kapsül için savaş mekanikleri (27 aday)

2026-12-24 gecesi bir araştırma ajanı yazdı; metin İngilizce ve olduğu gibi duruyor. Alıntılar sayfa özetleyen bir araçtan geçti: yayımlamadan önce kaynağından doğrula. Hiçbir öneri Astera'da ölçülmedi. Yapılanlar: Ricochet, Run-up, Damage Tether, Reactive Plates, Avenger, Reflector (Ayna), Sweep (Kolos). Kalanlar ileride fikir havuzudur. Kardeş rapor: `arastirma-oyuncu-motivasyonu-2026-12-24.md`. Kullanıldığı plan: `orta-son-oyun-savas-plani-2026-12-24.md`.

## Araştırmaya verilen soru

> You are researching combat mechanics for a live mobile space strategy game. Research only: do not touch any repository, do not write files, return a report as your final message. Do not name our game or its owner in any web request.
>
> THE GAME (what a mechanic must fit):
> - Clash-of-Clans-like base building. A raid has two phases in one continuous battle: first the attacker's fleet meets the defender's home fleet on an open 2D field (48x64 tiles, max 180 s), then the survivors siege the base (42x42 tiles, turrets, traps, buildings).
> - The player places ships by finger before/while the battle runs, may drop up to 3 kinds of "capsules" (spells) and give a few group orders. Otherwise ships fight by their own AI. 5-20 ships per side, phone screen 350 px wide.
> - 13 ships today: Swarm (cheap mass), Bulwark (taunting melee tank with cleave), Interceptor, Hunter (anti-light, shoots down missiles), Lancer (piercing beam), Sniper, Shield (frontal barrier), Bomber (lobbed area shells), Assassin (stealth, first strike), Repair, Shredder (strips flat armour), Guardian (team dome that stops shots from outside), EMP (jams). Armour is flat damage reduction.
> - 4 ship parts today, up to 3 slots, chosen per ship type: Power Core (+damage), Reinforced Hull (+HP), Fracture Amplifier, Death Shrapnel (explodes on death).
> - Hard design rule: NO hidden multipliers. Every rock/paper/scissors advantage must come from a physical, visible thing on screen (range, shape, facing, timing, position, number of targets).
>
> WHAT THE OWNER WANTS: new mid-game and end-game ships, ship parts and battle mechanics that open NEW tactics, not bigger numbers. Example they gave: a part or ship whose shots bounce to neighbouring ships. They asked us to take inspiration from card games too.
>
> RESEARCH, with real sources (search the web; use WebSearch and WebFetch; load them with ToolSearch if deferred):
> 1. Auto-battlers and squad tactics: Teamfight Tactics, Mechabellum, Hearthstone Battlegrounds, Super Auto Pets, Backpack Battles, The Bazaar, Legion TD 2, Clash Royale, Clash of Clans late-game troops/heroes/equipment, Boom Beach. Which units, items or techs created the most new tactics and counter-play, and why? Mechabellum's unit techs deserve depth: same unit, different job through a tech.
> 2. Fleet games: Starsector (ship systems, hull mods, flux), Gratuitous Space Battles, FTL, Homeworld, EVE, Cosmoteer, Nebulous Fleet Command. Which modules create decisions?
> 3. Card games: Slay the Spire, Hearthstone, MTG, Marvel Snap, Monster Train. Which mechanics (deathrattle, thorns, overkill, chain, copy, sacrifice, delayed effects, position/adjacency, marks, charge-up, conversion of damage to resource, "the Nth hit") translate to ships that fight in real time on a 2D plane?
> 4. Counter design: documented developer statements on hard vs soft counters, on what players hate (long stuns, invisible effects, untouchable units, snowball, unreadable chaos) and on how many simultaneous effects players can read.
>
> REPORT FORMAT (max ~1800 words, dense):
> A. 25-30 candidate mechanics. For each: name; source game; what it does in our terms; what is SEEN on screen; what it beats; what beats it (physical counter); the new tactical decision it creates; main risk (readability, performance, degenerate stacking).
> B. The 8 you judge best for us, ranked, one sentence of why each.
> C. Mechanics to avoid, with the evidence.
> D. Developer-documented rules of counter design, each with URL.
> Mark each claim as sourced (with URL) or your own inference. Never invent a source or a number.

## Rapor (değiştirilmedi)

**Strongest pattern:** The best techs change who gets hit, from where, or when, and they charge a visible price. In Mechabellum, one tech turns a single-beam sniper into a five-ray crowd weapon.

**How to read this**
- A link proves the source mechanic only. Translation, counters, decisions and risks in A, and all of B, are my inference.
- † = seen only as a search excerpt, page not opened.
- Quotes came through a text-extraction tool. Recheck before publishing them.
- (P) part, (S) ship, (C) capsule, (O) order.

## A. Candidate mechanics

**Shot geometry**

1. **Ricochet (P)**: [Mechabellum Raiden](https://mbwiki.dreamhaven.com/units/air/raiden), [CoC Ricochet Cannon†](https://theriagames.com/clash-of-clans/guides/home-village-ricochet-cannon). Shot hops to a nearby enemy, never the same one twice, and costs range. Seen: arc from hull to hull. Beats: clumps. Loses to: spacing, lone tank in front. Decision: pack under the dome or spread. Risk: clutter; cap at 2 hops.
2. **Split Beam (P)**: [Melting Point](https://mbwiki.dreamhaven.com/units/ground/melting-point), 5 rays at 17% each, less range. Seen: one thick beam or five thin. Beats: medium groups. Loses to: flat armour, one big hull. Decision: boss killer or crowd killer. Risk: low.
3. **Prism Relay (S)**: [Cosmoteer](https://cosmoteer.wiki.gg/wiki/Ion_Beam_Prism). Allied beams enter, merge with falloff, and leave at a new angle. Seen: bent beam. Beats: frontal Shield. Loses to: killing the fragile prism. Decision: firing angles. Risk: AI aiming, small-screen precision.
4. **Sweep Cutter (S)**: [Abyss](https://mbwiki.dreamhaven.com/units/air/abyss/). Slow laser sweep; long hulls take more hits. Beats: big ships, buildings. Loses to: cheap ships, since one Crawler can absorb the whole beam. Decision: clear escorts first. Risk: overdraw.
5. **Dividing Strike (C)**: [Clash Royale Void†](https://royaleapi.com/blog/void-2024-may). Fixed energy shared by everything in the ring. Seen: one thick bolt or many thin. Beats: lone giants. Loses to: escorts as lightning rods. Decision: isolate the target first. Risk: must show the split.
6. **Salvo Rack (P)**: [Phantom Ray Burst Mode](https://mbwiki.dreamhaven.com/units/air/phantom-ray), 10 missiles, +150% reload. Seen: one wave, then empty racks. Beats: Hunter interception. Loses to: decoys, a rush during reload. Decision: trickle or wave. Risk: projectile count.

**Position and movement**

7. **Siege Anchor (P)**: [Scorpion](https://mbwiki.dreamhaven.com/units/ground/scorpion), +100 m range, blind inside 75 m. Seen: struts deploy, dead-zone ring. Beats: turrets, static lines. Loses to: Interceptor or Assassin inside the ring. Decision: where to root, who guards. Risk: outranging every turret.
8. **Run-up Drive (P)**: [Steel Ball Kinetic Charge](https://mbwiki.dreamhaven.com/units/ground/steel-ball/). Distance flown charges the first hit. Seen: lengthening trail. Beats: parked back line. Loses to: early Bulwark block. Decision: deploy far or near. Risk: map edge always best; cap it.
9. **Phase Dive (S)**: [Sandworm](https://mbwiki.dreamhaven.com/units/ground/sandworm/). Travels under the front; cheap units force it up. Seen: moving shadow. Beats: Sniper, Bomber. Loses to: Swarm pickets. Decision: clear a lane first. Risk: feels untouchable without the shadow.
10. **Push Shell (P)**: [Into the Breach†](https://gamedeveloper.com/game-platforms/road-to-the-igf-subset-games-i-into-the-breach-i-), where pushing often matters more than damage. Knocks ships out of domes or into traps. Beats: formations. Loses to: heavy hulls. Decision: aim for displacement. Risk: endless shoving.
11. **Interdiction Field (S/C)**: [EVE bubble†](https://wiki.eveuniversity.org/Interdictor), affects friend and foe. No dash, dive or cloak inside. Seen: fixed sphere. Beats: Assassin, Interceptor. Loses to: long range, detours. Decision: deny a lane to both sides. Risk: must block boosts, not freeze ships.
12. **Dust Screen (C)**: [Sandstorm halves range](https://mbwiki.dreamhaven.com/units/ground/sandworm/); [Boom Beach smoke†](https://www.supercheats.com/boom-beach/walkthrough/smoke-screen) blocks targeting both ways. Beats: Sniper, turrets. Loses to: melee, blind shells, mines. Decision: which stretch to cross. Risk: hides ships; keep outlines.
13. **Break-and-Attack (O)**: [Gratuitous Space Battles player proposal†](https://forums.positech.co.uk/t/order-idea-break-and-attack/4495). Escorts hold formation until enemies cross a drawn ring. Beats: early bait. Loses to: outranging the ring. Decision: trigger distance. Risk: low.

**Links and defence**

14. **Damage Tether (P)**: [Steel Ball](https://mbwiki.dreamhaven.com/units/ground/steel-ball/). Cabled ships split damage evenly. Beats: focus fire. Loses to: Ricochet, area shells, pushes that snap cables. Decision: tight formation or safety. Risk: immortal blob with Repair; cap at 3.
15. **Merged Volley (P)**: [Vortex Grid Integration](https://mbwiki.dreamhaven.com/units/ground/vortex/) uses a percentage bonus. Instead, let linked ships fire one combined shell. Beats: flat armour. Loses to: killing the middle ship, Swarm. Decision: line placement. Risk: pure stacking; cap at 3.
16. **Reactive Plates (P)**: [Typhoon](https://mbwiki.dreamhaven.com/units/ground/typhoon/), 80% reduction, 5 times. Seen: plates fly off. Beats: Sniper, Assassin opener. Loses to: rapid weak hits. Decision: who shoots first. Risk: low; opposite of flat armour.
17. **Reflector (S)**: [Clash Royale Monk](https://supercell.com/en/games/clashroyale/blog/release-notes/new-update-october-2022). Returns projectiles briefly. Seen: mirror panels open. Beats: missiles, shells. Loses to: beams, melee, bait shots. Decision: when to hold fire. Risk: endless loops; one bounce only.
18. **Shock Hull (P)**: [Void Eye](https://mbwiki.dreamhaven.com/units/ground/void-eye/). Whoever touches it gets briefly jammed. Seen: contact spark. Beats: Swarm, melee. Loses to: ranged fire. Decision: which hull to offer as bait. Risk: stun-lock.
19. **Heat Shield (Shield rework)**: [Starsector](https://starsector.wiki.gg/wiki/Damage). Absorbed damage heats the shield; overload disables the ship. Seen: hot plates, open vents. Beats: scattered fire. Loses to: focused burst, then a strike. Decision: when to lower it. Risk: another meter.
20. **Decoy (P)**: [Vortex Twin](https://mbwiki.dreamhaven.com/units/ground/vortex/), 1 HP copy. Beats: Sniper, homing missiles. Loses to: splash, Ricochet. Decision: which way to bait. Risk: must look visibly fake.

**Death and sacrifice (card-game family)**

21. **Wreck Detonation (P)**: [Typhoon](https://mbwiki.dreamhaven.com/units/ground/typhoon/), [Slay the Spire Corpse Explosion†](https://slaythespire.wiki.gg/wiki/Corpse_Explosion). Ships it kills explode. Beats: Swarm around a tank. Loses to: spacing. Decision: kill the weakest ship in the middle. Risk: board wipe; no secondary chains.
22. **Wreck Harvester (S)**: [Crawler Replicate†](https://wikiwiki.jp/mechabellum/TEC). Tug turns wrecks into drones. Beats: Swarm fleets. Loses to: destroyed wrecks, sniping the tug. Decision: win small trades before the siege. Risk: snowball; hard cap.
23. **Plasma Spill (P)**: [Crawler acid](https://gameplay.tips/guides/mechabellum-guide-to-unit-and-mechanism-details.html), hurts both sides. Death leaves a pool. Beats: melee, chokepoints. Loses to: killing it early, detours. Decision: where to die. Risk: transparent overdraw; cap pools.
24. **Fuel Slick (S + any fire)**: [Phantom Ray](https://mbwiki.dreamhaven.com/units/air/phantom-ray). Slows, and burns when ignited. Beats: rushes. Loses to: early ignition by a decoy. Decision: hold fire for the combo. Risk: colour confusion.
25. **Reborn Core (P)**: [Clash Royale Phoenix egg](https://supercell.com/en/games/clashroyale/blog/release-notes/new-update-october-2022). Ejects a core; if it survives, the ship returns once. Beats: alpha strikes. Loses to: shooting the core, splash. Decision: finish it or push on. Risk: longer fights.
26. **Avenger Pips (P)**: [Hearthstone Avenge](https://news.blizzard.com/en-us/article/23714527/battlegrounds-revamp-coming-tomorrow). After X friendly deaths, fires one big shot. Seen: hull pips fill. Beats: Swarm-clearers. Loses to: ignoring the Swarm, sniping the holder. Decision: sacrifice order. Risk: hidden knowledge.
27. **Hijacker (S)**: [Mechabellum Hacker](https://gameplay.tips/guides/mechabellum-guide-to-unit-and-mechanism-details.html). Fills a control bar, then the target switches sides. Seen: cable. Beats: one expensive ship. Loses to: cheap screens, cutting the cable. Decision: guard your giant. Risk: worst feel-bad here; return the ship if the Hijacker dies.

## B. Best 8 for you

1. **Ricochet**: the owner's own idea, and it turns every dome or repair huddle into a gamble.
2. **Split Beam**: same Lancer, new job, and existing flat armour already counters it.
3. **Dividing Strike**: punishes the lone giant, so it pulls against Ricochet's "spread out".
4. **Siege Anchor**: joins both phases, because an anchored ship needs guards in the field.
5. **Phase Dive**: gives cheap Swarm a real late-game job as pickets.
6. **Damage Tether**: a strong formation with three visible ways to break it.
7. **Reflector**: rewards baiting, and beams and melee already answer it.
8. **Wreck Detonation**: makes target order matter; cheap if secondary chains are banned.

Together they form one readable axis: packing helps against 3 and enables 6, spreading helps against 1 and 8.

## C. Avoid

- **Long or early single-target stuns.** Riot: they "end up feeling like dice rolls", though disables are "healthy" for pace ([TFT](https://teamfighttactics.leagueoflegends.com/en-au/news/dev/dev-tft-rise-of-the-elements-learnings/)). Loss of control drew a "visceral" reaction ([Set 1†](https://nexus.leagueoflegends.com/en-us/2019/10/dev-tft-set-1-learnings/), page now redirects).
- **Instant back-line deletion.** Losing the main carry in 5 seconds "is never fun", yet back-line access creates good positioning ([TFT](https://teamfighttactics.leagueoflegends.com/en-au/news/dev/dev-teamfight-tactics-monsters-attack-learnings/)). Give Phase Dive a warning.
- **Recurring self-healing.** Supercell called it "frustrating to play against" and doubts it has a healthy place ([Aug 2026](https://supercell.com/en/games/clashroyale/blog/news/august-balance-changes-26/)).
- **Cooldown abilities.** The same post says cooldowns don't justify their complexity; most become single-use.
- **Summon floods and invisible power.** Boards became "almost impossible to track" ([TFT](https://teamfighttactics.leagueoflegends.com/en-au/news/dev/dev-tft-rise-of-the-elements-learnings/)); see also [Galaxies](https://teamfighttactics.leagueoflegends.com/en-gb/news/dev/dev-teamfight-tactics-galaxies-learnings/).
- **Strong knockback.** Evolved Mega Knight was "too oppressive" on defence ([June 2026](https://supercell.com/en/games/clashroyale/blog/release-notes/june-balance-changes-2026)); its heavy-troop push was cut.
- **Unlimited instant kills.** Battlegrounds replaced Poisonous with a first-hit-only version ([26.2](https://hearthstone.blizzard.com/en-us/news/23935322/26-2-patch-notes)). No reason was given.
- **Trap-immune ships.** Supercell made Ruin Knights light enough for Spring Traps ([Oct 2026](https://supercell.com/en/games/clashofclans/blog/news/balance-changes-incoming-october-2026/)).
- **Percentage auras and max-HP damage** ([Wraith beam](https://mbwiki.dreamhaven.com/units/air/wraith), [Monolith†](https://supercell.com/en/games/clashofclans/blog/release-notes/full-release-notes-2)). They break your no-hidden-multiplier rule (inference).

## D. Documented rules

1. **Prefer soft counters.** "Soft counters are good, hard counters are not so good" ([Riot TFT](https://teamfighttactics.leagueoflegends.com/en-au/news/dev/dev-tft-rise-of-the-elements-learnings/)).
2. **A weakness is "a moderate disadvantage, not a complete counter."** High-impact moments need tactical counterplay ([Riot](https://www.leagueoflegends.com/en-us/news/dev/quick-gameplay-thoughts-may-14/)).
3. **Dissent:** without hard counters, fights shrink to total HP and damage. They feel worst in small early fights, so go soft early and harder late ([essay](https://www.gamedeveloper.com/design/in-defense-of-hard-counters-in-real-time-strategy-games)).
4. **Reduce interaction, never remove it.** Magic added ward because removal only needed to be "less effective" ([Wizards](https://magic.wizards.com/en/news/card-preview/introducing-ward-2021-03-25)).
5. **Attention must match importance;** noise adds up quickly ([Riot](https://www.leagueoflegends.com/en-us/news/dev/clarity-in-league/)).
6. **Cut what can't be shown.** "Sacrifice cool ideas for the sake of clarity every time" ([Subset Games](https://gamedeveloper.com/design/-i-into-the-breach-i-dev-on-ui-design-sacrifice-cool-ideas-for-the-sake-of-clarity-every-time-)).
7. **Watching should replace the tooltip** ([Riot TFT](https://teamfighttactics.leagueoflegends.com/en-gb/news/dev/dev-teamfight-tactics-remix-rumble-learnings)).
8. **The victim's frustration must not exceed the user's fun;** avoid mechanics that work only if the victim understands them ([Zileas list](https://lawofgamedesign.com/2014/02/20/zileas-list-of-game-design-anti-fun-patterns/)).
9. **Buff unpopular techs, trim dominant ones** to keep builds diverse ([Mechabellum 2.1](https://patchbot.io/games/mechabellum/articles/2230-update-21), [2.2](https://patchbot.io/games/mechabellum/articles/2757-update-22-season-10-snowfall-festival)).

**How many effects can players read?** I found no studio figure. Lab studies usually find about 4 tracked objects, up to 8 when slow and 1 when very fast ([Alvarez & Franconeri](https://visualcognition.psych.northwestern.edu/publications/AlvarezTracking2007.pdf)†). My inference: at most 3–4 loud effects at once, and one signature effect per ship.

## Gaps

- Mechabellum's lead developer covers "Counters without tags; armor experiments and why they failed" at 37:16 and tech trade-offs at 41:27 ([podcast](https://tyrollerjonas.podbean.com/e/making-a-competitive-strategy-game-survive)). I found no transcript. It is the most relevant source for your rule, so someone should listen.
- Starsector's developer blog and the Nebulous wiki blocked access.
- I found no usable design statements for FTL's combat systems, The Bazaar or Backpack Battles.
- Homeworld got only one combined search, with nothing usable. Legion TD 2 was not searched.
- None of this is tested in your game. Every ranking needs a playtest.
