# Araştırma: oyuncular neden kalır, neden bırakır

2026-12-24 gecesi bir araştırma ajanı yazdı; metin İngilizce ve olduğu gibi duruyor. [S] kaynaklı, [I] çıkarım demektir. Alıntılar sayfa özetleyen bir araçtan geçti: yayımlamadan önce kaynağından doğrula. Hiçbir öneri Astera'da ölçülmedi. Kardeş rapor: `arastirma-savas-mekanikleri-2026-12-24.md`. Kullanıldığı plan: `orta-son-oyun-savas-plani-2026-12-24.md`.

## Araştırmaya verilen soru

> You are researching player motivation for a live mobile space strategy game (Clash-of-Clans-like base building, asynchronous raids, a fleet you compose and equip, automatic ship AI with a few player interventions). Research only: do not touch any repository, do not write files, return a report as your final message. Do not name our game or its owner in any web request.
>
> QUESTION: the mid-game and end-game are thin. We are adding new ships, ship parts, battle mechanics and possibly defence buildings (no new mode, no new economy loop this time). What makes such content fun, deep and worth coming back for, and what makes players quit?
>
> RESEARCH with real sources (WebSearch and WebFetch; load them with ToolSearch if deferred). Prefer developer talks and posts (GDC, Supercell blog, Riot dev blogs, Mark Rosewater), academic work (self-determination theory in games, Quantic Foundry motivation data), and large player discussions (Reddit, Steam reviews) over listicles:
> 1. What do players of Clash of Clans, Clash Royale, Boom Beach, Mechabellum, Teamfight Tactics, Rise of Kingdoms and Last War say they love and hate about mid-game and end-game? Look for the "wall": where they stop and why (upgrade times, no new toys, meta stale, unfair matchups, losing units).
> 2. Which content updates brought players back or drove them away (for example CoC hero equipment, CoC troop/defence additions at Town Hall 12-17, Clash Royale evolutions, Mechabellum unit techs/specialists), and why?
> 3. Depth without complexity: documented design advice on giving few pieces many combinations; on pacing unlocks so that each one changes how you play; on side-grades vs power creep.
> 4. Losing in an asynchronous raid game: what makes a loss feel fair and instructive instead of making people quit? What makes defence interesting while offline?
> 5. Readability on phones: how many units/effects can be read at once, what makes an automatic battle fun to WATCH.
>
> REPORT FORMAT (max ~1500 words, dense):
> A. 12-15 findings, each: the finding, the evidence with URL, what it means for new ships/parts/defences in our game.
> B. A checklist of at most 12 yes/no tests that every new ship or part must pass before it ships.
> C. A recommended unlock cadence (how often a new toy, and of what kind) from the evidence, clearly marking what is inference.
> D. Top 5 mistakes to avoid.
> Mark each claim as sourced (with URL) or your own inference. Never invent a source, quote or number.

## Rapor (değiştirilmedi)

**Core answer:** new pieces bring players back when they change a decision, work on day one, and have a clear route to get them. Players quit over content they can see but not use, power gaps that look bought, and losses they cannot explain.

**Labels:** [S] = sourced. [I] = my inference.

**Limits**
- Reddit is blocked for my tools, so player voice comes from App Store and Steam reviews.
- Most pages were read through a summarising fetch tool. Recheck quotes before publishing them.
- "Excerpt" means I saw only the search excerpt, not the page.

## A. Findings

**1. The wall is waiting for small number gains.**
- [S] A ten-year Clash of Clans (CoC) player quit twice: "19 - 21 days for just one upgrade, and I have over 100 of them" ([App Store feed](https://itunes.apple.com/us/rss/customerreviews/page=1/id=529479190/sortby=mosthelpful/json)).
- [S] In Clash Royale, progress to the cap "slowed to a crawl" and players at the last step got bored ([GDC report](https://mobilegamer.biz/supercell-explains-clash-royales-big-comeback/)).
- [I] A new ship must show its special behaviour at level 1.

**2. Bought power is the loudest complaint.**
- [S, my crude keyword count] Share of 1–3★ US App Store reviews mentioning money or pay-to-win: Rise of Kingdoms 65%, Clash Royale 54%, Last War 47%, CoC 29%, Boom Beach 20%. Clash Royale also had 32% on matchmaking or unfairness. Samples are self-selected.
- [I] No new ship or part may be paid-only or paid-first.

**3. New behaviour on owned pieces beats more new pieces.**
- [S] New cards caused "confusion and churn". Evolutions refreshed cards players already used, and an easier-to-get one improved returning-player retention ([same GDC report](https://mobilegamer.biz/supercell-explains-clash-royales-big-comeback/)).
- [I] Make parts the main content line and new hulls the rarer event.

**4. The same studio failed when access looked bad.**
- [S] Level 16 plus Heroes (November 2025) playtested well, then drew a backlash. Players "will assume the worst" about how hard items are to get. Supercell later promised no more card levels ([talk report](https://mobilegamer.biz/how-did-we-misjudge-this-so-badly-what-supercell-learned-from-its-fierce-clash-royale-community/), [second report](https://pocketgamer.biz/we-killed-clash-royale-what-supercell-learned-from-failed-updates/)).
- [I] Show the unlock route and price on reveal day. Never bundle a toy with a higher level cap.

**5. Equipment slots add choice; upgrade cost kills it.**
- [S] CoC split fixed hero abilities into swappable equipment, [two per hero](https://supercell.com/en/games/clashofclans/blog/news/introducing-hero-equipment).
- [S] Supercell now admits Epic upgrades "felt demanding" and wants new equipment at "a useful level" sooner ([Nov 2026](https://supercell.com/en/games/clashofclans/blog/news/an-all-new-equipment-rarity-is-coming-to-clash-of-clans-2/)).
- [S, excerpt] Nearly 40% of players owned no Epic in February 2026 ([egw.news](https://egw.news/gaming/news/35590/supercell-responds-to-hero-journey-backlash-in-cla-ytG_Ja3JV)).
- [I] Use few slots, and make each part useful within days.

**6. Cheap experiments create variety.**
- [S] After training costs were removed, players made "more varied attack strategies" ([Supercell](https://supercell.com/en/games/clashofclans/blog/news/troop-training-the-wait-is-over/)).
- [S] A Boom Beach veteran objects to waiting 30 minutes "only to lose your army again" ([feed](https://itunes.apple.com/us/rss/customerreviews/page=1/id=672150402/sortby=mostrecent/json)).
- [I] Make part swaps free and instant, and offer a no-loss trial for each new ship.

**7. Transform, do not strengthen.**
- [S] Riot disliked augments that only "make the champion even better". Those that "completely change how you play a champion" worked ([TFT learnings](https://teamfighttactics.leagueoflegends.com/en-au/news/dev/dev-teamfight-tactics-monsters-attack-learnings/)).
- [S] CoC's stated values ask for a distinct role per unit and depth from "simple and small sets of meaningful actions" ([2017](https://supercell.com/en/games/clashofclans/blog/news/fpo-clash-of-clans-design-values/)).
- [I] Every part needs a gain and a visible cost.

**8. Flexible pieces multiply combinations, until they are always picked.**
- [S] TFT units that fit any composition were "incredibly engaging" ([same post](https://teamfighttactics.leagueoflegends.com/en-au/news/dev/dev-teamfight-tactics-monsters-attack-learnings/)). One was "too powerful and flexible to pass up" ([next set](https://teamfighttactics.leagueoflegends.com/en-au/news/dev/dev-tft-runeterra-reforged-learnings)).
- [I] Track pick rate as well as win rate.

**9. Hide depth in timing and consequences.**
- [S] Rosewater: a piece needs obvious surface value. Beginners do not see strategic complexity, so it costs them little ([lenticular design](https://magic.wizards.com/en/news/making-magic/lenticular-design-2014-03-31)).
- [S] Riot says TFT is near its complexity ceiling, and calls complexity perhaps the largest factor in its balance ([TFT](https://teamfighttactics.leagueoflegends.com/en-au/news/dev/dev-tft-runeterra-reforged-learnings)).
- [S, excerpt] Average interest in strategy fell from the 50th to the 33rd percentile between 2015 and 2024, across 1.57M gamers ([Quantic Foundry](https://quanticfoundry.com/?p=57581)).
- [I] One sentence per part. Let combinations come from order and position.

**10. Veterans leave when one answer solves everything.**
- [S] Mechabellum, 538 hours: "It feels like solving a specific math problem now". Others blame cheap-unit spam and randomness ([Steam](https://steamcommunity.com/app/669330/negativereviews/?browsefilter=toprated&filterLanguage=english)).
- [S] CoC's old Builder Base rewarded one army used against every base ([interview](https://gamedeveloper.com/mobile/taking-risks-in-a-live-service-game-with-i-clash-of-clans-i-builder-base-2-0)).
- [I] New defences should break the most-used fleet and leave two or more other answers.

**11. Defence is interesting when it is a choice.**
- [S] CoC's Crafted Defenses target top-level players: three options, one active, three upgrade modules each ([Supercell](https://supercell.com/en/games/clashofclans/blog/release-notes/welcome-to-lets-get-crafty-update)). Players then asked for "something permanent for their temporary content" ([Supercell](https://supercell.com/en/games/clashofclans/blog/news/upcoming-changes-to-crafted-defenses)).
- [S] The Revenge Tower grows stronger as buildings fall ([Town Hall 18](https://supercell.com/en/games/clashofclans/blog/release-notes/town-hall-18-crash-lands-update/)).
- [I] Add few, large, swappable defences that create a replay moment.

**12. A loss is accepted when it is "my mistake".**
- [S] Players who said "I made a mistake" rated a game 4.9. Those who said "too hard" rated it 3.9 (n=85, author calls it suggestive) ([Juul](https://jesperjuul.net/text/fearoffailing/)).
- [S] Riot dropped trait-based backline access for a set because "you couldn't really do anything about it" ([TFT](https://teamfighttactics.leagueoflegends.com/en-au/news/dev/dev-tft-runeterra-reforged-learnings)).
- [I] Every new threat must be visible before launch and have an answer.

**13. The last result matters.**
- [S] In an EA PvP game, 7-day churn was 5.1% after three losses and 4.9% after win-win-loss. It was 2.6–2.7% after sequences such as loss-loss-win ([paper, Table 1](https://arxiv.org/pdf/1702.06820)). This is correlation, from a different genre.
- [S] CoC gives raid victims 12 hours for revenge on a copy of the raider's base holding at least what was taken. The raider is not hit again ([Supercell](https://supercell.com/en/games/clashofclans/blog/release-notes/get-ready-for-ranked-update)).
- [I] Offer an honest, winnable next fight. Never rig outcomes.

**14. Automatic fleet battles fail at "what do I change?"**
- [S] The Gratuitous Space Battles developer says his stats did not help players adjust the next deployment. His new game overlays the last failed fleet, with squadron stats, on the setup map ([2026](https://www.positech.co.uk/cliffsblog/2026/04/16/ridiculous-stats-battles/)).
- [I] This is the closest match to our game. Copy it for attack and defence.

**15. Watchability means few objects and sharp peaks.**
- [S] People track about four moving objects, ranging from one to eight with speed and spacing ([review](https://pmc.ncbi.nlm.nih.gov/articles/PMC2927139/)).
- [S] TFT summons made boards "almost impossible to track" ([TFT](https://teamfighttactics.leagueoflegends.com/en-us/news/dev/dev-tft-rise-of-the-elements-learnings)).
- [S] League: attention "should match its level of importance" ([Riot](https://www.leagueoflegends.com/en-us/news/dev/clarity-in-league/)).
- [S] "Random highs are better as sharp, singular moments" ([TFT](https://teamfighttactics.leagueoflegends.com/en-gb/news/dev/dev-tft-into-the-arcane-learnings)).
- [I] Make the squad, not the ship, the readable unit. Aim for about four groups per side and one loud effect at a time. No source gives a phone-specific number.

## B. Ship checklist [I, built from A]

Every answer must be yes.
1. Does it change what the player builds, targets or times?
2. Can its job be said in one short sentence?
3. Does it show that job at level 1?
4. Does it have a real, visible cost or weakness?
5. Do at least two existing pieces answer it?
6. Does it create at least two new combinations with owned pieces?
7. Is an older ship or part still the better pick somewhere?
8. Can players try it without permanent loss?
9. Are the unlock route and time shown on reveal, with no paid-only path?
10. Can a phone viewer recognise it by silhouette and one signature effect?
11. Does the battle report name it when it decided the result?
12. Does it avoid raising the level cap or stretching upgrade time?

## C. Unlock cadence

**Evidence [S]**
- CoC's lead compares updates to "playing Santa Claus four times a year" ([interview](https://www.gamedeveloper.com/game-platforms/looking-back-on-10-years-of-clash-of-clans)).
- Clash Royale moved Evolutions to monthly, then several per month ([GDC report](https://mobilegamer.biz/supercell-explains-clash-royales-big-comeback/)).
- TFT runs three sets a year. Adding a couple of champions at a time "wasn't enough to get players excited" ([Riot](https://teamfighttactics.leagueoflegends.com/en-gb/news/dev/talking-tactics-reflecting-on-the-end-of-mid-sets/)).
- Crafted Defense phases were planned at about 3 months but ran 4–5. Players called upgrade costs "ridiculous for temp content" ([fan site](https://cocbasedrop.com/blog/crafted-defenses-coc-every-phase-so-far-2026)).

**Recommendation [I]**

| Rhythm | Content |
|---|---|
| Every quarter | One themed drop: 1 ship or 1 defence, 3–4 parts that interact with it, and a balance pass |
| Every month | 1 behaviour-changing part for a ship most players own, usable the same day |
| Every base tier | At least one unlock that changes a decision, never numbers only |
| Mid-game player | Something new to try every 1–2 weeks of normal play |
| Top tier | A choose-one defence slot, refreshed every 4–5 months, leaving a permanent reward |

The 1–2 week figure is a guess. I found no source measuring ideal time between unlocks, so check it against your own drop-off by tier. Release a ship and its counter together.

## D. Top 5 mistakes

1. **Raising the cap and calling it content** (findings 1, 4).
2. **Shipping a good toy behind an unclear or expensive path** (4, 5). Positive playtests did not protect Clash Royale.
3. **Stat upgrades disguised as parts, or one part that fits every fleet** (7, 8).
4. **Threats the player cannot foresee or answer, followed by a report full of numbers and no next step** (12, 14).
5. **More units, summons and effects as "spectacle"** (15). One Mechabellum veteran called added buildings "unnecessary noise on the battlefield" ([Steam](https://steamcommunity.com/app/669330/negativereviews/?browsefilter=toprated&filterLanguage=english)).

**If only three things are done [I]:** behaviour-changing parts for owned ships, one choose-one defence slot, and a "last fleet" overlay after every loss.
