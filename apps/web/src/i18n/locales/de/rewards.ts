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
  empty: 'Keine Belohnungsziele verfügbar',
  emptyHint: 'Lade die Belohnungsliste erneut, um nachzusehen.',
  summaryClaimed: "Abgeholte Stufen",
  eyebrow: 'Aufgaben und Ziele',
  title: 'Belohnungen',
  intro:
    "Kein Ablauf, keine Serie. Alles geht ins Lager; Ungeschütztes kann geplündert werden.",

  waiting: '{{count}} zum Abholen bereit',
  allTaken: 'Du hast alle verfügbaren Belohnungen abgeholt. Mit deinem Fortschritt kommen weitere dazu.',

  claim: 'Abholen',
  /** The supply pod over the list: the next ready payout, opened by a tap (C34). */
  welcome: {
    board: 'Neuer Kommandant · 7 Kisten',
    rule: 'Die nächste Kiste ist {{gap}} Stunden nach dem Öffnen bereit und wartet auf dich.',
    title: 'Kommandantenkiste {{box}}/{{of}}',
    opened: 'Geöffnet',
    ready: 'Bereit',
    hold: 'Halten',
    wait: 'in {{time}}',
    big: 'Große Kiste',
    later: 'Feste Belohnung',
    poured: 'In dein Lager: {{purse}}',
    skinRingHelios: 'Helios-Ring',
    skinEngineTitan: 'Titan-Antrieb',
    /** The week's two looks on their stage over the boxes, and as they are won (owner 2026-12-23). */
    prize: 'Besondere Belohnung',
    openNow: 'Jetzt öffnen',
    inNext: 'In der nächsten Kiste',
    left_one: 'Noch {{count}} Kiste',
    left_other: 'Noch {{count}} Kisten',
    owned: 'Gehört dir',
    whereRing: 'Umgibt alle deine Planeten',
    whereEngine: 'Die Triebwerksflamme aller deiner Flotten',
    whereFlag: 'Vom Clan-Anführer für alle Flotten ausgerüstet',
    wherePlanet: 'Für jeden deiner Planeten, jederzeit wechselbar',
    wonTitle: 'Neues Aussehen',
    wornRing: 'Jetzt an allen deinen Planeten',
    wornEngine: 'Jetzt an allen deinen Flotten',
    wornFlag: 'Jetzt an deinem Clan-Banner',
    wornPlanet: 'Jetzt auf deiner Heimatwelt',
    seeGalaxy: 'In der Galaxie zeigen',
    goOn: 'Weiter',
  },
  /** GÜNLÜK GÖREVLER (owner, 2026-11-24): four acts, each paying a small purse once a UTC day. */
  /** The page's rooms, on a painted rail (owner 2026-12-31): one short word each. */
  tabs: {
    label: 'Belohnungsbereiche',
    today: 'Heute',
    trophy: 'Trophäenpfad',
    boxes: 'Kisten',
    goals: 'Ziele',
    share: 'Teilen',
  },
  trophyRoad: {
    title: 'Trophäenpfad',
    subtitle: 'Kämpfe gegen echte Kommandanten für dauerhafte Meilensteine, Ränge und exklusive Looks.',
    peak: 'Bestwert: {{peak}}',
    peakRule: 'Freigeschaltete Stufen bleiben auch bei Trophäenverlust offen.',
    current: 'Aktuell: {{trophies}}',
    dailyRate: 'Tägliche Siegstruhe: +{{gems}} Diamanten',
    nextRank: 'Nächster Rang: {{rank}} ({{trophies}} Trophäen · +{{gems}} Diamanten/Tag)',
    topRank: 'Du hast den höchsten Rang erreicht.',
    exclusive: 'Exklusiv · Nicht käuflich',
    rankUnlock: 'Rang: {{rank}}',
    stripReady: '{{count}} bereit',
    stripNext: 'Nächste Stufe: {{stop}} Trophäen',
    stripAllDone: 'Trophäenpfad abgeschlossen',
    open: 'Trophäenpfad',
    ranks: {
      UNRANKED: 'Rekrut',
      SCOUT: 'Kundschafter',
      RAIDER: 'Plünderer',
      FLEET_COMMANDER: 'Flottenkommandant',
      STAR_ADMIRAL: 'Sternenadmiral',
      GALAXY_LEGEND: 'Galaxielegende',
    },
  },
  victoryChest: {
    title: 'Tägliche PvP-Siegstruhe',
    starsProgress: '{{have}} / {{goal}} Sterne',
    openNow: 'Truhe öffnen',
    goBattle: 'Zum Gefecht',
    guaranteed: 'Garantiert',
    surprise: 'Überraschungsbonus',
    adOffer: 'Werbung ansehen: +{{gems}} Diamanten',
    adDone: 'Werbebonus erhalten',
    claimedToday: 'Heute geöffnet',
    about: 'Chancen & Regeln der Siegstruhe',
    rule: 'Sterne gegen echte Spielerbasen sowie erfolgreiche 0-Sterne-Verteidigungen (+1 Stern) zählen. Neutrale Basen und Piraten zählen nicht. Keine Serie, keine Strafe; täglicher Reset um 00:00 UTC.',
    pity: 'Jackpot-Garantie: {{have}}/{{max}} Truhen',
    raidChip: 'Siegstruhe: {{have}}/{{goal}} ★',
    raidReady: 'Tägliche Siegstruhe bereit!',
    surpriseTitle: {
      EXTRA_RESOURCES: '+50 % Extra-Ressourcen',
      CAPSULES: 'Bereite Kampfkapsel',
      GEM_POUCH: 'Diamantenbeutel',
      COMMANDER_XP: 'Kommandant +{{xp}} EP',
      JACKPOT: 'Jackpot!',
    },
    oddsLabel: {
      EXTRA_RESOURCES: '+50 % zusätzliche Ressourcen',
      CAPSULES: '1–2 bereite Kampfkapseln',
      GEM_POUCH: 'Diamantenbeutel (2× Rang-Diamanten)',
      COMMANDER_XP: 'Kommandant +100 EP Siegel',
      JACKPOT: 'Jackpot (3× Diamanten & Ressourcen)',
    },
  },
  /** What waits in the capsule on the front, and the goal that stands there when nothing does. */
  stageReady_one: '{{count}} Belohnung bereit',
  stageReady_other: '{{count}} Belohnungen bereit',
  nextUp: 'Nächstes Ziel',
  more: { title: 'Mehr verdienen', invite: 'Freund einladen' },
  daily: {
    title: 'Tägliche Aufgaben',
    granted: '+{{alloy}} Legierung · +{{crystal}} Kristall · +{{honor}} Honor',
    resets: 'Erneuert sich in {{time}}',
    about: 'So funktionieren tägliche Aufgaben',
    rule: 'Es zählt, was du heute tust; der Tag beginnt um 00:00 UTC neu, für alle im selben Moment. Hol dir eine erledigte Aufgabe ab: Die Belohnung kommt ins Lager deiner Hauptstadt, wo sie geplündert werden kann. Ein verpasster Tag kostet dich nichts.',
    jobsRule: 'Es zählt, was du heute tust. Ein Raubzug zählt, wenn der Kampf zu Ende ist, auch wenn du verlierst; nicht, wenn du dich in den ersten 30 Sekunden zurückziehst oder die Flotte ohne Kampf umkehrt. Ein Abbauflug zählt, wenn er am Asteroiden etwas abbaut, eine Sonde, wenn sie startet. Der Tag beginnt um 00:00 UTC für alle neu; eine bis dahin nicht abgeholte Belohnung verfällt. Mehr kostet dich ein verpasster Tag nicht.',
    quests: {
      PROBES: '3 Sonden senden',
      RIFT: 'In den Yarık fliegen',
      PIRATE: 'Einen Piraten jagen',
      ASTEROID: 'Einen Asteroiden abbauen',
      RAID: '1 Raubzug führen',
      MINE: '2 Abbauflüge machen',
      PROBE: '1 Sonde senden',
    },
  },
  takeAll: 'Alle nehmen · {{count}}',
  go: 'Los',
  openPod: 'Kapsel öffnen',
  claimed: 'Abgeholt',
  /** What is still between the player and this tier. Never a scolding. */
  toGo: 'Noch {{count}}',
  locked: 'Gesperrt',

  /** The target on a tier row. `×3` and `L5` — never "3 probes", which reads wrong at 1. */
  goalCount: '×{{n}}',
  goalLevel: 'L{{n}}',
  /** The chain's standing, beside its name. */
  progressCount: '{{have}} / {{need}}',
  progressLevel: 'L{{have}}',
  progressDone: 'Abgeschlossen',

  granted: '+{{alloy}} Legierung · +{{crystal}} Kristall',
  overCap:
    'Über dem Lagerlimit: nichts geht verloren, aber Abholen erst nach dem Ausgeben.',
  overCapBase:
    'Über dem Lagerlimit: Die Belohnung wird vollständig gutgeschrieben; du kannst die Sammler deiner Basis erst leeren, wenn wieder Platz ist.',

  /**
   * ONE ENTRY PER CHAIN, `name` + `tag`, the same shape every card in the game
   * uses (`docs/interface.md`): the name says what the goal IS, the tag says why
   * anybody would want it. A player scanning eleven of these needs both.
   */
  chains: {
    VAULT: { name: 'Tresor ausgebaut', tag: 'Schütze einen Teil deiner gelagerten Ressourcen' },
    PIRATE: { name: 'Piraten besiegt', tag: 'Besiege verschiedene Piraten und bring deine Schiffe zurück' },
    PROBE: { name: 'Sonden entsandt', tag: 'Erkunde dein Ziel, bevor du angreifst' },
    RAID: { name: 'Welten überfallen', tag: 'Greif verschiedene Welten an' },
    RAID_V2: { name: 'Gewonnene Überfälle', tag: 'Gewinne Basisüberfälle mit mindestens 1 Stern' },
    TROPHIES: { name: 'Trophäen gesammelt', tag: 'Steige durch Basisgefechte in der Rangliste auf' },
    CORE: { name: 'Kommandokern ausgebaut', tag: "Erhöhe Gebäudestufengrenzen, außer beim Hangar" },
    CORE_V2: { name: 'Kommandozentrale', tag: 'Baue die Kommandozentrale aus, um neue Gebäude und Stufen freizuschalten' },
    SHIPYARD: { name: 'Werft', tag: 'Öffnet schwerere Rümpfe' },
    REFINERY: { name: 'Legierungsraffinerie', tag: 'Mehr Legierung pro Stunde' },
    EXTRACTOR: { name: 'Kristallextraktor', tag: 'Mehr Kristall pro Stunde' },
    SHIPS: { name: 'Dart gebaut', tag: 'Zählt über die gesamte Saison hinweg' },
    AEGIS: { name: 'Aegis', tag: 'Ein Schild über deiner Welt' },
    MINE: { name: 'Asteroid abgebaut', tag: 'Erreiche einen vorbeiziehenden Asteroiden' },
    SALVAGE: { name: 'Wrack geborgen', tag: 'Sammle ein, was nach einer Schlacht zurückbleibt' },
    SOCIAL: { name: '@JoinAstera folgen', tag: 'Einmalig pro Konto' },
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
    how: 'So verdienst du es',
    howFact: 'Drei Schritte auf X.',
    eyebrow: 'Community-Bonus',
    handle: '@JoinAstera',
    url: 'https://x.com/JoinAstera',
    alloy: 'Legierung',
    crystal: 'Kristall',
    open: '@JoinAstera auf X öffnen',
    step1: 'Folge @JoinAstera – der Button unten öffnet es in einem neuen Tab.',
    step2: 'Schick uns eine Direktnachricht mit deinem Kommandantennamen:',
    step3: 'Wir prüfen es von Hand. Danach wartet die Belohnung hier auf dich.',
    pending: 'Wir warten auf deine Nachricht',
    ready: 'Bestätigt – hol dir deinen Bonus',
    /**
     * WHAT A PLAYER WHO ALREADY HAS IT READS, and it has to say more than "Taken"
     * — every other card in this panel says that about THIS season, and a new
     * galaxy brings all of them back. This one does not come back, so the card
     * says so plainly rather than leaving somebody following an account they
     * already follow and waiting for a reply that will never pay.
     */
    forever: 'Bereits bezahlt. Dieser Bonus gilt einmal pro Konto – eine neue Galaxie bringt ihn nicht zurück.',
  },
} as const;
