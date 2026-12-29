/**
 * THE NAMED THINGS, AND THE SENTENCES THE GAME SAYS ABOUT THEM.
 *
 * `packages/rules` owns the numbers and stays language-free (it is the shared
 * source of truth for the server and the simulator, and a translation table in
 * there would be I/O by another name). So every NAME a player reads lives here,
 * keyed by the same id the rules use.
 */

export const vocabulary = {
  building: {
    CORE: { name: "司令中枢", tag: "建物の上限を解放", role: "格納庫を除く設備のレベル上限を決めます。母星ではレベル9、13、16で入植枠が増えます。", detail: "この惑星の設備のレベル上限を決めます。格納庫には独自の上限があります。特定のレベルでは飛行枠、軌道枠、地上防衛容量が増えます。観測設備とアップリンク以外の衛星の設置を速めます。建物の強化時間は種類とレベルで決まります。母星の司令中枢は研究時間と一部の研究条件を決めます。母星ではレベル9、13、16で1番目、2番目、3番目の入植枠が開きます。" },
    REFINERY: { name: "合金精錬所", tag: "合金を生産", role: "時間あたりの合金生産量と貯蔵量を増やします", detail: "レベルを上げると合金の自動生産量と貯蔵上限が増えます。合金は多くの建物や船の建造に必要なので、今後の待ち時間を短縮できます。" },
    EXTRACTOR: { name: "クリスタル採掘所", tag: "クリスタルを生産", role: "時間あたりのクリスタル生産量と貯蔵量を増やします", detail: "レベルを上げるとクリスタルの自動生産量と貯蔵上限が増えます。クリスタルは上位の装置や船、研究に必要な希少資源です。" },
    VAULT: { name: "貯蔵庫", tag: "資源の収容上限を拡張", role: "貯蔵量を増やし、同レベルの合金精錬所とクリスタル採掘所を次に強化する費用に10%の余裕を確保します。下位10%は最大8時間分の生産量まで襲撃から守られます。", detail: "貯蔵庫はまず各資源の生産時間に応じて拡張されます。高レベルで容量が足りない場合、貯蔵庫Lは合金精錬所L→L+1に必要な合金とクリスタル採掘所L→L+1に必要なクリスタルの110%まで収容できるようになります。この時間枠は重水素にも適用されます。襲撃で奪われない量は、貯蔵量の下位10%と8時間分の生産量のうち少ない方です。貯蔵庫は攻撃や被害軽減には役立ちません。" },
    SHIPYARD: { name: "造船所", tag: "上位の船を解放", role: "船を解放し、船と地上防衛の建造を速め、探査機の精度と隠密性を高めます", detail: "レベルを上げると新しい船種が解放され、船と地上砲の建造時間が短くなります。探査機の測定精度も上がり、自分の探査機は発見されにくくなります。造船所を強化してもキューの枠数は増えません。" },
    HANGAR: { name: "格納庫", tag: "収容できる船を増やす", role: "この惑星の船の収容上限を決めます。司令中枢の各段階で拡張できます", detail: "すべての船は、航行中でも船体の大きさに応じて格納庫の枠を使います。地上砲は枠を使いません。満杯になると新しい船を建造・受け入れできませんが、既存の船は失われません。各段階の費用は増える収容力の3分の1に相当するため、上位の格納庫は貯蔵庫を強化していない惑星の収容資源を超える場合があります。" },
    DEUTERIUM_PLANT: { name: "重水素精製所", tag: "重水素を生産", role: "時間あたりの重水素生産量と燃料の貯蔵量を増やします。上限は重水素合成の研究で決まります", detail: "レベルを上げると重水素の自動生産量と貯蔵上限が増えます。重水素は艦隊の発進に必要な燃料です。精製所がレベル上限に達したら、重水素合成を次の段階まで研究してください。" },
  },

  instrument: {
    TELESCOPE: {
      name: "望遠鏡",
      tag: "遠くの動きを見る",
      role:
        "到達範囲内の動きを識別します。監視スロットは、L1、L3、L5、L7 で 1、2、3、4 になります。静けさ。",
      roleNone:
        "遠方の移動を識別し、選択した世界を静かに監視して、その艦隊が本拠地にいるかどうかを知ることができます。軌道上にはアップリンクが必要です。",
      roleOwned:
        "移動中の宇宙船が識別されるエリアを拡張し、サイレントウォッチスロットを提供します。それは保護ではなく知性を与えます。",
      detail: "より多くのレベルでは、移動接触の視界が拡張され、小惑星がその領域に入ると、通過する小惑星が明らかになります。明らかにされた岩は、それがなくなるまで知られ続けます。 L1、L3、L5、および L7 には、1、2、3、および 4 つのサイレント ウォッチ スロットが用意されています。 望遠鏡 は、艦隊があなたを狙っていることを決して警告しません。",
    },
    RADAR: {
      name: "レーダー",
      tag: "迫る脅威を見分ける",
      role:
        "円内の動きを検出し、プローブ検出を向上させ、この世界を狙った脅威を到着時刻でマークします。",
      roleNone:
        /*
          IT SAYS "MOST", BECAUSE A BARE WORLD IS NOT BLIND TO SCOUTS.
          `detectChance` has a floor: a world with no Radar still catches about one
          probe in seven and is told. That is deliberate — the scan notification is
          what teaches a new commander the Radar exists at all. The copy said
          "unseen", which was simply false, and a sentence that oversells a purchase
          is the one thing a decision surface may not do.
        */
        "軌道上に アップリンク が必要です。 レーダー がなければ、到着艦隊は到着警告を発せず、ほとんどのプローブは気付かれずに通過します。",
      roleOwned:
        "ETA なしでそのサークル内の動きを検出し、この世界を狙った脅威を到着時刻でマークします。 L2 は方位を追加し、L4 は大まかなサイズを追加し、L5 はオリジン ワールドとフル 艦隊を追加します。",
      detail: "レーダーは接近する艦隊を検知し、探査機の検知率を上げます。レベル1では到着時間を表示します。レベル2で方向、レベル4で推定戦力が加わります。レベル5では出発地点と艦船を表示します。レベルを上げると検知範囲も広がります。",
    },
    AEGIS: {
      name: "イージス",
      tag: "惑星を守るシールド",
      role: "ユニットよりも先にダメージを受け、1 時間ごとに最大値の 35% を回復する惑星のシールド。",
      roleNone:
        "船や地上砲よりも先に襲撃ダメージを吸収し、その後リソースなしで再生します。それは何のインテリジェンスも提供しません。",
      roleOwned:
        "船や地上砲の前に襲撃によるダメージを吸収し、1 時間ごとに最大値の 35% を回復します。それは何のインテリジェンスも提供しません。",
      detail: "レベルごとにシールドの最大HPが増えます。有効なAegisは、艦船や地上防衛より先に戦闘ダメージを受けます。有効レベルごとに、この惑星の艦船が受ける放射線ダメージも1 HP/分軽減します。HPがゼロになると放射線防護は停止します。戦闘でHPがゼロになると、15分後に再充電を開始します。EMPは再充電をさらに遅らせる場合があります。再充電に資源はかかりません。戦闘可能なユニットがいなければ、Aegisだけでは惑星を防衛できません。 偵察情報は得られません。",
    },
    VEIL: {
      name: "ヴェール",
      tag: "望遠鏡から隠れる",
      role: "誰かの望遠鏡があなたについて読み取ることができる内容を劣化させます。",
      roleNone:
        "敵の 望遠鏡 に対して艦隊のステータスを読み取れなくすることができます。情報は隠蔽されますが、誤った測定値をでっち上げたり、調査を停止したりすることはありません。",
      roleOwned:
        "敵の 望遠鏡 に対して艦隊のステータスを読み取れなくすることができます。情報は隠蔽されますが、誤った測定値をでっち上げたり、調査を停止したりすることはありません。",
      detail: "より強力な ヴェール は、より強力な 望遠鏡 測定値を無効にし、同等の 造船所 プローブ精度を低下させます。それはあなたの状態を隠します。偽のデータをでっち上げたり、受信プローブをブロックしたりすることはありません。",
    },
  },

  satellite: {
    UPLINK: {
      name: "アップリンク",
      tag: "観測機器を解放",
      role:
        "望遠鏡またはレーダーをこのワールドにインストールするために必要です。軌道スロットを 1 つ使用し、生産ボーナスや防御ボーナスは提供されません。",
      blurb:
        "望遠鏡とレーダーのロックを解除する通信リレー。それ自体で視力が伸びるわけではありません。",
      detail: "一度インストールすると、望遠鏡とレーダーの構築がこのワールドで利用可能になります。 1 つの軌道スロットを使用し、独自のレベルを必要としません。",
    },
    FOUNDRY: {
      name: "鋳造所",
      tag: "生産量を増やす",
      role:
        "この世界の不動態合金、結晶、重水素の生産量を 6% 増加させます。",
      blurb:
        "軌道からの生産をサポートし、3 つの時間リソース ストリームすべてと、そこから派生する作品およびストレージ容量を増加します。",
      detail: "鋳造所 は、この世界におけるパッシブ合金、クリスタル、重水素の生産に 1.06 の乗数を適用します。それらの料金から導き出される作品と保管の制限は、それに伴って増加します。貯蔵庫のRAID保護された金額はそうではありません。採掘倉や襲撃貨物には影響しません。",
    },
    DERRICK: {
      name: "採掘櫓",
      tag: "より良い採掘船",
      role:
        "この世界が所有するすべての プロスペクター に 2 倍の運搬能力と 1.5 倍の移動速度を与えます。",
      blurb:
        "この世界の採掘船を軌道上からサポートします。ホールドが大きいほど各輸送量が増加しますが、移動速度が速ければ、競合する小惑星に時間内に到達できる可能性が高くなります。",
      detail: "プロスペクターの積載量を2倍、航行速度を1.5倍にします。プロスペクター船倉の研究効果は、その後さらに乗算されます。採掘櫓は採掘艇だけを強化し、襲撃時の積載量は変えません。",
    },
    BEACON: {
      name: "ビーコン",
      tag: "より高速な艦隊",
      role:
        "ここで発進した襲撃、転送、交易、クラン支援艦隊の両脚の移動速度が 1.2 倍になります。",
      blurb:
        "襲撃、転送、交易、クラン支援艦隊の航行マーク。フライトが短いということは、守備陣が自宅から離れている時間帯が短いことを意味します。",
      detail: "速度乗数 1.2 は、ここで発進する往路と復路の襲撃、転送、交易、およびクラン支援艦隊に適用されます。入植艦隊や探鉱者には影響せず、攻撃、装甲、貨物、燃料のコストも変わりません。",
    },
  },

  /**
   * THE THREE ROLES A FIGHT IS DECIDED BY, plus the one that is prey.
   *
   * Named separately from `hull.*.family` on purpose. Family is a PURCHASING
   * taxonomy — where a hull sits in the shipyard — and it runs at right angles to
   * this one: a Pike is Offensive and a Rampart Defensive, and the Rampart beats
   * the Pike. Teaching the two with one word was how the interface came to imply
   * the opposite of the rule it enforces.
   */
  combatClass: {
    SKIRMISHER: { name: "機動型", tag: "強力 vs 防壁型;弱い vs 突撃型" },
    BULWARK: { name: "防壁型", tag: "強力 vs 突撃型;弱い vs 機動型" },
    LANCE: { name: "突撃型", tag: "強力 vs 機動型;弱い vs 防壁型" },
    SUPPORT: { name: "サポート", tag: "非武装。軍艦が生きている間はカバーされる" },
    PHYSICAL: { name: "物理", tag: "クラス補正なし。位置と射程で決まる" },
  },

  hull: {
    DART: {
      name: "ダート", tag: "フラジャイル・スピード・レイダー", role: "初期の戦闘艦で最も高速です。船体耐久力は低めです。",
      pitch: "高速のため、母星を離れる時間を短縮できます。船体耐久力が低く、艦を失うリスクがあります。",
      detail: "低コストの機動型戦闘艦です。防壁型には有利で、突撃型には不利です。高速で短い襲撃に向いています。船体耐久力が低いため、出発前に対象の防衛クラスを確認しましょう。",
    },
    PIKE: {
      name: "パイク", tag: "エントリー 突撃型 船体", role: "ダート の価格では、攻撃がより激しく、船体が少ないため、スカーミッシャーに対してクラスアドバンテージが得られます。",
      pitch: "攻撃は船体の強度を超えます。開始一斉射撃が難しくなると、船はより壊れやすくなります。",
      detail: "パイク は、ダート や ソーン などのスカーミッシャーを狩るエントリー 突撃型 です。 ダート の価格では、攻撃力が高まり、船体が減り、飛行速度が遅くなります。 防壁型 の船体とバスティオンがそれに対抗するため、すべて パイク の艦隊は明確で効果的な答えを持っています。",
    },
    RAMPART: {
      name: "ランパート", tag: "エントリー要塞", role: "ウォーデン の価格でより多くの耐久性を購入できますが、攻撃力が低下し、艦隊の速度が低下します。",
      pitch: "突撃型 の火を効率的に吸収します。 機動型 の群れに対して脆弱です。",
      detail: "低速の防壁型クラスのライン船体。攻撃ではなく生存を重視し、編隊の保持よりも移動時間が重要でない場合に最適です。",
    },
    WARDEN: {
      name: "ウォーデン", tag: "モバイルエスコート", role: "ランパート の価格では、より強力に攻撃し、より速く飛行しますが、船体は小さくなります。",
      pitch: "要塞の耐久性の一部を攻撃と混合艦隊のテンポと交換します。",
      detail: "ウォーデン は、ランパート と同じリソース価格のモバイル 防壁型 エスコートです。素の攻撃力と速度は高くなりますが、船体の強度は低くなります。 ランパート は静的な壁に適しています。 ウォーデンはテンポを必要とする混合艦隊に適しています。",
    },
    COURIER: {
      name: "クーリエ", tag: "高速光伝送", role: "エントリー貨物船体;素早く、軽く保護され、非武装です。",
      pitch: "要塞および 突撃型 艦隊と歩調を合わせますが、最も速い 機動型 編隊の速度は低下します。",
      detail: "戦利品の運搬、惑星間の輸送、入植に使う支援船です。攻撃力はなく、護衛の戦闘艦が生き残っている間だけ守られます。",
    },
    VIPER: {
      name: "ヴァイパー", tag: "効率的なレイダー", role: "Tier 2 の速度と ダート よりも優れた生存性。",
      pitch: "ダートと同じ基本速度で、攻撃力と船体耐久力が高くなります。",
      detail: "研究不要のティア 2 機動型。 ダート は依然として安価ですが、どちらの船体も同じ素の速度を共有します。 ヴァイパー は、その大きな取り組みを攻撃力、船体、貨物の増加、そして等コスト戦闘効率の向上に変えます。",
    },
    TALON: {
      name: "タロン", tag: "ヘビーストライカー", role: "ヴァイパー の価格では、攻撃がかなり激しくなり、船体が少なくなり、飛行速度が遅くなり、スカーミッシャーに対抗できます。",
      pitch: "攻撃力が船体の強度を超えます。より壊れやすい船は、より高いダメージのバランスをとります。",
      detail: "開発ヤード向けの 突撃型 クラスのダメージハル。 防壁型 カウンターは、その層の利点よりも依然として重要です。",
    },
    STRONGHOLD: {
      name: "ストロングホールド", tag: "ヘビーラインハル", role: "センチネル の価格では、ティア 2 の耐久性が最も高くなりますが、攻撃力と速度は劣ります。",
      pitch: "到着時間よりも生存が重要な場合に壁を構築します。",
      detail: "要塞プロファイル 防壁型。その高い船体は艦隊を固定しますが、スカーミッシャーと長時間の露出は明らかなコストです。",
    },
    SENTINEL: {
      name: "センチネル", tag: "Tier 2 護衛", role: "ストロングホールド の価格では、より強力に攻撃し、より速く飛行しますが、船体は小さくなります。",
      pitch: "要塞の耐久性を攻撃と艦隊のテンポと引き換えにします。",
      detail: "ストロングホールド 旅行プロファイルを強制することなく輸送手段を保護するモバイル 防壁型 エスコート。",
    },
    WAYFARER: {
      name: "ウェイフェアラー", tag: "バランスの取れたトランスポート", role: "クーリエ よりも大容量。遅いですが、それでも柔軟性があります。",
      pitch: "高速 クーリエ と大容量 アトラス の中間的な選択肢です。",
      detail: "大規模な RAID と転送のための Tier 2 サポート トランスポート。非武装のままであり、戦闘護衛に依存している。",
    },
    TEMPEST: {
      name: "テンペスト", tag: "アドバンスドスピードレイダー", role: "研究ゲート型ティア 3 機動型;最速の素の戦闘速度は ダート、ヴァイパー、コルセア と共有されます。",
      pitch: "効率が向上した終盤の速度ですが、まだラインシップではありません。",
      detail: "エンジニアリングとシップパワーによってロックが解除された高度なレイダー。脆弱なプロファイルを維持するため、下層の壁やカウンターも適切なままになります。",
    },
    BALLISTA: {
      name: "バリスタ", tag: "アドバンストストライカー", role: "テンペスト の価格では、ティア 3 の 突撃型 と比べて攻撃が大幅に厳しくなり、船体が少なく、飛行速度が遅くなります。",
      pitch: "攻撃は船体の強度を超えていますが、高いダメージでは右側の 防壁型 の壁から守ることはできません。",
      detail: "エンジニアリングと船舶出力を必要とする Tier 3 ストライク船体。それは盲目的な単一艦隊の生産ではなく、情報に基づいた標的に報酬を与えます。",
    },
    LEVIATHAN: {
      name: "リヴァイアサン", tag: "高度な要塞", role: "プラエトリアン の価格では、より多くの船体を購入できますが、Tier 3 の壁としては攻撃力と速度が低下します。",
      pitch: "すべてのフライトを長い時間かけて行うゲーム終盤の壁。",
      detail: "エンジニアリングと船の装甲によってロックが解除された第 3 層の要塞。スカーミッシャーは引き続きその有効なカウンターです。",
    },
    PRAETORIAN: {
      name: "プラエトリアン", tag: "アドバンスドエスコート", role: "リヴァイアサン の価格では、より強力に攻撃し、より速く飛行しますが、船体は小さくなります。",
      pitch: "要塞の耐久性の一部を攻撃と混合艦隊のテンポと交換します。",
      detail: "エンジニアリングと船舶装甲を必要とする Tier 3 防壁型 護衛。可能な限り遅い選択になることなく貨物を保護します。",
    },
    ATLAS: {
      name: "アトラス", tag: "Tier 3 重量輸送車", role: "最大の Tier 3 ホールド。遅くて大きく、研究ゲート型です。",
      pitch: "大量の資源を運べます。武装がないため、襲撃では戦闘艦を同行させましょう。",
      detail: "エンジニアリングと推進によってロックが解除された階層 3 のサポート輸送。ダメージを与えないため、護衛の計画が不可欠になります。",
    },
    NULLIFIER: {
      name: "ヌリファイア",
      tag: "アクティブなシールドを破壊します",
      role: "攻撃主導の 突撃型 スペシャリスト: 攻撃は船体の強度を超え、アクティブなシールドに対して通常の 5 倍の効果があります。",
      pitch: "ボーナス ダメージをユニットキルに変えることなく、イージス を粉砕します。盾が立っていないと弱い。",
      detail: "そのスペシャリストチャージは、アクティブなイージスに通常の5倍の効果を与えます。シールドが落ちると、そのボーナスは船や砲に波及しないため、シールドのない目標はそのプレミアムを無駄にします。",
    },
    /** D200. `{{salvage}}` is `SALVAGE.perCollector`, filled in by `names.ts`. */
    GARBAGE_COLLECTOR: {
      name: "回収艇",
      tag: "残骸の {{salvage}} を持ち上げる",
      role: "特別支援船体: 何も発砲せず、突入した戦闘後に残骸を回収します。",
      pitch: "輸送機のようにラインの後ろを飛んで最後のショットを撮ります。軍艦をそばに置いてください。一度落ちたら獲物です。",
      detail: "戦いが終わると、生き残っているコレクターは全員、残骸の {{salvage}} 個を合金、結晶、重水素の独自の混合物で持ち上げ、残りは公共の場として漂流します。輸送物は艦隊とともに倉庫に着陸します。船倉には何も追加されず、軍艦なしでは飛行できず、残骸場や小惑星に送ることもできず、防御中に何も収集しません。",
    },
    CATACLYSM: {
      name: "カタクリズム", tag: "首都ストライカー", role: "コルセア の価格では、Tier 4 の 突撃型 よりも攻撃が大幅に厳しく、船体が少なく、飛行速度が遅くなります。",
      pitch: "攻撃力は船体の強度を超えます。より壊れやすい船とクラスカウンターがその激しい一斉射撃のバランスをとります。",
      detail: "エンジニアリング、パワー、アーマーを支える主要な 突撃型 船体。効率はより高くなりますが、ミラーリングよりも 防壁型 クラスの防御の方が優れた答えであることに変わりはありません。",
    },
    CORSAIR: {
      name: "コルセア",
      tag: "首都レイダー",
      role: "最上位層の唯一の 機動型 — 防壁型 の壁を打ち破るもの。",
      pitch: "カタクリズム の価格では、より速くて丈夫ですが、攻撃力は低く、保持力も小さくなります。",
      detail: "コルセア は Tier 4 の唯一の 機動型 であり、最高の戦闘速度を ダート、ヴァイパー、テンペスト と共有します。素の攻撃力は カタクリズム よりも劣りますが、シタデル の壁に対して 機動型 のアドバンテージを獲得します。 突撃型級ターゲットがそれに対抗する。",
    },
    CITADEL: {
      name: "シタデル", tag: "首都要塞", role: "パラディン の価格では、船体が増え、攻撃力が減り、Tier 4 の戦闘速度が最も遅くなります。",
      pitch: "コストと露出時間で支払われた最強の壁。",
      detail: "エンジニアリング、装甲、パワーを支える主要な 防壁型 船体。防御を強化しますが、機動型 カウンターに対して脆弱なままです。",
    },
    PALADIN: {
      name: "パラディン",
      tag: "首都エスコート",
      role: "シタデル の価格では、より強力に攻撃し、より速く飛行しますが、船体は小さくなります。",
      pitch: "要塞の耐久性の一部を攻撃と艦隊のテンポと引き換えにする Tier 4 護衛。",
      detail: "パラディンは防壁型クラスなので、ランスを止めてスカーミッシャーに落ちます。 シタデル が装甲に支払うプレミアムを代わりに武器に費やします。これは、Tier 4 の両極端の間の唯一の選択肢です。",
    },
    ARGOSY: {
      name: "アルゴシー",
      tag: "大型輸送艦",
      role: "ゲーム内で最も深い船倉を持つ、輸送艦の中で最も遅い船。",
      pitch: "最大の貨物容量を持ちます。低速のため、艦隊の航行時間が長くなる場合があります。",
      detail: "アルゴシー は、Tier 4 のトランスポートです。支援クラスなので、戦闘船体が生きている間はシールドされ、ラインがなくなると無防備になります。商人のペースはこの船体に関係しています。カタログで最も遅い船倉がそれを設定します。",
    },
    BASTION: {
      name: "バスティオン",
      tag: "重地上砲",
      role: "地上防衛 · 惑星から離れることはできません",
      pitch: "突撃型 クラスの船体に対して有利な強力な地上防御。スカーミッシャーに対して脆弱です。",
      detail: "バスティオンは惑星から離れることはありません。彼らの 防壁型 クラスは 突撃型 クラスの船体に対してアドバンテージを与え、スカーミッシャーはそれらに対してアドバンテージを受け取ります。戦闘後、破壊された地上砲の 60% (切り捨て) が復元されます。",
    },
    HARPOON: {
      name: "ハープーン", tag: "スピア地上砲", role: "地上防御 · 固定式 突撃型 砲台",
      pitch: "機動型 フォーメーションを破壊します。ブルワークに弱い。",
      detail: "銛は惑星を離れることはありません。 突撃型 クラスの船体はスカーミッシャーに対して有利ですが、防壁型 クラスの船体はスカーミッシャーに対して有利です。彼らは地上容量を使用します。破壊された地上砲の 60% は戦闘後に復元されます (切り捨て)。",
    },
    THORN: {
      name: "ソーン",
      tag: "軽地上砲",
      role: "地上防御・軽い、安い、離れない",
      pitch: "ブルワークに対して有利な低コストの地上防御。ランスに弱い。",
      detail: "いばらは惑星から離れることはありません。 機動型 クラスは 防壁型 クラスの船体に対して有利であり、突撃型 クラスの船体はそれらに対して有利です。彼らは地上容量を使用します。破壊された地上砲の 60% は戦闘後に復元されます (切り捨て)。",
    },
    PROSPECTOR: {
      name: "プロスペクター",
      tag: "小惑星の採掘艇",
      role: "基本積載量200で小惑星を採掘 · 襲撃艦隊には参加しません",
      pitch: "移動する小惑星へ向かい、採掘物を生産施設に持ち帰ります。襲撃や惑星間輸送には使えません。",
      detail: "研究前は各惑星で採掘船を2隻保有できます。採掘船貨物室レベル3で3隻目の枠が開きます。積載時の帰路は往路の半分の速度です。掘削塔と研究が積載量を増やし、掘削塔は速度も上げます。採掘船は格納庫を使用しますが、惑星の防衛では戦いません。",
    },
    SHIELD: {
      name: "ヴァンガード",
      tag: "前線を支える",
      role: "最も頑丈な軍艦です。前面をシールドが守り、近くの敵はこの艦を狙います。",
      pitch: "最初の攻撃を受け止め、後ろの艦が撃てるようにします。速度は遅く、シールドは背面を守りません。",
      detail: "ヴァンガードの費用は標準的な軍艦の2倍ですが、格納庫は1枠しか使いません。装甲が小さな攻撃を弱めます。ディスラプターのパルスはシールドと装甲をはがします。",
    },
    SNIPER: {
      name: "スナイパー",
      tag: "長距離の重い一撃",
      role: "最も長い射程から、届く範囲で最も頑丈な敵に重い一撃を撃ちます。",
      pitch: "重い艦を遠くから罰します。敵に近づかれるとダメージが下がり、すぐに倒れます。",
      detail: "スナイパーは距離を保ち、船体とシールドが最も多い敵を狙います。速い艦はそれでも近づけます。前にヴァンガードを置きましょう。",
    },
    ASSASSIN: {
      name: "アサシン",
      tag: "隠れて後衛を狩る",
      role: "側面に隠れ、敵の後衛を攻撃します。最初の一撃は威力が高くなります。",
      pitch: "前線の後ろにいるスナイパー、ボマー、メディックに届きます。見つかるとすぐに倒れます。",
      detail: "アサシンは攻撃したとき、または敵が見える距離まで近づいたときに姿を現します。ヴァンガードとソーン砲台は早く見つけます。軍艦で最も速い航行をスウォームと分け合います。",
    },
    SWARM: {
      name: "スウォーム",
      tag: "5機の高速ドローン",
      role: "スウォームは、最も近い敵に突撃する5機の高速ドローンの群れです。",
      pitch: "小さな攻撃の連続で1隻の艦を圧倒します。範囲攻撃は複数のドローンを同時に撃ちます。",
      detail: "スウォームはドローン1機につき1枠、計5枠の格納庫を使います。各ドローンはすぐに落ち、ボマーとソーン砲台に数を減らされます。失ったドローンは群れへのダメージとして数えます。",
    },
    BULWARK: {
      name: "ブルワーク",
      tag: "厚装甲の近接壁",
      role: "固定値の厚い装甲で小口径の連射を弾き、至近の敵2体を同時に薙ぎ払う重艦です。",
      pitch: "スウォームの突撃を抑え込みます。スナイパーの重い一撃やシュレッダーの腐食に弱いです。",
      detail: "バリアの代わりに固定装甲を持ち、各被弾から一定値を差し引きます。連射は弾かれますが、単発の重火力は貫通します。",
    },
    SHREDDER: {
      name: "シュレッダー",
      tag: "装甲を溶かす支援艦",
      role: "中距離から腐食範囲攻撃を放ち、周囲の敵の固定装甲を一時的に削ります。",
      pitch: "装甲艦をスウォームの連射にさらします。単体では打たれ弱く直接火力も控えめです。",
      detail: "単独で前線を破ることはできませんが、ブルワークの装甲を溶かすことでスウォームを致命的にします。中距離の帯で護衛しましょう。",
    },
    BOMBER: {
      name: "ボマー",
      tag: "遠距離の範囲攻撃",
      role: "着弾点の周りのすべての艦に当たる砲弾を、最も密集した敵の集団に撃ちます。",
      pitch: "密集した艦隊、ドローン、砲台に強く、敵に近づかれると弱くなります。",
      detail: "ボマーは遠くからゆっくり撃ちます。砲弾が届くまで時間がかかるため、速い艦は爆発を避けられます。先にヴォルテックスで敵を集めることができます。",
    },
    REPAIR: {
      name: "メディック",
      tag: "戦闘中に艦を修理",
      role: "近くの傷ついた味方の船体とシールドを回復します。自身の武器は弱いです。",
      pitch: "前線を長く持ちこたえさせます。長い戦闘ではエネルギーが尽きます。",
      detail: "メディックは射程内で最も傷ついた味方を修理します。前線の後ろに留まり、そこでアサシンに狙われます。",
    },
    VORTEX: {
      name: "ヴォルテックス",
      tag: "敵を引き寄せて減速",
      role: "近くの敵を中心へ引き寄せ、減速させる重力井戸を開きます。",
      pitch: "散らばった艦をボマーのために集め、速い襲撃艦をその場に留めます。自身のダメージは低いです。",
      detail: "重力井戸は数秒続きます。地上砲台は固定されており、引き寄せられません。ヴォルテックスは遠距離から撃ち、近づかれるとすぐに倒れます。",
    },
    EMP: {
      name: "ディスラプター",
      tag: "シールドと装甲をはがす",
      role: "シールドを焼き、装甲を砕き、一瞬だけ武器を沈黙させるエネルギーパルスを撃ちます。",
      pitch: "ヴァンガードとイージスのドームを艦隊の他の艦に開きます。シールドも装甲もない艦にはほぼ効きません。",
      detail: "ディスラプターはシールドや装甲を持つ艦を狙います。そのパルスは通常の射撃よりイージスのドームに強く当たります。自身のダメージは低いです。",
    },
    HUNTER: {
      name: "ハンター",
      tag: "軽量艦を狩る",
      role: "敵艦を優先して狙い、軽量艦に大きなダメージを与える高速迎撃艦です。",
      pitch: "スウォーム、スナイパー、アサシン、ボマーを切り裂きます。建物やバリアには弱いです。",
      detail: "ハンターは建物より先に近くの艦を追い、軽量艦に強い打撃を与えます。重量艦の護衛や範囲攻撃で抑えられます。",
    },
    GUARDIAN: {
      name: "ウォーデン",
      tag: "ドームで味方を守る",
      role: "味方艦のそばに留まり、周囲に防護ドームを張る重量護衛艦です。",
      pitch: "ドームの中のスナイパーやボマーは外からの砲火から守られます。自身の攻撃力は低めです。",
      detail: "ウォーデンは最も砲火を浴びている味方のそばへ移り、ドームを張ります。ドームは外からの射撃を止めますが、中に入った敵は自由に撃てます。消耗したドームはしばらく消え、EMPを受けるとすぐに落ちます。",
    },
    LANCER: {
      name: "ランサー",
      tag: "重量艦を貫く",
      role: "遠距離から重量艦と防衛砲塔を打ち抜く長射程の貫通艦です。",
      pitch: "シールド、ウォーデン、ボルテックス、EMP艦を砕きます。軽量艦の群れやハンターには弱いです。",
      detail: "ランサーは遠距離から遅く重い貫通射撃を放ちます。装甲の厚い艦や砲塔を崩しますが、速い軽量艦に押されます。",
    },
    HOOK: {
      name: "グラップラー",
      tag: "標的を味方の列へ引き寄せる",
      role: "ケーブルで艦を捕まえ、味方の列へ引き寄せる艦です。",
      pitch: "後列のスナイパーやリペアを前へ引き出します。密集した前列やスウォームにはケーブルを無駄にします。",
      detail: "ケーブルは進路上の最初の艦体をつかみます。捕まった艦は撃ち続けます。グラップラーが落ちるとケーブルは切れます。",
    },
    MIRROR: {
      name: "ミラー",
      tag: "射撃を返す",
      role: "正面のシールドで長射程の直射を返す頑丈な艦です。",
      pitch: "スナイパーとランサーに強く、横から来るハンター、アサシン、ボマーに弱いです。",
      detail: "守るのは正面だけです。近距離の射撃、爆発、打撃は返せず、シールドが削られます。",
    },
    COLOSSUS: {
      name: "コロッサス",
      tag: "前方の扇形をビームでなぎ払う",
      role: "長いチャージの後、広い扇形をビームでなぎ払う最大の艦です。",
      pitch: "密集した艦隊と建物を焼きます。近づいた速い艦には旋回が間に合いません。",
      detail: "なぎ払う範囲はチャージ中に表示されます。範囲の外にいる艦には当たりません。",
    },
  },

  resource: {
    alloy: "合金",
    crystal: "クリスタル",
    deuterium: "重水素",
  },

  /** The four things a season can hand you, announced the moment they open. */
  unlock: {
    TELESCOPE: {
      title: "望遠鏡 ロック解除",
      body: "アップリンク と 望遠鏡 は、より遠くの動きを識別し、1 つの惑星を観察できるようにします。",
    },
    RADAR: {
      title: "レーダー ロック解除",
      body: "アップリンク および レーダー はプローブをキャッチします。 L1 からその円は、あなたを狙った脅威の到着時刻も示します。",
    },
    EXPLORER: {
      title: "エクスプローラーのロックが解除されました",
      body: "探査機を送り、対象の艦隊と資源を調べましょう。報告には推定値が含まれる場合があります。対象が探査を検知する可能性もあります。",
    },
    VEIL: { title: "ヴェール ロック解除", body: "あなたの艦隊のステータスは、誰が見ても UNKNOWN と表示されます。" },
  },
} as const;

/** WHAT YOU GET IF YOU PRESS IT. */
export const gains = {
  rangeUnits: "{{count}} ユニット",
  /** A building card's range, where the unit word does not fit the line (G2-b). */
  rangeShort: "{{count}}",

  core: {
    label: "天井を構築する",
    level: "L{{level}}",
    releases_one: "{{count}} でブロックされていたアップグレードをリリース",
    releases_other: "{{count}} でブロックされていたアップグレードをリリースします",
    raisesCap: "建物のレベル天井を上げる",
  },
  hangar: {
    label: "艦隊の収容枠",
    value: "{{room}}枠",
    none: "格納庫なし",
    ceiling: "最大レベルで {{room}}枠まで",
  },
  refinery: {
    label: "合金/時間",
    rate: "{{amount}}/h",
    storage: "ストレージ {{now}} → {{next}}",
  },
  extractor: {
    label: "1 時間あたりのクリスタル",
    rate: "{{amount}}/h",
    storage: "ストレージ {{now}} → {{next}}",
  },
  vault: {
    label: "貯蔵庫の深さ",
    value: "{{store}}h 貯蔵庫 · {{safe}}h 保護されています",
    brief: "{{store}}時間",
  },
  shipyard: {
    timeLabel: "建造時間",
    timeReduced: "{{percent}}短縮",
    scope: "艦船と地上防衛に適用。レベル{{from}}から{{to}}への強化の効果です。",
    rowNote: "各割合は前のレベルとの比較です。",
    unlocksHull: "造船所の条件を達成：{{hull}}。研究も必要な場合があります。",
  },

  telescope: {
    slotsLabel: "観察できる惑星",
    rangeLabel: "どこまで見えるか",
    maxed: "トップレベル: {{slots}} 時計スロットと {{range}} ユニットの可動接触照準器。銀河を越えるほどの",
    reachAndCooldown: "が {{range}} に達しました · スロットが {{hours}}h に再調整されます",
    nextSlot: "次のレベルでは {{ordinal}} スロットが追加されます",
    ordinalSecond: "2番目",
    ordinalThird: "3番目",
    ordinalFourth: "4位",
    cooldown: "スロットが {{hours}}h で再調整されます",
  },
  radar: {
    scansLabel: "スキャンを検出します",
    scansNo: "いいえ",
    scansYes: "はい",
    scansBearing: "はい、ベアリング付き",
    sweepLabel: "接触エリア・時限警告",
    sweepNone: "なし",
    reaches: "{{sense}} 連絡先 (ETA なし) · {{warn}} 時間警告",
    maxed: "トップレベル。警告により、元の世界と正確な艦隊も明らかになります",
    l1: "探査の検知率を高めます。接近する艦隊がレーダー範囲内に入ると、到着の警告を表示します。",
    bearing: "L2 も接近方向を明らかに",
    interception: "L3 は、この世界にインターセプターチャージをロードさせます (アップリンク が必要)",
    estimate: "接近する部隊の大まかなサイズを早期に表示します",
    origin: "警告では、元のワールドと正確な艦隊の名前が示されます",
  },
  aegis: {
    label: "マックスシールド",
    unlocks: "ユニットがダメージを受ける前にダメージを吸収します。毎時間最大値の {{percent}}% を回復します。",
  },
  veil: {
    label: "望遠鏡を最大までブラインドします。",
    none: "なし",
    level: "L{{level}}",
    unlocks: "プローブの精度を 造船所 と同等の {{percent}} にカットします。",
  },

  foundry: {
    label: "時間当たりのリソース生産",
    now: "電流出力",
    next: "+{{percent}}%",
    unlocks: "この世界の合金、結晶、重水素の生産に適用されます",
  },
  uplink: {
    label: "望遠鏡 および レーダー",
    now: "ロック中",
    next: "解放",
    unlocks: "望遠鏡とレーダーはこのワールドにインストール可能です",
  },
  derrick: {
    label: "すべての プロスペクター は、",
    now: "1×",
    next: "{{factor}}×",
    unlocks: "探鉱者も {{factor}} 倍の速度で移動します",
  },
  beacon: {
    label: "艦隊の襲撃、移送、貿易、援助",
    now: "通常速度",
    next: "{{factor}}倍高速",
    unlocks: "アウトとバック — 守備を自宅から離れて行うことで、より短い時間枠を確保",
  },
  /** Every research row names the quantity or permission the player actually buys. */
  research: {
    powerLabel: "軍艦攻撃",
    powerScope:
      "艦隊内のすべての軍艦の攻撃力を高めます。輸送船と地上防衛には影響しません。",
    armorLabel: "船体強度",
    armorScope:
      "輸送船を含むすべての移動可能な艦船の最大船体耐久値と個別シールド容量を高めます。地上防衛には影響しません。",
    speedLabel: "艦隊速度",
    speedScope:
      "艦隊内のすべての船。混成艦隊は依然として、最も遅いメンバーの (改良された) 速度で飛行しています。探鉱者と探査機は影響を受けません。",
    engineeringLabel: "船体層アクセス",
    engineeringTier: "層 {{tier}}",
    engineeringScope:
      "Engineering I は Tier 3 を開き、Engineering II は Tier 4 を開きます。個々の船体には、電力、装甲、推進力、または重力チャージが必要になる場合もあります。",
    groundLabel: "地上防御力",
    groundScope: "{{bastion}}、{{harpoon}}、および {{thorn}} は、あなたが保持するすべてのワールドにあります。",
    yardLabel: "船の建造時間",
    robotsLabel: "構造構築時間",
    holdsLabel: "プロスペクター船倉",
    holdsScope: "軌道上の 採掘櫓 と乗算します。",
    cargoLabel: "襲撃貨物",
    cargoScope: "戦利品のみ — ワールド転送とマイニングは変更されません。",
    industrialLabel: "修理代金と時間",
    industrialScope: "修理ステーションのみ — 船の建造は変更されません。",
    refineryLabel: "製油所の天井",
    stockpileLabel: "ワールドごとのデス・スター",
    gridLabel: "ワールドごとの料金",
    /* A permission opens a door; drawing it as a ladder would invent a quantity. */
    opensLabel: "ロック解除",
    open: "開く",
    shut: "ロックされました",
    isotopeOpens: "同位体小惑星が選択可能な採掘ターゲットになります。",
    denseOpens: "船舶の推進研究が利用可能になります。",
    graviticOpens: "ヌリファイア の専門研究要件は満たされています。",
    lunarCaptureOpens: "自分の惑星に月を建設でき、保有する惑星上空の大きな戦闘で月が生まれることがあります。",
  },
  plant: {
    label: "重水素",
    value: "{{rate}}/h",
    storage: "燃料貯蔵庫 {{now}} → {{next}}",
  },
} as const;

/** The situation engine: what a competent player would be thinking about now. */
export const directives = {
  inboundTitle: "敵艦隊が接近中 · {{duration}}",
  inboundDetail:
    "奪われる可能性のある資源を使う、艦隊を出発させる、防衛を強化する方法があります。飛行中の艦船はこの惑星を防衛できません。",
  inboundAction: "今すぐ資源を使う",

  undefendedTitle: "この惑星に地上防衛はありません",
  undefendedDetail: "資源{{amount}}は襲撃で奪われる可能性があります。ソーンかバスティオンを建造すれば継続して防衛できます。",
  undefendedAction: "地上防衛を建造",

  exposedTitle: "資源{{amount}}が襲撃で奪われる可能性があります",
  exposedDetail: "貯蔵庫は襲撃から資源{{now}}を保護します。次のレベルでは{{next}}を保護します。",
  exposedAction: "貯蔵庫を強化",

  scannedTitle_one: "誰かがあなたをスキャンしました",
  scannedTitle_other: "{{count}} があなたに対してスキャンします",
  scannedDetail: "彼らはあなたのストックとディフェンスを学ぼうとしています。 ヴェール は、プローブが明らかにできる内容を減らします。",
  scannedAction: "ログを参照",

  windowTitle: "{{name}}の艦隊は出航中です",
  windowDetailUnknownJustNow: "たった今確認しました。帰還時刻は不明です。",
  windowDetailUnknown: "{{age}}前に確認しました。帰還時刻は不明です。",
  windowDetailEta:
    "あと約{{duration}}で帰還します。今、敵の惑星を守るのは残された戦力だけです。",
  windowAction: "攻撃の好機を確認",

  storageFullTitle: "{{amount}}を回収できません",
  storageFullDetail:
    "貯蔵庫が満杯のため、生産施設の資源を移せません。資源を使って空きを作ってから回収してください。",
  storageFullAction: "資源を使う",

  /** The card that carries the top directive. */
  kindThreat: "脅威",
  kindOpportunity: "機会",

  /** The fold. One word each way: the card is small enough that a label is the control. */
  hide: "隠す",
  show: "ショー",
} as const;

/** The seven kinds of news, turned into the sentences a player reads. */
export const notifications = {
  arenaShipReady: "司令官の艦が準備できました。格納庫を開いてください。",
  newcomerHourEnding: "創設の一時間：5倍生産の残りは{{time}}です。次の建設を今すぐ始めましょう。",
  newcomerHourEnded: "創設の一時間が終了しました。",
  newcomerHourSummary_one: "創設の一時間が終了：施設は合金{{alloy}}とクリスタル{{crystal}}を生産し、建設が{{count}}件完了しました。これからは通常の速度です。",
  newcomerHourSummary_other: "創設の一時間が終了：施設は合金{{alloy}}とクリスタル{{crystal}}を生産し、建設が{{count}}件完了しました。これからは通常の速度です。",
  arenaRepairReady: "司令官の艦の修理が完了しました。格納庫を開いてください。",
  arenaServiceReady: "司令官の艦の整備が完了しました。格納庫を開いてください。",
  arenaTeamShare: "チームの取り分が用意できました：{{loot}}。格納庫で受け取ってください。",
  arenaTeamShareReady: "チームの取り分が用意できました。格納庫で受け取ってください。",
  arenaSortieTowed: "接続が切れたため、司令官の艦はYarıkから曳航されました。",
  arenaSortieDead: "司令官の艦はYarıkで撃墜され、修理中です。",
  arenaSortieClosed: "司令官の艦が中にいるままYarıkが閉じました。艦は砕け散り、修理中です。",
  arenaSortieLoot: "積荷から失われたもの：{{loot}}。",

  incomingFallback: "艦隊が到着します。",
  incomingLanded: "が着陸しました",
  incomingEta: "到着予定時刻 {{minutes}} 分",
  incomingLandsIn: "が {{duration}} に着陸します",
  incomingHead: "到着艦隊 · {{clock}}",
  strategicIncomingHead: "戦略兵器入荷・{{clock}}",
  incomingEstimate: "推定 {{count}} 隻",
  incomingFrom: "から{{origin}}",
  incomingAdmiral: "司令官艦随伴：{{ship}} {{level}}",
  /** Which of the reader's own worlds is under the crosshair. Never a radar product. */
  incomingAt: "は {{world}} を対象としています",
  commanderAt: "{{username}} で {{planet}}",
  unknownCommander: "誰か",
  raidedBy: "レイダー: {{origin}} ·",
  composition: "{{count}} {{hull}}",
  join: " · ",

  raidedFallback: "襲撃されました。",
  repelledHead: "レイド撃退 · {{cost}}",
  repelledLost: "{{count}} 保持を失いました",
  repelledTheirs: "{{count}} 個が破壊されました",
  raided: "襲撃 · {{detail}}",
  raidedWorks: "は {{time}} よりも低く動作します",
  raidedTaken: "−{{amount}} が取得されました",
  raidedLost_one: "{{count}} ユニットが失われました",
  raidedLost_other: "{{count}} ユニットが失われました",
  dockedClause_one: "{{count}} 修理ステーションに発送",
  dockedClause_other: "{{count}} は修理ステーションに発送されます",
  patchedClause_one: "{{count}} パッチは無料です",
  patchedClause_other: "{{count}} パッチは無料です",
  damagedClause_one: "{{count}} が破損しています",
  damagedClause_other: "{{count}} が破損しています",
  radiationLostAll_one: "放射線により船が破壊されました {{way}}",
  radiationLostAll_other: "放射線によりすべての {{count}} 船が破壊されました {{way}}",
  radiationLost_one: "放射線破壊 {{count}}船 {{way}}・{{left}}飛行",
  radiationLost_other: "放射線破壊 {{count}}船 {{way}}・{{left}}飛行",
  radiationWay: "途中です",
  radiationWayTo: "{{name}} へ向かう途中",
  raidedNothing: "襲撃されました · 彼らは何も得られませんでした",
  /** Taktik geri çekilme, defender: the ships ran, or the tank could not lift them. */
  raidedEscaped_one: "{{count}} 船が離陸しました",
  raidedEscaped_other: "{{count}} 船が離陸しました",
  raidedStranded_one: "タンクは {{count}} 船を持ち上げることができませんでした",
  raidedStranded_other: "タンクは {{count}} 船を持ち上げることができませんでした",
  /** Taktik geri çekilme, raider: the line emptied — nothing about what it held. */
  raidTargetFled: "彼らの船は離陸しました",

  raidResultFallback: "襲撃は解決されました。",
  raidWiped: "{{target}} 保持 · あなたの艦隊は破壊されました · {{count}} 隻の船が失われました",
  raidResult: "{{grade}} で {{target}} · {{detail}} · {{count}} 船舶が失われました",
  raidNothing: "何も取得されませんでした",
  spoilAlloy: "+{{amount}} 合金",
  spoilCrystal: "+{{amount}} クリスタル",
  spoilDeuterium: "+{{amount}} 重水素",
  /** What a raid's Garbage Collectors lifted off the wreck — never counted as loot. D200. */
  spoilSalvage: "+{{amount}} サルベージ",

  fleetFallback: "艦隊は帰国しました。",
  fleetHomeLooted: "艦隊本拠地{{where}} · {{count}} 船 · +{{amount}} 略奪されました",
  fleetHomeEmpty: "艦隊ホーム{{where}}・{{count}}船・手ぶら",
  rocketHomeLooted: "貨物ロケット帰還{{where}} · +{{amount}} 略奪",
  rocketHomeEmpty: "貨物ロケット帰還{{where}} · 残った艦なし・手ぶら",
  fleetHomeRecalled: "艦隊の本拠地{{where}} · {{count}} の船 · 攻撃前にコールバックされました",
  /** Nothing looted, but the collectors' salvage follows it — so not "empty-handed". */
  fleetHomeBare: "艦隊本拠地{{where}}・{{count}}艦",
  /**
   * THE MERCHANT'S OWN HOMECOMING. D166.
   *
   * A swap is not a raid, so it never borrows the plunder wording — and a
   * convoy that bought nothing is a different fact from a fleet that found
   * nothing, which is why the empty case has its own line.
   */
  tradeHome: "護送隊ホーム · {{count}} 船 · {{landed}} 購入",
  tradeHomeEmpty: "護送船団ホーム · {{count}} 船 · 何も購入されていません",
  /**
   * THE PIRATE LANE HAS ITS OWN HOMECOMING AND ITS OWN EMPTY TRIP. D177.
   *
   * A pirate is not a commander: there is no world to come back FROM by name
   * and no ledger that moved, so these never borrow the raid's wording. And a
   * flight that arrived at nothing is a different fact from one that fought and
   * lost — it names what was gone and how many craft are turning back, and never
   * who got there first.
   */
  targetGonePirate: "海賊 {{callsign}} はすでに破壊されました · {{count}} 船は引き返します",
  targetGoneAsteroid: "あなたが到着する前に岩は剥ぎ取られました · {{count}} ドリルが引き返します",
  targetGoneDebris: "残骸フィールドはすでにきれいに拾われました · {{count}} ドリルが引き返す",
  pirateHome: "レイダーの本拠地 · {{count}} 船 · +{{amount}} 略奪",
  pirateHomeEmpty: "レイダーズ ホーム · {{count}} 船 · 手ぶら",
  pirateHomeRecalled: "レイダーズ ホーム · {{count}} 船 · 交戦前に呼び戻し",
  pirateHomeBare: "レイダース ホーム · {{count}} 船",
  pirateHomeTowed_looted: "襲撃者の本拠地 · {{count}} 船 · +{{amount}} 略奪 · {{hull}} 捕獲",
  pirateHomeTowed_empty: "レイダーのホーム · {{count}} 船 · {{hull}} 捕獲",
  fleetFrom: "（{{origin}}から）",
  probeLost: "あなたの探査機は失われました · その飛行は完了できませんでした",
  recalled: "{{count}} クラフトが返送されました · フライトを完了できませんでした",
  miningRecalledHome: "{{count}} プロスペクターズ ホーム · リコール完了",
  transferReturningCapacity: "{{target}}から戻る転送・目的地の定員が満たされたフライト",
  transferReturningOwnership: "{{target}}から戻ってきた転送 · 飛行中に世界が交代しました",

  salvageWord: "サルベージ",
  oreWord: "鉱石",
  haulWasted: "{{what}} ホーム · 利用可能な容量がありません · {{amount}} は破棄されました",
  haulNothing: "{{what}} 家に帰ります · 持っていくものは何もありません",
  haulPartly: "{{what}} ホーム · {{landed}} · {{amount}} 紛失、フル動作",
  haul: "{{what}} ホーム · {{landed}}",

  scanDetected: "スキャンが検出されました。誰かがあなたの世界に関する情報を収集しています。",
  scanShotDown: "プローブ防衛砲台が{{world}}の上空でプローブを撃墜しました（計{{count}}機）。誰かがあなたを探っています。",

  probeFallback: "プローブがホームにあります。その報告書は読みやすい。",
  probeHome: "プローブホーム・{{target}} が読み取り可能です{{caught}}",
  probeCaught: "· 彼らはそれを捕まえました",
  probeShotDown: "プローブは{{target}}の上空で撃墜されました · そこにはプローブ防衛砲台があります",

  unlock: "{{title}} — {{body}}",
  deathStarFallback: "デス・スター攻撃の結果が確定しました。",
  deathStar: {
    FIRST_STRIKE: "EMP 衝撃 · イージス が排出されました。地上防衛は1時間オフライン",
    CAPTURED: "デス・スター 衝撃・コロニー捕獲",
    INEFFECTIVE: "デス・スター 影響・影響なし",
    MOON_CRACKED: "デス・スター 衝撃・月に亀裂。ゲートとスキャンは3時間停止",
    MOON_DESTROYED: "デス・スター 衝撃・月が砕け散りました",
  },
  colonyCaptured: "コロニーは確保されました · 占領保護は有効です",
  colonyAbandoned: "{{planet}}を放棄しました · 植民地は中立になりました",
  colonyAbandonedUnnamed: "植民地を放棄しました · 中立になりました",
  colonyLost: "{{planet}}が離脱し、中立になりました",
  colonyLostUnnamed: "植民地が離脱し、中立になりました",
  colonyLostShips_one: "駐留していた{{count}}隻の艦が失われました",
  colonyLostShips_other: "駐留していた{{count}}隻の艦が失われました",
  deathStarColony: "EMP着弾 · 植民地の忠誠度 {{before}}% → {{after}}%",
  deathStarSeceded: "EMP着弾 · 植民地が離脱し、中立になりました",
  colonyFault: "{{planet}} · {{fault}}",
  colonyLoyalty: "{{planet}} が滑っています — {{count}} のものが壊れており、{{time}} で独立を宣言します。駐留艦隊も一緒に失われます。",
  settlementLost: "入植競争に敗れました · クーリエと貨物が帰還中です",
  interceptedDefended: "あなたのグリッドは デス・スター {{range}} ユニットを破壊しました。",
  interceptedLost: "あなたの デス・スター は目標まで {{range}} ユニット手前で破壊されました。",
  interceptedFallback: "デス・スター は飛行中に破壊されました。",
  asteroidShowerStarted: "銀河で小惑星シャワーが始まりました。",
  asteroidShowerEnded: "小惑星シャワーは終了しました。小惑星の出現は通常に戻りました。",
  tradeShipStarted: "貿易船が銀河にあります · {{alloy}} 合金 = 1 重水素。",
  tradeShipEnded: "貿易船が銀河を去りました。",
  intergalacticConvoyStarted: "銀河間輸送船団が銀河を横断中です。",
  intergalacticConvoyEnded: "銀河間輸送船団が出発しました。",
  intergalacticConvoyResult: "輸送船団への攻撃結果が確定・{{resources}}・報酬の艦船：{{ships}}・帰還中。",
  intergalacticConvoyHome: "護送隊がホームを攻撃 · {{resources}} · 賞品: {{ships}}。",
  intergalacticConvoyNoResources: "リソースがありません",
  intergalacticConvoyNoShip: "船なし",
} as const;

/**
 * TIME AND NUMBERS.
 *
 * Format primitives rather than sentences: the unit letters a countdown is built
 * from, and the two words that carry a reading's age. Everything here is read by
 * `lib/time.ts`, which is called from a dozen surfaces and must say the same thing
 * on every one of them.
 */
export const units = {
  now: "現在",
  live: "ライブ",
  ago: "{{duration}}前",
  imminent: "今すぐ",
  todayAt: "今日 {{time}}",
  yesterdayAt: "昨日 {{time}}",
  hoursMinutes: "{{h}}時間{{m}}分",
  hours: "{{h}}時間",
  minutesSeconds: "{{m}}分{{s}}秒",
  hoursMinutesSeconds: "{{h}}時間{{m}}分{{s}}秒",
  seconds: "{{s}}秒",
  daysHours: "{{d}}日{{h}}時間",
  minutes: "{{m}}分",
  /** Which BCP-47 locale groups thousands and formats decimals. */
  numberLocale: "ja-JP",
  thousands: "{{value}}K",
  millions: "{{value}}M",
  percent: "{{value}}%",
  times: '{{value}}×',
  rangeJoin: "–",
  plus: "+",
  minus: "−",
} as const;
