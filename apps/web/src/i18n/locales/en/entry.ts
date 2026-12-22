/**
 * THE WAY IN — the front door, the galaxy list, the frames between them.
 *
 * Every key in this file belongs to exactly one element on one screen. Two
 * controls that happen to read "Sign in" get two keys, because the second one is
 * a verb on a form and the first one is an invitation on a poster, and the day
 * one of them wants rewording the other must not move with it.
 */

export const landing = {
  /**
   * How busy the world is. Silent until it knows — see `Population`.
   *
   * `<0>` is the tinted span the figure sits in, filled by `<Trans>`. The figure
   * arrives pre-grouped as `amount` rather than as `count`, because `count` is
   * i18next's plural selector and handing it a formatted string breaks that.
   */
  populationHeld: '<0>{{amount}}</0> commanders hold a world',
  populationOnline: '<0>{{amount}}</0> in game now',
  register: "Explore your planet",
  signIn: 'I already have a commander',
  reassurance: 'No account yet. Play first, keep it after.',

  /**
   * THE RETURNING DOOR. Owner-reported bug.
   *
   * A device that has held a commander gets the two controls swapped: signing in
   * becomes the loud one. Their own strings rather than a reuse of `signIn` and
   * `register`, because they say different things — one is "come back to the world
   * you left", the other is "see what this is".
   */
  welcomeBack: "Continue with your commander",
  signInPrimary: 'Sign in',
  returningHint: 'Same commander, same galaxy, on any device.',
  newCommander: 'Start a new commander',
  opening: 'Opening the galaxy',
  ready: 'Your planet is ready',
  cover: "Loading game visuals",
  publicLinksLabel: "Game information and policies",
  aboutLink: 'About Astera',
  guideLink: 'How to play',
  privacyLink: 'Privacy',
  termsLink: 'Terms',
  refundsLink: 'Refunds',
  pricingLink: 'Pricing',
  contactLink: 'Contact',

  form: {
    labelRegister: 'Create a commander',
    labelLogin: 'Sign in',
    close: 'Close',
    eyebrowRegister: 'New commander',
    eyebrowLogin: 'Welcome back',
    headingRegister: "Create your commander",
    headingLogin: 'Sign in',
    nameLabel: 'Commander name',
    namePlaceholder: 'Vantage',
    passwordLabel: 'Password',
    passwordPlaceholder: 'At least {{count}} characters',
    submitBusy: "Signing in…",
    submitRegister: 'Create commander',
    submitLogin: 'Sign in',
    switchToLogin: 'I already have a commander',
    switchToRegister: "Create a new commander",
    badName: 'Use 2–32 letters, numbers, underscores or single spaces, in any language.',
    noName: 'Enter your commander name.',
    shortPassword: 'Passwords are at least {{count}} characters.',
    noPassword: 'Enter your password.',
    failed: 'Could not sign in',
  },
} as const;

export const servers = {
  commanderLabel: 'Commander',
  signOut: 'Sign out',
  rule:
    "Each galaxy holds up to {{seats}} commanders. Galaxies open and fill in order.",
  loading: "Loading galaxies",
  unreachable: 'Could not reach the galaxies.',
  retry: 'Try again',
  listLabel: 'Galaxies',
  noneOpen: "No galaxy is currently open to join. Check the galaxy list later.",
  allFull: 'Every galaxy is full. The next one opens at the wipe, when everyone starts again.',
  online: '<0>{{amount}}</0> in game now',
  yours: 'Your galaxy',
  status: {
    open: 'Taking commanders',
    full: 'Full',
    locked: 'Opens when the one above fills',
    closed: 'Between seasons',
  },
  enter: 'Enter',
  join: 'Join',
  joining: "Joining…",
} as const;

export const app = {
  updateTitle: "Update required",
  updateBody: "This version of Astera Online no longer works with the game server. Update the app to return to the galaxy. Your account and progress are kept on the server.",
  updateStore: "Update on Google Play",
  updateWebBody: "The game rules have changed. Reload to use the current version. Your account and progress are kept on the server.",
  reloadGame: "Reload game",
  /** OTA F3: a newer release downloaded while the game is open; the player picks the restart. */
  updateReady: "Update ready",
  updateRestart: "Restart",
  /** F0.9: the screen while nginx holds the maintenance flag. */
  maintenanceTitle: "Maintenance in progress",
  maintenanceBody: "The server is down for a short maintenance. Your account and progress are kept on the server.",
  maintenanceReturn: "Expected back at {{time}}",
  maintenanceLate: "Taking a little longer than planned.",
  maintenanceBack: "The game reopens by itself when maintenance ends.",
  blockedTitle: "Could not connect to the game",
  blockedRetry: 'Try again',
  /** What `useSession` says when a request failed with no message of its own. */
  sessionFailed: 'Could not reach the server',
} as const;

export const loading = {
  /** Between screens, while identity is being settled. */
  contact: "Connecting to the server",
  /** The galaxy: three waits, three different sentences. */
  sweeping: "Loading galaxy information",
  charting: "Loading galaxy visuals",
  raising: "Preparing the game view",
  /** OTA F3: the opening scene downloading a newer release; the size is what this phone still lacks. */
  update: "Downloading update · {{size}}",
  /** OTA F3: every file of the release is already on the phone. */
  updateApplying: "Applying update",
} as const;

/**
 * WHAT THE DOCUMENT ITSELF SAYS, outside React.
 *
 * The `<meta name="description">` a link preview and a search result read, and
 * which localized install manifest the browser is pointed at. The NAME is not
 * here on purpose — "Astera Online" is the product, and a product does not get
 * translated (D54).
 */
export const document = {
  description: 'Command a protected capital, win colonies, and uncover what rivals hold.',
  manifest: '/manifest.webmanifest',
} as const;

export const settings = {
  sectionLabel: 'Language',
  hint: 'The whole game switches at once. Nothing else changes.',
  /** On the control that opens the picker, and on the picker's own options. */
  choose: 'Choose a language',
  current: 'In use',
} as const;

/**
 * THE PRIVACY CHOICE, IN THE PLAYER'S OWN WORDS.
 *
 * Two sentences, two buttons, one link. The first sentence says what is kept
 * whatever they choose, because the session cookie is not part of the bargain
 * and a notice that implies it is has misdescribed the deal. The second says
 * exactly what each button does — "refuse" leaves ads running, unpersonalised,
 * rather than removing them, and a player who discovers that afterwards was
 * misled by the wording rather than by the ads.
 */
export const consent = {
  title: 'Cookies and ad choices',
  /** The first visit's note (owner 2026-11-27): only the essentials are on; closing it keeps it so. */
  notice: 'Only essential cookies',
  noticeBody: "Measurement and personalised ads are off. Later: Menu › Settings › Privacy.",
  /** On the note: opens the full choice (owner 2026-12-22, D1-4). */
  set: "Set",
  essentials: 'Signing in always stores one session cookie. That part is not optional.',
  optional:
    'Measurement and advertising storage are used only if you allow them. Refuse and the game works the same, with ads shown without personalisation.',
  accept: 'Allow',
  refuse: 'Refuse',
  close: 'Close',
  policy: 'Cookie Policy',
  /** The permanent way back in. A row in the device group, not its own section. */
  menuRowLabel: 'Privacy',
  /** The row's accessible name; its visible text is the current answer. */
  menuLabel: 'Privacy & cookie settings',
  menuGranted: 'Allowed',
  menuDenied: 'Refused',
  menuUnset: 'Not chosen yet',
} as const;
