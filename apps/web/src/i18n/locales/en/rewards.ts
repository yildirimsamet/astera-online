/**
 * THE REWARD PANEL.
 *
 * Every sentence here answers one of two questions and nothing else: *what do I
 * have to do*, and *what do I get*. Nothing congratulates the player, nothing
 * urges them, and nothing counts down — this is a list of standing offers, not a
 * campaign to be nagged through.
 *
 * The names are the GOALS rather than the prizes ("Probes sent", never "Scout
 * Bonus I"), because the panel's real job is to point at parts of the loop a new
 * commander has not tried yet. A player reading this list should come away
 * knowing that probing, raiding, mining and salvaging exist.
 */
export const rewards = {
  empty: 'No reward goals available',
  emptyHint: 'Reload the reward list to check again.',
  summaryClaimed: "Claimed milestones",
  eyebrow: 'Quests and goals',
  title: 'Rewards',
  intro:
    "No expiry, no streak. Rewards go to your store; unprotected ones can be raided.",

  waiting: '{{count}} ready to claim',
  allTaken: 'Everything on offer has been taken. More arrives as the galaxy does.',

  claim: 'Claim',
  /** The supply pod over the list: the next ready payout, opened by a tap (C34). */
  welcome: {
    board: 'New Commander · 7 Boxes',
    rule: 'The next box is ready {{gap}} hours after you open one, and it waits for you.',
    title: 'Commander box {{box}}/{{of}}',
    opened: 'Opened',
    ready: 'Ready',
    hold: 'Hold',
    wait: 'in {{time}}',
    big: 'Big box',
    later: 'Fixed reward',
    poured: 'To your store: {{purse}}',
    skinRingHelios: 'Helios Ring',
    skinEngineTitan: 'Titan Drive',
    /** The week's two looks on their stage over the boxes, and as they are won (owner 2026-12-23). */
    prize: 'Special reward',
    openNow: 'Open it now',
    inNext: 'In the next box',
    left_one: '{{count}} box left',
    left_other: '{{count}} boxes left',
    owned: 'Yours',
    whereRing: 'Shows around all your planets',
    whereEngine: 'The engine flame of all your fleets',
    whereFlag: 'Equipped by the clan leader for all member fleets',
    wherePlanet: 'Wear on any planet, swap whenever you like',
    wonTitle: 'New look',
    wornRing: 'On all your planets now',
    wornEngine: 'On all your fleets now',
    wornFlag: 'Flying on your clan standard',
    wornPlanet: 'Equipped on your homeworld',
    seeGalaxy: 'Show in the galaxy',
    goOn: 'Continue',
  },
  /** GÜNLÜK GÖREVLER (owner, 2026-11-24): four acts, each paying a small purse once a UTC day. */
  /** The page's rooms, on a painted rail (owner 2026-12-31): one short word each. */
  tabs: {
    label: 'Reward sections',
    today: 'Today',
    trophy: 'Trophy Road',
    boxes: 'Boxes',
    goals: 'Goals',
    share: 'Share',
  },
  trophyRoad: {
    title: 'Trophy Road',
    subtitle: 'Battle real commanders to unlock permanent milestones, ranks and exclusive looks.',
    peak: 'Peak: {{peak}}',
    peakRule: 'Unlocked milestones never relock if your trophies drop.',
    current: 'Current: {{trophies}}',
    dailyRate: 'Daily Victory Chest: +{{gems}} Gems',
    nextRank: 'Next rank: {{rank}} ({{trophies}} trophies · +{{gems}} Gems/day)',
    topRank: 'You reached the highest rank.',
    exclusive: 'Exclusive · Not for sale',
    rankUnlock: 'Rank: {{rank}}',
    stripReady: '{{count}} ready',
    stripNext: 'Next stop: {{stop}} trophies',
    stripAllDone: 'Trophy Road complete',
    open: 'Trophy Road',
    ranks: {
      UNRANKED: 'Recruit',
      SCOUT: 'Scout',
      RAIDER: 'Raider',
      FLEET_COMMANDER: 'Fleet Commander',
      STAR_ADMIRAL: 'Star Admiral',
      GALAXY_LEGEND: 'Galaxy Legend',
    },
  },
  victoryChest: {
    title: 'Daily PvP Victory Chest',
    starsProgress: '{{have}} / {{goal}} stars',
    openNow: 'Open chest',
    goBattle: 'Go to battle',
    guaranteed: 'Guaranteed',
    surprise: 'Surprise bonus',
    adOffer: 'Watch Ad: +{{gems}} Gems',
    adDone: 'Ad bonus claimed',
    claimedToday: 'Opened today',
    about: 'Victory Chest odds and rules',
    rule: 'Stars earned against real player bases and successful 0-star home defenses (+1 star) count. Neutral bases and pirates do not. No streak or penalty; resets daily at 00:00 UTC.',
    pity: 'Jackpot guarantee: {{have}}/{{max}} chests',
    raidChip: 'Victory Chest: {{have}}/{{goal}} ★',
    raidReady: 'Daily Victory Chest ready!',
    surpriseTitle: {
      EXTRA_RESOURCES: '+50% Extra Resources',
      CAPSULES: 'Ready Battle Capsule',
      GEM_POUCH: 'Gem Pouch',
      COMMANDER_XP: 'Commander +{{xp}} XP',
      JACKPOT: 'Jackpot!',
    },
    oddsLabel: {
      EXTRA_RESOURCES: '+50% extra resources',
      CAPSULES: '1–2 ready battle capsules',
      GEM_POUCH: 'Gem pouch (2× rank gems)',
      COMMANDER_XP: 'Commander +100 XP seal',
      JACKPOT: 'Jackpot (3× gems and resources)',
    },
  },
  /** What waits in the capsule on the front, and the goal that stands there when nothing does. */
  stageReady_one: '{{count}} reward ready',
  stageReady_other: '{{count}} rewards ready',
  nextUp: 'Next goal',
  more: { title: 'Earn more', invite: 'Invite a friend' },
  daily: {
    title: 'Daily quests',
    granted: '+{{alloy}} alloy · +{{crystal}} crystal · +{{honor}} Honor',
    resets: 'Resets in {{time}}',
    about: 'How daily quests work',
    rule: 'What you do today counts; the day starts again at 00:00 UTC, at the same moment for everyone. Take a finished quest: the purse goes into your capital\'s store, where it can be raided. A missed day costs you nothing.',
    jobsRule: 'What you do today counts. A raid counts when its battle has ended, won or lost; not if you retreat in the first 30 seconds or the fleet turns home without a fight. A mining run counts when it digs something out of its asteroid, a probe when it leaves. The day starts again at 00:00 UTC for everyone, and a reward you have not taken by then is gone. A missed day costs you nothing else.',
    quests: {
      PROBES: 'Send 3 probes',
      RIFT: 'Fly into the Yarık',
      PIRATE: 'Hunt a pirate',
      ASTEROID: 'Mine an asteroid',
      RAID: 'Make 1 raid',
      MINE: 'Make 2 mining runs',
      PROBE: 'Send 1 probe',
    },
  },
  takeAll: 'Take all · {{count}}',
  go: 'Go',
  openPod: 'Open the pod',
  claimed: 'Taken',
  /** What is still between the player and this tier. Never a scolding. */
  toGo: '{{count}} to go',
  locked: 'Locked',

  /** The target on a tier row. `×3` and `L5` — never "3 probes", which reads wrong at 1. */
  goalCount: '×{{n}}',
  goalLevel: 'L{{n}}',
  /** The chain's standing, beside its name. */
  progressCount: '{{have}} / {{need}}',
  progressLevel: 'L{{have}}',
  progressDone: 'Complete',

  granted: '+{{alloy}} alloy · +{{crystal}} crystal',
  overCap:
    'Over your storage ceiling: nothing is lost, but you can\'t collect until you spend.',
  overCapBase:
    'Over your storage limit: the reward is added in full, and you cannot empty your base’s collectors until you make room.',

  /**
   * ONE ENTRY PER CHAIN, `name` + `tag`, the same shape every card in the game
   * uses (`docs/interface.md`): the name says what the goal IS, the tag says why
   * anybody would want it. A player scanning eleven of these needs both.
   */
  chains: {
    VAULT: { name: 'Store', tag: 'Deepen the store and put part of it out of reach' },
    PIRATE: { name: 'Pirates defeated', tag: 'Win against different crews and bring ships home' },
    PROBE: { name: 'Probes sent', tag: 'Look before you leap' },
    RAID: { name: 'Worlds raided', tag: 'Different worlds, not the same one twice' },
    RAID_V2: { name: 'Raids won', tag: 'Win base raids with at least 1 star' },
    TROPHIES: { name: 'Trophies earned', tag: 'Climb the trophy ladder in base battles' },
    CORE: { name: 'Command Core', tag: "Raise building level limits, except for the Hangar" },
    CORE_V2: { name: 'Command Center', tag: 'Upgrade your Command Center to unlock new buildings and levels' },
    SHIPYARD: { name: 'Shipyard', tag: 'Opens heavier hulls' },
    REFINERY: { name: 'Alloy Refinery', tag: 'Alloy every hour' },
    EXTRACTOR: { name: 'Crystal Extractor', tag: 'Crystal every hour' },
    SHIPS: { name: 'Darts built', tag: 'Counted for the whole season' },
    AEGIS: { name: 'Aegis', tag: 'A shield over your world' },
    MINE: { name: 'Asteroid drilled', tag: 'Reach a passing rock' },
    SALVAGE: { name: 'Wreck salvaged', tag: 'Take what a battle left behind' },
    SOCIAL: { name: 'Follow @JoinAstera', tag: 'Once per account, ever' },
  },

  /**
   * The one reward the game cannot see, so the card has to be an instruction
   * rather than a progress bar. Three steps, stated plainly, with the handle as a
   * real link — a player is not going to retype it.
   */
  /**
   * THE COMMUNITY BONUS, and it is written as an INSTRUCTION rather than as a
   * description, because it is the only thing in the game a player has to do
   * somewhere else. Three steps, in the order they have to happen, each one short
   * enough to be read on a phone with the app already open in another tab.
   */
  social: {
    how: 'How to earn it',
    howFact: 'Three steps on X.',
    eyebrow: 'Community bonus',
    handle: '@JoinAstera',
    url: 'https://x.com/JoinAstera',
    alloy: 'alloy',
    crystal: 'crystal',
    open: 'Open @JoinAstera on X',
    step1: 'Follow @JoinAstera — the button below opens it in a new tab.',
    step2: 'Send us a direct message with your commander name:',
    step3: 'We check it by hand. Once we do, the reward waits for you here.',
    pending: 'Waiting on your message',
    ready: 'Confirmed — claim your bonus',
    /**
     * WHAT A PLAYER WHO ALREADY HAS IT READS, and it has to say more than "Taken"
     * — every other card in this panel says that about THIS season, and a new
     * galaxy brings all of them back. This one does not come back, so the card
     * says so plainly rather than leaving somebody following an account they
     * already follow and waiting for a reply that will never pay.
     */
    forever: 'Already paid. This bonus is once per account — a new galaxy does not bring it back.',
  },
} as const;
