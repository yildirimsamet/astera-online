/**
 * THE DISC AND EVERYTHING ON IT — the galaxy's own chrome, the commander sheet,
 * and the focus rail that answers "what is this, and what do I know about it".
 */

export const galaxy = {
  settlementAway: "Settlement dispatched for {{world}}",
  /** The Core crossed a tier, over the world on the map (owner, 2026-11-13). */
  coreTierUp: "Tier {{tier}}",
  coreTierUpLine: "You can now meet more developed rivals",
  /** The base game: a Command Center level reached, and the lowest base it may raid (owner 2026-12-22). */
  baseLevelUp: "Command Center {{level}}",
  baseLevelUpLine: "You can raid bases of CC {{km}} and above",
  deathStarAway: "Death Star launched toward {{world}}",
  /** Rolling daily activity; the map deliberately omits the instantaneous count. */
  onlineToday: "<0>{{count}}</0> online in 24h",
  worlds: "{{count}} worlds",
  fleetAway_one: " · {{count}} fleet away",
  fleetAway_other: " · {{count}} fleets away",
  rocks_one: " · {{count}} rock",
  rocks_other: " · {{count}} rocks",
  pirates_one: " · {{count}} pirate",
  pirates_other: " · {{count}} pirates",
  wrecks_one: " · {{count}} wreck",
  wrecks_other: " · {{count}} wrecks",
  targetRock: "{{amount}} ore · {{crystal}} crystal",
  targetAway: "{{duration}} away",
  targetResources: "{{amount}} resources left",
  targetMinutes: "{{count}} min left",
  asteroidShower: 'Asteroid shower',
  asteroidShowerStatus: 'Spawn ×{{multiplier}} · {{remaining}} left',
  intergalacticConvoy: 'Intergalactic Convoy',
  intergalacticConvoyStatus: 'Crossing the galaxy · {{remaining}} left',
  openIntel: "Intel",
  /**
   * THE PLANET GLYPH IS A CAMERA MOVE NOW, AND THE SHEET HAS ITS OWN MARK. D163.
   *
   * `openWorlds` is gone with the tap that opened a list from a glyph that looked
   * like "go to my planet"; the list itself is the transfer sheet and is named
   * for what a commander opens it to DO.
   */
  goHome: "Zoom in on your active planet",
  openTransfer: "Transfer between your worlds",
  /* The two sensor switches under the disc readout. `aria-label` only. */
  showTelescope: "Show Telescope reach",
  hideTelescope: "Hide Telescope reach",
  showRadar: "Show Radar reach",
  hideRadar: "Hide Radar reach",
  eventsGuide: {
    open: "Show galaxy events",
    eyebrow: "Weekly calendar",
    title: "Galaxy events",
    intro: "The windows that repeat through the working week and at the weekend.",
    timeZone: "Your time ({{zone}})",
    nextLabel: "Next event",
    nextUpcoming: "{{event}} · in {{duration}}",
    /** Under the intro, only when a window starts on another day for the player than for the galaxy. */
    dayShift: "Days follow the galaxy's calendar (Türkiye). +1 is the next day for you, −1 the day before.",
    nextDay: "next day",
    previousDay: "previous day",
    event: {
      ASTEROID_SHOWER: "Asteroid Shower",
      TRADE_SHIP: "Trade Ship",
      INTERGALACTIC_CONVOY: "Intergalactic Convoy",
      ASTERIUM_STORM: "Asteryum Storm",
      RIFT_HOUR: "Yarık Hour",
    },
    dailyNote: "Weekdays are Monday–Friday, the weekend Saturday–Sunday. Times are Türkiye time.",
    days: {
      WEEKDAY: "Weekdays",
      WEEKEND: "Weekend",
      EVERY_DAY: "Every day",
    },
    asteroid: {
      title: "Asteroid Shower",
      lead: "During a shower rocks spawn many times faster, thickest at the start.",
      summary: "The normal spawn rate is {{rate}} asteroids per active commander per hour. A shower multiplies this rate during its window. Half the bonus rocks are spread over the first {{frontMinutes}} minutes. Rocks remain until depleted or expired. Outside showers, the galaxy never holds more drifting rocks than people who played in the last {{window}} minutes; pirate fleets always follow this cap.",
    },
    trade: {
      title: "Trade Ship",
      summary: "Select the ship on the galaxy map to exchange your resources for the resource you need.",
      rate: "Fixed rate: 32 Alloy = 16 Crystal = 1 Deuterium.",
    },
    convoy: {
      title: "Intergalactic Convoy",
      summary: "Send a fleet during its crossing for up to 4 hours of your world's production and a chance to recover ships, scaled by firepower.",
      note: "The convoy does not fire back, so your fleet takes no losses. Each world can strike once per crossing.",
    },
    rift: {
      title: "Yarık Hour",
      summary: "The Yarık opens twice a day: in the Yarık Hour and in the Asteryum Storm. No Asteryum appears in the Yarık Hour; ore and rivals are as always.",
      note: "When the hour ends, entry closes. Those inside have {{minutes}} minutes to get out; after that every ship still inside breaks apart and its hold is lost.",
    },
    storm: {
      title: "Asteryum Storm",
      summary: "During the storm, Asteryum stones appear in the Yarık. Every stone you bring out through an exit goes into your Asteryum stock; the daily limit does not stop it.",
      note: "Within 500 m of a stone an arrow points the way. If you die, the Asteryum in your hold spills too. The Synthesis Lab turns Asteryum into capsules.",
    },
  },
  /* Screen-reader names for the marks on the disc. Nothing is painted. */
  openResearch: "Research",
  openClan: "Clan",
  kindCapital: "Capital",
  kindVessel: "Home ship",
  kindColony: "Colony",
  kindNeutral: "Neutral T{{tier}}",
  /** A world nobody has surveyed. The only honest thing to print about it. D127. */
  /** What a remembered world's bottom line says: the record, and how old it is. D151. */
  recordAge: "Record · {{age}}",
  unsurveyed: "Unsurveyed",
  owned: "Yours",
  clanmate: "Clanmate",
  rival: "Rival",
  recovery: "Recovery breach",
  emp: "EMP blackout",
  claimOpen: "Claim open",
  claimMine: "Your priority",
  claimPriority: "Raider's priority",

  /** What a launch says as it leaves. */
  harvestAway: "{{count}} away · {{minutes}}m to the wreck",
  miningAway: "{{count}} away · meets the rock in {{minutes}}m",

  panelPlanetEyebrow: "Your planet",
  panelCommanderEyebrow: "Commander",
  panelIntelEyebrow: "What you know",
  panelIntelTitle: "Intel",

  commander: {
    galaxyLabel: "Galaxy",
    galaxyUnknown: "—",
    endsLabel: "Season ends in",
    endsUnknown: "—",
    wipeNote: "When the season ends, every galaxy starts over.",
    signOut: "Sign out",
  },
} as const;

/**
 * THE LIST OF WHAT YOU HOLD. T3.
 *
 * Its own namespace and not a reuse of `galaxy`'s world words: this surface names
 * a capital in a row you can press, and the disc names one in a caption. They are
 * free to diverge, and D55 says they must be able to.
 */
export const worlds = {
  eyebrow: "Your holdings",
  title: "Worlds",
  /** Names the list itself, so the rows are not three unlabelled buttons. */
  list: "Your worlds",
  active: "Active",
  kindCapital: "Capital",
  kindColony: "Colony",
  craft_one: "{{count}} craft",
  craft_other: "{{count}} craft",
  bays: "Bays",
  sendTitle: "Quick Transfer",
  /**
   * THE TWO ENDS OF ONE SENTENCE, AND THE BUTTON THAT COMMITS IT. D163.
   *
   * The labels are visually hidden — the arrow between the dropdowns says which is
   * which, and two words above two controls that already read `Kestrel-12 → Haven`
   * would be the interface writing out what it has just drawn. They stay for the
   * screen reader, where there is no arrow to see.
   */
  sendFrom: "From",
  sendTo: "To",
  /** The round button between the route's two ends: from becomes to (G2-j). */
  swap: "Swap ends",
  send: "Transfer",
  /** Screen-reader readings for the two pictures on a row. */
  store: "{{resource}}: {{amount}} of {{cap}}",
  baysReading: "{{used}} of {{total}} flight bays in use",
  alloy: "Alloy",
  crystal: "Crystal",
  deuterium: "Deuterium",
} as const;

export const focus = {
  /** The rail itself. */
  shellLabel: "{{title}} — focus",
  clear: "Clear selection",

  /** One known thing, with where it came from stamped on it. */
  unknown: "Unknown",

  planet: {
    transfer: "Transfer",
    settle: "Found colony",
    settleNeedSlot: "Found colony · colony slot full",
    settleNeedBay: "Found colony · flight bays full",
    settleNeedCourier: "Found colony · 2 Couriers needed",
    settleNeedAlloy: "Found colony · Alloy missing",
    settleNeedCrystal: "Found colony · Crystal missing",
    settleNeedFuel: "Found colony · Deuterium missing",
    settleTooLate: "Found colony · arrives too late",
    settleNeedPriority: "Found colony · raider's priority",
    settleRecovering: "Found colony · origin recovering",
    settleWhy: {
      recovering: "Your world is recovering — no fleet can leave it yet.",
      colonyCore: "Next colony needs Command Core {{required}} · now {{current}}",
      colonyMax: "You already hold the most colonies there are: {{max}}.",
      flightBay: "Every flight bay is in use — found it when a fleet lands.",
      courier: "{{need}} Couriers needed · {{have}} here",
      alloy: "{{need}} Alloy needed · {{have}} here",
      crystal: "{{need}} Crystal needed · {{have}} here",
      fuel: "{{need}} Deuterium needed · {{have}} here",
      tooLate: "Couriers from here land after the race closes.",
      priority: "Only the raider may land until their hour ends. Launch in {{wait}} and your Couriers land as it ends.",
    },
    settlementConfirm: {
      eyebrow: "Colony race",
      unsurveyedTitle: "Found this world",
      race: "The first valid two-Courier fleet to arrive takes the world.",
      priorityMineFirst: "Your priority: your Couriers land before it ends — nobody can land ahead of you.",
      priorityMineLate: "Your Couriers land after your priority ends; from then the first valid arrival wins.",
      noRecall: "Colony ships cannot be recalled.",
      ifWin: "If you win",
      winSpent: "The founding cost is spent; the colony opens with:",
      winUnread: "The founding cost is spent; the colony opens on its tier's stock.",
      ifLose: "If you lose",
      loseBack: "Your Couriers and the founding cost return; spent fuel does not.",
      priorityEnds: "Your priority ends",
      line: "Arrives in {{arrives}} · race closes in {{closes}}",
      linePriority: "Arrives in {{arrives}} · your priority ends in {{priority}} · race closes in {{closes}}",
      transports: "Colony ships",
      foundingCost: "Founding cost",
      cargoValue: "{{alloy}} Alloy · {{crystal}} Crystal",
      stockValue: "{{alloy}} Alloy · {{crystal}} Crystal · {{deuterium}} Deuterium",
      fuel: "Flight fuel",
      arrives: "Arrives in",
      closes: "Race closes in",
      confirm: "Dispatch colony ships",
      confirming: "Dispatching…",
    },
    deathStar: "Death Star",
    deathStarStrike: "Death Star · EMP strike",
    /** The Death Star as a folding section of the panel, beside the radiation strike (owner, 2026-10-16). */
    deathStarSection: {
      title: "Death Star strike",
      hold: "Launch Death Star",
    },
    strikeReady: "{{ready}} ready",

    /**
     * THE SECOND BEAT ON A STRIKE. Owner report: *"yanlışlıkla"*.
     *
     * The most expensive single action a commander takes, consuming the weapon,
     * offered as one slab in a wrapped row of four whose neighbour is an ordinary
     * raid. It names the WORLD, because a mis-tap sends it to the wrong one, and
     * it states the outage rather than arguing for the rocket — the essay about
     * what a strike does belongs beside the forge that builds one.
     */
    strikeConfirm: {
      eyebrow: "Tactical EMP strike",
      title: "Suppress {{world}}",
      lead: "The Death Star is consumed by the strike and cannot be recalled.",
      outage: "EMP blackout",
      keeps: "Aegis drops to zero and does not refill for 1 hour. Ground defences sit out every fight in that hour.",
      keepsColony: "The colony loses {{loss}} loyalty and 1 random fault breaks there. A colony at 100 loyalty falls after {{hits}} hits in a row and turns neutral.",
      origin: "Launch from",
      originRead: "{{world}} · {{ready}} ready",
      commit: "Launch EMP",
      loyalty: "Colony loyalty",
      loyaltyRead: "{{value}}% · {{hits}}",
      hits_one: "this hit takes it",
      hits_other: "{{count}} hits",
      loyaltyUnknown: "Unknown — probe it first",
      charges: "Interceptor charges",
      chargesRead_one: "{{count}} charge · {{needed}} must arrive together",
      chargesRead_other: "{{count}} charges · {{needed}} must arrive together",
      chargesNone: "None loaded",
      probeAge: "From the last probe · {{age}}",
    },
    deathStarUnavailable: "No Death Star ready",
    deathStarProtected: "Death Star · target protected",
    deathStarOutOfBand: "Death Star · too developed",
    deathStarNeedBay: "Death Star · flight bays full",
    deathStarTooLate: "Death Star · arrives too late",
    deathStarNeedSlot: "Death Star · colony slot full",
    deathStarOriginRecovering: "Death Star · origin recovering",
    kindCapital: "Capital",
    kindVessel: "Home ship",
    kindColony: "Colony",
    kindNeutral: "Neutral",
    capitalProtected: "Uncapturable capital",
    capitalProtectedHint: "A Death Star drops Aegis to zero and stops it refilling for 1 hour; ground defences sit out every fight in that hour.",
    /**
     * WHAT A CAPITAL IS WHILE THE WEAPON IS OFF. `STRATEGIC_CRAFTING_ENABLED`.
     *
     * `capitalProtectedHint` above is the flag-ON sentence and stays exactly as
     * written for the day it flips back. This is the same slot said in the rules
     * a commander can currently reach: a raid, loot, and a world that never moves.
     */
    capitalRaidOnlyHint:
      "A raid takes resources and nothing else. A capital never changes hands, whatever lands on it.",
    capitalRecovering: "Capital recovering · uncapturable",
    capitalRecoveringHint:
      "Another EMP strike restarts the one-hour suppression; control still cannot change.",
    capitalEmp: "Capital under EMP",
    capitalEmpHint: "Until the one-hour EMP ends, Aegis stays empty and ground defences sit out every fight.",
    yourCapital: "Your protected capital",
    yourColony: "Your colony",
    transferHint: "Move craft and resources here, then choose which ships return.",
    transferRoute: "World transfer",
    transferOrigin: "Origin",
    transferTarget: "Target",
    transferFrom: "From {{origin}}",
    transferCraft: "Craft ready",
    transferPrepare: "Choose craft and resources",
    transferRecovering: "Origin world is recovering",
    colonyRoute: "Route to a colony",
    claimOpen: "Colony race open",
    settlementInFlight: "Your colony ships are on the way",
    claimRaceExplain: "Nobody owns it yet. The first valid 2 Couriers to arrive take it.",
    colonySlots: "{{used}} / {{total}} colony slots",
    routeRaid: "Win a decisive raid",
    routeRaidDetail: "Attack with combat ships. Destroy every defender and the shield.",
    routeClaim: "Race opens automatically",
    routeClaimDetail: "Nothing to send. A decisive raid opens the public race by itself — open it with a free colony slot and its first {{minutes}} min are yours alone.",
    routeSettle: "Dispatch the colony fleet",
    routeSettleDetail: "Only now send the founding ships and cargo. First valid arrival wins.",
    routeSettleInFlightDetail: "Your founding fleet is flying. The first valid arrival wins.",
    raidFleetBadge: "Raid fleet",
    raidFleetExplain:
      "Choose combat ships in the Raid screen and destroy every defender and the shield. No Couriers, founding cargo or colony slot are needed for step 1.",
    automaticBadge: "Automatic",
    automaticExplain:
      "A decisive raid opens the race automatically. You do not send another ship or pay another resource for step 2.",
    settlementAwayBadge: "In flight",
    settlementAwayExplain:
      "Your 2 Couriers and founding cargo have departed. They cannot be recalled; the first valid arrival takes the world.",
    claimCloses: "Closes in {{duration}}",
    claimPriorityMineTitle: "Colony race · your priority",
    claimPriorityOtherTitle: "Colony race · raider's priority",
    claimPriorityMineExplain: "You opened this claim: for its first {{minutes}} min only your Couriers may land. After that, everyone races.",
    claimPriorityOtherExplain: "The raider who opened this claim has its first {{minutes}} min: only their Couriers may land. After that, the first valid arrival wins.",
    claimPriorityCloses: "Priority ends in {{priority}} · race closes in {{closes}}",
    claimRaidStillOpen:
      "Another raid is possible; it does not extend this claim.",
    colonySlotOpen: "Colony slot open",
    colonySlotNeedsCore: "Colony slot: Command Core {{required}} needed · now {{current}}",
    colonySlotsFull: "Colony slots full ({{max}})",
    colonySlotExplain:
      "Your capital's Command Core must have an unused colony slot when the founding fleet leaves. Have one when your raid opens the race, and its first {{minutes}} min are yours alone.",
    captureColonySlotExplain:
      "Needed to found a colony, never to strike one: a Death Star transfers nothing.",
    openFlightBay: "1 free flight bay",
    flightBayExplain:
      "Needed only for step 3. The one-way flight of the 2 Couriers occupies 1 bay until they reach the neutral world.",
    courierCount: "2 Couriers",
    haulerExplain:
      "Only for step 3: these are the founding fleet, sent separate from the raid after it opens the race. They are not needed for the raid.",
    foundingAlloy: "{{amount}} Alloy",
    foundingAlloyExplain:
      "{{amount}} Alloy is spent founding the colony in step 3; a race you lose hands it back. It is not a cost of the raid.",
    foundingCrystal: "{{amount}} Crystal",
    foundingCrystalExplain:
      "{{amount}} Crystal is spent founding the colony in step 3; a race you lose hands it back. It is not a cost of the raid.",
    settlementFuel: "{{amount}} Deuterium",
    settlementFuelExplain:
      "The 2 Couriers burn {{amount}} Deuterium on their one-way flight in step 3. Distance changes this amount.",
    settlementArrivalExplain:
      "The founding flight lasts {{duration}}. It must arrive before the public race closes; first valid arrival wins.",
    arrivesIn: "Arrives {{duration}}",
    deathStarRoute: "What a strike does",
    /** The clock a defender is racing, named for what runs out at the end of it. */
    recoveryBreach: "Recovery · world dark",
    empBreach: "EMP blackout · defences offline",
    occupationProtected: "Occupation protection",
    protectedFor: "Cannot be struck or captured for {{duration}}.",
    firstImpact: "Aegis zero + {{duration}} EMP",
    firstImpactColony: "A colony also loses {{loss}} loyalty and 1 random fault breaks there. At 100 loyalty it falls after {{hits}} hits in a row.",
    secondImpact: "EMP ends · defences return",
    deathStarReadyRequirement: "Death Star ready",
    deathStarReadyExplain:
      "A strike needs a completed Death Star waiting at the launch world.",
    /**
     * WHAT THE CLOCK ACTUALLY COSTS, WHERE THE DEFENDER IS LOOKING AT IT. D179.
     *
     * It read "land a ship here or this colony stops being yours" until D179
     * removed the drop. There is nothing to race any more, so the line states the
     * real price instead — the world produces nothing and can launch nothing — and
     * says the one thing a struck commander most needs to hear.
     */
    recoveryDropWarning:
      "{{duration}} left. Nothing is produced and nothing can launch until then. The world stays yours and your fleet is intact.",
    empWarning:
      "{{duration}} left. Aegis cannot regenerate; ground defences neither fire nor take damage.",

    eyebrow: "Held by {{owner}}",
    location: "World · {{planet}}",
    /** A world outside every reach and never probed. It has no other name. D127. */
    unsurveyedEyebrow: "World · unsurveyed",
    unsurveyedTitle: "You have never looked here",
    /* Paired side by side on the rail, so the verb is the label and the cost is
       its own micro line. See `ProbeControl`. */
    /**
     * A WORLD THAT CANNOT BE RAIDED YET. D183.
     *
     * Names the CLOCK rather than the rule: "Protected · 4h" is something a
     * commander can plan against, where "that commander is new" is trivia about
     * somebody else. One label for both sources of the state — an occupation window
     * and a first-day shield mean the same thing to a raider.
     */
    /**
     * THE HALF OF THE BAND FOG CAN PROVE. D168 · D127.
     *
     * The short form rides the control and must be ONE LINE — about 129px at
     * 350. The long form is the accessible name, where there is room to say why.
     * Both state only "too developed": the "too weak" direction cannot be proved
     * from a fogged disc, so it stays with the server's refusal.
     */
    attackOutOfBandShort: "Too developed",
    attackOutOfBand:
      "That commander is further developed than you — a raid spans at most one tier",
    attackProtected: "Protected — this world cannot be raided yet",
    attackProtectedShort: "Protected · {{duration}}",
    attackUpset: "Fleet upset · {{duration}}",
    attackQuitTarget: "You pulled out · {{duration}}",
    attackRaidLimit: "Attacks {{count}}/{{count}} · {{duration}}",
    attackShort: "Plan attack",
    probeShort: "Probe",
    probeLater: "Opens as your next goal",
    probeBatteryHint: "Last report: probe battery {{ready}}/{{capacity}} charges",
    probeLostHint: "Last probe shot down here {{age}} · a charged probe battery stands there",
    probeCoolingShort: "Probe in {{duration}}",
    attack: "Plan an attack",
    attackNeutralAgain: "Raid again · claim unchanged",
    attackNeutralAgainShort: "Raid again",
    attackOriginRecovering: "Attack · origin recovering",
    attackSilentSpace: "Cannot attack · closed in Silent Space",
    attackSilentSpaceShort: "Silent Space",
    attackShipyardRevolt: "Cannot attack · shipyard revolt",
    attackShipyardRevoltShort: "Shipyard revolt",
    radiationHere: "Radiation cloud: every ship here loses {{pct}}% of its hull a minute. Past 20% it waits for the Repair Station.",
    radiationShelter: "Inside a radiation cloud, but under a shelter: ships here take no dose.",
    windowOpen:
      "Their fleet is not home. This is the window the whole game is about.",
    distance: "Distance",
    reach: "Your reach",
    reachUnknown: "—",

    headlineFleetAway: "Fleet away",
    headlineFleetHome: "Fleet home",
    headlineVeiled: "Veiled",
    headlineProbed: "Probed {{age}}",
    headlineFought: "Fought {{age}}",
    headlineNone: "No intel",

    installTelescope: "Install a Telescope",
    watchSlot: "Watch · slot {{slot}}",
    replaceSlot: "Slot {{slot}} · replace {{target}}",
    watching: "Watching {{target}}",
    sendProbe: "Send a probe · {{alloy}} alloy · {{crystal}} crystal",
    probeAway: "Probe away · reports back in {{duration}}",
    /*
      ONE LOOK PER WORLD PER HOUR (D121). The control says which world is closed
      and for how long, rather than letting the player spend the tap to find out.
    */
    probeCooling: "You just looked here · another probe in {{duration}}",
    markRival: "Mark rival",
    rivalMarkedAction: "Rival",
    rivalMarked: "{{commander}} is now your Rival.",
    rivalCleared: "{{commander}} is no longer marked as your Rival.",
    rivalHeading: "Your story this season",
    rivalMarkedBadge: "Marked rival",
    rivalEncounters: "Encounters",
    rivalYourRaids: "Your raids",
    rivalTheirRaids: "Their raids",
    rivalDominion: "Dominion",
    rivalDominionValue: "+{{gained}} · −{{lost}}",
    rivalLastContact: "Last contact {{age}}",
    rivalProbeOnly:
      "You have looked at this world, but neither side has opened fire yet.",
    rivalNoContact:
      "You marked this commander. The first move between you is still waiting.",
    rivalAhead:
      "You hold the edge. They have more Dominion to win back from you.",
    rivalBehind: "They hold the edge. The debt is still open.",
    rivalEven:
      "The ledger between you is balanced. The next encounter breaks it.",
    rivalFeud: "{{count}} encounters have made this more than a single raid.",
    rivalPurpose:
      "Pins this commander and your shared season record. It grants no combat or intel bonus.",
  },

  asteroid: {
    eyebrow: "Level {{level}} asteroid",
    title: "Passing rock",
    summaryOre: "{{amount}} ore",
    summaryAnomaly: "{{amount}} ore · isotope anomaly",
    working_one: "{{count}} craft already working this rock · {{state}}",
    working_other: "{{count}} craft already working this rock · {{state}}",
    stateReturning: "heading home",
    stateInbound: "inbound",
    noCraft: "No Prospectors at home",
    tooLate: "It will be gone before you arrive",
    researchNeeded: "Research Isotope Spectrometry first",
    /**
     * THE MINUTE AFTER A TRIP THAT COST NOTHING. D183.
     *
     * The wait is the whole message, so the wait is the whole sentence — a rail
     * that spent a line explaining the rule would be a paragraph doing a design's
     * job. Where the rule came from belongs in the docs, not on the control.
     */
    resting: "Craft resting · {{duration}}",
    send: "Send {{count}} · {{duration}}",
    oreLeft: "Ore left",
    leavesIn: "Leaves in",
    composition: "Composition",
    compositionValue: "{{percent}}% crystal",
    compositionUnknown: "Isotope composition unknown",
    compositionIsotope: "{{crystal}}% crystal · {{deuterium}}% Deuterium",
    deuteriumRoute:
      "Send Prospectors to recover Deuterium. The return haul lands in the Works; Collect it into storage.",
    speed: "Speed",
    speedValue: "{{rate}}/min",
    taken: "Somebody has already taken {{amount}} out of it.",
    untouched: "Untouched. First craft to reach it takes what it can carry.",
    // "{{total}} between them" is nonsense about a single craft, in either language.
    fleetLine_one: "{{count}} Prospector at home · carries {{hold}}",
    fleetLine_other:
      "{{count}} Prospectors at home · each carries {{hold}} · {{total}} between them",
    derrickPitch:
      "A <0>{{name}}</0> in orbit would make that <1>{{hold}}</1> each, and get them there sooner.",
    intercept:
      "Your craft would meet it in {{reach}}, with {{spare}} to spare.",
  },

  haul: {
    fits: "{{room}} room in the works when they are home: the whole haul fits.",
    spill_one: "Only {{room}} room in the works when they are home: {{what}} will not fit and is lost.",
    spill_other: "Only {{room}} room in the works when they are home: {{what}} will not fit and are lost.",
    amount: { alloy: "{{value}} alloy", crystal: "{{value}} crystal", deuterium: "{{value}} Deuterium" },
    storeFull: "Your store is full too: spend some first.",
    collectFirst: "Collect first",
  },

  craftPicker: {
    label: "How many to send",
  },

  debris: {
    eyebrow: "Wreckage",
    titleUnknown: "Debris field",
    titleOver: "Debris over {{planet}}",
    summarySalvage: "{{amount}} salvage",
    working_one: "{{count}} craft already there · {{state}}",
    working_other: "{{count}} craft already there · {{state}}",
    stateReturning: "heading home",
    stateInbound: "inbound",
    noCraft: "No craft at home",
    measuring: "Working out the flight…",
    tooLate: "It will be gone before you arrive",
    resting: "Craft resting · {{duration}}",
    send: "Send {{count}} · {{duration}}",
    alloyLeft: "Alloy left",
    crystalLeft: "Crystal left",
    deuteriumLeft: "Deuterium left",
    goneIn: "Gone in",
    yourHold: "Your hold",
    body: "Somebody lost a fleet here. It is fading, and everyone can see it — whoever gets there first takes what is left.",
  },

  run: {
    eyebrowHome: "Coming home",
    eyebrowSalvage: "Salvage run",
    eyebrowOutbound: "Outbound",
    title_one: "{{count}} Prospector",
    title_other: "{{count}} Prospectors",
    homeIn: "Home in",
    reachesIn: "Reaches it in",
    meetsRockIn: "Meets the rock in",
    target: "Target",
    targetWreck: "Wreckage over {{planet}}",
    targetWreckAnon: "Wreckage over a world",
    targetDecayed: "Field has decayed",
    targetRock: "Level {{level}} rock",
    targetRockGone: "Rock has passed",
    carrying: "Carrying {{alloy}} alloy and {{crystal}} crystal.",
    carryingDeuterium:
      "Carrying {{alloy}} alloy, {{crystal}} crystal and {{deuterium}} Deuterium.",
    emptySalvage:
      "Arrived to find the field already picked over. Coming back empty.",
    emptyRock: "Arrived to find the rock already stripped. Coming back empty.",
    salvageNote:
      "A field does not move, and everybody can see it. {{clock}} Whoever gets there first takes what they can carry.",
    salvageClock: "It is gone in {{duration}}.",
    miningNote:
      "Flying to where the rock will be, not where it is. Whoever gets there first takes what they can carry.",
  },

  thread: {
    eyebrowProbeHome: "Probe coming home",
    eyebrowProbeOut: "Probe outbound",
    eyebrowFleetHome: "Fleet returning",
    eyebrowFleetOut: "Fleet outbound",
    arrivesIn: "Arrives in",
    craft: "Craft",
    craftUnknown: "—",
    returning: "On its way back. Nothing more to decide.",
    outbound: "This flight cannot be recalled.",
    /** A raid or a transfer may be turned once before it arrives (K8). */
    recallable: "It can be turned home once before it arrives; the way back takes as long as it has flown.",
    outboundPirate: "The engagement has begun; this raid can no longer turn.",
  },

  contact: {
    eyebrowBattle: "A raid is landing",
    eyebrowInbound: "This contact is coming for you",
    eyebrowSalvage: "Somebody is salvaging",
    eyebrowMining: "Somebody is mining",
    eyebrowProbe: "Somebody is scouting",
    eyebrowOrbit: "Waiting in orbit",
    eyebrowMoving: "Somebody is moving",
    titleUnknown: "Unidentified",
    eyebrowUnknown: "Something is out there",
    unknownHint:
      "Outside your Telescope sight. When this contact enters sight, its craft type and, for a fleet, its exact hulls and counts become readable.",
    /**
     * RADAR L5 NAMES THE KIND WITHOUT NAMING THE CRAFT.
     *
     * The top of the ladder, paying out on ordinary traffic rather than only on a
     * raid aimed at you. It has to say WHERE the reading came from, or the panel
     * would be claiming sight it does not have — and the fog hides, never lies.
     */
    radarKind: "Radar reads it as a {{kind}}. Nothing else at this range.",
    titleBattle: "Under fire",
    titleRocket: "Cargo rocket",
    rocketAlone: "No ships left with it",
    titleFleet: "Squadron",
    titleProbe: "Probe",
    titleMining: "Mining run",
    titleHarvest: "Salvage run",
    titleDeathStar: "Death Star",
    titlePirate: "Pirate fleet",
    eyebrowPirate: "Pirates are out there",
    boundaryPirate:
      "You can see the pirates themselves and what they fly. Nothing about where they came from, and nothing about their orbit — a pirate is a position, not a route.",
    working: "Working",
    craftCount_one: "{{count}} ship",
    craftCount_other: "{{count}} ships",
    /**
     * A SILHOUETTE, NOT A ROSTER. D123.
     *
     * The panel used to name every hull in somebody else's squadron, which is what
     * Radar L4 and L5 are sold for. What a stranger reads now is roughly how much
     * is out there — and the word chosen has to make clear it is an estimate, or
     * the interface is quietly claiming a precision the payload does not have.
     */
    massLight: "Small fleet",
    massMedium: "Mid-sized fleet",
    massHeavy: "Large fleet",
    massHint: "Size only — no manifest at this range.",
    inboundHint:
      "Radar knows it is aimed at one of your worlds. Its arrival time is delivered separately as a timed warning.",
    bombarding: "Bombarding",
    settling: "Settling now",
    unattributed: "Unattributed",
    arrivalUnknown: "Arrival unknown",
    inboundNoClock: "Aimed at you · no arrival time",
    craftLabel: "Craft",
    craftUnknown: "—",
    statusLabel: "Status",
    statusOrbit: "In orbit",
    statusLanded: "Landed",
    arrivesIn: "Arrives in",
    arrivesUnknown: "Unknown",
    boundaryBattle:
      "A fleet is over that world and firing. If it is inside Telescope sight, its exact formation is visible; whose it is, where it came from and who wins are not.",
    boundarySalvage:
      "A salvage run is public — the field and the clock. Its route and what it brings home are not.",
    boundaryMining:
      "You discovered this rock, so its mining race is visible: target and clock. The route and what comes home stay private.",
    boundaryFleet:
      "Inside Telescope sight you can identify the craft itself; for a fleet, its exact hulls and counts are visible. Its owner, origin and destination are not.",
    boundaryUnknown:
      "You can see movement only. Craft type, size, owner, origin and destination are absent from this reading.",
    boundaryBattleBase: "A fleet is over that world and firing. You can see its ships; whose it is, where it came from and who wins are not known.",
    boundaryFleetBase: "You can see the ships and counts of every fleet on its way. Its owner, origin and destination are not known.",
    telescopeHint:
      "Watching a world tells you whether its fleet is home. That is the information that turns movement on the map into a possible attack window.",
    wreckHint:
      "Wreckage is public. Whatever is left of both fleets will be in orbit there shortly, and anyone may go and get it.",
  },
} as const;

/**
 * KORSAN FİLOLARI — the third thing in the galaxy worth flying at. D150.
 *
 * Every line here has to make the RULE visible: the level, the handicap it buys,
 * the deadline and the odds of towing a ship home. A rule the player cannot see is
 * not a usable rule (D124), and this is the only surface any of them appear on.
 */
export const pirate = {
  profit: {
    title: "Estimated net return",
    net: "Net return",
    range: "Estimated range",
    PROFIT: "Likely profitable",
    RISK: "Profit is uncertain",
    LOSS: "Likely to lose resources",
    empty: "Choose ships to estimate your return.",
    unavailable: "Reward information is unavailable; profit cannot be estimated.",
    pending: "Updating the estimate…",
    loot: "Loot brought home",
    salvage: "Collector recovery",
    loss: "Lost ships",
    repair: "Paid repairs",
    fuel: "Round-trip fuel",
    uncertain: "Estimates are not guaranteed. Other raids can reduce the reward before you arrive.",
    exclusions: "Captured ships and uncollected public wreckage are excluded.",
    value: "The verdict compares resources by their production value.",
    cargo: "Surviving holds may leave some loot behind.",
    losses: "Ship losses are possible with this fleet.",
    radiation: "Known flight radiation is included. Return speed and the route may change.",
  },
  title: "Pirate fleet",
  /** Level and callsign together. The callsign is season-unique and leaks no index. */
  name: "Pirate fleet L{{level}}-{{callsign}}",
  level: "Level {{level}}",
  eyebrow: "Level {{level}} pirates",
  /** The one combat modifier in the feature, stated as a number the player can price. */
  damagePenalty: "This fleet deals {{percent}}% less damage",
  /** Opens the same commitment sheet a raid on a world opens. D150. */
  attack: "Attack",
  yourFleet: "Your fleet",
  atHome: "{{count}} at home",
  fewer: "Fewer {{name}}",
  more: "More {{name}}",
  quantity: "How many {{name}}",
  max: "Send every {{name}}",
  maxShort: "Max",
  noShipsAtHome: "No ships at this world to send.",
  eyebrowUnknown: "Unidentified contact",
  pickShips: "Pick at least one ship",
  fuelCost: "Fuel {{amount}} deuterium",
  noFuel: "Not enough deuterium for the round trip",
  noBay: "No free flight bay",
  tooSlow: "Your slowest ship cannot catch it",
  roster: "Crew",
  rosterUnknown: "Crew unknown at this range",
  unknownContact: "Unidentified contact",
  mass: "Mass",
  leavesIn: "Leaves in",
  reach: "Reaches it in {{duration}}",
  reachLabel: "You arrive in",
  /**
   * WHAT THE CREW IS WORTH, ON THE SHEET'S OWN AXIS. D183.
   *
   * "Strength" rather than "value": both numbers on the comparison a tap later are
   * resource value, and a rail that named the unit would be explaining arithmetic
   * where the player only needs to know which figure is bigger.
   */
  strengthLabel: "Firepower",
  tooLate: "It leaves the area before you could reach it",
  unreachable: "Nothing at this world could catch it",
  alreadyRaiding: "This world already has a raid out there",
  outOfSight: "Not on your sensors",
  noShips: "No ships at home",
  captureHint: "A decisive win may hand you one ship from its crew",
  captured: "{{hull}} captured",
  captureMissed: "Nothing left worth towing home",
  send: "Send {{count}} · {{duration}}",
  outbound: "A pirate raid can be called back once before its engagement begins.",
  holdsHint: "Once its warships are down, its holds cannot escape — they are taken too.",
  /**
   * YOU CANNOT SEE THIS ONE — WHICH IS NOT THE SAME AS "THIS IS OLD". D160.
   *
   * The line says what the faded craft on the disc says: no circle of yours covers
   * it, and it is here because you identified it once. The figures are still
   * current — an orbit is solvable and the crew is the lane's live state, exactly
   * as a rock you have found keeps reporting its remaining ore.
   */
  remembered: "Tracked since you identified it · not on your sensors now",
  /** The boundary, stated — the same job the contact panel's last line does. */
  boundary:
    "An identified pirate stays listed until destroyed or expired. Outside sensor range, you retain its track and known crew. Live sight still depends on sensor range.",
  hoardHint: "What you carry home is capped by the holds you brought.",
} as const;
