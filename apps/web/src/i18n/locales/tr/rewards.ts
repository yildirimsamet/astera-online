/**
 * ÖDÜLLER.
 *
 * Türkçe yazıldı, İngilizceden çevrilmedi. Bu ekranın iki işi var: oyuncuya *ne
 * yapması gerektiğini* ve *karşılığında ne alacağını* söylemek. Hiçbir cümle
 * tebrik etmez, acele ettirmez, geri sayım tutmaz; burası duran bir teklif
 * listesi, peşine düşülen bir kampanya değil.
 *
 * Başlıklar ödülün değil HEDEFİN adını taşıyor — "Keşif Ödülü I" değil, "Yollanan
 * sondalar". Çünkü listenin asıl işi, yeni bir komutana daha denemediği oyun
 * parçalarını göstermek: sonda, akın, madencilik ve enkaz toplama.
 */
export const rewards = {
  empty: 'Gösterilecek ödül hedefi yok',
  emptyHint: 'Kontrol etmek için ödül listesini yeniden yükle.',
  summaryClaimed: "Alınan kademeler",
  eyebrow: 'Görevler ve hedefler',
  title: 'Ödüller',
  intro:
    'Süresi dolmaz, seri istemez. Ödül depoya girer; korumasız kısmı yağmalanabilir.',

  waiting: '{{count}} ödül seni bekliyor',
  allTaken: 'Bütün hedeflerin ödüllerini aldın.',

  claim: 'Al',
  /** The supply pod over the list: the next ready payout, opened by a tap (C34). */
  welcome: {
    board: 'Yeni Komutan · 7 Kutu',
    rule: 'Yenisi, açtıktan {{gap}} saat sonra hazır; beklerse kaybolmaz.',
    title: 'Komutan kutusu {{box}}/{{of}}',
    opened: 'Açıldı',
    ready: 'Hazır',
    hold: 'Basılı tut',
    wait: '{{time}} sonra',
    big: 'Büyük kutu',
    later: 'Sabit ödül',
    poured: 'Depoya: {{purse}}',
    skinRingHelios: 'Helios Halkası',
    skinEngineTitan: 'Titan İtkisi',
    /** The week's two looks on their stage over the boxes, and as they are won (owner 2026-12-23). */
    prize: 'Özel ödül',
    openNow: 'Şimdi aç',
    inNext: 'Sıradaki kutuda',
    left_one: '{{count}} kutu kaldı',
    left_other: '{{count}} kutu kaldı',
    owned: 'Senin',
    whereRing: 'Tüm gezegenlerinin çevresinde görünür',
    whereEngine: 'Tüm filolarının motor alevi olur',
    whereFlag: 'Klan lideri tüm üyelerin filoları için takar',
    wherePlanet: 'İstediğin gezegene giydir, dilediğinde değiştir',
    wonTitle: 'Yeni görünüm',
    wornRing: 'Artık tüm gezegenlerinde',
    wornEngine: 'Artık tüm filolarında',
    wornFlag: 'Artık klan sancağında',
    wornPlanet: 'Artık ana gezegeninde',
    seeGalaxy: 'Galakside göster',
    goOn: 'Devam',
  },
  /** GÜNLÜK GÖREVLER (owner, 2026-11-24): four acts, each paying a small purse once a UTC day. */
  /** The page's rooms, on a painted rail (owner 2026-12-31): one short word each. */
  tabs: {
    label: 'Ödül bölümleri',
    today: 'Bugün',
    trophy: 'Kupa Yolu',
    boxes: 'Kutular',
    goals: 'Hedefler',
    share: 'Paylaş',
  },
  trophyRoad: {
    title: 'Kupa Yolu',
    subtitle: 'Gerçek rakiplerle savaş, kupa yükseldikçe kalıcı ödüller ve rütbeler aç.',
    peak: 'Zirve: {{peak}}',
    peakRule: 'Kupan düşse bile açtığın duraklar kilitlenmez.',
    current: 'Güncel: {{trophies}}',
    dailyRate: 'Günlük Zafer Sandığı: +{{gems}} Elmas',
    nextRank: 'Sonraki rütbe: {{rank}} ({{trophies}} kupa · +{{gems}} Elmas/gün)',
    topRank: 'En yüksek rütbeye ulaştın.',
    exclusive: 'Özel · Satın Alınamaz',
    rankUnlock: 'Rütbe: {{rank}}',
    stripReady: '{{count}} ödül hazır',
    stripNext: 'Sıradaki durak: {{stop}} kupa',
    stripAllDone: 'Tüm Kupa Yolu tamamlandı',
    open: 'Kupa Yolu',
    ranks: {
      UNRANKED: 'Acemi',
      SCOUT: 'Keşifçi',
      RAIDER: 'Akıncı',
      FLEET_COMMANDER: 'Filo Komutanı',
      STAR_ADMIRAL: 'Yıldız Amirali',
      GALAXY_LEGEND: 'Galaksi Efsanesi',
    },
  },
  victoryChest: {
    title: 'Günlük PvP Zafer Sandığı',
    starsProgress: '{{have}} / {{goal}} yıldız',
    openNow: 'Sandığı aç',
    goBattle: 'Savaşa git',
    guaranteed: 'Garanti ödül',
    surprise: 'Sürpriz bonus',
    adOffer: 'Reklam İzle: +{{gems}} Elmas',
    adDone: 'Reklam bonusu alındı',
    claimedToday: 'Bugün açıldı',
    about: 'Zafer Sandığı oranları ve kurallar',
    rule: 'Gerçek oyuncu üslerine yaptığın saldırılarda kazandığın yıldızlar ve 0 yıldızla kırılan başarılı üs savunmaları (+1 yıldız) sayılır. Tarafsız üsler ve korsanlar sayılmaz. Seri zorunluluğu veya ceza yok; her gün 00:00 UTC’de sıfırlanır.',
    pity: 'Büyük Ödül garantisi: {{have}}/{{max}} sandık',
    raidChip: 'Zafer Sandığı: {{have}}/{{goal}} ★',
    raidReady: 'Günlük Zafer Sandığı hazır!',
    surpriseTitle: {
      EXTRA_RESOURCES: '+%50 Ek Kaynak',
      CAPSULES: 'Hazır Savaş Kapsülü',
      GEM_POUCH: 'Elmas Kesesi',
      COMMANDER_XP: 'Komutan +{{xp}} XP',
      JACKPOT: 'Büyük Ödül!',
    },
    oddsLabel: {
      EXTRA_RESOURCES: '+%50 ek kaynak',
      CAPSULES: '1–2 hazır savaş kapsülü',
      GEM_POUCH: 'Elmas kesesi (2× rütbe elması)',
      COMMANDER_XP: 'Komutan +100 XP mührü',
      JACKPOT: 'Büyük Ödül (3× elmas ve kaynak)',
    },
  },
  /** What waits in the capsule on the front, and the goal that stands there when nothing does. */
  stageReady_one: '{{count}} ödül hazır',
  stageReady_other: '{{count}} ödül hazır',
  nextUp: 'Sıradaki hedef',
  more: { title: 'Daha fazla kazan', invite: 'Arkadaşını davet et' },
  daily: {
    title: 'Günlük görevler',
    granted: '+{{alloy}} alaşım · +{{crystal}} kristal · +{{honor}} Honor',
    resets: '{{time}} sonra yenilenir',
    about: 'Günlük görevler nasıl işler',
    rule: 'Bugün yaptıkların sayılır; gün 00:00 UTC\'de, herkes için aynı anda yenilenir. Hazır olan görevi al: ödül başkentinin deposuna girer, orada çalınabilir. Kaçırdığın gün hiçbir şey kaybettirmez.',
    jobsRule: 'Bugün yaptıkların sayılır. Baskın, savaşı bitince sayılır; kaybetsen de olur. İlk 30 saniyede çekilirsen veya filon savaşmadan dönerse sayılmaz. Maden uçuşu asteroitten kaynak çıkarınca, sonda yola çıkınca sayılır. Gün 00:00 UTC\'de herkes için yenilenir; o ana kadar almadığın ödül silinir. Kaçırdığın gün başka hiçbir şey kaybettirmez.',
    quests: {
      PROBES: '3 sonda gönder',
      RIFT: 'Yarık\'a gir',
      PIRATE: 'Bir korsan avla',
      ASTEROID: 'Bir asteroit kaz',
      RAID: '1 baskın yap',
      MINE: '2 maden uçuşu yap',
      PROBE: '1 sonda gönder',
    },
  },
  takeAll: "Tümünü al · {{count}}",
  go: 'Git',
  openPod: 'Kapsülü aç',
  claimed: 'Alındı',
  /** Kalanı söyler, azarlamaz. */
  toGo: '{{count}} tane kaldı',
  locked: 'Kapalı',

  goalCount: '×{{n}}',
  goalLevel: 'S{{n}}',
  progressCount: '{{have}} / {{need}}',
  progressLevel: 'S{{have}}',
  progressDone: 'Tamamlandı',

  granted: '+{{alloy}} alaşım · +{{crystal}} kristal',
  overCap:
    'Depo sınırı aşılır: kaynak kaybolmaz, ama yer açana dek üretimi toplayamazsın.',
  overCapBase:
    'Depo sınırı aşılır: ödül eksiksiz eklenir, yer açana dek üssündeki toplayıcılardan kaynak çekemezsin.',

  /**
   * Her zincir için ad ve etiket. Ad hedefin NE olduğunu, etiket birinin bunu
   * neden isteyeceğini söyler; on bir kartı tarayan biri ikisine de ihtiyaç duyar.
   */
  chains: {
    VAULT: { name: 'Depo', tag: 'Deponu derinleştir ve bir kısmını akına kapat' },
    PIRATE: { name: 'Yenilen korsanlar', tag: 'Farklı korsanları yen; gemilerin sağ kalsın' },
    PROBE: { name: 'Yollanan sondalar', tag: 'Hedefe gitmeden önce bilgi topla' },
    RAID: { name: 'Akın yapılan dünyalar', tag: 'Her farklı dünya bir kez sayılır' },
    RAID_V2: { name: 'Kazanılan baskınlar', tag: 'En az 1 yıldızla kazanılan üs baskınları sayılır' },
    TROPHIES: { name: 'Kupa topla', tag: 'Üs savaşlarıyla kupa sıralamasında yüksel' },
    CORE: { name: 'Komuta Çekirdeği', tag: "Hangar dışındaki binaların seviye sınırını yükselt" },
    CORE_V2: { name: 'Komuta Merkezi', tag: 'Yeni binaların ve yüksek seviyelerin kilidini aç' },
    SHIPYARD: { name: 'Tersane', tag: 'Yeni gemi sınıfları ve daha hızlı üretim' },
    REFINERY: { name: 'Alaşım Rafinerisi', tag: 'Saat başı alaşım' },
    EXTRACTOR: { name: 'Kristal Ocağı', tag: 'Saat başı kristal' },
    SHIPS: { name: 'Üretilen Oklar', tag: 'Sezon boyunca sayılır' },
    AEGIS: { name: 'Aegis', tag: 'Dünyanın üstünde bir kalkan' },
    MINE: { name: 'Kazılan asteroitler', tag: 'Hareketli kayaya Kazıcı gönder' },
    SALVAGE: { name: 'Toplanan enkaz', tag: 'Enkaz sahasından kaynak getir' },
    SOCIAL: { name: '@JoinAstera hesabını takip et', tag: 'Hesap başına, bir kez' },
  },

  /**
   * Topluluk ödülü; oyunun dışında yapılacak tek iş olduğu için açıklama değil
   * TALİMAT olarak yazıldı. Üç adım, yapılacakları sırasıyla.
   */
  social: {
    how: "Nasıl kazanılır",
    howFact: "X'te üç adım.",
    eyebrow: 'Topluluk ödülü',
    handle: '@JoinAstera',
    url: 'https://x.com/JoinAstera',
    alloy: 'alaşım',
    crystal: 'kristal',
    open: "@JoinAstera'yı X'te aç",
    step1: '@JoinAstera hesabını takip et; aşağıdaki düğme yeni sekmede açar.',
    step2: 'Bize komutan adını yazıp DM at:',
    step3: 'Elle kontrol ediyoruz. Onayladığımız anda ödül burada seni bekliyor olacak.',
    pending: 'Mesajın bekleniyor',
    ready: 'Onaylandı; ödülünü al',
    /**
     * Bunu zaten almış oyuncu okur. "Alındı" demek yetmiyor: paneldeki diğer her
     * kart bunu BU sezon için söyler ve yeni galakside hepsi geri gelir. Bu
     * gelmez; kart da bunu açıkça söylüyor ki kimse zaten takip ettiği hesabı
     * yeniden takip edip gelmeyecek bir onayı beklemesin.
     */
    forever: 'Ödendi. Bu bonusu hesap başına bir kez veriyoruz; yeni galakside geri gelmez.',
  },
} as const;
