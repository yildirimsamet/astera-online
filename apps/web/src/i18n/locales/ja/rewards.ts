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
  empty: '表示できる報酬目標がありません',
  emptyHint: '報酬一覧を再読み込みして確認してください。',
  summaryClaimed: "受け取った段階",
  eyebrow: "クエストと目標",
  title: "報酬",
  intro:
    "期限も連続条件もなし。報酬は貯蔵庫へ、保護外の分は略奪されます。",

  waiting: "受け取れる報酬：{{count}}件",
  allTaken: "現在受け取れる報酬はありません。銀河での行動を続けると、次の報酬が開放されます。",

  claim: "受け取る",
  /** The supply pod over the list: the next ready payout, opened by a tap (C34). */
  welcome: {
    board: '新司令官 · 7つのボックス',
    rule: '次のボックスは開封から{{gap}}時間後に届き、消えずに待っています。',
    title: '司令官ボックス {{box}}/{{of}}',
    opened: '開封済み',
    ready: '受取可',
    hold: '長押し',
    wait: 'あと{{time}}',
    big: '大ボックス',
    later: '固定報酬',
    poured: '倉庫へ：{{purse}}',
    skinRingHelios: 'ヘリオス・リング',
    skinEngineTitan: 'タイタン・ドライブ',
    /** The week's two looks on their stage over the boxes, and as they are won (owner 2026-12-23). */
    prize: '特別報酬',
    openNow: '今すぐ開封',
    inNext: '次のボックス',
    left_one: 'あと{{count}}個',
    left_other: 'あと{{count}}個',
    owned: '獲得済み',
    whereRing: 'すべての惑星を囲みます',
    whereEngine: 'すべての艦隊のエンジン炎になります',
    whereFlag: 'クランリーダーが全メンバーの艦隊に装備できます',
    wherePlanet: 'どの惑星にも装着でき、いつでも変更できます',
    wonTitle: '新しい外観',
    wornRing: 'すべての惑星に装備しました',
    wornEngine: 'すべての艦隊に装備しました',
    wornFlag: 'クラン軍旗に装備しました',
    wornPlanet: '母星に装備しました',
    seeGalaxy: '銀河で見る',
    goOn: '続ける',
  },
  /** GÜNLÜK GÖREVLER (owner, 2026-11-24): four acts, each paying a small purse once a UTC day. */
  /** The page's rooms, on a painted rail (owner 2026-12-31): one short word each. */
  tabs: {
    label: '報酬のカテゴリ',
    today: '今日',
    trophy: 'トロフィー',
    boxes: 'ボックス',
    goals: '目標',
    share: 'シェア',
  },
  trophyRoad: {
    title: 'トロフィーロード',
    subtitle: 'プレイヤー同士の戦いで恒久マイルストーン、ランク、限定スキンを解放しよう。',
    peak: '最高: {{peak}}',
    peakRule: 'トロフィーが下がっても解放済みの報酬はロックされません。',
    current: '現在: {{trophies}}',
    dailyRate: 'デイリー勝利チェスト: +{{gems}} ジェム',
    nextRank: '次のランク: {{rank}} ({{trophies}} トロフィー · +{{gems}} ジェム/日)',
    topRank: '最高ランクに到達しました。',
    exclusive: '限定 · 購入不可',
    rankUnlock: 'ランク: {{rank}}',
    stripReady: '{{count}} 件受取可',
    stripNext: '次の目標: {{stop}} トロフィー',
    stripAllDone: 'トロフィーロード完了',
    open: 'トロフィーロード',
    ranks: {
      UNRANKED: '見習い',
      SCOUT: '偵察兵',
      RAIDER: '襲撃者',
      FLEET_COMMANDER: '艦隊司令',
      STAR_ADMIRAL: '星界提督',
      GALAXY_LEGEND: '銀河の伝説',
    },
  },
  victoryChest: {
    title: 'デイリーPvP勝利チェスト',
    starsProgress: '{{have}} / {{goal}} ★',
    openNow: 'チェストを開く',
    goBattle: '戦いへ',
    guaranteed: '確定報酬',
    surprise: 'サプライズ枠',
    adOffer: '広告視聴: +{{gems}} ジェム',
    adDone: '広告ボーナス受取済',
    claimedToday: '本日受取済',
    about: '勝利チェストの確率とルール',
    rule: 'プレイヤー基地への攻撃で獲得した星と、星0で防ぎ切った防衛（+1★）が加算されます。中立基地と海賊は対象外。連続記録やペナルティはなく、毎日 00:00 UTC にリセットされます。',
    pity: 'ジャックポット保証: {{have}}/{{max}} 個',
    raidChip: '勝利チェスト: {{have}}/{{goal}} ★',
    raidReady: 'デイリー勝利チェスト受取可！',
    surpriseTitle: {
      EXTRA_RESOURCES: '資源 +50% ボーナス',
      CAPSULES: '戦闘カプセル',
      GEM_POUCH: 'ジェムポーチ',
      COMMANDER_XP: '司令艦 +{{xp}} XP',
      JACKPOT: 'ジャックポット！',
    },
    oddsLabel: {
      EXTRA_RESOURCES: '追加資源 +50%',
      CAPSULES: '即戦力の戦闘カプセル 1–2個',
      GEM_POUCH: 'ジェムポーチ（ランクジェム2倍）',
      COMMANDER_XP: '司令艦 +100 XP の印',
      JACKPOT: 'ジャックポット（ジェム・資源3倍）',
    },
  },
  /** What waits in the capsule on the front, and the goal that stands there when nothing does. */
  stageReady_one: '報酬{{count}}件が受取可能',
  stageReady_other: '報酬{{count}}件が受取可能',
  nextUp: '次の目標',
  more: { title: 'もっと獲得', invite: '友だちを招待' },
  daily: {
    title: 'デイリークエスト',
    granted: '+{{alloy}}合金・+{{crystal}}クリスタル・+{{honor}} Honor',
    resets: '{{time}}後に更新',
    about: 'デイリークエストの仕組み',
    rule: '今日の行動が数えられます。1日は全員同時に00:00 UTCで切り替わります。達成したクエストを受け取ると、報酬は首都の倉庫に入ります(略奪される可能性があります)。逃した日に失うものはありません。',
    jobsRule: '今日の行動が数えられます。襲撃は、勝っても負けても戦闘が終わった時点で数えられます。開始30秒以内の撤退や、戦わずに戻った場合は数えられません。採掘飛行は小惑星から資源を掘り出した時、プローブは出発した時に数えられます。1日は全員同時に00:00 UTCで切り替わり、それまでに受け取らなかった報酬は消えます。逃した日に、ほかに失うものはありません。',
    quests: {
      PROBES: '探査機を3機派遣',
      RIFT: 'Yarıkに入る',
      PIRATE: '海賊を1体狩る',
      ASTEROID: '小惑星を1つ採掘',
      RAID: '襲撃を1回行う',
      MINE: '採掘飛行を2回行う',
      PROBE: 'プローブを1機送る',
    },
  },
  takeAll: 'すべて受け取る · {{count}}',
  go: '行く',
  openPod: 'ポッドを開ける',
  claimed: "受取済み",
  /** What is still between the player and this tier. Never a scolding. */
  toGo: "あと{{count}}",
  locked: "未開放",

  /** The target on a tier row. `×3` and `L5` — never "3 probes", which reads wrong at 1. */
  goalCount: "×{{n}}",
  goalLevel: "L{{n}}",
  /** The chain's standing, beside its name. */
  progressCount: "{{have}} / {{need}}",
  progressLevel: "L{{have}}",
  progressDone: "完了",

  granted: "+{{alloy}}合金・+{{crystal}}クリスタル",
  overCap:
    "貯蔵上限を超えます。資源は失われませんが、使うまで回収できません。",
  overCapBase:
    "保管上限を超えます：報酬は全額加算されますが、空きができるまで基地の採取施設からは回収できません。",

  /**
   * ONE ENTRY PER CHAIN, `name` + `tag`, the same shape every card in the game
   * uses (`docs/interface.md`): the name says what the goal IS, the tag says why
   * anybody would want it. A player scanning eleven of these needs both.
   */
  chains: {
    VAULT: { name: "貯蔵庫", tag: "貯蔵量を増やし、一部を襲撃から守る" },
    PIRATE: { name: "海賊を撃破", tag: "異なる海賊に勝ち、艦船を帰還させる" },
    PROBE: { name: "探査機を派遣", tag: "攻撃前に相手の情報を集める" },
    RAID: { name: "惑星を襲撃", tag: "異なる惑星を襲撃する" },
    RAID_V2: { name: "襲撃勝利", tag: "星1つ以上で基地襲撃に勝利する" },
    TROPHIES: { name: "トロフィー獲得", tag: "基地戦で勝利してランキングを駆け上がろう" },
    CORE: { name: "司令中枢", tag: "格納庫以外の建物のレベル上限を上げる" },
    CORE_V2: { name: "司令センター", tag: "司令センターを強化して新しい施設とレベルを解放する" },
    SHIPYARD: { name: "造船所", tag: "より大型の艦船を建造できるようにする" },
    REFINERY: { name: "合金精錬所", tag: "時間あたりの合金生産量を増やす" },
    EXTRACTOR: { name: "クリスタル採掘所", tag: "時間あたりのクリスタル生産量を増やす" },
    SHIPS: { name: "ダートを建造", tag: "シーズン中の建造数が対象" },
    AEGIS: { name: "イージス", tag: "惑星を守るシールド" },
    MINE: { name: "小惑星を採掘", tag: "通過する小惑星に向かう" },
    SALVAGE: { name: "残骸を回収", tag: "戦闘後に残った資源を回収する" },
    SOCIAL: { name: "@JoinAsteraをフォロー", tag: "アカウントごとに1回限り" },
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
    how: '獲得方法',
    howFact: 'Xで3ステップ。',
    eyebrow: "コミュニティボーナス",
    handle: "@JoinAstera",
    url: "https://x.com/JoinAstera",
    alloy: "合金",
    crystal: "クリスタル",
    open: "X で @JoinAstera を開く",
    step1: "@JoinAsteraをフォローしてください。下のボタンから別のタブで開けます。",
    step2: "司令官名をダイレクトメッセージで送ってください：",
    step3: "運営が手動で確認します。確認後、ここで報酬を受け取れます。",
    pending: "メッセージの確認待ち",
    ready: "確認済み・ボーナスを受け取れます",
    /**
     * WHAT A PLAYER WHO ALREADY HAS IT READS, and it has to say more than "Taken"
     * — every other card in this panel says that about THIS season, and a new
     * galaxy brings all of them back. This one does not come back, so the card
     * says so plainly rather than leaving somebody following an account they
     * already follow and waiting for a reply that will never pay.
     */
    forever: "受取済みです。このボーナスはアカウントごとに1回限りで、新しい銀河でも再び受け取れません。",
  },
} as const;
