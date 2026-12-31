# Game Design

How the game works, system by system. Every system is listed with **the decision it
creates** — a system that creates no decision does not belong here.

Formulas and constants: `balance.md`. Why each choice was made: `decisions.md`. Unfamiliar
terms: `glossary.md`.

> Everything below is built and playable except **asteroid impacts** and the D148 Fleet V2 catalog,
> which is owner-approved implementation work for the next season boundary. Season freeze,
> personal records, the five-minute afterglow and atomic successor rollover are live. Research
> access, isotope asteroids and contested Deuterium already use the same ruleset as the rest of the
> galaxy; Fleet V2 preserves those systems while replacing the ordinary space hulls. Public galaxy
> events and the first Asteroid Shower are implemented for newly created ruleset-v4 seasons.

## Telescope, Radar and Probe — owner definition, 2026-11-07

Telescope is the commander’s eye: movement inside its field is visible, including
neighbouring ships, passing craft, asteroids and pirate fleets. Once a craft’s course has
been seen, that flight leg remains visible beyond the field. This is continuity of an
observed course, not advance discovery of a future crossing or disclosure of a hidden
origin, owner or destination.

Radar detects movement inside radar range even outside telescope sight. An unidentified
return is a moving `?`; an incoming attacking fleet appears there while it approaches.
Radar does not read the target’s interior. A Probe reads the target’s resources, fleet
and defence and brings back a dated report.

Starter implementation: `vesselSphere` supplies unchanged ranges. Traffic retains an
already observed leg using the completed Telescope repair timestamps; a newly acquired
Telescope does not reveal earlier unseen encounters. The server still publishes only
short bearing windows. Observation starts at enlistment and restarts on a dormant ship’s
relocation (`vessels.sight_since`); it cannot look back from a newly occupied berth. First Telescope and Radar completion each introduce their actual
ring and live contacts in optional chapters 7 and 8. The guide preference also disables
these chapters. Main-galaxy sensor history and its separate disclosure rules are unchanged
by this starter playtest batch.

## Next season geometry and tempo — 60-day transition

The next and subsequent seasons last exactly **60 days**. The price/progression reference stays
at 30 days: extending the calendar does not double invoices. War, consolidation and sunset
announcements keep their existing opening times, approximately day 8.57, 17.14 and 25.71.
This is a season-boundary release; current live seasons must close on the old build first.
See [the implementation and cutover plan](season-60-tempo-transition-plan.md).

The galaxy retains radius `4,500`, minimum pair distance `450`, and the existing capital,
bot and staged neutral address pools. Ordinary mobile hulls fly at `0.54×` their authored
profile; cargo keeps its `2.5×` lift, and pirate/merchant anchors follow the same factor.
Probe speed is `2369.25`, Prospector speed `891` and its laden return `445.5`.
Asteroids retain `262.5–562.5`; the Beacon, Derrick and Propulsion ratios are unchanged.
Death Star speed stays `1500`, Radiation Bomb speed stays `1300`.
An unknown-signal flight — out, back, and home from a recall — moves at `4×` the wing's pace
(owner, 2026-11-20; `UNKNOWN_SIGNAL.speedMultiplier`, `signalTravelExact`); its fuel is unchanged.

**Personal rocks** (owner, 2026-11-20; `PERSONAL_ROCKS`, `personal_rocks`). A first game's landing lays
two rocks 300 and 420 units from the capital: 800–1,200 ore, 35% crystal, six hours. Only their
commander sees and mines them; another commander's order at one is "not found". They drift at
`3` units per minute on ordinary orbits, share the season's claim ledger under negative indexes,
and never enter the shared field, its spawn gate or its counts.

All three refinery outputs fall **15% below the previous live output**, at every level.
Store and Works resource capacities stay fixed, so Works now fill in about `14.71` hours.
Hours-based protection, convoy caps, vacation fees, clan aid/purse limits and Arena daily
transfer caps use the reduced output; capacity-based clan deuterium shares retain their amounts. Ordinary
manufacturing/research/ship-repair and colony-fault-repair durations rise **15%**; this means
100 minutes becomes 115 minutes. Death Star and Radiation Bomb manufacturing is exempt.
The existing work ceiling becomes `672.75` minutes before applicable automation.
Vault leakage retains its 60-hour drain parameter and twice-income cap; its legacy
pre-cutover interval retains the historical 48-hour clock independently of capacity.

Every planet-size anchor and intermediate Core-level radius shrinks another `20%` uniformly.
The Core 1 / 11 / 22 radii are approximately `0.30135 / 0.56160 / 0.95882` world units.
Shared flight geometry follows these radii; game distances and sensor ranges do not change.
The intergalactic convoy still crosses in 180 minutes and merchant windows retain their
current hours. New seasons keep dynamic pirate/asteroid hours throughout days 31–60;
legacy static fields retain their frozen 30-day budgets.

Country is part of the public commander identity: new accounts choose an ISO-3166 alpha-2 country,
legacy accounts are `TR`, and live/archive leaderboards display its flag.

## The starter ship and the jump — owner 2026-11-13

A new commander starts on a broken ship in a small starter galaxy (`STARTER_GALAXY_ENABLED`), not on a
planet. Six required repairs (Refinery 2, Extractor 1, Telescope 1, Radar 1, Survey 1, Shipyard 1) plus a
real mining return and a first probe report open the **jump window**; there is no engine, fuel or part to
collect. From then the jump is the player's own decision: the hold (2,000 alloy, 1,000 crystal,
50 deuterium, 6 ships) lands with them, staying earns 3× aboard, and an early jump is as fair as a full hold.
The jump is a final 1.5 s hold. On landing the first-season pack and the 72 h first-game shield apply; only
Core 1–6 commanders may raid them, and Silent Space waits for the shield's end (S5, D212 above). In the
starter galaxy a ship may attack only ships whose Aegis is repaired and unshielded, and only in its first 14 days. Rules and rationale:
`docs/yeni-oyuncu-yolculugu-plani-2026-11-13.md`; code is the authority.

**The founding week (plan 2026-11-06 §7, Faz 4).** A newcomer's ship goes to a starter galaxy where a
person (not a ship the server plays) came aboard in the last 24 hours, else the oldest with room. The
starter channel carries the galaxy's public news between messages — a ship jumped (named, as the
departure board names it), a battle left a debris field, an outpost was emptied — never who fought or
took it. One of the three landing addresses is the free one nearest a commander who left the same
starter galaxy in the last seven days ("Old neighbour X is near"). After the landing card: one moment
takes every waiting reward tier at once (two or more, first week, once); the reward panel has *Take
all*, a next-goal line and a *Go* on each goal. For seven days after the landing every paid phone alert
(attack, strategic, probe) is free and needs no Notification Center; a built centre's wallet is not
touched and its mutes hold; a probe reads that world's alerts as plenty. On the landing day the clan
directory suggests one clan with a free seat, active in the last three days, old neighbours first.
First-week notes open on a need (first battle report, first raid, first loss, Core 9), the calendar
only as a fallback.

**New Commander 7 Days (Y3).** Once an account, from the landing on (owner 2026-11-18, S6: never in
the starter galaxy; the first box is ready on landing). Not a daily login reward and no streak: boxes
are counted, a missed day loses nothing, the next is ready 20 hours after the last opening. Each holds
about an hour of the capital's current output (60 % crystal, at least 150 an hour), the seventh about
three hours; it goes to the capital's store, where it can be raided. The reward panel and the landing's
reward moment show all seven as one board. Rules: `packages/rules/src/welcomeWeek.ts`.

**Daily quests (owner 2026-11-24).** Four acts the loop already has: three probes sent, a Yarık sortie,
a pirate beaten with ships left, an asteroid run that reached its rock. Each pays its own small purse
once a UTC day (00:00 UTC for everyone): hours of the capital's output, 1.4 h in all, into the store
where it can be raided. It pays for acts, not attendance: progress is counted from the day's own rows
(never accumulated), a missed day loses nothing, a player who only leaves the tab open completes none
of it. Each quest also pays a quarter of one Honor with its purse (owner 2026-11-24; one Honor on a day
all four are taken, at most 60 in a season). **It is ordinary Honor** (owner 2026-11-24, "normal Honor"):
it counts toward the benefit tiers, the Honor ladder and podium, and the season's Honor rank and prizes, and it can
lift a commander out of a negative tier. It sits beside the ledger, never in it (the ledger replays battles and
rewrites its totals), in `honor_quest_totals` per season and commander like the ledger's own totals, and the four
readers add it; a commander who changes galaxy leaves it with the season that paid it. Where a season has no ranked
Honor (Silent Space, a closed one) a quest pays none and the panel says nothing of it. Every signed-in account may fly the Yarık, so every
quest is reachable. On the galaxy the day has a key of its own among the round tools (beside the gift): it
stands while any quest is not taken, lights a red count for each finished one that waits, and is gone once the last
purse is in; it opens the Rewards sheet on its **Daily** tab (the sheet's other tab, **Goals**, holds the milestone
ladders and the seven boxes, and the gift counts those only). Rules: `packages/rules/src/dailyQuests.ts`.

## The loop

```
DEVELOP → ACCUMULATE → GATHER INFORMATION → SPOT OPPORTUNITY → CHOOSE TARGET
   → TAKE RISK → DISPATCH → WAIT OFFLINE → OUTCOME → GAIN / LOSS → NEW DECISION
```

Step 9 feeds step 3. **The battle report is the most accurate intel in the game**, which is
what closes the loop: every fight teaches you something about somebody you will fight again.

**The session is 4–6 minutes:** open, read what happened, check intel, make one or two
commitments, close with something in flight.

**The season is 60 days in four acts.** The public transitions retain their former absolute
dates (about day 8.57 / 17.14 / 25.71); the last act therefore lasts longer. These announcements
do not script when investment stops paying: that still follows the remaining time and the
producer's actual payback.
The sunset is **engineered, not scripted**: when an upgrade cannot repay in the time left,
investment gives way to spending and competition. That point depends on the producer's level
and actual payback; the longer calendar does not prescribe a common final-day threshold. The economy produces
the finale.

## Ownership — the worlds

**Accepted economy redesign direction (2026-09-09; candidate rules are not live):**
colonies are scarce, valuable and contested; not every commander is expected to own one.
Capital-only development must support T3/T4 and meaningful PvP. Day 2–3 for an average
player means readiness to compete for a colony, not ownership. Total world count and
local competition constrain supply; widespread ownership is not a reason to multiply
the map to 700–1000 worlds for 300 players. Colony investment must offer a real advantage
without automatically doubling a commander's economy per additional planet. See
`docs/astera-economy-design-v1.md`; the exact supply and productive contribution remain
model parameters, not live constants.

One commander per galaxy, with one uncapturable **capital** and up to three captured
**colonies**. Colony slots open at the capital's Command Core 9, 13 and 16, and only the capital's
Core counts (D209). Every caretaker world is guarded; a settled world opens on its tier's fixed
capture stock, never on what the caretaker held (D209). The stock is small and holds no deuterium:
150/75 (T1), 750/375 (T2), 2,250/750 (T3) alloy/crystal (owner, 2026-12-04) — except a world its commander abandoned, which opens
on the stock and works it holds at the claim (owner, 2026-12-02: abandon → reclaim must not pay a fresh store). A decisive raid on a caretaker world opens a public
90-minute claim; its first 60 minutes belong to the raider who opened it — if they hold a free
colony slot — and only their Couriers may land in that hour (owner, 2026-10-07). Every controlled world is named, fixed in 3D and runs the complete planetary
economy. Ordinary raids are structurally non-destructive; only a Death Star can apply the
specific permanent level loss in D97/D98. A capital may be devastated but never captured.
Under D179 a Death Star transfers no ownership: it is a one-hour EMP, and no world is ever handed
to the attacker. The one way it can end an ownership is LOYALTY (owner, 2026-10-01): every hit on a
colony costs 20 loyalty, and a colony at 20 or less secedes through the ordinary loyalty path —
NEUTRAL, fleet home, nobody credited. Capitals have no loyalty. This supersedes both the former
second-impact transfer and D167's temporary release deadline.

Voluntary abandonment (owner, 2026-10-09) frees one colony slot after explicit
confirmation. The colony becomes neutral with its buildings, satellites, resources
and ground defences intact; mobile ships at home or in repair move to the capital
with their damage, except Prospectors, which are lost with the colony (owner, 2026-12-02).
Whoever settles it next opens it on what it holds then, not on the tier's capture stock. Paid construction, production and repair orders are cancelled
without a refund. This uses the existing loyalty secession teardown and does not
restore the planet's initial template. A capital cannot be abandoned.
Any connected active flight, including an undetected arrival, blocks abandonment.
Mining, salvage, pirates, trade, convoys, joint war contributions, stationed support,
monument fleets/probes, active strategic work and pending interceptions also block
it, as do away ships, recovery/protection and pending loyalty secession. Conditions
are checked again under the world's launch locks when confirmation is submitted.
See `docs/colony-abandonment-plan.md` for state and concurrency coverage.

Ownership is public spatial structure as well as a label (D122). The galaxy always joins the
caller's capital and colonies with faint white filaments. Focusing another commander's
non-neutral world temporarily joins every world that commander controls, so a scattered domain
can be read without hunting through the disc. This reveals no fact beyond the public controller
identity already carried by each world, and a neutral focus produces no topology.

Raids take shields, satellites, units, stock and *production time*. They never touch
buildings. This is the mechanical guarantee behind ownership: **you can be robbed and set
back; you cannot be un-made.**

Across seasons an account keeps **record and cosmetics only, never power**. Inherited power
would end competition within two seasons. What carries over is who you *are*, not what you
*have*.

## Progression — five buildings

The **Command Core** is the level ceiling: no other building may exceed it. That produces one
clean recurring decision — *raise the ceiling, or fill it in?* — and gives every player a
single legible "how developed am I" number, which since D49 is also what decides who they may
fight.

| Building | Does | The decision it creates |
|---|---|---|
| **Command Core** | Level ceiling, orbit slots, flight bays | Breadth now, or depth now? |
| **Alloy Refinery** | Alloy/hr and alloy storage | The default safe investment |
| **Crystal Extractor** | Crystal/hr and crystal storage | Slow, but gates everything interesting |
| **Vault** | Storage capacity and protected stock | A larger purchase window vs investment elsewhere |
| **Shipyard** | Unlocks hulls, sets probe stealth and build throughput | Reach vs growth |
| **Hangar** | Fleet room on this world (ships, by `bulk`) | Room or economy? Its own ladder, free of the Core since plan 2B.6 (2026-09-22) |

**The Hangar (restored 2026-09-18, reverses D184).** Commanders held their Core low to stay
inside the beginners' tier band and printed an unbounded fleet there. A world's ships — home,
away and queued — must fit its Hangar room; ground guns keep their own Core-derived pool. Rungs
open only where a development tier changes: Hangar 2–6 at Core 4, 7, 10, 13, 16; a Core-16 world
may buy rungs 7–10 with resources alone. Room is a frozen ladder (80 · 180 · 470 · 810 · 1,550 ·
2,290 · 3,250 · 4,400 · 5,740 · 7,270), derived from the gate Core's alloy+crystal output over
1, 2, 3, 5, 8, 12, 17, 23, 30, 38 days of combat hulls; adjacent rungs stay within ×2.6 so the
±1 tier band never pits a fleet against one five times its size. Overflow is legal: a full
world builds and receives nothing more, but nothing is deleted. Live worlds were seeded at the
rung their Core already opened (`0096_restore_hangar.sql`).

**Work commits on payment and completes through three independent queues** (D4).
Buildings, instruments and satellites use each world's CONSTRUCTION lane; mobile hulls and ground
defence use that world's YARD lane; research uses one commander-wide RESEARCH lane. Each queue is
three orders deep and processes one order at a time. Construction and Yard cancellation refunds
half the committed resources; commander research cannot be cancelled once started. A
system-abandoned order refunds everything. The Death Star
keeps its separate sixty-minute strategic build (D97), and so does the interception charge that
answers it (D139) — both are strategic assets on the world rather than queue orders, and both are
stopped by a bombardment and resumed by the recovery that follows.

**The five-minute rule** (owner, 2026-11-20; `INSTANT_BUILD`, `upgradeOrderMinutes`). A building or
instrument upgrade whose whole time, research applied, is five minutes or less takes no time: on a
free CONSTRUCTION lane it completes in the answer that ordered it; behind another order it completes
one second after that order. Price, Core ceiling and queue depth still apply. Hulls, defence,
research and satellites keep their clocks. The card says "Instant · ≤5 min" where the time would be.

**Research is bought on a surface of its own** (D140). The selected world pays, but the order enters
the commander's three-deep RESEARCH lane; no planet gains an extra lane and no Construction or Yard
slot is consumed. Starting it is an irreversible commander commitment. The screen draws that lane,
its running project and the clock time it finishes.
Fleet V2 keeps fifteen projects in four groups: four Frontier permissions that are found rather
than bought, four economy ladders, four fleet-system ladders (Engineering, Power, Armor and
Propulsion), the existing Emplacement Doctrine, and two strategic permissions. Dense Fuel Cells
opens Propulsion; Gravitic Charges opens the Nullifier path, so the discovered projects retain a
concrete effect after the old Runner/Breacher catalog retires. Emplacement Doctrine remains the
ground progression for the unchanged Bastion and Thorn; the new fleet projects do not affect them,
Prospectors, probes or Death Stars.

Queue gates read the world projected through every earlier order. A commander may therefore queue
Core 1→2 and then Refinery 1→2; they may not use a later order to justify an earlier one. Core and
Shipyard now sell throughput as well as access. Ground defence uses a faster derived throughput so
one Thorn at Shipyard 0 still completes inside the narrowest Radar L3 warning.

### The producer curve — one slope for a thirty-day season (Faz 4.1, 2026-09-22/23)

A producer rung costs *hours × the output it really adds*, so its payback is the hours: `×1.5` a
rung through the calibrated opening (rung ≤ 6), then `×1.16` (`ECONOMY_CURVE`). Refinery 10–12
repay in about a day, 15→16 in two, 20→21 in four and a half, so the rational sunset lands in the
last week. The Core has its own gentler slope (`×1.35`) that keeps its LEVEL where the level-indexed
rules were balanced — emplacements, flight bays, the attack tier, colony loyalty — and leans to
crystal past the opening. The Vault, the Shipyard and the Hangar keep their own prices. Each producer
rung shows its payback on the ladder sheet. Numbers: `docs/balance.md`.

### Flight bays — concurrent operations, not construction

`bays = 3 + floor(core / 3)`. Every fleet or mining squadron that leaves holds one for its
whole round trip. Explorer probes are the explicit exception: they may launch every five seconds
per commander and target while earlier probes are still airborne, and never occupy a bay.

Build queues pace conversion of resources into holdings; flight bays ration concurrent operations
away from a world. They are deliberately separate constraints. A bay count remains a state the
interface can read, and a dark bay is an honest fact about the commander's current commitments.

## Economy — two produced resources, one contested material

**Alloy** (common, builds everything) and **Crystal** (scarce, gates advanced hulls,
satellites and high building levels) are the two resources a planet produces. Their different
curves create composition pressure rather than one linear pile.

**Deuterium is produced, but only by a building you have to earn (T5).** A planet begins with
none and with no way to make any. The Deuterium Refinery is the only steady source, and its
ceiling is a research rung — three plant levels per rung of Deuterium Synthesis, which is the
Command Core's rule said a second time so there is nothing new to learn. Both its storage and
its works are sized from its own production now, and the Vault protects hours of that
production exactly as it does for alloy and crystal: a world with no plant still protects none,
because the floor was always hours of a resource's own rate.

**The Refinery was the floor and the rocks the ceiling; D176 retires that ordering.** Measured
on the gate seasons, the median commander used to end a fourteen-day season holding TEN
deuterium — it existed only on isotope asteroids, only after the season's thirty-fifth hour, and
only for whoever got there first. That was survivable while nothing needed it. The refinery
answered it as a guaranteed trickle held deliberately under the rocks; on owner instruction its
output is now tripled, so a young world is still under a single isotope run through plant level
7, the plant passes it at level 8, and at the top of both ladders it produces about two and a
half times what one miner brings home.

**What the rocks keep is what a plant cannot copy.** They are contested — somebody else is
flying at the same rock — and they arrive in one lump a fleet has to be in position for, which
is a decision rather than an accrual. Isotope Spectrometry still reveals them, and they still
pay for advanced Fleet V2 hulls, the last research rungs and a Death Star. What they no longer
are is the bigger number, and the Frontier act now has to compete on risk and timing instead of
on volume. From the season's 35th hour, exactly 11 of each 50 asteroid indexes (22%) are
isotope-rich; newly opened hours now use 12–28% Deuterium concentration (12 October 2026).
Persisted older hours retain their original concentration. The plant's curve is still
flatter than alloy's or crystal's, and the test now asserts
where the two cross rather than that they never do.

Deuterium is otherwise unchanged: fully raidable above the vault floor, the same fleet cargo as
any other material, and consumed by repeatable losable hulls rather than turned into permanent
background power.

**Caretaker worlds refill their deuterium (owner, 2026-11-27).** A caretaker world is seeded with a
deuterium stockpile, and until now that stockpile only fell — while the flight to it is paid for in
deuterium, so a second raid came home with a fuel loss. Tier 2 refills 24 per hour and tier 3 refills
34 per hour (`MULTI_WORLD.neutral[tier].deuteriumPerHour`), never past the seeded stockpile; tier 1 is
unchanged. Whoever raids takes it. The rates are calibrated against the round-trip fuel of a reference
wing (30 Viper + 10 Tempest, capital at 0.8 of the radius): a raid every 12–18 hours returns about 1.2–1.8
times its fuel in deuterium, and raiding every two hours returns under a fifth, so non-stop farming does
not pay. The break-even is near ten hours (`neutral-deuterium-trickle.test.ts`). Alloy and crystal
rewards and ship losses come on top and are not part of that figure. A probe reports the stock like any
world's; it shows no rate.

**And every launch burns it (T6).** The charge is `fuel mass x distance x lane share x pace share`, rounded up once per
leg. Pace share defaults to 1; personal raids and owned-world transfers use
`1 - 0.5 x (1 - pace)` (owner, 2026-10-11). Fuel mass starts from the hull's production-resource value and is tilted modestly by its
reference trip. The later 10–30% tier surcharge was removed on 2026-09-18. D125 and D126 made distance an *information* cost; this
makes the same axis an *economic* one.

**Full fuel or no launch, and it is paid before the ships leave.** A one-way budget is not a
cheaper raid, it is a stranded fleet, and a raid that is turned around (see recall below) keeps
none of it back. A raid pays both legs at launch; a transfer pays its outbound leg and any selected return legs (at the half HOMEWARD rate, see below). A settlement and an empty-hold
clan ship gift pay one leg, while a
resource-carrying clan transport pays its planned outbound and return legs. Deuterium loaded
as cargo is already spent as far as the flight is concerned — the guard reads the sum. No system
path ever asks for more (a rerouted leg flies on what was paid) and no cancellation gives any
back. **Probes and mining runs pay nothing**, and both exemptions are load-bearing: the probe is
what the measured intel gate counts, and deuterium comes off rocks, so charging a miner
deuterium is a deadlock with extra steps. A Death Star pays at construction and not again.

**Every surface that commits a flight quotes it first, and the ship card states the rate.** The
raid sheet, the transfer sheet, the founding panel and the clan-aid form each draw the charge
against the tank it comes out of before anything is committed; the craft sheet carries a fifth
statistic beside attack, hull, speed and cargo — what one of that hull burns per thousand units
— because choosing between two hulls is where that comparison is actually made. A cost the
player meets only as a refusal is a rule they cannot see.

**Production fills the works and stops there (D16).** One tap moves it into storage. The works
hold ten hours. Storage follows the Vault's authored depth ladder; once upgrade prices outgrow
that ladder, Vault L is guaranteed to hold 110% of the Alloy Refinery L→L+1 alloy cost and the
Crystal Extractor L→L+1 crystal cost. The resulting hour window also applies to deuterium. This
keeps same-level producer upgrades reachable through L30 without increasing the eight-hour
Vault protection ceiling.

### Why players hold raidable stock at all

Holding liquid resources is not a score strategy: Dominion is unchanged by either holding or
spending. A queue deliberately limits how quickly stock can become a building or fleet, so
committed work remains Wealth while uncommitted stock stays exposed to raids.

Players sit on growing piles because **upgrade costs are lumpy** and both queues are bounded. The
store fills, an order commits part of it, and production continues while that order runs. That
involuntary sawtooth, not any score incentive, is what makes raiding worth doing. **Cost lumpiness
and bounded build throughput are hard requirements, not tuning preferences.**

## Fleet — twenty-two mobile hulls, one mining craft and three ground guns

Every Fleet V2 hull is a fixed authored profile. The player does not allocate stat points or fit
modules; the decision is which hulls to build and combine. A higher tier converts cost into stats
more efficiently; specialization redistributes attack and hull without adding combat product,
and never replaces every lower-tier role.

| Hulls | Tier | Class | Mathematical job | Cost of using them |
|---|---:|---|---|---|
| **Dart / Viper / Tempest / Corsair** | 1 / 2 / 3 / 4 | Skirmisher | The fast raider line; 1.6× into Bulwark | Less hold than Lance/Fortress; Lance counters it |
| **Pike / Talon / Ballista / Cataclysm** | 1 / 2 / 3 / 4 | Lance | Attack exceeds hull strength; same-price Raider alternative with more attack and less hull; 1.6× into Skirmisher | Slower and more fragile than Raider; loses to Bulwark; mirrors risk mutual annihilation |
| **Rampart / Stronghold / Leviathan / Citadel** | 1 / 2 / 3 / 4 | Bulwark | Maximum hull-per-role defensive line; 1.6× into Lance | Slowest combat profile at each tier |
| **Warden / Sentinel / Praetorian / Paladin** | 1 / 2 / 3 / 4 | Bulwark | Same-price Fortress alternative with more attack and less hull | Trades hull for attack and speed (18-minute trip against the Fortress's 25, D207); smaller hold, more fuel |
| **Courier / Wayfarer / Atlas / Argosy** | 1 / 2 / 3 / 4 | Support | Fast/light through slow/deep cargo choices | Deal no damage; capacity and speed prevent a universal choice |
| **Nullifier** | 3 | Lance specialist | Additional class-adjusted damage only into a live Aegis | Poor generic combat efficiency; Gravitic Charges gate |
| **Garbage Collector** | 3 | Support specialist | Each one that survives lifts up to 7.5k of its own battle's wreck, in the wreck's mix, before the rest forms the public field (D200; 15k → 7.5k on 2026-09-22) | Fires nothing, carries nothing, 13k/6.5k; burns 100 deuterium per thousand units and takes 40 Hangar room (2026-09-22); flies only with a warship; collects nothing while defending |
| **Bastion** | — | Bulwark, ground | Durable heavy defence against Lance | Cannot travel; Skirmisher counters it |
| **Harpoon** | — | Lance, ground | Spear battery against Skirmisher formations | Cannot travel; Bulwark counters it |
| **Thorn** | — | Skirmisher, ground | Opening-tier durable defence against Bulwark | Cannot travel; Lance counters it |
| **Prospector** | — | Support, mining | Mines rocks and harvests wreckage; two per planet, three from Prospector Holds 3 | Cannot raid, defend or transfer between worlds; an outbound run may be recalled only before contact; a short debris leg rests only its own craft (D183) |

Counter cycle: **`SKIRMISHER ▸ BULWARK ▸ LANCE ▸ SKIRMISHER`** at 1.6× / 0.625×. Support
hulls are prey to everything and deal nothing.

**A fleet travels at the speed of its slowest ship**, so composition is a *time* decision as
well as a combat one. Heavy fleets win fights and lose windows — and since D49 they are also
seen coming from further away, because a radar catches a fleet at a distance.

### Battle intelligence — shared report/replay rule (owner, 2026-11-10)

Defenders and participating defence supporters see the entire attacking force. Attackers
see the opposing starting roster when their side's eligible armed `combatValue` is at least
half the defending side's. Use the existing replay eligibility calculation, frozen before
combat: count the whole joint attack and whole active defence line, omit transport power
and ships ineligible for combat. Independent arrivals remain separate battles. Victory,
defeat and a wiped attacking fleet do not change the frozen permission.

Written reports and replay endpoints enforce that same decision server-side, including
monuments, joint clan attacks, neutral/pirate encounters and starter ship/outpost battles.
Below the threshold, only confirmed enemy losses are disclosed and the report explains
why the full roster is unknown. Missing historical permission has a separate explanation;
never reconstruct it from live forces. Replay size/availability limits do not revoke
written intelligence. Visible rosters describe this battle, not current inventory or
post-battle repairs. Strategic weapons without a fleet battle retain their own reports.

### Cargo is the composition tax that turns intel into value

It is what stops "send everything" from being universally correct. A pure combat fleet wins
the battle and carries almost nothing home; a cargo-heavy fleet carries everything and loses.
The optimal ratio depends on what you believe is in the target's vault — **exactly the thing
you had to scout to find out.** Loot capacity is where the information layer cashes out into a
number. Courier, Wayfarer, Atlas and Argosy add a second cargo decision: exposure window versus
capacity. A deeper hold does not replace Courier because the slowest included hull owns the fleet clock.

Support hulls are **shielded from fire while a combat hull on their side remains in combat**, which
creates the escort decision: bring enough combat hulls to cover the cargo you brought.
At a **pirate** (owner, 2026-10-06), holds left without a single warship are taken once the fight
ends, provided the raiders still have a gun (`pirateOverrun`): destroyed, wreckage, a DECISIVE
grade that pays the hoard and may tow one home. PvP worlds keep the plain rule.
At a **monument** (owner, 2026-10-21), surviving defending cargo retreats home with
its load when a combat-ready attacking warship survives and no defending warship
remains. If both sides retain only cargo, the defender keeps HOLD and the attacker
returns. Retreating ships are survivors, never destroyed hulls or loot.

The launch ruler's **success lines** count a fight as success only when the defender is broken and
at least one of the wing's ships comes home (owner, 2026-10-06) — a mutual wipe graded DECISIVE is
no success on the ruler.

## Combat

Six rounds, simultaneous fire, ±8% variance, no player input. Variance is deliberately
small: the whole game is built on information reducing uncertainty. **If randomness dominated
outcomes, intel would be worthless.**

Owner decision, 2026-10-20: every mobile ship has a personal combat shield equal to
25% of its researched maximum hull HP (owner update, 2026-10-22). Shields start full each battle and never recharge between rounds (owner update, 2026-10-21); hull wounds persist.
Ship Shields research has four cumulative bonuses over that base: 25%, 50%, 70%, 100%.
Aegis absorbs fire first, then personal shields, then hull. Unhit ships cannot share
their shields with a ship under fire. Ground emplacements have no personal shields.
Radiation bypasses personal shields and reduces hull HP directly. Personal shield
absorption earns no hull-damage Dominion contribution and causes no repair bill.

Combat v3 (owner 2026-10-25/26): each eligible armed unit puts its whole shot on ONE
living target, any armed ship alike, hit with that ship's class multiplier (1.6, 1 or
0.625). Strict counter-first targeting was removed on 2026-10-26: it let a smaller mixed
line out-trade a larger one. Combat units are targeted before all SUPPORT hulls,
including cargo and collectors. Excess from a destroyed target returns to base damage
and moves to the next target chosen the same way, so counters apply exactly once per
target; the shot that kills the last armed target may reach cargo.
Overflow stays among selected living targets; after ten distinct targets die it remains
unused, never spilling to an eleventh target. Firing rights are simultaneous and
frozen at round entry. Hull damage credits count actual damage delivered, not recycled excess.

Only after rounds 1–5, surviving mobile ships may retreat; there is no retreat after the final, sixth round. The battle-start
armed resource-value ratio fixes the chance and hull-HP window; cargo adds no power:

| Larger/smaller entry power | Weak: chance / HP limit | Strong: chance / HP limit |
|---|---|---|
| 1 to <1.5 | 10% / ≤30% | 10% / ≤30% |
| 1.5 to <2 | 20% / ≤46% | 10% / ≤30% |
| 2 to <3 | 28% / ≤66% | 10% / ≤30% |
| ≥3 | 40% / ≤80% | 6% / ≤26% |

Escaped ships keep their wounds and cannot fire or take further hits. Planet defenders
keep physical survivors, attackers return with theirs. At monuments the winner’s escaped
ships rejoin HOLD and the loser’s survivors return. Only actual deaths create wreckage
or destruction score; escaped collectors do not collect and escaped cargo does not loot.
Reports disclose own escaped hulls and the enemy’s total escaped count.

Graded on **resource value removed from combat by destruction or retreat**, not `ATK × HP` — that metric ignores the counter
matrix, so two equal-looking numeric totals can resolve in opposite directions after class and
composition are applied.

| Grade | Condition | Loot |
|---|---|---|
| `DECISIVE` | No defending units stand at contact, or none remain fighting after the shield is depleted | Tier 1–3 defender: 25% of unprotected stock + 15% of Works; Tier 4–5 defender: 45% + 22.5%; Tier 6+ or Neutral: 60% + 30% |
| `PARTIAL` | ≥42% of defender value destroyed or retreated | Half of the decisive stock and Works shares |
| `REPELLED` | Below that | Nothing |

Three grades rather than win/lose: binary outcomes make marginal attacks worthless and punish
good-but-imperfect reads.

A defending colony loses 30 loyalty on a decisive defeat and 15 on a partial defeat,
even below the Core fault gate. A repelled attack costs no loyalty. Loyalty cannot fall
below zero; at zero the colony secedes.

**What a secession costs (owner 2026-11-18, S19c/S42/S43).** The mobile fleet standing on the
colony and every ship in its Repair Station are destroyed with it; clanmates' support waves
standing there are lost and their senders told. Ground guns stay as the caretaker's garrison.
Fleets in the air are untouched and land at the owner's nearest still-held world through
`safeHomePlanet` (V22). The loss scores no Dominion or Honor but shows in the season record.
Voluntary abandonment keeps the old rule: the fleet and the dock move to the capital (Prospectors excepted, 2026-12-02).

Starting any building upgrade protects only that colony against all new faults for
at least 12 hours, including attack-induced faults. Each accepted building order
renews this window immediately; completion is not required. Existing faults still
need repairs. Combat damage and battle loyalty loss remain in effect.

**An Aegis covers a defending line; it is not one.** If no combat hull or ground gun stands at
the world, the raid is a zero-round DECISIVE walkover and takes the ordinary decisive haul. The
idle Aegis keeps its charge. Prospectors do not turn that walkover into a fight because they are
not part of the garrison (D173).

**Nullifier does not change the counter cycle.** It is Lance-class and its ordinary attack
resolves through the same damage map as every other ship. While an Aegis shield remains, its
additional copies of that class-adjusted damage hit only the
shield. The bonus is capped at the shield left in that round and never overkills
into ships or ground guns. Scouting an Aegis creates the choice; sending Nullifiers
blind is intentionally expensive and weak. With no defending line there is no fight and therefore
no Nullifier shot; the raid follows D173's walkover rule.

**A raid takes ten seconds to land (D44), and the whole galaxy watches the bombardment (D52).** The fleet is
over the target at `arriveAt` and the battle is settled ten seconds later; in between the
squadron holds in orbit and fires on the world. It is a real server window, not an animation —
nothing is decided until it closes.

**It always happens.** Win, lose or be annihilated, a fleet that reaches its target fires: the
ten seconds are the payoff of a decision made minutes ago (D63 — it was forty before), and there is no state in which a
squadron arrives and vanishes without a shot.

**And the bombardment is public.** Everyone in the season sees the same world under fire at the
same server-authored instant. That does not make the squadron public. Outside every sensor circle
only rockets/surface impacts are drawn from a deterministic, non-authoritative visual source; the
payload carries no real orbit point, approach bearing or mass. Radar adds an anonymous contact,
Telescope adds the fleet silhouette, and the attacker alone sees the exact formation. A battle
only its attacker can watch is not a living galaxy, but a public cinematic must not become a back
door around the information game.

### The defence chain

```
Aegis → targeted ship’s personal shield → hull → active survivors’ loot capacity
```

**Ground defence has one gun in each counter class (D27).** A Bastion is Bulwark-class: it breaks
Lance-class hulls and is overwhelmed by swarms. A Harpoon is Lance-class: it breaks Skirmishers
and yields to Bulwarks. A Thorn is Skirmisher-class: it tears into heavy hulls and is picked apart
by Lances. Build one kind and a raider who scouts you brings its counter; mix them and trade a
sharp counter for broader coverage. **"How much defence do they have" becomes "what KIND", which
is a question only the information layer can answer.**

**60% of destroyed ground units rebuild free.** Durable defence puts genuine uncertainty back
into the attack decision — with consumable defence ~95% of attacks resolved DECISIVE, and if
blind raiding never fails there is nothing for information to reduce.

### Taktik geri çekilme — the fleet escape (owner decision, 2026-09-23; ruleset 11)

Ruleset 13 adds a minimum of **five fighting ships at home** before this rule can
trigger. Transports, mining craft and ground guns do not fill the minimum. A season
dealt under ruleset 11 or 12 keeps its original escape rule. The launch sheet treats
an otherwise certain retreat as uncertain in a new season because a power reading
does not reveal the defender's ship count.

**The ships of a defending line lift off instead of fighting when the wing that arrived has at
least 4 times the line's armed-unit resource value AND the standing fight would be DECISIVE — if the
world's tank pays the lift.** OGame's tactical retreat, corrected twice by this engine's numbers
(`escape.ts`). Both sides are measured in `combatValue`, the axis the probe's defence band and the
launch sheet already share; the line counts its guns, and the wing counts only what fires, so
cargo cannot buy the threshold. The guns and the Aegis stay and fight alone, the stores are still
raided, and every downstream rule reads the battle that actually happened. Nothing moves on the
disc: the ships are simply still at home afterwards.

The fixed threshold was raised from 3 to 4 on 2026-10-22, by owner instruction. Exactly
4 qualifies and there is no upper limit. Active ground guns remain part of the defending line;
guns disabled by a Core outage or EMP do not count until they are operational again.

- **Why the DECISIVE guard.** Under the original 3× ratio, a transport wall worth 9k could
  hold off a 27k raid yet run from it on the ratio alone and hand over the stores; a fleet
  under a charged Aegis could also leave the dome to a walkover. The guard requires the
  standing fight to be DECISIVE, including destruction or mid-battle retreat. Mutual destruction also qualifies: it does not require
  attacker survivors or guarantee a better economic outcome
  ([verified example](fleet-escape-review-2026-10-09.md)).
- **The lift is a launch (T6).** `missionFuel` for a 600-unit round trip, from the tank including
  the vault share, all or nothing, burned before the raider loads. Short → `STRANDED`: the line
  stands and the defender is told why.
- **Fixed, public, per battle.** A random threshold was measured and refused: a raider plays the
  bottom of any range and a defender can only count on the top (72% → 87% kills at par). A
  commander-wide version was refused by the owner: 1–3× fights between equals are the game, and a
  raider sending just under the line meets the bash limit and the recovery shield. Measured, a
  raider whose Shipyard is one level over the target's Veil sizes a wing inside the window every
  time — this rule stops blind overkill, and the Veil is the defender's lever against the rest.
- **Who is told what.** The defender's planet states its own threshold and lift; the raider's
  launch sheet draws the line on the enemy axis with a verdict from the reading; the report tells
  the defender what ran and what it burned (or why it could not), and the raider only that the
  ships ran. No public galaxy event.
- **The defence posture (ruleset 15, owner decision K4, 2026-10-01).** Each world has two
  toggles, *Taktik geri çekilme* and *Klan desteği kabul*, stored as one posture: `ESCAPE`
  (this rule as above), `SUPPORT` (clanmates may station ships; the line never runs, even
  before help arrives), `HOLD` (both off; the line always fights) or `ESCAPE_SUPPORT` (both on —
  F1, owner 2026-11-10, `docs/klan-savunma-kacis-f1-2026-11-10.md`). The toggles are
  independent; a change is saved with a button and holds from the next battle.
  `ESCAPE_SUPPORT` is the stored default for every world; support only takes effect while the
  commander is in a clan, so outside one it reads (to everyone, the probe included) as `ESCAPE`.
  Leaving a clan, or a world changing hands, turns a `SUPPORT` world back to `ESCAPE_SUPPORT`.
  Under `ESCAPE_SUPPORT` the ratio, DECISIVE grade and five-ship floor are judged on the whole
  line (host + every standing wave); if it fires, host and waves all lift, the host's tank pays
  only for the host's ships, and the guns fight alone — booked as an unsupported battle (D = 1),
  each wave untouched and its sender told (`clan_support_lifted`). A host tank that cannot pay
  keeps the whole line, support included, in the fight. The probe reads the posture exactly,
  and a world that cannot run draws no retreat line on the raider's launch sheet.

### Disruption

A successful raid knocks the target's works offline: 15 min on DECISIVE, 5 on PARTIAL and 0 on REPELLED (D73). A later raid refreshes this window but cannot stack it beyond 15 minutes from now.
Refreshes rather than stacks, capped at 15 min pending. **Ordinary raids never damage
buildings** — the ownership pillar holds — but the victim loses *compounding* rather than
merely stock. Death Star damage is the explicit exception in D97/D98. It may damage any
enemy world, while control transfer remains impossible for capitals. It is
the only thing that makes raiding competitive with building over a season.

### Wreckage

A resolved battle leaves a public debris field at the defender's coordinates holding 10% of
the value of every non-ground hull destroyed on both sides. It decays over twenty minutes (D63) and
anybody can harvest it (D32, D37). A private fight becomes a public, timed, contested second
event — and somebody who is not at war gets a reason to watch other people's. An attacking
Garbage Collector that lives through the fight lifts its share first, at the instant the battle
resolves; the public field is what it leaves (D200). Salvage is Wealth, never Dominion or loot.

### Kalıcı gemi hasarı — the Repair Station (owner decisions K1–K6, 2026-09-29; ruleset 14)

**A fight's part-hit ship keeps its damage.** The combat math is unchanged (kills, grade, loot and
Dominion are bit-identical); what used to be thrown away between rounds — the resolver's `carry`,
one part-hit ship per side per hull — now survives the battle as a damage figure in basis points
of the full hull. Ground guns and NPC crews carry nothing (D1).

- **At or under 20% it is patched free** when the ship lands (the defender's at once, after the
  fight). **Over 20% it waits in the world's Repair Station** and can neither fly nor defend. It
  is still the world's: it counts in the Hangar and in Wealth, it changes hands with the world,
  and intel never sees it (D6–D8).
- **The Repair Station is free, one per world, gated by nothing** (not the Shipyard, not
  research, not a revolt). A repair costs the damaged share of the ship's price and of its build
  time, read when the job starts; a separate serial queue, three deep; a cancel refunds half.
- **Industrial** (research, max level 2, needs Shipyard Automation 2, priced like Automation
  L1–L2) cuts repair cost and time to 75% / 50%.
- **Why.** A won raid used to be free after the losses; now the part-hit ship is a bill, so a
  fight's cost is felt the day after too — without adding a system to manage between fights.

### Radyasyon — sabit HP hasarı (kesin kullanıcı kararı, 2026-10-12)

**Güncel etki alanı — koddan doğrulandı, 2026-11-04:** Radyasyon bir `PLANET` veya
`MONUMENT` kimliğine bağlıdır; yalnız o hedefte bulunan/bekleyen gemilere işler.
Gidiş, dönüş, savaş uçuşu, gezegenler arası aktarım ve konvoyla temas sırasında bir
geminin görünen radyasyon alanından geçmesi hasar vermez. Haritadaki küre/pus hasar
menzili değildir. Konvoya gidiş hızını artırmak radyasyon hasarını azaltan bir mekanik
oluşturmaz; mevcut yaralar uçuş boyunca korunur, iyileşme de verilmez.

Bu ayrımı `radiation.ts` içindeki `liveInterval` yapar: kaynak ile segmentin hedef
kimliği eşleşmelidir. `radiationSources.ts` güncel kaynakları hedef kimliğiyle sağlar;
uçuş segmentleri hedef etiketi taşımaz. `entity-radiation.test.ts` dosyaları (rules ve
server), alanın içinden geçişte sıfır hasarı ve hedefte beklerken hasarı doğrular.
Ruleset 17+ veya `monumentMotionStartsAt` ile bu modele geçirilmiş sezonlarda bu kural
geçerlidir. Önceki uzamsal/yüzde modelleri ve geçiş öncesi kaynak pencereleri yalnız
eski sezonların geçmişini doğru çözmek için korunur; güncel uçuş davranışı değildir.

**Radyasyon hasarı gemi başına sabit HP/dakika olarak hesaplanır.** Aynı kaynak, koruma ve
maruz kalma koşullarındaki gemiler aynı miktarda HP kaybeder. Gemi canı yüksekse daha uzun
dayanır; canı düşükse daha erken kaybedilir. Radyasyon seviyesi ve koruma araştırması etkin HP/dk
değerini belirleyebilir; geminin temel, azami veya kalan HP'si hasar oranını belirlemez.

- **Radyasyon seviyesi ile koruma araştırması seviyesi ayrı kavramlar.** Her radyasyon
  seviyesinin ortak, sabit bir temel HP/dk değeri olacak. HARD anıtlar radyasyon 2 kullanır;
  bu kalibrasyonda seviye 2'nin temel hasarı 12,5 HP/dk esas alınır. Koruma 0…4 ile aynı
  seviye 2 radyasyonun alınan hasarı 12,5 → 10,5 → 8,5 → 6,5 → 5,25 HP/dk olur;
  kaynağın seviyesi değişmez. Radyasyon 1 için temel 9 HP/dk kullanılır. Radyasyon 3 henüz
  hiçbir yerde yok; bu çalışma ona yeni değer/kaynak atamaz. Aynı seviyeyi kullanan
  başka hedefler ayrı, anıta özgü bir hasar tablosu kullanmayacak.

- **Gemi HP'sinin yüzdesi kadar radyasyon hasarı uygulanmayacak. Sabit HP + gemi HP'sinden
  türetilen yüzdelik hasar da kullanılmayacak.** Örneğin aynı korumayla 4 HP/dk alan 100 HP'lik
  gemi 25, 1.000 HP'lik gemi 250 dakika dayanır. Aynı yüzdeyi ikisine uygulayıp aynı anda
  öldürmek, radyasyona karşı yüksek canın avantajını ortadan kaldırır; bu istenmiyor.
- **Gerekçe:** kaynak radyasyonunun gücü ve geminin canı ayrı anlamlarını korumalı. Sabit ve
  yüzdelik hasarı karıştırmak, ileride başka sistemlerde eklenecek yüzdelerle etkileşimi,
  çarpan sırasını, hata ayıklamayı ve bakımı zorlaştırır. Karma model bilinçli olarak reddedildi.
- **Denge hedefi:** bütün gövdeleri aynı veya benzer ölüm süresine sıkıştırmak değil;
  yüksek HP avantajını koruyarak araştırmasız zor, araştırmayla kolaylaşan fakat gece boyunca
  başıboş farmı ödüllendirmeyen sabit HP/dk oranları bulmak. Önceki 1–2 saatlik ortak tavan
  varsayımı kullanıcı kararı değildir.
- **Kullanıcının seçtiği referans:** HARD anıtta tam canlı Korsan, radyasyon koruması 0 ve
  Gemi Zırhı 0 ile yaklaşık 2 saat; yeni koruma ve mevcut Gemi Zırhı maksimumken yaklaşık
  6 saat dayanmalı. Canlar 1.508 / 1.885 HP; saniyesi saniyesine eşitleme gerekmiyor.
  Altı saat yalnız yeni koruma araştırmasının sonucu değildir. Başka gövdelerin farklı
  HP'leri nedeniyle daha kısa veya uzun dayanması bu hedefe aykırı değildir.
- Koruma araştırmasının seviyeleri, oranları ve fiyatları ayrıca kalibre edilecek. Diğer
  sistemlerdeki yüzdeler bu kararı değiştirmez. Hasarın kayıt için can oranına dönüştürülmesi
  (`damageBp` / `remainderBp`), hasar dozunun gemi HP'sinden türetilmesi anlamına gelmez.
- Gerçek hasar, ölüm zamanı tahmini ve oyuncuya gösterilen HP/dk aynı ortak kurala dayanmalı.
  [Güncel kalibrasyon raporu](monument-radiation-research-calibration-2026-10-12.md) yalnız
  sabit HP modelini hesaplar. Ortak kaynak tablosunda radyasyon 2 için 12,5 HP/dk esas
  alınır. Radyasyon 1 için 9 HP/dk ve dört araştırma basamağı öneridir; fiyat/erişim ve
  özellikle üretim tercihi kesinleşmiş ayar değildir.
  Önceki karma hesaplar araçtan ve güncel rapordan çıkarıldı. Bu karar notu oyun kodunu veya
  aktif sezon verisini değiştirmez.

#### Tarihsel model — clouds on the map (K3–K4; ruleset 14, eski yüzde modeli)

Aşağıdaki bölüm eski ruleset davranışının kaydıdır; yeni radyasyon geliştirmeleri için
üstteki hedef kimliğine bağlı etki alanı ve sabit HP kararı geçerlidir. Eski sezonların
kaydı geriye dönük değiştirilmez. Uçuş yolunun küreyle kesişmesi aşağıdaki eski modele
aittir; güncel gezegen/anıt radyasyonuna genellenmez.

**A cloud takes a fixed share of every ship's full hull per minute spent inside it.** There is no
tick: a flight is straight segments at constant speed, the time in each sphere is solved exactly,
clouds that overlap add, and a SHELTER cancels every cloud for the time it covers. A ship that
reaches a full hull is destroyed: no wreck, no Dominion, and what it carried is cut to the holds
that survive (D9). A wing leaves home whole, so on the way out a cloud finishes all of it or none
of it; only a wing carrying battle damage home can lose some and land the rest.

- **The dose is taken where the ships arrive,** before a battle or a landing. A raid a cloud
  finished never struck: its strike is given back and the world it flew at is told nothing (D13).
- **Asked, never silent (D10).** A route that would destroy ships is refused until the commander
  acknowledges it; the launch and transfer sheets quote the dose (and whether the ships will need
  the dock) before the press. The commander's own wing fades on the disc at the moment it dies
  (D15); a rival's route stays fogged.
- **v1 scope.** No live season has a cloud: the operator places test clouds (`pnpm radiation`).
  Raids, returns, recalls, transfers, settlements, clan aid and every clan-war leg take the dose;
  mining, pirate raids, trade and convoys do not yet (plan F11). Monuments — holding a fleet in a
  cloud for a reward — will be a stationary segment plus one threshold event (K3a).

## The information layer — this is the game

Everything above exists so that this has stakes.

| Tier | Costs | Detectable | Tells you | Latency |
|---|---|---|---|---|
| **Public** | Nothing | No | That a world is there, and where. Recovery and open claim windows, which are public moments (D127) | Live |
| **Remembered** | A probe, once | Yes, at the time | Owner, development, satellites, dome — **frozen** at the look, and going stale as its subject grows | One shot, for ever |
| **Telescope** | An instrument and a watch slot | **No** — you are never told who is watching | Fleet `HOME` / `AWAY` / `UNKNOWN`; return ETA at clarity ≥ +2; **and how much of the galaxy you see moving at all** | Live to 20 min stale |
| **Explorer** | Probe price, five-second target interval, and flight time | **Yes** — radar can catch the probe; a charged probe battery shoots the caught probe down | Stock, defence, fleet size, at an accuracy tier | One shot |
| **Combat** | Ships, permanently | Obviously | Ground truth | Perfect |

The Telescope is cheap, silent, and tells you **when**. The Explorer is costly, loud, and
tells you **what**. Neither substitutes for the other, so both stay live all season.

### The sensor horizon — how much galaxy is alive to you (D123)

**A craft in transit is published only to commanders whose current sensor spheres cover it.**
`sensorSphere` turns each controlled world's instrument levels into two finite radii. The
Telescope identifies a craft (with a 750-unit naked-eye floor); the wider Radar detects an
anonymous moving contact and progressively adds size/kind at its top rungs. The best answer
across all controlled worlds wins: `NONE → CONTACT → IDENTIFIED`.

**The fog covers craft; public moments cover effects.** Fleet, probe, mining and salvage craft —
including a fleet already engaging — all obey the same three zones. Bombardment and Death Star
impact effects, wreck fields and the Chronicle remain galaxy-wide. A discovered asteroid stays
known until it is gone, but another commander's Prospector is not thereby visible outside sensor
reach. D52's pillar is untouched: the galaxy still lights up with live battles everywhere, while
D123 remains the only authority on whether their source craft can be seen.

**There is no departure shroud.** A craft is visible from the first instant of a leg whenever
its current position is inside one of the caller's spheres. The contact still publishes only a
short bearing window, never its origin, destination or complete route.

Strategic interception is narrower than ordinary contact detection. Radar L1/L2 never create an
interception circle; the target world's effective Radar must be L3+ to fire by Radar. If that
Radar cannot acquire the Death Star, effective Telescope sight from any world the defender
controls may acquire it instead, while the ready charge must still be installed on the target.
The eight-second missile flight and collision are shown to both participants and to every other
commander whose Telescope identifies the collision point.

> **The most valuable fact in the game is "is their fleet home?"** Opportunity and fear are
> the same mechanic seen from two ends. Every other piece of intel is context for that bit.

### Telescope vs Veil — the clarity gradient

```
Clarity = observerTelescopeLevel − targetVeilLevel

  ≥ +2   FULL          status + return ETA, live
    +1   CLEAR         status only, live
     0   INTERMITTENT  shown, refreshes only every 20 min, 25% of refreshes dropped
    −1   DEGRADED      reads UNKNOWN 70% of the time
  ≤ −2   BLIND         always UNKNOWN
```

**The interesting state is `INTERMITTENT`**: real information that may be stale. The player
sees *"fleet HOME — 18 min ago"* and must decide whether that is still true. Matching a
rival's Veil is not a wall you bounce off; it is a fog you reason inside.

The Veil **hides, it never lies** — status becomes `UNKNOWN`, never a false `HOME`.

A telescope also has **range** and a **re-pointing cooldown** (D18), so distance constrains
what you may know and *who you watch* is a commitment rather than a browse.

### Explorer

```
detectChance = clamp(0.15 + 0.13 × (radarL − probeStealthL), 0.05, 0.80)
accuracy     = clamp(0.55 + 0.12 × (probeL − veilL),         0.30, 1.00)
```

**Probe defence battery (owner K1–K8, 2026-11-24; `docs/sonda-bataryasi-plani-2026-11-24.md`).**
"A battery with a ready charge catches probes more easily and shoots down what it catches; once its
charges are gone the world is as if it had no battery." One roll per probe, on its own seeded
stream (`probeCatchRoll`), so report bands are unchanged. The armed roll is made on the probe's
approach (owner playtests, 2026-11-24/25): the hit lands at `probeShotMoment`, the point on the
drawn leg `reachRadii` (5) target radii from the world's centre, never earlier than half the
flight. The `probe_defence` event is the battery opening fire, `fireLeadSeconds` (2.4 s) before
that hit; the battery and the roll are read then. Both instants and both points (where the craft
was at the fire, where it was hit) are stored, so every screen plays the rounds climbing to the
craft as it flies on, and the hit where it was.
The arrival keeps the unarmed roll.

```
armed:   catch = clamp(0.50 + 0.03 × (level − 1) + 0.13 × (radarL − senderShipyardL), 0.05, 0.90)
unarmed: catch = detectChance (above)
```

In v2 `senderShipyardL` is the Shipyard standing in the sender's v2 base (`shipyardOf`, `services/intel.ts`). Until
2026-12-27 it was read from the v1 building table, which a v2 base never fills: every sender counted as Shipyard 0 and
every battery hit at about 90%.

Armed means built, online (effective Radar ≥ 3 with an Uplink, no EMP, not recovering) and
holding a charge at the shot. Four levels (owner, 2026-11-24), each full again in about thirty
minutes, refilled lazily with no event; built outside every queue, full on completion:

| Level | Charges | One charge every | Radar to build | Cost A / C / D | Time |
|---|---|---|---|---|---|
| 1 | 5 | 6 min | 3 | 3,000 / 1,800 / 150 | 20 min |
| 2 | 10 | 3 min | 4 | 6,000 / 3,600 / 300 | 40 min |
| 3 | 15 | 2 min | 5 | 10,000 / 6,000 / 500 | 60 min |
| 4 | 20 | 1.5 min | 6 | 15,000 / 9,000 / 800 | 90 min |

The level's Radar gates only the order; online stays effective Radar 3. During an upgrade the
battery works at its old level; on landing the new capacity's extra charges stand ready.
A caught probe on an armed world is shot down: no report, no return leg,
one charge spent, the mission stays `resolved`. Both sides learn of it; the defender's notice
is gathered per world in a ten-minute window and replaces the plain `scan_detected`. A report
that does come home carries the battery's ready charges exactly. This makes scouting a defended
world expensive, which the five-second interval below no longer does on its own.

Reports are **bands, not numbers**. A cheap scout says "somewhere between 30k and 80k"; an
expensive one says 61,000. Those are genuinely different decisions. Floors and ceilings
guarantee that no investment buys perfect invisibility. A level-8 Telescope can span the
4,400-unit galaxy, but it still holds only four watch slots; distant holdings require a slot,
a probe or a colony placed nearer to them.

**A probe is fast, and repeat looks are paced by a five-second interval.** The speed
is ×18 what it was and it pays no launch overhead, so a look at the neighbourhood costs about
twenty seconds and the widest crossing of the disc about eighty. A commander may keep sending
paid probes to the same world **every five seconds**, even while earlier probes are airborne.
Probes do not consume flight bays. The interval is counted from launch and shared across all
worlds the commander controls, rather than sold once per colony. A flight the server itself
abandons does not charge the interval.

Distance still decides what a look costs — 22× between the closest legal pair and the widest
crossing, which is a WIDER spread than the probe has ever had. The fixed launch charge was
what had been flattening it: a term no speed can divide grows as a share of the flight every
time the speed goes up. Removing it made the probe both faster and more distance-sensitive at
once.

### Radar

| Level | Detects | Message |
|---|---|---|
| L1 | 1,800-unit contact/warning; scan fact | "Incoming fleet · ETA 9 min." |
| L2 | 2,175 units; + scan bearing | "Scan detected from the galactic north-west." |
| L3 | 2,550 units; enables strategic interception after research | "Incoming fleet · ETA 9 min." |
| L4 | 2,850 units; + rough size | "Sizeable force inbound." |
| L5 | 3,300 units; + exact origin and composition | "Inbound from GRIMHOLD · 74 Dart, 20 Pike, 12 Courier." |
| L6 | 4,350 units | "Inbound fleet detected." |
| L7 | 5,400 units | "Inbound fleet detected." |
| L8 | 6,600 units | "Inbound fleet detected." |

**The top two rungs were not sold at all until D123.** Every contact on the disc carried its
full roster, so a maxed Radar bought a bearing and two facts every player already had. A
ordinary Radar contact is only a silhouette — `LIGHT`, `MEDIUM` or `HEAVY`, bucketed from fleet
value. Telescope sight resolves the exact hulls and counts; an L5 attributed inbound warning
can also expose that roster through the defender's private warning channel.

Radar's clockless contact perimeter and timed-warning perimeter are provisionally merged at the
ranges above. L4 adds rough size; L5 adds craft kind on ordinary contacts and exact origin and
composition on an attributed inbound warning. Splitting the two tables later restores D9's
narrower warning window without changing the contact model.

**A radar is a circle, not a countdown (D49).** The warning fires when a hostile fleet crosses
inside its reach, so how much notice it buys depends on how fast that fleet chose to travel: a
Citadel siege fleet is telegraphed and a Tempest strike is not. A long flight can never give away
its whole duration, because notice is `oneWay × range / distance`.

**The Radar warning is the highest-value ten lines of code in the project.** "Incoming fleet · ETA 9
minutes" converts a passive loss into an active decision, because the player still has three
real options: **spend the stock** so there is nothing to take, **launch their own fleet out**
so it survives, or **stand and fight**. They cannot recall. Every choice costs something. This
is the most intense thing an async game can do, and it needs no realtime infrastructure.

## Hardware — two kinds, and the identity choice

**Four INSTRUMENTS on the ground**, levelled, taking no slot: Telescope, Radar, Aegis, Veil.
They are what the information game is made of, and each has a ladder.

**Four SATELLITES in orbit**, each taking a slot, bought once, no levels: the **Uplink**
(gates the Telescope and the Radar), the **Foundry** (production), the **Derrick** (mining),
the **Beacon** (fleet speed).

**The Command Core opens a slot at L1, L9, L15 and L18.** Four satellites against four slots is
not a checklist, because the fourth slot is a Core 18 planet: for the part of a season anybody
plays, a world runs one, two or three, and **which ones is who it is**.

The current FlightSchool keeps its training hardware, fleet and resources inside the
exercise. Its claim sends no checkpoint. The first successful season join receives the
account's one-time `FIRST_SEASON_START` package: Core 3, Telescope 3, Radar 2, Aegis 1
and one Uplink, alongside the starting fleet and resources. This is independent of
finishing or skipping training. Later joins use `PLANET_START` and `START_BUILDINGS`
without starting hardware or fleet. The legacy Academy checkpoint remains only for
server-managed seats; a human client's `step` cannot grant it. See
[the current onboarding reference](review-onboarding.md) for the package and its durable account boundary.

**The Uplink is the one gate in the whole system.** It multiplies nothing and defends nothing;
it is the only route to the two instruments that SEE. On later worlds the first slot is a real
decision — eyes, or production, or faster drills.

**Hardware in orbit is public; its levels are not (D15).** A dome reads as a dome to everyone,
because deterrence only works if it is legible. How strong it is still costs a probe.

## Silent Space — D174, D212

### Tatil modu — owner decisions 2026-10-15

Menu → Vacation mode pauses and protects the capital and every colony together for
1–7 whole 24-hour days. No partial selection or partial payment. Every incoming and
outgoing mission must finish, including clan war contributions and support ships in
both directions. Development queues may remain and retain their unfinished work.

For each world, round its current Command Core to `2 × ceil(level / 2)` and use that
level's basic hourly Deuterium Refinery output. Each vacation day costs 12 hours for
the capital plus 6 hours for each colony; round the final sum up. The entire payment
comes from the capital's Store first, then its Works. Insufficient combined capital
deuterium refuses the entire purchase, regardless of colony balances.

All worlds refuse attacks and probes. Production, development, repairs, faults,
loyalty and personal damage processes stop. Gameplay mutations, launches, resource
collection and transfers are closed; chat and existing reports remain readable.
The commander cannot move to Silent Space while vacationing. The common season and
galaxy-event calendar continues.

Vacation must end **at least 24 hours before the season end**. No vacation is sold
in the final 24 hours, and delayed development must still finish within the season.
Early return is allowed at any time without refund. Early and scheduled return lift
protection immediately, resume work from its remaining duration, restore normal
production/fault/loyalty behavior and start a fresh 30-hour Silent Space clock.
Vacation time never becomes catch-up production, healing or damage. Implementation
and acceptance cases: `docs/tier4-vacation-plan.md`.

**D212 (owner, 2026-10-07): Silent Space is a waiting room.** A MAIN commander moves after 30
hours without starting an attack (any combat launch: world, Death Star, joint war wave, monument,
pirate, convoy), a building/instrument/satellite order, a research, or a ship/ground-defence
order (Death Star and Interceptor included). Logging in does not count. The clock is
`players.last_progress_at`, stamped in the order's own transaction; a newcomer or a returning
commander counts from arrival. Inside Silent Space, attacks, monument waves, joint-war marks,
asteroid mining, wreck harvests, pirate raids, merchant runs and convoy strikes are refused
(`SILENT_SPACE_LOCKED`), and resource production runs at 50 % with unchanged ceilings. Building,
research, production, transfers and probes stay open. The Now line warns in the last 12 hours.
Plan and edge cases: `docs/silent-space-waiting-room-plan.md`.

**Owner change, 2026-11-13 (S5, `docs/yeni-oyuncu-yolculugu-plani-2026-11-13.md`):** while a
commander's newcomer shield (`newcomerShieldUntil`) stands, the 30-hour clock does not run; it starts
when the shield ends. A commander who drops the shield by attacking a player is back on the plain
rule. Decided, not yet in code: until that plan's Faz 2 ships, the paragraph above is what runs.

D174 (superseded on the entry rule): after 48 hours without authenticated API activity, the
commander and all developed worlds move to Silent Space. MAIN colony addresses become initial-state unowned neutrals. A return
application reuses available departure colony sites with the applicant's own development.
Unused neutrals remain capturable. Returns may exceed player capacity; a vacant or safe new
capital address is allocated. New registrations remain capped. The oldest eligible applicant
returns first; blocked applicants retain priority. Maintenance runs every five minutes, up
to five successful moves. The placement notice links to return applications. Normal season
reset continues. Activation status and measured acceptance are recorded in deployment docs.

## Moons — Ay (ruleset 20, owner 2026-11-18/19)

A moon is the world's second body: a dock where a fleet can stand apart from the planet, a Gate that
crosses the galaxy between the commander's own moons, and a Gözcü that photographs routes in silence.
It deepens the information game (where is the fleet? what is coming?) without a new resource.

- **Getting one:** research Lunar Capture (Core 9), then build a Common moon on the construction line;
  or have a rarer moon born from large battle wreckage; or conquer a world that has one (seeded moons).
- **Fighting:** a raid or Death Star picks a body. A moon battle is fought only by the moon's fleet — no
  ground guns, no Aegis, no escape, no loot. A single outbound raid may switch body until it lands.
- **Durability:** Death Star hits take durability and shut the gate and Gözcü; at 0 the moon and every
  ship on it are gone. Durability heals a day after the last hit.
- **Silent Space (V55, owner 2026-11-23):** every moon order — build, hop, jump, scan, retarget — counts
  as playing and restarts the 30-hour clock. The rule exists for commanders who stopped playing.
- **Notifications (V56, owner 2026-11-23):** moon events reach the in-game bell; no new push kind.
  Attacks on a moon already push through `incoming_attack`, strikes through `incoming_strategic`.

Every number, rule and decision: `docs/ay-entegrasyon-plani-2026-11-19.md` (V1–V58) and `docs/ay-plani-2026-11-18.md`.

## Asteryum and the Synthesis Lab (ruleset 21 or live activation, owner 2026-11-24/25)

Asteryum is a commander's own strategic stock: it cannot be looted, carried, traded or pooled. It buys
**capsules** that change what the galaxy learns about one flight. *Status: built in a worktree, not live.*

- **Sources:** every moon held makes it slowly (Common 1, Rare 1.5, Epic 2, Legendary 3 a day, halved by the
  owner on 2026-11-25; nothing while a Death Star has the moon shut). Colony moons count too. Each unit goes
  straight into the commander's stock the moment it is made: nothing is shipped to the capital and nothing can
  be raided on the way. The moon panel shows the rate, what the moon has made and the next unit's countdown. The **Asteryum Fırtınası** (21:00–22:00 TRT, a fixed daily galaxy event)
  spawns Asteryum stones in the Yarık; an exit credits them past the day's cap, a death spills them, a
  deploy recall keeps them aboard. Within 500 m of a stone an arrow points to it.
- **Yarık hours (owner 2026-11-27):** the live Yarık is open only during the **Yarık Saati** (`RIFT_HOUR`,
  17:00–18:00 TRT, no Asteryum) and the storm. Entry closes at a window's end; those inside have 5 minutes
  to exit, then every ship still inside is destroyed (hold lost, 5-minute repair) and the storm's stones go
  with it. Practice is always open. Rules: `docs/komutan-gemisi/02-kararlar.md` KG-K35.
- **Synthesis Lab:** Command Core 10, the capital's Tactical tab. One batch at a time, 1–20 capsules,
  made one by one (Optik Örtü 30 min, Sessiz İtki 60 min each). A cancel returns half of the unmade share.
- **Capsules on a launch:** one per 500 hangar bulk of the fleet that leaves.
  - **Optik Örtü** (attack, clan war, transfer, settlement, monument attack or reinforcement): the flight leaves every map except its owner's
    and the owner's clan's. No Telescope, Radar or Gözcü sees it, a Legendary moon included. No counter yet.
  - **Sessiz İtki** (attack, clan war, monument attack): the flight stays on the map, but the target gets no radar warning,
    clan alarm, paid alert, strip line or inbound mark; a monument's holders get no `monument_inbound`, at launch or on capture.
  - Monument waves (owner, 2026-12-02): the veil holds until the wave first stands at the monument; a mid-flight recall,
    whole or partial, keeps it. Clan-war monument strikes take no capsules yet.
  - Both may ride one raid. A recall keeps them (same leg); the return after a battle wears none.
  - The battle lifts the veil: both sides' reports name the capsules.
- **Clan war:** the leader pays for the whole combined fleet.

Numbers, decisions and open questions: `docs/asteryum-ve-sentez-laboratuvari-plani-2026-11-24.md`.

## Galaxy, travel and mining

### Flight speed, recall and the landing pause (Faz 2A, owner decisions 2026-09-21)

- **Pace.** Every world-to-world launch — raid, transfer and the clan joint strike — may fly at
  100 / 75 / 50 / 25 / 10 % speed. Personal raids and owned-world transfers save
  0 / 12.5 / 25 / 37.5 / 45 % fuel before per-leg rounding, trading fuel for later
  arrival. Joint clan strikes retain their prepaid fuel charge. No
  paced flight leg may stay up past 12 hours (full speed is always allowed, however long). Since
  2026-10-06 the way home is flown at the same pace as the way out — raid survivors, a transfer's
  returning group and a clan strike's survivors (owner: "Bacakların eşit yarı yarıya bölünmesi
  lazım"). Pirates, settlements and lessons fly at full speed.
- **Recall (transfers, and raids since K8).** A commander's own transfer or raid may be turned
  around ONCE while still flying toward its target — a raid until its engagement begins, with no
  earlier lock; the way home takes as long as was already flown, costs nothing more, refunds no
  fuel, and always lands. A turned raid fights nothing: no report, no loot, no count against the
  repeat-attack limit or the RAID reward chain, and the defender's warning drops. Probes,
  settlements, Death Stars and clan-war legs keep their own rules.
- **Pirate raid recall (owner, 2026-10-08).** A pirate raid turns home ONCE, until its engagement
  begins, exactly where it is — the same early turn a raid makes when somebody else destroys the
  pirate: the outbound dose is settled to the turn and the craft fly home at their own speed. No
  fight, no loot, no capture, no fuel back; the homecoming says "called back". `pirate_raids.recalled_at`.
- **A battle holds the fleet (K12, owner 2026-10-28 and 2026-11-02).** From the moment an attack,
  a clan strike or a Death Star reaches a world until it is settled, nothing flies out of that world:
  every launch answers `409 ARRIVAL_PENDING`, and a support wave standing there can be neither
  recalled nor sent back. That is the 10-second engagement plus however long the worker takes.
  Probes carry no fleet; building and producing are no departure and stay free.
- **The landing pause.** A world that has just received a transfer cannot send a transfer out for
  five minutes (`TRANSFER_COOLDOWN_MINUTES`). Attacks are not held by it; a recall is never caught.
- **Homeward fuel.** A transfer between a commander's own worlds pays half the hostile rate
  (`FUEL.laneShare.HOMEWARD`), then applies the personal-flight pace discount.
  Raids apply the pace discount to the HOSTILE rate.
- **World transfer cargo and return.** Every mobile ship with a hold can carry resources between
  owned worlds. Haulers and other ships each choose independently whether to stay at the target or
  return after unloading. The default sends Haulers home and leaves other ships at the target.

**One true sphere**, radius 3000 and therefore a maximum point-to-point crossing of 6000. Every
gameplay coordinate — not merely its horizontal projection — lies inside that sphere. The three
painted galactic clouds are presentation planes, not collision or placement boundaries. The layout
is **deterministic from the season seed**, so the client regenerates it instead of downloading it.

The larger radius is also a larger navigable scene. The client keeps the established conversion of
50 game units per rendered world unit; it must not raise that divisor with the gameplay radius and
compress 1,165 worlds back into the old 50-player picture. At the widest camera distance the whole
sphere remains available as an overview, while ordinary play opens on a readable neighbourhood.

At most two galaxies of 1,000 commander seats, filled strictly in order (D99/D100; 300 → 1,000 on
2026-09-18). A new season contains 130 authored neutral worlds: seventy-six T1, thirty-eight T2 and
sixteen T3 (D209). The radius is 4,500, which keeps the rim's neighbour
spacing close to the 300-seat game. Hull speeds did not scale. Both sensor ladders (Telescope and Radar)
scaled ×1.5 by owner decision, so L8 still covers the whole galaxy and radar still out-reaches the
telescope at every rung. The rock and pirate orbit bands scaled too, because they are geometry. The
merchant's band did not, because it has to stay inside the trade window from the far rim (the window itself went 2h → 2h30 on 2026-09-19).

**The galaxy is layered, rim to core (owner instruction, 2026-09-18; widened 2026-09-19;
`GALAXY.strata`).** Shares of the radius, each band sampled uniformly by volume:

| Band | Radius share | Who |
|---|---|---|
| Commander shell | 0.65–1.00 | every person's capital |
| Bot band | 0.58–0.65 | the server's commanders (up to `MULTI_WORLD.botSlots` = 100) |
| T1 | 0.40–0.56 | outer neutral band, 76 worlds |
| T2 | 0.20–0.40, aimed at ≈0.28 | the ring around the core, 38 worlds |
| T3 | 0.00–0.20, aimed at ≈0.10 | the contested core, 16 worlds |

The neutral counts doubled from D209's 38/19/8 for the thousand-seat galaxy (owner, 2026-09-19). Each
tier is chosen only from its own band, so the layering holds in every galaxy rather than most. A
galaxy's capacity counts PEOPLE: the server's commanders stand on their own addresses and never take a
person's seat.

Every commander stands on the same shell, within about a third of the radius of each other's distance
from the prize; the walk inward is the progression.
An arriving commander still takes the free shell address furthest from those already present, and a
bot takes the free bot address furthest from the other bots, so the roster scatters all the way round,
just inside the people. The bots dilute pressure on any single commander without replacing the
commanders as each other's targets. Every tier spans all three axes; a flat ring is invalid.

```
travelExact = (distance / slowestShipSpeed) × 1.2
```

**Distance and speed, and nothing else (D121).** There used to be a flat launch overhead added
to the front of every leg — a minute for warships, a smaller figure for drills, and a third one
about to be added for probes, each with its own travel function. It read as 8% of a raid, which
is to say it read as nothing, and as 86% of a probe, where three speed increases in a row could
not touch it because no speed divides a constant. The mining lead it was defending survived
without it: a rock moves for the whole flight, which is what makes interception a solve rather
than a straight line. One model, one dial.

The mission lands at that continuous instant. A whole-minute ETA is a display
quote rounded at the edge, never the time stored on the mission (D83).

Distance is the real map boundary — no artificial range cap is needed, because a cross-galaxy
round trip in Bulwarks already costs two hours of being undefended.

**The development band is ±1 tier, and it measures the COMMANDER (D168).** A raid is legal when
the two commanders' tiers are at most one apart, your own tier included — tier 3 reaches 2, 3 and
4 — and each side is read on the tallest Command Core it holds anywhere, never on the world the
fleet leaves from or the world it is aimed at. A band measured on a planet is bought off with an
undeveloped colony, which is the whole reason it moved. D49 set it at ±2 on a public tier and
D127 removed it when development became private; D168 restores it narrower because fog stops a
raider FINDING a beginner and does nothing once one is found. The price is D49's own objection —
with peak development unpublished this is a rule the player cannot fully check before choosing a
target — so the refusal costs nothing (no fuel, no bay, no ships off the stack), names which side of the band the
target is on (`TIER_BAND` above, `TIER_BAND_WEAK` below), and is reported ahead of the bash limit. `ABUSE.bashLimit` still caps
repetition inside the band. **A Death Star strike at a commander answers to the same band** (owner, 2026-10-01): the
weapon's Core gate is the first level of tier 4, and while the strike sat outside the band a tier 4 commander could hit a
tier 6 one who was refused a raid back. Pirates, transfers and neutral worlds — a Death Star at a neutral world included —
are outside it entirely. The check is made at launch only; a fleet already in the air is not turned back when either
commander's tier moves.

**Honor is always active (owner, 2026-11-01).** Every new main galaxy starts with ranked
Honor in every environment. Startup initializes missing or still-shadow rankings in ongoing
main seasons at the actual opening time; existing ranked points and boundaries are preserved.
The former hide operation is rejected. Silent Space and closed historical seasons are not
competitive races. Honor has two sources: battles, which the ledger scores, and the daily quests (see
*Daily quests*), a quarter Honor each, added on top of the ledger's total.

**Honor attack table (owner, 2026-11-09):** own navy : enemy navy, 24-hour peaks. Full return up to
1.5:1 against a lower tier, 2:1 at the same tier and 2.5:1 against a higher one; half return up to 3:1; none beyond.
A lower-tier target under half of own navy is weak and carries the sanction. Each launch freezes its table
(`weakNavyBand: 50`), so older launches and the scores they produced stay as they were. Defenders keep the 75/50 bands.

**Honor fair-fight table (owner, 2026-11-12, `weakNavyBand: 33`):** chosen after replaying the live and the
previous season. Same return bands as 2026-11-09, plus four changes for new launches only:
- The attacker's loss debit follows the return: full, half or none (a weak-target sanction keeps the whole debit).
  A won fight at odds that cannot pay no longer scores negative.
- The 24-hour navy peak forgets ships destroyed in battle at once, on both sides. The loss is read from the
  Honor journal (`honor_events.evidence[].combatLoss`), exactly what the replay measured; ships that leave any
  other way, including losses to pirates and neutral worlds (not journalled), stay for the day.
- A lower-tier target is weak only under a third of own navy (half return between 1.5:1 and 3:1).
- Repeat rule: when this attacker already raided this defender as a selected target in the 24 hours before
  the battle, and own navy is over 3× the defender's, the raid is a weak-target sanction at any tier. The fact
  is read at landing and frozen into the evidence relation (`repeatRaid: true`). The first such raid against an
  equal or higher tier is neutral. The launch card warns from the same journal plus own attack flights already
  on the way to that commander.
- **Escalating weak-repeat penalty & Honor Benefits V2 (owner, 2026-11-24):** New launches freeze
  `weakRepeatScale: 100` so repeated weak-target sanctions against the same defender within 24 hours scale at
  **1× / 2× / 3×** (historical V1 evidence without `weakRepeatScale` retains 1.0× / 1.5× / 2.0×). Pre-launch
  Honor cards warn when a prior weak-target sanction or in-flight raid already puts the next launch at 2× or 3×.
  Honor Benefits V2 (`HONOR_BENEFIT_PROGRAM_VERSION = 2`, auto-enabled on live `MAIN` seasons while historical
  V1 seasons stay readable) expands negative Honor to four cumulative tiers (`-25 / -50 / -150 / -200`):
  Tier `-3` (`≤ -150`) adds **+25% Deuterium fuel** on all player fleet launches (tactical retreat `escapeFuel`
  exempt); Tier `-4` (`≤ -200`) adds **-25% hourly Alloy, Crystal and Deuterium production** across all owned
  planets (storage/collector caps, Vault protection floor, and the recovery shield's production denominator stay
  nominal).

**Honor's galaxy leader exception (owner, 2026-10-19):** a commander at the
galaxy/season's highest Honor tier treats an attack on exactly one tier below as
an equal-tier attack. All commanders tied at the top qualify. The lower-tier
commander's upward bonus conditions remain unchanged. Military-value bands,
casualty debits, relationship restrictions and shared-side rules still apply.
The maximum uses the existing Honor season Core peaks of commanders currently
in that galaxy, including current owned Core levels not yet journalled. Excluded
bot and admin identities do not set it. The maximum is
frozen at dispatch and carried through military and strategic evidence; later
upgrades or transfers cannot rewrite the flight's conditions. Old commitments
without this term retain their previous policy. This does not change the ±1
attack band. See `docs/honor-top-tier-peer-2026-10-19.md`.

**Ordinary raids involving tier 1–4 commanders have a twelve-hour battle-time cooldown**
(owner, 2026-10-12; expanded to tier 1–4 and tightened bash/clan limits 2026-11-24). If either commander is
tier 1–4, each direction is independent: one ordinary raid may be sent, and the next may be sent twelve hours
after the battle resolves. All worlds of that commander share the allowance. An unresolved outbound raid
reserves it; recall or destruction before battle creates no cooldown. Both tiers are read at each new launch.
When both commanders are tier 5+, the personal bash limit is **two attacks per twelve hours** (`ABUSE.bashLimit = 2`),
and a clan's combined ceiling against one target commander is **three attacks per twelve hours** (`CLAN.attackLimit = 3`).
Death Stars and joint clan operations do not use the tier 1–4 allowance. Existing joint-operation personal quota
accounting is unchanged.

The player sees the band's inputs where they choose a target: the dossier header sets their own tier (their most
developed world, never fogged) beside the world's, and one tap opens the rule and the range it reaches. It never states a
verdict, because the world in view may not be its owner's most developed; the launch control is held only when the disc
already proves the target too developed (`lib/band.ts`).

**Asteroids orbit analytically** — position is a pure function of the clock, never stored,
never simulated. A rock carries a level that sets its ore, and interception is solved in
continuous time so a craft and its rock arrive together. **First to arrive takes what it can
carry**, which is the whole decision: which rock, and when.

Asteroid ore currently rolls a 17.5–45.5% Crystal share, 30% below the former band; the remainder
stays Alloy, so the change alters the resource mix without deleting ore. Separately, every hull
whose recipe contains Crystal pays 15% more Crystal than its ordinary tempo-scaled recipe. Hulls
with no Crystal requirement remain unchanged.

**The field is local opportunity, not a downloadable target list (D143).** A rock becomes known
when its real 3D orbit first passes through the 750-unit neighbourhood of any controlled world;
an effective Telescope enlarges that sphere. The sighting stays on the commander's map until the
rock is gone, but a later Telescope upgrade cannot claim crossings that happened earlier. The
schedule and raw indexes never reach the browser, so direct API automation has no unseen target
list to enumerate. Once two commanders have independently found the same rock, the ordinary public
race and visible mining route begin for both of them.

**The field follows the people playing it (2026-09-16).** At the top of every hour the worker
counts eligible human commanders plus half the active, non-retired bots, rounding that bot
remainder down. They must have played in the last 60 minutes. It fixes that hour's spawn at
**0.75 rocks per commander per hour** (owner, 2026-10-10), at random instants and random
levels, rounding each lane to whole rocks. Ore is the level table
(800–4,000) with no monthly cap; levels open one rung a day (day 1: L1–2, day 2: L1–3, day 3:
L1–4, day 4+: all). Within the unlocked range the L1–5 weights are 44%, 26%, 17%, 9% and 4%; the
rarest level is 20% less common than before. A quiet night is no longer a free farm and a busy evening is no longer an empty
sky. The lane counts, level weights and full generation settings are stored with the hour
(`asteroid_spawn_hours`), so a rock never moves or regains mined ore when a later balance pass
changes those parameters. Null-snapshot hours use immutable pre-2026-10-09 v1 settings.
The rolling population uses the current raw count and only the preceding five actual hours,
with the founding-day exemption retained. Seasons created before this
keep their derived field up to the hour they adopted it.

**Asteroid Shower is a public opportunity window (D149/D201, reshaped 2026-09-16).** The owner's
audience is 30–40-year-olds with jobs, and six showers a day paid whoever could attend six. Weekdays
(Mon–Fri, TRT): 12:30–13:00 ×2 and 20:00–20:30 ×2. Weekends: 13:00–13:30 ×2 and 20:00–20:30 ×4.
Definition v12 (owner, 2026-10-10) keeps the existing half-hour starts and durations.
Live calendars adopt this only for future windows from the next unplanned hour boundary; already-planned
hours remain intact.
A shower multiplies the hourly per-player spawn for the part of each hour it covers, and half of its
bonus arrives across its first ten minutes. Ruleset 4–7 seasons retain their random calendar. The
end stops only bonus arrivals;
new rocks use 1–2 hour lives; older stored hours retain their original 2.5–5 hour lives and mining flights continue. Signals,
the Chronicle and the galaxy status chip announce the public lifecycle, while D143 still hides every
undiscovered coordinate and the API never publishes the future calendar. The active shower chip
shows its actual multiplier in the primary color beside the remaining time.

**Half of a window's bonus lands across its first ten minutes (2026-10-10; originally five
minutes in definition v5).** The hourly total is
unchanged — this is a redistribution, not a bigger event. What it fixes is that the banner used to
arrive before the rocks did: spread evenly over sixty minutes, the field at the instant of the
announcement held exactly what it had held a second earlier, so a commander who opened the game on
the signal was told the truth by the copy and lied to by the disc. It is spread ACROSS the ten
minutes rather than dropped at minute zero, because a single instant carrying half an hour's rocks
is a lottery for whoever happens to be looking. A window that has already opened keeps the arrival
times its rocks were derived under. Stored five-minute snapshots and derived calendars v5–v11
retain their original timing when v12 ships.

**A laden craft flies home at half the speed it went out (D117, halved from a third on
2026-09-14).** The trip out is a race and stays one; the trip back is the price of having won it.
What it costs is a flight bay held twice as long and a craft on the disc, in the open, for the
whole of it — so
"which rock, and when" now also asks how long you are willing to be committed. It does not
lower how much ore the galaxy takes out: the field is the bottleneck, not the round trip, and
the same rocks are emptied either way. Laden salvage runs pay the same price. Empty
craft return at normal speed. When one squadron takes a rock's last ore, every other
outbound squadron aimed at that rock immediately makes a U-turn from its current position;
it does not continue to the obsolete contact point.

**Only short debris runs earn a cooldown (D183, owner correction 2026-09-13).**
An outbound debris leg under one minute rests only the craft that flew it for one minute
after landing. Asteroid runs never earn this rest, even at zero distance. The
authoritative `craftCooldowns` exposes each landed batch's craft count and ready instant;
`craftReadyAt` remains only for older clients. Unused or independently ready craft stay
sendable, including to a target already worked by another outbound/returning craft.
Independent runs share ordinary flight bays and the planet's home inventory, not a
one-run-per-target restriction.

**Only an outbound Prospector may be recalled, and only before contact.** Recall freezes the
craft's current point on its original route and starts a normal-speed empty return from there; it
never teleports to the planet. The obsolete arrival event becomes a no-op, so a recalled craft
cannot claim asteroid ore or wreckage later. Once the arrival instant is reached—or mining has
resolved—the action is unavailable. (Ships have since gained their own recall: transfers and raids
under K8, pirate raids since 2026-10-08; probes and convoys still have none.)
Prospectors are also excluded from interplanetary transfer on both the interface and server.

**Mined ore comes home into the works, not into storage (D31)** — so a miner collects like
everyone else, their haul is raidable at half rate with no vault cover, and what they can
absorb is set by the size of their planet rather than by how many craft they own. Mining is a
supplement and a race; it was briefly a risk-free living.

**What moves on the disc is public to those whose sensors cover it; where it is going is not
(D24, D123).** Radar detects a moving question mark and may add rough size/kind on its upper
rungs. Telescope is actual sight: an identified fleet can be tapped to read its exact hulls
and counts, and the formation shows the same information through real hull assets and count
pips. Owner, origin and destination remain hidden. Mining runs expose their route only after
their target has been discovered, so a route cannot reveal a hidden rock.

### Joining protection (D183; first-game extension, 2026-10-07)

Ordinary season joins receive twenty-four hours of raid/strike protection. New human accounts,
when `FIRST_GAME_SHIELD_ENABLED` is enabled at registration, receive a single
seventy-two-hour entitlement consumed atomically on the first successful join.
Retries and season wipes do not restore it; finishing or skipping FlightSchool does not
determine its duration. This extends D183, which reversed D14's removal of a four-hour
version with an argument that is still true: *a world where a new arrival is
untouchable is a world where the first hours are safe, and this game's first hours are supposed to
teach you that they are not.*

**What answers that argument is the second half of the rule.** The shield is a POSITION, not a
gift. Raiding or striking somebody spends it — after one refusal that the launch sheet turns into
a confirmation, because a shield spent without being offered is one the player did not choose to
spend. So a beginner is never untouchable; they are un-reached. The commander who wants a
dangerous first day makes it dangerous, and the one who wants to build gets a day to build. It is
spent rather than paused: a shield that came back after one shot would make the first day a free
strike.

**It is public, and it has to be.** Every world its commander holds reads as `PROTECTED` on the
disc, for the same reason the development band is drawn on the dossier (D124/D168): a raider who
cannot tell a shielded commander from a reachable one discovers the rule by committing a fleet and
being refused, which is an error message rather than a rule. It stops raids, not SIGHT — a probe
flies as it always did, because a newcomer nobody can read is a newcomer nobody can decide about.
The protected commander's permanent HUD also names their own raid immunity and counts down the
time left; the launch confirmation explains that choosing to attack spends it.

### The recovery shield — commander tiers (updated 2026-11-24)

Owner, 2026-10-16 / 2026-11-24: a defending commander whose highest currently controlled Core
is 1–9 (tier 1–3) receives 12 hours of recovery protection at 2 average net
production hours lost within the last 8 hours. Tier 4–5 and Tier 6+ trigger the 12-hour
recovery shield at **3 average net production hours** lost within the last 6 hours (lowered
from 4 hours on 2026-11-24). All worlds count toward commander tier; a small colony cannot
lower it, and the production denominator stays nominal even under Tier `-4` Honor production
penalties. The struck world's existing +50% output boost lasts with its granted window. Colony
battle faults retain the **4-hour loss / 6-hour history** condition (`FAULT.heavyDefeatLossHours = 4`).
New battle reports freeze the applied profile; legacy reports retain standard explanations.
The following original rationale applies to the tier 4+ profile.

The first day answers "what protects somebody who has not started yet". This answers the question
it cannot: **what happens to a commander who has already committed to the war and just lost
badly.** When the NET loss of the last six hours reaches **four average hours of that commander's
own production** (owner, 2026-09-18; see *Judged on the lookback* below), the defeat that got it there leaves
them unreachable for twelve hours, on every world they hold, against Raid, Death Star and Radiation Bomb launches. **While it
stands, the world that was struck produces +50%** (owner instruction, 2026-09-20): the works fill
half again as fast, the collector ceiling does not grow, and the boost ends with the shield — including
the instant the commander spends it by attacking. The header marks each store with a rising arrow
and states the rule and its countdown. The same protection also blocks new Death Star launches.

**It is the first day's contract, not a second mechanism.** Same scope, same forfeit, same
confirmation: raiding somebody spends it after one refusal, and both shields go together, because
a commander who fires has committed and keeping half a shield by owning two kinds of it is not a
position anybody should hold. What is different is that it is EARNED and can be earned again — so
it is stored in its own column, and "has this commander ever fired" stays the presence question
the first day answers.

**Heavy means "how long you must work to stand where you stood".** The loss is everything the
battle carried off PLUS every hull it destroyed that did not rebuild from its own wreckage — the
permanent loss, the same resource bundle Dominion is scored from. Loot and permanent fleet cost
are added per resource; Alloy, Crystal and Deuterium are each divided by that resource's hourly
output across every world the commander holds, then the three durations are averaged. A loss in a
resource none of those worlds produces is repriced by resource value into the first resource they
can produce; only a commander producing nothing at all has no finite recovery time.

The unit is the whole point. A beginner and a developed commander are asked for the same number of
HOURS, so the absolute figure the developed one has to lose is larger by exactly the ratio of
their works, and no second ladder has to be kept in step with the Core. A commander caught with an
empty store is judged on what the defeat cost them rather than on a ceiling they were nowhere
near — which is precisely what the first version of this rule got wrong, and why it was replaced.
The average must reach four hours; the protection window is twelve.

**Judged on the lookback, not on one battle** (owner instruction, 2026-09-18: *"ufak ufak saldırı
yemeye devam ederse oyuncu hiç gelişme şansı bulamıyor"*). On every PvP defeat that cost anything,
the server sums every PvP defeat in the last six hours (this one included, on any world the
commander holds) and subtracts the PROFIT of every raid the commander made on another commander in
the same hours — loot home minus their own permanently lost hulls, on the same three clocks. A raid
that lost money subtracts nothing; caretaker worlds and pirates are on neither side. Because the
lookback is shorter than the shield, so it cannot chain: by the time it ends, the defeats that bought it
have aged out — unless the commander spent it early by attacking, in which case they still count.
A repelled raid that cost nothing does not re-ask the question. The defender's battle report
states the net figure against the bar, and whether it bought the shield.

**And it cannot be earned by attacking.** A commander with a Raid or a Death Star of their own in
the air collects nothing: a shield won while your fleet is still flying at somebody who can no
longer answer inverts what the shield is for. Since 2026-09-19 the server's own commanders claim it
exactly as people do, along with the first day — which they wait out rather than break (owner: they
are people now).

**What it does not do.** It never turns a fleet back: anything legally in the air when the window
opens still arrives, and a second heavy defeat pushes the end out to twelve hours from that battle
rather than stacking a second window. Pirates, probes, mining, transfers, settlement, trade and
clan aid neither grant it nor spend it.

### Pirate fleets — the third target class (D150)

A pirate fleet is an NPC squadron riding a closed orbit inside the disc. Everything about it —
its route, its crew, its hoard and its life — is derived from the season key; the only thing
stored is what has been shot off it and whether it is gone. It attacks nothing. It just goes
round, for two to four hours, and then it is not there any more.

**How many (ruleset 9, 2026-09-19).** A season created from ruleset 9 spawns pirates the way it
spawns rocks: each hour the worker counts the non-bot commanders who played and that hour spawns
`active × 0.25` pirates, never fewer than one (`PIRATE.dynamic`). The hour's pirate lane is stored
beside its rock lanes in `asteroid_spawn_hours`, and every pirate is derived from that row, so it
never moves. Each pirate's crew, hoard and capture rules are the derived lane's. A season created
earlier keeps the per-seat lane derived from its key, priced for 300 seats (`PIRATE.legacySeats`).

**The decision it creates.** Every other target in the game has an address: a commander's world
or a neutral one, and both will still be there tomorrow. A pirate is the first target whose whole
value is that *it will not be*. So the question stops being "is this worth attacking" and becomes
**"is this worth attacking NOW, with what I have standing, at the cost of standing undefended for
the round trip"** — asked against a deadline the player can read off the panel. That is the raid
decision with the deliberation taken out of it, which is exactly what a galaxy of async commanders
is short of.

**Two facts price it, and both are earned.** The level (1–4) sets what the crew flies, how hard it
hits — an L1 pirate fights at half damage, an L4 at 85% — and how likely one of its ships is to be
towed home. Those are the Telescope's product: a Radar contact is a moving question mark that, on
its top rungs, adds a mass and a silhouette. **A commander who can see more raids better**, which
is the first time the sensor ladder pays out in TARGETS rather than in warnings.

A Radar-only pirate remains a question mark on the galaxy and does not enter the named pirate
count or list. It cannot be attacked until a Telescope has identified it once. From then on it
stays identified, listed and raidable for the rest of its life, even outside current Telescope
reach, just as a discovered asteroid remains available.

**Winning can grow the fleet itself.** On a decisive win there is a level-weighted chance that one
hull from the pirate's own roster comes home with you. Today a fleet has exactly one way to grow —
wait for the economy, buy hulls — and this is the second door. It is also the only place in the
game where a risk pays in ships.

**What stops it becoming a farm.** The prize is capped by `fleetCargo(survivors)`, so carrying it
home costs combat power on the way out — the cargo decision, moved onto a target that cannot shoot
first. One raid per origin world per pirate. A flight bay for the whole round trip, out of the same
three-plus the raid budget comes from. Fuel for both legs, prepaid, refunded never. And **no
Dominion at all**: the ladder is a zero-sum transfer between commanders, so beating a pirate makes
you richer and moves you nowhere. Standing is still bought from people.

The raw hoard is the pirate roster's build value ×1.82, split into 55% Alloy, 30% Crystal and
1.125% Deuterium. D204 raised the former ×1.4 multiplier by 30% without changing those shares;
combat grade and surviving cargo still decide how much of the raw hoard reaches home.

When a raid destroys a pirate, every other fleet still travelling to that same pirate makes an
immediate empty U-turn from its current position. The obsolete rendezvous event is harmless and
cannot turn the fleet twice or produce a second warning.

**What it deliberately is not.** Pirates never attack. There is no escalating threat, no defence
minigame and no pirate faction with a memory. The system adds one target class and one new reason
to launch tonight; it does not add a second game beside the game.

### Trade ships — the fourth target class, and the first you deal with (D156)

A trade ship rides a closed orbit for three hours at 01:00, 07:00, 15:00 and 21:00 Türkiye time,
and then it is
gone. Everything about it is public: unlike a pirate, whose whole value is that nobody else can
see it coming, the merchant's orbit is broadcast to the entire galaxy from the moment it appears
until the moment it leaves. There is nothing to scout and nothing to hide here — the opportunity
is finding the decision worth making with it, not finding the ship.

**The decision it creates.** Every other target answers "is this worth taking, and can I get away
with it." A merchant answers a different question: what do I have too much of, what do I actually
need, and is it worth pinning a convoy — and the flight bay and both legs of fuel that convoy
holds for the whole round trip — to an appointment that only stands for two and a half hours. What a
commander gives up by taking it is capacity: that convoy is not available for a raid or a rock
worth mining for as long as it is committed to the merchant instead. In exchange it turns a
surplus that cannot be spent — a full alloy store while deuterium starves the yard queue — into
the resource actually blocking the next order, at a price fixed and known a day in advance.

**What limits it is the hold, not a rulebook.** There is no quota, no fee, no one-visit-per-world
cap — the owner ruled out all three. `requiredHold`, the larger of what the convoy carries out and
what it carries home, is the whole arithmetic: a small offer buying a large haul still needs a
hold big enough to bring the haul home, so the planning question is never "can I afford this
trade" but "how big a convoy am I willing to have caught away from home for two hours." That is
the same brake the rest of the game already runs on — cargo capacity, a flight bay, prepaid fuel —
applied to the one lane that cannot itself cost a ship.

**What it deliberately is not.** There is no combat at the rendezvous and no Dominion moves — a
trade ship cannot be raided, cannot fight back, and pays nothing onto the ladder either way. It is
not a market: one published rate, no haggling, no order book, and no price that softens or
hardens with how much the galaxy has already sold it. A rate cheap enough to undercut what a
Refinery already produces would make an isotope asteroid worthless to fight over.

**The rate is 32 alloy : 16 crystal : 1 deuterium (D208).** The counter stores those as unit
values `1 : 2 : 32`: all three piles have value 32 in the worked equality. This is the rounded
L12 producer ratio (the exact production reading is about `32.052 : 16.026 : 1`), chosen as one
stable planning price. It is not a claim that every development level has the same scarcity.
The swap conserves these value units; cargo, a flight bay and prepaid fuel remain its costs. A
live season keeps the rate persisted on its occurrences (D149). Newly dealt fixed calendars use
D208; historical ruleset 5–7 definitions keep D183's `1 : 2 : 9`, and an operator restamp is the
only explicit way to update unopened occurrences.

This feeds OPPORTUNITY and RE-ENGAGEMENT most directly — one more reason to check the sky this
session even with nothing under threat — and a little AMBITION and RISK besides: a convoy
committed in the open is still capacity left undefended, on the same clock as
everything else that can go wrong while you are away.

### Intergalactic Convoy — a public moving strike (D201)

Weekdays 21:00–24:00 and weekends 12:00–15:00 and 20:00–23:00 (TRT; three hours since 2026-09-19,
when the radius-3000 galaxy made the rim-to-route reach longer), a
twenty-two-craft double formation crosses an
isotropic galaxy diameter. Its centre is the gameplay anchor and reaches the galaxy centre at minute
90. The active route is public; future routes remain server-secret. A commander sends an armed
mobile wing to the moving intercept at twice its normal fleet speed (including launch propulsion
and Beacon), fires alongside it for exactly five seconds, receives no return
fire, then follows a separately frozen return leg at normal speed. Only convoy outbound travel
gets the multiplier; other mission types do not. The full strike must fit the crossing; return
may finish after the convoy leaves, provided it is before season end. In the current entity-based radiation model,
the outbound leg, five-second pass and return leg take no environmental radiation damage:
crossing a planet's or monument's visible aura does not mean occupying that target. Existing
ship damage is preserved. Both legs' fuel is paid at launch and the flight cannot be recalled.

The resource prize is bounded by four frozen hours (two before 2026-09-16) of the origin world's
nominal production,
firepower quality and the launched wing's cargo. Ship quality uses its own combat threshold: at full
quality the chance is 15%, with a versioned 1–3 ship/tier roll that can never exceed the wing's
highest tier. Prizes exist in transit after the engagement and enter the commander's safe home world
only on return. One physical world gets one strike per occurrence and can hold only one active convoy
run across occurrences. Server bots do not choose this lane.

This event is deliberately absent from ARR, VFR, progression and season economy simulations. Its
cap, cargo, probability, concurrency and exactly-once tests are feature correctness, not economy
calibration.

## Clans — five seats, useful cooperation, no diplomacy game

A clan is a five-commander seasonal team inside one galaxy. Founding one is a late-opening
commitment rather than a free menu action: the capital must have Command Core 7 and burns
2,000 Alloy plus 1,000 Crystal (owner price, 2026-10-16). A 12-hour adaptation period makes recruitment legible and
closes join/leave exploits while still giving the new member their tag, friendly-fire safety
and private chat at once.
General, clan, and direct messages support one emoji reaction per commander per message and
quoted replies. Reactions are counted by emoji; replacing a reaction removes the previous one.
Replies can only target a message visible in the same room. Direct message history and its
reactions are cleared for players at season reset.

The cooperation has three concrete answers to “why join?” First, members can send physical
ship gifts or Hauler resource deliveries on the clan corridor (first leg ×2 at founding, up to ×5
by clan level; the return keeps the ordinary 10% lane) and one aid-only flight bay.
A commander still behind the newcomer shield may receive aid but not send it (plan §15.6, the
Sybil guard); the aid quote says so before the button does.
Loaded transports return to their launch world after delivery; empty convoys transfer ownership.
Second,
10% of ordinary PvP loot that safely returns is split into claimable personal shares for the
mature roster snapshotted at launch. Third, both sides' Dominion movement contributes to a
seasonal clan ladder with cosmetic top-three recognition. None changes combat statistics:
information and the counter cycle remain what wins a battle.

Aid is a logistics decision, not a bank transfer. Only Haulers carry resources. A loaded
convoy spends only its delivered cargo against the receiver's rolling per-resource allowance
and returns every hull; an empty convoy gifts its hulls and spends their full build cost. The
receiver opts in, and a convoy whose permissions or destination cease to be valid returns intact.
Membership reveals current clanmate names and world locations, never their Telescope/Radar
spheres, contacts or any development/hardware readings those instruments earned.
The depot is likewise not a leader-owned treasury: every share belongs to a named commander,
is purse-capped against their economy and is manually claimed into their capital.

Clanmates cannot launch Attack, Probe or Death Star missions against each other. Former
clanmates receive a 12-hour ceasefire (owner, 2026-12-26; also binding on v2 raids and strategic weapons), while missions already in the air always finish. The
normal personal three-attacks-per-target limit remains; a current clan also has a five-launch
aggregate limit per target commander per 12 hours. Both are launch commitments, so changing
worlds or membership cannot erase them.

The social surface is deliberately bounded: applications and invitations expire in 24 hours,
only the leader manages seats, and clan chat is seasonal plain text without attachments.
The separate DM channel lets commanders in the same live galaxy and season exchange private
plain-text messages. Either can block the other. If one enters Silent Space, their shared
history stays readable and sending pauses until they return to their home galaxy. A new season
clears player-facing DM history. Seasons before ruleset 10 have no clan levels or joint war. Ruleset 10 adds a
ten-rung Clan Hangar and one joint operation per clan; it does not add officers, clan technology,
shared radar or diplomacy. Since F2 (2026-11-10) each rung also opens a perk; see Klan Perkleri below.

Members fund the new ladder through a capped treasury. Every resource can accumulate only up to
the next rung's exact price, every rung costs the matching personal Hangar upgrade (F2 halved it from
twice that), and the Clan Hangar holds twice that personal rung. A treasury already above the new
ceiling keeps its surplus and can still be spent; donations wait until it is back under. Donations are irreversible, only the leader upgrades, and
disbanding destroys the remaining treasury with an audit entry.

A joint operation begins when the leader marks a discovered hostile player world in Galaxy Focus.
The leader's capital is frozen as the staging world and the mark expires after 24 hours. Mature
members may send any number of separately recallable waves; each keeps its owner's technology,
personal Hangar load and physical ownership. Support at staging is escrow and never defends the
leader's world. The strike can leave only when every support wave has arrived and the combined pool
contains a combat hull. A new target remains locked until every survivor or recalled wave is home.

Joint war shares the existing combat rules. It pays participants directly through surviving cargo,
so the ordinary 10% clan loot share does not apply. A head-count advantage changes only Dominion:
an outnumbering win is discounted and an outnumbering loss is amplified, while combat itself is
unchanged. A target held by a clan-supported line is priced by power rather than heads: the
support factor stands on the defending side (see Klan Savunma Desteği below). The target mark shares no sensor reading, and the combined fleet exposes the clan tag
only at the same exact-identity sensor threshold that would reveal an ordinary fleet. The system
creates five-person stories without creating a second technology or diplomacy game.

### Klan Savunma Desteği — the defending line (ruleset 15, owner decisions 2026-10-01)

The counter to the joint war. A clanmate whose world takes support (`SUPPORT` or `ESCAPE_SUPPORT`) can receive **support
waves**: a mature member (12 h) outside the newcomer shield sends combat ships from one of their
worlds, and the ships fight in the host's line against any raid — a single raider or a clan's
joint strike. Full rules: `docs/clan-defense-support-plan.md`.

- **Room.** Each world has a *Klan desteği* bay beside its Hangar, as large as that world's own
  Hangar room. Outbound and standing waves use it. The ships keep counting in the SENDER's
  personal Hangar and never in the host's (K1, K2).
- **Who may stand there.** The sender must sit within the host's ±1 tier band, checked at
  dispatch and again at the battle; a wave that drifted out goes home untouched before the
  fight (K3). Membership is checked at dispatch, arrival and battle.
- **Cost and time.** Round-trip fuel up front with no refund, the clan corridor's speed on the way
  out (the return flies the ordinary 10% lane), and a normal flight bay held until the wave is home
  (K8). A wave stays at most 12 h — 18 h from clan level 4, 24 h from level 8 — clipped to the
  season, and then flies home on its own.
- **Control.** The sender turns it back in flight (the normal recall rule) or calls it home any
  time after it lands; the host sends any wave back; closing `SUPPORT` sends every wave home after
  an inline confirmation (K7); switching only the retreat keeps them. Leaving or being removed from the clan sends a commander's waves
  home, both directions.
- **The battle.** Every supporter fights with their own live research and damage lots; the
  host's guns and Aegis cover the whole line. The host's home fleet, dock, recovery shield and
  stores are read from the host's own stack only.
- **Dominion (owner, 2026-10-02).** Only the host's Dominion moves; a supporter's never does.
  The support multiplies the host's OWN fight (its loot, its own losses, the attackers' losses)
  by `D = line power ÷ host power` (the host's ships and the guns that fire), capped at ×5: a
  host who loses loses ×D, a host who wins gains ÷D, and a wave of transports leaves D at 1.
  The supporters' lost ships are written at their value, once — never multiplied — so the
  attacker is paid for everything destroyed and the host pays for its guests' losses only once. Against a joint war the attackers' head count stays on the other side.
  The host's bay shows the factor its standing support sets, the raider's launch sheet estimates
  it from the probe, and the report states it. Season stats count each defender's own losses.
- **Information.** The probe shows the posture exactly and a separate *Klan desteği* reading
  (supporters, power band, ship band); the raider's launch sheet adds it to the enemy bar.
  Before clan level 2 incoming-attack warnings are never shared (K10); from level 2 the Klan
  Alarmı copies the host's own radar warning to the clan (below). Battle
  reports show the defending line; the raider also sees its starting roster when the shared battle-intelligence threshold is met.

### Klan Perkleri — the clan level as a perk ladder (F2, owner decisions 2026-11-10)

Full plan: `docs/klan-perkleri-f2-plan-2026-11-10.md`; the table is `@astera/rules` `clanPerks.ts`.
Each rung opens one perk the moment the leader raises it. None touches attack, armour or shields.

| Level | Perk |
|---|---|
| 1 | Klan Koridoru ×2 (from founding) |
| 2 | Klan Alarmı |
| 3 / 5 / 7 | Koridor ×3 / ×4 / ×5 |
| 4 / 8 | Uzun Nöbet: support stands 18 h / 24 h |
| 6 / 9 | Ortak Ocak: +1% / +2% production per active member |
| 10 | Altın Sancak (cosmetic) |

- **Corridor.** Only the first leg of a clanmate flight — aid, a support wave, a joint-war wave
  to the staging world — and it replaces the 10% lane there. Returns, fuel and the joint strike
  are unchanged. Clans of seasons dealt before the joint war have no level and keep the lane.
- **Alarm.** When a member's radar warns of a raid on a world whose support door is open, the
  host's own `incoming_fleet` payload is copied to every mature clanmate, once per raid. No radar,
  a closed door or a Death Star raises nothing. A wave sent from the alarm is tied to it, so the
  host reads who saw the call and when the first answer lands against the raid.
- **Ortak Ocak.** "Active" is an order given in the last 24 hours. The share multiplies the
  production rate last; storage ceilings stay nominal.
- **Zafer Kasası (E4).** A raid repelled by a supported line sends half of each resource of the
  wreck to the host's clan treasury, up to the treasury's room; the rest stays in orbit.
- **Visibility.** The clan screen shows the banner and the Katkı Defteri (each member's donations,
  support waves, alarm answers, aid and joint-war waves). A probe reads the target clan's level, so
  a raider sees the alarm and the corridor speed (E5). A held line's report names its hero (E3);
  the season recap counts a supporter's watches and repelled raids, and the clan ladder counts
  each clan's watches this season.
- **Clan room feed (E2).** The alarm, every wave sent, a supported defence's result and a rung
  bought are posted to the clan chat by the server, under the commander they are about. They are
  stored as a kind and its facts and worded in the reader's language; they never spend anyone's
  chat allowance.

## Competition — Dominion

```
raw battle value = secured loot from players + enemy permanent unit loss
                 − own permanent unit loss

battle transfer = raw battle value
Dominion        = sum of battle transfers
```

All three value terms currently count physical `Alloy + Crystal + Deuterium`. D208's
`Alloy + 2×Crystal + 32×Deuterium` production reference calibrates ships and the merchant;
it does not reprice the Dominion journal.

The defender receives the exact negative of the attacker's transfer. It is therefore **exactly
zero-sum per scored battle and across the season cycle, and only player combat generates it.** It
is deliberately uncapped and linear: splitting one realised exchange across several battles
cannot buy more score, and destroying a fleet built over a season can move a season-sized amount.
That is the stake promised by "the fleet is the bet." Merely sending a large fleet earns nothing;
only secured loot and permanent unit losses move the ladder, so it still rewards winning fights
*efficiently*, which is what scouting buys. D174 can carry a commander's existing balance between
MAIN and Silent Space, so one local room need not sum to zero at every instant.

It also **scores defence**: repelling a raid destroys the attacker's ships, which is Dominion
for the defender. A fortress that is never attacked scores zero; a fortress that is attacked
and holds, climbs.

A player who never fights scores exactly 0 and sits mid-table however rich they are — which is
why **no anti-turtle machinery is needed anywhere else in the design.**

Net worth survives as **Wealth**: displayed, never ranked.

The linear rule begins with ruleset v7. Earlier seasons and reports retain their recorded bounded
Dominion and are never repriced; a cycle never mixes the two rules.

## What the game tells you

**Personal notifications remain a closed list; public galaxy lifecycle has two explicit kinds.**
Seven from the single-world game —
`incoming fleet` · `raided` · `raid result` · `fleet returned` · `scan detected` ·
`probe report` · `unlock` — and six D97 added with colonies and the Death Star:
`strategic incoming` · `death star result` · `colony captured` · `colony lost` ·
`settlement success` · `settlement lost`.

Public events add `galaxy event started` and `galaxy event ended`. They are deliberately public,
actionable opportunity messages rather than personal surprises, and future event types reuse these
same two kinds instead of growing the enum per event. A convoy strike also writes one private
`convoy result` while its prizes are returning and one ordinary `fleet returned` on delivery; an
offline five-line recap coalesces those two rows by run id.

The test for admitting one: **it reports something that happened TO YOU, that you could not
have predicted, and that you can act on.** Nothing else passes it.

**And every one of them is a door (D121).** A notification names the surface that deals with
it, and where that surface holds more than one list it names the list too — "you were raided"
opens the Intel centre ON the battle reports, not beside them. A kind with no destination is
silent by construction: the row renders and the tap does nothing, which is how five of the six
D97 kinds shipped. The list above is asserted against the server's own enum, and the client's
routing table is asserted against the same list.

Release A permits factual return signals (2026-11-06 plan §6.6): starter repairs lasting at least
15 minutes notify at completion, coalescing only with another long repair due within 30 minutes; a system opening uses `system_open`. The first three mining
returns notify, later returns only when carrying a part. The next required repair becoming affordable
may notify once in 24 hours after three hours without activity, in starter and for seven days after
landing. Orders and collection refresh that appointment. Main-galaxy appointments follow the existing
building reward goals (Core, Refinery, Extractor, Store, Shipyard), without changing their prices.

An absence summary checks actual log events at 24 and 72 hours, at most twice for that absence;
an empty window sends nothing. An absence that began more than 72 hours before the phone was
registered is owed nothing, so enabling alerts never wakes a long-gone commander. The summary's text names the most important one or two actual events, then counts any remainder. On a device's local clock, 23:00–08:00 is quiet: only
`incoming_attack` and `shield_falling` pass; other free phone messages wait for 08:00. Purchased alerts always arrive immediately. Native permission is offered at the
starter farewell, with one retry on a later repair lasting at least 15 minutes. Web has no phone push.
Empty “we miss you”, generic storage-full messages and streak warnings remain excluded.

**The return summary precedes normal play.** Its factual entries lead to the relevant surface;
Signals remains available and flights remain visible on the strip. This supersedes D23's old
“no return overlay” sentence.

The **Galaxy Chronicle** is separate from private notifications. It remembers only public
state transitions from the last 24 hours: bombardments, Core tier crossings, isotope races
ending, wreckage appearing or being fully claimed, galaxy-event starts/ends, Dominion leadership
changes and the War, Consolidation and Sunset act boundaries. It never names who mined or salvaged, and never
records probes, research, cargo, composition, loot or launch intent. An entry may lead back
to a world only while that world still exists; an exhausted asteroid is history, not a dead
action button.

### Astera v2: looking at a base (owner, 2026-12-16 and 2026-12-26)

Code: `services/intel.ts` (`writeLook`), `services/v2/scout.ts`, `apps/web/src/v2base/ScoutScreen.tsx`, `VisitScreen.tsx`.

- **A probe** leaves a dated look: the layout, and estimated ranges for resources and ships.
- **A raid** leaves one too, as the base stood when the raid ended, with exact numbers. A fleet that scouted the base and
  turned home counts; one recalled from orbit before it scouted does not. No radar logs it.
- **A clan mate's base** opens live, without a probe: layout, fleet, resources, research. It shuts when either leaves the clan,
  and the two may not raid each other for 12 hours after that (`CLAN.ceasefireMinutes`).
- Traps and hidden towers show in none of the three. A visit also keeps back gems, capsules, ship parts and the line-up.

### Astera v2: abandoned bases (owner, 2026-12-26)

Code: `packages/rules/src/base2d/neutral.ts`, `services/v2/neutral.ts`, `services/v2/raidRules.ts`, `apps/web/src/v2base/launchPlan.ts`.
A base that belongs to nobody. Its layout, garrison and stores come from its tier and its id, so nothing about it is stored
but its rest. It gives no trophies and costs no shield.

| Tier | Command Center | Alloy, crystal | Deuterium | Rest after a star | Who may attack | At least | Per player | At most |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | 1 | 2,500 each | 40 | 2 h | KM 1 and 2 | 15 | 0.15 | 40 |
| 1 | 2 | 40,000 each | 200 | 12 h | everyone | 15 | 0.25 | 76 |
| 2 | 5 | 100,000 each | 300 | 12 h | everyone | 8 | 0.12 | 38 |
| 3 | 7 | 180,000 each | 500 | 12 h | everyone | 3 | 0.05 | 16 |

**Tier 0 is a new commander's first raid.** One ship keeps it, a Swarm, a Shield or a Sniper by the base's own seed (owner
2026-12-31); every other tier's ships fill 35 % of its hangars. The goal card leads the first three raids to a Swarm, a
Shield and a Sniper in turn, wherever such a base is open. With the tutorial's fleet (3 Swarms, 1 Bulwark, 1 Sniper) 32
battles against each took 2.94, 2.88 and 2.31 stars on average in the standard line-up and 2.69, 2.63 and 2.69 set down
by hand, never none (engine v5.3). It stands on the addresses v1 kept for its own commanders, close inside
the players' shell, spread out by the same farthest-point order. Its stored name is "Neutral T1-101" and up. Tier 0
never leaves the server, because every installed client reads tiers 1–3 only and would not open the galaxy: the wire
says tier 1, and `neutralBase.km` carries the real Command Center. Who may attack is checked at launch only
(`TARGET_LOW`): a commander who reaches KM 3 while the fleet flies still fights.

**The first raids fly fast.** Until a commander has fought three battles as the attacker, a fleet sent at an abandoned base at
full speed arrives in one minute and is home in one. A fleet that turned back unfought does not count. The fuel stays the
distance's. Over a player's base, or at another speed, the usual time holds: the defender's warning must not shrink to a
minute. From Command Center 3 on no flight is quick, however few battles were fought (owner 2026-12-31): the minute belongs to
the first steps. `raidMinutes` is the one rule for what the sheet shows and what the server flies; the base view carries the count
(`quickRaids`, 3 to 0).

**A raid is offered to a fleet that can win it, and the probe waits for its turn (owner 2026-12-31).** The goal card counts
the fleet by the hangar room of its ships and what is left of their hulls: under five Swarms' worth it sends the commander to
the Repair Yard (or to build one) when mending is enough, else to the Shipyard. Below Command Center 3 the probe key on every
world's sheet is shut until the first three raids are fought and the Radar Station stands, when the card asks for the first
probe; whoever has sent one before keeps it open. When the probe is home the card leads to its report, and the first report
says that the base can now be looked at (`nextGoal.ts`: `fleetNeed`, `probesOpen`, `LOOK`).

Measured over three galaxies of 81 commanders: the nearest tier 0 base is 1,780–1,792 units away in the median and
2,400–2,440 for the worst tenth. A round trip of the tutorial's fleet burns 8 and 10 deuterium, 12 at the very worst.

Missing bases open when a commander is seated, with one exception: a running galaxy that has no KM 1 base yet gets its first
ones only from `season open-neutrals --yes`, after the release has reached every server (a dry run without `--yes`; safe to run
again). From then on seating tops up all four sizes. A new galaxy opens with all four.

### Astera v2: auto attack (owner, 2026-12-26)

Code: `packages/rules/src/base2d/doc.ts` (`autoAttacks`), `services/v2/siege.ts` (`orbitOver`, `scoutOver`), `services/v2/raidPush.ts`,
`apps/web/src/v2base/autoRaid.ts`.
A fleet waits ten minutes over its target for its commander. If nobody takes command, it attacks on its own; it used to fly home
unfought. The commander can turn this off in the base (`autoAttack` in the base document; absent means on), also while the
fleet flies or waits: how the switch stands when the ten minutes are up decides.

- **A look counts as no command.** A commander who scouts and sends no plan in the 165 seconds they have does not lose the raid
  either: the fleet attacks from that look. Recalled by hand during the look, it comes home.
- **The battle is an ordinary one.** Same engine, same loot, trophies, shields, daily limits and rewards. The fleet stands in the
  ready line-up, on a side drawn by the raid's seed, and gets no orders; its battle capsules come home unused. Attacking a
  player shortens the attacker's own shield as always.
- **It lasts as long as it lasts.** The server fights it once at the start to know its length and settles it at that moment, not
  before. Until then its commander may join at any time: from then on it is a battle led by hand, with orders and with the rule
  that 30 seconds of silence hand the rest to the fleet. Without joining, no order is taken. The battle never opens by itself on
  the commander's screen; only one who was lining up when the look ran out goes straight into it.
- **The result waits.** One card, on the base and in the galaxy, tells how it went until the commander opens or closes it.
- **When it cannot attack, it flies home** and the battle log says why: the target rests, is under a shield, or now belongs to a
  clan mate; anything else reads as a wait that ran out. While somebody else fights there, the fleet's clock stands still.
- **The defender is never told** that nobody led the attack: not in the raid list, the log, the replay or a push, and the galaxy
  shows the fight as long as any other.
- **Led by hand, only what stands on the field fights** (owner 2026-12-31). A ship left on its card stays out of the field and the
  siege, the Commander Ship too, and flies home as it came: no loss, no wound, no XP. One ship of the fleet must stand on the
  field; the Commander Ship does not attack alone. The time to line up over, what is placed attacks; with nothing placed the
  whole fleet attacks on its own in the ready line-up.
- **The ready line-up** puts the toughest ships of the attacker's front rank first and in the middle, by hull points. The home
  fleet's line-up is unchanged: its places are not stored with a battle, so they may only change with the engine's version.

### Astera v2: the real revenge (owner, 2026-12-26)

Code: `packages/rules/src/base2d/trophies.ts` (`REVENGE_MS`, `opensRevenge`), `services/v2/raidRules.ts` (`openRevenges`,
`assertBaseRaid`), `services/v2/raids.ts` (`openOrbit`, `clearTheSky`, `raidLog`), `services/v2/siege.ts` (`orbitOver`),
`apps/web/src/v2base/raidModel.ts` (`revenges`).
A raid that took a star or resources opens its raider to the commander they raided for twelve hours: the raider's shield, guard
and Command Center level do not stop that fleet. A defence that held and lost nothing opens nothing, nor does an early quit.

- **It opens three doors and no other.** Three fights a day with one player, clan mates and the twelve hours after leaving, a
  friendly battle's day, the early quit's bans, Silent Space, one attacker at a time and the rocket at home stay as they are. A
  strategic weapon still meets the shield.
- **One raid, one revenge.** While a right stands, a fleet sent at that raider is the revenge, shielded or not; of several rights
  the one that ends first is used. It is spent by the battle. A fleet that comes home unfought, whoever turned it, gives it back.
- **No revenge for a revenge.** The battle itself is an ordinary raid: loot, trophies, the shield after it, the defender's radar and
  siren, and the cut of the attacker's own shield. The fleet may also attack on its own.
- **The clock is read at launch.** A right that runs out in flight does not turn the fleet home.
- **Nothing is stored but the raid a flight avenges** (`missions.avenges_raid_id`); whether a right stands is read from the flights
  and raids. So an older server that turns a revenge home at the shield leaves the right whole.
- **Only the two commanders know.** The victim's log row says until when, both see that a battle was a revenge; the galaxy's
  shared answer says nothing and draws the shield as always.
- **On the base** an unread raid that may be avenged takes the goal card's place at every Command Center level; then come a reward
  to take, the road below level 3 and the day's job from level 3 on.

### Astera v2: three small jobs a day (owner, 2026-12-26)

Code: `packages/rules/src/base2d/daily.ts` (`DAILY_JOBS`, `dailyReward`), `services/v2/daily.ts`, `routes/dailyQuests.ts`,
`apps/web/src/v2base/nextGoal.ts` (`cardPlace`), `apps/web/src/screens/DailyQuests.tsx`.
Every day the same three: one raid, two mining flights, one probe. Each finished job pays a small reward, taken by hand, once a
UTC day. It pays for the act: no Honor, no gems, no streak, no notification, and a missed day costs nothing.

- **What counts** is read from the rows the game keeps anyway. A raid: a battle that ended that day, also a lost one, an automatic
  attack and a revenge; not an early quit, a fleet turned home unfought, a friendly battle or the challenge. A mining flight: it
  reached its asteroid that day and dug something; not one recalled or one whose rock was gone. A probe: sent that day; not one the
  game cancelled. A battle begun before midnight belongs to the day it ended.
- **What it pays** follows the base as it stands at the claim, and never passes 30 % of what the act itself can bring home (owner
  2026-12-22). The raid: an hour's production of each metal, at most 30 % of the rocket's hold. The two flights: 30 % of two full
  holds. The probe: 30 % of the rocket's deuterium. A building that is missing counts as level 1. A full store still takes it.
- **The day turns at 00:00 UTC**, by the server's clock. A reward not taken by then is gone, and the Wiki and the tab say so.
- **Where it shows:** on the base's one card from Command Center 3 on (a finished job's reward below that level too), and under
  Daily on the Rewards screen. The raid and the probe lead to the galaxy with nothing chosen: the game names no base.
- That it brings commanders back the next day is an assumption, to be measured after the release.

### Astera v2: teaching battles (v2 growth phase 11, 2026-12-26)

Code: `packages/rules/src/siege2d/lessons.ts` (`LESSON_IDS`, `lessonSetup`, `lessonReward`, `lessonStates`), `lessonBases.ts`,
`services/v2/lessons.ts`, `routes/v2/lessons.ts`, `apps/web/src/v2base/LessonsPage.tsx`, `lessonModel.ts`. Measured by
`tools/lesson-difficulty.ts`; the bounds are held by `packages/rules/test/siege2d-lessons.test.ts`.
Six fixed battles beside the weekly challenge, opened one after another, each with a fleet on loan and each about one thing. One
star wins one; each is played as often as one likes.

- **The bounds:** the standard line-up from the first side without an order wins at most 30 of 100, the same with the lesson's one
  thing done right at least 85. A line-up set down by hand without a thought stays within the 30 too, as the phone has no standard
  one. They hold for the engine version the test names: a new engine is measured again, and a lesson that fails is built anew,
  never the battle's rules. On v5.1, 100 runs each (thoughtless; one row and a row a card by hand; learner): 0; 0, 0; 100 —
  0; 0, 0; 100 — 8; 22, 14; 100 — 0; 0, 0; 100 — 5; 4, 6; 90 — 0; 0, 0; 100. The first three end in 57, 87 and 77 s.
- **Nothing tells the solution:** not the name, the line, the result or the Wiki; no word on how hard it is. What is lent is shown.
  How each is won stands only in `packages/rules/test/lessonPlays.ts`, which no phone receives.
- **Fought on the phone, decided by the server:** a won battle's line-up and orders are sent, and the server wins it again on its
  own setup before it counts. No battle stands open on the server; a win the server does not hear waits on the phone, never
  hides the list and is sent again. One it refuses is said once. A lesson won before is not told and not fought again.
- **The reward** is taken by hand, once an account and lesson: 15 % of the rocket's hold in the two metals as it stands then, and
  2, 2, 3, 3, 5, 5 gems. A full store still takes it, as a daily job's.
- **It counts for nothing else:** no daily job, no trophy, no quick raid, no ranking; no card, no push and no opening by itself.
  The key on the base wears a gift only while a reward waits.

### Astera v2: clan help (v2 growth phase 12, owner 2026-12-26)

Code: `packages/rules/src/base2d/clanHelp.ts` (`HELP`, `helpMs`, `openToHelp`), `services/v2/clanHelp.ts`, `clanHelpReads.ts`,
`routes/v2/clanHelp.ts`, `apps/web/src/screens/ClanHelp.tsx`. That it brings a clan to life is an assumption; it is not measured.
Every building upgrade that takes longer than 10 minutes shows itself to the commander's clan; nobody asks. One key helps with all
of them, the one that ends first in front.

- **A touch** takes 3 % of the upgrade's whole time off its end: at least 1 minute, at most 60. A mate touches an upgrade once, at
  most four mates touch one. So an upgrade over about 33 minutes loses at most 12 %, a shorter one up to 4 minutes.
- **Ten touches** a commander and UTC day at clan level 1, one more at every second level, 15 at level 10 (`clanHelpTaps`), counted on the server. One that shortened nothing costs none: finished, helped by four, or
  helped before.
- **Out of it:** research, ships, parts, clearing. The helper gains nothing, on purpose: a prize would make the touch a duty.
- **Who:** both past the clan's adaptation time. A base under attack is helped like any other. Who leaves the clan keeps their name on
  what they helped with.
- **What a mate's phone receives** of a base here: name, building, level, end. The helped commander sees who helped and by how much on
  the building's card. A visitor of the base sees no helpers.
- **Told in the game** (owner, 2026-12-29): one line under the top bar, "Selin and Mira shortened your upgrades by 12m", on entering and while
  playing; no push, no chat, no log. It sums every help since the last line, on finished levels too, and names two mates and counts the
  rest. Helps within 3 seconds make one line. It waits for a battle, a lesson, a call or an open dialog. A tap goes to the building when it
  is one. The mark of what was told is on the phone (`HelpNews.tsx`): a phone without one begins from now.
- An upgrade is named by its building and the level it goes to: a level is reached once and never lost, and v2 has no cancel.

### Astera v2: the clan's week and level (v2 growth phase 13, owner 2026-12-26)

Code: `packages/rules/src/base2d/clanWeek.ts` (`CLAN_WEEK`), `services/v2/clanWeek.ts`, `services/v2/deeds.ts`, `routes/v2/clanWeek.ts`,
`apps/web/src/screens/ClanWeek.tsx`, `ClanLevelUp.tsx`. That a common goal keeps a clan together is an assumption; it is not measured.

- **Points:** a raid 3, a mining flight 1, a probe 1; at most 12 a commander and UTC day. The same deeds under the same conditions as the
  day's jobs (`deeds.ts` counts for both): a battle over a pirate fleet is a raid, an early quit is none, a probe counts as it leaves.
- **The week** turns with the weekly challenge, Monday 06:00 UTC. A deed belongs to the week and day it ended in.
- **The target:** 24 a member of the week's first moment, for two at least; a clan founded in the week is asked for the days that are left.
  Who joins later adds work, not target. Only what was done while in the clan counts; it stays when the member leaves.
- **Four steps** at 25, 50, 75 and 100 %. Each pays every member with at least one point that week, taken by hand: 10 % of the rocket's
  hold in the two metals, the last 15 % and 5 gems, by the taker's own base at the taking and over a full store. Last week's can be
  taken one week longer, also after leaving or disbanding: what was full while they were there. An account takes a week's step once.
- **The level:** a week with all four steps raises the clan by one, to 10 at most, and it never falls. It gives the tag's metal (3, 6, 10)
  and the touches of clan help, never strength. The old game's ladder (`CLAN_PERK_LADDER`) does not run in a base galaxy (`clanPerks.ts`).
- **On the server** points are counted at every read and never stored. `v2_clan_weeks` keeps the target, the filled steps (they never empty)
  and the level given; the first who looks after a step is full writes it under the clan's row. The reward is paid under the base's lock.
- **On the screen** nobody is told they did too little: the crew's points stand as figures, and a step without one's own work says what opens it.

### Astera v2: signals near the base (owner, 2026-12-26)

Code: `packages/rules/src/base2d/signal.ts` (`SIGNAL`), `services/v2/signal.ts`, `routes/v2/signals.ts`, `apps/web/src/galaxy/BaseSignals.tsx`,
`SignalFocus.tsx`, `screens/BaseSignalHud.tsx`. The old game's unknown signal (`services/unknownSignal.ts`) shares the table and the
worker's clock and is unchanged.

- **What it is.** The Radar Station finds one signal at a time: the first 2–10 minutes after its first level, the next 2–4 hours after the
  last one. A signal stays 2 hours. A base that had a radar before the release hears its first within 2 hours. None in Silent Space.
- **What the radar tells.** Level 1: that it is there. Level 2: what it is. Level 4: how much. The server leaves out what the level does not
  read; an open signal is read further the moment the radar rises. A radar under upgrade keeps its old level.
- **What is in it.** Cargo 55 %, a fuel tank 20 %, an abandoned ship 10 %, nothing 15 %, fixed when it appears. A base's very first signal is
  never empty (2026-12-27). Cargo is 0.8–1.6 of the Prospector's hold as it is at departure. The average stays at 70–110 % of one hold
  from Command Center 2 to 7, held by a test.
- **Where it is told.** In the galaxy: its marker, its chip and its card. On the base: a count on the dock's Galaxy key while the Prospector is at
  home, until the card has been opened. What was found is a toast the moment the Prospector gets there.
- **The one Prospector.** It goes to a signal or to an asteroid, never both. It flies at a search pace of 225 units a minute, 4–12 minutes
  one way. Once under way the signal cannot expire. Called back, it comes home empty, and the signal stands
  again for what is left of its two hours unless another one has appeared (2026-12-29); its news tells nothing of what it holds.
- **Coming home.** What the stores cannot take is lost, and the card says so before the flight. An abandoned ship arrives with 30–60 % damage;
  with no room in the hangars it is broken up for 30 % of its price.
- **Others** see the Prospector's flight as any other, not what it found. The day's mining job does not count it.

### Astera v2: roaming pirate fleets (owner, 2026-12-26)

Code: `packages/rules/src/base2d/pirate.ts`, `BattleInput.fieldOnly` (`siege2d`), `services/v2/pirates.ts`, `season open-pirates`,
`apps/web/src/galaxy/PirateFleets.tsx`, `PirateFleetFocus.tsx`, `screens/PirateFleetHud.tsx`, `v2base/MotherShip.tsx`. The old game's
pirates (`pirateField.ts`, `pirateRaid.ts`) are something else and unchanged.

- **What it is.** Up to three fleets stand in a galaxy, one of each strength: small Command Center 2–3, medium 4–5, large 6–7. Each stays
  2–4 hours, leaves, and the next of its strength comes 1–3 hours later at another free address. Time the server was down does not add up.
- **What is told.** Everything, to everybody, without a probe: ships and levels, line-up, cargo, the time it leaves. No word on whether
  it can be beaten.
- **The battle.** The field alone. Won when the pirates have nobody left; time out, an early leave or both sides gone is a loss. No stars, no
  destruction, no trophies, no revenge, no share film. The automatic attack fights it too.
- **What stays.** Ships the pirates lose are gone for the next commander; their cargo is not. Both sides gone: the fleet is over, nobody is paid.
- **Strength** (owner, 2026-12-29): `PIRATE_FILL`, 35–45 % of the hangars of a base at its level. A mixed fleet of the same level that fills half
  its hangars wins 64.5 % at Command Center 2 and 70.5–78.5 % from 3 to 7 (engine v5.1, 200 battles a level).
- **The cargo** (owner, 2026-12-29: less than a full base gives), alloy and crystal each / deuterium: KM 2 2,000 / 30, KM 3 13,000 / 50, KM 4
  30,000 / 90, KM 5 65,000 / 150, KM 6 85,000 / 200, KM 7 130,000 / 300. The metal is tied to the price of the pirates' own ships, as in v1;
  the deuterium pays the way of half a fleet over about 11 to 20 minutes. A bigger commander takes less, as over an abandoned base.
- **One attacker at a time.** A flight that would arrive after it leaves is refused with the reason. When its time comes while somebody is over
  it or fights it, it goes when that is done.
- **It counts** for the day's raid job; not for the Command Center's raid step (that asks for a star) and not against the three quick raids.
- **Opening.** Nothing appears before `season open-pirates`. Its world's kind (`PIRATE`) never goes out in the galaxy's `planets`: an installed
  client that does not know it could not read the galaxy. They travel in `pirates`.

### Astera v2: notifications (owner, 2026-12-24)

Code: `services/v2/defenderPush.ts`, `services/v2/raidPush.ts`, `apps/web/src/lib/reminders.ts`, `apps/web/src/lib/pushAsk.ts`.
Everything here is free. It replaces, for v2 only, the paid attack alert (2026-10-30) and the single question after the first
fleet (2026-12-21).

**The question.** Android shows its own permission question twice at most, so the game asks first and only a yes opens
Android's. Three moments, each once per phone and never two in one visit: the first welcome gift is put away; the first build of
15 minutes or more, or the first fleet; the return to a base that was raided meanwhile. Each answer is recorded with its moment
(`alert_permission`, `subject`).

**What is sent.**

| What | When | Who sends it |
| --- | --- | --- |
| A build, research, ship line or fleet is done | At its end | The phone |
| Builder drones are idle | 45 min after leaving, if nothing builds and no job ends within the hour; once in 24 h | The phone |
| Refineries are full | When the last collector fills (12 h from empty) | The phone |
| The next welcome gift is ready | 20 h after the last one | The phone |
| Your base is waiting / is safe in Silent Space | Day 3 / day 7 after leaving, then nothing | The phone |
| A fleet is heading for your base | When the base's Radar Station sees it; a base without one is not told | The server |
| Your base was attacked, with the raider and the loss | When a battle was fought, radar or not | The server |
| Your fleet is over its target | At arrival. With auto attack off, also one minute before it leaves | The server |
| Your fleet has fought on its own, with its stars | When that battle ends, if its commander did not join | The server |

A fleet standing in orbit is never announced to its defender.

**Night.** 23:00–08:00 on the phone's own clock is quiet. "Heading for your base" is dropped, the rest waits for 08:00 as one
message per sender: the night's jobs as a count, the night's battles as a count with their summed loss. Only the player's own
fleet rings at night, over its target and after its own battle: they sent it minutes ago.

The times are a first estimate, not measured: no reliable comparison of 30 and 60 minutes was found. `alert_opened` carries the
kind of each tapped reminder (`remind.idle`, `remind.gift` …) to set them by.

## The unlock cascade

No tutorial exists. Each system unlocks at the moment the player feels its absence:

| The feeling | Unlocks | Trigger |
|---|---|---|
| "I want to do something." | Fleet + Attack | t = 0 |
| "Where did his fleet go?" | **Telescope** | First fleet resolves — win *or* lose |
| "Was someone poking at me?" | **Radar** | First incoming scan or attack |
| "I can't tell if he's rich." | **Explorer** | First ambiguous telescope reading |
| "I don't want to be seen." | **Veil** | First successful scan against you |
| "I can't run all of these." | **Orbit slots** | First slot at Core L1; next at L9 |

The telescope unlock fires on the first battle resolving *either way*. Losing your first fleet
and only then being handed a telescope is the better lesson.
