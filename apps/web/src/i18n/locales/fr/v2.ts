/** Composants Gözlemevi v2 — les textes des nouveaux composants (docs/ui-v2/gozlemevi.md). */

/** B9 : maintenir pour envoyer. */
export const hold = {
  hint: 'Maintenez appuyé, ou appuyez deux fois sur Entrée pour confirmer',
  confirm: '{{label}} · sûr ?',
  /** Shown on the face after a release that came too soon. */
  release: 'Maintenir pour confirmer',
  verb: 'Maintenir',
};

/** B12 : une file de production en anneaux. */
export const lane = {
  /** Une place vide dans la file. */
  free: '+ Place libre',
  paused: 'Pause',
};

/** B1 : une jauge de ressource dans la barre du haut. */
export const meter = {
  /** Read by a screen reader: the stock against the store. */
  reading: '{{resource}} : {{value}} sur {{cap}}',
  /** The same, when the store is full. */
  full: '{{resource}} : {{value}} sur {{cap}}, entrepôt plein',
  need: '{{resource}} : {{have}} sur {{need}}, il manque {{short}}',
  short: '{{amount}} manquants',
};

/** B5 : la règle des forces. */
export const ruler = {
  /** In place of the defence strip when nothing was ever measured. */
  unknown: 'Aucune sonde : leur défense est inconnue',
  /** The button that closes that gap. */
  probe: 'Envoyer une sonde',
};

/** La feuille v2 : sa poignée. */
export const handle = {
  /** Opens the sheet one height further. */
  expand: 'Agrandir',
  /** At the top: settles it one height lower. */
  collapse: 'Réduire',
};

/** B4 : le dock, cinq onglets dans un ordre fixe. */
export const dock = {
  /** The navigation landmark, for a screen reader. */
  label: 'Navigation principale',
  galaxy: 'Galaxie',
  base: 'Base',
  fleet: 'Flotte',
  intel: 'Renseignement',
  clan: 'Clan',
  /** The count on Galaxy: signals near the base whose card has not been opened. */
  signals: 'Signal en attente : {{count}}',
  /** The dot on Base, read aloud. */
  baseWaiting: 'Quelque chose à réparer',
  /** The count on Base: attacks not yet seen in the battle log. */
  raided: 'Nouvelles attaques sur ta base : {{count}}',
  /** A tab that has just opened, until it is first pressed. */
  fresh: 'Nouveau',
  /** A tab the ship has not opened yet, read aloud. */
  locked: 'Verrouillé',
  /** Beside the Fleet ring: your own craft in the air. */
  airborne: 'En vol : {{count}}',
  /** The count on Intel: reports you have not seen. */
  reports: 'Nouveaux rapports : {{count}}',
  /** The count on Clan. */
  attention: 'En attente de toi : {{count}}',
};

/** B2 : la ligne Maintenant, le minuteur qui compte le plus. */
export const now = {
  /** The line, for a screen reader. */
  label: 'Minuteur le plus urgent',
  /** The sheet one tap under it: every timer. */
  sheet: 'Minuteurs',
  /** Under the sheet's name: the order the timers are listed in (G1-c). */
  order: 'Les ennemis d’abord, puis le plus proche',
  work: 'Travaux bientôt finis',
  research: 'Recherche bientôt finie',
  /** An order behind the head of its lane: no clock yet (2026-10-06). */
  queued: "Commence quand le précédent se termine",
  event: 'Événement bientôt fini',
  shield: 'Ton bouclier tombe',
  shieldDetail: 'Ensuite, les raids peuvent t’atteindre',
  silentSpace: "Départ vers l’Espace Silencieux",
  silentSpaceDetail: "Lance construction, recherche, production ou attaque",
  /** F0.9: a planned maintenance window, a day ahead and under way. */
  maintenance: "Maintenance {{from}}–{{to}}",
  maintenanceDetail: "Aucune attaque ne peut arriver pendant ce temps",
  maintenanceOn: "Maintenance en cours",
  maintenanceOnDetail: "Le jeu rouvre tout seul",
  /** The clock time beside a countdown in the sheet. */
  at: 'à {{time}}',
};

/** K1 : la feuille de la cloche, trois onglets. */
export const bell = {
  /** The sheet's name: all three tabs answer it. */
  title: 'Ce qui s’est passé',
  /** The tab list, for a screen reader. */
  label: 'Signaux, chronique et discussion',
  signals: 'Signaux',
  chronicle: 'Chronique',
  chat: 'Discussion',
  /** The dot on Chat, read aloud. */
  chatUnread: '{{count}} non lus',
};

/** B1 : la barre du haut. */
export const topBar = {
  /** The shield's time on the commander chip: whole hours, rounded down. */
  hours: '{{h}}h',
};

/** La puce Vue : calques, guide des événements et légende de la galaxie. */
export const view = {
  /** H1 (2026-11-16): the round keys under the finds on the galaxy's right. */
  tools: 'Outils de la galaxie',
  chip: 'Vue',
  title: 'Vue',
  layers: 'Calques',
  telescope: 'Portée du télescope',
  telescopeDetail: 'Où tes mondes voient l’état des flottes',
  radar: 'Portée du radar',
  radarDetail: "Affiche seulement la zone. Ton radar marche même si c’est désactivé.",
  buildRadar: "Construire une station radar",
  buildRadarDetail: "Vois les flottes qui te visent et leur heure d’arrivée",
  events: 'Guide des événements galactiques',
  /** The round button under the View chip: the disc's old Home mark. */
  home: 'Aller à ton monde',
  youAreHere: 'Tu es ici',
};

/** B3 : l’emplacement de contexte, une carte à la fois. */
export const slot = {
  incoming: 'Attaque en approche',
  prepare: 'Préparer la défense',
  look: 'Regarder',
  event: 'Événement galactique',
  show: 'Montrer',
  lands: 'arrive dans {{time}}',
  ends: 'finit dans {{time}}',
  pill: 'Attaques en approche : {{count}}',
  dismiss: 'Fermer',
};

/** E4: the Fleet page — in flight, at home, the Hangar. */
export const fleetPage = {
  views: "Vues de la flotte",
  air: "En vol",
  home: "À quai",
  bays: "Baies de vol",
  hangar: "Hangar",
  pace: "vitesse {{pct}} %",
  recall: "Rappeler",
  recallHome: "Retour dans {{time}}",
  recalling: "Demi-tour…",
  emptyAir: "Rien en vol. Touche un monde, un astéroïde ou un pirate dans la galaxie pour envoyer des vaisseaux.",
  emptyAirBase: "Rien en vol. Touche un monde ou un astéroïde dans la galaxie pour envoyer des vaisseaux.",
  focusWorld: "Afficher {{world}} dans la galaxie",
  shipsHome_one: "{{count}} vaisseau à quai",
  shipsHome_other: "{{count}} vaisseaux à quai",
  away: "{{count}} en route",
  noShips: "Aucun vaisseau à quai",
  capital: "Capitale",
  colony: "Colonie",
  roomFact: "Un hangar plein arrête le chantier.",
  roomRule: "Place pour chaque vaisseau d'un monde — à quai, en route et au chantier. Un Hangar plein arrête le chantier et les transferts entrants ; une flotte rappelée trouve toujours sa place.",
  ground: "Défense au sol",
  ceiling: "jusqu'à {{shown}} avec ce Noyau",
  full: "Plein",
};

/** The battle report scene (B15), the mock's "KISMİ ZAFER" page. */
export const reportScene = {
  damageTitle: "Sortis endommagés",
  damageLot: "{{name}} ×{{count}} · {{pct}} % de dégâts",
  toDock: "Transfert manuel à l’atelier",
  patched: "Dégâts conservés",
  landing: "Les vaisseaux survivants rentrent au hangar avec leurs dégâts. Transfère-les toi-même à l’atelier.",
  eyebrow: "Rapport de combat · {{planet}}",
  rounds_one: "{{count}} tour",
  rounds_other: "{{count}} tours",
  you: "Toi",
  /** C16a: who stood on a neutral world, as the scene names a side. */
  neutralSide: "Garnison neutre",
  destroyed: "{{count}} détruits",
  hidden: "Ce qui leur reste et le reste du terrain restent cachés ; un rapport ne dit que ce que tu as détruit.",
  whyDecisive: "D’où viennent les pertes",
  verdictDecisive: "Il ne restait ni défenseur ni bouclier : tout le butin était ouvert.",
  verdictPartial: "Au moins {{share}} % de la valeur de la défense a quitté le combat, mais la défense tenait encore : une partie du butin s’est ouverte.",
  verdictRepelled: "Moins de {{share}} % de la valeur de la défense a quitté le combat : pas de butin.",
  whyPartial: "Pourquoi partielle ?",
  whyRepelled: "Pourquoi repoussé ?",
  why: "La plupart de tes pertes étaient des {{lost}} : {{by}} est fort contre eux, et {{bring}} est fort contre {{by}}.",
  balance: "Bilan",
  balanceLoot: "butin {{amount}}",
  balanceFuel: "carburant −{{amount}}",
  balanceLost: "pertes {{list}}",
  balanceNone: "aucune perte",
  cargoFull: "soute pleine",
  intel: "La défense de {{planet}} est dans son dossier depuis {{time}}",
  loyalty: "loyauté de la colonie −{{amount}}",
  watch: "Revoir",
  share: "Au clan",
  shareLine: "{{word}} à {{planet}} · butin {{loot}} · pertes {{lost}}",
  again: "Attaquer à nouveau",
} as const;

/** K6: the switch at the top of the Base — this world, or the commander's research. */
export const baseSwitch = {
  label: 'Base',
  world: 'Planète',
  research: 'Recherche',
  ship: 'Vaisseau',
} as const;

/** E8 · K9: the research constellation. */
export const researchMap = {
  label: 'Carte de recherche',
  /** The strategic three while their release switch is off: the server refuses them. */
  /** A prerequisite already held, said on the card. */
  needs: 'Requiert {{name}}',
  /** The next rung of a ladder that opens a hull, and the one rung of a permission. */
  opensAt: 'Le niveau {{level}} ouvre',
  opens: 'Ouvre',
} as const;

export const roomBar = {
  hangar: 'Place au hangar',
  ground: 'Place au sol',
  home: 'au port {{value}}',
  away: 'en vol {{value}}',
  queued: 'en file {{value}}',
  incoming: 'cette commande {{value}}',
  free: 'libre {{value}}',
  reading: '{{label}} : {{used}} sur {{total}} occupés',
  returnFits: 'Une flotte qui rentre a toujours sa place : les vaisseaux en vol gardent la leur.',
  gunsStay: 'Les canons ne quittent jamais le monde.',
  nextCore: 'Le Noyau de commande {{level}} la porte de {{from}} → {{to}}.',
};

export const away = {
  eyebrow: 'Absent {{duration}}',
  title: 'Pendant ton absence',
  all: 'Tout ({{count}})',
  done: 'Retour à la galaxie',
  taken: '{{loot}} pris · {{lost}} unités perdues',
  held: '{{lost}} unités perdues en tenant la ligne',
  looted: '+{{loot}} pillés · {{lost}} vaisseaux perdus',
  scan_one: 'Un scan t’a trouvé',
  scan_other: '{{count}} scans t’ont trouvé',
  scanDetail: 'Quelqu’un se fait une image de toi.',
  convoySecured: 'Butin du convoi sécurisé',
  convoyDelivered: 'Butin du convoi livré',
  convoyDetail_one: '+{{resources}} ressources · {{count}} vaisseau pris',
  convoyDetail_other: '+{{resources}} ressources · {{count}} vaisseaux pris',
  accrued: '+{{alloy}} alliage · +{{crystal}} cristal',
  accruedDetail: 'Produit pendant ton absence',
  door: {
    report: 'Ouvrir le rapport',
    intel: 'Ouvrir le radar',
    base: 'Aller à la base',
    orbit: 'Installer',
    signals: 'Ouvrir les signaux',
    dossier: 'Ouvrir le dossier',
    repair: 'Réparer',
  },
  sighting: 'La flotte de {{planet}} est sortie',
  sightingBack: 'Retour ~{{time}} · vue par ton télescope',
  sightingSeen: 'Vue par ton télescope',
  careLoyalty: 'Loyauté {{loyalty}} %',
  careFaults_one: '{{count}} panne en cours',
  careFaults_other: '{{count}} pannes en cours',
};

export const outline = {
  label: 'Aperçu',
  worlds: 'Mondes',
  air: 'En vol',
  airEmpty: 'Rien en vol — lance depuis la carte d’un monde.',
  queues: 'Files',
  research: 'Recherche',
  idle_one: 'Inactive · {{count}} place libre',
  idle_other: 'Inactive · {{count}} places libres',
  filled: '{{count}} sur {{total}}',
  threat_one: '{{count}} attaque en approche',
  threat_other: '{{count}} attaques en approche',
};

/** The Repair Station (Kalıcı gemi hasarı, `plan.md` F4/F6). */
export const repairStation = {
  maintenance: {
    hangar: "Hangar",
    workshop: "Atelier",
    repair: "Réparation",
    scrap: "Démantèlement",
    order: "Ordre de travail",
    healthy: "Coque intacte",
    ready: "Apte au combat",
    critical: "Inapte au combat",
    healthExact: "{{pct}}% de PV",
    healthAbove: "Plus de {{pct}}% de PV",
    healthBelow: "Moins de {{pct}}% de PV",
    quantity: "{{name}} · {{health}} · quantité",
    increase: "Augmenter {{name}}",
    decrease: "Réduire {{name}}",
    selectAll: "Sélectionner tous les {{name}}",
    all: "Tout",
    available: "{{count}} disponibles",
    reserved: "Réservés pour réparation",
    move: "Envoyer à l’atelier",
    return: "Renvoyer au hangar",
    back: "Retour",
    scrapSelected_one: "Démanteler {{count}} vaisseau",
    scrapSelected_other: "Démanteler {{count}} vaisseaux",
    moved: "Vaisseaux envoyés à l’atelier.",
    returned: "Vaisseaux renvoyés au hangar.",
    scrapped: "Vaisseaux démantelés.",
    select: "Choisir des vaisseaux",
    stale: "La santé des vaisseaux a changé. Efface la sélection puis choisis à nouveau.",
    clear: "Effacer la sélection",
    rule: "Les dégâts persistent jusqu’à une réparation payante. À 5% de PV ou moins, un vaisseau ne peut pas combattre.",
    dockRule: "Le transfert est gratuit. Les vaisseaux à l’atelier ne peuvent ni voler ni défendre.",
    scrapRule: "Immédiat et irréversible. Tu récupères la moitié des ressources de production correspondant à la coque restante.",
    returnedResources: "Ressources récupérées",
    radiation: "Les radiations bloquent l’entrée, les réparations et le démantèlement. Renvoie les vaisseaux au hangar pour les évacuer.",
    radiationShort: "Fermé par les radiations",
    homeHint: "Choisis les vaisseaux endommagés à envoyer à l’atelier de cette planète.",
    selected: "{{count}} sélectionnés",
    empty: "Aucun vaisseau dans ce groupe.",
  },
  order: "Réparation · {{name}}",
  all: "vaisseaux mixtes",
  title: "Station de réparation",
  role: "Choisis les vaisseaux à réparer ou à démanteler.",
  idle: "Atelier vide. Choisis des vaisseaux dans le hangar.",
  waitingShips_one: "{{count}} vaisseau en attente",
  waitingShips_other: "{{count}} vaisseaux en attente",
  repairingShips_one: "{{count}} en réparation",
  repairingShips_other: "{{count}} en réparation",
  damagedShips_one: "{{count}} vaisseau endommagé",
  damagedShips_other: "{{count}} vaisseaux endommagés",
  queueFill: "File {{used}}/{{total}}",
  outOfAction: "Les vaisseaux à l’atelier ne peuvent ni voler ni défendre. Ramène ceux en attente au hangar pour les transférer.",
  howItWorks: "Comment ça marche",
  ruleFree: "Aucune réparation gratuite. Les dégâts restent jusqu’à une réparation payante.",
  rulePrice: "Prix : la part endommagée d’un vaisseau neuf. Un vaisseau endommagé à 40 % coûte 40 % d’un neuf.",
  ruleTime: "Durée : la même part de son temps de construction. Les niveaux de {{shipyard}} et {{automation}} la raccourcissent.",
  ruleIndustrial: "La recherche {{industrial}} réduit prix et durée à 75 %, puis à 50 %.",
  youPay: "Tu paies {{pct}} % maintenant.",
  ruleQueue: "Les travaux se suivent, jusqu’à {{depth}} en file, à part de la file du Chantier spatial.",
  ruleCancel: "Une annulation rend la moitié du prix ; les vaisseaux attendent à nouveau.",
  damagedHeading: "Vaisseaux endommagés",
  selectBatch: "Choisir les {{max}} premiers groupes de santé",
  selectAll: "Tout choisir",
  damaged: "{{pct}} % endommagé",
  queueEmpty: "Rien en réparation.",
  finishing: "Se termine…",
  startsIn: "commence dans {{time}}",
  ends: "terminé dans {{time}}",
  afterQueue: "Commence après la file, dans {{time}}",
  repairSelected_one: "Réparer {{count}} vaisseau",
  repairSelected_other: "Réparer {{count}} vaisseaux",
  pick: "Choisis les vaisseaux à réparer",
  queueFullShort: "File pleine · {{used}}/{{total}}",
  tooMany: "Choisis au plus {{max}} groupes de coque par action.",
  tooManyShort: "Trop de groupes",
  starting: "Démarrage…",
  cancel: "Annuler",
  docked_one: "{{count}} en réparation",
  docked_other: "{{count}} en réparation",
  started: "Réparation lancée",
  queue: "Station de réparation",
};
