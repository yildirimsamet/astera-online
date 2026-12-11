/**
 * YOUR OWN WORLD — the four decision groups, the rows they are made of, the
 * detail sheet behind each row, and the launch planner.
 */

export const planet = {
  tacticalStock: {
    "stock": "Stock {{used}}/{{total}}",
    "charges": "Charges {{used}}/{{total}}",
    "ready": "Ready: {{count}}",
    "loading": "Building: {{count}}",
    "paused": "Paused: {{count}}",
    "flight": "In flight: {{count}}",
    "empty": "Empty"
  },

  radiationProtection: {
    aegisReduction: "Aegis absorbs {{rate}} HP/min.",
    "planet": "Planet radiation protection",
    "planetInfo": "About planet radiation protection",
    "aegisSource": "Aegis · Level {{level}}. Each active level reduces radiation damage to ships on this planet by 1 HP/min.",
    "planetScope": "Protects ships in the hangar, workshop and visiting clan fleets. Each ship’s own radiation protection further reduces the remaining damage. Aegis does not protect ships at monuments.",
    "emptyShield": "At 0 HP, Aegis provides no radiation protection. Protection returns once it has at least 1 HP.",
    "restores": "Protection returns in {{time}}",
    "ship": "Ship radiation protection",
    "shipInfo": "About ship radiation protection",
    "immune": "Immune",
    "immuneInfo": "Mining craft and ground defences take no radiation damage.",
    "shipResearch": "Radiation Shielding · Level {{level}}: reduces radiation damage to this ship by {{percent}}%.",
    "shipScope": "This protection also works at monuments. On a planet, Aegis provides additional protection."
},
  radiationBomb: {
    colonyEffects: "Colonies: −{{loyalty}} loyalty points · up to {{faults}} new faults.",
    colonyRules: "These extra effects apply only to colonies. At zero loyalty, the colony becomes neutral. New faults require Core level 6 or higher on the target colony and no fault protection. Active faults cannot repeat. Aegis does not prevent loyalty loss or faults.",
    colonyResult: "Colony loyalty {{before}}% → {{after}}%.",
    colonySeceded: "Colony loyalty reached zero; the colony becomes neutral.",
    faultResult: "New faults: {{faults}}.",
    strengthLabel: "Before protection",
    durationLabel: "Effect duration",
    honor: 'When Honor is active, actual damage earns at most 2.5 Honor per bomb. Pressuring weak targets can cost Honor.',
    sources: 'Radiation sources',
    "refund": "Repairs cancelled and fully refunded.",
    "intercepted": "L{{level}} radiation bomb intercepted.",

  "radiation": "Radiation",
  "unit": "HP/min",
  "rate": "{{rate}} HP/min",
  "perShip": "Unprotected damage · up to 50 HP/min",
  "protectedRate": "After protection: {{rate}} HP/min per ship",
  "decrease": "In {{time}} → {{rate}} HP/min",
  "permanent": "Persistent radiation",
  "title": "Radiation Bomb",
  "level": "Level {{level}}",
  "build": "Build L{{level}}",
  "ready": "Ready to launch",
  "building": "Building · {{time}}",
  "paused": "Production paused",
  "flying": "In flight · stock occupied",
  "empty": "Stock empty · 0/1",
  "stock": "One per level. Levels build in parallel; a flying bomb keeps its slot.",
  "effect": "Each bomb creates 30 minutes of radiation at its target. Damage from multiple hits adds up. Total radiation damage is capped at 50 HP/min before protection.",
  "workshop": "Repairs and dismantling stop when radiation exceeds Aegis protection. Ongoing repairs are cancelled and all paid resources are refunded.",
  "launch": "Launch L{{level}}",
  "flight": "Flight: {{time}}",
  "noRecall": "Cannot be recalled. If the planet becomes attack-protected before impact, the bomb has no effect.",
  "target": "Target: {{target}}",
  "launched": "Radiation bomb launched",
  "started": "Radiation bomb production started",
  "need": "Requires Core 13 and Shipyard 5",
  "noBomb": "Build a bomb on this planet first.",
  "environment": "Base radiation",
  "bombSource": "Bomb · L{{level}}",
  "sourceEnd": "{{time}} remaining",
  "launchTitle": "Radiation strike",
  "impact": "Radiation impact",
  "hit": "L{{level}} hit. Radiation lasts 30 minutes.",
  "ineffective": "The target was protected at impact. The bomb was consumed."
},
  abandon: {
    "action": "Abandon colony",
    "title": "Abandon colony",
    "cancel": "Keep colony",
    "confirm": "Abandon",
    "pending": "Abandoning…",
    "irreversible": "This colony becomes neutral and frees one colony slot. You cannot undo this action.",
    "keeps": "Buildings, satellites, resources and ground defences stay on the planet. Ready Death Stars and interceptor charges also stay.",
    "ships": "Except Prospectors, ships at home and in repair move to your capital. Their damage stays.",
    "prospectors_one": "The Prospector here is lost with the colony.",
    "prospectors_other": "The {{count}} Prospectors here are lost with the colony.",
    "queue": "Construction, production and repair orders are cancelled without a refund.",
    "rule": "All flights and missions connected to this colony must finish first.",
    "checking": "Checking active missions…",
    "blocked": "You cannot abandon this colony yet",
    "recheck": "Check again",
    "checkFailed": "Could not check active missions. Check again when your connection returns.",
    "success": "You abandoned {{planet}} · the colony is now neutral",
    "reasons": {
      "FLIGHT": "A flight connected to this colony is still active. Wait until it finishes.",
      "MINING": "A mining or salvage mission is still active. Wait for the craft to return.",
      "PIRATE": "A pirate raid is still active. Wait for the fleet to return.",
      "TRADE": "A trade mission is still active. Wait for the ships to return.",
      "CONVOY": "An intergalactic convoy mission is still active. Wait for the fleet to return.",
      "CLAN_WAR": "This colony has ships in a joint clan operation. Recall them or wait for their return.",
      "CLAN_SUPPORT": "Support ships are travelling, stationed or returning. Recall sent support or return hosted support, then wait for landing.",
      "MONUMENT": "This colony has a monument fleet or probe away. Recall the fleet or wait for the probe to return.",
      "STRATEGIC": "Strategic production, a strike or an interception is still active. Wait until it finishes.",
      "AWAY_SHIPS": "Some ships from this colony are still away. Wait until all ships return.",
      "RECOVERY": "This colony is recovering or under occupation protection. Wait until that period ends.",
      "SECESSION": "This colony has reached zero loyalty and is separating. Wait for the ownership update."
    }
  },
  recovery: "Recovery in progress · systems return in {{duration}}",
  empActive: "EMP · Aegis at zero and unable to regenerate; ground defences cannot fire or take damage for {{duration}}.",
  capacityNext: "With {{name}}: {{total}} per world",
  /**
   * THE COUNTER TO THE THING ABOVE. T10 · T12.
   *
   * Its own block rather than a `deathStar` sub-key: they are two controls on two
   * different tabs, and the day either is reworded the other must not move with
   * it. `docs/interface.md` I1 — every requirement is a door and names itself.
   */
  interceptor: {
    capacity: "Capacity: {{used}} / {{total}} charges",
    eyebrow: "Anti-strategic battery",
    tally: "{{used}} of {{total}} charges loaded",
    none: "No charge loaded",
    building: "Loading · {{duration}}",
    paused: "Loading paused during recovery",
    ready: "Charges loaded: {{count}}",
    noRadar: "Loaded · Radar ring is offline",
    build: "Load charge",
    started: "Charge loading",
    short: "Stops a Death Star or a radiation bomb.",
    hint: "Stops one Death Star or radiation bomb at the Radar interception ring or when identified in Telescope sight. Each shot spends one charge from the target planet’s battery.",
    colonyHint: "Every Death Star that gets through costs this colony {{loss}} loyalty and breaks 1 random fault.",
    noRadarHint:
      "The charge remains loaded, but this world has no Radar interception ring. Restore its Uplink and Radar 3; Telescope sight from another world can still trigger it.",
    needRadar: "Radar L{{level}}",
    needUplink: "Uplink in orbit",
    needOperational: "World operational",
    buildSecond: "Load another charge",
  },
  probeBattery: {
    eyebrow: "Probe defence battery",
    none: "Not installed",
    building: "Installing · {{duration}}",
    ready: "Armed · probes are easier to catch here",
    next: "Next charge {{duration}}",
    recent: "Last {{minutes}} min: {{count}} shot down",
    empty: "No charge · next {{duration}}. With no charge your world is as if it had no battery.",
    offline: "Offline · {{reason}}",
    offlineEmp: "an EMP is in effect",
    offlineRecovery: "the world is recovering",
    offlineRadar: "needs effective Radar {{level}}",
    short: "Shoots down the probes it catches on their approach.",
    hint: "While it holds a charge this world catches probes more easily: {{base}}% + 13% × (Radar − the sender's Shipyard), at most {{max}}%. A caught probe is shot down on its approach and brings no report. It catches a probe from a Shipyard like yours {{example}}% of the time. Level {{level}}: {{capacity}} charges, one refilled free every {{minutes}} minutes; each level adds {{step}}% to the catch. With no charge your world is as if it had no battery.",
    build: "Install the battery",
    started: "Battery installing",
    level: "Lv {{level}}",
    upgrade: "Upgrade · Lv {{level}}",
    upgradeNote: "Lv {{level}}: {{capacity}} charges · catch +{{step}}%",
    upgrading: "Lv {{level}} upgrade · {{duration}}",
    upgradeStarted: "Battery upgrading",
  },

  deathStar: {
    empDuration: "EMP duration",
    loyaltyDamage: "Loyalty per colony hit",
    /** The one line beside the rule's "?" on the forge (G2-g). */
    rule: "Zeroes the target's Aegis and silences its ground defences.",
    tally: "{{used}} of {{total}} weapons held",
    none: "No Death Star on this world",
    building: "Building · {{duration}}",
    paused: "Build paused during recovery",
    ready: "Ready to launch",
    stock: "{{ready}} ready · {{building}} building · {{held}}/{{capacity}}",
    build: "Build",
    started: "Death Star construction started",
    hint: "Drops the target's Aegis to zero. For 1 hour the Aegis does not refill and ground defences sit out every fight. Each hit on a colony takes {{loss}} loyalty and breaks 1 random fault. Hit a colony at 100 loyalty {{hits}} times in a row and it falls and turns neutral.",
    needCore: "Core L{{level}}",
    needShipyard: "Shipyard L{{level}}",
    needOperational: "World operational",
    buildTime: "{{duration}} · one weapon · no recall",

    needs: 'Needs {{need}}',
  },
  tabs: {
    label: "Planet categories",
    defendProblem: "Defend",
    defendQuestion: "Upgrade Aegis, the Store and ground defences here.",
    orbitProblem: "Intel",
    orbitQuestion: "Build the tools that help you see rivals.",
    reachProblem: "Fleet",
    reachQuestion: "Develop your ships and range here.",
    growProblem: "Economy",
    growQuestion: "Grow your resources and building level limit here.",
    tacticalProblem: "Tactical",
    tacticalQuestion: "Build and manage tactical tools here.",
    bays: "Tactical bays",
    weaponsBay: "Weapons",
    labBay: "Laboratory",
  },


  queue: {
    /** The end of all the work in one lane, which no screen used to carry. */
    waiting: "Queued",
    /** An idle lane, folded to one line while another works (G2-c). */
    freeSlots_one: "{{count}} free slot",
    freeSlots_other: "{{count}} free slots",
    ends: "ends {{time}}",
    segment: "{{name}} · {{duration}}",
    cancelOne: "Cancel {{name}}",
    title: "Build queues",
    idle: "Nothing building",
    capacity: "{{count}} slots each",
    construction: "Construction",
    yard: "Yard",
    repair: "Repairs",
    slotFree: "Free",
    empty: "No work committed",
    committing: "committing…",
    staged: "starts when claimed",
    queued_one: "{{count}} order queued",
    queued_other: "{{count}} orders queued",
    unitsQueued_one: "{{count}} unit queued",
    unitsQueued_other: "{{count}} units queued",
    afterQueue: "After queue",
    cancel: "Cancel",
    cancelling: "Cancelling…",
    refund:
      "Refund: {{alloy}} alloy · {{crystal}} crystal · {{deuterium}} Deuterium",
    cancelled:
      "Order cancelled · {{alloy}} alloy, {{crystal}} crystal and {{deuterium}} Deuterium returned",

    /**
     * THE SECOND BEAT ON A CANCEL. Owner report.
     *
     * The price of cancelling was on a `title` attribute — a hover tooltip, on a
     * phone — so the half that burns was not merely unconfirmed, it was never on
     * screen at all. It leads with what is DESTROYED: a refund figure alone reads
     * as a gain, because the player is being handed resources.
     */
    confirm: {
      eyebrow: "Cancel an order",
      lead: "{{share}}% of what this order cost is destroyed. The rest comes back now.",
      lost: "Destroyed",
      kept: "Returned",
      progress: "This order's progress is lost. A new order starts from the beginning.",
      commit: "Cancel the order",
      back: "Keep it",
    },
  },

  capacity: {
    hangarBand: "Fleet room",
    hangarFull: "Hangar is full: {{used}} / {{total}} room is committed. Raise the Hangar to build more ships.",
    hullUse:
      "Each uses {{bulk}} space · {{used}} / {{total}} committed after the queue.",
    full: "No room: {{used}} / {{total}} space is already committed. Raise the relevant capacity first.",
  },

  /** What each structure is for, in one line, where the row states it. */
  roles: {
    vault:
      "Sets each resource's storage capacity. Raids cannot take the smaller of 10% of capacity or 8 hours of production.",
    shipyard:
      "Unlocks new ships and speeds ship and ground-defence production. It improves probe accuracy and stealth.",
    refinery:
      "Raises hourly alloy output; the store is measured in hours, so what it holds grows with it. Most buildings and ships spend this.",
    extractor:
      "Raises hourly crystal output; the store is measured in hours, so what it holds grows with it. Advanced ships, instruments and research spend crystal.",
    coreCapped_one:
      "{{count}} building upgrade is blocked until the Command Core is raised.",
    coreCapped_other:
      "{{count}} building upgrades are blocked until the Command Core is raised.",
    coreClear:
      "Structures except the Hangar cannot exceed this world's Command Core level. The Core speeds instruments and satellites other than Uplink.",
  },

  defend: {
    escapeMinimum: "Tactical retreat needs at least {{minimum}} fighting ships here · {{count}} of {{minimum}} ready",
    strategicBand: "Strategic defence",
    strategicNote:
      "One charge destroys the next Death Star detected by Radar 3 or identified in Telescope sight. The charge is spent when it fires.",
    /** Taktik geri çekilme: the defender's own threshold and the fuel it takes. */
    escapeReady:
      "Tactical retreat · a raid with {{ratio}}× the power of this line (ships and active guns) that would wipe it out finds your ships gone · the lift burns {{fuel}} Deuterium",
    escapeShort:
      "Tactical retreat · your ships would run from a raid with {{ratio}}× the power of this line (ships and active guns), but the lift needs {{fuel}} Deuterium and the tank holds {{stock}}",
    buildBand: "Defences",
    lineFold: "Defensive line",
    shieldNote:
      "Aegis absorbs damage before it reaches your units and regenerates 35% of its maximum each hour.",
    /* The figures moved into `CapacityBar`; the band keeps the RULE. */
    groundNote:
      "Ground guns never leave the world. Thorns counter Bulwarks, Harpoons counter Skirmishers, and Bastions counter Lances.",
    thornNone:
      "Light guns with an advantage against Bulwark-class hulls; vulnerable to Lance-class hulls.",
    thornStanding:
      "{{count}} standing. Strong against Bulwark-class hulls; weak against Lance-class hulls.",
    thornGain: "Thorns",
    harpoonNone: "Lance-class ground defence. Strong against Skirmishers and weak against Bulwarks.",
    harpoonStanding: "{{count}} standing. Strong against Skirmishers and weak against Bulwarks.",
    harpoonGain: "Harpoons",
    bastionNone:
      "Heavy guns with an advantage against Lance-class hulls; vulnerable to Skirmishers.",
    bastionStanding:
      "{{count}} standing. Strong against Lance-class hulls; weak against Skirmishers. After combat, 60% of destroyed ground guns are restored, rounded down.",
    groundGain: "Ground units",
    aegisPointer: "A shield is hardware — the <0>{{name}}</0> is under Orbit.",
  },

  orbit: {
    contextLabel: "Orbit network",
    networkBand: "Connection",
    networkNote:
      "The Uplink spends one socket to unlock the Telescope and Radar.",
    intelBand: "Planet instruments",
    intelNote: "They gain levels and never consume an orbit socket.",
    inOrbitBand: "In orbit",
    inOrbitNote: "Each one takes a slot. Built once — they have no levels.",
    onPlanetBand: "On the planet",
    onPlanetNote:
      "No slot needed. These have levels — raise them as far as your Command Core allows.",
    slotsFree_one: "{{count}} slot still free above",
    slotsFree_other: "{{count}} slots still free above",
    slotsNone: "orbit is full",
    slotsUsed: "{{used}}/{{total}}",
    slotsNext: "+1 at Core L{{level}}",
    rackLabel: "Orbit slots",
    slotEmpty: "Empty",
    inactiveSatellite:
      "Owned, but inactive until the Command Core reopens this orbit slot.",
    inactiveUplink:
      "L{{owned}} owned, but inactive until an Uplink is active again.",
    inactiveCore:
      "L{{owned}} owned · L{{active}} active until the Command Core is restored.",
    alreadyInOrbit: "already in orbit",
  },

  reach: {
    orbitBand: "Operations satellites",
    orbitNote:
      "A Derrick improves this world’s Prospectors; a Beacon speeds its raid and transfer fleets. Each satellite uses one orbit slot.",
    family: {
      OFFENSIVE: {
        label: "Offensive hulls",
        note: "Raiders buy speed and strikers buy attack. Rows run from Tier 1 to Tier 4.",
      },
      DEFENSIVE: {
        label: "Defensive hulls",
        note: "Fortresses buy durability with speed; escorts keep more fleet tempo. Rows run by tier.",
      },
      CARGO: {
        label: "Cargo hulls",
        note: "Unarmed transports trade route speed against hold capacity and need surviving escorts.",
      },
      SPECIALIST: {
        label: "Specialist hulls",
        note: "Narrow answers to a visible problem; their premium is wasted against the wrong target.",
      },
      PHYSICAL: {
        label: "Warships",
        note: "Eight roles that counter each other through position, range and formation. No class bonus.",
      },
    },
    frontierBand: "Frontier research",
    frontierNote:
      "Research uses your commander-wide queue. Construction and Yard keep running separately.",
    isotopeName: "Isotope Spectrometry",
    isotopeTag: "Unlocks Deuterium mining",
    isotopeRole:
      "Shows the Deuterium in isotope rocks and lets you send Prospectors to them. The return haul enters the Works.",
    denseName: "Dense Fuel Cells",
    denseTag: "Unlocks Ship Propulsion",
    denseRole:
      "To reveal it, fill your cargo in one raid while loot remains at the target. Completion unlocks Ship Propulsion research.",
    graviticName: "Gravitic Charges",
    graviticTag: "Unlocks the Nullifier",
    graviticRole:
      "Attack a defended world with active Aegis to discover this research. Its shield must absorb at least {{share}} of your damage. You need not win. This unlocks the Nullifier, which deals five times its attack to shields.",
    gridName: "Interception Grid",
    gridTag: "Shoots down a Death Star",
    gridRole:
      "A loaded charge destroys the next Death Star detected by Radar 3 or identified in Telescope sight · requires an Uplink",
    stockpileName: "Strategic Stockpile",
    stockpileTag: "Keep a second weapon on the pad",
    stockpileRole:
      "A second Death Star, built after the first · the wait is unchanged",
    waspDoctrineName: "Wasp Doctrine",
    lanceDoctrineName: "Lance/Breacher Doctrine",
    bulwarkDoctrineName: "Bulwark Doctrine",
    groundDoctrineName: "Emplacement Doctrine",
    generalName: "Weapons and Armour",
    generalTag: "Improves combat and cargo ships",
    doctrineTag: "Better attack and armour",
    doctrineRole:
      "Raises ground-defence attack and hull strength together. Class matchups, ground capacity and salvage remain unchanged.",
    yardName: "Yard Automation",
    yardTag: "Builds ships faster",
    yardRole:
      "Shaves build time off every hull · the Shipyard still sets the curve",
    holdsName: "Prospector Holds",
    holdsTag: "Mining craft carry more",
    holdsRole: "Raises every Prospector hold and multiplies with the Derrick’s 2× capacity bonus",
    cargoName: "Cargo Holds",
    cargoTag: "Every hold carries more",
    cargoRole: "Raises raid loot, world transfers and trade convoys alike",
    synthesisName: "Deuterium Synthesis",
    synthesisTag: "Raises the Refinery ceiling",
    synthesisRole:
      "Each level opens three more Deuterium Refinery levels on every world you hold",
    researchNeedCore: "Raise Command Core to L{{level}}",
    researchAct: "Research",
    researchComplete: "researched",
    researchAt: "Researchable in {{duration}}",
    researchIsotopeFirst: "Research Isotope Spectrometry first",
    researchDenseFirst: "Research Dense Fuel Cells first",
    researchGraviticFirst: "Research Gravitic Charges first",
    researchWarAt: "War act opens in {{duration}}",
    researchCargoInsight: "Fill your cargo in one raid while loot remains",
    researchShieldInsight:
      "Have an Aegis absorb at least {{share}} of your raid damage",
    warshipsBand: "Warships",
    warshipsNote: "These hulls attack and defend. Class matchups determine which targets they counter.",
    supportBand: "Support",
    supportNote:
      "Haulers and Runners carry raid or transfer cargo but cannot attack. They remain protected only while combat hulls survive.",
    miningBand: "Mining",
    miningNote: "Prospectors travel only to revealed asteroids or debris fields and return their haul to the Works.",
    ownedGain: "You have",
    hullAwayCount: "{{count}} away",
    hullLocationCounts: "{{home}} in · {{away}} out",
    hullTier: "Lv{{tier}}",
    prospectorLimit: "{{owned}} / {{max}} · limit",
  },

  grow: {
    multiplierBand: "Production satellite",
    multiplierNote:
      "The Foundry raises this world’s alloy, crystal and Deuterium production by 6% and consumes one socket in the shared orbit network.",
  },

  projectSheet: {
    frontier: "Frontier research",
    complete: "Research complete",
    cost: "Research cost",
    once: "Placed once in your commander-wide Research queue.",
  },

  /** Why a row cannot be pressed yet. Each is a door, so each names its fix. */
  blocked: {
    core: "Core L{{level}}",
    uplink: "an Uplink in orbit",
    orbitSlot: "a free orbit slot",
    shipyard: "Shipyard L{{level}}",
    research: "{{research}} {{level}}",
    requirements: "Requires: {{requirements}}",
    maxed: "at its highest level",
    queueFull: "3 orders are already waiting. Finish or cancel one to add this.",
    queueFullShort: "Queue full",
  },

  /** What a purchase says once it has landed. */
  done: {
    raised: "{{name}} is now L{{level}}",
    instrument: "{{name}} online at L{{level}}",
    satellite: "{{name}} is in orbit",
    built: "{{count}} × {{name}} built",
    researched: "{{name}} complete",
    queued: "{{name}} L{{level}} queued",
    queuedSimple: "{{name}} queued",
    unitsQueued: "{{count}} × {{name}} queued",
  },

  buildSheet: {
    specialRole: {
      title: 'Special role',
      nullifierEffect: 'Active Aegis · {{multiplier}} damage',
      nullifierLimit: 'Bonus damage hits only the shield; it never spills into ships or ground guns. When the shield is empty, it uses its normal attack.',
      collectorEffect: 'Up to {{amount}} resources per surviving ship',
      collectorUse: 'Add it to an attacking fleet with combat ships. It collects that battle’s wreck and brings the resources home.',
      collectorLimit: 'Adds no loot cargo and collects no salvage while defending. It cannot be sent to asteroids or debris fields.',
    },
    eyebrowGround: "Ground defence · never leaves",
    eyebrowMobile: "Mobile hull",
    howMany: "How many",
    fewer: "Fewer {{name}}",
    more: "More {{name}}",
    quantity: "{{name}} quantity",
    max: "Max {{name}}",
    maxShort: "Max",
    /* The way back down from Max, in one press. */
    reset: "Reset the {{name}} count",
    resetShort: "Reset",
    build: "Build {{count}}",
    capped:
      "You already hold {{count}} — the limit. Craft that are out still count, so you cannot build another.",
    heldOfMax: "{{owned}} of {{max}} held. The ones that are out count too.",
    defenceAfter: "Home defence when complete: {{count}} units",
    maxOf: 'Max · {{value}}',
    byPurse: 'resources limit',
    byHangar: 'Hangar room limit',
    byGround: 'ground room limit',
    byBerth: 'berth limit',
    cycle: 'Class cycle',
    yardFill: 'Yard queue {{used}}/{{total}}',
    standing: '{{value}} standing',
  },
} as const;

/** The ladder behind one row: what this thing becomes. */
export const itemSheet = {
  coreTierGuide: "Core levels & planet tiers",
  coreTierCurrent: "Core L{{level}} → Tier {{tier}}",
  coreTierRule: "Your planet gains one tier for every three Core levels. The highlighted row is your current tier.",
  coreTierLevel: "Core level",
  coreTierPlanet: "Planet tier",
  coreTierRange: "L{{from}}–L{{to}}",
  eyebrowNotInOrbit: "Not in orbit",
  eyebrowInOrbit: "In orbit",
  eyebrowNotInstalled: "Not installed",
  eyebrowLevel: "Level {{level}}",
  actPutInOrbit: "Put in orbit",
  actAlreadyInOrbit: "Already in orbit",
  actInstall: "Install",
  actRaise: "Raise to L{{level}}",
  lockedNote: "Locked — needs {{reason}}.",
  /** The explanation, one tap deeper than the role. */
  howItWorks: "How it works",
  ladderHeading: "What each level buys",
  rungLevel: "L{{level}}",
  /** Where the render next changes: the anticipation hook. */
  nextLook: "New look at L{{level}}",
  /** The construction queue the order joins, as it stands. */
  queueFill: "Build queue {{used}}/{{total}}",
  /** The primary, when the price is not met yet. */
  affordIn: "Enough in {{duration}}",
  short: "Not enough resources",
  orbitalDoesHeading: "What it does",
  orbitalOnce: "Bought once — never raised",
  orbitalFree: "{{free}} of {{total}} free",
  slotHeading: "Orbit slot",
  slotAfter_one: "It takes the dashed slot; {{count}} slot stays free.",
  slotAfter_other: "It takes the dashed slot; {{count}} slots stay free.",
  nextSlotCore: "Command Core {{level}} opens another.",
  orbitalNoSlot: "No free slot — Command Core {{level}} opens the next",
  orbitalNoSlotMax: "No free slot — every slot the Command Core opens is taken",
} as const;

/** The row. One decision, presented as a decision. */
export const upgradeRow = {
  about: "About {{name}}",
  nextTierAlt: "{{name}} at the next tier",
  becomes: "becomes",
  /** Where a ladder ends, so one rung of it can be judged against the whole. */
  ceiling: "of {{value}}",
  affordableIn: "Affordable in <0>{{duration}}</0> at your current rate",
  /**
   * HOW LONG THE WORK ITSELF TAKES — a different clock from `affordableIn`.
   *
   * That one is a property of the wallet and only ever appeared when the player
   * was SHORT; this is a property of the item and shows whether or not they can
   * pay. A commander who can already afford a Citadel used to get no clock at all,
   * which is precisely when the wait is the only thing left to decide.
   */
  takes: "{{duration}}",
  takesLabel: "Takes {{duration}} to build",
  instant: "Instant · ≤5 min",
  instantLabel: "Instant: upgrades of 5 minutes or less take no time",
  /** A row whose level has a top: research ladders are the only ones so far. T12. */
  ladder: "L{{level}} / {{max}}",
  level: "Level {{level}}",
} as const;

/** The control at the right-hand edge of every row. */
export const action = {
  verbRaise: "Raise",
  verbBuild: "Build",
  verbInstall: "Install",
  verbClaim: "Collect",
  verbSend: "Send",
  short: "Short",
  shortfallAlloy: "{{amount}} more alloy",
  shortfallCrystal: "{{amount}} more crystal",
  shortfallDeuterium: "{{amount}} more Deuterium",
  shortfallJoin: " and ",
  shortfallLabel: "Short — needs {{parts}}",
  statAttack: "Attack",
  statHull: "Durability",
  statSpeed: "Speed",
  statSpeedFixed: "fixed",
  statCargo: "Cargo",
  statCargoNone: "—",
  /** What a Garbage Collector lifts off its battle's wreck. It takes the Cargo cell. D200. */
  statSalvage: "Salvage",
  statRoom: "Bulk",
  statFuel: "Fuel",
  /** The rate carries its own span: the row form of the strip prints no labels. */
  statFuelPer: "Fuel per 1,000 distance",
  statFuelNone: "—",
} as const;

/** The portrait and the three verdicts at the top of your own planet. */
export const planetHero = {
  capital: "Capital world",
  colony: "Colony world",
  /**
   * THE WORLD'S OWN TIER, UNDER ITS PORTRAIT. Owner report.
   *
   * The figure the whole galaxy is sorted by — the disc draws a world's size
   * from it, every dossier states it, and since D168 it decides who a commander
   * may fight. It was on screen everywhere EXCEPT a commander's own worlds.
   */
  tier: "Tier {{tier}}",
  /** The one force unit, on the one world the commander knows exactly. D199. */
  firepower: "Firepower",
  perHourSuffix: "/h",
  /** E5: the orbit line under the world — "Orbit 1/2 · +1 at Core L15". */
  orbit: "Orbit",
  disrupted: "Production stopped · raided · {{countdown}}",
  defence: "Defence",
  defenceNone: "None",
  defenceShips_one: "{{count}} ship",
  defenceShips_other: "{{count}} ships",
  defenceGuns_one: "{{count}} gun",
  defenceGuns_other: "{{count}} guns",
  defenceUnarmed_one: "{{count}} transport in the line",
  defenceUnarmed_other: "{{count}} transports in the line",
  defenceDocked_one: "{{count}} in the Repair Station · doesn't defend",
  defenceDocked_other: "{{count}} in the Repair Station · don't defend",
  fleetAway: "{{count}} in the air",
  shield: "Shield",
  shieldNone: "None",
  shieldNoAegis: "no aegis",
  shieldOffline: "Offline",
  shieldCoreOffline: "Command core outage · Aegis is dark",
  defenceCoreOffline: "Ground guns offline · command core outage",
  shieldValue: "{{current}} / {{max}}",
  shieldMeter: "Aegis shield charge",
  shieldRegen: "+{{amount}}/h · before units",
  vaultSafe: "Safe in the vault",
  storeLabel: "Store",
  storeRule: "A higher Store means longer bars; a raid cannot take the shielded box.",
  alloyStore: "{{held}} of {{cap}} alloy, {{safe}} protected",
  crystalStore: "{{held}} of {{cap}} crystal, {{safe}} protected",
  deuteriumStore: "{{held}} of {{cap}} deuterium, {{safe}} protected",
  alloySafe: "{{amount}} alloy safe",
  crystalSafe: "{{amount}} crystal safe",
  deuteriumSafe: "{{amount}} deuterium safe",
  atRisk: "At risk",
  atRiskValue: "{{amount}} exposed",
  /** E5 production row: how full the store is, and the part the Vault keeps from a raid. */
  storeShare: "store {{pct}}%",
  safeShare: "safe {{pct}}%",
  storeFull: "store full",
} as const;

/** The commitment. Everything here is supporting detail for one line. */
export const launch = {
  /** When the world is covered again, under the exposure: the mock's "Dönüş 23:06". */
  fuel: "Fuel",
  eyebrow: "Attack",
  /**
   * THE EYEBROW OF A COMMITMENT AGAINST A RECORD. D151.
   *
   * This sheet is where a fleet stops being recallable, and it named only the
   * action. A target under a live Telescope and a target last seen three days ago
   * opened the identical screen, so the age of the thing being bet on — which the
   * dossier had stamped on every fact row for two releases — was absent from the
   * one surface where it decides anything.
   */
  lastSeen: "last seen {{age}}",
  /**
   * A PIRATE'S CREW AND ORBIT ARE CURRENT even after Telescope discovery is
   * remembered. The urgent clock is how long the target will still be out there.
   */
  goneIn: "gone in {{duration}}",
  back: "Back",
  launching: "Launching",
  commit: "Launch — no recall",
  /** A raid on a world, which may be turned once while it flies (K8); a pirate raid keeps `commit`. */
  commitWorld: "Launch",
  /** B14: the held commit, and the price line under the ships (K8: a world raid turns). */
  holdWorld_one: "Launch {{count}} ship",
  holdWorld_other: "Launch {{count}} ships",
  holdPirate_one: "Launch {{count}} ship",
  holdPirate_other: "Launch {{count}} ships",
  recallNote:
    "Can be recalled once while in flight — it returns in the time already flown. Fuel is not refunded.",
  chooseFleet: "Choose a fleet",
  send: "Send {{count}} ships",
  launched: "Fleet launched. Estimated return: {{duration}}. {{count}} units remain to defend your planet.",
  whileAway: "While this fleet is away",
  defending: "{{count}} units defending home",
  nothingSent: "Nothing sent yet",
  exposedFor: "Estimated fleet absence: {{duration}}",
  oneWayUnknown: "—",
  pace: "Flight speed",
  paceHint: "Slower fleets arrive later and return at the same speed. Lower speed reduces fuel cost. Slower speeds require every flight leg to fit within 12 hours.",
  paceFull: "Full",
  paceFuelValue: "{{amount}} deuterium",
  paceSaved: "{{amount}} deuterium saved",
  paceDelay: "{{duration}} later",
  paceExtra: "{{amount}} deuterium more",
  paceSooner: "{{duration}} sooner",
  paceRounding: "Fuel rounding leaves no fuel savings for this fleet.",
  paceReset: "This fleet uses full speed because the selected speed exceeds the flight time limit.",
  /* The five reasons this commitment can be refused, each stated on the button. */
  noBay: "No flight bay free",
  noFuel: "Not enough deuterium",
  tooLate: "It will be gone first",
  /** Nothing standing at this world is fast enough to catch it. */
  unreachable: "Nothing here can catch it",
  /** Something could — just not the slowest ship in this selection. */
  tooSlow: "Leave the slow ships behind",
  /** A raid at a world has to be able to shoot back. The server refuses this too. */
  noEscort: "Add a warship",
  shipyardRevolt: "Shipyard revolt",
  cargo: "Cargo",
  /** A ceiling on a wreck nobody has made yet, and only for collectors that live. D200. */
  salvage: "Your collectors lift up to {{amount}} of the wreck if they survive",
  atHome: "{{count}} home",
  away: "{{fleet}} away on a flight. Only ships standing on this world can be sent.",
  awaySeparator: " · ",
  awayHull: "{{count}} {{name}}",
  fewer: "Fewer {{name}}",
  more: "More {{name}}",
  quantity: "{{name}} quantity",
  max: "Max {{name}}",
  maxShort: "Max",
  noShips:
    "No ships at home. Build some in the shipyard, or wait for a fleet to come back.",
  warning:
    "This fleet cannot defend your planet until it returns. {{count}} units remain at home.",
  /**
   * WHAT A RAID COSTS THE COMMANDER FOR THE REST OF THE DAY. D183.
   *
   * One sentence beside the exposure warning, because the two are halves of one
   * price. It says what is spent and what that opens — not how the rule works,
   * which is the sheet's own shape rather than a paragraph's job.
   */
  shieldWarning:
    "This gives up your starting shield. Once it is gone, other commanders can raid you too.",
  /** The same price, on the window a heavy defeat bought rather than on the first day. */
  recoveryShieldWarning:
    "This gives up your recovery shield and its +50% output. Once it is gone, other commanders can raid you too.",
  radiationLethal_one: "Radiation on this route destroys {{count}} ship before it arrives. Holding sends it anyway.",
  radiationLethal_other: "Radiation on this route destroys {{count}} ships before they arrive. Holding sends them anyway.",
  radiationHpOutbound: "Outbound radiation: {{hp}} HP per ship.",
  radiationHpReturn: "Returning ships take another {{hp}} HP each.",
  radiationHpHome: "Returns home.",
  radiationHpStays: "Stays at the destination.",
  radiationHpDose: "Flight radiation: {{hp}} HP per ship.",
  radiationHpHealth: "{{count}}× {{hull}} · {{health}}% HP · {{hp}} / {{max}} HP",
  radiationHpDock: "Survivors keep their wounds. Move them into the workshop yourself for paid repair.",
  radiationHpFree: "Survivors keep their wounds. Move them into the workshop yourself for paid repair.",
  radiationHpCombat: "Combat may add damage.",
  radiationDock: "The route crosses radiation: each ship loses about {{pct}}% of its hull. Surviving wounds remain until paid repair.",
  radiationPatched: "The route crosses radiation: each ship loses about {{pct}}% of its hull. Surviving wounds remain until paid repair.",
  fleetsave: "Ships in flight cannot be raided. Your planet can.",
  range: "range {{d}}",
  arrive: "Arrival",
  homeLabel: "Back",
  exposedShort: "fleet away: {{duration}}",
  lootSub: "loot ~{{band}}",
  bay: "Flight bay",
  bayThis: "this one takes 1",
  bayNone: "none free",
  stays: "Stays home",
  staysUnits_one: "{{count}} unit",
  staysUnits_other: "{{count}} units",
  staysPower: "armed unit value {{value}}",
  cargoEach: "{{amount}} cargo each",
  cargoAdds: "+{{amount}} cargo",
  paceBrief: "less fuel · slower legs ≤12h",
  priceRules: "Flight rules",
  awayFor: "{{world}} · {{duration}} without this fleet",
  awayOpen: "{{world}} · without this fleet until it returns",
  pirateRecall: "You can call this raid back once before its engagement.",
  shieldShort: "Your starting shield ends",
  recoveryShieldShort: "Your recovery shield and +50% output end",
  escort: "Commander ship escorts the fleet",
  escortLabel: "Commander ship",
  escortBonusAkinci: "damage +{{pct}}%",
  escortBonusMuhafiz: "hull and shields +{{pct}}%",
  escortBonusKilavuz: "travel −{{time}}% · fuel −{{fuel}}%",
  escortRule: "It never fires and is never hit. If the battle is lost, it goes to repair for {{minutes}} min.",
  escortRuleDefence: "It never fires and is never hit. Only a decisive defeat of the line sends it to repair for {{minutes}} min.",
  escortGain: "Earns {{min}}–{{max}} ship XP by the size of the battle, {{idle}} without one. Every return brings {{service}} min of service.",
  escortMonument: "If the monument falls to you, the fleet holds the monument and the ship flies home alone.",
  escortRepair: "In repair · {{clock}}",
  escortService: "In maintenance · {{clock}}",
  escortYarik: "Flying in the Yarık",
  escortAway: "Escorting another fleet",
} as const;

export const transfer = {
  /** What the flight burns, beside the figure. T6. */
  fuel: "fuel for the flight",
  cooldown: "Unloading — {{duration}} left",
  homewardFuel: "Half rate — between your own worlds. An attack pays full.",
  cargoFuelAdjusted: "Fuel reserved. Deuterium cargo reduced from {{before}} to {{after}}.",
  /** Under the pace rungs: what a slower TRANSFER buys — time in the air. */
  paceHint: "Ships in flight cannot be raided. Slower fleets arrive later; returning ships use the same speed. Lower speed reduces fuel cost. Each slower flight leg must fit within 12 hours.",
  fuelShort: "short {{short}}",
  eyebrow: "World transfer",
  returnEta: "Back at origin in {{duration}} · {{time}}",
  eta: "ETA",
  capacity: "Cargo",
  fleet: "Craft",
  homeDefence: "{{ships}} craft remain at origin · {{power}} firepower",
  afterDelivery: "After delivery",
  cargoShips: "Haulers",
  otherShips: "Other ships",
  stay: "Stay there",
  return: "Return home",
  returnHint: "Returning ships unload resources first, then fly back. Return fuel is paid now.",
  cargo: "Resources",
  alloy: "Alloy",
  crystal: "Crystal",
  deuterium: "Deuterium",
  commit: "Transfer",
  /** B14: what stops a transfer, on the held commit rather than a grey button. */
  noRoom: "No room in the destination Hangar",
  overLoad: "More than the hold can carry",
  sending: "Dispatching",
  launched: "Transfer launched · {{duration}}",
  /** The recall rule and the two limits on what moves. Faz 2A.4 made "one way" false. */
  recallOnce: "Recall it once while in flight.",
  rules: "Can be recalled once while in flight — it returns in the time already flown. Ground defence cannot move; every ship with a hold can carry resources.",
  hullNone: "None at this world",
  holdReady: "Selected ships carry resources. Hold: {{capacity}}.",
  destinationLabel: "Destination Hangar",
  holdNeedsLoad: "Select any ship with cargo space above to carry resources.",
  holdNoCarrier: "This world has no ship with cargo space.",
  /** Caption on the destination's room bar, which draws the figures itself. */
  /** Screen-reader sentence for the pips beside a hull. */
  hullPacked: "{{packed}} of {{held}} {{name}} packed",
  /** Caption on a cargo slider's spend bar: what this transfer takes. */
  cargoSending: "Sending",
} as const;

/**
 * THE CAPACITY CARD. Owner instruction: the design explains itself and the words
 * are captions on shapes that have already made the point.
 */
export const capacity = {
  fit: "more fit",
  full: "FULL",
  /* The two ends of a room card's bar, each under the part it describes. */
  used: "used",
  free: "free",
  /** Screen-reader only: the bar is a picture, and a picture needs a sentence. */
  reading: "{{used}} of {{total}} used",
} as const;

/**
 * KOLONİ ARIZALARI — what broke, what it is taking, and what putting it right costs.
 *
 * THE VOICE IS THE FACT, NOT THE ALARM. Every one of these sentences names a thing that
 * has STOPPED and says what that stops; none of them says "warning" or "critical". A
 * colony breaking down is an ordinary part of holding three worlds, and copy that
 * shouted would either train the player to ignore it or make four broken things feel
 * like a catastrophe when they are a Tuesday.
 */
export const faults = {
  protection: {
    paused: "Fault protection paused · {{time}} remaining",
    active: "No new faults for {{time}}",
    rule: "Start any building upgrade to renew 12 hours of protection on this colony.",
    existing: "Existing faults still need repairs. Battle damage and loyalty loss still apply.",
  },
  title: "Faults",
  mark: "Fault present",
  launchBlock: {
    SILENT_SPACE: "Closed in Silent Space — return to use it",
    SHIPYARD_REVOLT: "Shipyard revolt — nothing can launch",
    PROSPECTOR_FAULT: "Prospector centre is down",
  },
  /** The strip under the build queues, and the row it collapses to when idle. */
  strip: {
    title: "Repairs",
    capacity: "{{count}} crews",
    lane: "Crew {{slot}}",
  },
  tab: "Active faults",
  /** One line per fault: the name a player sees on the row and the sheet. */
  name: {
    REFINERY_OUTAGE: "Alloy blackout",
    EXTRACTOR_OUTAGE: "Crystal blackout",
    PLANT_OUTAGE: "Deuterium blackout",
    VAULT_LEAK: "Store leak",
    CORE_OUTAGE: "Core blackout",
    TELESCOPE_FAULT: "Telescope failure",
    SHIPYARD_REVOLT: "Yard revolt",
    PROSPECTOR_FAULT: "Prospectors down",
  },
  /** What it stops, in the player's terms. One sentence, no hedging. */
  stopped: {
    REFINERY_OUTAGE: "The Alloy Refinery is offline. This planet is not producing alloy.",
    EXTRACTOR_OUTAGE: "The Crystal Extractor is offline. This planet is not producing crystal.",
    PLANT_OUTAGE: "The Deuterium Refinery is offline. This planet is not producing deuterium.",
    VAULT_LEAK: "Leaked resources form a wreck field in orbit. Commanders whose Telescope reaches this planet can see the field and collect its resources.",
    CORE_OUTAGE: "The Command Core is offline. Aegis and ground defences are disabled. Ships at this planet still defend it.",
    TELESCOPE_FAULT: "The Telescope is offline. This planet uses the basic sight radius until repairs finish.",
    SHIPYARD_REVOLT: "No new missions can launch from this planet. Ships already in flight can still return.",
    PROSPECTOR_FAULT: "Prospectors cannot launch from this planet. Prospectors already on missions can still be recalled.",
  },
  toll: {
    title: "What it is taking",
    rate: "{{amount}}/h",
    what: {
      REFINERY_OUTAGE: "alloy not being made",
      EXTRACTOR_OUTAGE: "crystal not being made",
      PLANT_OUTAGE: "deuterium not being made",
      VAULT_LEAK: "leaking into orbit",
    },
  },
  loyalty: {
    title: "This world's loyalty",
    battleLoss: "Partial defeat −15 · decisive defeat −30 · Death Star −{{strike}}",
    why_one: "Falling with {{count}} active fault. At zero you lose the colony and the fleet on it.",
    why_other: "Falling with {{count}} active faults. At zero you lose the colony and the fleet on it.",
    stake: "At zero the colony secedes: the fleet on it and the ships under repair go with it. Fleets in flight land at your capital.",
    bar: "{{value}}%",
    left: "{{time}} left",
  },
  price: {
    title: "The repair",
    range: "{{min}}–{{max}} min",
    drawn: "The exact time is set when the repair starts.",
  },
  repair: "Repair",
  crewOn: "A crew is on it",
  noCancel: "Repairs cannot be cancelled once started.",
  lanesFull: "All {{count}} crews are out",
  short: "Not enough in the store",
  crewsFree: "{{free}}/{{count}} crews free",
  started: "Repairs started.",
  failed: "That could not be started.",
} as const;
