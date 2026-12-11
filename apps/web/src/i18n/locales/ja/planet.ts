/**
 * YOUR OWN WORLD — the four decision groups, the rows they are made of, the
 * detail sheet behind each row, and the launch planner.
 */

export const planet = {
  tacticalStock: {
    "stock": "在庫 {{used}}/{{total}}",
    "charges": "装填 {{used}}/{{total}}",
    "ready": "準備完了：{{count}}",
    "loading": "生産中：{{count}}",
    "paused": "一時停止：{{count}}",
    "flight": "飛行中：{{count}}",
    "empty": "空き"
  },

  radiationProtection: {
    aegisReduction: "Aegisの防護：{{rate}} HP/分。",
    "planet": "惑星の放射線防護",
    "planetInfo": "惑星の放射線防護について",
    "aegisSource": "Aegis · レベル{{level}}。有効レベルごとに、この惑星の艦船が受ける放射線ダメージを1 HP/分軽減します。",
    "planetScope": "格納庫、修理施設、この惑星で待機するクラン艦隊の艦船を防護します。各艦の放射線防護が残りのダメージをさらに軽減します。記念碑の艦船にはAegisの防護は届きません。",
    "emptyShield": "Aegisが0 HPの間、放射線防護は無効です。1 HP以上になると防護が戻ります。",
    "restores": "防護復帰まで{{time}}",
    "ship": "艦船の放射線防護",
    "shipInfo": "艦船の放射線防護について",
    "immune": "影響なし",
    "immuneInfo": "採掘機と地上防衛施設は放射線ダメージを受けません。",
    "shipResearch": "放射線防護 · レベル{{level}}：この艦船の放射線ダメージを{{percent}}%軽減します。",
    "shipScope": "この防護は記念碑でも有効です。惑星ではAegisによる追加の防護を受けられます。"
},
  radiationBomb: {
    colonyEffects: "植民地：忠誠度 −{{loyalty}}ポイント · 新たな故障は最大{{faults}}件。",
    colonyRules: "これらの追加効果は植民地のみに適用されます。忠誠度がゼロになると植民地は中立になります。新たな故障には、標的の植民地でコアレベル6以上かつ故障保護がないことが必要です。発生中の故障は重複しません。Aegisは忠誠度の低下や故障を防ぎません。",
    colonyResult: "植民地の忠誠度：{{before}}% → {{after}}%。",
    colonySeceded: "忠誠度がゼロになり、植民地は中立になります。",
    faultResult: "新たな故障：{{faults}}。",
    strengthLabel: "防護前のダメージ",
    durationLabel: "効果時間",
    honor: 'Honorが有効な場合、実際のダメージによる獲得量は爆弾1発につき最大2.5 Honorです。弱い相手への攻撃でHonorを失うことがあります。',
    sources: '放射線源',
    "refund": "修理を中止し、全額返金しました。",
    "intercepted": "L{{level}}放射線爆弾が迎撃されました。",

  "radiation": "放射線",
  "unit": "HP/分",
  "rate": "{{rate}} HP/分",
  "perShip": "防護前のダメージ · 最大50 HP/分",
  "protectedRate": "防護後：各艦{{rate}} HP/分",
  "decrease": "{{time}}後 → {{rate}} HP/分",
  "permanent": "恒久的な放射線",
  "title": "放射線爆弾",
  "level": "レベル{{level}}",
  "build": "L{{level}}を生産",
  "ready": "発射準備完了",
  "building": "生産中 · {{time}}",
  "paused": "生産停止中",
  "flying": "飛行中 · 在庫枠使用中",
  "empty": "在庫なし · 0/1",
  "stock": "各レベル1発。並行生産でき、飛行中も在庫枠を使用します。",
  "effect": "各爆弾は命中した場所に30分間の放射線を発生させます。複数の命中によるダメージは加算されます。防護前の合計ダメージは最大50 HP/分です。",
  "workshop": "放射線がAegisの防護を上回ると、修理と解体が停止します。進行中の修理は取り消され、支払った資源は全額返還されます。",
  "launch": "L{{level}}を発射",
  "flight": "飛行：{{time}}",
  "noRecall": "呼び戻し不可。命中前に惑星が攻撃保護を得た場合、効果はありません。",
  "target": "目標：{{target}}",
  "launched": "放射線爆弾を発射しました",
  "started": "放射線爆弾の生産を開始しました",
  "need": "コア13と造船所5が必要",
  "noBomb": "先にこの惑星で爆弾を生産してください。",
  "environment": "基礎放射線",
  "bombSource": "爆弾 · L{{level}}",
  "sourceEnd": "残り{{time}}",
  "launchTitle": "放射線攻撃",
  "impact": "放射線爆弾命中",
  "hit": "L{{level}}が命中。放射線は30分間続きます。",
  "ineffective": "命中時に目標が保護されていました。爆弾は消費されました。"
},
  abandon: {
    "action": "植民地を放棄",
    "title": "植民地を放棄",
    "cancel": "植民地を維持",
    "confirm": "放棄する",
    "pending": "放棄中…",
    "irreversible": "この植民地は中立になり、植民地枠が1つ空きます。この操作は取り消せません。",
    "keeps": "建物、衛星、資源、地上防衛は惑星に残ります。発射準備済みのデス・スターと迎撃弾も残ります。",
    "ships": "プロスペクターを除き、惑星上の艦船と修理中の艦船は首都に移ります。損傷は維持されます。",
    "prospectors_one": "ここのプロスペクターはコロニーとともに失われます。",
    "prospectors_other": "ここの{{count}}隻のプロスペクターはコロニーとともに失われます。",
    "queue": "建設、生産、修理の注文は返金なしで取り消されます。",
    "rule": "この植民地に関係する飛行と任務がすべて完了する必要があります。",
    "checking": "進行中の任務を確認中…",
    "blocked": "この植民地はまだ放棄できません",
    "recheck": "再確認",
    "checkFailed": "進行中の任務を確認できませんでした。接続が戻ったら再確認してください。",
    "success": "{{planet}}を放棄しました · 植民地は中立になりました",
    "reasons": {
      "FLIGHT": "この植民地に関係する飛行が進行中です。完了を待ってください。",
      "MINING": "採掘または回収任務が進行中です。艦船の帰還を待ってください。",
      "PIRATE": "海賊への襲撃が進行中です。艦隊の帰還を待ってください。",
      "TRADE": "交易任務が進行中です。艦船の帰還を待ってください。",
      "CONVOY": "銀河間輸送船団の任務が進行中です。艦隊の帰還を待ってください。",
      "CLAN_WAR": "この植民地の艦船がクラン共同作戦に参加しています。呼び戻すか帰還を待ってください。",
      "CLAN_SUPPORT": "支援艦船が移動中、駐留中、または帰還中です。送った支援を呼び戻すか受け入れた支援を送り返し、着陸を待ってください。",
      "MONUMENT": "この植民地の艦隊または探査機が記念碑任務中です。艦隊を呼び戻すか探査機の帰還を待ってください。",
      "STRATEGIC": "戦略兵器の生産、攻撃、または迎撃が進行中です。完了を待ってください。",
      "AWAY_SHIPS": "この植民地の一部の艦船はまだ外にいます。すべての帰還を待ってください。",
      "RECOVERY": "この植民地は復旧中または占領保護中です。期間の終了を待ってください。",
      "SECESSION": "この植民地の忠誠度がゼロになり、離脱中です。所有権の更新を待ってください。"
    }
  },
  recovery: "復旧中 · {{duration}}後に機能が戻ります",
  empActive: "EMP · イージスは0になり、{{duration}}の間再生できません。地上防衛は攻撃も被弾もできません。",
  capacityNext: "{{name}}あり：惑星ごとに{{total}}基",
  /**
   * THE COUNTER TO THE THING ABOVE. T10 · T12.
   *
   * Its own block rather than a `deathStar` sub-key: they are two controls on two
   * different tabs, and the day either is reworded the other must not move with
   * it. `docs/interface.md` I1 — every requirement is a door and names itself.
   */
  interceptor: {
    capacity: "容量：{{used}} / {{total}} 発",
    eyebrow: "戦略兵器迎撃砲台",
    tally: "{{used}}/{{total}}発を装填済み",
    none: "迎撃弾は未装填",
    building: "装填中 · {{duration}}",
    paused: "復旧中は装填が一時停止します",
    ready: "装填済み：{{count}}発",
    noRadar: "装填済み · レーダー迎撃範囲は停止中",
    build: "迎撃弾を装填",
    started: "迎撃弾の装填開始",
    short: "デス・スターや放射線爆弾を止める。",
    hint: "レーダー迎撃範囲に入るか望遠鏡で識別されたデス・スターまたは放射線爆弾を1つ止めます。発射ごとに標的の惑星の迎撃弾を1発消費します。",
    colonyHint: "突破したデス・スター1基につき、この植民地の忠誠度は{{loss}}下がり、ランダムな故障が1件発生します。",
    noRadarHint:
      "迎撃弾は装填済みですが、この惑星のレーダー迎撃範囲は使えません。アップリンクとレーダーL3を復旧してください。別の惑星の望遠鏡が標的を捉えれば発射できます。",
    needRadar: "レーダー L{{level}}",
    needUplink: "軌道上のアップリンク",
    needOperational: "惑星の機能が稼働中",
    buildSecond: "次の迎撃弾を装填",
  },
  probeBattery: {
    eyebrow: "プローブ防衛砲台",
    none: "未設置",
    building: "設置中 · {{duration}}",
    ready: "稼働中 · ここではプローブが捕捉されやすい",
    next: "次の弾 {{duration}}",
    recent: "直近{{minutes}}分：{{count}}機を撃墜",
    empty: "弾なし · 次は{{duration}}。弾がない間、この惑星は砲台がないのと同じです。",
    offline: "停止中 · {{reason}}",
    offlineEmp: "EMPの影響下",
    offlineRecovery: "惑星が復旧中",
    offlineRadar: "有効レーダー{{level}}が必要",
    short: "捕捉したプローブを接近中に撃墜します。",
    hint: "弾がある間、この惑星はプローブを捕捉しやすくなります：{{base}}% + 13% ×（レーダー − 送り手の造船所）、最大{{max}}%。捕捉されたプローブは接近中に撃墜され、報告を持ち帰れません。あなたと同じ造船所のプローブを{{example}}%で捕捉します。レベル{{level}}：弾は{{capacity}}発、{{minutes}}分ごとに1発無料で補充されます。レベルごとに捕捉率が+{{step}}%上がります。弾がない間、この惑星は砲台がないのと同じです。",
    build: "砲台を設置",
    started: "砲台を設置中",
    level: "Lv{{level}}",
    upgrade: "強化 · Lv{{level}}",
    upgradeNote: "Lv{{level}}：弾{{capacity}}発 · 捕捉 +{{step}}%",
    upgrading: "Lv{{level}}へ強化中 · {{duration}}",
    upgradeStarted: "砲台を強化中",
  },

  deathStar: {
    empDuration: "EMP効果時間",
    loyaltyDamage: "命中ごとのコロニー忠誠度",
    /** The one line beside the rule's "?" on the forge (G2-g). */
    rule: "目標のイージスを0にし、地上防衛を沈黙させます。",
    tally: "{{used}}/{{total}}基を保有",
    none: "この惑星にデス・スターはありません",
    building: "建造中 · {{duration}}",
    paused: "復旧中は建造を一時停止します",
    ready: "発射可能",
    stock: "{{ready}}基発射可能 · {{building}}基建造中 · {{held}}/{{capacity}}",
    build: "建造",
    started: "デス・スターの建造を開始",
    hint: "目標のイージスを0にします。1時間イージスは回復せず、地上防衛は戦闘に参加しません。植民地への命中1回ごとに忠誠度が{{loss}}下がり、ランダムな故障が1件発生します。忠誠度100の植民地に{{hits}}回続けて命中させると、植民地は陥落して中立になります。",
    needCore: "司令中枢L{{level}}",
    needShipyard: "造船所 L{{level}}",
    needOperational: "惑星の機能が稼働中",
    buildTime: "{{duration}} · 兵器1基 · 呼び戻し不可",

    needs: "{{need}} が必要です",
  },
  tabs: {
    label: "惑星のカテゴリ",
    defendProblem: "防衛",
    defendQuestion: "ここでイージス、貯蔵庫、地上防衛を強化します。",
    orbitProblem: "情報",
    orbitQuestion: "ライバルを確認するのに役立つツールを構築します。",
    reachProblem: "艦隊",
    reachQuestion: "ここで船を開発し、範囲を広げます。",
    growProblem: "生産",
    growQuestion: "資源生産と建物のレベル上限を伸ばします。",
    tacticalProblem: "戦術",
    tacticalQuestion: "ここで戦術ツールを構築および管理します。",
    bays: "戦術ベイ",
    weaponsBay: "兵器",
    labBay: "研究所",
  },


  queue: {
    /** The end of all the work in one lane, which no screen used to carry. */
    waiting: "待機中",
    /** An idle lane, folded to one line while another works (G2-c). */
    freeSlots_one: "空き{{count}}枠",
    freeSlots_other: "空き{{count}}枠",
    ends: "{{time}}に完了",
    segment: "{{name}} · {{duration}}",
    cancelOne: "{{name}}をキャンセル",
    title: "建設キュー",
    idle: "建設中の注文はありません",
    capacity: "各{{count}}枠",
    construction: "建設",
    yard: "造船所",
    repair: "修理",
    slotFree: "空き",
    empty: "進行中の作業はありません",
    committing: "確定中…",
    staged: "受け取り後に開始",
    queued_one: "{{count}}件の注文を追加しました",
    queued_other: "{{count}}件の注文を追加しました",
    unitsQueued_one: "{{count}}基を製造キューに追加しました",
    unitsQueued_other: "{{count}}基を製造キューに追加しました",
    afterQueue: "待機列の後",
    cancel: "キャンセル",
    cancelling: "キャンセル中…",
    refund:
      "返金：{{alloy}}合金・{{crystal}}クリスタル・{{deuterium}}重水素",
    cancelled:
      "注文をキャンセルしました · 合金{{alloy}}、クリスタル{{crystal}}、重水素{{deuterium}}を返却",

    /**
     * THE SECOND BEAT ON A CANCEL. Owner report.
     *
     * The price of cancelling was on a `title` attribute — a hover tooltip, on a
     * phone — so the half that burns was not merely unconfirmed, it was never on
     * screen at all. It leads with what is DESTROYED: a refund figure alone reads
     * as a gain, because the player is being handed resources.
     */
    confirm: {
      eyebrow: "注文をキャンセルする",
      lead: "注文費用の{{share}}%を失います。残りはすぐに返却されます。",
      lost: "失う資源",
      kept: "返却される資源",
      progress: "この注文の進捗は失われます。再注文すると最初から生産します。",
      commit: "注文をキャンセル",
      back: "注文を残す",
    },
  },

  capacity: {
    hangarBand: "艦隊の収容枠",
    hangarFull: "格納庫が満杯です：{{used}}/{{total}}枠を使用中。船を増やすには格納庫を拡張してください。",
    hullUse:
      "1基あたり{{bulk}}枠を使用 · キュー完了後は{{used}}/{{total}}枠を使用",
    full: "空きがありません：{{used}}/{{total}}枠を使用中。先に収容上限を増やしてください。",
  },

  /** What each structure is for, in one line, where the row states it. */
  roles: {
    vault:
      "各資源の保管容量を決めます。容量の10%と8時間分の生産量のうち、少ない方が襲撃から保護されます。",
    shipyard:
      "新しい艦船を解放し、艦船と地上防衛の生産を速めます。偵察機の精度と隠密性も高めます。",
    refinery:
      "時間あたりの合金生産量を増やします。貯蔵庫の容量も生産時間に連動して増えます。多くの建物と船に合金が必要です。",
    extractor:
      "時間あたりのクリスタル生産量を増やします。貯蔵庫の容量も生産時間に連動して増えます。上位の船、装置、研究に必要です。",
    coreCapped_one:
      "司令中枢を上げるまで、建物{{count}}件をアップグレードできません。",
    coreCapped_other:
      "司令中枢を上げるまで、建物{{count}}件をアップグレードできません。",
    coreClear:
      "格納庫以外の設備は、この惑星の司令中枢のレベルを超えられません。司令中枢は観測設備とアップリンク以外の衛星の設置を速めます。",
  },

  defend: {
    escapeMinimum: "戦術的撤退には戦闘艦が最低{{minimum}}隻必要 · 現在{{count}}/{{minimum}}隻",
    strategicBand: "戦略的防御",
    strategicNote:
      "迎撃弾1発で、レーダーL3の範囲に入るか望遠鏡で確認された次のデス・スター1基を破壊します。発射時に消費されます。",
    /** Taktik geri çekilme: the defender's own threshold and the fuel it takes. */
    escapeReady:
      "戦術的撤退 · この防衛線（艦船と稼働中の砲）の{{ratio}}倍の戦力で全滅させる襲撃から、船は退避します · 重水素{{fuel}}を消費",
    escapeShort:
      "戦術的撤退には重水素{{fuel}}が必要ですが、備蓄は{{stock}}です。この防衛線（艦船と稼働中の砲）の{{ratio}}倍の戦力の襲撃から退避できません。",
    buildBand: "防衛施設",
    lineFold: "防衛ライン",
    shieldNote:
      "イージスは船や地上砲へのダメージを先に吸収し、毎時最大値の35%を再生します。",
    /* The figures moved into `CapacityBar`; the band keeps the RULE. */
    groundNote:
      "地上砲は惑星から移動できません。ソーンは防壁型、ハープーンは機動型、バスティオンは突撃型に有利です。",
    thornNone:
      "防壁型に有利な軽砲。突撃型には弱いです。",
    thornStanding:
      "配備数{{count}} · 防壁型に有利、突撃型に不利",
    thornGain: "ソーン",
    harpoonNone: "突撃型の地上砲。機動型に有利、防壁型に不利です。",
    harpoonStanding: "配備数{{count}} · 機動型に有利、防壁型に不利",
    harpoonGain: "ハープーン",
    bastionNone:
      "突撃型に有利な重砲。機動型には弱いです。",
    bastionStanding:
      "配備数{{count}} · 突撃型に有利、機動型に不利。戦闘後、破壊された地上砲の60%が切り捨てで復元されます。",
    groundGain: "地上ユニット",
    aegisPointer: "シールドは装置です。<0>{{name}}</0>は軌道タブにあります。",
  },

  orbit: {
    contextLabel: "軌道ネットワーク",
    networkBand: "接続",
    networkNote:
      "アップリンク は、望遠鏡 と レーダー のロックを解除するために 1 つのソケットを消費します。",
    intelBand: "プラネット計器",
    intelNote: "彼らはレベルを上げますが、軌道ソケットを消費することはありません。",
    inOrbitBand: "軌道上",
    inOrbitNote: "それぞれがスロットを取得します。一度構築すると、レベルはありません。",
    onPlanetBand: "惑星上で",
    onPlanetNote:
      "スロットは必要ありません。これらにはレベルがあり、司令中枢 が許す限りレベルを上げてください。",
    slotsFree_one: "{{count}} スロットはまだ上に空きがあります",
    slotsFree_other: "{{count}} スロットは上記でまだ空きがあります",
    slotsNone: "軌道は満杯です",
    slotsUsed: "{{used}}/{{total}}",
    slotsNext: "+1 コア L{{level}}",
    rackLabel: "オービットスロット",
    slotEmpty: "空",
    inactiveSatellite:
      "所有されていますが、司令中枢 がこの軌道スロットを再度開くまで非アクティブです。",
    inactiveUplink:
      "L{{owned}} は所有されていますが、アップリンク が再びアクティブになるまで非アクティブです。",
    inactiveCore:
      "L{{owned}} が所有されています。L{{active}} は、司令中枢 が復元されるまでアクティブです。",
    alreadyInOrbit: "はすでに軌道上にいます",
  },

  reach: {
    orbitBand: "運用衛星",
    orbitNote:
      "採掘櫓 は、この世界の探鉱者を改善します。 ビーコン は艦隊の襲撃と転送を高速化します。各衛星は 1 つの軌道スロットを使用します。",
    family: {
      OFFENSIVE: {
        label: "攻撃用船体",
        note: "レイダーはスピードを買い、ストライカーは攻撃を買います。行は Tier 1 から Tier 4 まで続きます。",
      },
      DEFENSIVE: {
        label: "防御船体",
        note: "要塞はスピードとともに耐久性を高めます。護衛は艦隊のテンポを維持します。行は層ごとに実行されます。",
      },
      CARGO: {
        label: "貨物船体",
        note: "非武装で貿易ルートを輸送すると、船倉容量に対して速度が低下し、生き残った護衛が必要になります。",
      },
      SPECIALIST: {
        label: "スペシャリスト船体",
        note: "目に見える問題に対する限定的な回答。彼らのプレミアムは間違ったターゲットに対して無駄にされています。",
      },
      PHYSICAL: {
        label: "軍艦",
        note: "位置・射程・陣形で互いに釣り合う8つの役割。クラス補正はありません。",
      },
    },
    frontierBand: "フロンティア研究",
    frontierNote:
      "研究は指揮官全体のキューを使用します。 Construction と Yard は別々に実行され続けます。",
    isotopeName: "同位体分光分析",
    isotopeTag: "重水素マイニングのロックを解除します",
    isotopeRole:
      "同位体岩石中の重水素を表示し、探鉱者をそこに送ることができます。帰還貨物は工場に入ります。",
    denseName: "高密度燃料電池",
    denseTag: "艦船推進を解禁",
    denseRole:
      "襲撃で貨物を満載にし、目標に戦利品が残ると発見できます。研究を完了すると艦船推進の研究が解禁されます。",
    graviticName: "重力電荷",
    graviticTag: "ヌリファイアを解禁",
    graviticRole:
      "この研究を発見するには、稼働中のイージスがある防衛された惑星を攻撃します。与えたダメージの{{share}}以上をシールドが吸収する必要があります。勝利は不要です。研究でシールドに5倍の攻撃を与えるヌリファイアを解放します。",
    gridName: "インターセプトグリッド",
    gridTag: "デス・スターを撃墜",
    gridRole:
      "装填されたチャージは、レーダー 3 によって検出された次の デス・スター または 望遠鏡 サイトで識別された次の デス・スター を破壊します · アップリンク が必要です",
    stockpileName: "戦略的備蓄",
    stockpileTag: "2 番目の武器をパッド上に保持します",
    stockpileRole:
      "2 番目の デス・スター、最初の デス・スター の後に構築されました。待機時間は変わりません。",
    waspDoctrineName: "ワスプ・ドクトリン",
    lanceDoctrineName: "突撃型/ブリーチャー・ドクトリン",
    bulwarkDoctrineName: "防壁型 ドクトリン",
    groundDoctrineName: "地上防衛ドクトリン",
    generalName: "武器と防具",
    generalTag: "戦闘艦と輸送艦を強化",
    doctrineTag: "攻撃力と装甲が向上",
    doctrineRole:
      "地上防衛の攻撃力と船体耐久を同時に上げます。クラス相性、地上容量、残骸回収は変わりません。",
    yardName: "ヤードオートメーション",
    yardTag: "艦船の建造が速くなる",
    yardRole:
      "すべての船体の建造時間を短縮します。造船所 は依然として曲線を設定します。",
    holdsName: "プロスペクター船倉",
    holdsTag: "マイニングクラフトはもっと運ぶ",
    holdsRole: "プロスペクター船倉の研究で積載量が増え、採掘櫓の2倍ボーナスも乗算されます",
    cargoName: "貨物倉",
    cargoTag: "ホールドごとにさらに多くのものが含まれます",
    cargoRole: "レイド戦利品、世界転送、貿易輸送船団を同様に調達します",
    synthesisName: "重水素の合成",
    synthesisTag: "製油所の天井を上げる",
    synthesisRole:
      "各段は、保持しているすべてのワールドでさらに 3 つの 重水素精製所 レベルを開きます",
    researchNeedCore: "司令中枢 を L{{level}} に上げます",
    researchAct: "研究",
    researchComplete: "調査済み",
    researchAt: "{{duration}}で研究可能",
    researchIsotopeFirst: "同位体分光分析の最初の研究",
    researchDenseFirst: "高密度燃料電池を最初に研究",
    researchGraviticFirst: "まずは重力電荷を研究してください",
    researchWarAt: "戦争法が{{duration}}で開幕",
    researchCargoInsight: "戦利品が残っている間に 1 回の襲撃で貨物を詰める",
    researchShieldInsight:
      "イージス にレイドダメージの少なくとも {{share}} を吸収させます",
    warshipsBand: "軍艦",
    warshipsNote: "これらの船体は攻撃と防御を行います。クラスマッチアップにより、どのターゲットに対抗するかが決まります。",
    supportBand: "サポート",
    supportNote:
      "ホーラーとランナーは襲撃または輸送貨物を運びますが、攻撃することはできません。それらは戦闘船体が生き残っている間のみ保護され続けます。",
    miningBand: "マイニング",
    miningNote: "探鉱者は、露出した小惑星または破片地帯にのみ移動し、収穫物を工場に戻します。",
    ownedGain: "あなたは持っています",
    hullAwayCount: "{{count}}離れています",
    hullLocationCounts: "{{home}} 入力 · {{away}} 出力",
    hullTier: "Lv{{tier}}",
    prospectorLimit: "{{owned}} / {{max}}・制限",
  },

  grow: {
    multiplierBand: "量産衛星",
    multiplierNote:
      "鋳造所 は、この世界の合金、結晶、重水素の生産量を 6% 増加させ、共有軌道ネットワーク内の 1 つのソケットを消費します。",
  },

  projectSheet: {
    frontier: "フロンティア研究",
    complete: "研究完了",
    cost: "研究費",
    once: "指揮官全体の研究キューに 1 回配置されます。",
  },

  /** Why a row cannot be pressed yet. Each is a door, so each names its fix. */
  blocked: {
    core: "コア L{{level}}",
    uplink: "軌道上の アップリンク",
    orbitSlot: "空き軌道スロット",
    shipyard: "造船所 L{{level}}",
    research: "{{research}} {{level}}",
    requirements: "必要条件：{{requirements}}",
    maxed: "最高レベルに到達しています",
    queueFull: "すでに 3 件の注文が待機中です。これを追加するには、1 つを終了またはキャンセルします。",
    queueFullShort: "キューが満杯",
  },

  /** What a purchase says once it has landed. */
  done: {
    raised: "{{name}} は L{{level}} になりました",
    instrument: "{{name}} オンライン (L{{level}})",
    satellite: "{{name}} は軌道上にあります",
    built: "{{count}} × {{name}} 構築",
    researched: "{{name}} 完了",
    queued: "{{name}} L{{level}} キューに登録されました",
    queuedSimple: "{{name}} がキューに登録されました",
    unitsQueued: "{{count}} × {{name}} キューに登録されました",
  },

  buildSheet: {
    specialRole: {
      title: '特殊な役割',
      nullifierEffect: '稼働中のAegis · ダメージ{{multiplier}}',
      nullifierLimit: '追加ダメージはシールドにのみ与え、艦船や地上砲には移りません。シールドが尽きると通常攻撃を使います。',
      collectorEffect: '生存した1隻につき最大{{amount}}の資源',
      collectorUse: '戦闘艦と一緒に攻撃艦隊へ加えてください。その戦闘の残骸を回収し、資源を持ち帰ります。',
      collectorLimit: '戦利品の積載量は増えず、防衛時には回収しません。小惑星や残骸フィールドには派遣できません。',
    },
    eyebrowGround: "地上防衛・惑星から移動しません",
    eyebrowMobile: "移動可能な艦船",
    howMany: "建造数",
    fewer: "{{name}}を減らす",
    more: "{{name}}を増やす",
    quantity: "{{name}}の建造数",
    max: "{{name}}を上限まで選ぶ",
    maxShort: "最大",
    /* The way back down from Max, in one press. */
    reset: "{{name}}の数を戻す",
    resetShort: "戻す",
    build: "{{count}}を建造",
    capped:
      "すでに保有上限の{{count}}に達しています。出航中の艦船も数に含まれるため、追加で建造できません。",
    heldOfMax: "上限{{max}}のうち{{owned}}を保有。出航中も数に含まれます。",
    defenceAfter: "完成後にこの惑星を守るユニット：{{count}}",
    maxOf: "上限・{{value}}",
    byPurse: '資源の上限',
    byHangar: '格納庫の上限',
    byGround: '地上の上限',
    byBerth: '停泊枠の上限',
    cycle: "艦種の相性",
    yardFill: "造船キュー{{used}}/{{total}}",
    standing: "駐留戦力{{value}}",
  },
} as const;

/** The ladder behind one row: what this thing becomes. */
export const itemSheet = {
  coreTierGuide: "コアレベルと惑星ティア",
  coreTierCurrent: "コア Lv{{level}} → ティア {{tier}}",
  coreTierRule: "コアレベルが3上がるごとに惑星ティアが1上がります。強調された行が現在のティアです。",
  coreTierLevel: "コアレベル",
  coreTierPlanet: "惑星ティア",
  coreTierRange: "Lv{{from}}–Lv{{to}}",
  eyebrowNotInOrbit: "軌道上にありません",
  eyebrowInOrbit: "軌道上",
  eyebrowNotInstalled: "未設置",
  eyebrowLevel: "レベル{{level}}",
  actPutInOrbit: "軌道上に設置",
  actAlreadyInOrbit: "軌道上に設置済み",
  actInstall: "設置",
  actRaise: "レベル{{level}}に強化",
  lockedNote: "未開放・{{reason}}が必要です。",
  /** The explanation, one tap deeper than the role. */
  howItWorks: "仕組み",
  ladderHeading: "各レベルで得られる効果",
  rungLevel: "L{{level}}",
  /** Where the render next changes: the anticipation hook. */
  nextLook: "L{{level}} の新しい外観",
  /** The construction queue the order joins, as it stands. */
  queueFill: "建設キュー{{used}}/{{total}}",
  /** The primary, when the price is not met yet. */
  affordIn: "{{duration}}で足ります",
  short: "資源が足りません",
  orbitalDoesHeading: "機能",
  orbitalOnce: "一度だけ建設できます · レベルは上げられません",
  orbitalFree: "軌道枠の空き{{free}}/{{total}}",
  slotHeading: "軌道枠",
  slotAfter_one: "点線の枠を使います。残りの空きは{{count}}枠です。",
  slotAfter_other: "点線の枠を使います。残りの空きは{{count}}枠です。",
  nextSlotCore: "司令中枢レベル{{level}}で次の枠が開きます。",
  orbitalNoSlot: "空き枠がありません · 司令中枢レベル{{level}}で次の枠が開きます",
  orbitalNoSlotMax: "空き枠がありません · 司令中枢で開く枠はすべて使用中です",
} as const;

/** The row. One decision, presented as a decision. */
export const upgradeRow = {
  about: "{{name}}について",
  nextTierAlt: "次のティアの{{name}}",
  becomes: "は",
  /** Where a ladder ends, so one rung of it can be judged against the whole. */
  ceiling: "/{{value}}",
  affordableIn: "現在のレートで <0>{{duration}}</0> でお手頃価格",
  /**
   * HOW LONG THE WORK ITSELF TAKES — a different clock from `affordableIn`.
   *
   * That one is a property of the wallet and only ever appeared when the player
   * was SHORT; this is a property of the item and shows whether or not they can
   * pay. A commander who can already afford a Citadel used to get no clock at all,
   * which is precisely when the wait is the only thing left to decide.
   */
  takes: "{{duration}}",
  takesLabel: "ビルドには {{duration}} がかかります",
  instant: "即時 · 5分以内",
  instantLabel: "即時：5分以内のアップグレードは待ち時間なしで完了します",
  /** A row whose level has a top: research ladders are the only ones so far. T12. */
  ladder: "L{{level}} / {{max}}",
  level: "レベル{{level}}",
} as const;

/** The control at the right-hand edge of every row. */
export const action = {
  verbRaise: "レベルアップ",
  verbBuild: "建造",
  verbInstall: "設置",
  verbClaim: "回収",
  verbSend: "派遣",
  short: "不足",
  shortfallAlloy: "合金あと{{amount}}",
  shortfallCrystal: "クリスタルあと{{amount}}",
  shortfallDeuterium: "重水素あと{{amount}}",
  shortfallJoin: "と",
  shortfallLabel: "不足・{{parts}}が必要",
  statAttack: "攻撃",
  statHull: "耐久性",
  statSpeed: "速度",
  statSpeedFixed: "固定",
  statCargo: "積載量",
  statCargoNone: "—",
  /** What a Garbage Collector lifts off its battle's wreck. It takes the Cargo cell. D200. */
  statSalvage: "サルベージ",
  statRoom: "占有量",
  statFuel: "燃料",
  /** The rate carries its own span: the row form of the strip prints no labels. */
  statFuelPer: "燃料（距離1,000あたり）",
  statFuelNone: "—",
} as const;

/** The portrait and the three verdicts at the top of your own planet. */
export const planetHero = {
  capital: "首都",
  colony: "植民地",
  /**
   * THE WORLD'S OWN TIER, UNDER ITS PORTRAIT. Owner report.
   *
   * The figure the whole galaxy is sorted by — the disc draws a world's size
   * from it, every dossier states it, and since D168 it decides who a commander
   * may fight. It was on screen everywhere EXCEPT a commander's own worlds.
   */
  tier: "ティア {{tier}}",
  /** The one force unit, on the one world the commander knows exactly. D199. */
  firepower: "火力",
  perHourSuffix: "/h",
  /** E5: the orbit line under the world — "Orbit 1/2 · +1 at Core L15". */
  orbit: "軌道",
  disrupted: "生産停止・襲撃・{{countdown}}",
  defence: "防御",
  defenceNone: "なし",
  defenceShips_one: "{{count}}隻の船",
  defenceShips_other: "{{count}}隻の船",
  defenceGuns_one: "地上砲{{count}}基",
  defenceGuns_other: "地上砲{{count}}基",
  defenceUnarmed_one: "防衛線に非武装輸送船{{count}}隻",
  defenceUnarmed_other: "防衛線に非武装輸送船{{count}}隻",
  defenceDocked_one: "修理ステーションに{{count}}隻 · 防衛しない",
  defenceDocked_other: "修理ステーションに{{count}}隻 · 防衛しない",
  fleetAway: "飛行中{{count}}隻",
  shield: "シールド",
  shieldNone: "なし",
  shieldNoAegis: "イージスなし",
  shieldOffline: "オフライン",
  shieldCoreOffline: "司令中枢停止 · イージス停止",
  defenceCoreOffline: "地上砲停止 · 司令中枢の故障",
  shieldValue: "{{current}} / {{max}}",
  shieldMeter: "イージスのシールド残量",
  shieldRegen: "+{{amount}}/h · 船より先に吸収",
  vaultSafe: "貯蔵庫で保護中",
  storeLabel: "貯蔵庫",
  storeRule: "貯蔵庫を上げるとバーが伸びます。盾の枠内は略奪されません。",
  alloyStore: "{{cap}} 合金の {{held}}、{{safe}} 保護",
  crystalStore: "{{held}} の {{cap}} クリスタル、{{safe}} 保護",
  deuteriumStore: "{{held}} の {{cap}} 重水素、{{safe}} 保護",
  alloySafe: "{{amount}} 合金金庫",
  crystalSafe: "{{amount}} クリスタル金庫",
  deuteriumSafe: "{{amount}} 重水素安全",
  atRisk: "危険にさらされています",
  atRiskValue: "{{amount}} が公開されました",
  /** E5 production row: how full the store is, and the part the Vault keeps from a raid. */
  storeShare: "貯蔵庫 {{pct}}%",
  safeShare: "安全 {{pct}}%",
  storeFull: "貯蔵庫がいっぱい",
} as const;

/** The commitment. Everything here is supporting detail for one line. */
export const launch = {
  /** When the world is covered again, under the exposure: the mock's "Dönüş 23:06". */
  fuel: "燃料",
  eyebrow: "攻撃",
  /**
   * THE EYEBROW OF A COMMITMENT AGAINST A RECORD. D151.
   *
   * This sheet is where a fleet stops being recallable, and it named only the
   * action. A target under a live Telescope and a target last seen three days ago
   * opened the identical screen, so the age of the thing being bet on — which the
   * dossier had stamped on every fact row for two releases — was absent from the
   * one surface where it decides anything.
   */
  lastSeen: "最後に見たのは {{age}}",
  /**
   * A PIRATE'S CREW AND ORBIT ARE CURRENT even after Telescope discovery is
   * remembered. The urgent clock is how long the target will still be out there.
   */
  goneIn: "残り{{duration}}で消滅",
  back: "戻る",
  launching: "発進中",
  commit: "発進 · 呼び戻し不可",
  /** A raid on a world, which may be turned once while it flies (K8); a pirate raid keeps `commit`. */
  commitWorld: "発進",
  /** B14: the held commit, and the price line under the ships (K8: a world raid turns). */
  holdWorld_one: "{{count}}隻を発進",
  holdWorld_other: "{{count}}隻を発進",
  holdPirate_one: "{{count}}隻を発進",
  holdPirate_other: "{{count}}隻を発進",
  recallNote:
    "飛行中に一度だけ呼び戻せます。帰還には往路で経過した時間と同じだけかかります。燃料は返還されません。",
  chooseFleet: "艦隊を選択してください",
  send: "{{count}}隻を派遣",
  launched: "艦隊を派遣しました。推定帰還時間：{{duration}}。惑星には防衛用に{{count}}ユニットが残っています。",
  whileAway: "この艦隊が不在の間",
  defending: "{{count}} ユニットがホームを防衛",
  nothingSent: "まだ船を選んでいません",
  exposedFor: "艦隊の推定不在時間：{{duration}}",
  oneWayUnknown: "—",
  pace: "飛行速度",
  paceHint: "減速した艦隊は到着が遅くなり、同じ速度で帰還します。速度を下げると燃料費が減ります。減速するには、各飛行区間が12時間以内である必要があります。",
  paceFull: "フル",
  paceFuelValue: "重水素{{amount}}",
  paceSaved: "重水素{{amount}}を節約",
  paceDelay: "{{duration}}遅く到着",
  paceExtra: "重水素を{{amount}}多く使う",
  paceSooner: "{{duration}}早く着く",
  paceRounding: "燃料の切り上げにより、この艦隊では節約できません。",
  paceReset: "選択した速度では飛行時間の上限を超えるため、この艦隊は最高速度で飛行します。",
  /* The five reasons this commitment can be refused, each stated on the button. */
  noBay: "飛行枠に空きがありません",
  noFuel: "重水素が足りません",
  tooLate: "先になくなります",
  /** Nothing standing at this world is fast enough to catch it. */
  unreachable: "この惑星の艦船では追いつけません",
  /** Something could — just not the slowest ship in this selection. */
  tooSlow: "速度の遅い艦船を外してください",
  /** A raid at a world has to be able to shoot back. The server refuses this too. */
  noEscort: "戦闘艦を追加してください",
  shipyardRevolt: "造船所の反乱",
  cargo: "積載量",
  /** A ceiling on a wreck nobody has made yet, and only for collectors that live. D200. */
  salvage: "ガベージコレクターが生き残れば、残骸から最大{{amount}}を回収します",
  atHome: "この惑星に{{count}}隻",
  away: "{{fleet}}は出航中です。この惑星に駐留する艦船だけを派遣できます。",
  awaySeparator: " · ",
  awayHull: "{{count}} {{name}}",
  fewer: "{{name}}を減らす",
  more: "{{name}}を増やす",
  quantity: "{{name}}の隻数",
  max: "{{name}}をすべて選ぶ",
  maxShort: "最大",
  noShips:
    "自宅に船がありません。造船所で建造するか、艦隊が戻ってくるのを待ちます。",
  warning:
    "この艦隊は帰還するまで惑星を防衛できません。惑星には{{count}}ユニットが残ります。",
  /**
   * WHAT A RAID COSTS THE COMMANDER FOR THE REST OF THE DAY. D183.
   *
   * One sentence beside the exposure warning, because the two are halves of one
   * price. It says what is spent and what that opens — not how the rule works,
   * which is the sheet's own shape rather than a paragraph's job.
   */
  shieldWarning:
    "これにより、開始時のシールドが放棄されます。それがなくなると、他の指揮官もあなたを襲撃することができます。",
  /** The same price, on the window a heavy defeat bought rather than on the first day. */
  recoveryShieldWarning:
    "これにより、回復シールドとその +50% の出力が放棄されます。それがなくなると、他の指揮官もあなたを襲撃することができます。",
  radiationLethal_one: "このルートの放射線により、{{count}} 船が到着前に破壊されます。とにかくホールドして送信します。",
  radiationLethal_other: "このルートの放射線により、{{count}} 隻が到着前に破壊されます。とにかくホールディングは彼らを送ります。",
  radiationHpOutbound: "往路の放射線：1隻あたり {{hp}} HP。",
  radiationHpReturn: "帰還する船はさらに {{hp}} HP の損傷を受けます。",
  radiationHpHome: "帰還します。",
  radiationHpStays: "目的地に残ります。",
  radiationHpDose: "飛行中の放射線：1隻あたり {{hp}} HP。",
  radiationHpHealth: "{{count}}× {{hull}} · HP {{health}}% · {{hp}} / {{max}} HP",
  radiationHpDock: "生き残った艦船には損傷が残ります。有料修理をするには手動で修理工場へ移動してください。",
  radiationHpFree: "生き残った艦船には損傷が残ります。有料修理をするには手動で修理工場へ移動してください。",
  radiationHpCombat: "戦闘で追加の損傷を受ける可能性があります。",
  radiationDock: "この航路は放射線を通過します。各艦船は船体の約{{pct}}%を失います。生き残った艦船の損傷は有料修理まで残ります。",
  radiationPatched: "この航路は放射線を通過します。各艦船は船体の約{{pct}}%を失います。生き残った艦船の損傷は有料修理まで残ります。",
  fleetsave: "飛行中の船は襲撃されませんが、惑星は襲撃される可能性があります。",
  range: "範囲 {{d}}",
  arrive: "到着",
  homeLabel: "戻る",
  exposedShort: "艦隊不在：{{duration}}",
  lootSub: "戦利品 ~{{band}}",
  bay: "フライトベイ",
  bayThis: "これには 1 がかかります",
  bayNone: "空きなし",
  stays: "ステイホーム",
  staysUnits_one: "{{count}}ユニット",
  staysUnits_other: "{{count}} ユニット",
  staysPower: "武装ユニット値 {{value}}",
  cargoEach: "{{amount}} 貨物各",
  cargoAdds: "+{{amount}} 貨物",
  paceBrief: "燃料を節約・減速区間12時間以内",
  priceRules: "出撃のルール",
  awayFor: "{{world}}・{{duration}} この艦隊なし",
  awayOpen: "{{world}}・帰還までこの艦隊なし",
  pirateRecall: "この襲撃は交戦前に一度だけ呼び戻せます。",
  shieldShort: "初期シールドが終了します",
  recoveryShieldShort: "回復シールドと生産+50%が終了します",
  escort: "司令官艦がフリートに随伴",
  escortLabel: "司令官艦",
  escortBonusAkinci: "ダメージ +{{pct}}%",
  escortBonusMuhafiz: "船体とシールド +{{pct}}%",
  escortBonusKilavuz: "航行 −{{time}}% · 燃料 −{{fuel}}%",
  escortRule: "攻撃せず、被弾もしません。戦闘に敗れると{{minutes}}分間修理に入ります。",
  escortRuleDefence: "攻撃せず、被弾もしません。防衛線が完敗したときだけ{{minutes}}分間修理に入ります。",
  escortGain: "戦闘の規模に応じて艦XP {{min}}–{{max}}、戦闘なしで{{idle}}。帰還のたびに{{service}}分の整備。",
  escortMonument: "記念碑を奪えば艦隊はそこに留まり、司令艦は単独で帰還します。",
  escortRepair: "修理中 · {{clock}}",
  escortService: "整備中 · {{clock}}",
  escortYarik: "Yarıkを飛行中",
  escortAway: "別のフリートに随伴中",
} as const;

export const transfer = {
  /** What the flight burns, beside the figure. T6. */
  fuel: "飛行用燃料",
  cooldown: "荷下ろし中・残り{{duration}}",
  homewardFuel: "自分の惑星間の移送は燃料が半分です。攻撃では通常量を消費します。",
  cargoFuelAdjusted: "燃料を確保しました。重水素の貨物を{{before}}から{{after}}に減らしました。",
  /** Under the pace rungs: what a slower TRANSFER buys — time in the air. */
  paceHint: "飛行中の艦船は略奪されません。減速した艦隊は到着が遅くなり、帰還する艦船も同じ速度を使います。速度を下げると燃料費が減ります。減速した各飛行区間は12時間以内に限られます。",
  fuelShort: "{{short}}不足",
  eyebrow: "惑星間移送",
  returnEta: "出発元への帰還まで{{duration}}・到着時刻{{time}}",
  eta: "到着予定時刻",
  capacity: "積載量",
  fleet: "艦船",
  homeDefence: "出発元に残る艦船{{ships}}隻・火力{{power}}",
  afterDelivery: "配達後",
  cargoShips: "輸送艦",
  otherShips: "その他の艦船",
  stay: "移送先に残る",
  return: "出発元へ戻る",
  returnHint: "帰還する艦船は資源を降ろしてから出発元へ戻ります。帰路の燃料は今支払います。",
  cargo: "資源",
  alloy: "合金",
  crystal: "クリスタル",
  deuterium: "重水素",
  commit: "移送を開始",
  /** B14: what stops a transfer, on the held commit rather than a grey button. */
  noRoom: "移送先の格納庫に空きがありません",
  overLoad: "積載量を超えています",
  sending: "派遣中",
  launched: "移送艦隊が出航しました・到着まで{{duration}}",
  /** The recall rule and the two limits on what moves. Faz 2A.4 made "one way" false. */
  recallOnce: "飛行中に一度だけ呼び戻せます。",
  rules: "飛行中に一度だけ呼び戻せます。戻るまでの時間は、すでに飛んだ時間と同じです。地上防衛設備は移送できません。積載量のある艦船は資源を運べます。",
  hullNone: "この惑星にいません",
  holdReady: "選んだ艦船が資源を運びます。積載量：{{capacity}}。",
  destinationLabel: "移送先の格納庫",
  holdNeedsLoad: "資源を運ぶには、上で積載量のある艦船を選んでください。",
  holdNoCarrier: "この惑星に資源を運べる艦船がいません。",
  /** Caption on the destination's room bar, which draws the figures itself. */
  /** Screen-reader sentence for the pips beside a hull. */
  hullPacked: "{{name}}{{held}}隻のうち{{packed}}隻を積載対象に選択",
  /** Caption on a cargo slider's spend bar: what this transfer takes. */
  cargoSending: "送信中",
} as const;

/**
 * THE CAPACITY CARD. Owner instruction: the design explains itself and the words
 * are captions on shapes that have already made the point.
 */
export const capacity = {
  fit: "まだ入る",
  full: "満杯",
  /* The two ends of a room card's bar, each under the part it describes. */
  used: "使用中",
  free: "空き",
  /** Screen-reader only: the bar is a picture, and a picture needs a sentence. */
  reading: "{{total}}枠中{{used}}枠を使用",
} as const;

/**
 * KOLONİ ARIZALARI — what broke, what it is taking, and what putting it right costs.
 *
 * THE VOICE IS THE FACT, NOT THE ALARM. Every one of these sentences names a thing that
 * has STOPPED and says what that stops; none of them says "warning" or "critical". A
 * colony breaking down is an ordinary part of holding three worlds, and copy that
 * shouted would either train the player to ignore it or make four broken things feel
 * like a catastrophe when they are a Tuesday.
 */
export const faults = {
  protection: {
    paused: "故障保護は一時停止中 · 残り{{time}}",
    active: "あと{{time}}は新たな故障なし",
    rule: "このコロニーで建物のアップグレードを開始すると、故障保護が12時間に更新されます。",
    existing: "既存の故障には修理が必要です。戦闘ダメージと忠誠度の低下は引き続き発生します。",
  },
  title: "故障",
  mark: "故障あり",
  launchBlock: {
    SILENT_SPACE: "サイレントスペースでは使用不可・帰還後に使えます",
    SHIPYARD_REVOLT: "造船所で反乱 · 船を発進できません",
    PROSPECTOR_FAULT: "プロスペクター施設が停止中",
  },
  /** The strip under the build queues, and the row it collapses to when idle. */
  strip: {
    title: "修理",
    capacity: "修理班{{count}}組",
    lane: "修理班{{slot}}",
  },
  tab: "発生中の故障",
  /** One line per fault: the name a player sees on the row and the sheet. */
  name: {
    REFINERY_OUTAGE: "合金精錬所の停止",
    EXTRACTOR_OUTAGE: "クリスタル採掘所の停止",
    PLANT_OUTAGE: "重水素精製所の停止",
    VAULT_LEAK: "貯蔵庫の漏出",
    CORE_OUTAGE: "司令中枢の停止",
    TELESCOPE_FAULT: "望遠鏡の故障",
    SHIPYARD_REVOLT: "造船所の反乱",
    PROSPECTOR_FAULT: "プロスペクター施設の停止",
  },
  /** What it stops, in the player's terms. One sentence, no hedging. */
  stopped: {
    REFINERY_OUTAGE: "合金精錬所が停止しています。この惑星では合金を生産していません。",
    EXTRACTOR_OUTAGE: "クリスタル採掘所が停止しています。この惑星ではクリスタルを生産していません。",
    PLANT_OUTAGE: "重水素精製所が停止しています。この惑星では重水素を生産していません。",
    VAULT_LEAK: "漏出した資源は軌道上に残骸地帯を作ります。この惑星に望遠鏡の範囲が届く司令官は、残骸地帯を発見して資源を回収できます。",
    CORE_OUTAGE: "司令中枢が停止しています。イージスと地上防衛は無効です。惑星にいる艦船は引き続き防衛に参加します。",
    TELESCOPE_FAULT: "望遠鏡が停止しています。修理が完了するまで、この惑星の視界は基本範囲に限られます。",
    SHIPYARD_REVOLT: "この惑星から新しい任務を開始できません。飛行中の艦船は引き続き帰還できます。",
    PROSPECTOR_FAULT: "この惑星からプロスペクターを派遣できません。任務中のプロスペクターは呼び戻せます。",
  },
  toll: {
    title: "失っているもの",
    rate: "{{amount}}/時",
    what: {
      REFINERY_OUTAGE: "合金が生産されない",
      EXTRACTOR_OUTAGE: "クリスタルが生産されない",
      PLANT_OUTAGE: "重水素が生産されない",
      VAULT_LEAK: "軌道へ漏出中",
    },
  },
  loyalty: {
    title: "この惑星の忠誠度",
    battleLoss: "部分的敗北 −15 · 決定的敗北 −30 · デス・スター −{{strike}}",
    why_one: "{{count}}件の故障で低下中。0になると植民地と駐留艦隊を失います。",
    why_other: "{{count}}件の故障で低下中。0になると植民地と駐留艦隊を失います。",
    stake: "0で植民地は離脱し、駐留艦隊と修理中の艦も失われます。飛行中の艦隊は首都に着陸します。",
    bar: "{{value}}%",
    left: "残り{{time}}",
  },
  price: {
    title: "修理",
    range: "{{min}}～{{max}}分",
    drawn: "正確な所要時間は修理開始時に決まります。",
  },
  repair: "修理する",
  crewOn: "修理班が作業中",
  noCancel: "開始した修理はキャンセルできません。",
  lanesFull: "{{count}}組の修理班がすべて出動中",
  short: "資源が足りません",
  crewsFree: "空き修理班 {{free}}/{{count}}",
  started: "修理を開始しました。",
  failed: "修理を開始できませんでした。",
} as const;
