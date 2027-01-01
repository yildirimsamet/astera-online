# Interface architecture

How the screens are built and why. Sits under `game-design.md` and `decisions.md`, above the
code. Read with `visual-design.md`, which governs art rather than layout.

**The galaxy is the shell (D20).** Everything here is what opens *over* it.

## The five findings this rests on

1. **Progression UI is a state machine, and the states must be visible.** Every purchasable is
   in exactly one of four states — owned/complete, affordable, unaffordable, locked — and the
   standard failure is collapsing any two of them. A player who cannot tell "I already have
   this" from "I cannot have this yet" cannot read their own progress; one who cannot tell
   "I can't afford this yet" from "this needs something else first" cannot plan.
2. **Preview before commit.** Show what a node *will* give before it is bought, and the tier
   beyond that. A tree that only displays what you own is a list of receipts.
3. **Progressive disclosure.** Reveal by stage and by demand, rather than stacking four
   categories and sixteen rows into one column.
4. **Density needs structure.** Tabs, bands and a recommended path are how a dense game stays
   readable on a phone.
5. **Caps pace sessions, and the honest version shows the waste.** The dark-pattern version
   pushes a notification; the honest one is on screen, in-app and factual: *this is full, and
   you have thrown away two hours.*

## The four questions every surface must answer

Owner instruction, and they outrank aesthetics on every screen in this game. A surface that
fails one of these is unfinished however finished it looks — and the failure is usually
invisible to whoever built it, because the builder already knows what the number means.

### 1 · Clarity — does the player understand this?

Putting a value on screen is not the same as making it understood. Beside every figure a
player is meant to act on, they need to be able to answer:

- What does this represent?
- Is a big one good?
- How does it compare to MY equivalent?
- What else is it related to?
- Which decision am I supposed to use it for?

*The worked example this rule was written from:* a probe reported "Defence value 11,400 –
13,900". Correct, sourced, aged — and it is `fleetValue(homeFleet)`, a figure in resource
units that nothing else in the game ever expressed the player's own fleet in. There was
nothing on any screen to compare it against, so it was trivia with a provenance stamp.
`ForceCompare` exists to put both sides on one axis. **A number with no second number is not
information.** (D183 made the band `combatValue` — what can fire. D199 found the axis still
answered nothing: it names the unit Firepower on every surface, states the reader's own world in
it, and draws where the wing stops clearing and breaking the wall, from the battle engine.)

### 2 · Predictability — can the player anticipate the outcome?

They do not need certainty. This game is *built* on not having it, and a screen that answered
"will I win" would end the bet the core loop is made of. But an outcome nobody can estimate
is indistinguishable from a random one, and it makes the whole intel layer worthless: nobody
pays for a reading that does not narrow anything.

The line: **the player must be able to form an expectation and be wrong about it.** Give the
inputs and the rule; withhold the answer.

### 3 · Decision support — do they hold what they need to choose?

Rules must be discoverable *where they are used*, in the amount needed *at that moment*. The
two failure modes are equally bad:

- **Too much** — a twenty-page wiki, or every rule on every card.
- **Too little** — dropping the player into a system with no explanation at all.

Progressive disclosure is the answer: the row states the fact, the sheet one tap deeper
states the rule. *The worked example:* the counter cycle decides every fight in the game and
its multipliers appeared in exactly one place — the battle report, after the fleet was
already lost. A rule taught as a post-mortem is not decision support (D124).

And the adjacent case: **a player must be able to sense why a feature exists.** If a mechanic
leaves them asking "why am I doing this", the answer to *what does it get me* and *when
should I use it* is missing from the surface, not from the player.

### 4 · Interaction cost — how much work is this to use?

Scroll is a cost. So is a tap, and so is a screen change. Ten items a player wants to
COMPARE, at one screen each, is a different product from the same ten at two screens.

On a 350-wide phone, density and screen economy outrank decorative whitespace — but not
blindly: **space must carry a purpose.** The 74px art socket earns its height (a render at
40px reads as a favicon); a paragraph under a collapsed band does not.

### The question behind all four

**Does this interface SHOW, or does it HELP?** An interface can present every fact a player
needs and still leave them unable to decide, and that is the state this project's screens
were found in. Showing more is not helping more.

## What folds, and what never does

The three surfaces reworked under the four questions — the ship lists, the colony route,
the intelligence gaps — all reached the same division, and it is the rule for the next one:

| Never folds | Folds by default |
| --- | --- |
| The fact itself (what is missing, what is standing there) | The argument for why it matters |
| Any control, and any refusal printed on one | Explanatory prose about a step |
| A requirement or a price | A step the player is not standing on |

**A cost is never behind a tap.** The colony route's first fold hid the founding requirements —
two Couriers and their alloy — on step three, where a commander standing on step one would not
meet them until the race had already opened. `focus-actions.test.tsx` is named for exactly that
("so the claim cannot reveal a surprise cost"), and it caught it. Folding prose is where the
height is won anyway; folding a price buys a line and costs a decision.

**A control for something the commander does not own takes no row at all.** I1 says an
unavailable action stays visible with its reason on it — and that is about a gap the player is
*about to close*. "No ready Death Star" to somebody who has never built one is not a gap; it is
a full-width slab announcing an absence. The moment a strategic asset exists in any state the
control returns, because from then on its refusal is actionable.

## The rules this sets

Commander identity is always `accounts.displayName`. Galaxy labels and focus
surfaces lead with the commander username; planet names are secondary location
copy. While that commander has an active clan, every public identity surface leads
with the immutable clan tag in the same form: `[TAG] DisplayName`. This includes the
label above a world, Signals notifications and the Dominion leaderboard. Intel and
reports follow the same order without widening their existing fog projection.

### I0 · Strategic state is read from shape before copy

The disc uses one persistent visual grammar wherever ownership can change: a cyan diamond
means your protected capital, a cyan triangle means your colony, a four-tick reticle means
every world controlled by a marked Rival, green means a neutral claim is open, and red
cracks/smoke mean a world is in Death Star recovery. Labels repeat the world kind and state,
but they are confirmation rather than the only explanation.

**A commander may keep up to five Rival marks, and each keeps its own colour** (D183). The
reticle, the world label and the menu row all draw from `RIVAL_COLOURS` off the mark's stored
SLOT, so the colour is what tells five marks apart everywhere they appear — a mark whose hue
came from its position in a list would be a different bookmark every time an unrelated one was
cleared. None of the five is a colour the disc already spends: green is a clanmate and an open
window, cyan is your own worlds, and the recovery red is its own alarm.

Ownership also reads as topology (D122). Thin, curved white filaments join a commander's worlds
whenever one of them is focused; focusing a neutral world draws none. The shape is a STAR from
the capital, which says the true thing — a colony belongs to a capital — and where the capital
has not been found it is a nearest-neighbour CHAIN instead (D183): the relationship is public on
every world, only the centre is not, and a chain claims no hierarchy while a star hung off a
colony would. These filaments are the only white connectors on the disc. Telescope
watches remain silent and spatially unmarked: their targets are listed in Intel, never tethered
to the observing world on the map.

A neutral focus always shows the complete three-beat route — win one decisive ordinary raid,
let the claim open automatically, then dispatch the colony fleet. The first step asks only for a
raid fleet: Haulers, founding cargo, a colony slot and a flight bay are not raid requirements.
Those settlement-only requirements are grouped inside the third step even before the raid, so the
route can be planned without implying they must be carried into combat. Tapping any requirement
badge opens a short explanation immediately above that badge for two seconds; the badge remains a
real keyboard-focusable button and the explanation is announced to assistive technology.
Every foreign world exposes Death Star devastation. A foreign colony
shows the two-impact capture route; a recovery colony adds the live capture deadline and whether
the ready Death Star can arrive inside it. A capital explicitly says that impact destroys stock,
fleet and levels but can never transfer control.
Unavailable actions stay visible with their reason instead of disappearing.
The settlement control names its first unmet requirement directly — colony slot, flight bay,
Hauler, founding cargo, arrival window or origin recovery — rather than relying on a disabled
state or colour-coded chips. While a neutral claim is open, the panel also states that another
ordinary raid is still possible but does not extend the claim, and that a Death Star impact
clears the claim and starts recovery instead of settling the world immediately.
The final launch opens a confirmation sheet naming the target, two Haulers, founding cargo,
fuel, arrival time, claim deadline and the fact that the flight cannot be recalled.

Focus is a two-tap spatial interaction for every object, including the commander's capital and
colonies. The first tap selects and zooms/follows it; a second tap on that same object expands its
detail. On a controlled world that second tap instead opens planet management. Tapping a
different object always starts again collapsed. Focusing a controlled destination makes it active
but preserves the previously active world as the source of a dedicated transfer route.
That owned-world detail names origin and target and leads directly to craft/resource selection;
it is not the hostile intelligence dossier. If the controlled world was already active, the first
tap still focuses it but the bottom rail stays entirely hidden because source and destination
would match. Choosing a world from the header's active-world dropdown is the same focus
instruction: it activates and frames that world, clears the old camera subject and keeps the
bottom rail hidden.

Colony management places **Abandon colony** below the planet overview. The first
tap opens a named confirmation explaining what stays, which ships move home,
cancelled work and the irreversible ownership change. Confirmation remains
disabled while conditions are checked or blocked. The sheet lists each reason and
offers **Check again**; hidden incoming flights expose only a general flight
reason. Successful abandonment removes the colony and selects the capital.

Storage capacity is not a hostile state. A full Alloy or Crystal meter keeps its
resource hue and closes with a hard end-cap; threat red remains reserved for an
attack, disruption, recovery or another state that can harm the commander. The
word "full" may confirm the shape, but it may not be the only way to read it.

### I1 · Locked reads as locked — art desaturates, copy does not

**The artwork carries the state; the words carry the promise.** A locked item's art is
desaturated and dimmed behind a lock; its name, its payload line and its requirement stay at
full strength, and the requirement is a button that takes you to whatever unlocks it.

**Owned or complete never reads as locked.** Its art remains in full colour with no badge or
success tint. Its terminal control keeps the same quiet, dashed hardware treatment as a lock
control but carries an open-lock glyph and the owned/max/complete label. A real unmet
prerequisite carries the closed-lock glyph. It has no prerequisite copy, price shortfall or
route forward. This applies equally to a satellite bought once, an instrument at the end of
its table and a completed Frontier project.

**Available but not owned is quiet, not locked.** Its art is greyed to say “not yours yet”, but
there is no lock mark because the player can buy it now. Only a real unmet prerequisite adds
the lock. Once an item exists at any level its current art is full colour; the next tier remains
the thing being offered.

This reverses an earlier rule that nothing is ever greyed out. That rule aimed at a real
failure — fading a whole row to 45% deletes the ambition the game runs on — and overcorrected
into a screen where a Bulwark you cannot build looked exactly like a Wasp you can, so the
player concluded they already had everything.

### I2 · Four player goals, four tabs, fixed order

`Production · Intel · Defend · Fleet` (`Üretim · Bilgi · Savunma · Filo`), always in that order, as a segmented control rather than a
scroll. **Order is fixed because a control that reorders itself destroys muscle memory.** An
item lives where a player would look for its outcome, never where the code stores its type:

- Production: Core, Refinery, Extractor, the production Foundry and the Vault.
- Intel: Uplink, Telescope, Radar and Veil.
- Defend: Aegis and all three ground batteries.
- Fleet: Shipyard, Derrick, Beacon, research and every mobile hull.

The four satellites therefore no longer sit together. Their shared constraint does: an orbit
rack remains visible above the category content, names every occupied socket and states that any
satellite consumes one of the same scarce slots. This preserves the identity choice without
making a player learn that an Aegis shield is somehow an orbital concern.

**Strategic hardware and its two capacities (D206, owner 2026-10-01).** The Death Star forge and
the anti-strategic battery use `display: none` only while `FEATURE_FLAGS.STRATEGIC_CRAFTING_ENABLED`
is false; it is on. The Death Star Protocol is retired — Core 12 and Shipyard 5 are the weapon's
whole door. The Strategic band holds the two capacities as ordinary research: the Stockpile takes a
world's pad from one weapon to two, the Interception Grid from two charges to four. A full pad does
not go quiet: it names the research that raises it and opens it on the map. The strike sheet reads
the newest probe — ready charges ("N must arrive together") and, on a colony, loyalty as hits.

**Nothing on the bar gives advice.** A pip used to mark whichever problem the situation engine
ranked highest, and it was removed by owner decision (D56a): the tabs say what they ARE and the
choosing is the player's, rather than a second opinion sitting beside whatever else is on
screen. What survives of the ranking is which tab the screen OPENS on — a default, not a
recommendation.

**Where a tab holds more than one kind of thing, a BAND separates them** (D26). Reach carries the
Shipyard, the Hangar, hulls that fight, craft that carry and one that mines. Those distinctions used
to be prose between the cards, which is prose nobody reads while scrolling. A band is a short label
and one clause of rule, and it is the only sub-heading level these surfaces have.

**Research is not on this sheet** (D140). It was, while a project was a per-planet permission and
there were four of them. D134 made the levels the COMMANDER's — held once, applying to every world at
the same time — and there are fifteen, so it became the one thing on a per-world screen that was not
about that world. It has its own surface, reached from the menu beside the account, the intel and the
clan. Two rules there are worth restating because they are what the move was for: the row list is
DERIVED from the rules package rather than hand-written, because five separate tasks had shipped
ladders the server priced and no control could buy; and a shut card states its reason. The screen
draws the commander's own three-slot Research lane and explicitly says that every world's
Construction and Yard lanes keep running separately.

### I2b · Every card answers "what is this" before "what does it cost"

A two- or three-word **tag** sits directly under the name on every purchasable card. It is not
the role sentence and must never collapse into it: the role argues a decision and is read by
someone choosing; the tag identifies the object and is read by someone scanning fourteen cards
trying to work out which is which. The bar is a twelve-year-old, taken literally — no jargon,
no mechanism, and if it needs a comma it has turned into a role.

### I2c · An action control may shrink; it may never be clipped

The button's width is its content — a shortfall in two resources is three times the width of
the word RAISE — so it is `flex-shrink: 1` with `min-width: 0`, and the SHORT state stacks onto
two lines rather than growing sideways off the card. The failure this replaces was a price
rendered with its last digit cut off, which is worse than no price: it is a wrong one.

### I3 · Every item has a detail sheet, and only the sheet commits

Tapping any row — building, instrument, satellite, research, ship or ground battery — opens the
full picture: what it is for, its current state, the next outcome, later levels or related
milestones, requirements, exact price and the button. The row never commits directly. Buying
from the sheet gives a purchase weight now that construction is queued: the weight comes from a
considered commitment and a visible before-and-after, not from hiding information in a dense
list.

The compact row is a scanner, not the full argument. It carries one render, name and tag, current
state or the primary next delta, a compact price/status, and an explicit detail affordance. The
role sentence, stat block, future ladder and commit control live in the sheet. Repeating them
under every row is text doing the art's job and makes comparison slower. Strategic hardware
follows the same hierarchy: an unbuilt Death Star lives in Reach with the other projects, while
a building, paused or ready one rises above the tabs because it has become live planetary state.
Its counter lives on DEFEND and not beside it (D140): a weapon you build to send is a fleet
project, and a charge that fires along your own radar circle is defence, next to the shield and the
guns where a player looks for "what stops one of those".
Its plate is premium through mass, material and silhouette; strategic red remains a small danger
signal rather than filling the whole card.

The permanent resource strip and Works use the same three-member order everywhere:
Alloy, Crystal, Deuterium. All three stores retain exact spendable figures without
ellipsis, and all three Works vessels remain visible even at zero so a Prospector
return cannot appear to land in an invisible pool.

Any ship quantity committed from a build or combat launch sheet uses the same
four-part control: minus, a read-only exact figure, plus and Max. Minus and plus
move by one, including for large fleets; fixed rungs may not make an intermediate
quantity unreachable.

### I3a · The press that spends is never also the press that chose

Owner report, twice in one message: *"Queue'daki bir item'ı iptal ederken onay modal'ı çıkmalı,
kaynağın yarısının gideceği bildirilmeli"* and *"ölüm yıldızı yollama butonuna da onay gelmeli,
yanlışlıkla"*.

I3 says the row scans and the sheet commits, and almost every surface obeyed it — a raid picks
its fleet on a sheet, a settlement states its convoy on one. Two controls did not, and both
destroyed something permanently on one tap of a small target:

- **The queue's cancel** is a 20px glyph in the corner of a build segment that is itself
  pressable, and it burns half of what the order cost (`BUILD.cancelRefund`). The figure lived
  on a `title` attribute — a hover tooltip, on a game budgeted for a phone — so on the target
  device the price was not merely unconfirmed, it was never on screen at all.
- **The Death Star strike** is the most expensive single action a commander takes and consumes
  the weapon, offered as one slab in a wrapped row of four whose neighbour is an ordinary raid.

The rule: **if there is no surface between choosing a thing and spending it, that surface is a
`Confirm`.** It is an ordinary `Sheet` — same entrance, head, scrim and commit slab — because it
IS a decision surface, and one arriving as a browser dialog would be its own inconsistency.

It states what is DESTROYED first and in the threat ink. A refund figure alone reads as a gain:
the player is being handed resources, and nothing says the larger number went up in smoke to hand
them over. What survives is the quieter second line.

It is not for everything destructive. A raid is committed on its own full sheet already; asking
again would be asking twice for one decision.

### I3b · The merchant is a rail, and the swap is a sheet (D156)

The trade ship is a public moment with a clock on it, so it wears the same three surfaces every
other passing target wears. A chip in the corner states the rate and the countdown while the
window is open; tapping the ship focuses it and opens a rail carrying the drawn rate table, the
time left, the soonest this world could be alongside and one control; that control opens the one
sheet the convoy is committed from. A rate that exists only in a constants file is a rule the
player cannot see (D124), so the rail draws it: one deuterium against what it is worth in each
substance.

**The sheet is sized by the leg that carries more, and it says so.** One resource is offered and
up to two are asked for, and `quoteTrade`'s `requiredHold = max(outboundVolume, returnVolume)` is
drawn against the convoy's own hold with the deciding leg named beneath it. A small offer buying a
large haul is the trade worth making, and it is exactly the case a player sizes wrongly if the
screen quotes only what is leaving. Whatever the merchant would keep — `leftoverUnits` — is stated
in full units with a control that fills it into the ask, coarsest resource first so alloy resolves
the remainder to zero without breaching the hold.

**No slider enforces a rule the sheet could explain.** The ask runs to what this world could ever
pay; "the offer will not pay for that" and "the convoy hold is too small" are refusals with a fix
each, printed on the commit control, and a slider that silently stopped at them would hide both.
The ladder on that control is `services/trade.ts`'s own order so screen and server cannot disagree,
and the commitment is two-staged with the no-recall line, like every other launch.

### I4 · One notification centre, holding status as well as events

The personal server notification kinds, the two public galaxy-event lifecycle kinds, plus
client-derived status the player would otherwise have to notice for themselves — principally a
full works. Nothing here is ever pushed out of the app.

Unseen state clears when the centre is **opened**, not when the app loads. Status never enters
the count, because a badge that cannot be cleared teaches people to ignore badges. A run of
identical events folds to one row with a count rather than repeating down the screen.

### What a Signals row looks like

Three questions, three separate answers, and no row may be told apart by only one of them.
`docs/visual-design.md`'s law holds — **icons carry shape, the interface carries colour** —
so:

- **Family → the chip's hue.** `threat` and `pirate` red, `gain` jade, `watch` amber, `world`
  crystal, and an unknown kind grey furniture. A pirate raid takes the red skull whichever way
  the fight went, because that is the mark an identified pirate already wears on the disc.
- **Kind → the glyph.** Every kind the server can send has one; two kinds may share a shape
  only when they are about the same object (a Death Star inbound and a Death Star resolving).
- **Outcome → the row's own background.** A thin green wash for a win, a thin red one for a
  loss, and **nothing at all** for what is neither: a wash on a neutral row would make three
  states out of two and cost the other two their meaning.

Newness is therefore neither of those: it is the design system's pip, because two losses — one
read, one not — are washed identically. A read row keeps its family colour at low intensity
rather than turning grey; a history of forty identical grey dots says nothing.

A **galaxy event** is drawn as a banner, not a row: a framed plate with a lit rail and a
GALAXY EVENT eyebrow, in the same crystal the live event chip on the disc uses. It happened to
the whole shard, and a row shaped like "your fleet came home" invites the reader to ask which
of their worlds it was about — a question its sentence cannot answer.

A commander or planet identity in Signals is set in bold. When the payload already
reveals that world's identity, the name is also a direct route back to the disc:
pressing it closes Signals, selects the world and flies the camera to it with the
focus detail kept collapsed. Chat usernames provide the same route for other
commanders in the local galaxy, and Leaderboard usernames do likewise. A conversation
or ranking never becomes a hunt through every world on the map.

Galaxy Chat's composer is fixed to the foot of its sheet. The message history is the
only scrolling region; reaching the newest message never pushes the textarea or Send
control below the viewport. Chat is absent from the pre-account rehearsal: before a
commander identity exists there is neither a launcher nor an unread request.

### I5 · Every surface has a permanent way in

A surface reachable only as a side effect of something else happening does not exist for the
player. The Intel centre was openable **only** by tapping a notification of the right kind, so
a commander with an empty mailbox had no route at all to telescope readings, probe reports,
battle reports or the radar log — the surface that holds "the information is the game".

Every full surface now hangs off the header, which is the one piece of chrome that never
leaves: the works and its collect control, the **commander** control, **Intel**, and Signals.
Your own planet opens on the second tap of your already-focused world, and every other surface
opens by focusing the thing it is about.

The permanent in-flight strip is also the way into the commander's airborne roster.
It combines mission threads with mining and salvage runs, opens as a bottom sheet,
and every owned drawable row closes the sheet and focuses that craft on the disc.
An outbound Prospector row also carries its own recall control until contact; pressing
it turns the craft around at its current point and leaves the physical return leg visible.
Dispatch itself never changes the camera subject: a fleet, probe, transfer, settlement,
Death Star, mining run or salvage run remains visible on the disc without taking the
commander away from what they were inspecting. Following one requires the explicit row tap.

The disc caption names the room as well as the map: `The disc · Vantage (EU-1)` / `Disk ·
Vantage (EU-1)`. The live online count keeps the opposite edge. A client talking to a server
that predates the shard name omits the room label instead of inventing one, and long names
truncate before they can push the live count off a portrait screen.

Leaderboard is a permanent commander-menu surface. It shows the whole local galaxy in
authoritative Dominion order: rank, commander username, planet (only where the caller can
already locate it) and score. **It prints no development tier** (owner, 2026-10-01): the row
used to carry the capital's tier while the raid band reads each commander's most developed
world, so players compared the wrong two numbers. That comparison lives on the target
dossier, against the caller's real peak. The caller's row is highlighted. A score broadcast
refreshes an open ladder immediately; a public world update refreshes it too, because which
capitals the caller can place on the map changes with it.

Galaxy Chat belongs directly to the disc and identifies people only by commander username.
Supporter hearts and previous-season podium cups are tappable buttons beside the
author. Each opens a short explanation above the icon for two seconds; another
badge replaces it, and a repeated tap restarts the two seconds. The explanation
names the exact previous-season place or support for Astera Online, supports
keyboard activation and Escape, and stays outside the scrolling message log.
Its permanent way in is a compact control at the lower-right of the Galaxy viewport, not a
commander-menu row.
The newest page opens at the bottom, scrolling to the top loads older pages through the cursor
without moving the message under the reader, and a submitted message appears from the authoritative
response. A reader who has scrolled up stays there when a new message arrives; only a reader already
at the bottom follows it automatically. While the panel is open, `shard:chat`
keeps it live and the newest visible message advances the durable read marker. While it is
closed, the same event refreshes the unread count; a small red dot appears on the Galaxy
chat control itself. The player's own posts never light the dot.

The chat sheet stays at 70% of the viewport height; its message log scrolls inside it while the
composer remains visible. It has General, Clan, and DM channels. DM opens a horizontally scrollable row of
conversation tabs with a fixed `+` control for finding a commander in the same live galaxy.
Unread messages mark both the channel and its conversation tab. Blocking closes sending in
both directions without hiding the existing history. A commander in Silent Space remains in
their existing conversation, with the composer disabled until they return to their home server.
Private events refresh the conversation, unread count, and send availability for both players.
In General, Clan, and DM, holding a message opens emoji and reply actions beneath it. Six
emoji choices are available; the count appears under the message, and choosing another emoji
replaces the commander's previous reaction. Reply quotes the original author and message in
the composer and in the sent bubble. A DM in Silent Space or blocked state disables these
actions along with sending.

**A way in labelled as something else is not a way in.** The commander control — the account, the
galaxy, the season, and sign-out — was that same permanent header button for a long time, and it
still produced "there is no logout button, I cannot sign out": it said SEASON and drew a duration
under it, so it read as a clock, and nobody presses a readout. It carries the player's own name
now, with the season figure under it. A player hunting for the way out hunts for themselves.

**Before shipping a surface, name the control that opens it when nothing has happened — and check
that the control names it back.**

The commander menu also carries two global, non-seasonal communication surfaces. **Announcements**
shows operator-authored release notes and short messages in newest-first order; opening it clears
the per-account unread state. Its rich content uses one renderer in the admin preview and the
player sheet, so responsive images, links and YouTube embeds cannot disagree between composition
and delivery. **Feedback** is a direct, private form with exactly three kinds — bug, suggestion and
praise — and always renders the player's message as plain text.

The admin row exists only when `/api/auth/me` confirms a username from the server's out-of-band
allow-list. Its panel has only two rooms: a Tiptap composer with simultaneous 360px and 720px
previews, and the bounded newest-first feedback inbox. The preview is guidance, never the security
boundary: the API parses and allow-list sanitizes every submitted HTML document again, rejects
active content, and stores only the cleaned result.

**The planet glyph in the corner of the disc IS the camera move** (D163). It used to open the
worlds list while "zoom in on the active planet" sat inside that list as a text button — two taps
and a read for the most frequent camera move in the game, behind a glyph that already looked
exactly like it. The glyph performs the move and opens nothing; a fifth mark, an arrow, opens the
transfer sheet instead. The four older marks keep their positions, because a control that moves
between sessions has to be re-found every time.

**The sheet is one sentence: `from → to`.** Two dropdowns and a single commit button, replacing a
segmented source picker at the top of the panel plus one of three identical "send here" buttons
further down — the two halves of one decision separated by three world rows, with nothing on
screen saying they were the same decision. Both ends are visible at once, the arrow does the
explaining, and the destination list never contains the source, because the server refuses
`SELF_TRANSFER` and an option that always fails teaches a rule wrongly. `POST /api/fleet/transfer`
has taken an explicit origin since D118; until this panel, nothing on screen ever used it.

**The list below it is a different verb.** It carries what a commander chooses between — stock,
craft standing, flight bays, and which world is active — because a menu of names still makes them
visit each world to decide, and pressing a row GOES there: camera and active world move together,
or the player manages one world while looking at another. Nothing in the sheet moves the camera on
its own. The old route — focus a world, focus it again, transfer from the focus rail — is untouched.

### I5b · Clan is one simple room with five visible seats (D114)

The commander menu has a permanent **Clan / Klan** row and a small attention dot for an invite,
application decision, depot claim or unread message. Cold start fetches only the caller's clan
badge; opening the row lazy-loads the full projection without unmounting the Galaxy.

A commander outside a clan sees invitations first, then search/directory, their applications
and the Core-7 creation card. A member sees five ordinary words in one segmented control:
Overview, Strength, Members, Aid and War. The selected tab alone loads its heavier read. Overview
leads with a static five-socket formation rack —
filled seats name people, empty seats say they are open, and an adapting seat shows its exact
unlock time — then the personal clan-loot depot and season standings. It is not a Tactical
Network, skill tree or animated command table.

The leader's accept/reject, invite, remove, settings, transfer-leadership and disband controls
live beside the thing they act on. A hostile-flight acknowledgement states that existing craft
will still arrive before Accept becomes commit. Irreversible controls use the established
confirmation sheet and never hide behind swipe gestures.

The Aid section names sender, recipient and destination; then makes the payload mode explicit:
loaded transports deliver resources and return, while empty convoys gift their ships. It shows
that only Haulers carry resources, remaining 24-hour allowance, bay use, exact arrival and return
deadline. An opaque refusal applies to a ship gift that cannot land without revealing another
player's Shipyard or research. The Overview depot shows three
personal balances and one Claim action; it never resembles a leader bank.

The War tab reads as one commitment from top to bottom: purpose, separate Clan Hangar capacity,
capped treasury and next cost, target/staging/expiry, all player waves, contribution quote, leader
controls, then the return lock. The quote shows every fuel leg, available fuel, bay use, personal
Hangar load, shared capacity, earliest return, latest safe start, refusals and the exact shield
acknowledgement before Send. Each wave stays in the comparison list with owner technology context,
ETA/status and an own-wave recall action. Start is disabled with visible text while support is
inbound, the pool is empty or it contains no combat hull; RETURNING explains why another target is
still locked.

Only a leader focusing a discovered foreign player world in a ruleset-10 season sees **Mark clan
target**. An open operation or a season with less than 24 hours left leaves the action visible but
disabled with its reason. Success closes the focus rail and opens the Clan War tab; it never opens
the ordinary attack sheet. The target mark shares identity, world and coordinates only.

Countdowns use the client/server clock and do not poll each second. Operation state is text with a
polite live region, disabled reasons are visible without a tooltip, controls retain the segmented
tab keyboard semantics, and the grid/flex layout stays inside the 350 px phone target.

Clan tag is a compact public identity in Galaxy focus, commander standings and battle reports.
The clan room carries its own short seasonal standings instead of nesting another full ladder.
All text lives independently in Turkish and English locale trees. Existing `plate`, `slab`,
`socket`, type roles and spacing remain the visual language; targets are at least 44 px and sheets
trap focus and close with Back/Escape.

### I5c · Clan defence support lives where its decision is made (ruleset 15)

`docs/clan-defense-support-plan.md`. Five surfaces, each stating the rule where it is used:

- **Hangar page.** Under `HangarRoom`: the *Savunma duruşu* card — two toggles (Taktik geri
  çekilme, Klan desteği kabul), one line under each saying what it does, a "both off: always
  fights" warning, a compact Save that is live only with a change, and an inline confirmation
  when saving would send waves home. Outside a clan the support toggle is disabled with the
  reason. Below it the *Klan desteği* bay: one bar on the world's own Hangar scale (standing
  solid, inbound pale), the Dominion factor the standing in-band support sets ("×2 · lose ×2,
  win ÷2") with its rule, a row per wave (sender, hulls, ships · room · time left / arrival,
  Damaged and out-of-band badges) with an inline-confirmed Send back; more than three fold.
- **Defend tab.** Under SUPPORT/HOLD the retreat readout says the fleet never retreats and
  names the Hangar control instead of a threshold the battle would never use.
- **Galaxy Focus → Send support** on a clanmate's world only, opening the send sheet: origin
  chips, hull steppers (no mining craft), then fuel (no refund), arrival, host room after the
  wave and flight bays as figures, and the binding rules as lines (12 h stay or season clip,
  tier band, no retreat for the host, the sender's Dominion never moving). The first refusal is the hold
  button's face.
- **Fleet page.** A *Klan desteği* group in the air tab: where each of my waves stands and how
  long it has, Recall after it lands and Turn back (with its rule) while it flies.
- **Probe surfaces.** The dossier lists the exact posture and the *Klan desteği* reading; the
  launch sheet's enemy bar is host + support, its notes say how many supporters it holds, and
  a world that cannot retreat draws no retreat line.

### I6 · A readout measures what the player owns, never what exists

A progress bar toward an unreachable total tells a player they are failing at something nobody
asked them to do. The Intel centre's coverage panel read "Watching 2 of 47" against every other
world in the galaxy and drew a 47-cell bar — but a telescope tops out at four watch slots, so
the figure was unreachable and the bar could never represent full coverage.

The denominator is what the player has: slots used against slots owned. The size of the galaxy
still appears, but as the *reason* a slot is a decision rather than as a target.

Probe and battle reports share one position below Watching as two tabs, with Probe reports as
the default. Battle history must always be one tap away even when the probe history is long.
The controls are real tabs: selected state is announced, only the active panel is exposed, and
Left/Right/Home/End move both focus and selection. Radar remains below the report switcher.

An empty Intel surface demonstrates the missing capability before it explains it.
The Telescope is a lens with owned watch sockets; the Radar is a radius crossed by
a contact. Their renders are the subject of the plate, and the plate routes directly
to Orbit when installation is the next action. Reports lead with a visual verdict:
combat outcome, surviving/lost formations and round balance precede prose.

The galaxy draws the free 750-unit neighbourhood even without a Telescope and the larger
effective Telescope sphere when one is online. Asteroids appear on the shared server-clock instant
their orbit first enters any owned sphere and remain until gone; a field refresh must not reframe
the camera or erase a selected object before the authoritative expiry/depletion response does.

An active galaxy event is read directly below the disc readout as a compact live chip. Asteroid
Shower states its occurrence multiplier and server-clock countdown; Trade Ship and Intergalactic
Convoy chips are independent buttons, including during the 07:00–09:00 Trade Ship overlap and
the 20:00–21:00 Asteroid Shower overlap. Pressing the convoy chip focuses the twenty-two-craft
formation and opens a rail with time left, the selected world's best
reach, the five-second/no-loss rule and an explicit disabled reason. Its dedicated two-step sheet
shows firepower, cargo, separate resource/ship quality, two-hour production cap, cargo-clamped prize,
ship chance/tier, exact intercept/return and prepaid fuel; it never borrows defender/casualty copy.
All chips disappear at their half-open end instant. Start/end also enter Signals and the public
Chronicle.

### I6a · Feedback stays where the state changed

A mutation's authoritative planet view remains the outcome, and the changed meter,
render, count or world state acknowledges it in place. A toast is supporting speech,
not the only evidence. Informational speech remains long enough to perceive; a refusal
remains longer and can be dismissed. State changes never depend solely on a sweep,
pulse or morph.

### I6b · Capacity, condition and protection are shapes before they are prose

Anything rationed into slots is rendered as a **rack**, with every owned slot in a stable
position and its occupant inside it. An empty slot remains visible and visibly empty. A fraction
may confirm the rack, but a row of generic filled pips is not enough: it says that something is
used without saying what is using it. Orbit names the satellite in each socket; Telescope names
the world in each watch socket.

Anything depleted and restored is rendered as **current / maximum** with a meter. The Aegis is
not merely an owned level or a prose promise: its standing shield, full capacity and hourly
recovery are visible together. Zero remains a valid condition of an owned Aegis, never the same
state as having no Aegis.

Anything that protects unlike resources by unlike amounts is rendered **per resource**. The
Vault shows how much alloy, crystal and deuterium in the present stock is safe, including a real
zero. A combined safe/risk total may lead as the verdict, but it may never be the only figure;
otherwise the interface erases the asymmetric rule the player must make decisions against.

### I6c · A cost the press will charge is quoted beside the press (ship damage, radiation)

What a commitment will take is stated where it is committed, not in the report after. In the
current entity-based radiation model, explain damage while stationed at the affected planet or
monument, in HP per ship per minute after protection. Passing through its visible aura causes
no flight damage, so launch, transfer and convoy sheets must not describe that crossing as a
radiation risk or imply that flying faster reduces a dose. Existing wounds remain. Route-dose
quotes and lethal-route acknowledgements apply only to historical spatial-radiation rulesets;
their continued code support is not a current gameplay requirement. See the radiation section
in `game-design.md`. The Repair Station details below describe the original 2026-09-30 design;
current manual maintenance rules are in `ship-maintenance-plan-2026-10-13.md`.
Each world's **Repair Station** sits in its Base, on the Fleet tab, as a card across both columns
under the Shipyard and the Hangar (owner, 2026-09-30). The card states how many ships wait, how
many are under repair and how full the queue is; it has no ladder, so pressing it opens the
station itself. There every waiting lot shows its damage, its price against a new ship, its cost
and its time, and is chosen until left out; the choice's total stands beside the commit; the queue
shows each job's ships and clock, and a cancel names its refund; the rules (the 20% line, the
price and time formula, Industrial's share, the serial queue) are one tap deeper; behind a busy
lane the footer says when a job ordered now would start. A damage figure reads **rounded up and at
most 99%** everywhere it is shown (dock, queue, battle report, radiation quote — `damagePct`), so a
docked ship never reads at the 20% free line and a survivor never reads as destroyed. The Fleet page
has no station of its own: a world's dock count there opens that world's station. The Defence
verdict says how many ships are in the Repair Station and do not defend, so a count lower than the
ships owned is never unexplained.

### I7 · A string in a component is a string that exists in one language

Every word a player reads lives in `apps/web/src/i18n/locales/`, keyed by the surface it belongs
to. Nothing is shared between surfaces: two controls that read identically today are still two
controls, because the day one of them is reworded — or translated differently, which happens
constantly between two languages — the other must not move with it.

**A sentence is translated whole, never assembled in JSX.** `Short {alloy} and {crystal}` hard-codes
where the verb sits, and Turkish puts it last. Anything with markup inside it goes through `<Trans>`
with numbered slots; anything with a figure in it takes the figure as a named value. The same rule
covers punctuation that looks like layout: `%40` and `40%` differ by which side the language puts
the sign on, so even that is a translated string rather than a template literal.

**The exception is a proper noun the product owns.** "Astera Online" is the name of the game (D54)
and does not get a Turkish form. Everything else does, including ship classes — "Wasp" carries
*cheap, fast, swarm* to an English reader and nothing at all to a Turkish one, so it is Atmaca.

### I7b · One ladder, one card word, one control per idea (D109)

**Type is eight steps and each one is a ROLE.** `hero · readout · figure · title · body · caption ·
label · micro`, defined in `styles.css` and refused by ESLint in any other form. Pick the step by
asking what the text IS, never how big it should look. A ninth step means the role is wrong.

**Uppercase is three classes and nothing else.** `.legend` is the engraved caption above a reading;
`.name` is what a row, card or object IS; `.headline` is a section that owns the block beneath it.
Nothing else in `apps/web/src` sets `text-transform: uppercase`. An empty state is a sentence and
therefore takes none of them.

**One card word.** `.plate`, with four states: raised (it floats over the world), `flush` (it fills
the screen), `inset` (it sits inside another plate), `sunk` (a well, a track). A drop shadow is a
claim about distance from the world; a card nested in a sheet has none. `.slab` is the only surface
you press, and `commit` styling stays reserved for the irreversible.

**One control per idea.** There is one `Segmented`, one `Sheet`, one `Meter`. The selected segment
is the one that is LIT AND RAISED — the same physical language a pressed slab uses, read in reverse
— and that grammar does not change with the ARIA role the control is given.

**A surface owns its own inset, and only one level does.** The sheet pads its body; `bleed` hands
that job to the caller where content runs edge to edge. A negative margin is never a layout choice.
It is a note saying the padding was applied one level too high.

**Spacing is `4 · 8 · 12 · 16 · 24 · 32`, and each step is a relationship** — inside a control,
between rows of one card, a card's own inset, a surface edge, between cards, between sections.
Vertical rhythm comes from the parent's `gap`, never from margins on the pieces.

**Red on TYPE is `--color-threat-ink` and nothing else.** `--color-threat` is made for a fill, an
edge or a mark; set as eleven-pixel type on a near-black plate it falls under 3.5:1, which is how
five different lighter reds grew up beside it. A GAP — a system you have not built — is amber. Red
belongs to something happening to you.

### I8 · The language control is visible, not buried

Two languages is a pair, not a list, so it is a segmented control with both options on screen —
never a dropdown. The person who needs it is by definition the person who cannot read the label on
the menu that would take them to it, which is also why each option is written in its own language
("Türkçe", never "Turkish").

It appears twice on purpose. In the commander sheet, beside the galaxy and sign-out, because which
language you read the world in is an account fact and that is the one surface about the account
rather than the world. And on the front door, because a visitor who landed in the wrong language
has no account yet and cannot reach a sheet that only exists after they sign in.

Every list of languages (the flags in the settings and the chat, the front door's dropdown, the public page) puts the player's
own language first: their choice, else their device's, else English. The rest follow A to Z by their English names
(`languageOrder`, owner 2027-01-01).

### The question for a rating (Android app, owner 2027-01-01)

`RateAsk` opens on the base within 15 minutes of a three-star win (`v2base/rateAsk.ts`): from the third win and the second day
on, never on a day with a lost attack or a failed payment, within a week of a crash, or in a visit that already asked about
alerts; 60 days apart, three times at most, never again after the store was opened. Google's rule: it asks no question, offers
no choice of stars and sends everyone to the same store page. Do not add a filter by stars.


## Silent Space placement notice

After an inactivity transfer, show a compact modal explaining the 30 hours without a development
or combat order (D212), what Silent Space closes, the 50 % resource production, preserved
planets/progress and the former galaxy. Inside Silent Space every closed launch control states
"Closed in Silent Space" before it is pressed. In a MAIN galaxy the Now line shows the departure
countdown, amber, in its last 12 hours. Offer “Apply to return” and “Keep playing”. Application
is explicit, never automatic on opening the notice. A queued application replaces the action
with its current position and explains that temporary blockers preserve priority; no return ETA
is promised. Dismissal is stored per commander/placement version on this device. Menu → Silent
Space reopens the surface. MAIN and pre-account Academy sessions show no transfer notice.
