/**
 * DİSK VE ÜZERİNDEKİ HER ŞEY — galaksinin kendi çerçevesi, komutan sayfası ve
 * "bu ne, ben bunun hakkında ne biliyorum" sorusunu cevaplayan odak şeridi.
 *
 * Odak şeridindeki sınır cümleleri bu oyunun kalbi: oyuncuya neyi GÖREMEDİĞİNİ
 * söylerler. O yüzden hepsi düz ve net kurulur — "bu okumada yok" gibi bir kalıp
 * tek bir yerde belirlenir ve her yerde aynı biçimde tekrarlanır, ki oyuncu
 * sınırın nerede olduğunu ezberleyebilsin.
 */

export const galaxy = {
  settlementAway: "{{world}} için yerleşim görevi yola çıktı",
  /** Çekirdek kademe atladı: haritada dünyanın üstünde (owner, 2026-11-13). */
  coreTierUp: "Kademe {{tier}}",
  coreTierUpLine: "Daha gelişmiş rakiplerle karşılaşabilirsin",
  /** The base game: a Command Center level reached, and the lowest base it may raid (owner 2026-12-22). */
  baseLevelUp: "Komuta Merkezi {{level}}",
  baseLevelUpLine: "KM {{km}} ve üstü üslere saldırabilirsin",
  deathStarAway: "Ölüm Yıldızı {{world}} yönüne fırlatıldı",
  onlineToday: "24 saatte <0>{{count}}</0> çevrimiçi",
  worlds: "{{count}} gezegen",
  fleetAway_one: " · {{count}} filo dışarıda",
  fleetAway_other: " · {{count}} filo dışarıda",
  rocks_one: " · {{count}} kaya",
  rocks_other: " · {{count}} kaya",
  pirates_one: " · {{count}} korsan",
  pirates_other: " · {{count}} korsan",
  wrecks_one: " · {{count}} enkaz",
  wrecks_other: " · {{count}} enkaz",
  targetRock: "{{amount}} cevher · {{crystal}} kristal",
  targetAway: "{{duration}} uzakta",
  targetResources: "{{amount}} kaynak kaldı",
  targetMinutes: "{{count}} dk kaldı",
  asteroidShower: 'Asteroid yağmuru',
  asteroidShowerStatus: 'Oluşma ×{{multiplier}} · {{remaining}} kaldı',
  intergalacticConvoy: 'Galaksilerarası Konvoy',
  intergalacticConvoyStatus: 'Galaksiyi geçiyor · {{remaining}} kaldı',
  openIntel: "İstihbarat",
  /**
   * THE PLANET GLYPH IS A CAMERA MOVE NOW, AND THE SHEET HAS ITS OWN MARK. D163.
   *
   * `openWorlds` is gone with the tap that opened a list from a glyph that looked
   * like "go to my planet"; the list itself is the transfer sheet and is named
   * for what a commander opens it to DO.
   */
  goHome: "Aktif gezegenine yakınlaş",
  openTransfer: "Dünyaların arasında aktarım",
  /* Disk başlığının altındaki iki sensör anahtarı. Yalnızca `aria-label`. */
  showTelescope: "Teleskop menzilini göster",
  hideTelescope: "Teleskop menzilini gizle",
  showRadar: "Radar menzilini göster",
  hideRadar: "Radar menzilini gizle",
  eventsGuide: {
    open: "Galaksi etkinliklerini göster",
    eyebrow: "Haftalık takvim",
    title: "Galaksi etkinlikleri",
    intro: "Hafta içi ve hafta sonu tekrarlanan etkinliklerin saatleri burada.",
    timeZone: "Senin saatin ({{zone}})",
    nextLabel: "Sıradaki etkinlik",
    nextUpcoming: "{{event}} · {{duration}} sonra",
    dayShift: "Günler galaksinin takvimine (Türkiye) göre. +1 senin için ertesi gün, −1 bir önceki gün demek.",
    nextDay: "ertesi gün",
    previousDay: "önceki gün",
    event: {
      ASTEROID_SHOWER: "Asteroid Yağmuru",
      TRADE_SHIP: "Ticaret Gemisi",
      INTERGALACTIC_CONVOY: "Galaksilerarası Konvoy",
      ASTERIUM_STORM: "Asteryum Fırtınası",
      RIFT_HOUR: "Yarık Saati",
    },
    dailyNote: "Hafta içi Pazartesi–Cuma, hafta sonu Cumartesi–Pazar. Saatler Türkiye saatidir.",
    days: {
      WEEKDAY: "Hafta içi",
      WEEKEND: "Hafta sonu",
      EVERY_DAY: "Her gün",
    },
    asteroid: {
      title: "Asteroid Yağmuru",
      lead: "Yağmur boyunca kayalar katlanarak doğar; en yoğunu ilk dakikalar.",
      summary: "Normal oluşma oranı, aktif nüfus başına saatte {{rate}} asteroiddir. Yağmur bu oranı etkinlik boyunca katsayısıyla çarpar. Ek kayaların yarısı ilk {{frontMinutes}} dakikaya dağıtılır. Kayalar tükenene veya süreleri dolana kadar kalır. Yağmur dışında galakside aynı anda son {{window}} dakikada oyunda olan oyuncu sayısından fazla kaya bulunmaz; korsan filoları için bu sınır her zaman geçerlidir.",
    },
    trade: {
      title: "Ticaret Gemisi",
      summary: "Galakside beliren gemiyi seç, kaynaklarını ihtiyacın olan kaynağa dönüştür.",
      rate: "Sabit kur: 32 Alaşım = 16 Kristal = 1 Döteryum.",
    },
    convoy: {
      title: "Galaksilerarası Konvoy",
      summary: "Geçiş sırasında konvoya filo gönder; ateş gücüne göre dünyanın 4 saatlik üretimine kadar kaynak ve gemi kazanma şansı elde et.",
      note: "Konvoy karşılık vermez; filon kayıp vermez. Her dünya aynı geçişe bir kez akın edebilir.",
    },
    rift: {
      title: "Yarık Saati",
      summary: "Yarık günde iki kez açılır: Yarık Saati'nde ve Asteryum Fırtınası'nda. Yarık Saati'nde Asteryum çıkmaz; madenler ve rakipler her zamanki gibi.",
      note: "Saat bitince giriş kapanır. İçeridekilerin çıkmak için {{minutes}} dakikası var; sonra içeride kalan her gemi parçalanır ve ambarı kaybolur.",
    },
    storm: {
      title: "Asteryum Fırtınası",
      summary: "Fırtına boyunca Yarık'ta Asteryum taşları belirir. Bir çıkış kapısından getirdiğin her taş Asteryum stokuna yazılır; günlük sınır onu durdurmaz.",
      note: "Bir taşa 500 m yaklaşınca bir ok yönünü gösterir. Ölürsen ambarındaki Asteryum da saçılır. Asteryum Sentez Laboratuvarı'nda kapsüle dönüşür.",
    },
  },
  openResearch: "Araştırma",
  openClan: "Klan",
  kindCapital: "Ana gezegen",
  kindVessel: "Ana gemi",
  kindColony: "Koloni",
  kindNeutral: "Tarafsız · {{tier}}. kademe",
  /** A world nobody has surveyed. The only honest thing to print about it. D127. */
  /** Hatırlanan dünyanın alt satırı: kaydın kendisi ve kaç yaşında olduğu. D151. */
  recordAge: "Kayıt · {{age}}",
  unsurveyed: "Keşfedilmemiş",
  owned: "Senin",
  clanmate: "Klan arkadaşın",
  rival: "Rakip",
  recovery: "Toparlanma açığı",
  emp: "EMP kesintisi",
  claimOpen: "Hak açık",
  claimMine: "Öncelik sende",
  claimPriority: "Öncelik akıncıda",

  harvestAway: "{{count}} gemi kalktı · enkaza {{minutes}} dk",
  miningAway: "{{count}} gemi kalktı · kayaya {{minutes}} dk",

  panelPlanetEyebrow: "Gezegenin",
  panelCommanderEyebrow: "Komutan",
  panelIntelEyebrow: "Bildiklerin",
  panelIntelTitle: "İstihbarat",

  commander: {
    galaxyLabel: "Galaksi",
    galaxyUnknown: "—",
    endsLabel: "Sezonun bitmesine",
    endsUnknown: "—",
    wipeNote: "Sezon bitince her galaksi baştan başlar.",
    signOut: "Çıkış yap",
  },
} as const;

/**
 * ELİNDEKİ DÜNYALARIN LİSTESİ. T3.
 *
 * `galaxy`'nin dünya sözcüklerinin tekrarı değil, kendi ad alanı: burası
 * basılabilen bir satırda başkent diyor, disk ise bir altyazıda. İkisi ayrışmakta
 * serbest olmalı — D55.
 */
export const worlds = {
  eyebrow: "Elindekiler",
  title: "Dünyaların",
  /** Listenin kendi adı; yoksa satırlar adsız üç düğme olur. */
  list: "Dünyaların",
  active: "Etkin",
  kindCapital: "Ana gezegen",
  kindColony: "Koloni",
  craft_one: "{{count}} gemi",
  craft_other: "{{count}} gemi",
  bays: "Rampa",
  sendTitle: "Kolay Aktarım",
  /** Tek cümlenin iki ucu ve onu işleyen düğme. Etiketler yalnızca ekran okuyucu için. D163. */
  sendFrom: "Nereden",
  sendTo: "Nereye",
  swap: "Yönü çevir",
  send: "Aktar",
  /** Satırdaki iki resmin ekran okuyucu karşılığı. */
  store: "{{resource}}: {{cap}} kapasitenin {{amount}} kadarı",
  baysReading: "{{total}} uçuş yuvasının {{used}} tanesi dolu",
  alloy: "Alaşım",
  crystal: "Kristal",
  deuterium: "Döteryum",
} as const;

export const focus = {
  shellLabel: "{{title}} — odak",
  clear: "Seçimi bırak",

  unknown: "Bilinmiyor",

  planet: {
    transfer: "Aktar",
    settle: "Koloni kur",
    settleNeedSlot: "Koloni kur · koloni yuvası dolu",
    settleNeedBay: "Koloni kur · uçuş rampaları dolu",
    settleNeedCourier: "Koloni kur · 2 Kurye gerekli",
    settleNeedAlloy: "Koloni kur · Alaşım eksik",
    settleNeedCrystal: "Koloni kur · Kristal eksik",
    settleNeedFuel: "Koloni kur · Döteryum eksik",
    settleTooLate: "Koloni kur · zamanında varamaz",
    settleNeedPriority: "Koloni kur · öncelik akıncıda",
    settleRecovering: "Koloni kur · ana dünya toparlanıyor",
    settleWhy: {
      recovering: "Dünyan toparlanıyor; şu an buradan filo kalkamaz.",
      colonyCore: "Sonraki koloni için Komuta Çekirdeği {{required}} gerekli · şu an {{current}}",
      colonyMax: "Tutulabilecek en fazla koloniye sahipsin: {{max}}.",
      flightBay: "Tüm uçuş rampaları dolu; bir filo inince kurabilirsin.",
      courier: "{{need}} Kurye gerekli · burada {{have}}",
      alloy: "{{need}} Alaşım gerekli · burada {{have}}",
      crystal: "{{need}} Kristal gerekli · burada {{have}}",
      fuel: "{{need}} Döteryum gerekli · burada {{have}}",
      tooLate: "Buradan kalkan Kuryeler yarış kapandıktan sonra varır.",
      priority: "Öncelik bitene kadar yalnız akıncı inebilir. {{wait}} sonra gönderirsen Kuryelerin öncelik biterken iner.",
    },
    settlementConfirm: {
      eyebrow: "Koloni yarışı",
      unsurveyedTitle: "Bu dünyada koloni kur",
      race: "Geçerli 2 Kurye'yi ilk ulaştıran oyuncu gezegeni alır.",
      priorityMineFirst: "Öncelik sende: Kuryelerin öncelik bitmeden iner, kimse senden önce inemez.",
      priorityMineLate: "Kuryelerin önceliğin bittikten sonra iner; o andan sonra ilk geçerli varış kazanır.",
      noRecall: "Koloni gemileri geri çağrılamaz.",
      ifWin: "Kazanırsan",
      winSpent: "Kuruluş bedeli harcanır; koloni şununla açılır:",
      winUnread: "Kuruluş bedeli harcanır; koloni kendi kademesinin stoğuyla açılır.",
      ifLose: "Kaybedersen",
      loseBack: "Kuryelerin ve kuruluş bedelin geri döner; harcanan yakıt dönmez.",
      priorityEnds: "Önceliğin biter",
      line: "Varış {{arrives}} · yarış {{closes}} sonra biter",
      linePriority: "Varış {{arrives}} · önceliğin {{priority}} sonra biter · yarış {{closes}} sonra biter",
      transports: "Koloni gemileri",
      foundingCost: "Kuruluş bedeli",
      cargoValue: "{{alloy}} Alaşım · {{crystal}} Kristal",
      stockValue: "{{alloy}} Alaşım · {{crystal}} Kristal · {{deuterium}} Döteryum",
      fuel: "Uçuş yakıtı",
      arrives: "Varış süresi",
      closes: "Yarışın bitmesine",
      confirm: "Koloni gemilerini gönder",
      confirming: "Gönderiliyor…",
    },
    deathStar: "Ölüm Yıldızı",
    deathStarStrike: "Ölüm Yıldızı · EMP darbesi",
    /** The Death Star as a folding section of the panel, beside the radiation strike (owner, 2026-10-16). */
    deathStarSection: {
      title: "Ölüm Yıldızı saldırısı",
      hold: "Ölüm Yıldızı fırlat",
    },
    strikeReady: "{{ready}} hazır",

    /**
     * DARBENİN İKİNCİ VURUŞU. Sahip raporu: *"yanlışlıkla"*.
     *
     * Bir komutanın yaptığı en pahalı tek eylem, silahı tüketiyor ve komşusu sıradan
     * bir akın olan dört düğmelik bir sırada tek levha olarak duruyordu. DÜNYAYI
     * adıyla söyler, çünkü yanlış dokunuş onu yanlış dünyaya yollar; ve roketi
     * savunmak yerine karartmayı söyler — darbenin ne yaptığı anlatısı, onu üreten
     * tezgâhın yanına aittir.
     */
    strikeConfirm: {
      eyebrow: "Taktiksel EMP darbesi",
      title: "{{world}} savunmasını bastır",
      lead: "Ölüm Yıldızı vuruşta tükenir ve geri çağrılamaz.",
      outage: "EMP kesintisi",
      keeps: "Aegis sıfırlanır ve 1 saat dolmaz. Yer savunmaları bu 1 saat içinde savaşa girmez.",
      keepsColony: "Koloni {{loss}} sadakat kaybeder ve 1 rastgele arıza alır. Sadakati 100 olan koloni art arda {{hits}} isabette düşer ve tarafsız olur.",
      origin: "Kalkış",
      originRead: "{{world}} · {{ready}} hazır",
      commit: "EMP’yi fırlat",
      loyalty: "Koloni sadakati",
      loyaltyRead: "%{{value}} · {{hits}}",
      hits_one: "bu isabet düşürür",
      hits_other: "{{count}} isabet",
      loyaltyUnknown: "Bilinmiyor — önce sonda gönder",
      charges: "Önleyici şarj",
      chargesRead_one: "{{count}} şarj · aynı anda {{needed}} silah gerekir",
      chargesRead_other: "{{count}} şarj · aynı anda {{needed}} silah gerekir",
      chargesNone: "Yüklü değil",
      probeAge: "Son keşiften · {{age}}",
    },
    deathStarUnavailable: "Hazır Ölüm Yıldızı yok",
    deathStarProtected: "Ölüm Yıldızı · hedef korumada",
    deathStarOutOfBand: "Ölüm Yıldızı · çok gelişmiş",
    deathStarNeedBay: "Ölüm Yıldızı · rampalar dolu",
    deathStarTooLate: "Ölüm Yıldızı · yetişemez",
    deathStarNeedSlot: "Ölüm Yıldızı · koloni yuvası dolu",
    deathStarOriginRecovering: "Ölüm Yıldızı · ana dünya toparlanıyor",
    kindCapital: "Ana gezegen",
    kindVessel: "Ana gemi",
    kindColony: "Koloni",
    kindNeutral: "Tarafsız",
    capitalProtected: "Ele geçirilemez ana gezegen",
    capitalProtectedHint: "Ölüm Yıldızı Aegis’i sıfırlar ve 1 saat dolmasını engeller; yer savunmaları bu sürede savaşa girmez.",
    /** Silah kapalıyken ana gezegenin tek gerçek kuralı. `STRATEGIC_CRAFTING_ENABLED`. */
    capitalRaidOnlyHint:
      "Akın buradan yalnızca kaynak alır. Ana gezegen ne olursa olsun el değiştirmez.",
    capitalRecovering: "Ana gezegen toparlanıyor · ele geçirilemez",
    capitalRecoveringHint:
      "Yeni bir EMP darbesi bir saatlik bastırmayı yeniden başlatır; kontrol yine el değiştirmez.",
    capitalEmp: "Ana gezegen EMP altında",
    capitalEmpHint: "1 saatlik EMP bitene kadar Aegis boş kalır ve yer savunmaları savaşa girmez.",
    yourCapital: "Korunan ana gezegenin",
    yourColony: "Kolonin",
    transferHint: "Gemi ve kaynakları buraya taşı; hangi gemilerin döneceğini seç.",
    transferRoute: "Dünyalar arası aktarım",
    transferOrigin: "Çıkış",
    transferTarget: "Hedef",
    transferFrom: "{{origin}} gezegeninden",
    transferCraft: "Hazır gemi",
    transferPrepare: "Gemi ve kaynak seç",
    transferRecovering: "Çıkış dünyası toparlanıyor",
    colonyRoute: "Koloni kurmanın yolu",
    claimOpen: "Koloni yarışı açık",
    settlementInFlight: "Koloni gemilerin yolda",
    claimRaceExplain: "Gezegen henüz kimsenin değil. Geçerli 2 Kurye'yi ilk ulaştıran oyuncu gezegeni alır.",
    colonySlots: "{{used}} / {{total}} koloni yuvası",
    routeRaid: "Kesin zafer kazan",
    routeRaidDetail: "Savaş gemileriyle akın yap. Bütün savunma gemilerini ve kalkanı yok et.",
    routeClaim: "Yarış otomatik açılır",
    routeClaimDetail: "Bir şey göndermezsin. Kesin zafer yarışı kendisi açar; açtığında boş koloni yuvan varsa ilk {{minutes}} dk yalnız sen koloni kurabilirsin.",
    routeSettle: "Koloni filosunu gönder",
    routeSettleDetail: "Kuruluş gemileri ve kaynakları yalnızca şimdi gönderilir. İlk geçerli varış kazanır.",
    routeSettleInFlightDetail: "Kuruluş filon yolda. İlk geçerli varış gezegeni alır.",
    raidFleetBadge: "Akın filosu",
    raidFleetExplain:
      "Akın ekranında savaş gemilerini seç; tüm savunmayı ve kalkanı yok et. 1. adımda Kurye, kuruluş kaynağı veya koloni yuvası gerekmez.",
    automaticBadge: "Otomatik",
    automaticExplain:
      "Kesin zafer yarışı otomatik açar. 2. adım için başka gemi veya kaynak göndermezsin.",
    settlementAwayBadge: "Yolda",
    settlementAwayExplain:
      "2 Kuryen ve kuruluş kaynakların yola çıktı. Geri çağrılamazlar; ilk geçerli varış gezegeni alır.",
    claimCloses: "{{duration}} sonra kapanır",
    claimPriorityMineTitle: "Koloni yarışı · öncelik sende",
    claimPriorityOtherTitle: "Koloni yarışı · öncelik akıncıda",
    claimPriorityMineExplain: "Hakkı sen açtın: ilk {{minutes}} dk yalnız senin Kuryelerin inebilir. Sonra herkes yarışır.",
    claimPriorityOtherExplain: "Hakkı açan akıncının ilk {{minutes}} dk önceliği var: bu sürede yalnız onun Kuryeleri inebilir. Sonra ilk geçerli varış kazanır.",
    claimPriorityCloses: "Öncelik {{priority}} sonra biter · yarış {{closes}} sonra kapanır",
    claimRaidStillOpen: "Tekrar akın yapılabilir; açık hakkın süresi uzamaz.",
    colonySlotOpen: "Koloni yuvası açık",
    colonySlotNeedsCore: "Koloni yuvası: Komuta Çekirdeği {{required}} gerekli · şu an {{current}}",
    colonySlotsFull: "Koloni yuvaları dolu ({{max}})",
    colonySlotExplain:
      "Kuruluş filosu kalkarken ana gezegendeki Komuta Çekirdeğinde boş bir koloni yuvası olmalı. Akının yarışı açtığı anda boş yuvan varsa ilk {{minutes}} dk öncelik de sende olur.",
    captureColonySlotExplain:
      "Koloni kurmak için gerekir, koloni vurmak için değil: Ölüm Yıldızı hiçbir dünyayı devretmez.",
    openFlightBay: "1 boş uçuş rampası",
    flightBayExplain:
      "Yalnızca 3. adımda gerekir. 2 Kuryenin tek yönlü kuruluş uçuşu, gezegene varana kadar 1 rampayı kullanır.",
    courierCount: "2 Kurye",
    haulerExplain:
      "Yalnızca 3. adımda gerekir: kuruluş filosudur ve yarış açıldıktan sonra akından ayrı gönderilir. Akın için Kurye gerekmez.",
    foundingAlloy: "{{amount}} Alaşım",
    foundingAlloyExplain:
      "{{amount}} Alaşım 3. adımda koloniyi kurarken harcanır; yarışı kaybedersen geri döner. Akının maliyeti değildir.",
    foundingCrystal: "{{amount}} Kristal",
    foundingCrystalExplain:
      "{{amount}} Kristal 3. adımda koloniyi kurarken harcanır; yarışı kaybedersen geri döner. Akının maliyeti değildir.",
    settlementFuel: "{{amount}} Döteryum",
    settlementFuelExplain:
      "2 Kurye, 3. adımdaki tek yön uçuşunda {{amount}} Döteryum yakar. Bu miktar mesafeye göre değişir.",
    settlementArrivalExplain:
      "Kuruluş uçuşu {{duration}} sürer. Yarış kapanmadan varmalı; ilk geçerli varış kazanır.",
    arrivesIn: "{{duration}} içinde varır",
    deathStarRoute: "Bu darbe ne yapar",
    /** Savunanın yarıştığı saat, sonunda tükenen şeyin adıyla. D167. */
    recoveryBreach: "Toparlanma · dünya karanlıkta",
    empBreach: "EMP kesintisi · savunmalar kapalı",
    occupationProtected: "İşgal koruması",
    protectedFor: "{{duration}} boyunca vurulamaz veya ele geçirilemez.",
    firstImpact: "Aegis sıfır + {{duration}} EMP",
    firstImpactColony: "Koloni ayrıca {{loss}} sadakat kaybeder ve 1 rastgele arıza alır. Sadakati 100 olan koloni art arda {{hits}} isabette düşer.",
    secondImpact: "EMP biter · savunmalar geri döner",
    deathStarReadyRequirement: "Ölüm Yıldızı hazır",
    deathStarReadyExplain:
      "Darbe için çıkış gezegeninde tamamlanmış bir Ölüm Yıldızı bekliyor olmalı.",
    /**
     * Savunanın bilmesi gereken tek şey, tam ona baktığı yerde. D167.
     *
     * Ele geçirme yolunu anlatan üç koşul çipinin yerini alır; o yol artık yok.
     * Görülemeyen kural oynanabilir kural değildir ve bu panelde bir komutana
     * dünya kaybettirebilecek tek kural bu.
     */
    recoveryDropWarning:
      "{{duration}} kaldı. O ana kadar hiçbir şey üretilmez ve hiçbir şey kalkamaz. Dünya senin kalır, filon da yerinde.",
    empWarning:
      "{{duration}} kaldı. Aegis yenilenmez; yer savunmaları ateş etmez ve hasar almaz. Diğer sistemler çalışmayı sürdürür.",

    eyebrow: "Sahibi: {{owner}}",
    location: "Dünya · {{planet}}",
    /** A world outside every reach and never probed. It has no other name. D127. */
    unsurveyedEyebrow: "Dünya · keşfedilmemiş",
    unsurveyedTitle: "Buraya daha önce bakmadın",
    /**
     * BANDIN, SİSİN KANITLAYABİLDİĞİ YARISI. D168 · D127.
     *
     * Kısa hâli düğmenin üstünde ve TEK SATIR olmak zorunda — 350 pikselde bu
     * denetime kalan yer ~129 piksel. Uzun hâli erişilebilir ad, yani anlatacak
     * yeri olan yer. İkisi de yalnız "hedef fazla gelişmiş" der; "fazla zayıf"
     * yönünü sis kanıtlayamaz, o yüzden sunucunun reddine bırakılır.
     */
    attackOutOfBandShort: "Çok gelişmiş",
    attackOutOfBand:
      "Bu komutan senden fazla gelişmiş — akın için gelişim farkı en fazla bir kademe olabilir",
    attackProtected: "Korumalı — bu dünyaya henüz akın edilemez",
    attackProtectedShort: "Korumalı · {{duration}}",
    attackUpset: "Filon kırgın · {{duration}}",
    attackQuitTarget: "Bu komutandan çekildin · {{duration}}",
    attackRaidLimit: "Saldırı {{count}}/{{count}} · {{duration}}",
    attackShort: "Saldırı planla",
    probeShort: "Sonda",
    probeLater: "Sırası gelince açılır",
    probeBatteryHint: "Son raporda sonda bataryası: {{ready}}/{{capacity}} şarj",
    probeLostHint: "Son sonda {{age}} burada düşürüldü · şarjlı sonda bataryası var",
    probeCoolingShort: "{{duration}} sonra",
    attack: "Saldırı planla",
    attackNeutralAgain: "Tekrar akın · hak değişmez",
    attackNeutralAgainShort: "Tekrar akın",
    attackOriginRecovering: "Saldırı · ana dünya toparlanıyor",
    attackSilentSpace: "Saldırılamaz · Sessiz Uzay’da kapalı",
    attackSilentSpaceShort: "Sessiz Uzay",
    attackShipyardRevolt: "Saldırılamaz · tersanede isyan var",
    attackShipyardRevoltShort: "İsyan var",
    radiationHere: "Radyasyon bulutu: buradaki her gemi dakikada gövdesinin %{{pct}} kadarını kaybeder. %20'yi aşan Tamirhaneyi bekler.",
    radiationShelter: "Radyasyon bulutunun içinde ama bir sığınağın altında: buradaki gemiler doz almaz.",
    windowOpen: "Filoları evde değil. Bu dünya şu anda normalden daha az savunuluyor.",
    distance: "Mesafe",
    reach: "Varış süren",
    reachUnknown: "—",

    headlineFleetAway: "Filo dışarıda",
    headlineFleetHome: "Filo evde",
    headlineVeiled: "Perdeli",
    headlineProbed: "Sonda · {{age}}",
    headlineFought: "Çatışma · {{age}}",
    headlineNone: "Hiçbir bilgi yok",

    installTelescope: "Teleskop kur",
    watchSlot: "{{slot}}. yuvayı çevir",
    replaceSlot: "{{slot}}. yuva · {{target}} yerine",
    watching: "{{target}} izlemeye alındı",
    sendProbe: "Sonda gönder · {{alloy}} alaşım · {{crystal}} kristal",
    probeAway: "Sonda kalktı · {{duration}} sonra rapor verecek",
    probeCooling: "Buraya az önce baktın · yeni sonda {{duration}} sonra",
    markRival: "Rakip olarak işaretle",
    rivalMarkedAction: "Rakibin",
    rivalMarked: "{{commander}} artık Rakibin.",
    rivalCleared: "{{commander}} artık Rakip olarak işaretli değil.",
    rivalHeading: "Bu sezonki hikâyeniz",
    rivalMarkedBadge: "İşaretli Rakip",
    rivalEncounters: "Karşılaşma",
    rivalYourRaids: "Senin baskınların",
    rivalTheirRaids: "Onların baskınları",
    rivalDominion: "Hâkimiyet",
    rivalDominionValue: "kazanç +{{gained}} · kayıp −{{lost}}",
    rivalLastContact: "Son temas {{age}}",
    rivalProbeOnly: "Bu dünyaya baktın ama iki taraf da henüz ateş açmadı.",
    rivalNoContact:
      "Bu komutanı Rakip seçtin. Aranızdaki ilk hamle hâlâ bekliyor.",
    rivalAhead:
      "Üstünlük sende. Senden geri almak isteyecekleri Hâkimiyet var.",
    rivalBehind: "Üstünlük onlarda. Hesap henüz kapanmadı.",
    rivalEven:
      "Aranızdaki hesap dengede. Bir sonraki karşılaşma dengeyi bozacak.",
    rivalFeud:
      "{{count}} karşılaşma bunu tek bir baskından daha fazlası yaptı.",
    rivalPurpose:
      "Bu komutanı ve ortak sezon hesabınızı sabitler. Savaş veya istihbarat bonusu vermez.",
  },

  asteroid: {
    eyebrow: "{{level}}. seviye asteroit",
    title: "Geçen kaya",
    summaryOre: "{{amount}} cevher",
    summaryAnomaly: "{{amount}} cevher · izotop anomalisi",
    working_one: "{{count}} aracın bu kayada · {{state}}",
    working_other: "{{count}} aracın bu kayada · {{state}}",
    stateReturning: "dönüyor",
    stateInbound: "gidiyor",
    noCraft: "Evde Kazıcı yok",
    tooLate: "Sen varmadan gitmiş olur",
    researchNeeded: "Önce İzotop Spektrometrisi araştır",
    resting: "Araçlar dinleniyor · {{duration}}",
    send: "{{count}} gönder · {{duration}}",
    oreLeft: "Kalan cevher",
    leavesIn: "Diskten çıkışına",
    composition: "İçindeki",
    compositionValue: "%{{percent}} kristal",
    compositionUnknown: "İzotop bileşimi bilinmiyor",
    compositionIsotope: "%{{crystal}} kristal · %{{deuterium}} Döteryum",
    deuteriumRoute:
      "Döteryum kazanmak için Kazıcı gönder. Dönüş yükü üretim havuzuna iner; depoya geçirmek için Topla düğmesine bas.",
    speed: "Hız",
    speedValue: "dakikada {{rate}}",
    taken: "İçinden {{amount}} kadarını birileri çoktan almış.",
    untouched: "Hiç dokunulmamış. İlk varan, taşıyabildiği kadarını alır.",
    fleetLine_one: "Evde {{count}} Kazıcı var; {{hold}} taşıyor.",
    fleetLine_other:
      "Evde {{count}} Kazıcı var. Her biri {{hold}} taşıyor, hepsi birden {{total}}.",
    derrickPitch:
      "Yörüngedeki bir <0>{{name}}</0> bunu her biri için <1>{{hold}}</1> yapar, üstelik daha erken vardırır.",
    intercept:
      "Araçların {{reach}} sonra kayayı yakalar; {{spare}} de payın kalır.",
  },

  haul: {
    fits: "Döndüklerinde havuzda {{room}} yer olacak: yükün tamamı sığar.",
    spill_one: "Döndüklerinde havuzda yalnız {{room}} yer olacak: {{what}} sığmaz ve kaybolur.",
    spill_other: "Döndüklerinde havuzda yalnız {{room}} yer olacak: {{what}} sığmaz ve kaybolur.",
    amount: { alloy: "{{value}} alaşım", crystal: "{{value}} kristal", deuterium: "{{value}} Döteryum" },
    storeFull: "Depon da dolu: önce bir şey harca.",
    collectFirst: "Önce topla",
  },

  craftPicker: {
    label: "Kaç araç gitsin",
  },

  debris: {
    eyebrow: "Enkaz",
    titleUnknown: "Enkaz sahası",
    titleOver: "{{planet}} üzerindeki enkaz",
    summarySalvage: "{{amount}} hurda",
    working_one: "{{count}} aracın orada · {{state}}",
    working_other: "{{count}} aracın orada · {{state}}",
    stateReturning: "dönüyor",
    stateInbound: "gidiyor",
    noCraft: "Evde Kazıcı yok",
    measuring: "Varış süresi hesaplanıyor…",
    tooLate: "Sen varmadan dağılır",
    resting: "Araçlar dinleniyor · {{duration}}",
    send: "{{count}} gönder · {{duration}}",
    alloyLeft: "Kalan alaşım",
    crystalLeft: "Kalan kristal",
    deuteriumLeft: "Kalan Döteryum",
    goneIn: "Dağılmasına",
    yourHold: "Taşıma kapasiten",
    body: "Bir çatışmadan kalan bu enkaz sahası zamanla dağılıyor ve galaksideki herkese açık. İlk varan taşıyabildiği kaynağı alır.",
  },

  run: {
    eyebrowHome: "Dönüş yolunda",
    eyebrowSalvage: "Hurda seferi",
    eyebrowOutbound: "Gidiş yolunda",
    title_one: "{{count}} Kazıcı",
    title_other: "{{count}} Kazıcı",
    homeIn: "Eve varışına",
    reachesIn: "Varışına",
    meetsRockIn: "Kayayı yakalamasına",
    target: "Hedef",
    targetWreck: "{{planet}} üzerindeki enkaz",
    targetWreckAnon: "Bir gezegenin üzerindeki enkaz",
    targetDecayed: "Saha dağıldı",
    targetRock: "{{level}}. seviye kaya",
    targetRockGone: "Kaya geçip gitti",
    carrying: "{{alloy}} alaşım ve {{crystal}} kristal taşıyor.",
    carryingDeuterium:
      "{{alloy}} alaşım, {{crystal}} kristal ve {{deuterium}} Döteryum taşıyor.",
    emptySalvage: "Vardığında saha çoktan yağmalanmıştı; eli boş dönüyor.",
    emptyRock: "Vardığında kaya çoktan boşaltılmıştı; eli boş dönüyor.",
    salvageNote:
      "Enkaz sahası sabit kalır ve herkes tarafından görülür. {{clock}} İlk varan taşıyabildiğini alır.",
    salvageClock: "{{duration}} sonra dağılıyor.",
    miningNote:
      "Kayanın şu anki yerine değil, varacağı yere uçuyor. İlk varan taşıyabildiğini alır.",
  },

  thread: {
    eyebrowProbeHome: "Sonda dönüyor",
    eyebrowProbeOut: "Sonda gidiyor",
    eyebrowFleetHome: "Filo dönüyor",
    eyebrowFleetOut: "Filo gidiyor",
    arrivesIn: "Varışına",
    craft: "Gemi",
    craftUnknown: "—",
    returning: "Dönüş yolundaki gemilere yeni emir verilemez.",
    outbound: "Bu uçuş geri çağrılamaz.",
    /** A raid or a transfer may be turned once before it arrives (K8). */
    recallable: "Varmadan önce bir kez geri çağırabilirsin; dönüş, o ana kadar uçtuğu kadar sürer.",
    outboundPirate: "Çatışma başladı; bu akın artık geri dönemez.",
  },

  contact: {
    eyebrowBattle: "Bir akın iniyor",
    eyebrowInbound: "Bu temas sana geliyor",
    eyebrowSalvage: "Biri hurda topluyor",
    eyebrowMining: "Biri maden çıkarıyor",
    eyebrowProbe: "Biri keşif yapıyor",
    eyebrowOrbit: "Yörüngede bekliyor",
    eyebrowMoving: "Biri hareket hâlinde",
    titleUnknown: "Tanımsız",
    eyebrowUnknown: "Tanımlanamayan hareket",
    unknownHint:
      "Teleskop görüş alanının dışında. Bu temas görüş alanına girdiğinde araç türü; bir filoysa içerdiği gemiler ve kesin adetleri okunabilir.",
    /** Radar 5 türü söyler ama aracı göstermez; okumanın kaynağı yazılmalı. */
    radarKind: "Radar bunu {{kind}} olarak tanımlıyor. Bu mesafede araç görüntüsü ve filo dökümü okunamıyor.",
    titleBattle: "Ateş altında",
    titleRocket: "Kargo roketi",
    rocketAlone: "Yanında gemi kalmadı",
    titleFleet: "Filo",
    titleProbe: "Sonda",
    titleMining: "Maden seferi",
    titleHarvest: "Hurda seferi",
    titleDeathStar: "Ölüm Yıldızı",
    titlePirate: "Korsan filosu",
    eyebrowPirate: "Dışarıda korsanlar var",
    boundaryPirate:
      "Korsanı ve uçurduğu gemileri görüyorsun. Nereden geldiği ve yörüngesi görünmez — korsan bir konumdur, bir rota değil.",
    working: "Çalışıyor",
    craftCount_one: "{{count}} gemi",
    craftCount_other: "{{count}} gemi",
    massLight: "Küçük filo",
    massMedium: "Orta büyüklükte filo",
    massHeavy: "Büyük filo",
    massHint: "Yalnızca büyüklük — bu mesafeden döküm alınamaz.",
    inboundHint:
      "Radar bunun dünyalarından birine yöneldiğini ayırt etti. Varış süresi ayrı bir zamanlı uyarıyla bildirilir.",
    bombarding: "Bombardıman",
    settling: "Şu an sonuçlanıyor",
    unattributed: "Kime ait belli değil",
    arrivalUnknown: "Varışı bilinmiyor",
    inboundNoClock: "Sana geliyor · saati bilinmiyor",
    craftLabel: "Gemi",
    craftUnknown: "—",
    statusLabel: "Durum",
    statusOrbit: "Yörüngede",
    statusLanded: "İndi",
    arrivesIn: "Varışına",
    arrivesUnknown: "Bilinmiyor",
    boundaryBattle:
      "O gezegenin üzerinde bir filo var ve ateş ediyor. Teleskop görüşündeyse tam formasyonu görünür; sahibi, geldiği yer ve kimin kazanacağı bilinmez.",
    boundarySalvage:
      "Enkaz sahası ve varış süresi herkese açıktır; rotası ve eve götürdüğü kaynak gizli kalır.",
    boundaryMining:
      "Bu kayayı keşfettiğin için hedefi ve varış süresini görürsün; rotası ve eve götürdüğü kaynak gizli kalır.",
    boundaryFleet:
      "Teleskop görüşünde aracın kendisini; bir filoysa gemi türlerini ve kesin adetlerini görüyorsun. Sahibi, çıkış ve varış yeri bilinmez.",
    boundaryUnknown:
      "Yalnızca hareketi görüyorsun. Araç türü, büyüklüğü, sahibi, çıkış ve varış yeri bu okumada yok.",
    boundaryBattleBase: "O gezegenin üzerinde bir filo var ve ateş ediyor. Gemilerini görürsün; sahibi, geldiği yer ve kimin kazanacağı bilinmez.",
    boundaryFleetBase: "Yoldaki her filonun gemilerini ve sayılarını görürsün. Sahibi, çıkış ve varış yeri bilinmez.",
    telescopeHint:
      "Bir dünyayı izlemek, filosunun evde olup olmadığını söyler. Galaksideki hareketi olası bir saldırı fırsatına bağlayan bilgi budur.",
    wreckHint:
      "Enkaz herkese açıktır. İki filodan geriye ne kalırsa birazdan orada olacak; isteyen gidip alır.",
  },
} as const;

/** Korsan filoları. D150. Türkçe doğal yazılır; `İ` naif case-fold edilmez. */
export const pirate = {
  profit: {
    title: "Tahmini net kazanç",
    net: "Net kazanç",
    range: "Tahmini aralık",
    PROFIT: "Muhtemelen kârlı",
    RISK: "Kâr belirsiz",
    LOSS: "Bu filo zarar edebilir",
    empty: "Kâr tahmini için gemi seç.",
    unavailable: "Ödül bilgisi henüz yok; kâr hesaplanamıyor.",
    pending: "Tahmin güncelleniyor…",
    loot: "Eve gelen ganimet",
    salvage: "Hurdacı kazancı",
    loss: "Kayıp gemi bedeli",
    repair: "Ücretli onarım",
    fuel: "Gidiş-dönüş yakıtı",
    uncertain: "Tahmin garanti değildir. Diğer saldırılar sen varmadan ödülü azaltabilir.",
    exclusions: "Ele geçirilebilecek gemiler ve toplanmayan enkaz hesaba katılmadı.",
    value: "Kâr yorumu kaynakların üretim değerine göre yapılır.",
    cargo: "Sağ kalan gemilerin kargosu tüm ganimete yetmeyebilir.",
    losses: "Bu filoda gemi kaybı riski var.",
    radiation: "Bilinen uçuş radyasyonu dahil. Dönüş hızı ve rota değişebilir.",
  },
  title: "Korsan filosu",
  name: "Korsan filosu S{{level}}-{{callsign}}",
  level: "Seviye {{level}}",
  eyebrow: "Seviye {{level}} korsanlar",
  damagePenalty: "Bu filo %{{percent}} daha az hasar verir",
  /** Bir dünyaya saldırırken açılan taahhüt sayfasının aynısını açar. D150. */
  attack: "Saldır",
  yourFleet: "Filon",
  atHome: "{{count}} evde",
  fewer: "{{name}} azalt",
  more: "{{name}} artır",
  quantity: "{{name}} adedi",
  max: "Tüm {{name}} gemilerini gönder",
  maxShort: "Tümü",
  noShipsAtHome: "Bu dünyada gönderilecek gemi yok.",
  eyebrowUnknown: "Tanımlanamayan temas",
  pickShips: "En az bir gemi seç",
  fuelCost: "Yakıt {{amount}} döteryum",
  noFuel: "Bu gidiş-dönüş için döteryum yetmiyor",
  noBay: "Boş uçuş yatağı yok",
  tooSlow: "Seçtiğin en yavaş gemi ona yetişemez",
  roster: "Kadro",
  rosterUnknown: "Bu menzilde kadro okunamıyor",
  unknownContact: "Tanımlanamayan temas",
  mass: "Kütle",
  leavesIn: "Bölgeden ayrılmasına",
  reach: "{{duration}} sonra yetişir",
  reachLabel: "Varışın",
  strengthLabel: "Ateş gücü",
  tooLate: "Yetişemeden bölgeden ayrılır",
  unreachable: "Bu dünyadaki hiçbir gemi ona yetişemez",
  alreadyRaiding: "Bu dünyadan zaten bir akın yolda",
  outOfSight: "Sensör menzilinde değil",
  noShips: "Evde gemi yok",
  captureHint: "Kesin zafer hâlinde kadrodan bir gemi kazanabilirsin",
  captured: "{{hull}} ele geçirildi",
  captureMissed: "Eve çekilecek gemi kalmadı",
  send: "{{count}} gemi gönder · {{duration}}",
  outbound: "Korsan akınını çatışma başlamadan önce bir kez geri çağırabilirsin.",
  holdsHint: "Savaş gemileri düşünce yük gemileri kaçamaz; onları da alırsın.",
  /** "Göremiyorsun" demek; "bu bilgi eski" demek değil. Rakamlar canlı. D160. */
  remembered: "Tanımladığından beri izleniyor · şu anda sensörlerinde değil",
  boundary:
    "Tanımladığın korsan, yok edilene veya süresi dolana kadar listede kalır. Menzil dışında da rotasını ve bilinen mürettebatını görürsün. Canlı görüş, sensör menziline bağlıdır.",
  hoardHint: "Eve taşıyacağın ganimet, götürdüğün kargo hacmiyle sınırlıdır.",
} as const;
