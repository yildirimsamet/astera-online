/**

* RÉCOMPENSES.
*
* ÉCRIT POUR LE FRANÇAIS, PAS TRADUIT MOT À MOT DEPUIS L’ANGLAIS. Cet écran a deux
* rôles : dire au joueur *ce qu’il doit faire* et *ce qu’il recevra en échange*.
* Aucune phrase ne félicite, ne presse ni ne lance de compte à rebours ; il s’agit
* d’une liste permanente d’objectifs, pas d’une campagne à poursuivre dans l’urgence.
*
* Les titres portent le nom de L’OBJECTIF, pas celui de la récompense — pas
* « Récompense d’exploration I », mais « Sondes envoyées ». Le rôle principal de
* cette liste est de montrer à un nouveau commandant les parties du jeu qu’il n’a
* peut-être pas encore essayées : sondage, raid, minage et récupération d’épaves.
  */
export const rewards = {
  empty: 'Aucun objectif de récompense disponible',
  emptyHint: 'Recharge la liste des récompenses pour vérifier.',
  summaryClaimed: "Paliers récupérés",
  eyebrow: "Missions et objectifs",
  title: "Récompenses",
  intro:
    "Sans expiration ni série. Tout va au Magasin ; le non protégé peut être pillé.",
  waiting: "{{count}} récompenses t’attendent",
  allTaken: "Tu as récupéré les récompenses de tous les objectifs.",
  claim: "Récupérer",
  /** The supply pod over the list: the next ready payout, opened by a tap (C34). */
  welcome: {
    board: 'Nouveau commandant · 7 caisses',
    rule: 'La prochaine caisse est prête {{gap}} heures après l’ouverture et elle t’attend.',
    title: 'Caisse du commandant {{box}}/{{of}}',
    opened: 'Ouverte',
    ready: 'Prête',
    hold: 'Maintiens',
    wait: 'dans {{time}}',
    big: 'Grande caisse',
    later: 'Récompense fixe',
    poured: 'Dans ton entrepôt : {{purse}}',
    skinRingHelios: 'Anneau Hélios',
    skinEngineTitan: 'Propulsion Titan',
    /** The week's two looks on their stage over the boxes, and as they are won (owner 2026-12-23). */
    prize: 'Récompense spéciale',
    openNow: 'Ouvre-la maintenant',
    inNext: 'Dans la prochaine caisse',
    left_one: 'Encore {{count}} caisse',
    left_other: 'Encore {{count}} caisses',
    owned: 'À toi',
    whereRing: 'Entoure toutes tes planètes',
    whereEngine: 'La flamme des moteurs de toutes tes flottes',
    whereFlag: 'Équipé par le chef de clan pour toutes les flottes',
    wherePlanet: 'À revêtir sur n’importe quelle planète, à tout moment',
    wonTitle: 'Nouvelle apparence',
    wornRing: 'Sur toutes tes planètes',
    wornEngine: 'Sur toutes tes flottes',
    wornFlag: 'Sur l’étendard de ton clan',
    wornPlanet: 'Sur ta planète mère',
    seeGalaxy: 'Voir dans la galaxie',
    goOn: 'Continuer',
  },
  /** GÜNLÜK GÖREVLER (owner, 2026-11-24): four acts, each paying a small purse once a UTC day. */
  /** The page's rooms, on a painted rail (owner 2026-12-31): one short word each. */
  tabs: {
    label: 'Sections des récompenses',
    today: 'Du jour',
    trophy: 'Trophées',
    boxes: 'Caisses',
    goals: 'Objectifs',
    share: 'Partage',
  },
  trophyRoad: {
    title: 'Voie des Trophées',
    subtitle: 'Affronte de vrais commandants pour débloquer paliers, rangs et apparences exclusives.',
    peak: 'Record : {{peak}}',
    peakRule: 'Les paliers débloqués ne se reverrouillent jamais en cas de perte.',
    current: 'Actuel : {{trophies}}',
    dailyRate: 'Coffre Victoire quotidien : +{{gems}} Gemmes',
    nextRank: 'Prochain rang : {{rank}} ({{trophies}} trophées · +{{gems}} Gemmes/jour)',
    topRank: 'Tu as atteint le rang suprême.',
    exclusive: 'Exclusif · Hors boutique',
    rankUnlock: 'Rang : {{rank}}',
    stripReady: '{{count}} prêts',
    stripNext: 'Prochain palier : {{stop}} trophées',
    stripAllDone: 'Voie des Trophées terminée',
    open: 'Voie des Trophées',
    ranks: {
      UNRANKED: 'Recrue',
      SCOUT: 'Éclaireur',
      RAIDER: 'Pilleur',
      FLEET_COMMANDER: 'Commandant de Flotte',
      STAR_ADMIRAL: 'Amiral Stellaire',
      GALAXY_LEGEND: 'Légende Galactique',
    },
  },
  victoryChest: {
    title: 'Coffre de Victoire PvP',
    starsProgress: '{{have}} / {{goal}} étoiles',
    openNow: 'Ouvrir le coffre',
    goBattle: 'Partir au combat',
    guaranteed: 'Garanti',
    surprise: 'Bonus surprise',
    adOffer: 'Voir pub : +{{gems}} Gemmes',
    adDone: 'Bonus pub récupéré',
    claimedToday: 'Ouvert aujourd’hui',
    about: 'Chances et règles du coffre',
    rule: 'Les étoiles contre des bases de joueurs réels et les défenses réussies à 0 étoile (+1 étoile) comptent. Bases neutres et pirates exclus. Aucune série ni pénalité ; réinitialisé à 00:00 UTC.',
    pity: 'Garantie Jackpot : {{have}}/{{max}} coffres',
    raidChip: 'Coffre PvP : {{have}}/{{goal}} ★',
    raidReady: 'Coffre de Victoire prêt !',
    surpriseTitle: {
      EXTRA_RESOURCES: '+50 % Ressources Bonus',
      CAPSULES: 'Capsule de Combat Prête',
      GEM_POUCH: 'Bourse de Gemmes',
      COMMANDER_XP: 'Commandant +{{xp}} XP',
      JACKPOT: 'Jackpot !',
    },
    oddsLabel: {
      EXTRA_RESOURCES: '+50 % ressources bonus',
      CAPSULES: '1–2 capsules de combat prêtes',
      GEM_POUCH: 'Bourse de gemmes (2× gemmes de rang)',
      COMMANDER_XP: 'Sceau Commandant +100 XP',
      JACKPOT: 'Jackpot (3× gemmes et ressources)',
    },
  },
  /** What waits in the capsule on the front, and the goal that stands there when nothing does. */
  stageReady_one: '{{count}} récompense prête',
  stageReady_other: '{{count}} récompenses prêtes',
  nextUp: 'Prochain objectif',
  more: { title: 'Gagner plus', invite: 'Invite un ami' },
  daily: {
    title: 'Missions du jour',
    granted: '+{{alloy}} alliage · +{{crystal}} cristal · +{{honor}} Honor',
    resets: 'Renouvelées dans {{time}}',
    about: 'Comment fonctionnent les missions du jour',
    rule: 'Ce que tu fais aujourd\'hui compte ; la journée repart à 00:00 UTC, au même instant pour tous. Récupère une mission terminée : la récompense va dans l\'entrepôt de ta capitale, où elle peut être pillée. Un jour manqué ne te coûte rien.',
    jobsRule: 'Ce que tu fais aujourd\'hui compte. Un raid compte quand le combat est terminé, gagné ou perdu ; pas si tu te retires dans les 30 premières secondes ou si la flotte rentre sans combattre. Un vol de minage compte quand il extrait quelque chose de son astéroïde, une sonde quand elle part. La journée repart à 00:00 UTC pour tous, et une récompense non récupérée d\'ici là est perdue. Un jour manqué ne te coûte rien d\'autre.',
    quests: {
      PROBES: 'Envoie 3 sondes',
      RIFT: 'Entre dans le Yarık',
      PIRATE: 'Chasse un pirate',
      ASTEROID: 'Exploite un astéroïde',
      RAID: 'Mène 1 raid',
      MINE: 'Fais 2 vols de minage',
      PROBE: 'Envoie 1 sonde',
    },
  },
  takeAll: 'Tout prendre · {{count}}',
  go: 'Y aller',
  openPod: 'Ouvrir la capsule',
  claimed: "Récupérée",
  /** Indique ce qu’il reste, sans réprimander. */
  toGo: "Encore {{count}}",
  locked: "Verrouillé",
  goalCount: "×{{n}}",
  goalLevel: "N{{n}}",
  progressCount: "{{have}} / {{need}}",
  progressLevel: "N{{have}}",
  progressDone: "Terminé",
  granted: "+{{alloy}} alliage · +{{crystal}} cristal",
  overCap:
    "Dépôt dépassé : rien n’est perdu, mais pas de collecte avant de faire de la place.",
  overCapBase:
    "Au-delà de la limite des réserves : la récompense est ajoutée en entier et tu ne peux pas vider les collecteurs de ta base avant de faire de la place.",
  /**

  * Nom et étiquette de chaque chaîne. Le nom dit CE QU’EST l’objectif ; l’étiquette
  * explique pourquoi il peut être intéressant. Quelqu’un qui parcourt onze cartes
  * a besoin des deux informations.
    */
  chains: {
    VAULT: {
      name: "Dépôt",
      tag: "Agrandis tes réserves et protège-en une partie contre les raids",
    },
    PIRATE: {
      name: "Pirates vaincus",
      tag: "Bats différents pirates et ramène tes vaisseaux",
    },
    PROBE: {
      name: "Sondes envoyées",
      tag: "Renseigne-toi avant d’envoyer une flotte",
    },
    RAID: {
      name: "Mondes attaqués",
      tag: "Chaque monde différent compte une fois",
    },
    RAID_V2: {
      name: "Raids remportés",
      tag: "Remporte des raids de base avec au moins 1 étoile",
    },
    TROPHIES: {
      name: "Trophées gagnés",
      tag: "Grimpez dans le classement grâce aux batailles de base",
    },
    CORE: {
      name: "Noyau de Commandement",
      tag: "Augmente la limite de niveau des bâtiments, sauf le Hangar",
    },
    CORE_V2: {
      name: "Centre de commandement",
      tag: "Améliore le Centre de commandement pour débloquer bâtiments et niveaux",
    },
    SHIPYARD: {
      name: "Chantier spatial",
      tag: "Nouvelles classes de vaisseaux et production plus rapide",
    },
    REFINERY: {
      name: "Raffinerie d’Alliage",
      tag: "Davantage d’alliage chaque heure",
    },
    EXTRACTOR: {
      name: "Mine de Cristal",
      tag: "Davantage de cristal chaque heure",
    },
    SHIPS: {
      name: "Flèches construites",
      tag: "Comptées pendant toute la saison",
    },
    AEGIS: { name: "Aegis", tag: "Un bouclier autour de ton monde" },
    MINE: {
      name: "Astéroïdes exploités",
      tag: "Envoie un Prospecteur vers un astéroïde en mouvement",
    },
    SALVAGE: {
      name: "Épaves récupérées",
      tag: "Rapporte des ressources depuis un champ d’épaves",
    },
    SOCIAL: { name: "Suivre @JoinAstera", tag: "Une seule fois par compte" },
  },
  /**
   * Récompense communautaire ; comme c’est la seule action effectuée hors du jeu,
   * elle est formulée comme une INSTRUCTION plutôt que comme une simple description.
   * Trois étapes, dans l’ordre où elles doivent être réalisées.
   */
  social: {
    how: 'Comment l’obtenir',
    howFact: 'Trois étapes sur X.',
    eyebrow: "Récompense communautaire",
    handle: "@JoinAstera",
    url: "https://x.com/JoinAstera",
    alloy: "alliage",
    crystal: "cristal",
    open: "Ouvrir @JoinAstera sur X",
    step1:
      "Suis @JoinAstera ; le bouton ci-dessous ouvre le compte dans un nouvel onglet.",
    step2: "Envoie-nous ensuite un DM avec le nom de ton commandant :",
    step3:
      "Nous vérifions manuellement. Dès que nous aurons validé, ta récompense t’attendra ici.",
    pending: "En attente de ton message",
    ready: "Validée ; récupère ta récompense",
    /**

    * Ce texte est lu par un joueur qui l’a déjà récupérée. « Récupérée » ne suffit
    * pas : toutes les autres cartes du panneau disent cela POUR CETTE saison et
    * reviennent dans une nouvelle galaxie. Celle-ci ne revient pas ; la carte le dit
    * explicitement afin que personne ne recommence à suivre le compte en attendant
    * une validation qui n’arrivera pas.
      */
    forever:
      "Versée. Ce bonus n’est accordé qu’une seule fois par compte ; il ne revient pas dans une nouvelle galaxie.",
  },
} as const;
