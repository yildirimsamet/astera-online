/** Entrée du jeu, liste des galaxies et messages de chargement. */

export const landing = {
  populationHeld: '<0>{{amount}}</0> commandants règnent déjà sur leur monde',
  populationOnline: '<0>{{amount}}</0> dans la galaxie en ce moment',
  register: 'Découvre ta planète',
  signIn: 'J\'ai déjà un commandant',
  reassurance: 'Pas besoin de compte pour commencer. Joue d’abord, sauvegarde ensuite.',

  /** Accueil d’un commandant qui revient sur cet appareil. */
  welcomeBack: "Continue avec ton commandant",
  signInPrimary: 'Se connecter',
  returningHint: 'Retrouve ton commandant et ta galaxie depuis n’importe quel appareil.',
  newCommander: 'Créer plutôt un nouveau commandant',
  opening: 'La galaxie s’ouvre',
  ready: 'Ta planète est prête',
  cover: "Chargement des visuels du jeu",
  publicLinksLabel: "Informations sur le jeu et politiques",
  aboutLink: 'À propos d’Astera',
  guideLink: 'Comment jouer',
  privacyLink: 'Confidentialité',
  termsLink: 'Conditions d’utilisation',
  refundsLink: 'Remboursements',
  pricingLink: 'Tarifs',
  contactLink: 'Contact',

  form: {
    labelRegister: 'Créer un commandant',
    labelLogin: 'Se connecter',
    close: 'Fermer',
    eyebrowRegister: 'Nouveau commandant',
    eyebrowLogin: 'Content de te revoir',
    headingRegister: "Crée ton commandant",
    headingLogin: 'Se connecter',
    nameLabel: 'Nom du commandant',
    namePlaceholder: 'Vantage',
    passwordLabel: 'Mot de passe',
    passwordPlaceholder: 'Au moins {{count}} caractères',
    submitBusy: "Connexion…",
    submitRegister: 'Créer un commandant',
    submitLogin: 'Se connecter',
    switchToLogin: 'J\'ai déjà un commandant',
    switchToRegister: "Créer un nouveau commandant",
    badName: 'Utilise 2 à 32 lettres, chiffres, traits de soulignement ou espaces simples, dans toute langue.',
    noName: 'Saisis ton nom de commandant.',
    shortPassword: 'Les mots de passe comportent au moins {{count}} caractères.',
    noPassword: 'Saisis ton mot de passe.',
    failed: 'Impossible de se connecter',
  },
} as const;

export const servers = {
  commanderLabel: 'Commandant',
  signOut: 'Se déconnecter',
  rule:
    "Chaque galaxie accueille au maximum {{seats}} commandants. Les galaxies s’ouvrent et se remplissent dans l’ordre.",
  loading: "Chargement des galaxies",
  unreachable: 'Impossible d\'atteindre les galaxies.',
  retry: 'Essayer à nouveau',
  listLabel: 'Galaxies',
  noneOpen: "Aucune galaxie ne peut être rejointe actuellement. Consulte la liste plus tard.",
  allFull: 'Toutes les galaxies sont pleines. La prochaine ouvrira à la réinitialisation de la saison, quand tout le monde repartira de zéro.',
  online: '<0>{{amount}}</0> dans la galaxie en ce moment',
  yours: 'Ta galaxie',
  status: {
    open: 'Ouverte aux commandants',
    full: 'Complet',
    locked: 'S’ouvre lorsque la galaxie précédente est pleine',
    closed: 'Entre les saisons',
  },
  enter: 'Entrer',
  join: 'Rejoindre',
  joining: "Connexion…",
} as const;

export const app = {
  updateTitle: "Mise à jour requise",
  updateBody: "Cette version d’Astera Online ne fonctionne plus avec le serveur du jeu. Mets l’application à jour pour revenir dans la galaxie. Ton compte et ta progression sont conservés sur le serveur.",
  updateStore: "Mettre à jour sur Google Play",
  updateWebBody: "Les règles du jeu ont changé. Recharge le jeu pour utiliser la version actuelle. Ton compte et ta progression sont conservés sur le serveur.",
  reloadGame: "Recharger le jeu",
  /** OTA F3: a newer release downloaded while the game is open; the player picks the restart. */
  updateReady: "Mise à jour prête",
  updateRestart: "Redémarrer",
  /** F0.9: the screen while nginx holds the maintenance flag. */
  maintenanceTitle: "Maintenance en cours",
  maintenanceBody: "Le serveur est en courte maintenance. Ton compte et ta progression sont conservés sur le serveur.",
  maintenanceReturn: "Retour prévu à {{time}}",
  maintenanceLate: "Cela prend un peu plus longtemps que prévu.",
  maintenanceBack: "Le jeu rouvre tout seul à la fin de la maintenance.",
  blockedTitle: "Connexion au jeu impossible",
  blockedRetry: 'Essayer à nouveau',
  sessionFailed: 'Impossible d\'atteindre le serveur',
} as const;

export const loading = {
  contact: "Connexion au serveur",
  sweeping: "Chargement des informations de la galaxie",
  charting: "Chargement des visuels de la galaxie",
  raising: "Préparation de l’affichage du jeu",
  /** OTA F3: the opening scene downloading a newer release; the size is what this phone still lacks. */
  update: "Téléchargement de la mise à jour · {{size}}",
  /** OTA F3: every file of the release is already on the phone. */
  updateApplying: "Application de la mise à jour",
} as const;

export const document = {
  description: 'Dirige une planète capitale protégée, conquiers des colonies et découvre ce que cachent tes rivaux.',
  manifest: '/manifest.fr.webmanifest',
} as const;

export const settings = {
  sectionLabel: 'Langue',
  hint: 'La langue change dans tout le jeu. Le reste demeure tel quel.',
  choose: 'Choisir une langue',
  current: 'Langue actuelle',
} as const;

export const consent = {
  title: 'Cookies et choix publicitaires',
  /** The first visit's note (owner 2026-11-27): only the essentials are on; closing it keeps it so. */
  notice: 'Cookies essentiels uniquement',
  noticeBody: "La mesure et la publicité personnalisée sont désactivées. Plus tard : Menu › Paramètres › Confidentialité.",
  /** On the note: opens the full choice (owner 2026-12-22, D1-4). */
  set: "Régler",
  essentials: 'La connexion nécessite toujours un cookie de session. Celui-ci est indispensable.',
  optional:
    'Les données de mesure et de publicité ne sont enregistrées qu’avec ton accord. Si tu refuses, le jeu fonctionne tout aussi bien et les publicités ne sont pas personnalisées.',
  accept: 'Autoriser',
  refuse: 'Refuser',
  close: 'Fermer',
  policy: 'Politique en matière de cookies',
  menuRowLabel: 'Confidentialité',
  menuLabel: 'Paramètres de confidentialité et de cookies',
  menuGranted: 'Autorisé',
  menuDenied: 'Refusé',
  menuUnset: 'Pas encore choisi',
} as const;
