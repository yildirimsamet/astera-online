/**
 * THE CHROME THAT NEVER LEAVES — the header, the in-flight strip, Signals, and
 * the furniture every surface is built out of.
 */

export const statusBar = {
  activeWorld: 'Active world',
  capitalWorld: 'CAPITAL · {{name}}',
  colonyWorld: 'COLONY · {{name}}',
  alloyLabel: 'Alloy',
  crystalLabel: 'Crystal',
  deuteriumLabel: 'Deuterium',
  /** The store's ceiling, stated as space. */
  storeFull: 'FULL',
  storeFree: '{{amount}} free',
  /**
   * THE MENU CONTROL. Owner decision: the header's right-hand end had grown to
   * three controls plus a beacon and had run out of room for a fourth.
   *
   * It says what is behind it rather than saying "menu", because D54's bug was a
   * control labelled as something other than what it opened.
   */
  /*
    IT NAMES WHAT IS ACTUALLY BEHIND IT, and it used to promise Intel — which
    moved onto the disc with research and the clan. A control whose name lists a
    surface it cannot reach is D54's bug wearing an accessible name instead of a
    face, and this string is what a screen reader and the screenshot harness read.
    The four groups the sheet is built from, in the order it draws them.
  */
  menuHint: 'Commander {{name}} — leaderboard, rewards, announcements, help and account',
  menuWaiting: '{{count}} rewards waiting',
  clanWaiting: '{{count}} clan updates waiting',
  newcomerShield: {
    name: "Newcomer shield",
    hint: 'You cannot be raided for {{duration}}',
  },
  recoveryShield: {
    name: "Recovery shield",
    hint: 'Recovery shield — you cannot be raided for {{duration}}',
  },
  founding: {
    name: 'Founding hour',
    hint: 'Founding hour: your works make five times the alloy and crystal for {{time}} more. Collect and build while it runs; then they return to their rate.',
  },
  recoveryBoost: {
    name: "Recovery production",
    value: "+50%",
    mark: "Production +50%",
    note: '+50% output while shielded',
  },
  bays: {
    hint: '{{used}} of {{total}} flight bays in use',
    label: 'Bays',
    free: '{{count}} free',
  },
  works: {
    label: 'Works',
    labelFull: 'Works full',
    collect: 'Collect',
    inPool: "{{amount}} in the Works",
    fullStopped: 'Full — production stopped',
    fillsIn: 'full in {{time}}',
    idle: '—',
    hintFull: 'Works are full — collect now',
    hintCollect: 'Collect {{amount}}',
    /** Each waiting resource by name, in the bubble's accessible name (owner, 2026-09-24). */
    alloy: '{{amount}} alloy',
    crystal: '{{amount}} crystal',
    deuterium: '{{amount}} deuterium',
    collected: 'Collected {{amount}}',
    collectedPartly: "{{moved}} collected into the Store · {{held}} remains in the Works",
    storeFull: 'Store full',
  },
} as const;

export const pendingStrip = {
  empty: 'Nothing in flight',
  openFlights: 'Open flights',
  sheetEyebrow: 'Your ships in flight',
  sheetTitle: 'In flight',
  sheetEmpty: 'Nothing is airborne yet.',
  incoming: 'Inbound fleet',
  /**
   * AND WHICH WORLD IT IS COMING FOR. Not a radar product — it is your own world.
   * With four of them, "inbound fleet · 6 min" does not say where to move.
   */
  incomingAt: 'Inbound → {{world}}',
  incomingFromAt: 'Inbound → {{world}} · from {{origin}}',
  probe: 'Your probe → {{target}}',
  deathStar: 'Your Death Star → {{target}}',
  settlement: 'Settlement → {{target}}',
  transfer: 'Transfer → {{target}}',
  pirateOut: 'Raid → {{target}}',
  pirateHome: 'Raid returning · {{target}}',
  /*
    THE MERCHANT IS NAMED HERE, NOT ON THE SERVER. D156.

    A `trade` thread carries the event-kind identifier `TRADE_SHIP` and no world,
    because there is no world on the far end and the server has never written
    user-facing copy. Without these two lines the strip printed that identifier.
  */
  tradeOut: 'Convoy → Trade Ship',
  tradeHome: 'Convoy returning · Trade Ship',
  intergalacticConvoyOut: 'Strike → Intergalactic Convoy',
  intergalacticConvoyHome: 'Strike returning · Intergalactic Convoy',
  fleetHome: 'Your fleet home from {{target}}',
  rocketHome: 'Your cargo rocket home from {{target}}',
  commanderHome: "Your Commander Ship home from {{target}}",
  fleetOut: 'Your fleet → {{target}}',
  engaging: 'Engaging',
  more: '+{{count}}',
  drillOut: 'Your drills → asteroid',
  drillHome: 'Your drills returning home',
  salvageOut: 'Your drills → wreckage',
  drillCount: '{{count}} Prospectors',
  recallProspectors: 'Recall Prospectors',
  recallFleet: "Recall fleet",
  recallingFleet: "Recalling",
  recallFleetStarted: "Turning for home — as long again as it has flown.",
  recallingProspectors: 'Recalling…',
  recallStarted: 'Prospectors turned around · returning home',
  craftCount_one: '{{count}} ship',
  craftCount_other: '{{count}} ships',
  craftUnknown: 'Ship list unavailable',
  escorted: '+ your commander ship · {{ship}} {{level}}',
  incomingHint: 'Inbound warning · origin hidden by fog',
  /**
   * THE SAME WARNING, WHEN THE CRAFT IS ON YOUR DISC. D162.
   *
   * The origin is still unsold — that is the top of the radar ladder — but saying
   * "hidden by fog" over a fleet the commander can watch crossing their own circle
   * reads as the interface disagreeing with the picture.
   */
  incomingVisible: 'Inbound warning · on your sensors — tap to look',
  /**
   * THE RADAR LADDER, FINALLY WORTH CLIMBING. D123.
   *
   * L3 is the warning. L4 adds the size, which is what turns "something is coming"
   * into a choice between spending the stock, flying the fleet out and standing.
   * L5 names the world it left, and a named world is what a warning has to become
   * before it is a grudge.
   */
  incomingFrom: 'Inbound from {{origin}}',
  massLight: 'Small fleet inbound',
  massMedium: 'Mid-sized fleet inbound',
  massHeavy: 'Large fleet inbound',
} as const;

export const signals = {
  beacon: 'Signals',
  beaconUnread: 'Signals — {{count}} unread',
  title: 'Signals',
  eyebrowUnread: '{{count}} new',
  eyebrowRead: 'Everything you have been told',
  statusHeading: 'Right now',
  eventsHeading: 'What happened',
  openEvent: 'Open related report',
  /** The eyebrow on a galaxy-wide row, so it is never mistaken for personal news. */
  worldEvent: 'Galaxy event',
  emptyTitle: "All quiet",
  emptyBody:
    "Fleet warnings, detected probes and returning ships appear here.",
  /** The round press at a row's end that flies to whoever the news names (G1-e). */
  showOnMap: "Show {{name}} on the map",
  repeat: '×{{count}}',

  /** The states that are true right now, rather than things that happened. */
  status: {
    disruptedLine: 'Your works are offline',
    disruptedDetail: 'Raided. Production resumes in {{duration}}.',
    worksStoppedLine: 'The works have stopped',
    worksStoppedDetail: 'The Works are full. Production is paused at {{amount}} per hour until you collect.',
    alloyStoreLine: 'Alloy store is full',
    crystalStoreLine: 'Crystal store is full',
    storeDetail: "{{amount}} resources are waiting in the Works. Spend stored resources or increase capacity to make room.",
  },
} as const;

/** The bottom sheet every decision is made from. */
export const sheet = {
  /*
    A SHEET OPENED FROM THE MENU HAS SOMEWHERE TO GO BACK TO, and that is a
    different word from "close". See `Sheet`'s own note.
  */
  back: 'Back',
  close: 'Close',
  dismiss: 'Close',
} as const;

export const toast = {
  dismiss: 'Dismiss message',
} as const;

/** Loading, failure and emptiness, wherever a whole surface is in one of them. */
export const surface = {
  unreachable: 'Could not reach {{what}}.',
  retry: 'Try again',
  /** What each caller of `Unreachable` is naming. */
  whatPlanet: 'your planet',
  whatIntel: 'what you know',
  whatReports: 'your battle reports',
  whatRewards: 'your rewards',
  whatLeaderboard: "the Dominion standings",
  whatChat: 'galaxy chat',
  whatChronicle: 'the Galaxy Chronicle',
  whatAnnouncements: 'the announcements',
  whatAdminFeedback: 'player feedback',
  waitingPlanet: 'Reading planet',
  waitingIntel: 'Collecting',
  waitingLeaderboard: 'Ranking the galaxy',
  waitingChat: 'Opening galaxy chat',
  waitingChronicle: 'Reading the galaxy',
  /** The generated crest a world wears. One element, used on two surfaces. */
  planetSigil: 'Planet',
} as const;

/**
 * THE MENU — one way in to everything that is not the galaxy.
 *
 * Every string here is its own, including the ones that read like a label
 * somewhere else: the row that opens Intel is not the header button that used to,
 * and the day one of them is reworded the other must not move with it.
 */
export const menu = {
  navigation: {
    rules: "How it works",
    rulesHint: "Shield, loot, trophy and repair rules",
    title: "Commander menu",
    season: "Season",
    seasonHint: "Honor, rewards and galaxy rankings",
    academy: "Academy",
    academyHint: "Wiki, simulator and training",
    community: "Community",
    communityHint: "Announcements and feedback",
    settings: "Settings",
    settingsHint: "Sound, graphics and language",
    account: "Commander profile",
    back: "Back to menu",
    rewardsReady_one: "{{count}} reward ready",
    rewardsReady_other: "{{count}} rewards ready",
  },
  /* The card the Commander page opens on: who, where, and how you stand (owner, 2026-09-24). */
  profile: {
    label: 'Your commander',
    noClan: 'No clan',
    seasonDay: 'Season day {{day}}',
    rank: 'Rank',
    worlds: 'Worlds',
    shield: 'Shield',
    shieldNone: 'None',
  },
  eyebrow: 'Commander',
  /*
    THE GROUP NAMES. Four words doing the work nine identical rows could not: a
    reader should be able to tell WITHOUT reading the rows that the leaderboard
    and the sound slider are different kinds of thing.
  */
  seasonHeading: 'This season',
  asteraHeading: 'Astera team',
  helpHeading: 'Help',
  deviceHeading: 'This device',
  marksHeading: 'Your marks',
  /** The menu's last group: the Academy, the community, support, settings (G1-f2). */
  gameHeading: 'Game',
  intelLabel: 'Intel',
  intelHint: 'Telescope, probes, radar and battle reports',
  rewardsLabel: 'Rewards',
  rewardsHint: "Collect resource rewards for completed goals",
  /*
    The hint is this row's accessible name (see `MenuRow`), so it says what the
    page IS. It no longer promises a new tab, because the row no longer opens
    one — a hint that describes the old behaviour is worse than none.
  */
  guideLabel: 'Wiki',
  guideHint: 'Buildings, ships and the rules of the galaxy',
  simulatorHint: "Stage any fight and watch how it ends",
  rewardsWaiting: '{{count}} ready',
  /** T12: research is a commander's, not a world's, so its way in is here. */
  researchLabel: 'Research',
  researchHint: "View research shared by all your worlds and its requirements",
  leaderboardLabel: 'Leaderboard',
  leaderboardHint: "Honor and Dominion standings",
  announcementsLabel: 'Announcements',
  announcementsHint: 'News, updates and notes from the Astera team',
  announcementsWaiting: '{{count}} new',
  feedbackLabel: 'Feedback',
  feedbackHint: "Report a problem or send feedback and suggestions",
  skinsShopLabel: 'Shop',
  skinsShopHint: "Browse models, effects and prices",
  skinsInventoryLabel: 'Inventory',
  skinsInventoryHint: "Inspect and equip your appearances",
  clanLabel: 'Clan',
  clanHint: "Join a clan or create one for up to five commanders",
  clanMemberLabel: 'Clan · [{{tag}}]',
  clanMemberHint: "Members, aid, shared loot, clan history and chat",
  clanWaiting: '{{count}} waiting',
  rivalLabel: 'Rival · {{commander}}',
  rivalHint: 'Focus {{planet}} and choose your next move',
  rivalLostLabel: 'Rival signal lost',
  /** The chip's own face. The sentence above is still its accessible name. */
  rivalLostShort: 'Lost mark',
  rivalLostHint: 'That world is gone. Clear the marker.',
  rivalCleared: 'The lost Rival marker was cleared.',
  accountHeading: 'Account',
  soundLabel: 'Music',
  effectsLabel: 'Sound effects',
  effectsOn: 'Sound effects are on.',
  effectsOff: 'Off on this device.',
  effectsVolumeLabel: 'Effects volume',
  vibrationLabel: 'Vibration',
  soundOn: 'The score is playing.',
  soundOff: 'Silenced on this device.',
  volumeLabel: 'Music volume',
  volumeValue: '{{volume}}%',
  /**
   * WHICH OF THE NINE IS SOUNDING. The count is part of the label on purpose: "3"
   * alone is a number, "3 / 9" is a position — it says how far the arrows reach
   * and that there is something on the other side of them.
   */
  trackLabel: 'Track {{index}} / {{total}}',
  trackPrev: 'Previous track',
  trackNext: 'Next track',
  trackClock: '{{position}} / {{duration}}',
  /**
   * RESOLUTION. Three rungs, one word each — all three share a 350-wide row. The
   * line beneath belongs to the chosen rung: a rung's name does not say what it
   * buys, and the sentence does.
   */
  qualityLabel: 'Image quality',
  quality: {
    auto: "Auto",
    high: 'High',
    balanced: 'Balanced',
    low: 'Low',
  },
  qualityHint: {
    auto: "Now: {{now}}. Drops by itself if your device falls behind.",
    high: "Highest image detail. May use more battery.",
    balanced: "Lowers the resolution limit to reduce graphics work. Heat and battery effects depend on your device.",
    low: "Lowest resolution limit. Edge smoothing stays on; image detail may decrease.",
  },
  /** A readout the player turns on. The hint says what the number counts. */
  fpsLabel: 'Frame rate',
  fpsOn: 'On',
  fpsOff: 'Off',
  fpsHint: "The number of frames the galaxy draws per second. A higher number means smoother motion.",
  uiScaleLabel: "Interface size",
  uiScaleValue: "{{value}}%",
  uiScaleHint: "Text, icons and spacing grow or shrink together.",
  uiScaleSystem: "Set from your phone’s font size.",
  uiScaleLimit: "Up to {{value}}% on this screen.",
} as const;

export const leaderboard = {
  honorBreakdown: {
    weakTargetDebit: "Weaker-target harm reduced the shared result, even if the final Honor change is positive.",
    title: "Honor breakdown",
    team: "Shared Honor · your side",
    raw: "Before the repeated-rival limit",
    contribution: "Your starting contribution",
    participants: "Commanders on your side",
    damage: "Permanent military damage · value",
    loss: "Your side’s permanent losses · value",
    shared: "The whole side shares one result by its starting force contribution, including active shield protection. The last hit does not decide the share.",
    value: "Damage and loss values use fixed build-cost weights: 1 alloy + 2 crystal + 32 deuterium. Damage excludes rebuilt ground defences.",
  },
  honorTarget: {
    more: "Honor rules",
    fold: "{{kind}} · {{value}}",
    short: { FULL: "full return", HALF: "half return", NONE: "no return", RELATED: "earns no Honor" },
    loading: "Loading Honor comparison…",
    unavailable: "Honor comparison is unavailable.",
    retry: "Retry Honor comparison",
    title: "Honor before dispatch",
    PEER: "Comparable target",
    UPPER: "Stronger target",
    WEAK: "Weaker target",
    topTierPeer: "You are at the highest tier in this galaxy. A target one tier below uses equal-tier Honor rules. An opponent attacking upward against you keeps the existing bonus conditions.",
    weakWarning: "Even a successful attack can reduce Honor. Repeated bullying costs more.",
    escalatedWeak: "You already lost Honor attacking this commander in the last 24 hours. This attack multiplies Honor loss by {{multiplier}}×.",
    escalatedInFlight: "You already have an attack on its way to this commander. This additional attack multiplies Honor loss by {{multiplier}}×.",
    eligible: "Permanent military damage can earn Honor. Your attacking losses can reduce it.",
    FULL: "Full military return: eligible damage is adjusted for efficiency.",
    HALF: "Reduced military return: this commander’s military strength is well below yours. Gains and the deduction for your losses are both halved.",
    NONE: "No positive military return at this strength difference, and your losses do not reduce Honor either. Attacking this commander again within 24 hours counts as bullying and costs Honor.",
    noReturn: "No military return",
    repeated: "Fights against the same commander share a diminishing positive return.",
    repeatRaid: "You have already attacked this commander in the last 24 hours, or a fleet is on its way. With navies this far apart, another attack counts as bullying: harm you cause costs Honor, even in a victory.",
    retaliation: "Retaliation lasts 24 hours. Harm = permanent losses + {{percent}}% of loot. The allowance is consumed; excess harm incurs a weak-target penalty. Own attack losses still reduce Honor.",
    estimate: "Current comparison; frozen at dispatch. No fixed points: damage, efficiency and shared participation determine the result.",
  },
  honorRank: "Honor rank",
  honorBattleResult: "Honor · battle result",
  honorSolo: {
    title: "Shared sides cannot earn positive Honor.",
    rule: "Joint attackers and supported defenders earn no positive Honor. Attack losses and weaker-target penalties still apply. A solo opponent can still earn Honor. Dominion scoring continues.",
  },
  honorWeaponsInactive: "Special weapons do not change Honor in this season.",
  honorEmpGain: "When Honor is active, a new tactical effect against a comparable or stronger commander can earn small Honor.",
  honorEmpRisk: "Harming a weaker target can cost Honor. A stopped weapon counts as an attacking loss. No effect earns no Honor.",
  honorReason: {
    TACTICAL: "A real tactical effect earned limited Honor, adjusted for target strength and the repeated-rival limit.",
    SHARED_SIDE: "Your side fought with another commander. No positive Honor is awarded to this side.",
    COMBAT: "Eligible military success, adjusted for efficiency, opponent strength and shared contribution.",
    WEAK_TARGET: "Harm to a weaker commander reduced Honor. Repeated bullying increases the debit.",
    ATTACK_LOSS: "Your attacking losses exceeded the Honor earned from eligible military gains.",
    NO_GAIN: "No eligible military gain produced Honor. Defending does not reduce Honor.",
    RELATED: "This relationship cannot generate positive Honor.",
    INELIGIBLE: "This encounter is outside the Honor competition.",
    TARGET_CHANGED: "The target changed ownership during the flight. This battle does not affect Honor.",
    PARTICIPANT_JOINED_LATE: "A participant joined after dispatch. No historical strength was invented; this battle does not affect Honor.",
  },
  honorBand: {
    REPEAT: "This was your second attack on this commander within 24 hours, and your navy was more than three times theirs. That counts as bullying: the harm reduced Honor, and each further return costs more.",
    NONE: "You destroyed armed units, but the rival’s navy was far smaller than yours: no Honor is earned and none is lost. Dominion still counts.",
    HALF: "The rival’s navy was well below yours, so the military return was halved.",
  },
  honorPrimary: "The primary season ranking",
  honorPrizeMultiplier: "2× nominal {{ranking}} prize",
  honorPayment: "Earned now / full package",
  honorTitle: "Honor",
  honorDelivered: "Previous season prize delivered",
  honorDeliveredPlace: "{{ranking}} · Rank {{rank}}",
  rankingChoice: "Ranking",
  honorLead: "Military success against comparable or stronger commanders.",
  honorOpened: "Honor opened:",
  honorOpeningRule: "Everyone started at 0 Honor. Only attacks sent after this time count. Dominion history is preserved.",
  honorRules: "How Honor works",
  honorRuleCombat: "Efficient permanent military losses earn Honor. Empty raids and civilian kills do not. At the highest tier in the galaxy, attacking one tier below uses equal-tier Honor rules. The lower-tier opponent’s upward bonus conditions stay unchanged.",
  honorRuleBands: "Honor compares each commander’s whole armed navy, wherever it is, at its highest in the last 24 hours; ships destroyed fighting another commander leave that peak at once. Attacking, you earn the full return while your navy is at most 1.5× the rival’s against a lower tier, 2× at the same tier and 2.5× against a higher tier. Beyond that, up to 3×: half; more: none. The deduction for your own losses follows the same return: full, half or none. A lower-tier rival whose navy is less than a third of yours is a weaker target: harming it reduces Honor.",
  honorRuleDefense: "Defending never reduces your Honor. Your own unsuccessful attacks and bullying can reduce it. Defending: attacker at 75% of your navy or more, full return; 50–75%, half; below that, none.",
  honorRuleRepeat: "Repeated fights against the same commander earn less positive Honor. Attacking a commander whose navy is less than a third of yours a second time within 24 hours is bullying at any tier and reduces Honor. Repeated bullying costs more.",
  honorPrize: "Honor season prize",
  honorThreshold: "Full package for your current place: {{amount}} Honor.",
  honorPrizeHint: "Honor’s base prize is twice Dominion’s for the same place. Tied commanders equally share the packages for their occupied places. Your score limits the actual payment.",
  honorPackageOnce: "If both rankings award resources, you receive the more valuable package once in the next season.",
  honorNext: "{{amount}} Honor to draw level with {{commander}}.",
  honorYourRank: "Your place",
  view: { label: 'Leaderboard view', standings: 'Standings', rewards: 'Rewards', rules: 'Rules' },
  ruleTitle: { combat: 'Earning Honor', bands: 'Fleet balance', defense: 'Defending', repeat: 'Repeats and bullying', prize: 'Sharing prizes', package: 'One package' },
  eyebrow: 'The local galaxy',
  title: 'Leaderboard',
  trophyTitle: 'Trophy Ranking',
  trophyUnit: 'Trophies',
  empty: 'No commanders have joined this galaxy yet.',
  rank: 'Rank {{rank}}',
  score: 'Dominion',
  you: 'You',
  nearby: 'Your closest rivals',
  searchLabel: 'Search commanders, planets or clans',
  searchPlaceholder: 'Commander, planet or clan',
  noMatch: 'No commander, planet or clan matches that search.',
  locationUnknown: "You have not discovered this commander's location yet.",
  /*
    THE IN-SEASON PRIZE — the answer to "what am I playing for".
    It sits directly above the standings, because that is where the decision is.
  */
  rewards: {
    honorExplain: "Full packages for the top {{places}} places. Honor limits the payout; ties share the packages for their occupied places.",
    rowExplain: "Prizes beside commanders show resources at the current score and place. Final prizes are decided at season end.",
    currentPrize: "Current season prize",
    noPrize: "No prize",
    title: 'End of season prize',
    left: '{{duration}} left',
    explain: "The first {{places}} places can earn resources for the next galaxy. At least {{minimum}} Dominion is required to qualify.",
    table: 'Prize by place',
    tableCount: 'Top {{places}} places · open to inspect',
    place: 'Rank {{place}}',
    holding: 'Rank {{place}} · you are winning this',
    paidWhen: 'It lands the moment you found your world in the new season.',
    standing: 'Rank {{place}}',
    behind: '{{score}} more Dominion to reach the top {{places}}.',
    minimum: '{{score}} more Dominion to qualify for a prize.',
    botIneligible: "You cannot receive a season prize this season.",
    climb: 'Reach the top {{places}} and take it.',
    unranked: 'Join this galaxy to enter the standings.',
  },
  archive: {
    selectorLabel: 'Season records',
    archiveIndex: 'season records',
    waitingArchive: 'Loading season records',
    live: 'Live season',
    seasonChoice: 'Season {{ordinal}} · {{galaxy}}',
    seasonNumber: 'Season {{ordinal}}',
    seasonHeading: 'Season {{ordinal}} · {{galaxy}}',
    /* A rank is not a boast without its field — first of four reads like first of three hundred. */
    percentile: 'Top {{share}}% · {{rank}} of {{commanders}} commanders',
    fieldSize: '{{count}} commanders',
    medals: 'Trophies',
    signature: 'Your signature ship',
    leadWorks: 'Works output',
    leadProduced: 'Total the Works turned out',
    leadRuns: 'from {{count}} asteroid runs',
    signatureCount: 'You built {{count}}',
    multiple: '×{{value}}',
    share: '{{value}}%',
    loadingOlder: 'Loading older seasons',
    completedBoard: 'Completed season leaderboard',
    waitingBoard: 'Opening the completed leaderboard',
    emptyBoard: 'No commander results were recorded for this galaxy.',
    searchLabel: 'Search the completed season by commander',
    searchPlaceholder: 'Commander',
    noMatch: 'No commander matches that search.',
    galaxyRecord: {
      title: 'Galaxy Record', subtitle: "Recorded season results for this galaxy",
      champion: 'Champion', clans: 'Clan podium',
      biggestBattle: 'Largest verified battle', dominionSwing: 'Sharpest Dominion change',
      contestedWorld: 'Most contested world',
      battleLine: '{{attacker}} → {{defender}} at {{planet}} · {{value}} lost',
      swingLine: '{{attacker}} → {{defender}} · {{amount}} Dominion',
      worldLine: '{{planet}} · {{count}} conflict records',
    },
    openCommander: 'Open {{commander}} season record',
    openSeasonRecord: 'Open Season {{ordinal}} · {{galaxy}} record',
    commanderCard: 'commander season record',
    waitingProfile: 'Opening the commander record',
    back: 'Back to season standings',
    profileViews: 'Commander record views',
    seasonTab: 'Season {{ordinal}}',
    overall: 'Overall',
    cohort_one: 'Others = the average across {{count}} commander in this season',
    cohort_other: 'Others = the average across {{count}} commanders in this season',
    /** The three-column breakdown truncates; the long sentence is said once above. */
    averageShort: 'Others: {{value}}',
    statsUnavailable: 'No detailed record was kept for this season.',
    statsUnavailableHint: 'Your rank and title are kept. What was never measured is not shown as zero.',
    legacyStats: {
      title: 'Preserved season record',
      hint: 'Recorded combat figures are shown. Economy, fleet production and exploration were not measured and are omitted.',
    },
    partialStats: {
      title: "Incomplete activity record",
      hint: "Some activity before recording began may be missing. The displayed totals cover recorded activity.",
    },
    forcedEnd: {
      title: 'Season ended early',
      hint: "The season was recorded with its standings and rewards at the time it ended early.",
    },
    none: 'None',
    ratios: {
      trade: 'Damage traded',
      haul: 'Loot per raid',
      kept: 'Fleet kept',
      convoy: 'Convoy hit rate',
      hourly: 'Output per hour',
      perRun: 'Haul per run',
    },
    sections: {
      form: 'Form & efficiency',
      competition: 'Competition & battle',
      economy: 'Economy & production',
      exploration: 'Exploration & opportunity',
    },
    metrics: {
      finalRank: 'Final rank',
      battles: 'Battles',
      shipsBuilt: 'Ships built',
      shipsLost: 'Ships lost',
      shipsBuiltByHull: 'Ships built by type',
      shipsLostByHull: 'Ships lost by type',
      playerLoot: 'Loot from commanders',
      productiveTime: 'Production time, all worlds',
      produced: 'Produced by the Works',
      asteroidRuns: 'Asteroid runs',
      asteroidMined: 'Extracted from asteroids',
      convoyAttempts: 'Convoy attempts',
      convoySuccesses: 'Convoy successes',
      convoyDelivered: 'Delivered convoy rewards',
    },
    resources: {
      alloy: 'Alloy',
      crystal: 'Crystal',
      deuterium: 'Deuterium',
    },
    career: {
      completed: 'Completed seasons',
      bestRank: 'Best rank',
      championships: 'Championships',
      podiums: 'Podiums',
      topTen: 'Top 10 finishes',
      noTelemetry: 'No completed season has a detailed record yet.',
      recordedCombatTotals: 'Recorded combat totals',
      recordedTotals: 'Recorded career totals',
      covered_one: '{{count}} season covered',
      covered_other: '{{count}} seasons covered',
      coveredWithPartial: "{{count}} seasons recorded · {{partial}} have incomplete activity records",
      seasons: 'Season by season',
    },
  },
} as const;

export const chat = {
  previousSeasonPlace: "Previous season · place {{rank}}",
  supporterBadge: "Astera supporter",
  supporterExplanation: "Supports Astera Online.",
  previousSeasonExplanation: "Finished the previous season in place {{rank}}.",
  previousSeasonHonorExplanation: "Finished the previous season in Honor place {{rank}}.",
  eyebrow: 'Live channels',
  title: 'Chat',
  launcher: 'Open galaxy chat',
  launcherUnread: 'Open galaxy chat — {{count}} unread',
  launcherClanUnread: 'Open chat — {{count}} unread in Clan',
  launcherBothUnread: 'Open chat — {{general}} unread in General, {{clan}} in Clan',
  channelsLabel: 'Chat channels',
  languageLabel: 'Chat language',
  languageChip: "Chat language: {{language}}",
  general: 'General',
  clan: 'Clan',
  dm: {
    title: 'DM', loading: 'Opening direct messages', conversations: 'Direct message conversations',
    start: 'Start a DM', closeTab: 'Close {{name}} tab', searchLabel: 'Find a commander',
    searchPlaceholder: 'Search commanders', cancel: 'Cancel', contacts: 'Commanders',
    noContacts: 'No available commander matches.', emptyTitle: 'No private messages yet', empty: 'Choose a commander to start a private conversation.',
    emptyConversation: 'Say hello to {{name}}.', list: 'Messages with {{name}}',
    placeholder: 'Write a message', waitingHint: 'This commander is in Silent Space. You can write again when they return to this galaxy.',
    seasonEndedHint: 'This season has ended. Direct messages open fresh in the next season.',
    blockedHint: 'This conversation cannot receive messages while either commander has blocked the other.',
    block: 'Block {{name}}', unblock: 'Unblock {{name}}', blockShort: 'Block', unblockShort: 'Unblock',
  },
  channelUnread: '{{channel}} — {{count}} unread',
  clanLocked: 'Clan chat is private to a crew.',
  clanLockedHint: 'Join or found a clan, then this channel opens immediately.',
  list: 'Galaxy messages',
  emptyTitle: "No one has spoken yet",
  emptyBody: "Be the first voice in the galaxy.",
  older: 'Load older messages',
  loadingOlder: 'Loading older messages',
  placeholder: 'Message the galaxy',
  send: 'Send',
  messageActions: 'Actions for {{name}} message',
  personalMutes: {
    title: "Muted players",
    hint: "Hides their General and Clan messages on this device.",
    empty: "No muted players.",
    emptyHint: "To mute someone, press and hold their message.",
    mute: "Mute {{name}}",
    unmute: "Unmute {{name}}",
    unmuteShort: "Unmute",
    hiddenEmpty: "No visible messages.",
  },
  addReaction: 'Add emoji reaction',
  media: {
    openYouTube: "Open on YouTube",
    externalNotice: "This opens outside Astera Online. YouTube may show ads and process data under its own policies.",
    openExternalImage: "Open external image",

    showPortrait: "Show portrait",
    showLandscape: "Show landscape",
    pasteHint: "You can also paste a screenshot into the message field with Ctrl+V.",
    add: "Add media",
    photo: "Photo",
    video: "Video",
    youtube: "YouTube video",
    url: "YouTube link",
    attach: "Attach video",
    remove: "Remove attachment",
    play: "Play video",
    openImage: "Open photo",
    uploading: "Uploading · {{percent}}%",
    retry: "Try upload again",
    fileLimits: "Photos: JPEG, PNG, WebP, GIF · up to 10 MB. Videos: MP4, WebM · up to 50 MB.",
    invalidYoutube: "Enter a valid HTTPS YouTube video link.",
    loadFailed: "Media could not load. Reopen the chat to try again.",
  },
  noReactions: 'No reactions yet.',
  reactions: 'Reactions',
  reactionCount: '{{emoji}} {{count}} reactions',
  chooseReaction: 'Choose an emoji',
  reactWith: 'React with {{emoji}}',
  reply: 'Reply',
  replyingTo: 'Replying to {{name}}',
  cancelReply: 'Cancel reply',
  remaining: '{{count}} characters left',
  time: {
    justNow: 'just now',
    minutes_one: '{{count}} minute ago',
    minutes_other: '{{count}} minutes ago',
    hours: '{{hours}}h {{minutes}}m ago',
    days_one: '{{count}} day ago',
    days_other: '{{count}} days ago',
  },
} as const;

/**
 * THE SCREEN THAT REPLACES A BLANK ONE.
 *
 * Written for somebody who has just lost what they were looking at, so it says
 * what happened, what it cost them — nothing — and what to do, in that order.
 * "The galaxy is untouched" is a fact, not a comfort: the server is the only
 * authority and this failure never left the phone.
 *
 * The technical detail behind these labels is deliberately NOT translated. It is
 * pasted into a message to the person who will fix it. See `shell/crashReport.ts`.
 */
export const crash = {
  /** A sheet whose body threw (ek-3): the game keeps running behind it. */
  panelTitle: 'This panel could not open.',
  retry: 'Try again',
  title: "The game interface stopped working",
  body: "Reload the page to continue. Your last action may not be confirmed; check its current status after reloading.",
  reload: 'Reload',
  detailShow: 'Show detail',
  detailHide: 'Hide detail',
  /** What the developer needs, in the one gesture a phone can make. */
  copy: 'Copy report',
  copied: 'Copied — send it to us',
  copyFailed: 'Could not copy. Screenshot the detail instead.',
} as const;
