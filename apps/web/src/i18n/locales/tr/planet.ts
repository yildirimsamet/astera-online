/**
 * KENDİ GEZEGENİN — dört karar başlığı, satırları, satırın arkasındaki detay
 * sayfası ve saldırı planlayıcısı.
 *
 * SEKME ADLARI HEPSİ AD, HİÇBİRİ EMİR DEĞİL. İngilizcesi Defend / Orbit / Reach /
 * Grow: ikisi fiil, ikisi ad, ve İngilizcede bu karışım göze batmaz. Türkçede
 * "Savun / İstihbarat / Menzil / Büyüt" diye karışık dizmek sekme çubuğunu dağıtır,
 * çünkü Türkçede emir kipi doğrudan oyuncuya seslenir ve ad öyle değildir. Dördü
 * de ad oldu: Üretim · Bilgi · Savunma · Filo. Sekme "burada ne var" der,
 * altındaki soru "burada neye karar veriyorsun" der.
 */

export const planet = {
  tacticalStock: {
    "stock": "Stok {{used}}/{{total}}",
    "charges": "Şarj {{used}}/{{total}}",
    "ready": "Hazır: {{count}}",
    "loading": "Üretimde: {{count}}",
    "paused": "Duraklamış: {{count}}",
    "flight": "Uçuşta: {{count}}",
    "empty": "Boş"
  },

  radiationProtection: {
    aegisReduction: "Aegis koruması: {{rate}} HP/dk.",
    "planet": "Gezegen radyasyon koruması",
    "planetInfo": "Gezegen radyasyon koruması hakkında",
    "aegisSource": "Aegis · Seviye {{level}}. Her aktif seviye, bu gezegendeki gemilerin radyasyon hasarını 1 HP/dk azaltır.",
    "planetScope": "Bu koruma hangardaki, tamirhanedeki ve burada bekleyen klan gemileri için geçerlidir. Her geminin kendi radyasyon koruması, kalan hasarı ayrıca azaltır. Aegis, anıttaki gemileri korumaz.",
    "emptyShield": "Aegis 0 candayken radyasyondan korumaz. Canı en az 1 HP olduğunda koruma geri gelir.",
    "restores": "Koruma {{time}} sonra geri gelir",
    "ship": "Gemi radyasyon koruması",
    "shipInfo": "Gemi radyasyon koruması hakkında",
    "immune": "Bağışık",
    "immuneInfo": "Kazıcılar ve kara savunmaları radyasyon hasarı almaz.",
    "shipResearch": "Radyasyon Koruması · Seviye {{level}}: bu geminin aldığı radyasyon hasarını %{{percent}} azaltır.",
    "shipScope": "Gemi, anıtta da bu korumadan yararlanır. Gezegende Aegis ek koruma sağlar."
},
  radiationBomb: {
    colonyEffects: "Kolonilerde: −{{loyalty}} sadakat puanı · en fazla {{faults}} yeni arıza.",
    colonyRules: "Bu ek etkiler yalnız kolonilerde geçerlidir. Sadakat sıfıra inerse koloni tarafsızlaşır. Arıza oluşması için hedef kolonide Çekirdek en az seviye 6 olmalı ve arıza koruması bulunmamalıdır. Aktif arızalar tekrarlanmaz. Aegis, sadakat kaybını ve arızaları engellemez.",
    colonyResult: "Koloni sadakati %{{before}} → %{{after}}.",
    colonySeceded: "Koloni sadakati sıfıra indi; koloni tarafsızlaşır.",
    faultResult: "Yeni arızalar: {{faults}}.",
    strengthLabel: "Koruma öncesi hasar",
    durationLabel: "Etki süresi",
    honor: 'Honor etkinse gerçek hasar bomba başına en fazla 2,5 Honor kazandırır. Zayıf hedefe baskı Honor kaybettirebilir.',
    sources: 'Radyasyon kaynakları',
    "refund": "Onarımlar iptal edildi, bedelleri tam iade edildi.",
    "intercepted": "L{{level}} radyasyon bombası önlendi.",

  "radiation": "Radyasyon",
  "unit": "HP/dk",
  "rate": "{{rate}} HP/dk",
  "perShip": "Korumasız hasar · en fazla 50 HP/dk",
  "protectedRate": "Korumadan sonra gemi başına: {{rate}} HP/dk",
  "decrease": "{{time}} sonra → {{rate}} HP/dk",
  "permanent": "Sürekli radyasyon",
  "title": "Radyasyon Bombası",
  "level": "Seviye {{level}}",
  "build": "L{{level}} üret",
  "ready": "Fırlatmaya hazır",
  "building": "Üretiliyor · {{time}}",
  "paused": "Üretim durdu",
  "flying": "Uçuşta · stok dolu",
  "empty": "Stok boş · 0/1",
  "stock": "Her seviyeden bir adet. Seviyeler paralel üretilir; uçan füze stok yerini tutar.",
  "effect": "Her bomba, isabet ettiği yerde 30 dakika radyasyon oluşturur. Birden fazla isabetin hasarı toplanır. Toplam radyasyon hasarı, korumalar uygulanmadan önce en fazla 50 HP/dk olur.",
  "workshop": "Radyasyon Aegis korumasını aşarsa tamir ve parçalama durur. Süren onarımlar iptal edilir; ödenen kaynakların tamamı iade edilir.",
  "launch": "L{{level}} fırlat",
  "flight": "Uçuş: {{time}}",
  "noRecall": "Geri çağrılamaz. Gezegen isabetten önce saldırı koruması kazanırsa bomba etkisiz kalır.",
  "target": "Hedef: {{target}}",
  "launched": "Radyasyon bombası fırlatıldı",
  "started": "Radyasyon bombası üretimi başladı",
  "need": "Çekirdek 13 ve Tersane 5 gerekir",
  "noBomb": "Önce bu gezegende bomba üret.",
  "environment": "Temel radyasyon",
  "bombSource": "Bomba · L{{level}}",
  "sourceEnd": "{{time}} kaldı",
  "launchTitle": "Radyasyon saldırısı",
  "impact": "Radyasyon isabeti",
  "hit": "L{{level}} isabet etti. Radyasyon 30 dakika sürer.",
  "ineffective": "Hedef isabet anında korunuyordu. Füze tüketildi."
},
  abandon: {
    "action": "Koloniyi terk et",
    "title": "Koloniyi bırak",
    "cancel": "Vazgeç",
    "confirm": "Terk et",
    "pending": "Terk ediliyor…",
    "irreversible": "Bu koloni tarafsız olur ve koloni kotanda bir yer açılır. Bu işlemi geri alamazsın.",
    "keeps": "Binalar, uydular, kaynaklar ve yer savunmaları gezegende kalır. Hazır Ölüm Yıldızları ve önleme mühimmatı da gezegende kalır.",
    "ships": "Kazıcılar dışında, gezegendeki ve onarımdaki gemiler ana gezegenine taşınır. Hasarları korunur.",
    "prospectors_one": "Buradaki Kazıcı koloniyle birlikte kaybolur.",
    "prospectors_other": "Buradaki {{count}} Kazıcı koloniyle birlikte kaybolur.",
    "queue": "İnşaat, üretim ve gemi onarım emirleri kaynak iadesi olmadan iptal edilir.",
    "rule": "Önce bu koloniyle bağlantılı bütün uçuşların ve görevlerin tamamlanması gerekir.",
    "checking": "Aktif görevler kontrol ediliyor…",
    "blocked": "Bu koloniyi şu anda terk edemezsin",
    "recheck": "Tekrar kontrol et",
    "checkFailed": "Aktif görevler kontrol edilemedi. Bağlantın geldiğinde tekrar kontrol et.",
    "success": "{{planet}} kolonisini terk ettin · gezegen artık tarafsız",
    "reasons": {
      "FLIGHT": "Bu koloniyle bağlantılı bir uçuş sürüyor. Uçuş tamamlanınca tekrar dene.",
      "MINING": "Kazı veya enkaz toplama görevi sürüyor. Gemilerin dönmesini bekle.",
      "PIRATE": "Korsan akını sürüyor. Filonun dönmesini bekle.",
      "TRADE": "Ticaret görevi sürüyor. Gemilerin dönmesini bekle.",
      "CONVOY": "Galaksiler arası konvoy görevi sürüyor. Filonun dönmesini bekle.",
      "CLAN_WAR": "Bu koloninin gemileri klan ortak savaşına katılıyor. Gemilerini geri çağır veya dönüşlerini bekle.",
      "CLAN_SUPPORT": "Destek gemileri yolda, konuşlanmış veya dönüşte. Gönderdiğin desteği geri çağır ya da buradaki desteği geri gönder; sonra inişi bekle.",
      "MONUMENT": "Bu koloninin anıt filosu veya sondası uzakta. Filoyu geri çağır veya sondanın dönüşünü bekle.",
      "STRATEGIC": "Stratejik üretim, saldırı veya önleme sürüyor. Tamamlanmasını bekle.",
      "AWAY_SHIPS": "Bu koloninin bazı gemileri hâlâ uzakta. Bütün gemilerin dönmesini bekle.",
      "RECOVERY": "Koloni toparlanıyor veya işgal koruması altında. Bu sürenin bitmesini bekle.",
      "SECESSION": "Koloninin sadakati sıfıra indi ve koloni kopuyor. Sahiplik güncellemesini bekle."
    }
  },
  recovery: "Toparlanma sürüyor · sistemler {{duration}} sonra açılır",
  empActive: "EMP · Aegis sıfırda ve {{duration}} boyunca yenilenemez; yer savunmaları ateş etmez ve hasar almaz.",
  capacityNext: "{{name}} ile dünya başına {{total}}",
  interceptor: {
    capacity: "Kapasite: {{used}} / {{total}} şarj",
    eyebrow: "Stratejik savunma bataryası",
    tally: "{{total}} şarjın {{used}} tanesi yüklü",
    none: "Yüklü mühimmat yok",
    building: "Yükleniyor · {{duration}}",
    paused: "Toparlanma sırasında yükleme durdu",
    ready: "Yüklü şarj: {{count}}",
    noRadar: "Yüklü · Radar çemberi devre dışı",
    build: "Mühimmat yükle",
    started: "Mühimmat yükleniyor",
    short: "Ölüm Yıldızını ya da radyasyon bombasını vurur.",
    hint: "Radar önleme alanına giren veya Teleskop görüşünde tanımlanan bir Ölüm Yıldızını ya da radyasyon bombasını vurur. Her atış, hedef gezegenin bataryasından bir şarj tüketir.",
    colonyHint: "Geçen her Ölüm Yıldızı bu koloniden {{loss}} sadakat götürür ve 1 rastgele arıza çıkarır.",
    noRadarHint:
      "Mühimmat yüklü kalır ancak bu dünyanın Radar önleme çemberi yoktur. Anten’i ve Radar 3’ü yeniden etkinleştir; başka bir dünyandaki Teleskop görüşü yine ateşlemeyi başlatabilir.",
    needRadar: "Radar {{level}}. seviye",
    needUplink: "Yörüngede Anten",
    needOperational: "Dünya çalışır durumda",
    buildSecond: "Bir şarj daha yükle",
  },
  probeBattery: {
    eyebrow: "Sonda savunma bataryası",
    none: "Kurulu değil",
    building: "Kuruluyor · {{duration}}",
    ready: "Hazır · sondalar burada daha kolay yakalanır",
    next: "Sonraki şarj {{duration}}",
    recent: "Son {{minutes}} dk: {{count}} sonda düşürüldü",
    empty: "Şarj yok · sonraki {{duration}}. Şarj bitince dünyan bataryasız gibidir.",
    offline: "Devre dışı · {{reason}}",
    offlineEmp: "EMP etkisi sürüyor",
    offlineRecovery: "dünya toparlanıyor",
    offlineRadar: "efektif Radar {{level}} gerekiyor",
    short: "Yakaladığı sondayı daha yaklaşırken düşürür.",
    hint: "Şarjı varken bu dünya sondaları daha kolay yakalar: %{{base}} + %13 × (Radar − sondayı atanın Tersanesi), en çok %{{max}}. Yakalanan sonda yaklaşırken düşer, rapor getiremez. Senin Tersanen kadar Tersanesi olan bir sondayı %{{example}} ile yakalar. Seviye {{level}}: {{capacity}} şarj, {{minutes}} dakikada bir bedava dolar; her seviye yakalamaya +%{{step}} ekler. Şarj bitince dünyan bataryasız gibidir.",
    build: "Bataryayı kur",
    started: "Batarya kuruluyor",
    level: "Sv {{level}}",
    upgrade: "Yükselt · Sv {{level}}",
    upgradeNote: "Sv {{level}}: {{capacity}} şarj · yakalama +%{{step}}",
    upgrading: "Sv {{level}} yükseltmesi · {{duration}}",
    upgradeStarted: "Batarya yükseltiliyor",
  },

  deathStar: {
    empDuration: "EMP süresi",
    loyaltyDamage: "Koloni sadakati / isabet",
    /** The one line beside the rule's "?" on the forge (G2-g). */
    rule: "Hedefin Aegis’ini sıfırlar, yer savunmalarını susturur.",
    tally: "{{total}} silahtan {{used}} tanesi hazır veya üretimde",
    none: "Bu dünyada Ölüm Yıldızı yok",
    building: "Üretiliyor · {{duration}}",
    paused: "Toparlanma sırasında üretim duraklatıldı",
    ready: "Fırlatmaya hazır",
    stock: "{{ready}} hazır · {{building}} üretimde · {{held}}/{{capacity}}",
    build: "Üret",
    started: "Ölüm Yıldızı üretimi başladı",
    hint: "Hedefteki Aegis’i sıfırlar. 1 saat boyunca Aegis dolmaz ve yer savunmaları savaşa girmez. Koloniye her isabet {{loss}} sadakat götürür ve 1 rastgele arıza çıkarır. Sadakati 100 olan bir koloniye art arda {{hits}} Ölüm Yıldızı atarsan koloni düşer ve tarafsız olur.",
    needCore: "Çekirdek {{level}}. seviye",
    needShipyard: "Tersane {{level}}. seviye",
    needOperational: "Dünya çalışır durumda",
    buildTime: "{{duration}} · tek silah · geri çağrılamaz",

    needs: 'Gerekli: {{need}}',
  },
  tabs: {
    label: "Gezegen bölümleri",
    defendProblem: "Savunma",
    defendQuestion:
      "Aegis, Depo ve yer savunmalarını burada geliştirirsin.",
    orbitProblem: "Bilgi",
    orbitQuestion: "Rakipleri görmeni sağlayan araçları burada kurarsın.",
    reachProblem: "Filo",
    reachQuestion:
      "Gemilerini ve menzilini burada geliştirirsin.",
    growProblem: "Üretim",
    growQuestion: "Kaynaklarını ve bina seviye sınırını burada büyütürsün.",
    tacticalProblem: "Taktik",
    tacticalQuestion: "Taktiksel araçlarını burada üretir ve yönetirsin.",
    bays: "Taktik bölmeleri",
    weaponsBay: "Silahlar",
    labBay: "Laboratuvar",
  },


  queue: {
    waiting: "Sırada",
    /** An idle lane, folded to one line while another works (G2-c). */
    freeSlots_one: "{{count}} boş hat",
    freeSlots_other: "{{count}} boş hat",
    ends: "{{time}}’de biter",
    segment: "{{name}} · {{duration}}",
    cancelOne: "{{name}} siparişini iptal et",
    title: "Üretim sıraları",
    idle: "Üretim yok",
    capacity: "her birinde {{count}} yer",
    construction: "İnşaat",
    yard: "Tersane",
    repair: "Tamirhane",
    slotFree: "Boş",
    empty: "Bağlanmış iş yok",
    committing: "işleniyor…",
    staged: "sahiplenince başlar",
    queued_one: "{{count}} sipariş sırada",
    queued_other: "{{count}} sipariş sırada",
    unitsQueued_one: "{{count}} birlik sırada",
    unitsQueued_other: "{{count}} birlik sırada",
    afterQueue: "Sıra bitince",
    cancel: "İptal",
    cancelling: "İptal ediliyor…",
    refund:
      "İade: {{alloy}} alaşım · {{crystal}} kristal · {{deuterium}} döteryum",
    cancelled:
      "Sipariş iptal edildi · {{alloy}} alaşım, {{crystal}} kristal ve {{deuterium}} döteryum geri geldi",

    /**
     * İPTALİN İKİNCİ VURUŞU. Sahip raporu.
     *
     * İptalin bedeli bir `title` niteliğindeydi — telefonda var olmayan bir üstüne
     * gelme ipucu — yani yanan yarı yalnızca onaysız değildi, hiç ekrana çıkmıyordu.
     * Önce YOK OLANI söyler: tek başına iade rakamı kazanç gibi okunur, çünkü
     * oyuncunun eline kaynak veriliyor.
     */
    confirm: {
      eyebrow: "Siparişi iptal et",
      lead: "Bu siparişin bedelinin %{{share}}'i yok olur. Kalanı hemen geri gelir.",
      lost: "Yok olan",
      kept: "Geri gelen",
      progress: "Bu siparişteki ilerleme kaybolur. Yeniden sipariş verirsen üretim sıfırdan başlar.",
      commit: "Siparişi iptal et",
      back: "Vazgeç",
    },
  },

  capacity: {
    hangarBand: "Filo alanı",
    hangarFull: "Hangar dolu: {{total}} alanın {{used}} kadarı bağlı. Daha fazla gemi için Hangarı yükselt.",
    hullUse:
      "Her biri {{bulk}} yer kullanır · sıra bitince {{used}} / {{total}} bağlı.",
    full: "Yer yok: {{total}} alanın {{used}} kadarı bağlı. Önce ilgili kapasiteyi yükselt.",
  },

  roles: {
    vault:
      "Depo her kaynağın depolama kapasitesini belirler. Kapasitenin %10’u ile 8 saatlik üretimin küçük olanı akınlardan korunur.",
    shipyard:
      "Yeni gemileri açar. Gemi ve yer savunması üretimini hızlandırır; sondaların doğruluğunu ve gizliliğini artırır.",
    refinery:
      "Saatlik alaşım üretimini artırır; depo saat cinsinden olduğu için tuttuğu alaşım da onunla büyür. Binaların ve gemilerin çoğu bu kaynağı kullanır.",
    extractor:
      "Saatlik kristal üretimini artırır; depo saat cinsinden olduğu için tuttuğu kristal da onunla büyür. Gelişmiş gemiler, cihazlar ve araştırmalar kristal kullanır.",
    coreCapped_one:
      "{{count}} bina mevcut Çekirdek sınırına ulaştı; Çekirdeği yükseltmeden ilerleyemez.",
    coreCapped_other:
      "{{count}} bina mevcut Çekirdek sınırına ulaştı; Çekirdeği yükseltmeden ilerleyemez.",
    coreClear:
      "Hangar dışındaki yapılar bu gezegenin Komuta Çekirdeği seviyesini geçemez. Çekirdek, gezegen cihazlarının ve Anten dışındaki uyduların kurulumunu hızlandırır.",
  },

  defend: {
    escapeMinimum: "Taktik geri çekilme için burada en az {{minimum}} savaş gemisi gerekli · {{count}} / {{minimum}} hazır",
    strategicBand: "Stratejik savunma",
    strategicNote:
      "Yüklü mühimmat, 3. seviye Radarın algıladığı veya Teleskop görüşünde tanımlanan ilk Ölüm Yıldızı’nı imha eder; ateşlenince tükenir.",
    /** Taktik geri çekilme: savunanın kendi eşiği ve kalkışın yakıtı. */
    escapeReady:
      "Taktik geri çekilme · bu hattın (gemiler ve aktif toplar) {{ratio}} katı güçte ve onu silecek bir akın gemilerini bulamaz · kalkış {{fuel}} Döteryum yakar",
    escapeShort:
      "Taktik geri çekilme · gemilerin bu hattın (gemiler ve aktif toplar) {{ratio}} katı güçteki bir akından kaçardı ama kalkış {{fuel}} Döteryum ister, depoda {{stock}} var",
    buildBand: "Savunma yapıları",
    lineFold: "Savunma hattı",
    shieldNote:
      "Aegis hasarı birliklerine ulaşmadan önce karşılar. Seviyeler azami kalkanı artırır; yenilenme hızı azami değerin saatte %35’idir.",
    groundNote:
      "Gezegenden ayrılmazlar. Kirpi Sur’a, Zıpkın Akıncıya, Tabya ise Mızrak sınıfına karşı üstünlük kazanır.",
    thornNone:
      "Hafif yer savunmasıdır. Sur sınıfına karşı güçlü, Mızrak sınıfına karşı zayıftır.",
    thornStanding:
      "Yerde {{count}} tane var. Sur sınıfına güçlü, Mızrak sınıfına zayıf.",
    thornGain: "Kirpi",
    harpoonNone: "Mızrak sınıfı yer savunmasıdır. Akıncı sınıfına karşı güçlü, Sur sınıfına karşı zayıftır.",
    harpoonStanding: "Yerde {{count}} tane var. Akıncı sınıfına güçlü, Sur sınıfına zayıf.",
    harpoonGain: "Zıpkın",
    bastionNone:
      "Ağır yer savunmasıdır. Mızrak sınıfına karşı güçlü, Akıncı sınıfına karşı zayıftır.",
    bastionStanding:
      "Yerde {{count}} tane var. Mızrak sınıfına güçlü, Akıncı sınıfına zayıf. Yok edilen yer toplarının %60’ı aşağı yuvarlanarak enkazdan yeniden kurulur.",
    groundGain: "Yerdeki birlik",
    aegisPointer: "Kalkan bir donanım; <0>{{name}}</0> Yörünge sekmesinde.",
  },

  orbit: {
    contextLabel: "Yörünge ağı",
    networkBand: "Bağlantı",
    networkNote: "Anten bir yuva karşılığında Teleskop ve Radarı açar.",
    intelBand: "Gezegen cihazları",
    intelNote: "Seviye alırlar, yörünge yuvası kullanmazlar.",
    inOrbitBand: "Yörüngede",
    inOrbitNote: "Her biri bir yuva kaplar. Bir kez alınır, seviyesi yoktur.",
    onPlanetBand: "Gezegende",
    onPlanetNote:
      "Yuva istemez. Bunların seviyesi var; Komuta Çekirdeğin izin verdiği kadar yükseltirsin.",
    slotsFree_one: "Yukarıda {{count}} yuva daha boş",
    slotsFree_other: "Yukarıda {{count}} yuva daha boş",
    slotsNone: "yörünge dolu",
    slotsUsed: "{{used}}/{{total}}",
    slotsNext: "Çekirdek {{level}}. seviyede +1",
    rackLabel: "Yörünge yuvaları",
    slotEmpty: "Boş",
    inactiveSatellite:
      "Sahipsin; Komuta Çekirdeği bu yörünge yuvasını yeniden açana kadar pasif.",
    inactiveUplink:
      "{{owned}}. seviye sende; Anten yeniden etkinleşene kadar pasif.",
    inactiveCore:
      "{{owned}}. seviye sende · Komuta Çekirdeği onarılana kadar {{active}}. seviye etkin.",
    alreadyInOrbit: "zaten yörüngede",
  },

  reach: {
    orbitBand: "Operasyon uyduları",
    orbitNote:
      "Matkap bu dünyanın Kazıcılarını hızlandırıp ambarlarını büyütür; Kılavuz akın ve transfer filolarını hızlandırır. Her biri bir yörünge yuvası kullanır.",
    family: {
      OFFENSIVE: {
        label: "Saldırı gemileri",
        note: "Akıncılar hıza, taarruz gemileri saldırıya yatırım yapar. Satırlar seviyeye göre ilerler.",
      },
      DEFENSIVE: {
        label: "Savunma gemileri",
        note: "Kaleler hızdan dayanım kazanır; refakatçiler filo temposunu daha iyi korur.",
      },
      CARGO: {
        label: "Yük gemileri",
        note: "Silahsız nakliyeler rota hızıyla ambar kapasitesini değiş tokuş eder ve refakat ister.",
      },
      SPECIALIST: {
        label: "Özel gemiler",
        note: "Görünür bir soruna dar cevap verir; yanlış hedefte uzmanlık bedeli boşa gider.",
      },
      PHYSICAL: {
        label: "Savaş gemileri",
        note: "Birbirini konum, menzil ve dizilimle dengeleyen sekiz rol. Sınıf bonusu yoktur.",
      },
    },
    frontierBand: "Ufuk araştırmaları",
    frontierNote:
      "Araştırmalar komutanın ortak sırasını kullanır. İnşaat ve Tersane ayrı çalışmaya devam eder.",
    isotopeName: "İzotop Spektrometrisi",
    isotopeTag: "Döteryum madenciliğini açar",
    isotopeRole:
      "İzotop kayalarındaki Döteryumu gösterir ve onlara Kazıcı göndermeni sağlar. Dönen yük üretim havuzuna gelir.",
    denseName: "Yoğun Yakıt Hücreleri",
    denseTag: "Gemi İtkisini açar",
    denseRole:
      "Keşfetmek için bir akında ambarını doldur ve hedefte ganimet bırak. Araştırma tamamlandığında Gemi İtkisi araştırmasını açar.",
    graviticName: "Gravitik Yükler",
    graviticTag: "Söndürücüyü açar",
    graviticRole:
      "Keşfetmek için savunması ve aktif Aegis’i olan bir dünyaya saldır. Kalkan, hasarının en az {{share}}’ini emmeli. Kazanman gerekmez. Araştırma, kalkana beş kat etki eden Söndürücü’yü açar.",
    gridName: "Önleme Ağı",
    gridTag: "Ölüm Yıldızı’nı düşürür",
    gridRole:
      "Yüklü mühimmat; stratejik silahı 3. seviye Radar önleme çemberinde veya Teleskop görüşünde imha eder. Kurulum için Anten ve Radar 3 gerekir.",
    stockpileName: "Stratejik Stok",
    stockpileTag: "Rampada ikinci silah",
    stockpileRole:
      "Her dünyada iki Ölüm Yıldızı hazır tutabilirsin. İkincisi, birincinin üretimi bittikten sonra aynı bedel ve süreyle kurulur.",
    waspDoctrineName: "Atmaca Doktrini",
    lanceDoctrineName: "Mızrak/Delici Doktrini",
    bulwarkDoctrineName: "Sur Doktrini",
    groundDoctrineName: "Yer Savunma Doktrini",
    generalName: "Silah ve Zırh",
    generalTag: "Savaş ve nakliye gemilerini geliştirir",
    doctrineTag: "Daha iyi saldırı ve zırh",
    doctrineRole:
      "Yer savunmasının saldırı gücü ve gövde dayanımı birlikte artar. Sınıf üstünlükleri, yer kapasitesi ve enkazdan geri kurulum değişmez.",
    yardName: "Tersane Otomasyonu",
    yardTag: "Gemileri daha hızlı kurar",
    yardRole:
      "Hareketli gemilerin üretim süresini kısaltır; yer savunmalarını ve üretim sırası kapasitesini etkilemez.",
    holdsName: "Kazıcı Ambarları",
    holdsTag: "Kazıcılar daha çok taşır",
    holdsRole:
      "Her Kazıcının tek seferde taşıdığı cevheri artırır; Matkabın sağladığı ambar artışı bunun üzerine uygulanır.",
    cargoName: "Gemi Ambarları",
    cargoTag: "Her ambar daha çok taşır",
    cargoRole:
      "Akın ganimetini, dünyalar arası transferi ve ticaret konvoyunu birlikte artırır.",
    synthesisName: "Döteryum Sentezi",
    synthesisTag: "Rafineri seviye sınırını yükseltir",
    synthesisRole:
      "Her kademe, sahip olduğun bütün dünyalarda üç yeni Döteryum Rafinerisi seviyesi açar.",
    researchNeedCore: "Komuta Çekirdeğini {{level}}. seviyeye yükselt",
    researchAct: "Araştır",
    researchComplete: "araştırıldı",
    researchAt: "{{duration}} sonra araştırılabilir",
    researchIsotopeFirst: "Önce İzotop Spektrometrisi’ni araştır",
    researchDenseFirst: "Önce Yoğun Yakıt Hücreleri’ni araştır",
    researchGraviticFirst: "Önce Gravitik Yükler’i araştır",
    researchWarAt: "Savaş dönemi {{duration}} sonra başlar",
    researchCargoInsight: "Bir akında ambarını doldur; hedefte ganimet kalsın",
    researchShieldInsight: "Aegis akın hasarının en az {{share}}’ini emsin",
    warshipsBand: "Savaş gemileri",
    warshipsNote:
      "Akın filosunun savaş gücünü oluştururlar. Görevdeyken kendi dünyalarını savunamazlar.",
    supportBand: "Destek",
    supportNote:
      "Dövüşmezler. Ucuz kapasite ile daha kısa açıkta kalma süresi arasında seçim yap.",
    miningBand: "Madenci",
    miningNote:
      "Asteroit ve enkaz sahalarına gider; taşıyabildiği kaynağı üretim havuzuna getirir.",
    ownedGain: "Elinde",
    hullAwayCount: "{{count}} dışarıda",
    hullLocationCounts: "{{home}} ev · {{away}} dış",
    hullTier: "Lv{{tier}}",
    prospectorLimit: "{{owned}} / {{max}} · sınır",
  },

  grow: {
    multiplierBand: "Üretim uydusu",
    multiplierNote:
      "Körük, bu dünyanın alaşım, kristal ve döteryum üretimini %6 artırır ve ortak yörünge ağında bir yuva kaplar.",
  },

  projectSheet: {
    frontier: "Ufuk araştırması",
    complete: "Araştırma tamamlandı",
    cost: "Araştırma maliyeti",
    once: "Komutanın ortak Araştırma sırasına bir kez girer.",
  },

  blocked: {
    core: "Çekirdek {{level}}. seviye",
    uplink: "yörüngede Anten",
    orbitSlot: "boş yörünge yuvası",
    shipyard: "Tersane {{level}}. seviye",
    research: "{{research}} {{level}}. seviye",
    requirements: "Önce şunlar gerekli: {{requirements}}",
    maxed: "en üst seviyede",
    queueFull:
      "Sırada zaten 3 sipariş var. Bunu eklemek için biri bitsin veya birini iptal et.",
    queueFullShort: "Sıra dolu",
  },

  done: {
    raised: "{{name}} artık {{level}}. seviyede",
    instrument: "{{name}} {{level}}. seviyede devrede",
    satellite: "{{name}} yörüngeye yerleşti",
    built: "{{count}} {{name}} yapıldı",
    researched: "{{name}} tamamlandı",
    queued: "{{name}} {{level}}. seviye için sıraya alındı",
    queuedSimple: "{{name}} sıraya alındı",
    unitsQueued: "{{count}} {{name}} sıraya alındı",
  },

  buildSheet: {
    specialRole: {
      title: 'Özel görevi',
      nullifierEffect: 'Aktif Aegis · {{multiplier}} hasar',
      nullifierLimit: 'Ek hasar yalnız kalkana vurur; gemilere veya yer savunmalarına geçmez. Kalkan bitince normal saldırısını kullanır.',
      collectorEffect: 'Sağ kalan gemi başına en fazla {{amount}} kaynak',
      collectorUse: 'Saldırı filosuna savaş gemileriyle ekle. O savaşın enkazını toplar ve kaynakları eve getirir.',
      collectorLimit: 'Yağma kapasitesi eklemez; savunmada enkaz toplamaz. Asteroitlere veya enkaz sahalarına gönderilemez.',
    },
    eyebrowGround: "Yer savunması · hiç kalkmaz",
    eyebrowMobile: "Hareketli gövde",
    howMany: "Kaç tane",
    fewer: "{{name}} azalt",
    more: "{{name}} artır",
    quantity: "{{name}} adedi",
    max: "{{name}} için en fazla",
    maxShort: "En fazla",
    /* En fazla'dan tek dokunuşla geri dönmenin yolu. */
    reset: "{{name}} sayısını sıfırla",
    resetShort: "Sıfırla",
    build: "{{count}} tane yap",
    capped:
      "Elinde zaten {{count}} tane var, sınır bu. Dışarıdakiler de sayıldığı için bir tane daha yapamazsın.",
    heldOfMax:
      "Elinde {{max}} üzerinden {{owned}} var. Dışarıdakiler de sayılıyor.",
    defenceAfter: "Tamamlanınca evde {{count}} birlik olur",
    maxOf: 'Maks · {{value}}',
    byPurse: 'kaynak sınırı',
    byHangar: 'hangar sınırı',
    byGround: 'zemin sınırı',
    byBerth: 'yuva sınırı',
    cycle: 'Sınıf döngüsü',
    yardFill: 'Tersane sırası {{used}}/{{total}}',
    standing: '{{value}} kurulu',
  },
} as const;

export const itemSheet = {
  coreTierGuide: "Çekirdek seviyeleri ve gezegen kademeleri",
  coreTierCurrent: "Çekirdek Sv.{{level}} → Kademe {{tier}}",
  coreTierRule: "Gezegen kademesi her üç çekirdek seviyesinde bir artar. Vurgulanan satır mevcut kademeni gösterir.",
  coreTierLevel: "Çekirdek seviyesi",
  coreTierPlanet: "Gezegen kademesi",
  coreTierRange: "Sv.{{from}}–Sv.{{to}}",
  eyebrowNotInOrbit: "Yörüngede değil",
  eyebrowInOrbit: "Yörüngede",
  eyebrowNotInstalled: "Kurulu değil",
  eyebrowLevel: "Seviye {{level}}",
  actPutInOrbit: "Yörüngeye çıkar",
  actAlreadyInOrbit: "Zaten yörüngede",
  actInstall: "Kur",
  actRaise: "{{level}}. seviyeye çıkar",
  lockedNote: "Kilitli. Gereken: {{reason}}.",
  howItWorks: "Nasıl çalışır",
  ladderHeading: "Hangi seviye ne getiriyor",
  rungLevel: "Sv.{{level}}",
  nextLook: "Yeni görünüm · Sv.{{level}}",
  queueFill: "İnşaat sırası {{used}}/{{total}}",
  affordIn: "{{duration}} sonra yeter",
  short: "Kaynak yetmiyor",
  orbitalDoesHeading: "Ne işe yarar",
  orbitalOnce: "Bir kez alınır; yükseltilmez",
  orbitalFree: "Boş yuva: {{free}}/{{total}}",
  slotHeading: "Yörünge yuvası",
  slotAfter_one: "Kesikli yuvaya yerleşir; sonra {{count}} boş yuva kalır.",
  slotAfter_other: "Kesikli yuvaya yerleşir; sonra {{count}} boş yuva kalır.",
  nextSlotCore: "Komuta Çekirdeği {{level}} bir yuva daha açar.",
  orbitalNoSlot: "Boş yuva yok. Komuta Çekirdeği {{level}} bir sonrakini açar",
  orbitalNoSlotMax: "Boş yuva yok. Komuta Çekirdeğinin açtığı her yuva dolu",
} as const;

export const upgradeRow = {
  about: "{{name}} nedir",
  nextTierAlt: "{{name}} bir üst kademede",
  becomes: "olur",
  /** Merdivenin bittiği yer; bir kademe ancak bütünün karşısında değerlendirilir. */
  ceiling: "· tavan {{value}}",
  affordableIn: "Bu hızla <0>{{duration}}</0> sonra alabilirsin",
  /** İşin kendisi ne kadar sürer — cüzdanın değil, nesnenin saati. */
  takes: "{{duration}}",
  takesLabel: "Yapımı {{duration}} sürer",
  instant: "Anında · ≤5 dk",
  instantLabel: "Anında: 5 dakika ve altı yükseltmeler süresizdir",
  ladder: "Seviye {{level}} / {{max}}",
  level: "Seviye {{level}}",
} as const;

export const action = {
  verbRaise: "Yükselt",
  verbBuild: "Yap",
  verbInstall: "Kur",
  verbClaim: "Topla",
  verbSend: "Gönder",
  short: "Eksik",
  shortfallAlloy: "{{amount}} alaşım",
  shortfallCrystal: "{{amount}} kristal",
  shortfallDeuterium: "{{amount}} döteryum",
  shortfallJoin: " ve ",
  shortfallLabel: "Eksik: {{parts}} gerekiyor",
  statAttack: "Saldırı",
  statHull: "Defans",
  statSpeed: "Hız",
  statSpeedFixed: "sabit",
  statCargo: "Ambar",
  statCargoNone: "—",
  statSalvage: "Hurda",
  statRoom: "Hacim",
  statFuel: "Yakıt",
  statFuelPer: "Yakıt / 1.000 mesafe",
  statFuelNone: "—",
} as const;

export const planetHero = {
  capital: "Ana gezegen",
  colony: "Koloni gezegeni",
  /**
   * DÜNYANIN KENDİ KADEMESİ, PORTRESİNİN ALTINDA. Sahip raporu.
   *
   * Kademe, bütün galaksinin sıralandığı sayı — disk dünyanın boyunu ondan
   * çizer, her dosya onu yazar ve D168'den beri kimin kiminle dövüşebileceğini
   * o belirler. Oyuncunun KENDİ dünyaları dışında her yerde görünüyordu.
   */
  tier: "{{tier}}. kademe",
  firepower: "Ateş gücü",
  perHourSuffix: "/sa",
  /** E5: the orbit line under the world — "Orbit 1/2 · +1 at Core L15". */
  orbit: "Yörünge",
  disrupted: "Akın yedin, üretim durdu · {{countdown}}",
  defence: "Savunma",
  defenceNone: "Yok",
  defenceShips_one: "{{count}} gemi",
  defenceShips_other: "{{count}} gemi",
  defenceGuns_one: "{{count}} top",
  defenceGuns_other: "{{count}} top",
  defenceUnarmed_one: "hatta {{count}} yük gemisi",
  defenceUnarmed_other: "hatta {{count}} yük gemisi",
  defenceDocked_one: "{{count}} gemi Tamirhanede · savunmaz",
  defenceDocked_other: "{{count}} gemi Tamirhanede · savunmaz",
  fleetAway: "Havada {{count}} tane",
  shield: "Kalkan",
  shieldNone: "Yok",
  shieldNoAegis: "aegis yok",
  shieldOffline: "Devre dışı",
  shieldCoreOffline: "Komuta merkezi arızalı · Aegis sönük",
  defenceCoreOffline: "Yer topları devre dışı · komuta merkezi arızalı",
  shieldValue: "{{current}} / {{max}}",
  shieldMeter: "Aegis kalkan doluluğu",
  shieldRegen: "+{{amount}}/sa · birliklerden önce",
  vaultSafe: "Kasada güvende",
  storeLabel: "Depo",
  storeRule: "Depo yükseldikçe çubuk uzar; kalkanlı kutuyu akın alamaz.",
  alloyStore: "{{held}} / {{cap}} alaşım, {{safe}} kadarı korumalı",
  crystalStore: "{{held}} / {{cap}} kristal, {{safe}} kadarı korumalı",
  deuteriumStore: "{{held}} / {{cap}} döteryum, {{safe}} kadarı korumalı",
  alloySafe: "{{amount}} alaşım güvende",
  crystalSafe: "{{amount}} kristal güvende",
  deuteriumSafe: "{{amount}} döteryum güvende",
  atRisk: "Risk altında",
  atRiskValue: "{{amount}} açıkta",
  /** E5 production row: how full the store is, and the part the Vault keeps from a raid. */
  storeShare: "depo %{{pct}}",
  safeShare: "güvenli %{{pct}}",
  storeFull: "depo dolu",
} as const;

export const launch = {
  /** When the world is covered again, under the exposure: the mock's "Dönüş 23:06". */
  fuel: "Yakıt",
  eyebrow: "Saldırı",
  /** Kayda dayanarak yapılan taahhüt. Hedefin ne kadar eski olduğu burada söylenir. D151. */
  lastSeen: "en son {{age}} görüldü",
  /**
   * Teleskop keşfi hatırlansa da korsanın filosu ve yörüngesi günceldir.
   * Acil olan, hedefin ne kadar süre daha orada kalacağıdır.
   */
  goneIn: "{{duration}} içinde gidiyor",
  back: "Geri",
  launching: "Kalkıyor",
  commit: "Gönder · geri çağrılamaz",
  /** A raid on a world, which may be turned once while it flies (K8); a pirate raid keeps `commit`. */
  commitWorld: "Gönder",
  /** B14: the held commit, and the price line under the ships (K8: a world raid turns). */
  holdWorld_one: "{{count}} gemi gönder",
  holdWorld_other: "{{count}} gemi gönder",
  holdPirate_one: "{{count}} gemi gönder",
  holdPirate_other: "{{count}} gemi gönder",
  recallNote:
    "Yoldayken bir kez geri çağrılabilir — uçtuğu süre kadar sürede döner. Yakıt iade edilmez.",
  chooseFleet: "Filonu seç",
  send: "{{count}} gemi gönder",
  launched:
    "Filo gönderildi. Tahmini dönüş: {{duration}}. Gezegeninde {{count}} birlik savunmada kaldı.",
  whileAway: "Bu filo dışarıdayken",
  defending: "Evi {{count}} birlik savunuyor",
  nothingSent: "Henüz gemi seçmedin",
  exposedFor: "Tahmini filo yokluğu: {{duration}}",
  oneWayUnknown: "—",
  pace: "Uçuş hızı",
  paceHint: "Yavaşlatılan filo daha geç varır ve aynı hızla döner. Daha düşük hız yakıt bedelini azaltır. Yavaşlatma yalnız her uçuş ayağı 12 saati aşmıyorsa seçilebilir.",
  paceFull: "Tam",
  paceFuelValue: "{{amount}} döteryum",
  paceSaved: "{{amount}} döteryum tasarruf",
  paceDelay: "{{duration}} daha geç",
  paceExtra: "{{amount}} döteryum fazla",
  paceSooner: "{{duration}} daha erken",
  paceRounding: "Yakıt yuvarlaması nedeniyle bu filoda tasarruf oluşmuyor.",
  paceReset: "Seçilen hız uçuş süresi sınırını aştığı için bu filo tam hızla uçacak.",
  /* Bu taahhüdün reddedilme sebepleri; her biri butonun üzerinde yazılı. */
  noBay: "Boş uçuş yuvası yok",
  noFuel: "Döteryum yetmiyor",
  tooLate: "Sen varmadan gitmiş olur",
  /** Bu dünyada duran hiçbir gemi ona yetişemez. */
  unreachable: "Buradan hiçbir gemi yetişemez",
  /** Yetişebilecek var — ama bu seçimdeki en yavaş gemi değil. */
  tooSlow: "Yavaş gemileri geride bırak",
  /** Bir dünyaya yapılan akın ateş edebilmeli. Sunucu da bunu reddediyor. */
  noEscort: "Bir savaş gemisi ekle",
  shipyardRevolt: "İsyan var",
  cargo: "Kargo",
  salvage: "Hurdacıların sağ kalırsa enkazdan en fazla {{amount}} toplar",
  atHome: "evde {{count}}",
  away: "Havada {{fleet}} var. Buradan yalnızca bu dünyada duran gemileri gönderebilirsin.",
  awaySeparator: " · ",
  awayHull: "{{count}} {{name}}",
  fewer: "{{name}} azalt",
  more: "{{name}} artır",
  quantity: "{{name}} adedi",
  max: "{{name}} için en fazla",
  maxShort: "Maks",
  noShips:
    "Evde gemi yok. Tersanede yap ya da dışarıdakilerin dönmesini bekle.",
  warning:
    "Bu filo dönene kadar gezegenindeki savunmaya katılamaz. Gezegende {{count}} birlik kalır.",
  shieldWarning:
    "Bu akın başlangıç kalkanını bitirir. Kalkan kalktığında diğer komutanlar da sana akın edebilir.",
  recoveryShieldWarning:
    "Bu akın toparlanma kalkanını ve +%50 üretimi bitirir. Kalkan kalktığında diğer komutanlar da sana akın edebilir.",
  radiationLethal_one: "Bu rotadaki radyasyon {{count}} gemiyi varmadan yok eder. Basılı tutarsan yine de gönderilir.",
  radiationLethal_other: "Bu rotadaki radyasyon {{count}} gemiyi varmadan yok eder. Basılı tutarsan yine de gönderilir.",
  radiationHpOutbound: "Gidiş radyasyonu: gemi başına {{hp}} HP.",
  radiationHpReturn: "Dönen gemiler ayrıca {{hp}} HP hasar alır.",
  radiationHpHome: "Eve döner.",
  radiationHpStays: "Hedefte kalır.",
  radiationHpDose: "Uçuş radyasyonu: gemi başına {{hp}} HP.",
  radiationHpHealth: "{{count}}× {{hull}} · %{{health}} HP · {{hp}} / {{max}} HP",
  radiationHpDock: "Sağ kalan gemilerin yaraları kalır. Ücretli onarım için tamirhaneye kendin aktar.",
  radiationHpFree: "Sağ kalan gemilerin yaraları kalır. Ücretli onarım için tamirhaneye kendin aktar.",
  radiationHpCombat: "Savaş ek hasar verebilir.",
  radiationDock: "Rota radyasyondan geçiyor: her gemi gövdesinin yaklaşık %{{pct}} kadarını kaybeder. Sağ kalanların yaraları ücretli onarıma kadar kalır.",
  radiationPatched: "Rota radyasyondan geçiyor: her gemi gövdesinin yaklaşık %{{pct}} kadarını kaybeder. Sağ kalanların yaraları ücretli onarıma kadar kalır.",
  fleetsave: "Havadaki gemiler yağmalanamaz. Gezegenin yağmalanabilir.",
  range: "mesafe {{d}}",
  arrive: "Varış",
  homeLabel: "Dönüş",
  exposedShort: "filo dışarıda: {{duration}}",
  lootSub: "ganimet ~{{band}}",
  bay: "Uçuş yuvası",
  bayThis: "bu sefer 1",
  bayNone: "boş yok",
  stays: "Evde kalan",
  staysUnits_one: "{{count}} birim",
  staysUnits_other: "{{count}} birim",
  staysPower: "silahlı birlik değeri {{value}}",
  cargoEach: "{{amount}} kargo/gemi",
  cargoAdds: "+{{amount}} kargo",
  paceBrief: "daha az yakıt · yavaş uçuş ≤12 sa",
  priceRules: "Uçuş kuralları",
  awayFor: "{{world}} · {{duration}} bu filo olmadan",
  awayOpen: "{{world}} · filo dönene dek onsuz",
  pirateRecall: "Bu akını çatışmadan önce bir kez geri çağırabilirsin.",
  shieldShort: "Başlangıç kalkanın biter",
  recoveryShieldShort: "Toparlanma kalkanın ve +%50 üretim biter",
  escort: "Komutan gemisi filoya eşlik etsin",
  escortLabel: "Komutan gemisi",
  escortBonusAkinci: "hasar +{{pct}}%",
  escortBonusMuhafiz: "gövde ve kalkan +{{pct}}%",
  escortBonusKilavuz: "yol −{{time}}% · yakıt −{{fuel}}%",
  escortRule: "Ateş etmez, vurulmaz. Savaş kaybedilirse {{minutes}} dk tamire girer.",
  escortRuleDefence: "Ateş etmez, vurulmaz. Yalnız savunma hattı kesin yenilirse {{minutes}} dk tamire girer.",
  escortGain: "Kazanç: savaşın büyüklüğüne göre {{min}}–{{max}} gemi XP'si, savaş olmazsa {{idle}}. Her dönüşte {{service}} dk bakım.",
  escortMonument: "Anıt alınırsa filo anıtı tutar, komutan gemisi eve tek döner.",
  escortRepair: "Tamirde · {{clock}}",
  escortService: "Bakımda · {{clock}}",
  escortYarik: "Yarık'ta uçuyor",
  escortAway: "Başka bir filoya eşlik ediyor",
} as const;

export const transfer = {
  fuel: "uçuş yakıtı",
  cooldown: "Boşaltılıyor — {{duration}} kaldı",
  homewardFuel: "Yarı fiyat — kendi dünyaların arasında. Saldırı tam öder.",
  cargoFuelAdjusted: "Yakıt için yer ayrıldı. Döteryum yükü {{before}} miktarından {{after}} miktarına düşürüldü.",
  /** Under the pace rungs: what a slower TRANSFER buys — time in the air. */
  paceHint: "Havadaki gemiler yağmalanamaz. Yavaşlatılan filo daha geç varır; dönüş grubu da aynı hızla döner. Daha düşük hız yakıt bedelini azaltır. Yavaşlatılan her uçuş ayağı en fazla 12 saat olabilir.",
  fuelShort: "{{short}} eksik",
  eyebrow: "Dünyalar arası transfer",
  returnEta: "Çıkışa dönüş {{duration}} sonra · {{time}}",
  eta: "Varış",
  capacity: "Yük",
  fleet: "Gemiler",
  homeDefence: "Çıkış dünyasında {{ships}} gemi kalır · {{power}} ateş gücü",
  afterDelivery: "Teslimattan sonra",
  cargoShips: "Yük gemileri",
  otherShips: "Diğer gemiler",
  stay: "Gittiği yerde kalsın",
  return: "Geri dönsün",
  returnHint: "Geri dönecek gemiler önce kaynağı bırakır. Dönüş yakıtı şimdi ödenir.",
  cargo: "Kaynaklar",
  alloy: "Alaşım",
  crystal: "Kristal",
  deuterium: "Döteryum",
  commit: "Transfer et",
  /** B14: what stops a transfer, on the held commit rather than a grey button. */
  noRoom: "Varış Hangarında yer yok",
  overLoad: "Ambarın taşıyabileceğinden fazla",
  sending: "Yola çıkıyor",
  launched: "Transfer yola çıktı · {{duration}}",
  /** The recall rule and the two limits on what moves. Faz 2A.4 made "one way" false. */
  recallOnce: "Yolda bir kez geri çağrılabilir.",
  rules: "Yoldayken bir kez geri çağrılabilir; uçtuğu süre kadar sürede döner. Yer savunması taşınamaz; ambarı olan tüm gemiler kaynak taşıyabilir.",
  hullNone: "Bu dünyada yok",
  holdReady: "Seçilen gemiler kaynak taşır. Ambar: {{capacity}}.",
  destinationLabel: "Hedef Hangarı",
  holdNeedsLoad: "Kaynak taşımak için yukarıdan ambarı olan bir gemi seç.",
  holdNoCarrier: "Bu dünyada ambarı olan gemi yok.",
  /** Hedefin yer çubuğunun altyazısı; sayıları çubuğun kendisi çiziyor. */
  /** Gemi sayısını gösteren işaretlerin ekran okuyucu karşılığı. */
  hullPacked: "{{held}} {{name}} içinden {{packed}} tanesi yüklendi",
  /** Yük sürgüsünün altındaki çubuğun altyazısı: bu transferle giden. */
  cargoSending: "Gönderiyorsun",
} as const;

export const capacity = {
  fit: "daha sığar",
  full: "DOLU",
  /* The two ends of a room card's bar, each under the part it describes. */
  used: "dolu",
  free: "boş",
  reading: "{{total}} kapasitenin {{used}} kadarı dolu",
} as const;

/**
 * KOLONİ ARIZALARI. Ses tonu: olan biteni söyler, alarm vermez.
 *
 * Her cümle DURMUŞ bir şeyi adlandırıyor ve neyi durdurduğunu söylüyor; hiçbiri
 * "uyarı" ya da "kritik" demiyor. Üç dünya tutmanın sıradan bir parçası bu; bağıran
 * bir metin ya oyuncuya görmezden gelmeyi öğretirdi ya da dört küçük arızayı felaket
 * gibi gösterirdi.
 */
export const faults = {
  protection: {
    paused: "Arıza koruması duraklatıldı · {{time}} kaldı",
    active: "{{time}} boyunca yeni arıza oluşmaz",
    rule: "Bu kolonide herhangi bir bina geliştirmesi başlat; arıza koruması 12 saate yenilensin.",
    existing: "Mevcut arızaları onarman gerekir. Savaş hasarı ve sadakat kaybı devam eder.",
  },
  title: "Arızalar",
  mark: "Arıza var",
  launchBlock: {
    SILENT_SPACE: "Sessiz Uzay’da kapalı — dönünce açılır",
    SHIPYARD_REVOLT: "Tersanede isyan var",
    PROSPECTOR_FAULT: "Kazıcı merkezi arızalı",
  },
  strip: {
    title: "Onarım",
    capacity: "{{count}} ekip",
    lane: "{{slot}}. ekip",
  },
  tab: "Arızalar",
  name: {
    REFINERY_OUTAGE: "Alaşım kesintisi",
    EXTRACTOR_OUTAGE: "Kristal kesintisi",
    PLANT_OUTAGE: "Döteryum kesintisi",
    VAULT_LEAK: "Depo sızıntısı",
    CORE_OUTAGE: "Çekirdek kesintisi",
    TELESCOPE_FAULT: "Teleskop arızası",
    SHIPYARD_REVOLT: "Tersanede isyan",
    PROSPECTOR_FAULT: "Kazıcı arızası",
  },
  stopped: {
    REFINERY_OUTAGE: "Alaşım Rafinerisi çalışmıyor. Bu gezegen alaşım üretmiyor.",
    EXTRACTOR_OUTAGE: "Kristal Ocağı çalışmıyor. Bu gezegen kristal üretmiyor.",
    PLANT_OUTAGE: "Döteryum Rafinerisi çalışmıyor. Bu gezegen döteryum üretmiyor.",
    VAULT_LEAK: "Depodan sızan kaynaklar yörüngede bir enkaz sahası oluşturur. Teleskop menzili buraya ulaşan komutanlar sahayı görebilir ve kaynakları toplayabilir.",
    CORE_OUTAGE: "Komuta Çekirdeği çalışmıyor. Aegis ve yer savunması devre dışı. Gezegendeki gemiler savunmaya katılmaya devam eder.",
    TELESCOPE_FAULT: "Teleskop çalışmıyor. Onarılana kadar bu gezegenin görüşü temel görüş menziliyle sınırlı.",
    SHIPYARD_REVOLT: "Bu gezegenden yeni görev başlatılamaz. Uçuştaki gemiler geri dönmeye devam eder.",
    PROSPECTOR_FAULT: "Bu gezegenden Kazıcı gönderilemez. Görevdeki Kazıcılar geri çağrılabilir.",
  },
  toll: {
    title: "Sana neye mal oluyor",
    rate: "{{amount}}/sa",
    what: {
      REFINERY_OUTAGE: "alaşım üretilmiyor",
      EXTRACTOR_OUTAGE: "kristal üretilmiyor",
      PLANT_OUTAGE: "döteryum üretilmiyor",
      VAULT_LEAK: "yörüngeye sızıyor",
    },
  },
  loyalty: {
    title: "Bu dünyanın sadakati",
    battleLoss: "Hafif yenilgi −15 · ağır yenilgi −30 · Ölüm Yıldızı −{{strike}}",
    why_one: "{{count}} arıza yüzünden düşüyor. Sıfırda koloniyi ve üzerindeki filoyu kaybedersin.",
    why_other: "{{count}} arıza yüzünden düşüyor. Sıfırda koloniyi ve üzerindeki filoyu kaybedersin.",
    stake: "Sıfırda koloni kopar: üzerindeki filo ve onarımdaki gemiler onunla gider. Havadaki filolar başkente iner.",
    bar: "%{{value}}",
    left: "{{time}} kaldı",
  },
  price: {
    title: "Onarım",
    range: "{{min}}–{{max}} dk",
    drawn: "Kesin süre, onarım başladığında belirlenir.",
  },
  repair: "Onar",
  crewOn: "Bir ekip başında",
  noCancel: "Başlayan onarım iptal edilemez.",
  lanesFull: "{{count}} ekibin hepsi dışarıda",
  short: "Kasa yetmiyor",
  crewsFree: "{{free}}/{{count}} ekip boşta",
  started: "Onarım başladı.",
  failed: "Başlatılamadı.",
} as const;
