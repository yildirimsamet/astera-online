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
  populationHeld: "<0>{{amount}}</0>人の司令官が惑星を保有",
  populationOnline: "現在<0>{{amount}}</0>人がプレイ中",
  register: "自分の惑星を見てみる",
  signIn: "司令官でログイン",
  reassurance: "アカウントは後で作れます。まずはプレイしてみましょう。",

  /**
   * THE RETURNING DOOR. Owner-reported bug.
   *
   * A device that has held a commander gets the two controls swapped: signing in
   * becomes the loud one. Their own strings rather than a reuse of `signIn` and
   * `register`, because they say different things — one is "come back to the world
   * you left", the other is "see what this is".
   */
  welcomeBack: "司令官としてゲームを続ける",
  signInPrimary: "ログイン",
  returningHint: "どの端末でも、同じ司令官で同じ銀河へ。",
  newCommander: "新しい司令官で始める",
  opening: "銀河に接続中",
  ready: "惑星の準備ができました",
  cover: "ゲームの画像を読み込み中",
  publicLinksLabel: "ゲーム情報とポリシー",
  aboutLink: "アステラについて",
  guideLink: "遊び方",
  privacyLink: "プライバシー",
  termsLink: "規約",
  refundsLink: "返金",
  pricingLink: "価格",
  contactLink: "お問い合わせ",

  form: {
    labelRegister: "司令官を作成する",
    labelLogin: "ログイン",
    close: "閉じる",
    eyebrowRegister: "新しい司令官",
    eyebrowLogin: "おかえり",
    headingRegister: "司令官を作成",
    headingLogin: "ログイン",
    nameLabel: "司令官名",
    namePlaceholder: "Vantage",
    passwordLabel: "パスワード",
    passwordPlaceholder: "{{count}}文字以上",
    submitBusy: "ログイン中…",
    submitRegister: "司令官を作成",
    submitLogin: "ログイン",
    switchToLogin: "司令官でログイン",
    switchToRegister: "新しい司令官を作成",
    badName: "名前は2～32文字。どの言語の文字・数字・アンダースコア・単独のスペースも使えます。",
    noName: "司令官名を入力してください。",
    shortPassword: "パスワードは {{count}} 文字以上です。",
    noPassword: "パスワードを入力してください。",
    failed: "ログインできませんでした",
  },
} as const;

export const servers = {
  commanderLabel: "司令官",
  signOut: "サインアウト",
  rule:
    "各銀河には最大{{seats}}人の司令官が参加できます。銀河は順に開放され、定員まで参加できます。",
  loading: "銀河一覧を読み込み中",
  unreachable: "銀河に接続できませんでした。",
  retry: "再試行",
  listLabel: "銀河",
  noneOpen: "現在参加できる銀河はありません。後で一覧を確認してください。",
  allFull: "すべての銀河が満員です。次のシーズン切り替え時に新しい銀河が開きます。",
  online: "現在<0>{{amount}}</0>人がプレイ中",
  yours: "あなたの銀河",
  status: {
    open: "参加受付中",
    full: "満員",
    locked: "上の銀河が満員になると開放",
    closed: "シーズン切り替え中",
  },
  enter: "入る",
  join: "参加",
  joining: "参加中…",
} as const;

export const app = {
  updateTitle: "アップデートが必要です",
  updateBody: "このバージョンの Astera Online はゲームサーバーで使用できなくなりました。銀河に戻るにはアプリをアップデートしてください。アカウントと進行状況はサーバーに保存されています。",
  updateStore: "Google Play でアップデート",
  updateWebBody: "ゲームのルールが更新されました。再読み込みして最新バージョンを使用してください。アカウントと進行状況はサーバーに保存されています。",
  reloadGame: "ゲームを再読み込み",
  /** OTA F3: a newer release downloaded while the game is open; the player picks the restart. */
  updateReady: "アップデートの準備完了",
  updateRestart: "再起動",
  /** F0.9: the screen while nginx holds the maintenance flag. */
  maintenanceTitle: "メンテナンス中",
  maintenanceBody: "サーバーは短いメンテナンス中です。アカウントと進行状況はサーバーに保存されています。",
  maintenanceReturn: "再開予定 {{time}}",
  maintenanceLate: "予定より少し長引いています。",
  maintenanceBack: "メンテナンスが終わると自動で再開します。",
  blockedTitle: "ゲームに接続できませんでした",
  blockedRetry: "再試行",
  /** What `useSession` says when a request failed with no message of its own. */
  sessionFailed: "サーバーにアクセスできませんでした",
} as const;

export const loading = {
  /** Between screens, while identity is being settled. */
  contact: "サーバーに接続中",
  /** The galaxy: three waits, three different sentences. */
  sweeping: "銀河の情報を読み込み中",
  charting: "銀河の画像を読み込み中",
  raising: "ゲーム画面を準備中",
  /** OTA F3: the opening scene downloading a newer release; the size is what this phone still lacks. */
  update: "アップデートをダウンロード中・{{size}}",
  /** OTA F3: every file of the release is already on the phone. */
  updateApplying: "アップデートを適用中",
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
  description: "保護された首都を指揮し、植民地を獲得し、ライバルが何を保持しているかを明らかにします。",
  manifest: "/manifest.ja.webmanifest",
} as const;

export const settings = {
  sectionLabel: "言語",
  hint: "ゲーム全体が一度に切り替わります。他には何も変わりません。",
  /** On the control that opens the picker, and on the picker's own options. */
  choose: "言語を選択してください",
  current: "使用中",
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
  title: "Cookie と広告の選択",
  /** The first visit's note (owner 2026-11-27): only the essentials are on; closing it keeps it so. */
  notice: "必要な Cookie のみ",
  noticeBody: "計測とパーソナライズ広告はオフです。あとで変更：メニュー › 設定 › プライバシー。",
  /** On the note: opens the full choice (owner 2026-12-22, D1-4). */
  set: "設定",
  essentials: "サインインすると、常に 1 つのセッション Cookie が保存されます。その部分はオプションではありません。",
  optional:
    "測定および広告ストレージは、許可されている場合にのみ使用されます。拒否してもゲームは同じように動作し、パーソナライズなしで広告が表示されます。",
  accept: "許可",
  refuse: "拒否",
  close: "閉じる",
  policy: "クッキーポリシー",
  /** The permanent way back in. A row in the device group, not its own section. */
  menuRowLabel: "プライバシー",
  /** The row's accessible name; its visible text is the current answer. */
  menuLabel: "プライバシーと Cookie の設定",
  menuGranted: "許可",
  menuDenied: "拒否されました",
  menuUnset: "まだ選択されていません",
} as const;
