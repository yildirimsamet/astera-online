/** Gözlemevi v2 kit — the words the new components carry (docs/ui-v2/gozlemevi.md). */

/** B9: press and hold to commit. */
export const hold = {
  /** Read by a screen reader: the two ways to use the button. */
  hint: 'Press and hold, or press Enter twice to confirm',
  /** The inline second step after one Enter. */
  confirm: '{{label}} · sure?',
  /** Shown on the face after a release that came too soon. */
  release: 'Hold to confirm',
  /** Before the label on the face, as the mock's "Basılı tut · 74 gemiyi gönder"; the hint already tells a reader. */
  verb: 'Hold',
};

/** B12: a build lane drawn as rings. */
export const lane = {
  /** A slot in the lane with nothing in it. */
  free: '+ Free slot',
  /** A ring a vacation stopped, in one word; the slot's name for a reader says why. */
  paused: 'Paused',
};

/** B1: a resource meter on the top bar. */
export const meter = {
  /** Read by a screen reader: the stock against the store. */
  reading: '{{resource}}: {{value}} of {{cap}}',
  /** The same, when the store is full. */
  full: '{{resource}}: {{value}} of {{cap}}, store full',
  /** A price against what you hold (the need bar). */
  need: '{{resource}}: {{have}} of {{need}}, {{short}} short',
  short: '{{amount}} short',
};

/** B5: the force ruler. */
export const ruler = {
  /** In place of the defence strip when nothing was ever measured. */
  unknown: 'No probe: their defence is unknown',
  /** The button that closes that gap. */
  probe: 'Send a probe',
};

/** The v2 sheet: its grab handle. */
export const handle = {
  /** Opens the sheet one height further. */
  expand: 'Expand',
  /** At the top: settles it one height lower. */
  collapse: 'Collapse',
};

/** B4: the dock, five tabs in one order. */
export const dock = {
  /** The navigation landmark, for a screen reader. */
  label: 'Main',
  galaxy: 'Galaxy',
  base: 'Base',
  fleet: 'Fleet',
  intel: 'Intel',
  clan: 'Clan',
  /** The count on Galaxy: signals near the base whose card has not been opened. */
  signals: 'Signal waiting: {{count}}',
  /** The dot on Base, read aloud. */
  baseWaiting: 'Something to repair',
  /** The count on Base: attacks not yet seen in the battle log. */
  raided: 'New attacks on your base: {{count}}',
  /** A tab that has just opened, until it is first pressed. */
  fresh: 'New',
  /** A tab the ship has not opened yet, read aloud. */
  locked: 'Locked',
  /** Beside the Fleet ring: your own craft in the air. */
  airborne: 'In the air: {{count}}',
  /** The count on Intel: reports you have not seen. */
  reports: 'New reports: {{count}}',
  /** The count on Clan. */
  attention: 'Waiting for you: {{count}}',
};

/** B2: the Now line, the one timer that matters most. */
export const now = {
  /** The line, for a screen reader. */
  label: 'Most urgent timer',
  /** The sheet one tap under it: every timer. */
  sheet: 'Timers',
  /** Under the sheet's name: the order the timers are listed in (G1-c). */
  order: 'Enemies first, then the soonest',
  work: 'Work finishing',
  research: 'Research finishing',
  /** An order behind the head of its lane: no clock yet (2026-10-06). */
  queued: "Starts when the one ahead finishes",
  event: 'Event ending',
  shield: 'Your shield ends',
  shieldDetail: 'Raids can reach you after it',
  silentSpace: "Move to Silent Space",
  silentSpaceDetail: "Start a build, research, production or attack",
  /** F0.9: a planned maintenance window, a day ahead and under way. */
  maintenance: "Maintenance {{from}}–{{to}}",
  maintenanceDetail: "No attack can land during it",
  maintenanceOn: "Maintenance under way",
  maintenanceOnDetail: "The game reopens by itself",
  /** The clock time beside a countdown in the sheet. */
  at: 'at {{time}}',
};

/** K1: the bell sheet, three tabs. */
export const bell = {
  /** The sheet's name: all three tabs answer it. */
  title: 'What happened',
  /** The tab list, for a screen reader. */
  label: 'Signals, chronicle and chat',
  signals: 'Signals',
  chronicle: 'Chronicle',
  chat: 'Chat',
  /** The dot on Chat, read aloud. */
  chatUnread: '{{count}} unread',
};

/** B1: the top bar. */
export const topBar = {
  /** The shield's time on the commander chip: whole hours, rounded down. */
  hours: '{{h}}h',
};

/** The View chip and sheet: layers, the events guide and the galaxy caption. */
export const view = {
  /** H1 (2026-11-16): the round keys under the finds on the galaxy's right. */
  tools: 'Galaxy tools',
  chip: 'View',
  title: 'View',
  layers: 'Layers',
  telescope: 'Telescope reach',
  telescopeDetail: 'Where your worlds see fleet status',
  radar: 'Radar reach',
  radarDetail: "Only shows the area. Your radar works even when this is off.",
  buildRadar: "Build a Radar Station",
  buildRadarDetail: "See fleets aimed at you, and when they land",
  events: 'Galaxy events guide',
  /** The round button under the View chip: the disc's old Home mark. */
  home: 'Fly to your world',
  youAreHere: 'You are here',
};

/** B3: the context slot, one card at a time. */
export const slot = {
  incoming: 'Incoming attack',
  prepare: 'Prepare defence',
  look: 'Look at it',
  event: 'Galaxy event',
  show: 'Show me',
  lands: 'lands in {{time}}',
  ends: 'ends in {{time}}',
  pill: 'Incoming attacks: {{count}}',
  dismiss: 'Dismiss',
};

/** E4: the Fleet page — in flight, at home, the Hangar. */
export const fleetPage = {
  views: "Fleet views",
  air: "In flight",
  home: "At home",
  bays: "Flight bays",
  hangar: "Hangar",
  pace: "{{pct}}% speed",
  recall: "Recall",
  recallHome: "Home in {{time}}",
  recalling: "Turning…",
  emptyAir: "Nothing in the air. Tap a world, a rock or a pirate on the galaxy to send ships.",
  emptyAirBase: "Nothing in the air. Tap a world or a rock on the galaxy to send ships.",
  focusWorld: "Show {{world}} in the galaxy",
  shipsHome_one: "{{count}} ship home",
  shipsHome_other: "{{count}} ships home",
  away: "{{count}} away",
  noShips: "No ships at home",
  capital: "Capital",
  colony: "Colony",
  roomFact: "A full Hangar stops the yard.",
  roomRule: "Room for every ship a world owns — home, away and in the yard. A full Hangar stops the yard and transfers in; a recalled fleet always fits.",
  ground: "Ground defence",
  ceiling: "up to {{shown}} at this Core",
  full: "Full",
};

/** The battle report scene (B15), the mock's "KISMİ ZAFER" page. */
export const reportScene = {
  damageTitle: "Came out damaged",
  damageLot: "{{name}} ×{{count}} · {{pct}}% damage",
  toDock: "Manual workshop transfer",
  patched: "Wound retained",
  landing: "Survivors return to the hangar with their wounds. Move ships to the workshop yourself.",
  eyebrow: "Battle report · {{planet}}",
  rounds_one: "{{count}} round",
  rounds_other: "{{count}} rounds",
  you: "You",
  /** C16a: who stood on a neutral world, as the scene names a side. */
  neutralSide: "Neutral garrison",
  destroyed: "{{count}} destroyed",
  hidden: "What they still have, and the rest of the field, stays hidden; a report only says what you destroyed.",
  whyDecisive: "Where the losses came from",
  verdictDecisive: "No defender or shield was left: all the loot was open.",
  verdictPartial: "At least {{share}}% of the defence’s value left the fight, but the defence still stood: part of the loot opened.",
  verdictRepelled: "Less than {{share}}% of the defence’s value left the fight: no loot.",
  whyPartial: "Why partial?",
  whyRepelled: "Why repelled?",
  why: "Most of your losses were {{lost}}: {{by}} is strong against them, and {{bring}} is strong against {{by}}.",
  balance: "Balance",
  balanceLoot: "loot {{amount}}",
  balanceFuel: "fuel −{{amount}}",
  balanceLost: "lost {{list}}",
  balanceNone: "nothing lost",
  cargoFull: "hold full",
  intel: "{{planet}}’s defence is on its dossier as of {{time}}",
  loyalty: "colony loyalty −{{amount}}",
  watch: "Watch",
  share: "To clan",
  shareLine: "{{word}} at {{planet}} · loot {{loot}} · lost {{lost}}",
  again: "Attack again",
} as const;

/** K6: the switch at the top of the Base — this world, or the commander's research. */
export const baseSwitch = {
  label: 'Base',
  world: 'Planet',
  research: 'Research',
  ship: 'Ship',
} as const;

/** E8 · K9: the research constellation. */
export const researchMap = {
  label: 'Research map',
  /** The strategic three while their release switch is off: the server refuses them. */
  /** A prerequisite already held, said on the card. */
  needs: 'Needs {{name}}',
  /** The next rung of a ladder that opens a hull, and the one rung of a permission. */
  opensAt: 'Level {{level}} opens',
  opens: 'Opens',
} as const;

/** D1/D2: a world's room, part by part, in your own colour. */
export const roomBar = {
  hangar: 'Hangar room',
  ground: 'Ground room',
  home: 'home {{value}}',
  away: 'away {{value}}',
  queued: 'queued {{value}}',
  incoming: 'this order {{value}}',
  free: 'free {{value}}',
  reading: '{{label}}: {{used}} of {{total}} taken',
  returnFits: 'A returning fleet always fits: ships away keep their room.',
  gunsStay: 'Guns never leave the world.',
  nextCore: 'Command Core {{level}} makes it {{from}} → {{to}}.',
};

/** E10: while you were away — the return story, worded from its kinds (S3). */
export const away = {
  eyebrow: 'Away {{duration}}',
  title: 'While you were away',
  all: 'All ({{count}})',
  done: 'Back to the galaxy',
  taken: '{{loot}} taken · {{lost}} units lost',
  held: '{{lost}} units lost holding the line',
  looted: '+{{loot}} looted · {{lost}} ships lost',
  scan_one: 'A scan found you',
  scan_other: '{{count}} scans found you',
  scanDetail: 'Someone is building a picture of you.',
  convoySecured: 'Convoy prizes secured',
  convoyDelivered: 'Convoy prizes delivered',
  convoyDetail_one: '+{{resources}} resources · {{count}} prize ship',
  convoyDetail_other: '+{{resources}} resources · {{count}} prize ships',
  accrued: '+{{alloy}} alloy · +{{crystal}} crystal',
  accruedDetail: 'Made while you were away',
  door: {
    report: 'Open the report',
    intel: 'Open the radar',
    base: 'Go to the base',
    orbit: 'Install it',
    signals: 'Open signals',
    dossier: 'Open the dossier',
    repair: 'Repair',
  },
  sighting: '{{planet}}’s fleet is out',
  sightingBack: 'Back ~{{time}} · seen by your Telescope',
  sightingSeen: 'Seen by your Telescope',
  careLoyalty: 'Loyalty {{loyalty}}%',
  careFaults_one: '{{count}} fault standing',
  careFaults_other: '{{count}} faults standing',
};

/** E11: the desk outline — worlds, what is in the air, the work queues. */
export const outline = {
  label: 'Outline',
  worlds: 'Worlds',
  air: 'In the air',
  airEmpty: 'Nothing in the air — launch from a world’s card.',
  queues: 'Queues',
  research: 'Research',
  idle_one: 'Idle · {{count}} slot free',
  idle_other: 'Idle · {{count}} slots free',
  filled: '{{count}} of {{total}}',
  threat_one: '{{count}} attack coming',
  threat_other: '{{count}} attacks coming',
};

/** The Repair Station (Kalıcı gemi hasarı, `plan.md` F4/F6). */
export const repairStation = {
  maintenance: {
    hangar: "Hangar",
    workshop: "Workshop",
    repair: "Repair",
    scrap: "Scrap",
    order: "Work order",
    healthy: "Full hull",
    ready: "Combat ready",
    critical: "Cannot fight",
    healthExact: "{{pct}}% HP",
    healthAbove: "Above {{pct}}% HP",
    healthBelow: "Below {{pct}}% HP",
    quantity: "{{name}} · {{health}} · quantity",
    increase: "Increase {{name}}",
    decrease: "Decrease {{name}}",
    selectAll: "Select all {{name}}",
    all: "All",
    available: "{{count}} available",
    reserved: "Repair reserved",
    move: "Move to workshop",
    return: "Return to hangar",
    back: "Return",
    scrapSelected_one: "Scrap {{count}} ship",
    scrapSelected_other: "Scrap {{count}} ships",
    moved: "Ships moved to workshop.",
    returned: "Ships returned to hangar.",
    scrapped: "Ships scrapped.",
    select: "Select ships",
    stale: "Ship health changed. Clear your selection and choose again.",
    clear: "Clear selection",
    rule: "Wounds remain until paid repair. Ships with 5% HP or less cannot fight.",
    dockRule: "Moving ships here is free. They cannot fly or defend while docked.",
    scrapRule: "Instant and permanent. Returns half the production resources for the hull remaining.",
    returnedResources: "Resources returned",
    radiation: "Radiation closes entry, repair and scrapping. Return docked ships to the hangar to evacuate.",
    radiationShort: "Closed by radiation",
    homeHint: "Choose damaged ships to move to this planet’s workshop.",
    selected: "{{count}} selected",
    empty: "No ships in this group.",
  },
  order: "Repair · {{name}}",
  all: "mixed ships",
  title: "Repair Station",
  role: "Choose ships to repair or scrap.",
  idle: "Workshop empty. Choose ships from the hangar.",
  waitingShips_one: "{{count}} ship waiting",
  waitingShips_other: "{{count}} ships waiting",
  repairingShips_one: "{{count}} under repair",
  repairingShips_other: "{{count}} under repair",
  damagedShips_one: "{{count}} damaged ship",
  damagedShips_other: "{{count}} damaged ships",
  queueFill: "Queue {{used}}/{{total}}",
  outOfAction: "Docked ships cannot fly or defend. Return waiting ships to the hangar to move them.",
  howItWorks: "How it works",
  ruleFree: "There is no free repair. Wounds remain until paid repair.",
  rulePrice: "Price: the damaged share of a new ship. A ship 40% damaged costs 40% of a new one.",
  ruleTime: "Time: the same share of its build time. {{shipyard}} levels and {{automation}} shorten it.",
  ruleIndustrial: "{{industrial}} research cuts price and time to 75%, then to 50%.",
  youPay: "You pay {{pct}}% now.",
  ruleQueue: "Jobs run one after another, up to {{depth}} in the queue, apart from the Shipyard's own queue.",
  ruleCancel: "A cancel gives back half the price; the ships wait again.",
  damagedHeading: "Damaged ships",
  selectBatch: "Select first {{max}} health groups",
  selectAll: "Select all",
  damaged: "{{pct}}% damaged",
  queueEmpty: "Nothing under repair.",
  finishing: "Finishing…",
  startsIn: "starts in {{time}}",
  ends: "done in {{time}}",
  afterQueue: "Starts after the queue, in {{time}}",
  repairSelected_one: "Repair {{count}} ship",
  repairSelected_other: "Repair {{count}} ships",
  pick: "Choose ships to repair",
  queueFullShort: "Queue full · {{used}}/{{total}}",
  tooMany: "Choose at most {{max}} health groups per action.",
  tooManyShort: "Too many groups",
  starting: "Starting…",
  cancel: "Cancel",
  docked_one: "{{count}} in repair",
  docked_other: "{{count}} in repair",
  started: "Repair started",
  queue: "Repair Station",
};
