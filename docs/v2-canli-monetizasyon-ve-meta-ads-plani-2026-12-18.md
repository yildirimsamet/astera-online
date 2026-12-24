# Astera Online v2 Canlıya Çıkış Planı: AdMob, Kozmetik Mağaza + Elmas (RevenueCat IAP) ve Meta Ads

**Tarih:** 2026-12-18  
**Durum:** Owner kararları netleşti (10/10 — uygulamaya hazır)  
**Hedef Sürüm:** `feat/astera-v2` (`blindspace-astera-v2` worktree'si)  
**Kapsam:** Worktree birleştirme stratejisi + (1) AdMob ödüllü reklamların tamamlanması, (2) Kozmetik mağazanın açılması ve Elmas (`v2_gems`) satışı için RevenueCat / Google Play IAP + Web (Polar/Shopier) entegrasyonu, (3) Meta Ads (Yalnız Android App Promotion + RevenueCat→Meta) kurulumu.

---

## 0. Kesinleşen Owner Kararları (2026-12-18)

| # | Konu | Kesinleşen Karar |
|---|---|---|
| **K-1** | **AdMob Gerçek Ödülleri (v2)** | İki canlı yerleşim (hesap tavanı `3/saat`, `10/gün`, `30 sn` ara korunur):<br>1. `v2.shop_gems`: Mağaza/Elmas ekranında **5 Elmas / reklam**, günde en fazla **3** (`15 Elmas/gün`).<br>2. `v2.queue_speedup`: Aktif bina / araştırma / modül kuyruğunda **30 dk kısaltma / reklam**, günde en fazla **5**. Kalan süre 30 dk'dan azsa anında bitirir; hedef reklam oynarken bittiyse telafi olarak **5 Elmas** verilir (izlenen reklam asla yanmaz). |
| **K-2** | **Android Kozmetik Satış Modeli** | **Doğrudan gerçek para IAP:** 6 Elmas paketi (consumable) + 49 Kozmetik (non-consumable) Google Play & RevenueCat'te ayrı SKU olarak satılır (`ML-05` şeffaflık uyumlu). Web'de mevcut 49 Polar/Shopier kozmetik akışı aynen korunur. **Ek (owner, 2026-12-24):** Görünümler elmasla da alınır; elmas fiyatı EUR fiyatının 1.200'lük paketteki elmas karşılığıdır (gezegen 300: başlangıçta kalan 250 elmasla alınamaz) ve 5'in katına yuvarlanır (`packages/rules/src/gemStore.ts` → `skinGemPrice`). Para fiyatları değişmedi. |
| **K-3** | **Elmas Paket Kademeleri ve Fiyatları** | **Clash of Clans ile birebir aynı 6 paket ve fiyat kademesi:** `80` (\$0.99), `500` (\$4.99), `1.200` (\$9.99), `2.500` (\$19.99), `6.500` (\$49.99), `14.000` (\$99.99) Elmas — Google Play bölgesel fiyatlandırması ve Web Polar/Shopier'de CoC'nin ilgili USD/EUR/TRY kademeleri. |
| **K-4** | **Web'de Elmas Satışı** | **Evet, birlikte açılacak.** Hem Android (RevenueCat / Google Play) hem Web (Polar + Shopier) aynı sunucu Elmas yükleme servisini (`creditAccountGems`) kullanır. |
| **K-5** | **Harcanmış Elmas İadesi (Refund)** | **Negatif Elmas borcu (Supercell/CoC modeli) + tekrarlayan iadede admin uyarısı.** İade sonrası bakiye eksiye düşebilir (ör. `-400`); borç sıfırlanana kadar yeni Elmas harcaması engellenir, kazanılan/alınan yeni Elmaslar borçtan düşer. |
| **K-6** | **Meta Ads Kapsamı** | **Yalnız Android App Promotion.** Meta Android SDK (`facebook-core`) + `AsteraMetaPlugin` + **RevenueCat → Meta Ads** sunucu tarafı `Purchase` aktarımı kurulur. **Web'e Meta Pixel / CAPI / nginx CSP / `CONSENT_VERSION` değişikliği YAPILMAYACAK.** |
| **K-7** | **Android Meta SDK Gizlilik Politikası** | **Revize — owner, 2026-12-18 (CoC tarzı Önemli bilgi):** Android uygulaması ilk açılışta tek bir "Önemli bilgi" penceresi gösterir (Kullanım Koşulları, Gizlilik Politikası, **Kabul et**; `shell/AppNotice.tsx`, sürüm `APP_NOTICE_VERSION`). Kabul et → Google UMP izin kontrolü (AB/İngiltere'de Google formu) → Meta SDK başlar; GAID (`AdvertiserIDCollectionEnabled`) UMP reklama izin veriyorsa ilk kurulum olayından itibaren **açıktır**. Ayarlar'daki *Kampanya reklam kimliği* satırı kapatır/açar ve UMP'nin önüne geçer. Meta otomatik olay kaydı (`AutoLogAppEventsEnabled`) kalıcı **kapalı**; kurulum/açılış `activateApp` ile elle kaydedilir. `Purchase` olayları çift sayımı önlemek için yalnız RevenueCat üzerinden sunucu tarafında gider. *Eski hâli (popup yok, GAID varsayılan kapalı) Meta'nın reklamdan gelen kurulumları eşleştirmesini zayıflattığı için değiştirildi.* |
| **K-8** | **Elmas Hızlandırma Sınırı** | **CoC modeli (mevcut kod korunur):** Tüm bina, araştırma ve modül süreleri Elmasla hızlandırılabilir; doğrudan kaynak (Alaşım/Kristal/Döteryum) veya gemi/stratejik silah üretimi Elmasla satın alınamaz. |
| **K-9** | **Worktree & AAB Stratejisi** | **Tek imzalı Play Store AAB:** Önce `blindspace-astera-v2`'deki gerçek savaş/AI değişiklikleri commit edilip `zz-*` geçici script'leri temizlenir; `blindspace-admob` kurtarma commit'i ile `feat/astera-v2` üzerine `cherry-pick` edilir; AdMob + RevenueCat + Meta SDK tek AAB sürümünde birlikte yayına girer. |

---

## 1. Mevcut Kod ve Worktree Envanteri

| Worktree / Branch | HEAD / Baz | `feat/astera-v2` ile İlişki | İçerik ve Durum |
|---|---|---|---|
| `blindspace-astera-v2` (`feat/astera-v2`) | `ccf3c521` | **Ana hedef dal** (`origin/master`'dan 475 commit ileride; `origin/master` tamamen içinde) | v2 üs, savaş, araştırma, `v2_bases.doc.econ.gems` ve `v2_gem_ledger` burada. Şu an commit edilmemiş savaş okunabilirlik/AI değişiklikleri ve `zz-*.mjs` / `zz-*.ts` geçici deneme script'leri var. Son DB göçü: **`0283_v2_probe_layouts.sql`**. |
| `blindspace-admob` (`feat/admob-rewarded`) | `b81aaf15` (10 Kasım) | **`feat/astera-v2`'den 987 commit geride!** Commit edilmemiş (`0` commit ileride) | **AdMob altyapısının tamamı commit edilmemiş (dirty) durumda burada duruyor:** 45 değiştirilmiş dosya + 31 yeni dosya. Kurallar, DB göçü (`0247_ad_watches.sql`), SSV doğrulama, worker retry, Android `AsteraAdsPlugin` (SDK + UMP GDPR), Web `<RewardedOffer />`, 6 dil i18n ve testler yazılmış. **Eksik:** v2'ye taşınmamış + canlı ödül placement'ı yok (sadece `test.signal` var). |
| `blindspace` (`master`) | `1fcab49d` | `feat/astera-v2` içinde zaten var (`ahead=0`) | Sadece commit edilmemiş eski kapasite/scaling WIP dosyaları var; bu görevle ilgisiz. |
| `blindspace-ota`, `blindspace-capture-stock`, `blindspace-abandon-capsules`, `blindspace-combat-v6` | — | Tümü `feat/astera-v2` içinde (`ahead=0`) | Birleştirme gerekmez. |
| `blindspace-combat-v4` | `22100ff9` | Commit edilmemiş eski v4 muharebe prototipi | v2 tarafından geçersiz kılındı; birleştirme gerekmez. |
| **RevenueCat / IAP / Elmas Satışı** | *Hiçbir branch/worktree/stash'te yok* | Sıfırdan `feat/astera-v2` üzerine kurulacak | Web'de 49 kozmetik teklifi için Polar + Shopier mevcut (`POLAR_*`, `SHOPIER_*`). Android'de `apps/web/src/platform/runtime.ts` içinde `webCheckout: false` ve `storeBilling: false` olduğu için **kozmetik mağaza tamamen gizli**. Elmas satışı ne Web'de ne Android'de var. |
| **Meta Ads (Android SDK)** | *Hiçbir branch/worktree/stash'te yok* | Sıfırdan `feat/astera-v2` üzerine kurulacak | Android uygulamasında henüz Meta SDK yok. |

### Kritik Mimari Not: Tek Play Store AAB Sürümü

Astera Online'ın `@capgo/capacitor-updater` OTA sistemi yalnızca JS/HTML/CSS/asset günceller; **yerel Android SDK'larını güncellemez**.
1. AdMob (`play-services-ads` + `user-messaging-platform` + `AsteraAdsPlugin.java`),
2. RevenueCat (`@revenuecat/purchases-capacitor` + Google Play Billing Library),
3. Meta Android SDK (`com.facebook.android:facebook-core` + `AsteraMetaPlugin.java`)

üçü de yerel Android (`build.gradle`, `AndroidManifest.xml`, `MainActivity.java`) değişikliği gerektirir. Üçü tek bir Play Store AAB sürümünde birleştirilip tek inceleme + tek Data Safety güncellemesiyle çıkılacaktır.

---

## 2. Kısa Terimler Sözlüğü (Oyundaki Karşılığı)

- **SSV (Server-Side Verification):** Reklam gerçekten sonuna kadar izlendiğinde Google sunucusunun doğrudan Astera sunucusuna gönderdiği imzalı onay; oyuncu ödülü telefonun sözüyle değil, bu imzalı onayla alır (`EN-21`).
- **UMP (User Messaging Platform):** Google'ın Avrupa (AEA/UK) oyuncuları için zorunlu GDPR reklam rıza penceresi.
- **IAP (In-App Purchase) — Consumable / Non-Consumable:** Uygulama içi satın alma. **Consumable** tekrar tekrar alınabilen Elmas paketleridir; **Non-Consumable** bir kez alınıp hesapta kalıcı duran Kozmetik/Skin ürünleridir.
- **RevenueCat:** Google Play Billing (ve ileride Apple App Store) makbuzlarını doğrulayan, webhook gönderen, iade/iptal takibi yapan ve Meta Ads'e gerçek satın alma geliri iletebilen aracı IAP altyapısı (aylık \$2.500 ciroya kadar ücretsiz, üstünde %1).
- **Webhook & Idempotency:** Ödeme/reklam sağlayıcısının sunucumuza gönderdiği "ödeme tamamlandı" bildirimi (`EN-09`). Aynı bildirim ağ hatası yüzünden 3 kez gelse bile veritabanındaki tekil anahtar (`UNIQUE`) sayesinde Elmasın yalnızca **bir kez** yüklenmesi (`EN-03`).
- **Meta App Events SDK & Install Referrer:** Android uygulamasının hangi Meta reklamından indirildiğini ve o oyuncunun kayıt/eğitim/satın alma yapıp yapmadığını Meta Ads algoritmasına geri besleyen yerel kütüphane.
- **MMP (AppsFlyer / Adjust):** Birden fazla reklam ağını tek panelde ölçen ücretli aracılar. İlk çıkışta yalnız Meta Ads + Google Ads varken gereksiz maliyet ve karmaşıklıktır (`EN-15`).
- **AAB vs OTA:** AAB Google Play'e yüklenen tam uygulama paketidir (yeni Android SDK'ları için zorunlu); OTA ise mağaza incelemesi beklemeden yalnızca web/oyun kodunu güncelleyen yamadır.

---

## 3. Faz 0 — Git ve Worktree Hazırlığı (Sıfır Veri Kaybı)

`blindspace-admob` 987 commit geride olduğu ve tüm işi commit edilmemiş olduğu için doğrudan `git merge` yerine **kurtarma commit'i + `cherry-pick`** ile temiz taşıma yapılır:

1. **`blindspace-astera-v2` Temizliği ve Sabitleme:**
   - Gerçek v2 değişikliklerini (savaş okunabilirliği, AI, ses, testler) gözden geçir, `pnpm verify` ile doğrula ve `feat/astera-v2` üzerine temiz commit olarak kaydet.
   - Geçici script'leri (`apps/server/zz-*.ts`, `apps/web/zz-*.mjs`, `assets/pipeline/**/__pycache__/`) çalışma ağacından temizle (`mobileBuildCli.ts:54` kirli git ağacında `ASTERA_GIT_COMMIT` yazmaz; temiz ağaç store AAB için zorunludur).
2. **`blindspace-admob` Kurtarma Commit'i:**
   - `blindspace-admob` (`feat/admob-rewarded`) worktree'sinde 45 değiştirilmiş + 31 yeni dosyanın tamamını tek bir güvenli commit'e al (`wip(admob): snapshot uncommitted rewarded ads work before v2 port`).
3. **Entegrasyon Dalı:**
   - `feat/astera-v2` üzerinden `feat/v2-monetization-meta` dalını aç ve Faz 1 → Faz 3'ü bu dalda TDD ile tamamla.
4. **Çakışma Haritası (`blindspace-admob` → `feat/astera-v2`):**
   - **31 yeni dosya:** Sıfır çakışma, doğrudan alınır.
   - **9 temiz değiştirilmiş dosya (`0` v2 commit'i):** `build.gradle`, `.env.stage.example`, `privacy.html`, `gizlilik-politikasi.html`, `runtime.ts`, `worker-wake.test.ts`, `adsense.test.ts`, `platform-runtime.test.ts`.
   - **36 çakışma riskli dosya:**
     - **DB Göçü (KRİTİK):** `0247_ad_watches.sql` ve `0247_snapshot.json` **alınmaz!** `schema.ts` güncellendikten sonra `drizzle-kit generate` ile `0283_v2_probe_layouts.sql` sonrasına **`0284_ad_watches.sql`** olarak sıfırdan üretilir.
     - **Sunucu:** `schema.ts`, `app.ts`, `worker/handlers.ts`, `worker/loop.ts`, `services/transferReferences.ts` (`ACCOUNT` politikası + `ad_settle`), `env.ts`, `stream/bus.ts`.
     - **Android & Release:** `AndroidManifest.xml`, `MainActivity.java`, `androidRelease.ts`, `android-release-config.test.ts`, `mobile-android.test.ts` (v2'deki `google-services.json` ve AAB envanter kapılarını koruyarak).
     - **Web:** `api/client.ts`, `api/keys.ts`, `session/shardEvents.ts`, `shell/MenuPanel.tsx`, `styles.css`, `v2/gallery/Gallery.tsx`, 6 dil `errors.ts` + `index.ts`.
5. **Son Temizlik:** `feat/v2-monetization-meta` → `feat/astera-v2` birleştirildikten sonra eski `blindspace-admob`, `blindspace-ota`, `blindspace-capture-stock`, `blindspace-abandon-capsules` worktree'leri güvenle kaldırılabilir.

---

## 4. Faz 1 — AdMob Entegrasyonunun Tamamlanması

### 4.1 `blindspace-admob`'dan Hazır Gelenler
- **Kurallar (`packages/rules/src/ads.ts`):** Saatlik 3, günlük 10 kayan pencere, reklamlar arası 30 sn bekleme, yerleşim bazlı günlük limit ve soğuma.
- **Sunucu (`apps/server/src/services/ads/` & `routes/ads.ts`):** `GET /api/ads`, `POST /api/ads/tickets`, `GET /api/ads/admob/ssv`; Google ECDSA imzalı SSV doğrulaması, `transaction_id` tekilliği, `HMAC(ADMOB_SSV_USER_SECRET, accountId)`, `ad_settle` worker yeniden denemesi (15 dk × 7 gün), `private:ad` SSE akışı.
- **Android (`AsteraAdsPlugin.java` + `AdRules.java`):** Açılışta SDK başlatmama (`DELAY_APP_MEASUREMENT_INIT=true`), ilk teklifte UMP GDPR rızası + `MobileAds.initialize`, SSV `userId`/`customData` bağlama, Menü'de GDPR gizlilik seçenekleri satırı, store AAB'de gerçek `ASTERA_ADMOB_APP_ID` zorunluluğu.
- **Canlı AdMob Kimlikleri (`docs/rewarded-ads.md`):**
  - App ID: `ca-app-pub-2743431608715099~4210667075`
  - Rewarded Unit: `ca-app-pub-2743431608715099/6599573995`
  - Publisher ID: `pub-2743431608715099` (`apps/web/public/app-ads.txt` eşleşiyor)

### 4.2 Kodda Yapılacaklar (TDD)
1. **v2 Port & Göç:** `cherry-pick --no-commit` → çakışma çözümü → **`0284_ad_watches.sql`** üretimi → mevcut AdMob kurallar/sunucu/web/Android JVM testlerinin tamamının geçirilmesi.
2. **Ortak Elmas Kredi Servisinin Ön Kurulumu (`apps/server/src/services/v2/gems.ts`):**
   - `creditAccountGems(tx, accountId, amount, reason, ref, now)`: `openBase` + `lockBases` + `settleRow` + `doc.econ.gems += amount` + `v2_gem_ledger` kaydı + `saveBase` + SSE yayını. (Hem Faz 1 AdMob hem Faz 2 RevenueCat/Polar/Shopier bunu kullanacak.)
3. **İki Gerçek v2 Placement'ının Eklenmesi (K-1):**
   - `packages/rules/src/ads.ts`:
     - `'v2.shop_gems'`: `{ perDay: 3, cooldownMs: 0, testOnly: false }` — reklam başına **5 Elmas**.
     - `'v2.queue_speedup'`: `{ perDay: 5, cooldownMs: 0, testOnly: false }` — reklam başına **30 dk (1.800 sn)** kısaltma.
   - `apps/server/src/services/ads/adPlacements.ts`:
     - **`v2.shop_gems`:** `context: z.object({}).strict()`, `precondition: null`, `grant`: `creditAccountGems(tx, accountId, 5, 'AD_REWARD', watchId, now)` → `{ kind: 'granted', outcome: { kind: 'gems', gems: 5 } }`.
     - **`v2.queue_speedup`:** `context: z.object({ targetKind: z.enum(['building', 'research', 'module']), targetId: z.string().min(1).max(64).optional() }).strict()`.
       - `precondition`: Hedef iş aktif mi ve kalan süresi `> 60 sn` mı? (Oyuncu 10 saniyelik iş için yanlışlıkla reklam hakkını yakmasın.)
       - `grant` (**total**): `lockBases` + `settleRow` sonrası iş hâlâ aktifse `endsAt`'i `1.800 sn` öne çek (0'ın altına düşerse `now` yapıp işi anında bitir), `saveBase` + `base_due` yeniden zamanla → `{ kind: 'granted', outcome: { kind: 'speedup', seconds: 1800, finished: boolean } }`. **İş reklam oynarken bittiyse:** `creditAccountGems(tx, accountId, 5, 'AD_REWARD_FALLBACK', watchId, now)` → `{ kind: 'granted', outcome: { kind: 'gems_fallback', gems: 5 } }` (reklam asla yanmaz!).
4. **v2 UI Yerleşimleri (`ML-04`, `docs/ui-kit.md`):**
   - Mağaza → Elmas sekmesinde `<RewardedOffer placement="v2.shop_gems" ... />` ("Reklam izle → +5 Elmas", kalan günlük hak gösterimi).
   - Aktif inşaat/araştırma/modül panellerinde (`BuilderSheet.tsx`, `BuildingActions.tsx`, araştırma/modül kuyruk satırları) `<RewardedOffer placement="v2.queue_speedup" ... />` ("Reklam izle → -30 dk", Elmasla anında bitir düğmesinin yanında eşit ve dürüst seçenek).
   - 6 dil i18n (`tr`, `en`, `de`, `es`, `fr`, `ja`) — bot ifadesi kesinlikle yok (`CLAUDE.md` §1).
5. **Static & Build Doğrulama:** `https://asteraonline.space/app-ads.txt` servis testi + `mobileBuildCli.ts` / `aabInventory.ts` uyumluluk testleri + `node tools/visual.mjs`.

### 4.3 Kod Dışı Konsol / Operasyon Maddeleri (Owner)
- [ ] **Sunucu `.env` (Stage & Prod):** `ADMOB_ENABLED=true`, `ADMOB_REWARDED_AD_UNIT` (prod: `ca-app-pub-2743431608715099/6599573995`, stage: ayrı test birimi), `ADMOB_SSV_USER_SECRET` (≥32 karakter rastgele gizli anahtar), prod'da `ADS_TEST_PLACEMENT=false`.
- [ ] **Cloudflare WAF / Bot Fight Mode:** `/api/ads/admob/ssv` yolunu bot/WAF engelinden ve stage parola kapısından muaf tut.
- [ ] **AdMob Konsolu — SSV Doğrulaması (Deploy Sonrası):** Rewarded birim → Gelişmiş ayarlar → SSV URL `https://asteraonline.space/api/ads/admob/ssv` → "Doğrula".
- [ ] **AdMob Konsolu — GDPR (UMP):** Gizlilik ve Mesajlar altında AEA/UK GDPR mesajını yayınla.
- [ ] **Google Play Console:** Geliştirici web sitesi `https://asteraonline.space` (`app-ads.txt` için), Uygulama İçeriği → **"Reklam içeriyor"**, Data Safety → Reklam Kimliği (`AD_ID`) beyanı.

---

## 5. Faz 2 — Kozmetik Mağazanın Açılması + Elmas Satışı + RevenueCat (IAP) + Web Elmas

### 5.1 Mevcut Durum ve Kapanacak Boşluklar
- **Kozmetik Katalogu (`packages/rules/src/cosmeticCatalog.ts`):** 4 ücretsiz bayrak + **49 ücretli teklif** (9 gezegen skini, 1 elemental paket `bundle`, 39 ekstra kozmetik).
- **Android Mağaza Kapısı:** `apps/web/src/platform/runtime.ts` içinde `webCheckout: false` ve `storeBilling: false` olduğu için 8 bileşende mağaza gizli (`SkinsScreen`, `MenuPanel`, `GalaxyView`, `CosmeticNavigation`, `SkinInventoryScreen`, `CosmeticCollection`, `Identity`, `api/client.ts`).
- **Elmas Paketi & UI:** `v2_bases.doc.econ.gems` ve `v2_gem_ledger` çalışıyor ancak satın alma paketi, ödeme uçları ve `TopBar.tsx` Elmas hapı tıklama aksiyonu yok.

### 5.2 Elmas Paket Kademeleri (K-3 — Clash of Clans Birebir Modeli)

| Paket ID | Google Play / RevenueCat SKU | Elmas | CoC Baz Fiyat (USD) | Not |
|---|---|---:|---:|---|
| `gems-80` | `astera_gems_80` | 80 | \$0.99 | Google Play bölgesel fiyatlar (TRY/EUR/USD) otomatik eşlenir; Web Polar & Shopier'de CoC'nin ilgili EUR/TRY fiyatları tanımlanır. |
| `gems-500` | `astera_gems_500` | 500 | \$4.99 | 3. İnşaat Dronu eşiği (500 Elmas). |
| `gems-1200` | `astera_gems_1200` | 1.200 | \$9.99 | 4. İnşaat Dronu eşiği (1.000 Elmas + kalan). |
| `gems-2500` | `astera_gems_2500` | 2.500 | \$19.99 | 5. İnşaat Dronu eşiği (2.000 Elmas + kalan). |
| `gems-6500` | `astera_gems_6500` | 6.500 | \$49.99 | Yüksek paket. |
| `gems-14000` | `astera_gems_14000` | 14.000 | \$99.99 | En yüksek paket. |

- **Kozmetik SKU kuralı (49 Non-Consumable):** `astera_cosmetic_<id_altcizgili>` (ör. `astera_cosmetic_planet_lava`, `astera_cosmetic_bundle`, `astera_cosmetic_ship_red_dragon`) — Google Play product ID kurallarına (`[a-z0-9_.]`) %100 uygun. Play Console'a tek seferde yüklemek için **CSV üretim script'i (`tools/play-iap-csv.ts`)** yazılır.

### 5.3 Mimari Kurallar (`EN-03`, `EN-09`, `EN-21`, `ML-05`)
1. **Sunucu Otoritesi & İki Katmanlı Idempotent Teslimat:**
   - **Birincil kaynak — `POST /api/revenuecat/webhook`:** `Authorization: Bearer <REVENUECAT_WEBHOOK_SECRET>` sabit-zamanlı (`timingSafeEqual`) doğrulama; tüm olaylar `revenuecat_events` tablosuna `UNIQUE(event_id)` + `UNIQUE(store_transaction_id)` ile yazılır.
   - **Anında UX — `POST /api/store/revenuecat/sync`:** Satın alma sonrası istemci çağırır; sunucu RevenueCat REST API v2'den (`REVENUECAT_SECRET_API_KEY`) doğrulanmış işlemleri çekip **aynı idempotent teslimat fonksiyonundan** geçirir. Webhook 3 sn sonra geldiğinde `UNIQUE(store_transaction_id)` nedeniyle çift kredi oluşmaz.
   - **Prod Sandbox Koruması:** `REVENUECAT_ACCEPT_SANDBOX` prod compose'da `false` kilitlenir; sandbox olayları prod'da asla Elmas/Kozmetik vermez.
2. **Hesap Bağlama (`app_user_id`):**
   - `Purchases.configure` yalnızca Android'de, giriş sonrası `appUserID = accountId` ile çağrılır (`logIn` / `logOut` oturum yaşam döngüsüne bağlı). Giriş yapılmadan IAP başlatılamaz.
3. **Negatif Elmas Borcu ve İade Koruması (K-5):**
   - `v2_gem_ledger` içindeki `v2_gem_ledger_balance` CHECK kısıtı güncellenir: normal harcamalarda `balance >= 0` korunur, **yalnız iade satırlarında (`IAP_REFUND`, `POLAR_REFUND`, `SHOPIER_REFUND`)** bakiye negatif olabilir (ör. `-400`).
   - Tüm harcama kuralları (`doc.econ.gems < price`) zaten negatif bakiyede `NOT_ENOUGH_GEMS` döner; kazanılan/satın alınan yeni Elmaslar borçtan otomatik düşer.
   - Aynı hesapta 2+ iade gerçekleştiğinde admin paneli/log alarmı üretilir; non-consumable kozmetik iadesinde `cosmetic_entitlements.revokedAt` işaretlenir ve kuşanılmışsa çıkarılır (mevcut `polarSales.ts` deseniyle aynı).
4. **Web Elmas Satışı (K-4 — Polar + Shopier):**
   - Mevcut Polar (`polarSales.ts`) ve Shopier (`shopierSales.ts`) altyapısı `GEM_PACK_IDS` consumable ürünlerini destekleyecek şekilde genişletilir:
     - **Kritik fark:** Kozmetiklerdeki `SKIN_ALREADY_OWNED` kontrolü Elmas paketlerinde uygulanmaz (consumable olduğu için oyuncu aynı paketi defalarca alabilir!).
     - Webhook ödemeyi onayladığında aynı `creditAccountGems` servisi çağrılır; iade webhook'unda aynı negatif Elmas borcu uygulanır.
     - İstemci web'de Türkiye için Shopier + Polar, globalde Polar ile Elmas alabilir.

### 5.4 Kod Değişiklikleri (TDD Sırasıyla)
1. **Kurallar (`packages/rules/src/gemStore.ts`):**
   - `GEM_PACK_IDS`, `GEM_PACKS`, `PLAY_SKU_TO_ITEM` / `ITEM_TO_PLAY_SKU` (6 Elmas + 49 Kozmetik), negatif bakiye ile harcama reddi testleri.
2. **Veritabanı Göçü (`0285_revenuecat_iap.sql`):**
   - `revenuecat_events` tablosu (`id` PK, `type`, `account_id`, `product_id`, `store_transaction_id` UNIQUE partial index, `environment`, `currency`, `price_in_purchased_currency`, `price_usd`, `status`, `payload`, `processed_at`).
   - `v2_gem_ledger`: `v2_gem_ledger_balance` CHECK kısıtı güncellemesi (`balance >= 0 OR reason LIKE '%_REFUND'`) + `(reason, ref)` üzerinde partial `UNIQUE` index (`WHERE ref IS NOT NULL`).
   - `cosmetic_entitlements` `source: 'revenuecat'` uyumu.
3. **Sunucu (`apps/server`):**
   - `env.ts`, `.env*.example`, `docker-compose.*.yml`: `REVENUECAT_ENABLED`, `REVENUECAT_WEBHOOK_SECRET`, `REVENUECAT_SECRET_API_KEY`, `REVENUECAT_ACCEPT_SANDBOX` + Polar/Shopier Elmas paket ürün/fiyat env alanları.
   - `services/revenuecat.ts` & `routes/revenuecat.ts`: Webhook (`NON_RENEWING_PURCHASE`, `INITIAL_PURCHASE`, `CANCELLATION`, `TEST`), `/api/store/revenuecat/sync`, `/api/store/config`.
   - `services/polarSales.ts` & `services/shopierSales.ts`: 6 Elmas paketinin consumable olarak eklenmesi ve iadede negatif borç işlenmesi.
   - **Testler:** İmza reddi (`401`), `event_id` ve `store_transaction_id` idempotency, paralel istek yarış testi (`Promise.all`), prod'da sandbox reddi, 6 Elmas + 49 kozmetik + bundle teslimi, harcanmış Elmas iadesinde negatif bakiye + harcama blokajı + yeni Elmasla borç kapanması, Web Polar/Shopier tekrarlı Elmas alımı.
4. **Android / Capacitor (`apps/web`):**
   - `@revenuecat/purchases-capacitor` kurulumu (`cap sync android`, Capacitor 8 uyumlu sürüm).
   - `androidRelease.ts` + `build.gradle`: Store AAB derlemesinde `VITE_REVENUECAT_ANDROID_KEY` (`goog_...`) kontrolü.
   - `platform/runtime.ts`: `storeBilling: platform === 'android' && Boolean(import.meta.env.VITE_REVENUECAT_ANDROID_KEY)` ve `shopAvailable: web || storeBilling`.
   - `platform/billing.ts`: `initBilling(accountId)`, `loadOfferings()`, `purchasePackage(pkg)`, `restorePurchases()`, `setAttributionIds({ fbAnonId, gpsAdId })`, `logOutBilling()`.
5. **Frontend Mağaza UI (Kozmetik + Elmas):**
   - **Mağaza Kapılarının Açılması:** `MenuPanel`, `GalaxyView`, `SkinsScreen`, `CosmeticNavigation`, `SkinInventoryScreen`, `CosmeticCollection`, `Identity` bileşenlerinde `webCheckout` yerine `shopAvailable` (`webCheckout || storeBilling`) kullanılır. (`DonateScreen.tsx` ve `api/client.ts` satır 487 web ödeme blokajı yalnız `webCheckout` kalır — Google Play politikası korunur!)
   - **Elmas Sekmesi & Giriş Noktaları:**
     - `SkinsScreen` / Mağaza üst sekmesine **"Elmas"** sekmesi eklenir (6 CoC paketi + üstte `v2.shop_gems` ödüllü reklam kartı).
     - `TopBar.tsx` Elmas hapına `onGems` tıklaması bağlanır → doğrudan Elmas sekmesini açar (eksi bakiyede görsel borç uyarısı + açıklama).
     - `BuilderSheet`, `UpgradeSheet`, `BuildingActions` içindeki yetersiz Elmas (`NOT_ENOUGH_GEMS`) durumlarına "Elmas Al" düğmesi eklenir.
     - Android'de tüm fiyatlar Google Play / RevenueCat'in yerelleştirilmiş `priceString` alanından okunur; bekleme durumu (`UI-08`), teslim sonrası Elmas uçuş animasyonu (`UI-06`) ve **"Satın Almaları Geri Yükle (Restore Purchases)"** düğmesi (`EN-09`) eklenir.
   - **Play Console CSV Aracı:** `tools/play-iap-csv.ts` ile 55 IAP ürününü Play Console'a toplu içe aktaracak CSV dosyasının üretimi.
   - **Görsel Doğrulama:** `node tools/visual.mjs` (350 px mobil + masaüstü).

### 5.5 Kod Dışı Konsol / Operasyon Maddeleri (Owner)
- [ ] **Google Play Console — Ödeme Profili:** Merchant / Google Payments ve vergi profilinin aktifliği.
- [ ] **Google Play Console — 55 In-App Product:** `tools/play-iap-csv.ts` çıktısı CSV ile 6 Elmas paketi (Consumable) + 49 Kozmetik (Non-Consumable) ürünlerinin toplu oluşturulması ve aktif edilmesi.
- [ ] **Google Cloud & Play Service Account + RTDN:** RevenueCat dokümanına göre Google Play Developer API + Cloud Pub/Sub bağlantısı ve Service Account JSON'ın RevenueCat'e yüklenmesi.
- [ ] **RevenueCat Paneli:**
  - Android uygulaması (`space.asteraonline.app`) + 55 ürün içe aktarımı.
  - Offerings: `gems` (6 paket) ve `cosmetics` (49 teklif).
  - Public Android API Key (`goog_...`), Secret API Key (`sk_...`), Webhook URL (`https://asteraonline.space/api/revenuecat/webhook`) ve `Authorization: Bearer ...` gizli başlığı.
- [ ] **Web Polar & Shopier (K-4):** Polar dashboard'da 6 Elmas ürünü (CoC EUR/USD kademeleri) + `.env` içine ID'ler ve `SHOPIER_PRICES` içine 6 Elmas TRY fiyatı.
- [ ] **Google Play License Testing:** Test Gmail hesaplarının eklenmesi (ücretsiz IAP + iade testi).
- [ ] **Play Console Data Safety:** "Finansal bilgiler → Satın alma geçmişi" beyanı.

---

## 6. Faz 3 — Meta Ads Kurulumu (Yalnız Android App Promotion — K-6, K-7)

K-6 kararı gereği Web'e Meta Pixel / CAPI / nginx CSP / `CONSENT_VERSION` değişikliği **yapılmayacaktır**. Kurulum tamamen mobil-öncelikli **Android App Promotion + RevenueCat→Meta Purchase** mimarisiyle sade ve yüksek sinyalli biçimde yapılır.

### 6.1 Mimari Akış
1. **Kurulum ve Oyun İçi Olaylar (Meta Android SDK):**
   - `com.facebook.android:facebook-core` (yalnız core — Login/Share yok, hafif APK).
   - Google Play Install Referrer otomatik okunur → uygulama hangi Meta reklamından indirildi bilinir.
   - İlk açılışta Önemli bilgi penceresi (K-7 revize): Kabul et → UMP → `AsteraMeta.start({ adTracking })` → `activateApp`. GAID, UMP reklama izin veriyorsa açık başlar; Ayarlar'daki satır kapatır. Sonraki açılışlarda pencere çıkmaz, SDK doğrudan başlar.
   - Gönderilen standart olaylar:
     - `fb_mobile_complete_registration` (hesap oluşturma / claim)
     - `fb_mobile_tutorial_completion` (v2 başlangıç/eğitim tamamlanması)
     - `fb_mobile_initiated_checkout` (Android mağazada satın alma başlatılması)
2. **Satın Alma Geliri (`Purchase` — RevenueCat → Meta Ads Sunucu Entegrasyonu):**
   - İstemci Meta SDK'dan alınan Anonymous ID (`AppEventsLogger.getAnonymousAppDeviceGUID`) ve (yalnız onaylıysa) GAID değerini RevenueCat subscriber attribute (`$fbAnonId`, `$gpsAdId`) olarak yazar.
   - Oyuncu bir Elmas paketi veya Kozmetik aldığında **RevenueCat**, doğrulanmış gerçek para tutarını ve para birimini sunucudan doğrudan **Meta Events Manager**'a iletir.
   - *Çift sayım önlemi:* İstemci tarafında `fb_mobile_purchase` çağrılmaz; `Purchase` olayı tek kaynaktan (RevenueCat sunucu) gider.

### 6.2 Kod Değişiklikleri (TDD)
1. **`apps/web/android/app/build.gradle` & `androidRelease.ts`:**
   - `implementation "com.facebook.android:facebook-core:<stable>"` bağımlılığı.
   - Manifest placeholder'ları: `facebookAppId`, `facebookClientToken`.
   - `androidRelease.ts`: Store AAB derlemesinde `ASTERA_META_APP_ID` ve `ASTERA_META_CLIENT_TOKEN` doğrulaması (debug/local/staging'de güvenli boş/test davranışı).
2. **`apps/web/android/app/src/main/AndroidManifest.xml`:**
   - `com.facebook.sdk.ApplicationId`, `com.facebook.sdk.ClientToken`.
   - `com.facebook.sdk.AutoInitEnabled=false`, **`com.facebook.sdk.AutoLogAppEventsEnabled=false`** (açık olursa SDK Google Play satın almalarını da kaydeder ve RevenueCat ile çift sayar), `com.facebook.sdk.AdvertiserIDCollectionEnabled=false`; üçü de `start` içinde koddan ayarlanır.
   - `<queries><package android:name="com.facebook.katana" /></queries>`.
3. **`AsteraMetaPlugin.java` + `MainActivity.java` + `apps/web/src/platform/meta.ts`:**
   - `MainActivity.java`'ya `registerPlugin(AsteraMetaPlugin.class)` kaydı.
   - Metotlar: `start({ adTracking })` (Önemli bilgi kabulünden sonra SDK başlatma + `activateApp`), `getAttributionIds()` (`fbAnonId`, izinliyse `gpsAdId`), `setAdTrackingEnabled({ enabled })` (`FacebookSdk.setAdvertiserIDCollectionEnabled(enabled)`), `logEvent({ name, params })`.
   - `AsteraAdsPlugin` UMP onayı değiştiğinde ve Menü'deki gizlilik anahtarından `setAdTrackingEnabled` güncellenir; `billing.ts` başlarken `getAttributionIds()` çıktısını RevenueCat'e (`$fbAnonId`, `$gpsAdId`) aktarır.
   - Web ortamında `platform/meta.ts` tamamen no-op'tur (sıfır bundle ve ağ maliyeti).
4. **Gizlilik Politikası (`privacy.html` & `gizlilik-politikasi.html`):**
   - Android uygulaması bölümüne Meta SDK (kurulum ve olay ölçümü) ve RevenueCat (Google Play satın alma doğrulama) açıklamaları eklenir.
5. **Testler:** `AdRulesTest` + yeni `MetaRulesTest` (Android JVM), `android-release-config.test.ts`, `mobile-android.test.ts`, `platform/meta.ts` ve `billing.ts` birim testleri.

### 6.3 Kod Dışı Konsol / Operasyon Maddeleri (Owner)
- [ ] **Meta Business Portfolio & Ads Manager:** İşletme hesabı, reklam hesabı ve ödeme yöntemi.
- [ ] **Meta for Developers (App Dashboard):**
  - Yeni Meta Uygulaması oluştur (Business / Oyun).
  - Android platformunu ekle: Package Name `space.asteraonline.app`, Class Name `space.asteraonline.app.debug.MainActivity`, **Google Play App Signing Key Hash** (Play Console → App Integrity → App Signing Key SHA-1 → Base64 Key Hash; *upload key değil!*).
  - `ASTERA_META_APP_ID` ve `ASTERA_META_CLIENT_TOKEN` değerlerini al.
  - Meta App'i **"Live"** moduna al (Privacy Policy: `https://asteraonline.space/privacy.html`, Account Deletion: `https://asteraonline.space/account-deletion.html`).
- [ ] **Meta Events Manager & RevenueCat Bağlantısı:**
  - Meta Dataset / App Event kaynağını oluştur ve System User Access Token üret.
  - **RevenueCat Panel → Integrations → Meta Ads:** Meta App ID + Dataset ID + Access Token gir (sandbox olaylarını prod'a gönderme kapalı olsun).
- [ ] **Google Play Console Data Safety:** Meta SDK + RevenueCat için cihaz kimliği (`AD_ID`), uygulama etkileşimleri ve satın alma geçmişi beyanlarını tek seferde güncelle.

---

## 7. Birleşik Uygulama ve Canlıya Çıkış Sırası (`EN-07`, `EN-13`)

| Aşama | İçerik | Çıkış Kapısı (Doğrulama) |
|---|---|---|
| **0. Temizlik & Dal Açma** | `blindspace-astera-v2` gerçek işlerini commit et, `zz-*` geçici dosyaları temizle; `blindspace-admob` kurtarma commit'i al; `feat/v2-monetization-meta` dalını aç. | `git status` temiz + `pnpm verify` yeşil. |
| **1. AdMob v2 Port + Gerçek Ödüller** | `cherry-pick` → `0284_ad_watches.sql` → ortak `creditAccountGems` → `v2.shop_gems` (5 Elmas, 3/gün) + `v2.queue_speedup` (30 dk, 5/gün, 5 Elmas telafi) + v2 UI + 6 dil i18n. | `pnpm verify` + Android `./gradlew testDebugUnitTest` + `node tools/visual.mjs`. |
| **2. RevenueCat + Kozmetik + Elmas (Android + Web)** | `0285_revenuecat_iap.sql` (negatif borç + idempotency) → RevenueCat webhook & sync → Polar/Shopier 6 CoC Elmas paketi → `@revenuecat/purchases-capacitor` → Mağaza kapılarının açılması + Elmas sekmesi + `TopBar` bağlantısı + Restore Purchases + `tools/play-iap-csv.ts`. | `pnpm verify` (tüm idempotency/concurrency/refund/negatif borç testleri) + `node tools/visual.mjs`. |
| **3. Meta Ads (Android App Promotion)** | `facebook-core` + `AsteraMetaPlugin.java` + UMP/Menü `AdvertiserIDCollection` kontrolü + RevenueCat `$fbAnonId`/`$gpsAdId` bağlama + `privacy.html` / `gizlilik-politikasi.html`. | `pnpm verify` + Android JVM testleri + `android-release-config.test.ts` yeşil. |
| **4. Stage Provası (Tam Uçtan Uca)** | Stage deploy + göçler (`0284`, `0285`). Stage APK/Internal Testing AAB derle. Gerçek Android cihazda: (a) AdMob test reklamı → SSV → 5 Elmas & -30 dk, (b) Play License Tester ile Elmas + Kozmetik alımı + harcanmış Elmas iadesinde negatif borç, (c) Meta Test Events'te `ActivateApp` / `CompleteRegistration` / RevenueCat `Purchase` doğrulaması. | 3 akışta sunucu logu + DB satırı + Meta Events Manager kanıtı. |
| **5. Prod Deploy & Tek AAB Çıkışı** | 1) Prod DB yedeği (`EN-12`) ve göçler (`0284`, `0285`).<br>2) Prod sunucu + web yayını (`ADMOB_ENABLED=false`, `REVENUECAT_ENABLED=true`).<br>3) AdMob SSV URL doğrulaması + Cloudflare WAF muafiyeti → `ADMOB_ENABLED=true`.<br>4) Temiz commit'ten **tek imzalı store AAB** (`pnpm --filter @astera/web android:release`) → Play Console'a yükle + Data Safety & Reklam beyanlarını onayla.<br>5) AAB yayına girince canlı smoke test + Sentry izleme (`EN-05`). | Tüm roller sağlıklı, SSV 200, RevenueCat webhook 200, Meta App Events aktif, 0 kritik Sentry hatası. |

### Geri Alma (Rollback) Planı (`EN-07`)
- **Feature Flag Kapatma (Deploy'suz, 10 sn):** `ADMOB_ENABLED=false` (reklam tekliflerini anında gizler); `REVENUECAT_ENABLED=false` (mağaza IAP'ı kapatır, bekleyen webhook'lar RevenueCat tarafından otomatik yeniden denenir).
- **Şema Geriye Uyumluluğu (`EN-08`):** `0284` ve `0285` tamamen eklemeli göçlerdir; eski sunucu imajı geri dönülse bile mevcut tablolar bozulmaz.

---

## 8. Uygulanan Game Dev Handbook İlkeleri (`CLAUDE.md` §4.1)

`~/Desktop/Coding/MyProjects/game-dev-handbook/` içindeki `10-monetization-liveops.md` ve `11-engineering-for-games.md` bölümleri okundu ve şu ilkeler tasarıma işlendi:

- **`ML-01` (Server-driven configuration):** AdMob birim ID'si, reklam aktifliği ve mağaza görünürlüğü sunucudan yönetilir.
- **`ML-04` (Honest offers):** Ödüllü reklam ve Elmas tekliflerinde net karşılık, eşit kapatma seçeneği, yapay geri sayım baskısı yok.
- **`ML-05` (Anti-patterns & EU CPC March 2025 compliance):** Doğrudan gerçek para fiyatları şeffaf gösterilir; gizli fiyat ayrımı, gelire göre zorluk ve doğrudan P2W kaynak/gemi satışı yoktur.
- **`EN-03` (Atomic check-and-update):** `lockBases` (`FOR UPDATE`) + `UNIQUE(transaction_id)` / `UNIQUE(store_transaction_id)` ile paralel istek ve tekrarlayan webhook'larda çift teslimat engellenir.
- **`EN-05`, `EN-06`, `EN-07`, `EN-08`, `EN-12`, `EN-13`:** Sentry hata izleme, rate-limit, tek adımda flag/imaj rollback, eklemeli göçler, canlı öncesi yedek ve tam TDD regresyon testleri.
- **`EN-09` & `EN-21` (Never trust the client; server learns from provider):** AdMob ödülü yalnız Google SSV ile, IAP teslimatı yalnız RevenueCat Webhook / REST API v2 doğrulamasıyla yapılır.
- **`EN-15` (Infrastructure you do not need yet):** İlk çıkışta ücretli MMP eklenmez; doğrudan Meta Android SDK + RevenueCat bağlantısı kullanılır.
- **`UI-06` & `UI-08`:** Satın alma/reklam bekleme durumu net gösterilir; teslim edilen Elmaslar üst çubuğa görsel geri bildirimle işlenir.

---

## 9. Uygulama Kaydı, Doğrulama Özeti ve Kalan Operasyonel Adımlar (2026-12-18)

Tüm kod, şema göçleri, Android native eklentileri ve otomatik testler izole worktree `/home/yildirim/Desktop/Coding/MyProjects/blindspace-v2-monetization` üzerinde `feat/v2-monetization-meta` dalında (`feat/astera-v2` `ccf3c521` tabanından) tamamlanmıştır. Aktif geliştirme yapılan `blindspace-astera-v2` dizinine dokunulmamıştır.

### 9.1 Tamamlanan Commitler (`feat/v2-monetization-meta`)
1. `4fc94877` — `feat(admob): port rewarded ads infrastructure to astera-v2 (migration 0284)`: Eski `blindspace-admob` çalışması (`7928c7cc` yedek commit'i üzerinden) `astera-v2` üstüne taşındı; çakışmalar çözüldü ve `0284_ad_watches.sql` üretildi.
2. `c446b437` — `feat(admob,v2): add v2.shop_gems and v2.queue_speedup placements, gem ledger service, and migration 0285`: `v2.shop_gems` (5 Elmas, 3/gün) + `v2.queue_speedup` (-30 dk, 5/gün, iş bittiyse 5 Elmas `AD_REWARD_FALLBACK`), CoC 6 Elmas paketi + 55 Google Play SKU eşlemesi, `0285_revenuecat_iap.sql` (negatif borç + `revenuecat_events` + idempotency), atomik `creditAccountGems`/`reverseAccountGems` servisleri ve `BuilderSheet` UI bağlantısı eklendi.
3. `e17e546a` — `feat(store): add RevenueCat IAP backend and Web Elmas support for Polar & Shopier`: `/api/store/config`, `/api/revenuecat/webhook`, `/api/store/revenuecat/sync` rotaları, negatif borç + tekrarlı iade `IAP_REPEAT_REFUND_ALERT` denetimi, prod'da sabit `REVENUECAT_ACCEPT_SANDBOX=false` ve Polar/Shopier web Elmas paket desteği eklendi.
4. `c89163fe` — `feat(web,android): open store on Android via RevenueCat, add Gems tab, TopBar entry, and Play IAP CSV tool`: `@revenuecat/purchases-capacitor@15.3.1`, `billing.ts`, `GemShopContent.tsx`, `TopBar` → Elmas mağazası girişi, Android mağaza kapılarının (`shopAvailable`) açılması, `Restore Purchases`, 6 dil i18n ve 55 SKU CSV üreten `tools/play-iap-csv.ts` eklendi.
5. `47c591de` — `feat(android,meta): add Android Meta SDK bridge, privacy controls, and Capacitor plugin sync`: `com.facebook.android:facebook-core:18.0.3`, `AsteraMetaPlugin.java`, `MetaRules.java`, `meta.ts` (`fb_mobile_complete_registration`, `fb_mobile_tutorial_completion`, `fb_mobile_initiated_checkout`; `Purchase` yalnız RevenueCat sunucusundan), UMP + Ayarlar GAID kontrolü, `privacy.html` / `gizlilik-politikasi.html` güncellemeleri ve `cap update android` Gradle eşitlemesi eklendi.
6. `538c611b` — `fix(verify): resolve typecheck, eslint, and ui-audit inventory items for v2 monetization`: Tüm workspace TypeScript, ESLint ve `ui-audit` envanter düzeltmeleri tamamlandı.

### 9.2 Doğrulama Sonuçları
- **Typecheck (`pnpm -r typecheck`):** `packages/rules`, `packages/ui-audit`, `packages/sim`, `apps/server`, `apps/web` (5/5 parça) — **0 hata**.
- **ESLint:** Dalın dokunduğu tüm dosyalarda **0 hata, 0 uyarı** (`v2base-battle-view.test.ts` ve `tools/economy-v2-audit.ts` üzerindeki bulgular `ccf3c521` tabanında önceden mevcuttur, dokunulmamıştır).
- **Android Gradle JVM Testleri (`./gradlew testDebugUnitTest`, JDK 21):** **28/28 PASS** (`AdRulesTest` 4/4, `MetaRulesTest` 2/2, `SessionEngineTest` 12/12, `SessionHttpTest` 9/9, `ExampleUnitTest` 1/1); `:revenuecat-purchases-capacitor` ve `facebook-core:18.0.3` derlendi.
- **Üretim Vite Derlemesi (`pnpm --filter @astera/web build`):** **PASS** (17.02s, 3.244 modül).
- **Otomatik Testler:**
  - `packages/rules`: **4.594 + 12 PASS** (tüm `ads`, `base2d-queue-speedup`, `gem-store` testleri dahil).
  - `apps/server`: **44/44 dosya, 464/464 test PASS** (tüm `ads*`, `admob*`, `revenuecat`, `web-gem-sales`, `polar*`, `shopier*`, `v2-*`, `contract`, `env*`, `migrations*`, `web-import-boundary`, `stage-deployment`).
  - `apps/web`: **23/23 dosya, 425/425 test PASS** (`i18n` 120/120, `ad-settings`, `rewarded-offer`, `rewarded-ad`, `billing-and-gem-shop`, `meta-attribution`, `platform-runtime`, `android-release-config`, `mobile-android`, `native-artifact`, `privacy-rewarded-ads`, `skins*`, `shopier*`, `cosmetic*`, `menu*`, `v2base-hud`, `v2base-shop`, `consent*`).
  - `tools/play-iap-csv.test.ts`: **1/1 PASS**.
- **Diff Denetimi:** 0 açık `any`, oyuncu metinleri/gizlilik sayfalarında 0 yasak ifade.

### 9.3 Canlıya Çıkış İçin Kalan Sahip (Konsol / Sunucu / Rebase) İşlemleri
1. **Paralel `feat/astera-v2` Birleştirmesi:** `blindspace-astera-v2` geliştirmesi durduğunda:
   - `git rebase feat/astera-v2` (veya PR merge) yapın; göç sırası çakışırsa `0284`/`0285` numaralarını `pnpm --filter @astera/server db:generate` ile güncelleyin.
2. **Google Play Console (55 IAP):**
   - CSV üretin: `pnpm exec tsx tools/play-iap-csv.ts > play-iap-55.csv` ve Play Console → *Products → In-app products → Import* ile 55 ürünü (6 consumable Elmas + 49 non-consumable Kozmetik) içeri aktarıp etkinleştirin.
   - Play Billing Service Account JSON'ını oluşturup RevenueCat'e yükleyin; License Testers ekleyin; Data Safety formunda AdMob + RevenueCat + Meta SDK beyanlarını onaylayın.
3. **RevenueCat Dashboard:**
   - Android uygulaması (`space.asteraonline.app`) oluşturun, Play Service Account'u bağlayın, 55 ürünü içe aktarın.
   - Public Android SDK anahtarını (`goog_...`) `VITE_REVENUECAT_ANDROID_KEY` olarak, Secret API Key (`sk_...`) ve Webhook Bearer sırrını prod/stage `.env`'e (`REVENUECAT_ENABLED=true`, `REVENUECAT_WEBHOOK_SECRET`, `REVENUECAT_SECRET_API_KEY`) girin.
   - Webhook URL'i tanımlayın: `https://asteraonline.space/api/revenuecat/webhook` (Bearer auth).
   - **RevenueCat → Integrations → Meta Ads** entegrasyonunu açıp Meta App ID + CAPI/App Events bağlantısını etkinleştirin (böylece `Purchase` sunucudan tek kez iletilir).
4. **AdMob & Cloudflare:**
   - AdMob'da Rewarded Ad Unit oluşturup SSV callback URL'ini `https://asteraonline.space/api/ads/admob/ssv` olarak doğrulayın; Cloudflare WAF'ta bu path için bot-challenge muafiyeti verin.
   - UMP GDPR mesajını yayınlayın; `.env` içinde `ADMOB_APP_ID`, `ADMOB_REWARDED_UNIT_ID` ve doğrulama sonrası `ADMOB_ENABLED=true` ayarlayın.
5. **Meta Developers & Ads Manager:**
   - Meta App Dashboard'da Android platformu (`space.asteraonline.app`) + Play App Signing SHA-1'den üretilen Key Hash'i ekleyin; Client Token'ı alın (`ASTERA_META_APP_ID`, `ASTERA_META_CLIENT_TOKEN`).
   - Uygulamayı Live moda alın ve Ads Manager'da Android App Promotion kampanyasını `CompleteRegistration` / `Purchase` dönüşümleriyle başlatın.
6. **Web Elmas Satışı (Polar + Shopier — isteğe bağlı kademeli açılış):**
   - Polar'da 6 Elmas paketi oluşturup `POLAR_COSMETIC_PRODUCTS` haritasına `gems-80`..`gems-14000` ekleyin.
   - Shopier için 6 adet 1200px JPEG'i `apps/web/public/assets/images/shopier/gems-*.jpg` altına ekleyip `SHOPIER_PRICES` env'ine tanımlayın.
7. **Tek İmzalı AAB Derleme:**
   - Tüm gizli değişkenler ayarlıyken `pnpm --filter @astera/web android:release` komutuyla tek store AAB'yi üretip Internal Testing → Production'a yayınlayın.
