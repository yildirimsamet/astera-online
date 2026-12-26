/**

* CE QUE TU SAIS — les lignes qui construisent le centre de renseignement,
* les rapports de combat, la lecture de clarté et la barre de suivi.
*
* Cet écran n’a qu’un seul rôle : faire sentir au joueur CE QU’IL NE SAIT PAS.
* Les états vides ne sont donc pas des excuses, mais des invitations. Chacun nomme
* l’appareil manquant et explique ce qu’il permettrait d’apprendre.
  */
export const intel = {
  shelf: {
    label: 'Renseignement',
    watch: 'Veille',
    probes: 'Sondes',
    battles: 'Combats',
    radar: 'Radar',
  },
  rivals: {
    heading: 'Rivaux marqués',
    none: 'Touchez la planète d’un rival dans la galaxie et marquez-le. Les rivaux marqués s’affichent ici.',
    lost: 'hors de ton disque',
  },
  known: {
    heading: 'Ce que tu sais',
    legendToggle: 'Netteté et âge',
    legend: 'Les barres sont la netteté en direct d’un télescope. Une lecture de sonde vieillit : son image prend du grain après une heure, pâlit après un jour, et dit depuis quand.',
    telescope: 'Télescope',
    probe: 'Rapport de sonde',
    raid: "Ton attaque",
    window: 'Fenêtre {{duration}}',
    empty: 'Rien de connu pour l’instant : un télescope observe en direct, une sonde rapporte une lecture.',
    emptyBase: "Rien de connu pour l’instant. Envoie une sonde vers une base pour connaître ses défenses et ses ressources. Une Station radar t’avertit aussi d’une flotte qui vient vers toi.",
    legendBase: "Une lecture de sonde vieillit : son image prend du grain après une heure, pâlit après un jour, et dit depuis quand.",
  },
  openOrbit: "Ouvrir l’orbite",
  coverage: {
    label: "Couverture",
    blind: "Tu ne peux voir l’intérieur d’aucune planète",
    partial_one: "{{seen}} de tes {{count}} emplacements surveille une cible",
    partial_other:
      "{{seen}} de tes {{count}} emplacements surveillent une cible",
    full: "Tous tes emplacements surveillent une cible",
    blindHint:
      "Le moyen le moins coûteux d’y remédier est de construire un Télescope.",
    idleHint_one:
      "{{count}} emplacement est libre. Choisis une planète dans la galaxie et oriente-le vers elle.",
    idleHint_other:
      "{{count}} emplacements sont libres. Choisis une planète dans la galaxie et oriente l’un d’eux vers elle.",
    scarcity_one:
      "{{neighbours}} planètes autour, {{count}} œil. Le déplacer impose un délai : choisis bien.",
    scarcity_other:
      "{{neighbours}} planètes autour, {{count}} yeux. En déplacer un impose un délai : choisis bien.",
    oneMore:
      "Un Télescope de niveau {{level}} peut surveiller une planète supplémentaire.",
    noRadar:
      "Tu n’as pas non plus de Radar ; impossible de distinguer une menace dirigée contre toi des autres mouvements.",
  },
  watching: {
    nextSlot: 'Télescope niv. {{level}}',
    heading: "Tes surveillances",
    slotsUsed: "{{used}} emplacements utilisés sur {{total}}",
    slotLabel: "Emplacement {{slot}}",
    slotEmpty: "Libre",
    missingNoSlot: "Aucun emplacement ne surveille de cible",
    missingNoTelescope: "Tu n’as pas de Télescope",
    gives:
      "Indique si une flotte a quitté la planète observée. Pour préparer un raid, considère l’âge de l’observation et les défenses restées sur place.",
    costPoint:
      "Choisis une planète dans la galaxie et oriente un emplacement vers elle.",
    costInstall: "Construis-en un depuis l’écran de la planète.",
    away: "Jusqu’au retour de la flotte, seules les unités restées sur place défendent la planète.",
    intermittent:
      "Une lecture intermittente se renouvelle au mieux toutes les vingt minutes. Regarder à nouveau avant la prochaine lecture ne changera pas le résultat.",
  },
  probes: {
    openDossier: 'Ouvrir le dossier',
    heading: "Rapports de sonde",
    newest: "plus récents d’abord",
    missing: "Aucune sonde n’est encore revenue",
    gives:
      "Elle estime les ressources et les unités sous forme de fourchettes. Elle ne garantit pas l’issue d’un combat.",
    /** Les valeurs viennent de la constante `PROBE` ; elles ne sont plus écrites en dur. D59. */
    cost: "Rapide et peu coûteuse : {{alloy}} alliage, {{crystal}} cristal. Aucun de tes vaisseaux de combat ne peut la rattraper, mais les Radars peuvent la détecter.",
    stock: "Réserves",
    defence: "Valeur des unités armées",
    ships: "Vaisseaux",
    /** `{{percent}}` arrive déjà dans le format local ; le signe est géré par `format.percent`. */
    raid: "Vu lors de ton attaque",
    accuracyHome: "{{percent}} de précision · la flotte était présente",
    accuracyOut: "{{percent}} de précision · la flotte était absente",
    scaleNote: "Chaque barre part de zéro : la bande est leur estimation, la ligne turquoise ton monde.",
    estimateFact: "Les chiffres d’une sonde sont des fourchettes estimées.",
    estimateNote:
      "Les chiffres d’une sonde sont des fourchettes estimées. La valeur des unités armées n’inclut ni le bouclier ni les vaisseaux sans armes.",
    caught: "la sonde a été détectée",
    lostHeading: "Sondes abattues",
    lostTitle: "Sonde abattue au-dessus de {{world}}",
    lostWhy: "{{owner}} · une batterie anti-sondes chargée s’y trouve",
    /* Deux mots à côté des barres de signal ; les barres portent la précision. */
    homeTag: "flotte présente",
    outTag: "flotte absente",
  },
  radar: {
    glance: 'Radar · 24 dernières h',
    contacts_one: '{{count}} contact',
    contacts_other: '{{count}} contacts',
    dayAgo: '−24 h',
    now: 'maintenant',
    day: '24 dernières heures',
    heading: "Qui t’observe",
    level: "Radar · niveau {{level}}",
    missing: "Tu n’as pas de Radar",
    gives:
      "Montre les mouvements à portée et le temps d’arrivée des menaces visant ta planète. Il peut détecter les sondes, sans garantie.",
    cost: "Sans Radar, la plupart des sondes envoyées vers ce monde passent inaperçues.",
    quiet: "Aucun sondage détecté. Radar de niveau {{level}} à l’écoute.",
    scan: "Sondage détecté",
    shotDown: "Sonde abattue",
    bearing: "depuis la direction galactique {{bearing}}",
    origin: " · {{planet}}",
    /** Le monde sur lequel le sondage est arrivé. */
    onWorld: " · {{planet}}",
    hitWorld: "Monde scanné",
    /* Légendes placées à côté des deux anneaux dessinés ; l’image porte le reste. */
    ringSense: "Mouvement détecté",
    ringWarn: "Alerte temporisée",
    /** Tant que les deux anneaux sont confondus, un seul titre suffit. */
    ringOne: "Détection et alerte temporisée",
    /** C9: the dashed rim the rings are drawn against, and a ring's reach with its unit. */
    rim: "Bord de la galaxie",
    reach: "{{value}} unités",
    /** Même lecture pour ceux qui ne voient pas les anneaux. */
    noteFleets:
      "Un Radar de niveau {{level}} distingue à {{sense}} unités les menaces dirigées contre toi, mais n’affiche leur temps d’arrivée qu’à partir de {{warn}} unités.",
    /** Version fusionnée : un seul anneau, deux fonctions, une phrase. */
    noteFleetsOne:
      "Un Radar de niveau {{level}} détecte les appareils en mouvement jusqu’à {{sense}} unités et signale avec leur temps d’arrivée les menaces visant ton monde.",
    /** Ce qu’aucune illustration ne montre : les anneaux sont fixes, pas le temps passé dedans. */
    noteSlow:
      "Une flotte lourde et lente reste plus longtemps dans la portée du Radar.",
    noteProbesLegacy:
      "Un Radar de niveau {{level}} détecte les sondes et signale les flottes entrant dans son rayon.",
    noteBearing:
      " À partir du niveau 2, il indique également la direction d’arrivée.",
    noteOrigin: " Le niveau 5 révèle le nom du monde d’origine.",
  },
} as const;
export const reports = {
  enemyFleetEmpty: "Aucune unité adverse n’était présente au début du combat.",
  enemyFleetAtBattle: "Forces adverses au début du combat",
  enemyFleetSnapshot: "Ce relevé montre les forces de ce combat, vaisseaux de soutien inclus. Les survivants incluent les retraites, mais pas les réparations ni les renforts ultérieurs.",
  enemyFleetInsufficient: "La puissance de votre flotte attaquante était inférieure à la moitié de celle de la défense. Toutes les forces adverses n’ont pas pu être identifiées. Seules les pertes ennemies confirmées sont affichées.",
  enemyFleetUnknown: "Cet ancien rapport ne permet pas de confirmer la visibilité complète des forces adverses. Seules les pertes ennemies confirmées sont affichées.",

  distributedRulesTitle: "Déroulement de ce combat",
  distributedRetreatRule: "Les vaisseaux endommagés peuvent fuir à la fin des tours 1–{{lastRound}}. Ils gardent leurs dégâts et cessent de combattre.",
  distributedDamageNote: "Les totaux des tirs ordinaires comprennent les dégâts absorbés par Aegis et les boucliers des vaisseaux, puis ceux réellement infligés aux coques. Les excédents redistribués ne sont pas comptés deux fois. Les totaux couvrent tout le camp, alliés compris. Votre liste de pertes concerne uniquement vos vaisseaux.",

  retreated: 'Retraite en vie : {{count}}. Ces vaisseaux conservent leurs dégâts de coque.',
  enemyRetreated: "{{count}} vaisseaux ennemis ont fui et survécu.",
  turningPointRetreated: "Après le tour {{round}}, aucun vaisseau de guerre ne combattait encore. Certains ont fui vivants.",
  heading: "Rapports de combat",
  emptyTitle: "Aucune bataille pour l’instant",
  empty:
    "Aucun combat n’a encore été enregistré dans la galaxie. Un rapport de combat révèle directement les forces réellement engagées et l’issue de l’affrontement.",
  youRaided: "Tu as attaqué : ",
  raidedBy: "Tu as été attaqué par : ",
  rounds: "{{count}} tours",
  sheetYouRaided: "Cible : {{opponent}} · {{planet}}",
  sheetYouRaidedPirate: "Cible : {{opponent}}",
  sheetTheyRaided: "Attaquant : {{opponent}}",
  attackedPlanet: "Planète attaquée : {{planet}}",
  heldAgainstYou:
    "{{planet}} a tenu. Tu n’as obtenu aucun butin lors de cette attaque.",
  brokenByYou: "Tu as endommagé les défenses de {{planet}}.",
  /**

  * LE VERDICT CONTRE UN PIRATE NE NOMME AUCUNE PLANÈTE, puisqu’il n’y en a pas.
  * Les deux phrases précédentes reposent sur `{{planet}}`, qui est vide ici.
    */
  pirateBroken: "L’équipage a été dispersé. Ce qui reste est à toi.",
  pirateHeld:
    "Les pirates ont tenu. Tu n’as obtenu aucun butin lors de cette attaque.",
  /** Récompense : la seule manière d’obtenir une coque que tu n’as pas construite. */
  pirateCaptured: "Capturé aux pirates.",
  pirateOverrun: 'Sans escorte, les cargos n’ont pas pu s’échapper : {{fleet}}.',
  pirateCapturedNote:
    "Récupéré intact dans les débris de l’équipage détruit. Il rejoint la garnison du monde où ta flotte revient, même si le Hangar est plein, et ne compte pas parmi les vaisseaux que tu as construits.",
  youHeld: "Tu as repoussé l’attaque. L’adversaire n’a pris aucune ressource.",
  youFell: "L’attaque a endommagé ta défense.",
  shipsLost: "Vaisseaux perdus",
  haul: "Ramené chez toi",
  haulLost: "Emporté",
  salvageHaul: "Récupéré dans les débris",
  roundsLabel: "Tour",
  taken: "Pris",
  lost: "Perdu",
  dominion: "Domination",
  dominionSummaryGained:
    "Tu as gagné {{amount}} de Domination lors de ce combat.",
  dominionSummaryLost:
    "Tu as perdu {{amount}} de Domination lors de ce combat.",
  dominionReason:
    "Le butin sécurisé et les pertes permanentes infligées à l’adversaire rapportent des points. Le butin qui t’est pris et tes propres pertes permanentes en retirent. Le calcul repose sur la valeur en ressources, pas sur le nombre de vaisseaux.",
  dominionBreakdown: {
    title: "Évolution de la Domination",
    lootGained: "Butin sécurisé",
    lootLost: "Butin pris chez toi",
    enemyLosses: "Pertes permanentes ennemies",
    ownLosses: "Tes pertes permanentes",
    total: "Variation totale",
  },
  clansAtLaunch: "Clans au moment du départ de la flotte",
  yourClan: "Ton camp",
  theirClan: "Camp adverse",
  noClan: "Aucun clan",
  verdict: {
    label: "Issue du combat",
    yourForce: "Tes unités",
    yourLosses: "Tes pertes",
    sent: "Envoyées",
    held: "Présentes",
    total: "Total",
    lost: "Perdues",
    returned: "Survivantes",
    standing: "Encore debout",
    destroyed: "Détruites",
    enemyDestroyed: "Unités ennemies détruites",
    attackerDestroyed: "Vaisseaux attaquants détruits",
    noneReturned: "Aucun de tes vaisseaux n’a survécu au combat.",
    someReturned: "{{count}} de tes vaisseaux ont survécu au combat.",
    enemySurvivedNote:
      "Des unités ennemies ont survécu ; leur nombre reste caché. Ce chiffre indique uniquement celles que tu as détruites.",
    enemyUnknownNote:
      "Ce chiffre indique uniquement les unités détruites ; le nombre restant chez l’adversaire reste caché.",
    loot: "Butin",
    rosterUnknown:
      "Ce rapport ne contient pas les effectifs de départ. Le nombre de survivants ne peut pas être calculé.",
    walkoverSummary:
      "Aucune unité ne pouvait défendre la cible. Il n’y a pas eu de combat.",
    piratePartialSummary:
      "Une partie de la flotte pirate était encore en vie à la fin du combat.",
    title: {
      attacking: {
        DECISIVE: "Ton attaque a réussi",
        DECISIVE_WIPED: "Tu as brisé la défense, mais perdu ta flotte",
        PARTIAL: "Ton attaque a partiellement réussi",
        PARTIAL_WIPED: "Tu as endommagé la défense, mais perdu ta flotte",
        REPELLED: "Ton attaque a été repoussée",
      },
      defending: {
        DECISIVE: "Ta défense a été brisée",
        PARTIAL: "Ta défense a été partiellement brisée",
        REPELLED: "Tu as repoussé l’attaque",
      },
    },
    summary: {
      attacking: {
        DECISIVE:
          "Aucune unité ne restait pour maintenir la défense de la cible.",
        PARTIAL:
          "Les conditions d’une victoire totale n’étaient pas réunies : des unités défensives ou le bouclier tenaient encore.",
        REPELLED: "La défense adverse a tenu. Tu n’as obtenu aucun butin.",
      },
      defending: {
        DECISIVE:
          "Aucune unité ne combattait encore pour ta défense.",
        PARTIAL:
          "L’attaquant n’a pas obtenu une victoire totale : certaines de tes unités ou ton bouclier ont tenu.",
        REPELLED: "Ta défense a tenu. L’attaquant n’a obtenu aucun butin.",
      },
    },
  },
  theirLosses: "Ce que tu as détruit",
  theirs: "Ce qu’il y avait en face",
  theirsEmpty: "L’adversaire n’a perdu aucune unité.",
  yourForce: "Ta flotte",
  yours: "Ce que cela t’a coûté",
  yoursEmpty: "Tu n’as perdu aucune unité.",
  howItWent: "Déroulement du combat",
  reasonHeading: "Pourquoi ce résultat ?",
  rulesToggle: "Règles et calcul du combat",
  roundCalculationToggle: "Afficher le calcul des tirs de ce tour",
  roundLossesYours: "Tes unités détruites",
  roundLossesTheirs: "Unités ennemies détruites",
  roundNoCasualties: "Aucune perte",
  roundShield: "L’Aegis du défenseur a absorbé {{amount}} dégâts.",
  turningPointSupport:
    "À la fin du tour {{round}}, tu n’avais plus aucune unité capable de tirer. Les {{support}} vaisseaux de soutien restants ne pouvaient pas attaquer.",
  turningPointWiped:
    "À la fin du tour {{round}}, toutes tes unités avaient été détruites.",
  roundDamageNote:
    "Les valeurs de dégâts incluent également ceux absorbés par le bouclier du défenseur.",
  roundDealt: "Dégâts infligés",
  roundTook: "Dégâts subis",
  roundLine: "<0>{{dealt}}</0> infligés, <1>{{took}}</1> subis",
  shield: "bouclier {{amount}}",
  shieldBreaker: "Annulateur +{{amount}}",
  aegis: {
    aria: "Bouclier Aegis",
    label: "BOUCLIER AEGIS",
    labelTheirs: "Bouclier Aegis adverse",
    labelYours: "Ton bouclier Aegis",
    broken: "BRISÉ",
    roundedZero: "0 DANS LE RAPPORT",
    damaged: "ENDOMMAGÉ",
    held: "A TENU",
    before: "Au début du combat",
    after: "À la fin du combat",
    note: "Le bouclier planétaire absorbe les dégâts avant les unités défensives.",
    brokenUnitsRemain:
      "Le rapport affiche 0 de bouclier, mais certaines unités défensives ont survécu.",
    brokenDefenceGone:
      "Le bouclier a cédé et aucune unité défensive ne combattait encore.",
    brokenMeaning:
      "La valeur du bouclier est arrondie dans le rapport. Voir 0 ne signifie pas à lui seul que toute la défense a été détruite.",
    absorbed: "{{amount}} dégâts absorbés par le bouclier",
  },
  /* ── ce que le rapport doit toujours expliquer. `docs/battle-reports.md` ── */
  q: {
    happened: "Ce qui s’est passé",
    there: "Ce que tu as appris sur l’adversaire",
    enemyForce: "Forces ennemies au début du combat",
    enemyLosses: "Unités ennemies détruites",
    incomingForce: "Flotte qui t’a attaqué",
    who: "Qu’est-il arrivé à ta flotte ?",
    changed: "Butin et variation des points",
  },
  /** C15: the doors a fight opened, closing its report. */
  next: {
    title: "Ton prochain coup",
    source: "Monde de l’attaquant : {{planet}}",
    sourceNote: "Le raid venait d’ici",
    wreck: "Aller à l’épave : {{planet}}",
    wreckNote: "Vaut {{amount}} ; au premier arrivé",
  },
  walkoverHeading: "Aucune unité ne pouvait défendre ici",
  walkoverBody:
    "Il n’y avait ni flotte ni défense terrestre capable de combattre. Tes vaisseaux sont arrivés, ont chargé leur cargaison et sont repartis. Aucun affrontement n’a eu lieu.",
  walkoverDefendingBody:
    "Aucune unité ne pouvait défendre ton monde. La flotte attaquante a pu prendre les ressources pillables sans combattre.",
  theirBoardComplete:
    "Toutes les unités défensives présentes au début du combat",
  theirBoardCompleteNote:
    "Elles ont toutes été détruites pendant ce combat. Certains canons terrestres peuvent être reconstruits après la bataille.",
  theirBoardEmptyAtStart: "Aucune unité défensive au début du combat",
  theirBoardEmptyAtStartNote:
    "Aucun vaisseau ni canon terrestre capable de combattre n’était présent sur la cible ; il n’y a donc aucune unité détruite à afficher ici.",
  theirBoardFloor: "Uniquement les unités détruites",
  theirBoardFloorNote:
    "Cette liste ne représente pas toute la flotte adverse. Elle montre seulement les unités détruites pendant ce combat. Les survivants ne sont pas révélés dans ce rapport ; envoie une nouvelle sonde pour obtenir une estimation.",
  theirBoardMissingRosterNote:
    "Ce rapport ne contient pas les effectifs de départ de la flotte attaquante. Seuls les vaisseaux que tu as détruits sont affichés ; impossible de calculer combien ont survécu.",
  theirBoardNothing: "Tu n’as rien détruit",
  theirBoardArrived: "Flotte arrivée contre toi",
  theirBoardArrivedNote:
    "Toute la flotte envoyée contre toi, vaisseaux de combat et de soutien compris. Chaque ligne indique combien sont arrivés, combien ont été détruits et combien sont restés.",
  groundHeading: "Défenses terrestres",
  groundNote:
    "Ces canons défendent la planète et ne peuvent pas voler. %{{percent}} de chaque type détruit est reconstruit après le combat, arrondi à l’entier inférieur. Ils sont comptés séparément des pertes de vaisseaux.",
  shipsHeading: "Vaisseaux",
  noGroundHeading: "Aucune défense terrestre",
  noGroundNote:
    "À ton arrivée, aucun mur défensif ne tenait encore sur ce monde.",
  calculation: {
    intro:
      "Les règles fixes ci-dessus produisent les valeurs ci-dessous. Chaque tour suit ensuite les trois mêmes étapes.",
    formulaHeading: "Calcul de la puissance de tir",
    formulaBase: "1 · Base : nombre d’unités × attaque × recherche.",
    formulaCounter:
      "2 · Avantage de classe : affrontement favorable ×{{strong}} ; défavorable ×{{weak}}.",
    formulaRoll: "3 · Effet aléatoire du tour : de −%{{min}} à +%{{max}}.",
    formulaHp:
      "Chaque unité armée tire une fois sur une cible vivante aléatoire. Les dégâts excédentaires d’un tir sont perdus.",
    formulaCarry:
      "Les dégâts de coque et le bouclier dépensé persistent entre les tours. Ils ne se régénèrent pas pendant la bataille.",
    formulaSupport:
      "Après les unités de combat, les tirs restants du même tour atteignent les cargos.",
    resultHeading: "Détermination du résultat",
    resultDecisive:
      "DÉCISIF · aucune unité défensive ne combat encore et le bouclier actif est franchi · {{decisiveLoot}}% du stock exposé et {{decisiveBuffer}}% de la production non collectée, avant les limites de soute active.",
    /**

    * MÊME RÈGLE, SANS SA MOITIÉ INAPPLICABLE. Le bouclier est une structure
    * planétaire ; l’évoquer dans un point de rendez-vous décrirait une condition
    * que le joueur ne peut jamais rencontrer ici.
      */
    resultDecisivePirate:
      "DÉCISIF · aucun pirate ne combat encore · {{decisiveLoot}}% du trésor avant les limites de soute active. Seul un vaisseau réellement détruit peut être capturé.",
    resultPartial:
      "PARTIEL · au moins {{threshold}}% de la valeur défensive détruite ou retirée · {{partialLoot}}% du stock exposé et {{partialBuffer}}% de la production non collectée, avant les limites de soute active.",
    resultRepelled:
      "REPOUSSÉ · moins de {{threshold}}% de la valeur défensive détruite ou retirée · aucun butin.",
    round: "Tour {{round}}",
    fire: "1 · Tirs simultanés",
    fireNote:
      "Les deux camps tirent simultanément. Un vaisseau détruit pendant ce tour effectue malgré tout son tir.",
    yourShot: "Ton tir",
    theirShot: "Tir adverse",
    shotChange: "Effet aléatoire",
    positivePercent: "+{{amount}}%",
    negativePercent: "−{{amount}}%",
    neutralPercent: "0 %",
    aegis: "2 · L’Aegis absorbe l’impact",
    noAegis: "2 · Aucun Aegis actif",
    shieldCharge: "Puissance du bouclier",
    absorbed: "{{amount}} absorbés",
    reachedHulls: "Dégâts atteignant les coques",
    shieldBreaker:
      "{{amount}} provenaient des dégâts de l’Annulateur réservés au bouclier",
    noAegisNote:
      "Aucun bouclier n’a arrêté l’impact ; les {{amount}} points de puissance de tir ont tous atteint les coques défensives.",
    /** Même étape dans le vide : ici, aucune planète, donc aucune structure. */
    openSpace: "2 · Rien entre les tirs et les coques",
    openSpaceNote:
      "À un point de rendez-vous, il n’y a ni planète ni structure pour absorber l’impact ; les {{amount}} points de puissance de tir ont tous atteint l’équipage.",
    losses: "3 · Les pertes quittent le combat",
  },
  gradeDecisive: "DÉCISIF",
  gradePartial: "PARTIEL",
  gradeRepelled: "REPOUSSÉ",
  strategicFirstStrike: "IMPACT",
  strategicEmpEffect: "L’Aegis est tombée à zéro et ne se régénère pas pendant 1 heure. Les défenses terrestres ne tirent pas et ne subissent aucun dégât durant ce temps.",
  strategicLoyalty: "Loyauté de la colonie",
  strategicLoyaltyChange: "{{before}} % → {{after}} %",
  strategicLoyaltyNext_one: "La prochaine frappe fait tomber la colonie.",
  strategicLoyaltyNext_other: "Encore {{count}} frappes de suite font tomber la colonie.",
  strategicSecededAttacker: "La colonie a fait sécession et est devenue neutre : elle n’appartient plus à personne.",
  strategicSecededDefender: "Ta colonie a fait sécession et est devenue neutre.",
  strategicSecededShort: "colonie perdue",
  strategicDamageShort: "{{amount}} de dégâts",
  strategicCaptured: "CAPTURÉ",
  strategicIneffective: "INEFFICACE",
  strategicIntercepted: "DÉTRUIT EN VOL",
  strategicMoonCracked: "LUNE FISSURÉE",
  strategicMoonDestroyed: "LUNE DÉTRUITE",
  radiationYouAttacked: "Votre bombe à radiation a ciblé ",
  radiationAttackedBy: "Bombe à radiation envoyée par ",
  strategicYouAttacked: "Cible de ton Étoile de la Mort : ",
  strategicAttackedBy: "Étoile de la Mort envoyée par : ",
  strategicDestroyedInFlight: "Étoile de la Mort détruite en vol",
  strategicRadarTrigger:
    "Le monde ciblé a ouvert le feu lorsque l’appareil est entré dans le rayon d’interception d’un Radar de niveau 3 ou supérieur.",
  strategicTelescopeTrigger:
    "Un monde du défenseur a ouvert le feu après avoir identifié l’appareil dans le champ de vision de son Télescope.",
  strategicTotalDamage: "Valeur totale détruite",
  strategicShieldLost: "Bouclier détruit",
  strategicResourcesLost: "Ressources détruites",
  strategicOrdersLost: "Travaux en file détruits",
  strategicResourceBreakdown: "Ressources détruites",
  strategicNoFleetLost:
    "Aucune perte de flotte ni de défense terrestre sur la planète.",
  strategicLevelLosses: "Niveaux perdus",
  strategicNoLevelLoss:
    "Aucun niveau de bâtiment ou d’instrument n’a été perdu.",
  strategicDestroyedOrders: "Constructions détruites",
  strategicNoOrdersLost: "Aucun ordre de construction actif n’a été détruit.",
  strategicFleetLost: "Vaisseaux et défenses détruits",
  strategicBombRules: "Comment agit la bombe",
  neutralHolder: "un monde sans propriétaire",
  /**
   * Le jeu explique ici pour la première fois ce que signifie le verdict placé
   * en haut du rapport.
   *
   * SANS JARGON ET DU POINT DE VUE DU LECTEUR. Le joueur doit comprendre à la fin
   * de cette ligne ce qui lui est arrivé et pourquoi le pillage a pris cette ampleur.
   */
  why: {
    attacking: {
      DECISIVE:
        "Toutes les unités défensives ont été détruites ou se sont retirées. Le butin disponible est accessible aux vaisseaux encore présents.",
      DECISIVE_WIPED:
        "Toutes les unités défensives ont été détruites ou se sont retirées. Aucun vaisseau attaquant n’a survécu pour transporter du butin.",
      DECISIVE_WITHOUT_SHIELD:
        "Toutes les unités défensives ont été détruites ou se sont retirées. Le butin disponible est accessible aux vaisseaux encore présents.",
      WALKOVER:
        "Aucune unité ne défendait la cible ; les ressources pillables étaient directement accessibles à ta flotte.",
      PARTIAL:
        "Une valeur défensive suffisante a été détruite ou s’est retirée. Une partie du butin est disponible.",
      PARTIAL_WIPED:
        "Une valeur défensive suffisante a été détruite ou s’est retirée pour un succès partiel. Aucun vaisseau attaquant n’a survécu pour transporter du butin.",
      REPELLED:
        "Les unités détruites ou retirées n’ont pas atteint {{threshold}}% de la valeur défensive initiale. L’attaque a été repoussée.",
    },
    defending: {
      DECISIVE:
        "Toutes les unités défensives ont été détruites ou se sont retirées. Le butin disponible est accessible aux vaisseaux encore présents.",
      DECISIVE_WITHOUT_SHIELD:
        "Toutes les unités défensives ont été détruites ou se sont retirées. Le butin disponible est accessible aux vaisseaux encore présents.",
      DECISIVE_WIPED:
        "Toutes les unités défensives ont été détruites ou se sont retirées. Aucun vaisseau attaquant n’a survécu pour transporter du butin.",
      WALKOVER:
        "Aucune unité ne défendait ton monde ; les ressources pillables étaient directement accessibles à la flotte attaquante.",
      PARTIAL:
        "Une valeur défensive suffisante a été détruite ou s’est retirée. Une partie du butin est disponible.",
      PARTIAL_WIPED:
        "Une valeur défensive suffisante a été détruite ou s’est retirée pour un succès partiel. Aucun vaisseau attaquant n’a survécu pour transporter du butin.",
      REPELLED:
        "Ta défense a tenu. Ils n’ont pas réussi à passer et n’ont emporté aucune ressource.",
    },
  },
  /** Ce que le combat a provoqué au-delà de la ligne de butin ; affiché uniquement si pertinent. */
  effects: {
    heading: "Conséquences du combat",
    admiralYours: 'Ton vaisseau de commandant a escorté la flotte : {{ship}} {{level}}. Il n’a jamais tiré ni été touché.',
    admiralHeld: 'Ton vaisseau de commandant a escorté la flotte : {{ship}} {{level}}. La flotte tient le monument ; le vaisseau est rentré seul.',
    admiralRepair: 'Ton vaisseau de commandant a escorté la flotte : {{ship}} {{level}}. La bataille est perdue, il part {{minutes}} min en réparation.',
    admiralRaider: 'Le vaisseau de commandant de l’attaquant a escorté la flotte : {{ship}} {{level}}. Il donne un bonus et n’est jamais touché.',
    admiralDefence: 'Un vaisseau de commandant tenait la ligne de défense : {{ship}} {{level}}. Il donne un bonus et n’est jamais touché.',
    shieldTheirs:
      "Leur bouclier a absorbé {{amount}} dégâts avant qu’ils n’atteignent les coques.",
    shieldYours:
      "Ton bouclier a absorbé {{amount}} dégâts avant qu’ils n’atteignent tes coques.",
    cargoLimited:
      "Tes soutes étaient pleines. Cette planète contenait plus de ressources que ta flotte ne pouvait en transporter ; ajoute un Cargo, un Voyageur, un Atlas ou un Argosi.",
    salvaged_one:
      "{{count}} canon terrestre a été reconstruit après le combat à partir de ses propres débris.",
    salvaged_other:
      "{{count}} canons terrestres ont été reconstruits après le combat à partir de leurs propres débris.",
    worksTheirs:
      "Leurs installations sont arrêtées pendant {{duration}}. Aucune ressource n’y est produite pendant cette période.",
    worksYours: "Tes installations sont hors service pendant {{duration}}.",
    salvageTheirs:
      "Leurs Ferrailleurs ont récupéré {{amount}} de ferraille avant la dispersion des débris.",
    /** Pannes de colonie : ce qu’une lourde défaite endommage. Défenseur uniquement. */
    /** Taktik geri çekilme. Défenseur : ce qui a décollé et ce que le décollage a brûlé, ou pourquoi il n’a pas pu. */
    escaped_one: "Ton vaisseau a décollé avant le combat (−{{fuel}} Deutérium) : le raid dépassait ta ligne défensive.",
    escaped_other: "Tes {{count}} vaisseaux ont décollé avant le combat (−{{fuel}} Deutérium) : le raid dépassait ta ligne défensive.",
    escapedSupport_one: '{{count}} vaisseau de ton clan a décollé gratuitement avec les tiens.',
    escapedSupport_other: '{{count}} vaisseaux de ton clan ont décollé gratuitement avec les tiens.',
    stranded: 'Tes vaisseaux auraient décollé, mais le réservoir ne suffisait pas : {{fuel}} Deutérium requis, {{available}} disponibles.',
    /** Attaquant : la ligne s’est vidée devant le raid ; rien sur son contenu. */
    fled: "Leurs vaisseaux ont décollé avant le combat : une ligne dépassée qui serait anéantie se replie si son réservoir le permet.",
    colonyFaults:
      "Cette défaite a endommagé les éléments suivants sur {{planet}} : {{faults}}.",
    /**

    * Bouclier de récupération, défenseur uniquement : perte NETTE sur la dernière fenêtre
    * au moment de ce combat, exprimée en heures de production du lecteur.
      */
    recoveryProgress:
      "Bouclier de récupération : tu as perdu l’équivalent net de {{hours}} / {{bar}} heures de production sur les {{window}} dernières heures. À {{bar}} heures, tu obtiens {{shield}} heures pendant lesquelles aucun raid ne peut te viser ; les gains de tes propres raids sont déduits de ce calcul.",
    recoveryEarned:
      "Cette défaite t’a accordé {{shield}} heures de bouclier de récupération : tu as perdu l’équivalent net de {{hours}} heures de production sur les {{window}} dernières heures.",
    recoveryRefused:
      "Tu as perdu l’équivalent net de {{hours}} heures de production sur les {{window}} dernières heures et dépassé le seuil de {{bar}} heures ; aucun bouclier n’est toutefois accordé tant qu’un de tes propres raids est en vol.",
    wreck:
      "Une épave d’une valeur de {{amount}} dérive au-dessus de {{planet}}. N’importe qui peut aller la récupérer.",
    clanPurse: 'Butin de victoire : {{amounts}} sont allés au trésor du clan.',
    wreckYours:
      "Une épave d’une valeur de {{amount}} dérive dans ta propre orbite. N’importe qui peut aller la récupérer, toi compris.",
    /** Aucune orbite à nommer : le champ existe dans le vide, au point de rendez-vous. */
    wreckVoid:
      "Une épave d’une valeur de {{amount}} dérive dans le vide au point de rendez-vous. Envoie un Prospecteur — tous ceux qui ont vu ce qui s’est passé peuvent en faire autant.",
  },
  /** Tableau du lecteur : ce qui est entré, ce qui est tombé, ce qui est resté. */
  force: {
    reading: "{{sent}} envoyées, {{lost}} perdues, {{left}} restantes",
    hull: "Coque",
    sent: "Envoyées",
    held: "Présentes",
    lost: "Perdues",
    left: "Restantes",
    rebuilt: "Reconstruites",
    start: "Au départ",
    arrived: "Arrivées",
    rebuiltNote:
      "{{count}} canons terrestres détruits ont été reconstruits après le combat ; ils sont inclus dans le nombre restant.",
    groundType: "Canon terrestre · ne peut pas voler",
    supportType: "Vaisseau de soutien · ne peut pas tirer",
    combatType: "Vaisseau de combat",
    summary: "{{brought}} engagées · {{lost}} détruites · {{left}} restantes",
  },
  roundTheirs: "Eux",
  roundYours: "Toi",
  roundNoLosses: "Aucun des deux camps n’a perdu d’unité pendant ce tour.",
  roundStanding: {
    unknownOwn:
      "Les effectifs de départ ne figurent pas dans ce rapport ; impossible de calculer combien d’unités il te reste.",
    heading: "Ton camp à la fin du tour {{round}}",
    enemyHeading: "Flotte attaquante à la fin du tour {{round}}",
    summary:
      "{{combat}} unités capables de tirer · {{support}} vaisseaux de soutien sans armes",
    supportExposed:
      "Les vaisseaux de soutien ne peuvent pas tirer. Plus aucune unité de combat ne reste pour les protéger.",
    noneLeft: "Il ne te reste aucune unité capable de poursuivre le combat.",
    unknownEnemy:
      "Le nombre d’unités ennemies restantes est caché. Les pertes adverses affichées ci-dessus ne représentent pas toute leur flotte.",
  },
} as const;
export const clarity = {
  barsLabel: "Clarté : {{state}}",
  stateFull: "complète",
  stateClear: "claire",
  stateIntermittent: "intermittente",
  stateDegraded: "dégradée",
  stateBlind: "aveugle",
  unreadable: "ILLISIBLE",
  fleetHome: "FLOTTE PRÉSENTE",
  fleetAway: "FLOTTE ABSENTE",
} as const;
export const dossier = {
  /* The E2 target dossier (docs/ui-v2/gozlemevi.md), in the mock's words. */
  page: {
    peekWing: "ton escadre {{value}}",
    peekDefence: "défense {{band}}",
    peekDefenceUnknown: "défense inconnue",
    rival: "Rival {{n}}",
    range: "Distance {{d}}",
    flight: "Au plus tôt {{time}}",
    unreachable: "Hors de portée",
    known: "Connu {{have}}/{{total}}",
    lookNone: "Aucune sonde n’a regardé dedans",
    lookProbe: "Rapport de sonde",
    lookRaid: "Vu lors de ton attaque",
    shape: "Composition lue",
    shareUnread: "non lu",
    lootRow: "{{label}} : {{band}} · ta soute {{cargo}}",
    others: "Autres relevés",
    wing: "Ton escadre au monde",
    value: "Valeur",
    power: "Puissance",
    loot: "Butin",
    lootTag: "estimation",
    lootMeaning: "Ce qu’une victoire décisive pourrait emporter, selon la sonde — la part du Magasin est déjà retirée.",
    lootPartial: "Victoire partielle",
    lootHold: "Ta soute {{cargo}}",
    lootShort: "Ta soute prend {{cargo}} ; l’essentiel resterait sur place.",
    colony: "Colonie",
    colonyRule: "Une victoire décisive retire {{decisive}} de loyauté, une partielle {{partial}}. À zéro, la colonie devient neutre avec ses bâtiments et son stock : le premier arrivé la prend.",
  },
  sourcePublic: "Public",
  sourceTelescope: "Télescope",
  sourceProbe: "Sonde",
  sourceBattle: "Rapport de combat",
  confidencePrecise: "précis",
  confidenceGood: "fiable",
  confidenceRough: "approximatif",
  confidenceVague: "incertain",
  ownerLabel: "Propriétaire",
  ownerNote: "Information publique pendant toute la saison.",
  ownerRecordNote:
    "Identité relevée par la sonde. Le monde a pu changer de mains depuis.",
  developmentLabel: "Développement",
  developmentValue: "palier {{tier}}",
  developmentVersus: "palier {{tier}} · toi {{mine}}",
  developmentBandNote:
    "Raids et frappes d’Étoile de la Mort ne sont permis qu’entre commandants séparés d’au plus un palier, chacun mesuré sur son monde le plus développé. Le tien est au palier {{mine}} : tu peux atteindre les paliers {{low}}–{{high}}. Ce monde n’est peut-être pas son plus développé. Si un commandant est de palier 1–4, chacun peut envoyer un raid individuel contre l’autre, puis doit attendre 12 heures après le combat avant d’en envoyer un autre. Un raid en route réserve ce droit ; son rappel ne lance pas le délai. Les Étoiles de la Mort et les opérations communes de clan sont exclues.",
  hardwareLabel: "Satellites en orbite",
  hardwareNote:
    "Tu vois le matériel. Une sonde suffit pour découvrir ce qu’il permet.",
  hardwareRecordNote:
    "Ce qui se trouvait en orbite au passage de la sonde. De nouveaux équipements ont pu être construits depuis.",
  fleetLabel: "Flotte",
  fleetUnreadable: "Illisible",
  fleetAway: "Absente",
  fleetHome: "Présente",
  fleetVeiledNote:
    "Ton Télescope ne peut pas lire l’état de la flotte à cause du Voile. Améliore le Télescope ou envoie une sonde.",
  fleetAwayUnknownNote:
    "Tu ne sais pas quand elle reviendra. C’est exactement le risque que tu prends.",
  fleetAwayNote:
    "Jusqu’au retour de la flotte, seules les unités restées sur place défendent la planète.",
  fleetHomeNote:
    "La surveillance est silencieuse ; ils ne sauront jamais que tu les observes.",
  fleetGapNoTelescope: "Tu n’as pas de Télescope",
  fleetGapOutOfRange: "Ton Télescope ne porte pas jusqu’ici",
  fleetGapNoSlot: "Aucun emplacement ne surveille cette planète",
  fleetGapWhy:
    "L’une des opportunités les plus précieuses de la galaxie : une flotte en vol ne peut pas défendre son propre monde avant son retour.",
  fleetGapRange:
    "Portée : {{reach}} unités ; cette planète se trouve à {{distance}} unités",
  fleetGapSlots:
    "Tes {{count}} emplacements sont tous occupés ; tu dois en déplacer un",
  stockLabel: "Actuellement pillable",
  stockNote:
    "Quantité pouvant être emportée en cas de victoire décisive. La réserve protégée du Dépôt n’est pas incluse ; ta propre capacité de soute peut encore réduire ce montant.",
  stockCaught:
    "Leur Radar a détecté la sonde ; ils savent que quelqu’un les observe.",
  stockClean: "La sonde est entrée et ressortie sans être détectée.",
  defenceLabel: "Valeur des unités armées",
  defenceNote:
    "Coût en ressources des vaisseaux et canons capables de tirer au moment du passage de la sonde. Ce n’est pas leur puissance d’attaque ; le bouclier et les vaisseaux sans armes ne sont pas inclus.",
  defenceRatio: "Environ {{ratio}} fois ce qui se trouve sur {{world}}.",
  shapeLabel: "Composition de la défense",
  shapeNote:
    "Selon la valeur des unités capables de tirer. Au-delà de la moitié, une catégorie est considérée comme dominante.",
  shapeUnread: "Illisible",
  shapeUnreadNote:
    "Leur Voile est plus avancé que le Chantier spatial qui a envoyé la sonde.",
  shapeRangesNote: "Selon la valeur de ce qui peut tirer. Chaque part est une fourchette ; la vraie part s’y trouve.",
  shieldLabel: "Puissance du bouclier",
  shieldNote:
    "Il absorbe les tirs du raid avant les coques et se régénère en quelques heures.",
  unarmedLabel: "Vaisseaux sans armes en défense",
  unarmedNote:
    "Ils ne tirent pas, mais doivent tous être détruits pour obtenir une victoire totale.",
  shipsLabel: "Vaisseaux comptés",
  shipsAllHome: "Tous les vaisseaux comptés étaient présents.",
  shipsSomeOut: "Une partie de leurs vaisseaux était absente.",
  /** Quatre lectures toujours obtenues par la sonde mais jamais affichées auparavant. Elles restent figées au moment de l’observation. */
  /** Part de carburant de la bande supérieure ; pas le Dépôt. D166. */
  deuteriumLabel: "Deutérium pillable",
  deuteriumNote:
    "Part de carburant de la bande supérieure — quantité pouvant être emportée en cas de victoire décisive.",
  strategicLabel: "Arme stratégique",
  strategicReady: "Prête et installée",
  strategicBuilding: "En construction",
  strategicUnknown: "Un appareil stratégique est présent sur la rampe",
  strategicNote:
    "Il se trouvait sur la rampe au passage de la sonde. Il a peut-être décollé depuis.",
  strategicUnknownNote:
    "La sonde n’était pas assez précise pour déterminer son état d’avancement.",
  interceptorLabel: "Défense stratégique",
  interceptorCount_one: "{{count}} charge prête",
  interceptorCount_other: "{{count}} charges prêtes",
  interceptorCountNote: "Chaque charge détruit une Étoile de la Mort. Il en faut {{needed}} arrivant ensemble pour qu’une passe. Des charges ont pu être ajoutées depuis.",
  interceptorEmpty: "Aucune charge",
  interceptorEmptyNote:
    "Aucun intercepteur chargé au moment du passage de la sonde. Des munitions ont pu être ajoutées depuis.",
  base: { lootLabel: "Butin à prendre", lootValue: "{{alloy}} alliage · {{crystal}} cristal · {{deuterium}} deutérium", lootNote: "Le maximum que tu pourrais prendre en attaquant maintenant.", gunsLabel: "Tours", noGuns: "Aucune tour en vue", gun: "{{name}} {{level}} ×{{count}}", gunsNote: "Les tours cachées et les pièges ne sont pas affichés ici.", fleetLabel: "Flotte à la base", noFleet: "Aucun vaisseau à la base", ship: "{{name}} ×{{count}}", shipBand: "{{name}} {{low}}–{{high}}", fleetNote: "Toute la flotte à la base défend.", trapsGatesLabel: "Pièges et portes", trapsGatesValue: "Pièges {{traps}} · Portes {{gates}}", trapsGatesNote: "Comptés grâce à Œil Perçant." },
  probeBatteryLabel: "Batterie anti-sondes",
  probeBatteryCount: "{{ready}}/{{capacity}} charges prêtes",
  probeBatteryNone: "Aucune",
  probeBatteryCountNote: "Tant qu’elle a une charge, elle abat les sondes qu’elle détecte. Il faut d’abord sacrifier {{count}} sondes ; une charge revient toutes les {{minutes}} minutes.",
  probeBatteryEmptyNote: "Plus de charge : une sonde passe comme s’il n’y avait pas de batterie. Une charge revient toutes les {{minutes}} minutes.",
  probeBatteryNoneNote: "Aucune batterie anti-sondes ici. Elle a pu être construite depuis.",
  loyaltyLabel: "Loyauté de la colonie",
  loyaltyValue: "{{value}} %",
  loyaltyNote_one: "Une Étoile de la Mort retire {{loss}} de loyauté par frappe. Une frappe ferait tomber cette colonie.",
  loyaltyNote_other: "Une Étoile de la Mort retire {{loss}} de loyauté par frappe. Il faudrait {{count}} frappes de suite pour faire tomber cette colonie.",
  doctrinesLabel: "Doctrine de combat",
  doctrinesNone: "Aucune recherche terminée",
  doctrinesNote:
    "Ces recherches augmentent la puissance d’attaque et la résistance de coque des vaisseaux. Les valeurs du rapport correspondent au moment du passage de la sonde.",
  doctrinesNoneNote:
    "Aucune recherche de combat n’était terminée au moment du passage de la sonde.",
  researchWindowNote: "Lu en fenêtres : chaque niveau réel se trouve dans sa fenêtre. Des niveaux plus élevés font mieux combattre leurs vaisseaux.",
  surfaceGapLabel: "Identité et développement de la planète",
  surfaceGapMissing: "Tu n’as jamais observé ce monde",
  surfaceGapWhy:
    "Tu ne sais ni qui le contrôle, ni jusqu’où il est développé, ni ce qui se trouve en orbite. Une seule sonde peut te révéler tout cela.",
  probeGapLabel: "Ressources et défense",
  probeGapMissing: "Tu n’as jamais observé cette planète de près",
  probeGapAged: "Tes informations sur cette planète ont vieilli",
  probeGapWhy:
    "Sans savoir ce qui t’attend en dessous, tu vas risquer toute une flotte. Une sonde réduit au moins cette incertitude à une fourchette.",
  compositionLabel: "Forces connues engagées",
  compositionValue: "au moins {{fleet}}",
  compositionNote:
    "Unités détruites lors du dernier combat. Elles ont pu être remplacées depuis.",
  compositionGapLabel: "Ce qu’ils font réellement voler",
  compositionGapMissing: "Tu ne les as encore jamais affrontés",
  compositionGapWhy:
    "La composition exacte d’une flotte ne peut être connue qu’à travers un rapport de combat.",
} as const;
