# Astera Online v2 — Çıkış Hazırlık, Onboarding, Stage Provası ve Rollback Planı

**Tarih:** 2026-12-20  
**Çalışma Dalı / Worktree:** `feat/astera-v2` (`/home/yildirim/Desktop/Coding/MyProjects/blindspace-astera-v2`)  
**Amaç:** v2'yi gerçek production kalitesinde eksiksiz, sızıntısız ve tutarlı hâle getirmek; ardından önce **stage** ortamında tam bir production provası yapıp güvenle canlıya geçmek (ve istenirse tek hamlede mevcut canlı v1'e geri dönebilmek).

---

## 0. Kilitlenmiş Kararlar ve Mevcut Başlangıç Durumu (2026-12-20)

### Tamamlanmış Olanlar (Tekrar Yapılmayacak)
- **Monetizasyon & Mağaza:** Elmas mağazası (6 CoC paketi), AdMob SSV + 4 izle-kazan yerleşimi (`v2.shop_gems`, `v2.queue_speedup`, `v2.collector_boost`, `v2.comeback_bonus`), RevenueCat/Play (52 aktif SKU), Polar/Shopier web Elmas, v2 worker `ad_settle`/`sweepAdWatches` ve iade korumaları tamamlandı ve test edildi (`49d33edb`).
- **Konsollar:** Play (52 ürün, RTDN, lisans testi, Reklamlar + Veri güvenliği incelemede), RevenueCat (52 ürün, webhook hazır/kapalı, Android public key kasada), AdMob (onaylandı, Avrupa + ABD UMP mesajları etkin), Meta for Developers (Android platformu, App ID `1673211577499984` + Client Token kasada).
- **İmzalı v21 AAB (`1.0.20`):** `out/mobile-artifacts/native-production-release/astera-native-production-v21.aab` derlendi ve doğrulandı. *(Bu plandaki web/onboarding değişikliklerinden sonra OTA veya v22 AAB ile güncellenecek.)*

### Sahip Kararları (2026-12-20)
1. **Meta kapsamı:** Yalnız kurulum/yükleme (`ActivateApp`) optimizasyonu; satışlar Meta'ya bildirilmez (`RevenueCat → Meta` kapalı; `privacy.html` ve `gizlilik-politikasi.html` güncellendi).
2. **Kapalı çıkacak özellikler:** Anıtlar, Aylar, Korsanlar, Sur (`ENERGY_WALL`), Stratejik Silahlar, Koloni/Yerleşim, Sentez/Asteryum, Arızalar, Başlangıç Galaksisi, Botlar, Arena (Komutan Gemisi), Klan Savaşı/Savunma Desteği/Yardımı, Tatil Modu, Ticaret/Konvoy, Bilinmeyen Sinyaller, **Günlük Görevler (`Daily Quests`)**, **Brand Recall (Marka Testi)**.
3. **v2'de açık ve v2'ye uyarlanacak özellikler:** Dinamik Nötr Üsler (v1 benzeri oyuncu sayısına göre büyüyen), Kupa tabanlı Sıralama + Harita Taçları + Klan Gücü, v2 Kilometre Taşı Ödülleri (6 zincir, kaynak + ölçülü Elmas), v2 Hoş Geldin Haftası (7 kutu, kaynak + ölçülü Elmas + 2 kozmetik), CoC tarzı 6 adımlı canlı v2 Onboarding.
4. **Sıralama:** Önce tüm düzeltmeler ve özellikler temizce bitirilip doğrulanacak (Faz 1–5), **ardından** temiz v2 veritabanıyla stage provası yapılacak (Faz 6), son olarak canlı v2 geçişi ve geri dönüş güvencesi uygulanacak (Faz 7).

### Uygulanan Game Dev Handbook İlkeleri (`CLAUDE.md` §4.1)
- `DF-04` (İlk 5 dakika), `DF-10` (Oynatarak tek seferde tek fikir öğretme)
- `PE-01` (Erken ödülleri öne çekme), `PE-03` (Güçlenmenin en iyi yolu oynamak), `PE-09` (Ekonomi kaynak/tüketim dengesi), `PE-10` (Öngörülebilir + uzun vadeli ödül takvimi)
- `EN-03` (Atomik check-and-update & idempotency), `EN-07` (Güvenli dağıtım ve hızlı geri alma), `EN-08` (Geriye uyumlu şema), `EN-12` (Yedekleme ve geri yükleme provası), `EN-13` (Zorunlu TDD regresyon kapıları)
- `UI-06` & `UI-08` (Anlık geri bildirim ve bayat olmayan HUD)

> **Genel Çalışma Kuralı (`CLAUDE.md` §3 & §5):** Her fazda **önce test yazılır (FAIL doğrulanır)**, sonra en sade çözüm uygulanır (PASS doğrulanır). Orta/uzun testler `node tools/heavy.mjs` ile koşulur; uzun ekonomi simülasyonları (`--include-long-tests`) kullanıcı açıkça istemeden asla koşulmaz.

---

## Faz 1 — Güvenlik, Kapalı Özellik Kapıları ve Dağıtım Altyapısı

**Hedef:** v2'de kapalı olması gereken hiçbir v1 mekaniğinin backend'den exploit edilememesini, `rulesetVersion = 23` yüzünden yanlışlıkla açılmamasını ve stage/OTA dağıtımlarının güvenli çalışmasını sağlamak.

### Ne Yapılacak & Nasıl Yapılacak

1. **Stage Compose `arena` İzolasyonu (`docker-compose.stage.yml`):**
   - `arena` servisi stage overlay'inde override edilecek (farklı `container_name: astera-arena-stage`, `${ASTERA_STAGE_IMAGE}`, farklı port `127.0.0.1:3320:3220` ve `profiles: [arena]` ile varsayılan `up -d`'de hiç kalkmaması sağlanacak).
   - `apps/server/src/arena/server.ts` içine savunma amaçlı kontrol: `ASTERA_ENGINE_MODE === 'v2'` iken arena başlatılmaya çalışılırsa uyarı/red.

2. **Migration CLI'da `engineMode` Aktarımı (`apps/server/src/cli/season.ts`):**
   - `season.ts:336` içindeki `await runMigrations(db)` çağrısı `await runMigrations(db, { engineMode: env.ASTERA_ENGINE_MODE })` olarak güncellenecek (böylece `deploy.sh` veya manuel `season migrate` v2'de v1 arıza olayları kurmayacak).

3. **OTA Derlemesinde Play Mağazasının Kapanmasını Önleme (`Dockerfile`, `deploy/deploy.sh`):**
   - `Dockerfile` içindeki `ota-build` aşamasına `ARG VITE_REVENUECAT_ANDROID_KEY=""` ve `ENV VITE_REVENUECAT_ANDROID_KEY=${VITE_REVENUECAT_ANDROID_KEY}` eklenecek.
   - `deploy/deploy.sh` (`ota-build` çağrısına) `--build-arg VITE_REVENUECAT_ANDROID_KEY="${VITE_REVENUECAT_ANDROID_KEY:-}"` geçirilecek.
   - Yeni test (`stage-deployment.test.ts` veya `android-release-config.test.ts`) `Dockerfile` ve `deploy.sh`'in bu argümanı taşıdığını doğrulayacak.

4. **v2 Galaksi Seçimi & `seat.ts` İzolasyonu (`apps/server/src/services/v2/seat.ts`):**
   - `galaxyWithRoom` sorgusu `gte(seasons.rulesetVersion, BASE_RULESET_VERSION)` filtresiyle sınırlandırılacak — v2 oyuncusu asla v1 sezonuna oturmayacak.
   - Yeni shard ordinal'ı yalnız `open` listesinden değil, tüm `shards` tablosundaki `max(ordinal) + 1` üzerinden hesaplanacak (`23505` çarpışmasını önler).

5. **`engineGate.ts` ile Tüm Kapalı v1 Yazma Rotalarının Kapatılması (`apps/server/src/routes/engineGate.ts`):**
   - `V1_ONLY_WRITES` listesine eklenecek rotalar (`404 NOT_IN_THIS_GAME`):
     - **Klan Savaşı / Savunma Desteği / Yardım (KRİTİK):** `/api/clan/war/*` (tüm POST'lar), `/api/clan/support*`, `/api/clan/aid/launch` (veya tüm `/api/clan/aid/*`).
     - **Tatil Modu (YÜKSEK):** `/api/vacation`, `/api/vacation/end` (veya `routes/vacation.ts`'deki tüm POST'lar).
     - **Koloni / Transfer / Duruş / Çoğul İptal:** `/api/fleet/settle`, `/api/fleet/transfer`, `/api/planets/:planetId/defence-posture`, `/api/planets/:planetId/build-orders/:orderId/cancel`, `/api/planets/:planetId/research-orders/:orderId/cancel`.
     - **Kapalı Etkinlik & PvE Rotaları:** `/api/monuments/*`, `/api/pirates/*`, `/api/trade/*`, `/api/intergalactic-convoy/*`, `/api/unknown-signals/*`, `/api/dev/unknown-signal`, `/api/newcomer-scenario/*`.
     - **v2'de Kapatılan Eski Ödül/Görevler:** `/api/daily-quests/claim`, `/api/session/brand-recall`.
   - `GET /api/daily-quests` ve `GET /api/session/brand-recall` (veya `routes/dailyQuests.ts`, `routes/brandRecall.ts`): v2 modunda boş/kapalı dönecek (ve `registerAccount` v2'de yeni hesaplara Brand Recall satırı yazmayacak).

6. **Sistemik `rulesetVersion = 23` Sızıntı Korumaları (`packages/rules/src/` & `apps/server/src/`):**
   - `moonsEnabled`, `synthesisEnabled`, `hpRadiationApplies`, `clanDefenseApplies`, `admiralApplies` fonksiyonlarına `!baseApplies(rulesetVersion)` koruması eklenecek.
   - Böylece `/api/season` v2'de `features: { moons: false, synthesis: false }` dönecek; v1 özellik bayrakları yanlışlıkla açılmayacak.

### Nelere Dikkat Edilecek
- `packages/rules` içindeki mevcut v1 testleri (`rulesetVersion <= 22`) kırılmamalı; yalnız `rulesetVersion >= 23` (`baseApplies`) durumunda kapalı dönmeli.
- `hpRadiationApplies` v2'de kullanılıyor mu? Kontrol edilmeli: v2 kuşatma ve savaş motoru (`siege2d`/`base2d`) `hpRadiationApplies`'a bağlı değil; yalnız v1 anıt/radyasyon/gemi hasarı kullanıyor. Testle doğrulanacak.
- `engineGate.ts`'e eklenen yollar `routes/*.ts`'deki gerçek Fastify path pattern'leriyle (`:id` vs `:planetId` vb.) **birebir** eşleşmeli — yoksa `onRequest` hook'u yakalamaz! Her kapalı rota için `v2-closed-v1-routes.test.ts` içinde gerçek HTTP `404` testi yazılacak.

### Çıkış Kapısı
- `v2-closed-v1-routes.test.ts`, `engine-mode.test.ts`, `engine-mode-compose.test.ts`, `stage-deployment.test.ts` ve ilgili `packages/rules` testleri **PASS**.

---

## Faz 2 — Dinamik v2 Nötr Üsler (Oyuncu Sayısına Göre Büyüyen PvE Hedefleri)

**Hedef:** v1'deki kademeli/dinamik nötr dünya modelini v2'ye taşımak — taze açılan bir v2 galaksisinde ilk dakikadan itibaren saldırılacak hedefler olması ve oyuncu sayısı arttıkça nötr üs sayısının tavanına (130) doğru otomatik büyümesi.

### Ne Yapılacak & Nasıl Yapılacak

1. **Kural Katmanı (`packages/rules/src/base2d/neutral.ts`):**
   - **Zorluk basamakları:** `KM_BY_TIER` güncellenir: **`{ 1: 2, 2: 5, 3: 7 }`** (`T1 = KM 2`, `T2 = KM 5`, `T3 = KM 7`) — böylece yeni başlayan KM 1–2 oyuncusu ilk filosuyla T1 nötr üssü yenebilir (`PE-01`).
   - **Dinamik talep formülü (`V2_NEUTRAL_OPENING` & `v2NeutralDemand(playerCount)`):**
     - Açılış tabanı (`initial`): **`15 T1 + 8 T2 + 3 T3 = 26 nötr üs`** *(v1 `NEUTRAL_OPENING.initial` ile aynı)*.
     - Oyuncu sayısına göre dinamik hedef (`playerCount` = galaksideki aktif oyuncu sayısı):
       - `T1`: `min(76, max(15, ceil(playerCount * 0.25)))`
       - `T2`: `min(38, max(8, ceil(playerCount * 0.12)))`
       - `T3`: `min(16, max(3, ceil(playerCount * 0.05)))`
     - Örnek büyüme: 1–60 oyuncuda **26 üs**, 100 oyuncuda **42 üs**, 200 oyuncuda **84 üs**, 300+ oyuncuda **130 üs** (`76 / 38 / 16` tavanı).
   - Mevcut v2 nötr üs kuralları aynen korunur: deterministik `templateBase(km, neutralSeed(planetId))`, %35 hangar garnizonu, %50 CoC ganimeti (saldıran KM'sine göre ölçekli), ≥1 yıldızda **12 saat dinlenme** (`NEUTRAL_REST_MS`), 0 yıldızda hemen açık, kupa/kalkan değişmez, eşzamanlı tek filo kilidi.

2. **Sunucu Tarafı Otomatik Açma (`apps/server/src/services/v2/neutral.ts` & `seat.ts`):**
   - Yeni yardımcı fonksiyon `ensureV2Neutrals(tx, season, now)`:
     - Galaksideki mevcut oyuncu sayısını ve mevcut `NEUTRAL` gezegen sayılarını (tier bazında) okur.
     - `v2NeutralDemand(playerCount)` ile eksik tier sayılarını hesaplar.
     - Mevcut deterministik küre yerleşiminden (`selectNeutralSlots(season.seed, generateGalaxy(season.seed, MULTI_WORLD.neutralSlotPool).slots)`) henüz açılmamış adresleri seçer.
     - Her yeni nötr üs için `planets` (`kind: 'NEUTRAL'`, `controllerPlayerId: null`, deterministik ad ve koordinat) + `neutral_planet_state` (`tier`, `profileSeed`, `economyAnchorAt: now`) satırlarını tek transaction'da ekler. *(v1 `units`/`buildings`/`neutral_reinforce` olayları eklenmez — v2 nötr üsler deterministik şablondan okunur!)*
   - **Ne zaman tetiklenir?**
     1. `openGalaxy()` içinde galaksi ilk yaratıldığında (hemen ilk **26 nötr üs** hazır olur).
     2. `seatCommander()` içinde yeni bir komutan oturduğunda (zaten `v2_seat` advisory lock altında çalışıyor — ekstra cron veya kilit karmaşası olmadan oyuncu sayısı arttıkça anında eksik nötr üsler açılır ve `publishShard(..., 'world')` ile haritaya yansır!).

### Nelere Dikkat Edilecek
- `v2-neutral.test.ts` şu an `tier: 1` için `km: 3` bekliyor — yeni karar (`T1 = KM 2`) doğrultusunda test güncellenecek ve `neutralLoot`/`neutralFleet`/`neutralProbeReport` tutarlılığı doğrulanacak.
- `templateBase(2, seed)` çıktı kalitesi (bina sayısı, hangar kapasitesi, ganimet miktarı) testle kontrol edilecek: KM 2 şablonunda en az 1 savunma topu, 1 hangar ve makul ganimet bulunduğundan emin olunacak.
- `v2-seat` testlerinde galaksi açıldığında `planets` tablosunda artık 26 nötr gezegen olacağı için, `planets` sayısını sayan testlerde `kind = 'CAPITAL'` filtresi gerekiyorsa kontrol edilecek.

### Çıkış Kapısı
- `packages/rules/test/base2d-neutral*` + `apps/server/test/v2-neutral.test.ts` + yeni dinamik büyüme testi (1 → 100 → 320 oyuncuda 26 → 42 → 130 üs, tavan aşımı yok, adres çakışması yok) **PASS**.

---

## Faz 3 — Puan/Sıralama Tutarlılığı, Maden Düzeltmesi ve v1 UI Temizliği

**Hedef:** Oyuncunun v2'de gezdiği her ekranda (Harita, Profil, Klan, Menü, Maden, Etkinlikler) tutarlı bir v2 deneyimi görmesi; hiçbir yerde "0 Dominion", "Sezon sıfırlanır", "Komuta Çekirdeği 9 gerekli", "havuzda 0 yer" veya eski v1 ekranı görmemesi.

### Ne Yapılacak & Nasıl Yapılacak

1. **Puan & Klan Tutarlılığı (Backend):**
   - **Harita `#1/#2/#3` Taçları (`apps/server/src/services/galaxyFacts.ts`, `routes/galaxy.ts`):** `baseApplies(rulesetVersion)` true iken `dominionPodium` yerine `v2Bases.trophies DESC, v2Bases.km DESC` (en az `trophies > 0` veya mevcut puan sırası) ile ilk 3 taç hesaplanacak.
   - **Klan Dizini, Profili & Gücü (`apps/server/src/services/clan.ts`, `clanStrength.ts`):** `listPublicClans`, `publicClan`, `readClanView` ve `clanStrength` fonksiyonları `baseApplies` kontrolüyle v2 sezonlarında klan puanını üyelerin toplam `v2Bases.trophies` değerinden hesaplayıp ona göre sıralayacak (`0` Dominion yerine gerçek kupa toplamı).

2. **Maden Paneli `"0 yer"` Hatası & Canlı HUD Yenilemesi (`B-05`):**
   - **Hatalı uyarı (`apps/web/src/screens/GalaxyView.tsx:3136-3165`):** v2 modunda (`baseGame`) maden dönüş kapasite kontrolü v1 `bufferAlloyCap`/`bufferCrystalCap` (`0`) yerine v2 üssünün gerçek depo boşluğundan (`storageCapacity(doc.econ) - doc.econ.resources`) hesaplanacak.
   - **Bayat HUD (`apps/web/src/session/shardEvents.ts`, `useEventStream.ts`):** `mining_return` ve `mining_arrival` akış olayları v2'de `keys.v2Base` sorgusunu da invalidate edecek (`UI-08`).

3. **v1 UI Sızıntılarının Temizlenmesi (Frontend):**
   - **Profil Sayfası (`apps/web/src/v2/pages/ProfilePage.tsx`, `CommanderHost.tsx`):** `useBaseGame()` varken sezon bitiş sayacı, *"sezon sıfırlanır"* uyarısı, `1/4 dünya` koloni göstergesi ve eski `LegacyEntryCard` / `LegacyProfileSheet` gizlenecek; `GalaxyView.tsx` üzerinde `LegacyRevealHost` ve komutan tıklayınca açılan eski `CommanderLegacy` yalnız `!baseGame` iken çalışacak.
   - **Nötr Üs Koloni Yazısı (`apps/web/src/screens/FocusPanel.tsx:1111-1120`):** `NEUTRAL_PREP` koloni engeli uyarısı `!baseGame` ile kapatılacak.
   - **Klan Savaş & Destek UI (`FocusPanel.tsx:1157-1177`, `ClanScreen.tsx:185,228-236`, `FleetHost.tsx:43`):** `!baseGame` (ve güncellenen `clanDefenseApplies`) ile "Destek Gönder", "Hedef İşaretle" ve "Savaş" sekmesi v2'de gizlenecek.
   - **Menü (`MenuPanel.tsx:335-355`, `App.tsx:327`):** Eski v1 **Wiki**, v1 **Savaş Simülatörü** ve v1 **Akademi Tekrarı** v2'de gizlenecek (`!seasonless`).
   - **Galaksi HUD & Pop-up'lar (`GalaxyView.tsx`, `GameShell.tsx`, `App.tsx`):**
     - `DailyChip` (Günlük Görevler) v2'de gizlenecek (`!baseGame`).
     - `RecallHost` (Brand Recall), `ArrivalHost` ve `NewcomerScenarioLock` v2'de mount edilmeyecek (`gate === 'v1'` / `!baseGame`).
     - `useMonuments` ve `useMySupport` v2'de sorgu atmayacak.
     - `GalaxyEventsGuide.tsx`: v2'de kapalı etkinlikler (Asteryum Fırtınası, Yarık Saati, Ticaret Gemisi, Konvoy) gösterilmeyecek.
     - `OutlineHost.tsx`: Masaüstünde araştırma kuyruğuna tıklanınca eski v1 `ResearchPanel` açılmayacak.
     - `ViewChip` (`ViewSheet.tsx`): v2'de teleskop ikonu yerine harita/pusula (`compass` veya uygun kit ikonu) kullanılacak.

### Nelere Dikkat Edilecek
- v1 testlerinin (`!baseGame` / `gate === 'v1'`) hiçbiri bozulmamalı; tüm gizlemeler mevcut `baseGame` / `seasonless` ayrımına bağlanmalı.
- `apps/web/CLAUDE.md` ve `docs/ui-kit.md`: yeni veya değişen UI elemanları `src/game-ui/` parçalarıyla uyumlu kalacak.

### Çıkış Kapısı
- Yeni server testleri (v2 harita podiumu, v2 klan dizini/profili kupa toplamı) + yeni web testleri (ProfilePage v2, MenuPanel v2, FocusPanel v2 nötr/klan, mining `B-05`, DailyChip/RecallHost gizli) + `i18n.test.ts` **PASS**.

---

## Faz 4 — v2 Kilometre Taşı Ödülleri ve v2 Hoş Geldin Haftası

**Hedef:** Onaylanan kaynak + ölçülü Elmas tablolarını v2 veritabanı ve HUD akışına %100 atomik, saldırı-kilidine saygılı ve anlık geri bildirimli şekilde bağlamak (`PE-01`, `PE-09`, `PE-10`, `EN-03`).

### Ne Yapılacak & Nasıl Yapılacak

1. **Kural Tabloları (`packages/rules/src/rewards.ts` & `welcomeWeek.ts`):**
   - **v2 Hoş Geldin Haftası (`V2_WELCOME_WEEK` — 7 kutu, 20 saat ara, seri bozulmaz, toplam 53 Elmas + 2 kozmetik):**
     - 1. Kutu: `1.000 A / 1.000 C + 5 Elmas`
     - 2. Kutu: `2.000 A / 2.000 C + 5 Elmas`
     - 3. Kutu: `4.000 A / 4.000 C + 5 Elmas + ring-helios`
     - 4. Kutu: `6.000 A / 6.000 C / 150 D + 5 Elmas`
     - 5. Kutu: `10.000 A / 10.000 C / 250 D + 8 Elmas`
     - 6. Kutu: `15.000 A / 15.000 C / 400 D + 10 Elmas`
     - 7. Kutu: `25.000 A / 25.000 C / 750 D + 15 Elmas + engine-titan`
   - **v2 Kilometre Taşı Ödülleri (`V2_REWARD_CHAINS` — 6 zincir, toplam 248 Elmas; kaynak miktarları owner 2026-12-22 kararıyla düşürüldü: ödül itkidir, iade değil, toplamı harcananın veya kazanılanın en fazla %30'u):**
     - `SOCIAL` (hesap başı 1 kez): `@JoinAstera` takip → `2.000 A / 2.000 C + 15 Elmas`
     - `CORE` (`v2_bases.km`):
       - KM 2 → `150 A / 150 C + 5 Elmas`
       - KM 4 → `3.500 A / 3.500 C + 10 Elmas`
       - KM 6 → `75.000 A / 75.000 C / 500 D + 15 Elmas`
       - KM 8 → `250.000 A / 250.000 C / 2.000 D + 25 Elmas`
       - KM 10 → `500.000 A / 500.000 C / 5.000 D + 40 Elmas`
     - `RAID` (`v2_raids` `status='RESOLVED'` ve `stars >= 1`, nötr veya oyuncu):
       - 1 → `1.500 A / 1.500 C + 5 Elmas`
       - 5 → `8.000 A / 8.000 C + 8 Elmas`
       - 20 → `35.000 A / 35.000 C / 300 D + 12 Elmas`
       - 50 → `100.000 A / 100.000 C / 1.000 D + 20 Elmas`
     - `MINE` (`mining_runs` `targetKind='asteroid'` tamamlanan):
       - 1 → `100 A / 100 C + 3 Elmas`
       - 5 → `500 A / 500 C + 5 Elmas`
       - 20 → `10.000 A / 10.000 C + 10 Elmas`
       - 50 → `60.000 A / 60.000 C + 15 Elmas`
     - `PROBE` (`missions` `kind='probe'`):
       - 1 → `5 Elmas`
       - 5 → `8 Elmas`
       - 20 → `12 Elmas`
     - `TROPHIES` (`v2_bases.trophies`):
       - 250 → `10.000 A / 10.000 C + 5 Elmas`
       - 600 → `40.000 A / 40.000 C / 400 D + 10 Elmas`
       - 1.200 → `120.000 A / 120.000 C / 1.500 D + 20 Elmas`

2. **Sunucu Servisleri (`apps/server/src/services/rewards.ts`, `welcomeWeek.ts`, `v2/gems.ts`):**
   - `GemCreditReason` tipine `'WELCOME_BOX'` ve `'MILESTONE_REWARD'` eklenecek (`v2_gem_ledger` `(reason, ref)` unique indeksiyle %100 idempotent — yeni DB göçü gerekmez!).
   - **v2 Hoş Geldin Haftası (`services/welcomeWeek.ts`):**
     - `baseApplies` sezonundaki (veya `v2_bases` sahibi) **her yeni hesap** için `vessels.status = 'DEPARTED'` şartı aranmadan açık olacak.
     - Kutu açılırken tek transaction içinde: `lockBases` (`FOR UPDATE`), `underAttackRaidId` varsa `409 UNDER_ATTACK`, `settleRow`, kaynaklar `doc.econ.resources`'a (ve `writeHome` ile `planets`'a) eklenir, Elmas `creditSettledGems` ile işlenir (`ref: welcome:${accountId}:${box}`), 3. ve 7. kutuda kozmetik `cosmetic_entitlements`'a eklenir, `saveBase` + `publish(..., 'build_complete')` çağrılır.
   - **v2 Kilometre Taşları (`services/rewards.ts`):**
     - `baseApplies` modunda yalnız 6 v2 zinciri (`SOCIAL`, `CORE`, `RAID`, `MINE`, `PROBE`, `TROPHIES`) döner; ilerleme doğrudan `v2_bases` / `v2_raids` / `mining_runs` / `missions` / `account_rewards` tablolarından okunur.
     - `claimReward` ve `claimAllRewards` v2'de `lockBases` + `underAttackRaidId` kontrolü + `settleRow` + kaynak + `creditSettledGems` (`ref: reward:${accountId}:${chain}:${tier}`) + `saveBase` + `build_complete` kullanır.
   - **Depo tavanı politikası:** Ödül kaynakları oyuncunun emeğini yakmaması için v2'de **depoyu taşırabilir** (v1'deki gibi — ör. KM 1 deposu 1.000 iken 1. Gün kutusu +1.000 Alaşım verince 1.500 Alaşım olarak elinde kalır ve anında KM 2 basabilir!). *Testle doğrulanacak.*

3. **Frontend & i18n (`RewardsScreen.tsx`, `WelcomeSheet`/`WelcomeWeek`, `queries.ts`, 6 dil):**
   - API şemalarına (`schemas.ts`) opsiyonel `gems?: number` alanı eklenecek (v1 ile geriye uyumlu).
   - `RewardsScreen` ve `WelcomeWeek` ekranları kaynakların yanında **Elmas** rozetini gösterecek (`V2_ART.gem`), `TROPHIES` zinciri 6 dilde (`tr`, `en`, `de`, `fr`, `es`, `ja`) metinlenecek.
   - `useClaimReward`, `useClaimAllRewards`, `useOpenWelcomeBox` mutasyonları başarılı olunca `keys.v2Base` sorgusunu da invalidate edecek (HUD anında güncellenir, ses + haptic tetiklenir).
   - `RewardsScreen`'deki "Git" (Go) düğmeleri v2'de bozuk yerlere (`ship`, `pirate`) değil gerçek v2 yüzeylerine (Üs / Galaksi / Maden) yönlendirecek.

### Nelere Dikkat Edilecek
- `v2_gem_ledger` CHECK kısıtı ve `(reason, ref)` unique indeksi çift tıklama veya eşzamanlı isteklerde çift Elmas verilmesini zaten veritabanı düzeyinde engeller — yine de eşzamanlı `Promise.all` testi yazılacak (`EN-03`).
- `v1` modundaki mevcut `rewards` ve `welcome` testleri kesinlikle bozulmayacak.
- Şema değişikliği/yeni migration gerekmiyor (`welcome_claims`, `reward_claims`, `v2_gem_ledger` zaten mevcut).

### Çıkış Kapısı
- Yeni `v2-rewards.test.ts` + `v2-welcome.test.ts` (tüm 6 zincir, 7 kutu, Elmas defteri, eşzamanlı çift-alım koruması, `UNDER_ATTACK` reddi, kozmetik teslimi, v1 regresyon) + web UI + `i18n` (6 dil) testleri **PASS**.

---

## Faz 5 — CoC Tarzı Canlı v2 Onboarding (~2,5–3 Dakika)

**Hedef:** Yeni oyuncuyu kayıt anında doğrudan canlı 3D üssüne indirip 6 kısa, oynanabilir adımla temel döngüyü öğretmek ve finalde **7 Günlük Hoş Geldin Ödülleri** ekranını açıp **1. Günün Kutusunu** verdirerek KM 2'ye hazırlamak (`DF-04`, `DF-10`, `PE-01`, `PE-10`).

### 6 Adımlı Akış & Ekonomi Doğrulaması

Başlangıç bakiyesi (`starterBase`): **750 Alaşım / 750 Kristal / 50 Döteryum / 500 Elmas**.

| Adım | Kimlik | Oyuncunun Yaptığı Gerçek İşlem | Kaynak Değişimi | Otomatik Geçiş Koşulu |
|---|---|---|---|---|
| 1 | `TOWER` | İnşa menüsünü açıp 3D üsse 1 **Burç (Bastion)** yerleştirir (5 sn) | −250 A → **500 A / 750 C** | `has(doc, 'BASTION')` |
| 2 | `ARMY` | 1 **Tersane** (100 C, 10 sn) + 1 **Filo Hangarı** (200 C, 60 sn; isterse 1 Elmas hızlandırabilir) kurar ve **1 Sürü** (200 C, 20 sn) eğitir | −500 C → **500 A / 250 C** | `doc.army.length >= 1 \|\| doc.training.length >= 1` |
| 3 | `PRACTICE` | Canlı 3D kuşatma ekranı ([PracticeRaidScreen.tsx](file:///home/yildirim/Desktop/Coding/MyProjects/blindspace-astera-v2/apps/web/src/v2base/PracticeRaidScreen.tsx)) açılır: ödünç 5 Sürü + 3 kapsülle **Nötr Karakol** basılır | Bedava (ödünç filo) | `flags.practiced === true` |
| 4 | `DOCK` | 500 Elmasın 250'siyle **2. İnşaat İskelesi**'ni koyar (0 sn) | −250 Elmas → **250 Elmas** | `has(doc, 'BUILDER_DOCK', 2)` |
| 5 | `COLLECT` | Toplayıcı üzerindeki kaynağa dokunup toplar | +üretilen A/C | `flags.collected === true` |
| 6 | `WELCOME` | **7 Günlük Hoş Geldin Ödülleri** penceresi otomatik açılır → oyuncu **1. Gün Kutusunu** alır | **+1.000 A / +1.000 C / +5 Elmas** → **1.500+ A / 1.250+ C / 255 Elmas** | `welcome.opened >= 1` (sunucudan doğrulanır!) |

> **Neden kusursuz çalışıyor?** 6. adımın sonunda oyuncunun elinde **1.500+ Alaşım** oluyor — yani KM 2'ye (1.000 Alaşım) tek dokunuşla geçip galaksideki T1 (KM 2) nötr üslere ilk gerçek seferini atmaya hemen hazır!

### Nasıl Yapılacak
1. **`apps/web/src/v2base/tutorial.ts`:**
   - `tutorialOn()` → **`true`** yapılır (eski 2026-12-02 bekleme bayrağı kalkar).
   - `TutorialStep`: `'TOWER' | 'ARMY' | 'PRACTICE' | 'DOCK' | 'COLLECT' | 'WELCOME'`.
   - `tutorialStep(doc, flags, welcomeOpened)` saf fonksiyonu: `flags.skipped || (commandCenterLevel(doc.econ) >= 2 && welcomeOpened >= 1)` ise `null`; aksi hâlde tamamlanmamış ilk adımı döner.
   - `ARMY` adımı alt durumları (Tersane yoksa "Tersane kur", Hangar yoksa "Filo Hangarı kur", ikisi de varsa "İlk Sürü gemisini eğit") net tek cümleyle yönlendirir.
   - `PIRATE_OUTPOST` → `NEUTRAL_OUTPOST` ("Nötr karakol") olarak güncellenir (korsan referansı kaldırılır).
2. **`apps/web/src/v2base/V2Shell.tsx` & Görsel Rehberlik (`apps/web/CLAUDE.md`):**
   - Her adımda üst şeritte kısa, eylem odaklı tek cümlelik yönlendirme + adım göstergesi (`1/6`..`6/6`) + deneyimli oyuncular için **Atla** düğmesi.
   - İlgili kontrol vurgulanır:
     - `TOWER` / `DOCK` / `ARMY` (bina eksikse) → sağ alttaki **İnşa** düğmesi görsel olarak işaretlenir; mağaza açılınca hedef bina öne çıkar.
     - `ARMY` (binalar hazırsa) → sol alttaki **Ordu** düğmesi işaretlenir.
     - `PRACTICE` → doğrudan **Saldır** aksiyon düğmesi `PracticeRaidScreen`'i açar.
     - `COLLECT` → 3D sahnede `ALLOY_REFINERY` / `CRYSTAL_EXTRACTOR` seçili/işaretli görünür.
     - `WELCOME` → **7 Günlük Hoş Geldin Ödülleri** modalı/sayfası otomatik açılır, 7 günün ödül şeridini gösterir ve 1. Gün kutusu alınınca kutlama sesi (`claim`) + titreşim (`thunk`) + `nativeMeta.logTutorialComplete()` tetiklenir ve eğitim tamamlanır.
3. **6 Dil i18n (`apps/web/src/i18n/locales/{tr,en,de,fr,es,ja}/base2.ts`):**
   - `docs/ux-writing.md` standardına uygun, kısa, eylem fiiliyle yazılmış, bot/korsan ifadesi içermeyen metinler.

### Nelere Dikkat Edilecek
- **350 px mobil ekran ekonomisi (`apps/web/CLAUDE.md`):** Eğitim şeridi 3D üssü ve köşe düğmelerini kapatmamalı; `node tools/visual.mjs` ile 350 px genişlikte her adım kontrol edilecek.
- **Kilitlenme (Soft-lock) testi:** Oyuncu sırayı bozup önce Hangar kursa, ya da tüm Alaşım/Kristal'i başka şeye harcasa bile **Atla** düğmesi her zaman ulaşılabilir olmalı ve `tutorialStep` elindeki mevcut binaları/gemileri okuyup takılmamalı.
- **VFX briefi (`CLAUDE.md` §4):** Eğitim vurgusunda yumuşak yuvarlak parlama/glow yasak; kitin kendi çerçeve/ok/vurgusu kullanılacak.
- **Mevcut eski oyuncular (KM >= 2):** `commandCenterLevel >= 2` olan hesaplarda eğitim asla açılmamalı.

### Çıkış Kapısı
- `apps/web/test/v2base-tutorial.test.ts` (tüm 6 adım geçişleri, sırasız yapım, atlama, KM2+ gizleme, WELCOME sonrası kapanma) + `PracticeRaidScreen` testi + `i18n.test.ts` + 350 px görsel doğrulama **PASS**.

---

## Faz 6 — Tam Doğrulama ve Stage'de Gerçek Production Provası

**Hedef:** Tüm kod değişikliklerini tam doğrulama kapılarından geçirmek, ardından **stage** sunucusunda gerçek production mimarisiyle uçtan uca (web + Android stage APK + API + worker + göçler + ödemeler + reklamlar) prova yapmak.

### 1. Kod & Paket Doğrulaması (`blindspace-astera-v2`)
- `pnpm -r typecheck` (5/5 paket, 0 hata)
- ESLint (`--heap 5120`, değişen tüm dosyalarda 0 hata)
- Android Gradle (`./gradlew testDebugUnitTest` — PASS)
- `packages/rules`, `apps/server`, `apps/web` test grupları (`node tools/heavy.mjs`, 4 worker, `--reporter=basic`, uzun ekonomi simülasyonları hariç)
- `@astera/web build` + `@astera/server build`
- 350 px mobil görsel kontrol (`node tools/visual.mjs`) — Onboarding 6 adım, Hoş Geldin Haftası 7 kutu, Kilometre Taşları, Elmas Mağazası, Harita/Profil/Klan.

### 2. Stage Dağıtımı (`stage.asteraonline.space`)
1. `feat/astera-v2` imajı commit etiketiyle derlenir (`ASTERA_STAGE_IMAGE=astera-server:stage-<sha>`).
2. Stage `.env` eksiksiz ayarlanır:
   - `ASTERA_ENGINE_MODE=v2`
   - `REVENUECAT_ENABLED=true`, `REVENUECAT_ACCEPT_SANDBOX=true`, `REVENUECAT_WEBHOOK_SECRET`, `REVENUECAT_SECRET_API_KEY`
   - `ADMOB_ENABLED=false` (SSV doğrulanınca `true`), `ADMOB_REWARDED_AD_UNIT`, `ADMOB_SSV_USER_SECRET`, `ADS_TEST_PLACEMENT=true`
   - `NATIVE_AUTH_ENABLED=true`, `NATIVE_APP_ORIGINS=https://localhost,capacitor://localhost`
3. Stage'de temiz PostgreSQL veritabanı açılır → `0001`–`0285` göçleri `ASTERA_ENGINE_MODE=v2` ile uygulanır.
4. `docker compose --env-file .env -f docker-compose.prod.yml -f docker-compose.stage.yml up -d postgres valkey api1 api2 api3 worker` (prod `arena` ile sıfır çakışma!).
5. Stage web statik paketi yayınlanır; `astera-stage-gate` ve Cloudflare WAF'ta `/api/ads/admob/ssv` ve `/api/revenuecat/webhook` muafiyetleri açılır.
6. Stage'e bakan test APK'sı (`VITE_ASTERA_API_URL=https://stage.asteraonline.space`) telefona kurulur.

### 3. Telefonda Uçtan Uca Stage Prova Kontrol Listesi
- [ ] Yeni hesap kaydı → doğrudan 3D üs + 6 adımlı CoC onboarding → 1. Gün Hoş Geldin Kutusu (+1.000 A/C + 5 Elmas) → KM 2 yükseltme.
- [ ] Galaksi haritası: 26 dinamik nötr üs (T1 KM 2 / T2 KM 5 / T3 KM 7) görünüyor; T1 nötr üsse saldırı → canlı 3D savaş → ganimet dönüşü → 12 saat dinlenme → Kilometre Taşı (`RAID:1` + `CORE:2`) Elmas + kaynak teslimi.
- [ ] Maden seferi: `"0 yer"` uyarısı yok, dönüşte v2 HUD anında güncelleniyor.
- [ ] Kapalı özellik kontrolü: Menüde v1 Wiki/Simülatör/Akademi yok; Profilde sezon sayacı/wipe/`1/4` yok; Klanda Savaş/Destek yok; Günlük Görevler ve Brand Recall yok.
- [ ] Google Play Lisans Testi ile Elmas + Kozmetik alımı (`sync` + webhook + `sk_` ilk gerçek doğrulama) + harcanmış Elmas iadesinde negatif borç.
- [ ] Ödüllü reklam (`v2.shop_gems`, `v2.queue_speedup`, `v2.collector_boost`, `v2.comeback_bonus`) + SSV 200 doğrulaması + `ADMOB_ENABLED=true`.
- [ ] Meta Events Manager (Test Events): İlk açılış "Önemli bilgi" → `ActivateApp` + `CompleteRegistration` + `TutorialCompletion` (satın alma olayı **gönderilmediğinin** teyidi).

---

## Faz 7 — Production Geçişi ve Canlı v1'e Tam Geri Dönüş (Rollback) Planı

**Hedef:** Stage provası kusursuz geçtikten sonra v2'yi canlıya almak ve beğenilmemesi/sorun çıkması hâlinde **sıfır kalıcı hasarla mevcut canlı v1'e geri dönebilmek**.

### 1. Canlı Geçiş (Cutover) Adımları (`EN-07`, `EN-12`)
1. **Yeni Store AAB (v22 `1.0.21`) + OTA:** Stage'de onaylanan temiz commit'ten `VITE_REVENUECAT_ANDROID_KEY` dahil edilerek derlenir (Play kademeli yayın %10–20 ile başlanır).
2. **Bakım Modu & Tam Durdurma:** `deploy/maintenance.sh on <bitis>` açılır; **`api1`, `api2`, `api3`, `worker` VE `arena`** durdurulur (`0279_v2_world.sql` `planets` tablosunu kilitli yeniden yazdığı için tüm DB istemcileri kapalı olmalı!).
3. **Kalıcı Kesim-Öncesi Yedek (Rollback Sigortası):**
   - `pgBackRest` full backup + dönen rotasyondan **ayrı**, silinmeyecek `~/pre-v2-cutover-backup/astera-v1-final.sql.gz` + `sha256sum` alınır.
   - Mevcut Docker imajı (`astera-server:rollback-v1`), `.env.pre-v2`, `/etc/nginx/sites-available/astera.pre-v2`, `/var/www/astera-previous/` ve OTA önceki sürüm yedeği saklanır.
4. **Göç & v1→v2 Kesim:** `0276`–`0285` göçleri `ASTERA_ENGINE_MODE=v2` ile uygulanır; mevcut hesaplar + kozmetik hakları korunarak temiz v2 galaksisi açılır (kesim CLI/prosedürü stage'de v1 kopyasıyla ayrıca prova edilebilir).
5. **Güvenli Gözlem Penceresi (ALTIN KURAL):**
   - İlk **24–48 saat** (sen oyunu canlıda görüp "v2 ile devam" kararını verene kadar):
     - **`REVENUECAT_ENABLED=false`**, **`ADMOB_ENABLED=false`**, Web Elmas satışı **KAPALI** çıkar.
     - *Neden?* Gerçek parayla Elmas satışı açıldığı anda oyuncuların ödediği parayı teslim etmiş olursun — o noktadan sonra v1 DB yedeğine dönmek gerçek para kaybı ve manuel iade zorunluluğu doğurur.
   - Karar kesinleştiğinde tek `.env` güncellemesi + yeniden başlatmayla: `REVENUECAT_ENABLED=true` → RevenueCat webhook açılır → Cloudflare SSV muafiyeti + AdMob SSV URL (`https://asteraonline.space/api/ads/admob/ssv`) doğrulanır → `ADMOB_ENABLED=true`.

### 2. "Beğenmedim / Sorun Çıktı → Eski Canlı v1'e Dön" Prosedürü (4 Katman)
1. **Bakım modunu aç** (`deploy/maintenance.sh on`) ve tüm v2 konteynerlerini durdur.
2. **Veritabanını geri yükle:** Kesim-öncesi `astera-v1-final.sql.gz` (veya pgBackRest PITR) geri yüklenir; GDPR uyumu için `astera_chat_media/.account-erasure-ledger` üzerinden `erasureRestore.ts --apply --maintenance-confirmed` çalıştırılır. *(Not: Yalnızca v2 açık kaldığı aralıktaki yeni v2 ilerlemesi geri alınır; eski canlı v1 galaksisi kesim anındaki hâliyle aynen geri gelir.)*
3. **Sunucu & Web'i geri al:** `astera-server:rollback-v1` → `latest`, eski `.env.pre-v2` (`ASTERA_ENGINE_MODE=v1`), önce eski Nginx vhost (`nginx -t && systemctl reload nginx`), sonra `/var/www/astera-previous/`, ardından `api1..3`, `worker`, `arena` başlatılır.
4. **Android OTA geri al:** `sudo bash deploy/publish-ota.sh --restore-previous /var/www/astera-ota` + Play kademeli yayını durdurulur. v21/v22 yüklenmiş telefonlar bile bir sonraki açılışta otomatik eski v1 arayüzüne döner.
5. **Bakım modunu kapat** (`deploy/maintenance.sh off`) ve `/health` doğrula.
