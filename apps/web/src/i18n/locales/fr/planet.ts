/**

* TA PLANÈTE — les quatre axes de décision, leurs lignes, la fiche détaillée
* derrière chaque ligne et le planificateur d’attaque.
*
* LES NOMS DES ONGLETS SONT TOUS DES NOMS, JAMAIS DES ORDRES. L’anglais mélange
* Defend / Orbit / Reach / Grow : deux verbes et deux noms, ce qui choque peu en
* anglais. En français, mélanger « Défendre / Renseignement / Portée / Développer »
* rendrait la barre incohérente, car l’impératif s’adresse directement au joueur.
* Les quatre deviennent donc des noms : Production · Infos · Défense · Flotte (« Infos »,
* court, pour que les cinq onglets tiennent sur un téléphone de 350 px).
* L’onglet dit « ce qui se trouve ici » ; la phrase dessous dit « ce que tu décides ici ».
  */
export const planet = {
  tacticalStock: {
    "stock": "Stock {{used}}/{{total}}",
    "charges": "Charges {{used}}/{{total}}",
    "ready": "Prêt : {{count}}",
    "loading": "Production : {{count}}",
    "paused": "En pause : {{count}}",
    "flight": "En vol : {{count}}",
    "empty": "Vide"
  },

  radiationProtection: {
    aegisReduction: "Protection Aegis : {{rate}} PV/min.",
    "planet": "Protection radiologique de la planète",
    "planetInfo": "À propos de la protection radiologique de la planète",
    "aegisSource": "Aegis · Niveau {{level}}. Chaque niveau actif réduit de 1 PV/min les dégâts de radiation subis par les vaisseaux sur cette planète.",
    "planetScope": "Protège les vaisseaux du hangar, de l’atelier et les flottes de clan présentes. La protection propre à chaque vaisseau réduit encore les dégâts restants. Aegis ne protège pas les vaisseaux aux monuments.",
    "emptyShield": "À 0 PV, Aegis ne protège pas du rayonnement. La protection revient dès qu’il atteint au moins 1 PV.",
    "restores": "Retour de la protection dans {{time}}",
    "ship": "Protection radiologique du vaisseau",
    "shipInfo": "À propos de la protection radiologique du vaisseau",
    "immune": "Immunisé",
    "immuneInfo": "Les engins miniers et les défenses au sol ne subissent aucun dégât radiologique.",
    "shipResearch": "Protection radiologique · Niveau {{level}} : réduit les dégâts radiologiques de ce vaisseau de {{percent}} %.",
    "shipScope": "Cette protection fonctionne aussi aux monuments. Sur une planète, Aegis apporte une protection supplémentaire."
},
  radiationBomb: {
    colonyEffects: "Colonies : −{{loyalty}} points de loyauté · jusqu’à {{faults}} nouvelles pannes.",
    colonyRules: "Ces effets supplémentaires concernent uniquement les colonies. À zéro loyauté, la colonie devient neutre. Les nouvelles pannes exigent un Noyau de niveau 6 ou plus sur la colonie cible et aucune protection contre les pannes. Les pannes actives ne se répètent pas. Aegis n’empêche ni la perte de loyauté ni les pannes.",
    colonyResult: "Loyauté de la colonie : {{before}}% → {{after}}%.",
    colonySeceded: "La loyauté a atteint zéro ; la colonie devient neutre.",
    faultResult: "Nouvelles pannes : {{faults}}.",
    strengthLabel: "Dégâts avant protection",
    durationLabel: "Durée de l’effet",
    honor: 'Si Honor est actif, les dégâts réels rapportent au plus 2,5 Honor par bombe. Faire pression sur une cible faible peut coûter de l’Honor.',
    sources: 'Sources de radiation',
    "refund": "Réparations annulées et intégralement remboursées.",
    "intercepted": "Bombe radioactive N{{level}} interceptée.",

  "radiation": "Radiation",
  "unit": "PV/min",
  "rate": "{{rate}} PV/min",
  "perShip": "Dégâts sans protection · maximum 50 HP/min",
  "protectedRate": "Après protection : {{rate}} HP/min par vaisseau",
  "decrease": "Dans {{time}} → {{rate}} PV/min",
  "permanent": "Radiation permanente",
  "title": "Bombe radioactive",
  "level": "Niveau {{level}}",
  "build": "Produire N{{level}}",
  "ready": "Prête au lancement",
  "building": "En production · {{time}}",
  "paused": "Production suspendue",
  "flying": "En vol · emplacement occupé",
  "empty": "Stock vide · 0/1",
  "stock": "Une par niveau. Production parallèle ; une bombe en vol occupe son emplacement.",
  "effect": "Chaque bombe crée 30 minutes de radiation sur sa cible. Les dégâts de plusieurs impacts s’additionnent. Les dégâts totaux sont limités à 50 HP/min avant protection.",
  "workshop": "Les réparations et le démantèlement s’arrêtent lorsque la radiation dépasse la protection Aegis. Les réparations en cours sont annulées et toutes les ressources payées sont remboursées.",
  "launch": "Lancer N{{level}}",
  "flight": "Vol : {{time}}",
  "noRecall": "Rappel impossible. Si la planète obtient une protection avant l’impact, la bombe est sans effet.",
  "target": "Cible : {{target}}",
  "launched": "Bombe radioactive lancée",
  "started": "Production de bombe radioactive lancée",
  "need": "Noyau 13 et chantier naval 5 requis",
  "noBomb": "Produis d’abord une bombe sur cette planète.",
  "environment": "Radiation de base",
  "bombSource": "Bombe · N{{level}}",
  "sourceEnd": "Encore {{time}}",
  "launchTitle": "Frappe radioactive",
  "impact": "Impact radioactif",
  "hit": "N{{level}} a touché. La radiation dure 30 minutes.",
  "ineffective": "La cible était protégée à l’impact. La bombe a été consommée."
},
  abandon: {
    "action": "Abandonner la colonie",
    "title": "Abandonner la colonie",
    "cancel": "Garder la colonie",
    "confirm": "Abandonner",
    "pending": "Abandon en cours…",
    "irreversible": "Cette colonie devient neutre et libère une place de colonie. Tu ne peux pas annuler cette action.",
    "keeps": "Les bâtiments, satellites, ressources et défenses terrestres restent sur la planète. Les Étoiles de la Mort prêtes et les charges d’interception y restent aussi.",
    "ships": "Sauf les Prospecteurs, les vaisseaux sur place ou en réparation rejoignent ta capitale. Leurs dégâts sont conservés.",
    "prospectors_one": "Le Prospecteur d’ici est perdu avec la colonie.",
    "prospectors_other": "Les {{count}} Prospecteurs d’ici sont perdus avec la colonie.",
    "queue": "Les ordres de construction, production et réparation sont annulés sans remboursement.",
    "rule": "Tous les vols et missions liés à cette colonie doivent d’abord se terminer.",
    "checking": "Vérification des missions actives…",
    "blocked": "Tu ne peux pas encore abandonner cette colonie",
    "recheck": "Vérifier à nouveau",
    "checkFailed": "Impossible de vérifier les missions actives. Réessaie quand la connexion revient.",
    "success": "Tu as abandonné {{planet}} · la colonie est désormais neutre",
    "reasons": {
      "FLIGHT": "Un vol lié à cette colonie est encore actif. Attends qu’il se termine.",
      "MINING": "Une mission minière ou de récupération est encore active. Attends le retour des vaisseaux.",
      "PIRATE": "Un raid pirate est encore actif. Attends le retour de la flotte.",
      "TRADE": "Une mission commerciale est encore active. Attends le retour des vaisseaux.",
      "CONVOY": "Une mission de convoi intergalactique est encore active. Attends le retour de la flotte.",
      "CLAN_WAR": "Des vaisseaux de cette colonie participent à une opération commune du clan. Rappelle-les ou attends leur retour.",
      "CLAN_SUPPORT": "Des renforts voyagent, sont stationnés ou reviennent. Rappelle les renforts envoyés ou renvoie ceux accueillis, puis attends leur arrivée.",
      "MONUMENT": "Une flotte ou une sonde de cette colonie est au monument. Rappelle la flotte ou attends le retour de la sonde.",
      "STRATEGIC": "Une production stratégique, une attaque ou une interception est encore active. Attends sa fin.",
      "AWAY_SHIPS": "Certains vaisseaux de cette colonie sont encore absents. Attends leur retour.",
      "RECOVERY": "Cette colonie se rétablit ou bénéficie de la protection d’occupation. Attends la fin de cette période.",
      "SECESSION": "La loyauté de cette colonie est à zéro et elle fait sécession. Attends la mise à jour du propriétaire."
    }
  },
  recovery: "Récupération en cours · systèmes disponibles dans {{duration}}",
  empActive: "EMP · Aegis à zéro et sans régénération pendant {{duration}} ; les défenses terrestres ne tirent pas et ne subissent aucun dégât.",
  capacityNext: "Avec {{name}} : {{total}} par monde",
  interceptor: {
    capacity: "Capacité : {{used}} / {{total}} charges",
    eyebrow: "Batterie de défense stratégique",
    tally: "{{used}} munitions sur {{total}} chargées",
    none: "Aucune munition chargée",
    building: "Chargement · {{duration}}",
    paused: "Chargement interrompu pendant la récupération",
    ready: "Charges prêtes : {{count}}",
    noRadar: "Chargée · rayon Radar désactivé",
    build: "Charger une munition",
    started: "Chargement de la munition",
    short: "Arrête une Étoile de la mort ou une bombe radiologique.",
    hint: "Arrête une Étoile de la mort ou une bombe radiologique dans l’anneau d’interception Radar ou après identification au Télescope. Chaque tir consomme une charge de la batterie de la planète ciblée.",
    colonyHint: "Chaque Étoile de la Mort qui passe coûte {{loss}} de loyauté à cette colonie et provoque 1 panne aléatoire.",
    noRadarHint:
      "La munition reste chargée, mais ce monde ne dispose plus de rayon d’interception Radar. Réactive l’Antenne et un Radar de niveau 3 ; le champ de vision d’un Télescope sur un autre de tes mondes peut toujours déclencher le tir.",
    needRadar: "Radar niveau {{level}}",
    needUplink: "Antenne en orbite",
    needOperational: "Monde opérationnel",
    buildSecond: "Charger une autre charge",
  },
  probeBattery: {
    eyebrow: "Batterie anti-sondes",
    none: "Non installée",
    building: "Installation · {{duration}}",
    ready: "Prête · les sondes sont plus faciles à détecter ici",
    next: "Prochaine charge {{duration}}",
    recent: "{{minutes}} dernières min : {{count}} abattues",
    empty: "Aucune charge · prochaine {{duration}}. Sans charge, votre monde est comme sans batterie.",
    offline: "Hors service · {{reason}}",
    offlineEmp: "un EMP est actif",
    offlineRecovery: "le monde se rétablit",
    offlineRadar: "nécessite un Radar effectif {{level}}",
    short: "Abat les sondes qu’elle détecte pendant leur approche.",
    hint: "Tant qu’elle a une charge, ce monde détecte plus facilement les sondes : {{base}} % + 13 % × (Radar − Chantier de l’émetteur), au plus {{max}} %. Une sonde détectée est abattue pendant son approche et ne rapporte rien. Elle détecte une sonde d’un Chantier comme le vôtre {{example}} % du temps. Niveau {{level}} : {{capacity}} charges, une rechargée gratuitement toutes les {{minutes}} minutes ; chaque niveau ajoute {{step}} % à la détection. Sans charge, votre monde est comme sans batterie.",
    build: "Installer la batterie",
    started: "Installation de la batterie",
    level: "Niv. {{level}}",
    upgrade: "Améliorer · Niv. {{level}}",
    upgradeNote: "Niv. {{level}} : {{capacity}} charges · détection +{{step}} %",
    upgrading: "Amélioration au Niv. {{level}} · {{duration}}",
    upgradeStarted: "Amélioration de la batterie",
  },
  deathStar: {
    empDuration: "Durée de l’EMP",
    loyaltyDamage: "Loyauté par impact colonial",
    /** The one line beside the rule's "?" on the forge (G2-g). */
    rule: "Met l’Aegis de la cible à zéro et coupe ses défenses au sol.",
    tally: "{{used}} armes sur {{total}} disponibles",
    none: "Aucune Étoile de la Mort sur ce monde",
    building: "Construction · {{duration}}",
    paused: "Construction interrompue pendant la récupération",
    ready: "Prête au lancement",
    stock:
      "{{ready}} prêtes · {{building}} en construction · {{held}}/{{capacity}}",
    build: "Construire",
    started: "Construction de l’Étoile de la Mort lancée",
    hint: "Ramène l’Aegis de la cible à zéro. Pendant 1 heure, l’Aegis ne se recharge pas et les défenses terrestres ne prennent part à aucun combat. Chaque frappe sur une colonie lui retire {{loss}} de loyauté et provoque 1 panne aléatoire. Frappe {{hits}} fois de suite une colonie à 100 de loyauté et elle tombe, puis devient neutre.",
    needCore: "Noyau niveau {{level}}",
    needShipyard: "Chantier spatial niveau {{level}}",
    needOperational: "Monde opérationnel",
    buildTime: "{{duration}} · une arme · aucun rappel possible",
    needs: 'Requiert {{need}}',
  },
  tabs: {
    label: "Sections de la planète",
    defendProblem: "Défense",
    defendQuestion:
      "Améliore ici Aegis, le Magasin et les défenses au sol.",
    orbitProblem: "Infos",
    orbitQuestion:
      "Construis ici les outils qui te permettent d’observer tes rivaux.",
    reachProblem: "Flotte",
    reachQuestion:
      "Développe ici tes vaisseaux et ta portée.",
    growProblem: "Usines",
    growQuestion:
      "Augmente ici tes ressources et la limite de niveau de tes bâtiments.",
    tacticalProblem: "Tactique",
    tacticalQuestion: "Construis et gère ici les outils tactiques.",
    bays: "Sections tactiques",
    weaponsBay: "Armes",
    labBay: "Laboratoire",
  },
  queue: {
    waiting: "En file",
    /** An idle lane, folded to one line while another works (G2-c). */
    freeSlots_one: "{{count}} place libre",
    freeSlots_other: "{{count}} places libres",
    ends: "se termine à {{time}}",
    segment: "{{name}} · {{duration}}",
    cancelOne: "Annuler la commande {{name}}",
    title: "Files de production",
    idle: "Aucune production",
    capacity: "{{count}} places chacune",
    construction: "Construction",
    yard: "Chantier spatial",
    repair: "Réparations",
    slotFree: "Libre",
    empty: "Aucun travail assigné",
    committing: "traitement…",
    staged: "démarrera après la revendication",
    queued_one: "{{count}} commande en attente",
    queued_other: "{{count}} commandes en attente",
    unitsQueued_one: "{{count}} unité en attente",
    unitsQueued_other: "{{count}} unités en attente",
    afterQueue: "Après la file",
    cancel: "Annuler",
    cancelling: "Annulation…",
    refund:
      "Remboursement : {{alloy}} alliage · {{crystal}} cristal · {{deuterium}} Deutérium",
    cancelled:
      "Commande annulée · {{alloy}} alliage, {{crystal}} cristal et {{deuterium}} Deutérium remboursés",
    /**

  * LE DEUXIÈME COÛT D’UNE ANNULATION. Rapport au propriétaire.
  *
  * Le coût de l’annulation se trouvait dans un attribut `title`, donc dans une
  * infobulle inexistante sur téléphone. La moitié perdue n’était ainsi pas seulement
  * non confirmée : elle n’apparaissait jamais à l’écran.
  * On commence par dire CE QUI DISPARAÎT : afficher uniquement le remboursement
  * ressemble à un gain puisque des ressources reviennent au joueur.
    */
    confirm: {
      eyebrow: "Annuler la commande",
      lead: "%{{share}} du coût de cette commande sera perdu. Le reste te sera immédiatement rendu.",
      lost: "Perdu",
      kept: "Remboursé",
      progress:
        "La progression de cette commande est perdue. Une nouvelle commande repart de zéro.",
      commit: "Annuler la commande",
      back: "Retour",
    },
  },
  capacity: {
    hangarBand: "Capacité de flotte",
    hangarFull:
      "Hangar plein : {{used}} sur {{total}} d’espace sont occupés. Améliore le Hangar pour accueillir davantage de vaisseaux.",
    hullUse:
      "Chaque unité occupe {{bulk}} d’espace · après la file : {{used}} / {{total}} occupés.",
    full: "Plus de place : {{used}} sur {{total}} d’espace sont occupés. Augmente d’abord la capacité correspondante.",
  },
  roles: {
    vault:
      "Fixe la capacité de stockage de chaque ressource. Les raids ne prennent pas le plus petit montant entre 10 % de capacité et 8 heures de production.",
    shipyard:
      "Débloque des vaisseaux et accélère la production de vaisseaux et de défenses au sol. Améliore la précision et la discrétion des sondes.",
    refinery:
      "Augmente la production horaire d’alliage ; comme le Dépôt est exprimé en heures, la quantité d’alliage stockable augmente avec elle. La plupart des bâtiments et des vaisseaux utilisent cette ressource.",
    extractor:
      "Augmente la production horaire de cristal ; comme le Dépôt est exprimé en heures, la quantité de cristal stockable augmente avec elle. Les vaisseaux avancés, les dispositifs et les recherches utilisent du cristal.",
    coreCapped_one:
      "{{count}} bâtiment a atteint la limite actuelle du Noyau ; il ne peut plus progresser tant que le Noyau n’est pas amélioré.",
    coreCapped_other:
      "{{count}} bâtiments ont atteint la limite actuelle du Noyau ; ils ne peuvent plus progresser tant que le Noyau n’est pas amélioré.",
    coreClear:
      "Les structures, sauf le Hangar, ne peuvent pas dépasser le noyau de ce monde. Il accélère les instruments et les satellites, sauf la Liaison montante.",
  },
  defend: {
    escapeMinimum: "La retraite tactique exige au moins {{minimum}} vaisseaux de combat ici · {{count}} sur {{minimum}} prêts",
    strategicBand: "Défense stratégique",
    strategicNote:
      "Une munition chargée détruit la première Étoile de la Mort détectée par un Radar de niveau 3 ou identifiée dans le champ de vision d’un Télescope ; elle est consommée lorsqu’elle tire.",
    /** Taktik geri çekilme : le seuil propre du défenseur et le carburant qu’il coûte. */
    escapeReady:
      "Retraite tactique · un raid de {{ratio}}× la puissance de cette ligne (vaisseaux et canons actifs) qui l’anéantirait ne trouve plus tes vaisseaux · le décollage brûle {{fuel}} Deutérium",
    escapeShort:
      "Retraite tactique · tes vaisseaux fuiraient un raid de {{ratio}}× la puissance de cette ligne (vaisseaux et canons actifs), mais le décollage demande {{fuel}} Deutérium et le réservoir en contient {{stock}}",
    buildBand: "Défenses",
    lineFold: "Ligne de défense",
    shieldNote:
      "L’Aegis absorbe les dégâts avant qu’ils n’atteignent tes unités. Ses niveaux augmentent le bouclier maximal ; il régénère chaque heure 35 % de sa valeur maximale.",
    groundNote:
      "Elles ne quittent jamais la planète. Le Hérisson contre les Remparts, le Harpon les Escarmoucheurs et le Bastion les Lances.",
    thornNone:
      "Défense terrestre légère. Forte contre la classe Rempart, faible contre la classe Lance.",
    thornStanding:
      "{{count}} présents au sol. Forts contre la classe Rempart, faibles contre la classe Lance.",
    thornGain: "Hérisson",
    harpoonNone: "Défense terrestre Lance, forte contre les Escarmoucheurs et faible contre les Remparts.",
    harpoonStanding: "{{count}} en place. Forte contre les Escarmoucheurs et faible contre les Remparts.",
    harpoonGain: "Harpon",
    bastionNone:
      "Défense terrestre lourde. Forte contre la classe Lance, faible contre les Escarmoucheurs.",
    bastionStanding:
      "{{count}} présents au sol. Forts contre la classe Lance, faibles contre les Escarmoucheurs. 60 % des canons terrestres détruits sont reconstruits à partir des débris, arrondis à l’entier inférieur.",
    groundGain: "Unité terrestre",
    aegisPointer:
      "Le bouclier est un équipement ; <0>{{name}}</0> se trouve dans l’onglet Orbite.",
  },
  orbit: {
    contextLabel: "Réseau orbital",
    networkBand: "Liaison",
    networkNote:
      "L’Antenne utilise un emplacement et débloque le Télescope et le Radar.",
    intelBand: "Dispositifs planétaires",
    intelNote:
      "Ils possèdent des niveaux et n’utilisent aucun emplacement orbital.",
    inOrbitBand: "En orbite",
    inOrbitNote:
      "Chacun utilise un emplacement. Ils ne s’achètent qu’une fois et ne possèdent aucun niveau.",
    onPlanetBand: "Sur la planète",
    onPlanetNote:
      "Aucun emplacement requis. Ils possèdent des niveaux et peuvent être améliorés jusqu’à la limite autorisée par le Noyau de Commandement.",
    slotsFree_one: "{{count}} emplacement encore libre ci-dessus",
    slotsFree_other: "{{count}} emplacements encore libres ci-dessus",
    slotsNone: "orbite pleine",
    slotsUsed: "{{used}}/{{total}}",
    slotsNext: "+1 au niveau {{level}} du Noyau",
    rackLabel: "Emplacements orbitaux",
    slotEmpty: "Libre",
    inactiveSatellite:
      "Tu le possèdes ; il reste inactif jusqu’à ce que le Noyau de Commandement rouvre cet emplacement orbital.",
    inactiveUplink:
      "Tu possèdes le niveau {{owned}} ; il reste inactif jusqu’à la réactivation de l’Antenne.",
    inactiveCore:
      "Tu possèdes le niveau {{owned}} · niveau {{active}} actif jusqu’à la réparation du Noyau de Commandement.",
    alreadyInOrbit: "déjà en orbite",
  },
  reach: {
    orbitBand: "Satellites opérationnels",
    orbitNote:
      "La Foreuse accélère les Prospecteurs de ce monde et augmente leurs soutes ; le Guide accélère les flottes de raid et de transfert. Chacun utilise un emplacement orbital.",
    family: {
      OFFENSIVE: {
        label: "Vaisseaux offensifs",
        note: "Les Escarmoucheurs misent sur la vitesse, les vaisseaux d’assaut sur l’attaque. Les lignes progressent par palier.",
      },
      DEFENSIVE: {
        label: "Vaisseaux défensifs",
        note: "Les forteresses échangent de la vitesse contre de la résistance ; les escortes préservent mieux le rythme de la flotte.",
      },
      CARGO: {
        label: "Vaisseaux cargo",
        note: "Ces transports sans armes échangent vitesse de trajet contre capacité de soute et nécessitent une escorte.",
      },
      SPECIALIST: {
        label: "Vaisseaux spécialisés",
        note: "Ils apportent une réponse précise à un problème visible ; contre la mauvaise cible, le coût de leur spécialisation est gaspillé.",
      },
      PHYSICAL: {
        label: "Vaisseaux de guerre",
        note: "Huit rôles qui s’équilibrent par la position, la portée et la formation. Aucun bonus de classe.",
      },
    },
    frontierBand: "Recherches de pointe",
    frontierNote:
      "Les recherches utilisent la file commune de ton commandant. La Construction et le Chantier spatial continuent de fonctionner séparément.",
    isotopeName: "Spectrométrie Isotopique",
    isotopeTag: "Débloque l’extraction du Deutérium",
    isotopeRole:
      "Révèle le Deutérium présent dans les astéroïdes isotopiques et permet d’y envoyer des Prospecteurs. Les ressources rapportées rejoignent le stock de production.",
    denseName: "Cellules de Carburant Dense",
    denseTag: "Débloque la Propulsion des Vaisseaux",
    denseRole:
      "Pour la découvrir, remplis ta soute lors d’un raid en laissant du butin sur la cible. La terminer débloque la recherche Propulsion des vaisseaux.",
    graviticName: "Charges Gravitiques",
    graviticTag: "Débloque l’Annulateur",
    graviticRole:
      "Attaque un monde défendu avec Aegis actif pour découvrir cette recherche. Le bouclier doit absorber au moins {{share}} de tes dégâts. Gagner n’est pas nécessaire. Elle débloque l’Annulateur, qui inflige cinq fois son attaque aux boucliers.",
    gridName: "Réseau d’Interception",
    gridTag: "Détruit l’Étoile de la Mort",
    gridRole:
      "Une munition chargée détruit une arme stratégique dans le rayon d’interception d’un Radar de niveau 3 ou dans le champ de vision d’un Télescope. Une Antenne et un Radar 3 sont nécessaires à son installation.",
    stockpileName: "Réserve Stratégique",
    stockpileTag: "Une deuxième arme sur la rampe",
    stockpileRole:
      "Tu peux maintenir deux Étoiles de la Mort prêtes sur chaque monde. La seconde est construite après la première, pour le même coût et avec la même durée.",
    waspDoctrineName: "Doctrine du Faucon",
    lanceDoctrineName: "Doctrine Lance/Perceur",
    bulwarkDoctrineName: "Doctrine du Rempart",
    groundDoctrineName: "Doctrine de défense au sol",
    generalName: "Armement et Blindage",
    generalTag: "Améliore les vaisseaux de combat et les cargos",
    doctrineTag: "Meilleure attaque et meilleur blindage",
    doctrineRole:
      "Augmente ensemble l’attaque et la résistance des défenses au sol. Rapports de classes, capacité au sol et récupération restent inchangés.",
    yardName: "Automatisation du Chantier spatial",
    yardTag: "Construit les vaisseaux plus rapidement",
    yardRole:
      "Réduit le temps de production des vaisseaux mobiles ; n’affecte ni les défenses terrestres ni la capacité des files de production.",
    holdsName: "Soutes de Prospecteur",
    holdsTag: "Les Prospecteurs transportent davantage",
    holdsRole:
      "Augmente la quantité de minerai que chaque Prospecteur peut transporter en un voyage ; le bonus de soute de la Foreuse s’applique ensuite par-dessus.",
    cargoName: "Soutes de Vaisseau",
    cargoTag: "Chaque soute transporte davantage",
    cargoRole:
      "Augmente à la fois le butin des raids, les transferts entre mondes et les convois commerciaux.",
    synthesisName: "Synthèse du Deutérium",
    synthesisTag: "Augmente le niveau maximal de la Raffinerie",
    synthesisRole:
      "Chaque palier débloque trois niveaux supplémentaires de Raffinerie de Deutérium sur tous les mondes que tu possèdes.",
    researchNeedCore: "Améliore le Noyau de Commandement au niveau {{level}}",
    researchAct: "Rechercher",
    researchComplete: "recherchée",
    researchAt: "disponible dans {{duration}}",
    researchIsotopeFirst: "Recherche d’abord la Spectrométrie Isotopique",
    researchDenseFirst: "Recherche d’abord les Cellules de Carburant Dense",
    researchGraviticFirst: "Recherche d’abord les Charges Gravitiques",
    researchWarAt: "La phase de guerre commence dans {{duration}}",
    researchCargoInsight:
      "Remplis ta soute pendant un raid tout en laissant du butin sur la cible",
    researchShieldInsight:
      "L’Aegis doit absorber au moins {{share}} des dégâts du raid",
    warshipsBand: "Vaisseaux de combat",
    warshipsNote:
      "Ils constituent la puissance de combat de la flotte de raid. Lorsqu’ils sont en mission, ils ne peuvent pas défendre leur monde d’origine.",
    supportBand: "Soutien",
    supportNote:
      "Ils ne combattent pas. Choisis entre une capacité moins coûteuse et une durée d’exposition plus courte.",
    miningBand: "Mineurs",
    miningNote:
      "Ils se rendent sur les astéroïdes et les champs d’épaves et rapportent les ressources qu’ils peuvent transporter vers le stock de production.",
    ownedGain: "Possédés",
    hullAwayCount: "{{count}} en vol",
    hullLocationCounts: "{{home}} chez toi · {{away}} dehors",
    hullTier: "Niv. {{tier}}",
    prospectorLimit: "{{owned}} / {{max}} · limite",
  },
  grow: {
    multiplierBand: "Satellite de production",
    multiplierNote:
      "Le Soufflet augmente de 6 % la production d’alliage, de cristal et de Deutérium de ce monde et utilise un emplacement du réseau orbital commun.",
  },
  projectSheet: {
    frontier: "Recherche de pointe",
    complete: "Recherche terminée",
    cost: "Coût de la recherche",
    once: "Entre une seule fois dans la file de Recherche commune de ton commandant.",
  },
  blocked: {
    core: "Noyau niveau {{level}}",
    uplink: "Antenne en orbite",
    orbitSlot: "emplacement orbital libre",
    shipyard: "Chantier spatial niveau {{level}}",
    research: "{{research}} {{level}}",
    requirements: "Requis : {{requirements}}",
    maxed: "niveau maximal",
    queueFull:
      "Il y a déjà 3 commandes dans la file. Attends que l’une d’elles se termine ou annule-en une avant d’ajouter celle-ci.",
    queueFullShort: "File pleine",
  },
  done: {
    raised: "{{name}} est maintenant au niveau {{level}}",
    instrument: "{{name}} niveau {{level}} opérationnel",
    satellite: "{{name}} installé en orbite",
    built: "{{count}} {{name}} construits",
    researched: "{{name}} terminée",
    queued: "{{name}} niveau {{level}} ajouté à la file",
    queuedSimple: "{{name}} ajouté à la file",
    unitsQueued: "{{count}} {{name}} ajoutés à la file",
  },
  buildSheet: {
    specialRole: {
      title: 'Rôle spécial',
      nullifierEffect: 'Aegis actif · {{multiplier}} dégâts',
      nullifierLimit: 'Les dégâts supplémentaires touchent uniquement le bouclier, jamais les vaisseaux ou les canons au sol. Sans bouclier, il utilise son attaque normale.',
      collectorEffect: 'Jusqu’à {{amount}} ressources par vaisseau survivant',
      collectorUse: 'Ajoute-le à une flotte d’attaque avec des vaisseaux de combat. Il récupère les débris de cette bataille et ramène les ressources.',
      collectorLimit: 'Il n’augmente pas la capacité de butin et ne récupère rien en défense. Tu ne peux pas l’envoyer vers des astéroïdes ou des champs de débris.',
    },
    eyebrowGround: "Défense au sol · ne part jamais",
    eyebrowMobile: "Coque mobile",
    howMany: "Combien",
    fewer: "Réduire {{name}}",
    more: "Ajouter {{name}}",
    quantity: "Nombre de {{name}}",
    max: "Maximum de {{name}}",
    maxShort: "Maximum",
    /* Permet de revenir du maximum à zéro en une seule pression. */
    reset: "Remettre le nombre de {{name}} à zéro",
    resetShort: "Réinitialiser",
    build: "En construire {{count}}",
    capped:
      "Tu en possèdes déjà {{count}}, c’est la limite. Les unités en mission comptent aussi, tu ne peux donc pas en construire davantage.",
    heldOfMax:
      "Tu en possèdes {{owned}} sur un maximum de {{max}}. Les unités en mission comptent également.",
    defenceAfter:
      "Une fois terminé, {{count}} unités seront présentes sur ce monde",
    maxOf: 'Max · {{value}}',
    byPurse: 'limite des ressources',
    byHangar: 'limite du hangar',
    byGround: 'limite au sol',
    byBerth: 'limite des postes',
    cycle: 'Cycle des classes',
    yardFill: 'File du chantier {{used}}/{{total}}',
    standing: '{{value}} en place',
  },
} as const;
export const itemSheet = {
  coreTierGuide: "Niveaux du Noyau et paliers planétaires",
  coreTierCurrent: "Noyau N{{level}} → Palier {{tier}}",
  coreTierRule: "Votre planète gagne un palier tous les trois niveaux du Noyau. La ligne surlignée indique votre palier actuel.",
  coreTierLevel: "Niveau du Noyau",
  coreTierPlanet: "Palier planétaire",
  coreTierRange: "N{{from}}–N{{to}}",
  eyebrowNotInOrbit: "Pas en orbite",
  eyebrowInOrbit: "En orbite",
  eyebrowNotInstalled: "Non installé",
  eyebrowLevel: "Niveau {{level}}",
  actPutInOrbit: "Placer en orbite",
  actAlreadyInOrbit: "Déjà en orbite",
  actInstall: "Installer",
  actRaise: "Passer au niveau {{level}}",
  lockedNote: "Verrouillé. Requis : {{reason}}.",
  howItWorks: "Comment ça marche",
  ladderHeading: "Ce que chaque niveau apporte",
  rungLevel: "Niv.{{level}}",
  nextLook: "Nouvel aspect au niveau {{level}}",
  queueFill: "File de construction {{used}}/{{total}}",
  affordIn: "Assez dans {{duration}}",
  short: "Ressources insuffisantes",
  orbitalDoesHeading: "Ce qu’il apporte",
  orbitalOnce: "Acheté une fois ; jamais amélioré",
  orbitalFree: "{{free}} emplacements libres sur {{total}}",
  slotHeading: "Emplacement orbital",
  slotAfter_one: "Il prend l’emplacement en pointillé ; {{count}} reste libre.",
  slotAfter_other: "Il prend l’emplacement en pointillé ; {{count}} restent libres.",
  nextSlotCore: "Le Noyau de commande {{level}} en ouvre un autre.",
  orbitalNoSlot: "Aucun emplacement libre. Le Noyau de commande {{level}} ouvre le suivant",
  orbitalNoSlotMax: "Aucun emplacement libre. Tous ceux qu’ouvre le Noyau de commande sont pris",
} as const;
export const upgradeRow = {
  about: "Qu’est-ce que {{name}} ?",
  nextTierAlt: "{{name}} au palier suivant",
  becomes: "devient",
  /** Fin de l’échelle ; un palier ne prend son sens que par rapport à l’ensemble. */
  ceiling: "· plafond {{value}}",
  affordableIn: "À ce rythme, tu pourras l’acheter dans <0>{{duration}}</0>",
  /** Durée du travail lui-même — l’horloge de l’objet, pas celle du portefeuille. */
  takes: "{{duration}}",
  takesLabel: "Construction : {{duration}}",
  instant: "Immédiat · ≤5 min",
  instantLabel: "Immédiat : les améliorations de 5 minutes ou moins ne prennent pas de temps",
  ladder: "Niveau {{level}} / {{max}}",
  level: "Niveau {{level}}",
} as const;
export const action = {
  verbRaise: "Améliorer",
  verbBuild: "Construire",
  verbInstall: "Installer",
  verbClaim: "Récupérer",
  verbSend: "Envoyer",
  short: "Manque",
  shortfallAlloy: "{{amount}} alliage",
  shortfallCrystal: "{{amount}} cristal",
  shortfallDeuterium: "{{amount}} Deutérium",
  shortfallJoin: " et ",
  shortfallLabel: "Manque : {{parts}} requis",
  statAttack: "Attaque",
  statHull: "Résistance",
  statSpeed: "Vitesse",
  statSpeedFixed: "fixe",
  statCargo: "Soute",
  statCargoNone: "—",
  statSalvage: "Ferraille",
  statRoom: "Volume",
  statFuel: "Carburant",
  statFuelPer: "Carburant pour 1 000 de distance",
  statFuelNone: "—",
} as const;
export const planetHero = {
  capital: "Planète capitale",
  colony: "Planète coloniale",
  /**
   * LE PALIER DU MONDE LUI-MÊME, SOUS SON PORTRAIT. Rapport au propriétaire.
   *
   * Le palier est le nombre utilisé pour classer toute la galaxie : le disque
   * dimensionne le monde à partir de lui, chaque fichier le mentionne et, depuis
   * D168, il détermine aussi qui peut combattre qui. Il était visible partout,
   * sauf sur les propres mondes du joueur.
   */
  tier: "palier {{tier}}",
  firepower: "Puissance de feu",
  perHourSuffix: "/h",
  /** E5: the orbit line under the world — "Orbit 1/2 · +1 at Core L15". */
  orbit: "Orbite",
  disrupted: "Raid subi, production interrompue · {{countdown}}",
  defence: "Défense",
  defenceNone: "Aucune",
  defenceShips_one: "{{count}} vaisseau",
  defenceShips_other: "{{count}} vaisseaux",
  defenceGuns_one: "{{count}} canon",
  defenceGuns_other: "{{count}} canons",
  defenceUnarmed_one: "dont {{count}} cargo sans armes",
  defenceUnarmed_other: "dont {{count}} cargos sans armes",
  defenceDocked_one: "{{count}} à la Station de réparation · ne défend pas",
  defenceDocked_other: "{{count}} à la Station de réparation · ne défendent pas",
  fleetAway: "{{count}} en vol",
  shield: "Bouclier",
  shieldNone: "Aucun",
  shieldNoAegis: "aucun Aegis",
  shieldOffline: "Hors service",
  shieldCoreOffline: "Centre de commandement défaillant · Aegis hors ligne",
  defenceCoreOffline:
    "Canons terrestres hors ligne · centre de commandement défaillant",
  shieldValue: "{{current}} / {{max}}",
  shieldMeter: "Charge du bouclier Aegis",
  shieldRegen: "+{{amount}}/h · avant les unités",
  vaultSafe: "Protégé dans le Dépôt",
  storeLabel: "Dépôt",
  storeRule: "Un Dépôt plus haut allonge les barres ; un raid ne prend pas la zone au bouclier.",
  alloyStore: "{{held}} / {{cap}} alliage, dont {{safe}} protégés",
  crystalStore: "{{held}} / {{cap}} cristal, dont {{safe}} protégés",
  deuteriumStore: "{{held}} / {{cap}} Deutérium, dont {{safe}} protégés",
  alloySafe: "{{amount}} alliage protégés",
  crystalSafe: "{{amount}} cristal protégés",
  deuteriumSafe: "{{amount}} Deutérium protégés",
  atRisk: "À risque",
  atRiskValue: "{{amount}} exposés",
  /** E5 production row: how full the store is, and the part the Vault keeps from a raid. */
  storeShare: "stock {{pct}}\u00a0%",
  safeShare: "à l’abri {{pct}}\u00a0%",
  storeFull: "stock plein",
} as const;
export const launch = {
  /** When the world is covered again, under the exposure: the mock's "Dönüş 23:06". */
  fuel: "Carburant",
  eyebrow: "Attaque",
  /** Engagement fondé sur un relevé. L’ancienneté de la cible est indiquée ici. D151. */
  lastSeen: "dernière observation il y a {{age}}",
  /**
   * L’équipage et l’orbite restent à jour même après la mémorisation d’une
   * découverte au télescope. L’urgence vient du temps qu’il lui reste.
   */
  goneIn: "départ dans {{duration}}",
  back: "Retour",
  launching: "Décollage",
  commit: "Envoyer — aucun rappel possible",
  /** A raid on a world, which may be turned once while it flies (K8); a pirate raid keeps `commit`. */
  commitWorld: "Envoyer",
  /** B14: the held commit, and the price line under the ships (K8: a world raid turns). */
  holdWorld_one: "Lancer {{count}} vaisseau",
  holdWorld_other: "Lancer {{count}} vaisseaux",
  holdPirate_one: "Lancer {{count}} vaisseau",
  holdPirate_other: "Lancer {{count}} vaisseaux",
  recallNote:
    "Rappelable une fois en vol — le retour dure autant que le trajet déjà effectué. Le carburant n'est pas remboursé.",
  chooseFleet: "Choisis ta flotte",
  send: "Envoyer {{count}} vaisseaux",
  launched:
    "Flotte envoyée. Retour estimé : {{duration}}. {{count}} unités restent pour défendre ta planète.",
  whileAway: "Pendant l’absence de cette flotte",
  defending: "{{count}} unités défendent le monde",
  nothingSent: "Tu n’as encore sélectionné aucun vaisseau",
  exposedFor: "Absence estimée de la flotte : {{duration}}",
  oneWayUnknown: "—",
  pace: "Vitesse de vol",
  paceHint: "Une flotte ralentie arrive plus tard et revient à la même vitesse. Une vitesse plus lente réduit le coût du carburant. Chaque trajet ralenti doit durer au maximum 12 heures.",
  paceFull: "Pleine",
  paceFuelValue: "{{amount}} deutérium",
  paceSaved: "{{amount}} de deutérium économisé",
  paceDelay: "{{duration}} plus tard",
  paceExtra: "{{amount}} deutérium de plus",
  paceSooner: "{{duration}} plus tôt",
  paceRounding: "L’arrondi du carburant empêche toute économie pour cette flotte.",
  paceReset: "Cette flotte vole à vitesse maximale, car la vitesse choisie dépasse la limite de durée du trajet.",
  /* Raisons pour lesquelles cet engagement peut être refusé ; chacune apparaît sur le bouton. */
  noBay: "Aucune baie de vol libre",
  noFuel: "Pas assez de Deutérium",
  tooLate: "La cible sera partie avant ton arrivée",
  /** Aucun vaisseau stationné ici ne peut la rattraper. */
  unreachable: "Aucun vaisseau d’ici ne peut l’atteindre",
  /** Certains pourraient l’atteindre — mais pas le plus lent de la sélection actuelle. */
  tooSlow: "Laisse les vaisseaux lents derrière",
  /** Un raid contre un monde doit pouvoir tirer. Le serveur le refuse également. */
  noEscort: "Ajoute un vaisseau de combat",
  shipyardRevolt: "Mutinerie en cours",
  cargo: "Soute",
  salvage:
    "Si tes Ferrailleurs survivent, ils récupéreront jusqu’à {{amount}} dans les débris",
  atHome: "{{count}} chez toi",
  away: "{{fleet}} sont actuellement en vol. Tu ne peux envoyer depuis ici que les vaisseaux présents sur ce monde.",
  awaySeparator: " · ",
  awayHull: "{{count}} {{name}}",
  fewer: "Réduire {{name}}",
  more: "Ajouter {{name}}",
  quantity: "Nombre de {{name}}",
  max: "Maximum de {{name}}",
  maxShort: "Maximum",
  noShips:
    "Aucun vaisseau n’est présent. Construis-en au Chantier spatial ou attends le retour de ceux qui sont en mission.",
  warning:
    "Cette flotte ne défendra pas ta planète avant son retour. {{count}} unités restent sur place.",
  shieldWarning:
    "Ce raid fera tomber ton bouclier de départ. Une fois la protection levée, les autres commandants pourront eux aussi t’attaquer.",
  recoveryShieldWarning:
    "Ce raid mettra fin à ton bouclier de récupération et au bonus de production de +50 %. Une fois la protection levée, les autres commandants pourront eux aussi t’attaquer.",
  radiationLethal_one: "La radiation sur cette route détruit {{count}} vaisseau avant l’arrivée. Maintenir l’envoie quand même.",
  radiationLethal_other: "La radiation sur cette route détruit {{count}} vaisseaux avant l’arrivée. Maintenir les envoie quand même.",
  radiationHpOutbound: "Radiation à l’aller : {{hp}} HP par vaisseau.",
  radiationHpReturn: "Les vaisseaux revenant subissent encore {{hp}} HP.",
  radiationHpHome: "Revient à la base.",
  radiationHpStays: "Reste à destination.",
  radiationHpDose: "Radiation en vol : {{hp}} HP par vaisseau.",
  radiationHpHealth: "{{count}}× {{hull}} · {{health}}% HP · {{hp}} / {{max}} HP",
  radiationHpDock: "Les vaisseaux survivants conservent leurs dégâts. Transfère-les toi-même à l’atelier pour une réparation payante.",
  radiationHpFree: "Les vaisseaux survivants conservent leurs dégâts. Transfère-les toi-même à l’atelier pour une réparation payante.",
  radiationHpCombat: "Le combat peut ajouter des dégâts.",
  radiationDock: "La route traverse une radiation : chaque vaisseau perd environ {{pct}}% de sa coque. Les dégâts restent jusqu’à une réparation payante.",
  radiationPatched: "La route traverse une radiation : chaque vaisseau perd environ {{pct}}% de sa coque. Les dégâts restent jusqu’à une réparation payante.",
  fleetsave:
    "Les vaisseaux en vol ne peuvent pas être pillés. Ta planète, elle, peut l’être.",
  range: "distance {{d}}",
  arrive: "Arrivée",
  homeLabel: "Retour",
  exposedShort: "flotte absente : {{duration}}",
  lootSub: "butin ~{{band}}",
  bay: "Rampe",
  bayThis: "celui-ci en prend 1",
  bayNone: "aucune libre",
  stays: "Reste au monde",
  staysUnits_one: "{{count}} unité",
  staysUnits_other: "{{count}} unités",
  staysPower: "valeur des unités armées {{value}}",
  cargoEach: "{{amount}} de soute chacun",
  cargoAdds: "+{{amount}} de soute",
  paceBrief: "moins de carburant · trajet ralenti ≤12 h",
  priceRules: "Règles du vol",
  awayFor: "{{world}} · {{duration}} sans cette flotte",
  awayOpen: "{{world}} · sans cette flotte jusqu’à son retour",
  pirateRecall: "Tu peux rappeler ce raid une fois avant l’engagement.",
  shieldShort: "Ton bouclier de départ prend fin",
  recoveryShieldShort: "Ton bouclier de récupération et le +50 % de production prennent fin",
  escort: "Le vaisseau du commandant escorte la flotte",
  escortLabel: "Vaisseau du commandant",
  escortBonusAkinci: "dégâts +{{pct}} %",
  escortBonusMuhafiz: "coque et boucliers +{{pct}} %",
  escortBonusKilavuz: "trajet −{{time}} % · carburant −{{fuel}} %",
  escortRule: "Il ne tire jamais et n’est jamais touché. Si la bataille est perdue, il part {{minutes}} min en réparation.",
  escortRuleDefence: "Il ne tire jamais et n’est jamais touché. Seule une défaite décisive de la ligne l’envoie en réparation {{minutes}} min.",
  escortGain: "Rapporte {{min}}–{{max}} XP de vaisseau selon l’ampleur de la bataille, {{idle}} sans combat. Chaque retour impose {{service}} min d’entretien.",
  escortMonument: "Si le monument tombe, la flotte le tient et le vaisseau rentre seul.",
  escortRepair: "En réparation · {{clock}}",
  escortService: "En maintenance · {{clock}}",
  escortYarik: "En vol dans le Yarık",
  escortAway: "Escorte une autre flotte",
} as const;
export const transfer = {
  fuel: "carburant de vol",
  cooldown: "Déchargement — {{duration}} restantes",
  homewardFuel: "Demi-tarif — entre vos propres mondes. Une attaque paie plein.",
  cargoFuelAdjusted: "Carburant réservé. La cargaison de deutérium passe de {{before}} à {{after}}.",
  /** Under the pace rungs: what a slower TRANSFER buys — time in the air. */
  paceHint: "Les vaisseaux en vol ne peuvent pas être pillés. Une flotte ralentie arrive plus tard et revient à la même vitesse. Une vitesse plus lente réduit le coût du carburant. Chaque trajet ralenti doit durer au maximum 12 heures.",
  fuelShort: "{{short}} manquants",
  eyebrow: "Transfert interplanétaire",
  returnEta: "Retour au départ dans {{duration}} · {{time}}",
  eta: "Arrivée",
  capacity: "Cargaison",
  fleet: "Vaisseaux",
  homeDefence:
    "{{ships}} vaisseaux resteront sur le monde de départ · {{power}} de puissance de feu",
  afterDelivery: "Après la livraison",
  cargoShips: "Cargos",
  otherShips: "Autres vaisseaux",
  stay: "Rester sur place",
  return: "Revenir",
  returnHint: "Les vaisseaux de retour déchargent d’abord. Le carburant du retour est payé maintenant.",
  cargo: "Ressources",
  alloy: "Alliage",
  crystal: "Cristal",
  deuterium: "Deutérium",
  commit: "Transférer",
  /** B14: what stops a transfer, on the held commit rather than a grey button. */
  noRoom: "Plus de place dans le Hangar de destination",
  overLoad: "Plus que la soute ne peut porter",
  sending: "Départ en cours",
  launched: "Transfert lancé · {{duration}}",
  /** The recall rule and the two limits on what moves. Faz 2A.4 made "one way" false. */
  recallOnce: "Rappelable une fois en vol.",
  rules: "Rappelable une fois en vol. Les défenses terrestres ne bougent pas ; tout vaisseau doté d’une soute peut transporter des ressources.",
  hullNone: "Aucun sur ce monde",
  holdReady: "Les vaisseaux choisis transportent les ressources. Soute : {{capacity}}.",
  destinationLabel: "Hangar de destination",
  holdNeedsLoad: "Choisis ci-dessus un vaisseau doté d’une soute.",
  holdNoCarrier: "Ce monde ne possède aucun vaisseau doté d’une soute.",
  /** Sous-titre de la barre d’espace de la cible ; les valeurs sont dessinées par la barre elle-même. */
  /** Équivalent lecteur d’écran des marqueurs indiquant le nombre de vaisseaux. */
  hullPacked: "{{packed}} {{name}} chargés sur {{held}} disponibles",
  /** Sous-titre de la barre située sous le curseur de cargaison : ce qui part avec ce transfert. */
  cargoSending: "Tu envoies",
} as const;
export const capacity = {
  fit: "peuvent encore tenir",
  full: "PLEIN",
  /* Les deux extrémités de la barre d’une carte de capacité. */
  used: "occupé",
  free: "libre",
  reading: "{{used}} utilisés sur {{total}} de capacité",
} as const;
/**
 * PANNES DE COLONIE. Ton : dire ce qui se passe, sans déclencher d’alarme.
 *
 * Chaque phrase nomme quelque chose qui S’EST ARRÊTÉ et explique ce que cela bloque ;
 * aucune ne parle d’« alerte » ou de situation « critique ». Gérer trois mondes implique
 * naturellement ce genre de problème. Un texte alarmiste apprendrait soit au joueur
 * à l’ignorer, soit à considérer quatre petites pannes comme une catastrophe.
 */
export const faults = {
  protection: {
    paused: "Protection contre les pannes en pause · {{time}} restantes",
    active: "Aucune nouvelle panne pendant {{time}}",
    rule: "Lance une amélioration de bâtiment pour renouveler la protection de cette colonie pendant 12 heures.",
    existing: "Les pannes existantes nécessitent des réparations. Les dégâts de combat et les pertes de loyauté restent applicables.",
  },
  title: "Pannes",
  mark: "Panne active",
  launchBlock: {
    SILENT_SPACE: "Fermé dans l’Espace Silencieux — reviens pour l’utiliser",
    SHIPYARD_REVOLT: "Mutinerie au Chantier spatial",
    PROSPECTOR_FAULT: "Centre des Prospecteurs en panne",
  },
  strip: {
    title: "Réparation",
    capacity: "{{count}} équipes",
    lane: "Équipe {{slot}}",
  },
  tab: "Pannes actives",
  name: {
    REFINERY_OUTAGE: "Panne d’alliage",
    EXTRACTOR_OUTAGE: "Panne de cristal",
    PLANT_OUTAGE: "Panne de deutérium",
    VAULT_LEAK: "Fuite du Magasin",
    CORE_OUTAGE: "Panne du noyau",
    TELESCOPE_FAULT: "Panne du Télescope",
    SHIPYARD_REVOLT: "Mutinerie au chantier",
    PROSPECTOR_FAULT: "Panne des prospecteurs",
  },
  stopped: {
    REFINERY_OUTAGE:
      "La Raffinerie d’alliages est arrêtée. Cette planète ne produit plus d’alliage.",
    EXTRACTOR_OUTAGE:
      "L’Extracteur de cristaux est arrêté. Cette planète ne produit plus de cristal.",
    PLANT_OUTAGE:
      "La Raffinerie de deutérium est arrêtée. Cette planète ne produit plus de deutérium.",
    VAULT_LEAK:
      "Les ressources perdues forment un champ de débris en orbite. Les commandants dont le Télescope atteint cette planète peuvent le voir et le récupérer.",
    CORE_OUTAGE:
      "Le Noyau de commande est arrêté. Aegis et les défenses au sol sont désactivés. Les vaisseaux présents défendent toujours la planète.",
    TELESCOPE_FAULT:
      "Le Télescope est arrêté. La visibilité de cette planète est limitée au rayon de base jusqu’à la réparation.",
    SHIPYARD_REVOLT:
      "Aucune nouvelle mission ne peut partir de cette planète. Les vaisseaux déjà en vol peuvent toujours revenir.",
    PROSPECTOR_FAULT:
      "Aucun Prospecteur ne peut partir de cette planète. Les Prospecteurs déjà en mission peuvent toujours être rappelés.",
  },
  toll: {
    title: "Ce que cette panne te coûte",
    rate: "{{amount}}/h",
    what: {
      REFINERY_OUTAGE: "alliage non produit",
      EXTRACTOR_OUTAGE: "cristal non produit",
      PLANT_OUTAGE: "deutérium non produit",
      VAULT_LEAK: "fuit en orbite",
    },
  },
  loyalty: {
    title: "Loyauté de ce monde",
    battleLoss: "Défaite légère −15 · défaite lourde −30 · Étoile de la Mort −{{strike}}",
    why_one: "Baisse à cause de {{count}} panne. À zéro, tu perds la colonie et la flotte qui s’y trouve.",
    why_other: "Baisse à cause de {{count}} pannes. À zéro, tu perds la colonie et la flotte qui s’y trouve.",
    stake: "À zéro, la colonie fait sécession : la flotte qui s’y trouve et les vaisseaux en réparation partent avec. Les flottes en vol atterrissent sur ta capitale.",
    bar: "{{value}} %",
    left: "{{time}} restantes",
  },
  price: {
    title: "Réparation",
    range: "{{min}}–{{max}} min",
    drawn: "La durée exacte est fixée au début de la réparation.",
  },
  repair: "Réparer",
  crewOn: "Une équipe s’en occupe",
  noCancel: "Une réparation commencée ne peut pas être annulée.",
  lanesFull: "Tes {{count}} équipes sont toutes mobilisées",
  short: "Pas assez en réserve",
  crewsFree: "{{free}}/{{count}} équipes libres",
  started: "La réparation a commencé.",
  failed: "Impossible de démarrer.",
} as const;
