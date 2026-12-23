# Soğuk Agent Devir Dosyası — Astera Online v2 Monetizasyon & Meta Ads

**Tarih:** 2026-12-18  
**Aktif Çalışma Dizini (Worktree):** `/home/yildirim/Desktop/Coding/MyProjects/blindspace-v2-monetization`  
**Dal (Branch):** `feat/v2-monetization-meta` (taban: `feat/astera-v2` commit `ccf3c521`)  
**Durum:** Tüm kodlama, şema göçleri, Android native eklentileri ve otomatik doğrulamalar **tamamlandı ve commit edildi**. Kalan işler: (1) sahip tarafının harici konsol/mağaza/env kurulumları, (2) paralel `feat/astera-v2` geliştirmesi durduğunda rebase/merge, (3) stage provası ve tek imzalı store AAB yayını.

---

## 0. Kurulum durumu — 2026-12-19 (bu bölüm aşağıdakilerden günceldir)

**Kimlikler (gizli değil):**
- Play paket: `space.asteraonline.app`; uygulama imzalama SHA-1 `36:DA:E9:27:44:2A:E6:86:8E:B3:8E:8E:70:77:97:5A:EE:9C:D0:19`, Meta key hash `NtrpJ0Qq5oaOs46OcHeXWu6c0Bk=`.
- AdMob App ID (`ASTERA_ADMOB_APP_ID`, AAB derlemesi): `ca-app-pub-2743431608715099~4210667075`.
- AdMob ödüllü birim (`ADMOB_REWARDED_AD_UNIT`, sunucu `.env`): `ca-app-pub-2743431608715099/6599573995`. SSV callback henüz girilmedi: canlı sunucu v1, adres v2 yayınında açılınca girilecek.
- RevenueCat proje `587a8aaa`, Android app `appdbfc2a9d84`; webhook `whintgrf110f84a23a249be82d20a35fb8516ed` → `https://asteraonline.space/api/revenuecat/webhook` (**disabled**; v2 sunucusu canlıya çıkınca açılır). `api.asteraonline.space` 301 ile apex'e yönlenir; webhook/SSV adresleri apex olmalı.
- Google Cloud proje `gen-lang-client-0801168936`; Pub/Sub konu `projects/gen-lang-client-0801168936/topics/Play-Store-Notifications` (Play yayıncı izni var, RevenueCat abone; Play RTDN "tüm tek seferlik ürünler" ile açık).

**Gizli dosyalar (`~/.config/astera/`, 600; sohbete/commit'e girmez):**
- `play-service-account.json` (Play API + Pub/Sub Admin), `revenuecat-webhook.secret` (`REVENUECAT_WEBHOOK_SECRET`; RevenueCat'te `Bearer <secret>` girildi), `revenuecat-secret.key` (`REVENUECAT_SECRET_API_KEY`, v1 `sk_`; henüz gerçek çağrıyla denenmedi), `admob-ssv-user.secret` (`ADMOB_SSV_USER_SECRET`).

**Biten:**
- Play: v20 (1.0.19) iç testte; 52 tek seferlik ürün aktif (`tools/play-iap-sync.ts --apply`); reklam kimliği beyanı "Evet" (Analiz + Reklam/pazarlama); lisans testi hesabı eklendi.
- RevenueCat: Play kimlik bilgileri yeşil; 52 ürün (Elmas consumable, kozmetik non-consumable). Offering yok: istemci ürünleri SKU ile yüklüyor.
- Polar: 6 Elmas ürünü; Akrep/Balina/Vatoz arşivlendi (owner 2026-12-19, `c581e3d5`).
- Canlı site: `app-ads.txt` yayında (web+OTA `19247b95`); AdMob doğrulaması Google taramasını bekliyor.
- Elmas mağazası CoC rafı (owner 2026-12-19): Mağaza → Elmas sekmesi altı boyalı paket kartı (`ShopTile scene`, `public/assets/v2base/ui/gems/*.webp`); HUD Elmas sayacı mağazayı doğrudan Elmas sekmesinde açar (`PanelStop 'gems'`). Shopier Elmas: 6 adet 1200 px JPEG (`public/assets/images/shopier/gems-*.jpg`) ve TL fiyatları (`SHOPIER_PRICES`, CoC TR = `tryKurus`) env örneklerinde; canlı `.env`'e v2 yayınında girilir.

**Sahipte kalan:** AdMob UMP (AB onay) mesajı; Meta Android platformu + App ID + Client Token + otomatik olay kaydını kapatma; RevenueCat Meta entegrasyonu; Play "reklam içerir" ve Veri güvenliği beyanları.
**Sonra:** stage provası (telefon, lisans testi satın alımı, iade, ödüllü reklam, Meta Test Events), `feat/astera-v2` ile birleştirme, yayın günü `.env` + webhook açma + AdMob SSV girme.

---

## 1. Kritik Kural & Worktree Haritası

> **ASLA `/home/yildirim/Desktop/Coding/MyProjects/blindspace-astera-v2` dizinine dokunma / dosya yazma!** Orada paralel v2 geliştirmesi aktif olarak devam ediyor. Tüm çalışmalar yalnız `blindspace-v2-monetization` içinde yürütülmelidir.

| Worktree | Dal | Durum | Rol |
|---|---|---|---|
| `/home/yildirim/Desktop/Coding/MyProjects/blindspace-v2-monetization` | `feat/v2-monetization-meta` | **Temiz, 7 commit (`4375e7f9` HEAD)** | **Aktif çalışma alanı (burada çalış)** |
| `/home/yildirim/Desktop/Coding/MyProjects/blindspace-astera-v2` | `feat/astera-v2` (`ccf3c521`+) | Paralel geliştirme aktif | **Dokunma!** Birleştirme zamanı gelince buradan rebase çekilecek |
| `/home/yildirim/Desktop/Coding/MyProjects/blindspace-admob` | `feat/admob-rewarded` (`7928c7cc`) | Kurtarma snapshot'ı alındı, v2'ye port edildi | Arşiv (işi bitti, silinebilir ama sahibin onayı olmadan silme) |

Çalışmaya başlamadan önce mutlaka projenin işletim kılavuzunu oku:
- `/home/yildirim/Desktop/Coding/MyProjects/blindspace-v2-monetization/CLAUDE.md`
- `/home/yildirim/Desktop/Coding/MyProjects/blindspace-v2-monetization/apps/web/CLAUDE.md`

---

## 2. Ana Plan ve Referans Dosyalar

- **Ana Uygulama & Canlıya Çıkış Planı (güncel, Bölüm 9 eklendi):**  
  `/home/yildirim/Desktop/Coding/MyProjects/blindspace-v2-monetization/docs/v2-canli-monetizasyon-ve-meta-ads-plani-2026-12-18.md`  
  *(Not: Aynı planın ilk kopyası `blindspace-astera-v2/docs/` altında da vardı; güncel uygulama kayıtları ve Bölüm 9 yalnız `blindspace-v2-monetization` içindeki kopyadadır.)*
- **Ödüllü Reklam Tasarım/Mimari Notu:**  
  `/home/yildirim/Desktop/Coding/MyProjects/blindspace-v2-monetization/docs/rewarded-ads.md`

---

## 3. Kilitlenmiş Sahip Kararları (Tekrar Sorma)

Sahip ile `/grill-me` üzerinden kesinleştirilen kurallar (2026-12-18):

- **K-1 (AdMob canlı v2 yerleşimleri):** Hesap limitleri `3/saat`, `10/gün`, `30 sn` ara korunur. İki üretim yerleşimi (`testOnly: false`):
  1. `v2.shop_gems`: **3 Elmas/reklam** (owner 2026-12-23; önce 5), `perDay: 3` (`9 Elmas/gün`), Mağaza → Elmas sekmesinde.
  2. `v2.queue_speedup`: Aktif bina/araştırma/modül kuyruğundan **-30 dk (1.800 sn)**, `perDay: 5`; ön koşul `remaining > 60 sn`. Reklam oynarken iş biterse izlenen reklam boşa gitmesin diye **3 Elmas telafi** (owner 2026-12-23; önce 5) (`AD_REWARD_FALLBACK`) ödenir.
  3. `v2.collector_boost` (owner 2026-12-19): çalışan her toplayıcının **1 saatlik üretimi** depoya hemen girer (depo boşluğu kadar), `perDay: 2`. Toplayıcı stoku ve 24 saatlik üretim saati değişmez. Depoda yer yoksa reklam önerilmez (`AD_STORAGE_FULL`); reklam oynarken depo dolarsa 3 Elmas telafi.
  4. `v2.comeback_bonus` (owner 2026-12-19, "Toparlanma bonusu"): son 24 saatte oyuncudan çalınan, kazandığından fazlaysa (net kayıp), kazandığı baskının ganimetine **+%25** sistemden eklenir; savunan fazladan bir şey kaybetmez. Bonus, kalan net kaybı aşmaz (önceki bonuslar kazanılmış sayılır); bir baskın bir kez bonus alır; `perDay: 3`. Ölçüt oyun durumudur (baskın kayıtları), harcama/profil değildir (`ML-05`); ekran nedenini yazar. Teklif: `GET /api/v2/raids/:id/comeback`.
  - **Düğme yerleri (2026-12-19):** kitte küçük `AdButton` (▶ + ödül, tek dokunuş, günlük hak bitince gizli): İnşaat satırları, Araştırma/Modül çalışan satırı, yükselen binanın eylem satırı (karo), Elmas rafının ilk kartı ("Ücretsiz Elmas"), kaynak sayfası (Toplayıcı takviyesi), baskın sonu (Toparlanma). Eski büyük `RewardedOffer` kartı, galerisi ve testi silindi (owner 2026-12-19); Ayarlar'daki test sinyali de `AdButton`. Kartın davranış testleri `ad-button.test.tsx`'e taşındı.
- **K-2 (Android Mağaza modeli):** Android'de RevenueCat / Google Play üzerinden **doğrudan gerçek para IAP**: 6 consumable Elmas paketi + 49 non-consumable Kozmetik (48 tekil + 1 elemental `bundle`) = **55 Google Play SKU**. Web'de mevcut 49 Polar/Shopier kozmetiği korunur.
- **K-3 (Elmas paket merdiveni — Clash of Clans birebir):**
  - `gems-80` → 80 Elmas ($0.99)
  - `gems-500` → 500 Elmas ($4.99)
  - `gems-1200` → 1.200 Elmas ($9.99)
  - `gems-2500` → 2.500 Elmas ($19.99)
  - `gems-6500` → 6.500 Elmas ($49.99)
  - `gems-14000` → 14.000 Elmas ($99.99)
- **K-4 (Web Elmas satışı):** Android yanında Web'de de Polar + Shopier ile Elmas satışı desteklenir; tüm kanallar tek atomik sunucu Elmas defterinden (`creditAccountGems` / `reverseAccountGems`) geçer.
- **K-5 (İade / Chargeback):** **Supercell/CoC negatif Elmas borcu**. `*_REFUND` hareketinde bakiye eksiye düşebilir; `gems < price` iken harcama engellenir; sonradan kazanılan/alınan Elmaslar önce borcu kapatır. Aynı hesapta 2+ iadede `adminActions` tablosuna `IAP_REPEAT_REFUND_ALERT` yazılır.
- **K-6 (Meta Ads kapsamı):** **Yalnız Android App Promotion**. Web Meta Pixel yok, Web CAPI yok, nginx CSP değişikliği yok, `CONSENT_VERSION` artışı yok.
- **K-7 (Android Meta gizlilik & çift sayım önleme) — revize, owner 2026-12-18:** Android ilk açılışta CoC tarzı "Önemli bilgi" penceresi (Kullanım Koşulları, Gizlilik Politikası, Kabul et). Kabul → UMP → Meta SDK başlar; GAID UMP izin veriyorsa açık, Ayarlar satırıyla kapatılır. `AutoLogAppEventsEnabled` kalıcı kapalı. İstemci **asla** `fb_mobile_purchase` yollamaz — `Purchase` olayını RevenueCat sunucudan Meta'ya tek kez iletir (`$fbAnonId` aktarımı bağlı). Ayrıntı: ana plan §1 K-7.
- **K-8 (Elmas harcama sınırı):** CoC modeli — süre hızlandırma var; doğrudan kaynak veya gemi satışı asla yok.
- **K-9 (Yayın stratejisi):** AdMob + RevenueCat + Meta Android SDK birlikte **tek imzalı Google Play AAB** ile çıkar.

---

## 4. Ne Yapıldı? (Commit Geçmişi ve Dosya Haritası)

### Commitler (`git log ccf3c521..HEAD` on `feat/v2-monetization-meta`)
1. **`4fc94877`** — `feat(admob): port rewarded ads infrastructure to astera-v2 (migration 0284)`  
   - `blindspace-admob` (`7928c7cc`) cherry-pick edildi, 11 çakışma çözüldü, eski `0247_ad_watches.sql` yerine v2 tabanında `0284_ad_watches.sql` üretildi.
2. **`c446b437`** — `feat(admob,v2): add v2.shop_gems and v2.queue_speedup placements, gem ledger service, and migration 0285`  
   - `packages/rules/src/ads.ts`, `packages/rules/src/base2d/queueSpeedup.ts`, `packages/rules/src/gemStore.ts`
   - `apps/server/drizzle/0285_revenuecat_iap.sql` (`revenuecat_events`, `v2_gem_ledger_reason_ref_uniq`, negatif borç destekli `v2_gem_ledger_balance` CHECK)
   - `apps/server/src/services/v2/base.ts` (`ensureBaseInTx`), `apps/server/src/services/v2/gems.ts` (`creditAccountGems`, `reverseAccountGems`), `apps/server/src/services/ads/adPlacements.ts`
   - `apps/web/src/v2base/BuilderSheet.tsx` (`v2.queue_speedup` `<RewardedOffer />`), 6 dil `ads.ts` / `errors.ts`
3. **`e17e546a`** — `feat(store): add RevenueCat IAP backend and Web Elmas support for Polar & Shopier`  
   - `apps/server/src/env.ts` (`REVENUECAT_*`, `GEM_PACK_IDS` desteği), `deploy/docker-compose.prod.yml` (`REVENUECAT_ACCEPT_SANDBOX=false` sabit)
   - `apps/server/src/services/revenuecat.ts`, `apps/server/src/routes/revenuecat.ts` (`GET /api/store/config`, `POST /api/revenuecat/webhook`, `POST /api/store/revenuecat/sync`), `apps/server/src/app.ts`
   - `apps/server/src/services/polar.ts`, `polarSales.ts`, `shopierSales.ts` (tekrarlı consumable Elmas satışı + iade negatif borç)
4. **`c89163fe`** — `feat(web,android): open store on Android via RevenueCat, add Gems tab, TopBar entry, and Play IAP CSV tool`  
   - `@revenuecat/purchases-capacitor@15.3.1` (`apps/web/package.json`)
   - `apps/web/src/platform/runtime.ts` (`storeBilling`, `shopAvailable`), `apps/web/src/platform/billing.ts`
   - `apps/web/src/screens/GemShopContent.tsx`, `SkinsScreen.tsx` (Elmas sekmesi + `NativeSkinsScreen` + *Restore Purchases*)
   - Mağaza giriş kapıları: `CosmeticNavigation.tsx`, `SkinInventoryScreen.tsx`, `CosmeticCollection.tsx`, `MenuPanel.tsx` (Bağış yalnız `webCheckout` kaldı), `Identity.tsx`, `GalaxyView.tsx`, `TopBar.tsx` → `HudTop.tsx` → `GameShell.tsx` Elmas tıklama yönlendirmesi
   - `tools/play-iap-csv.ts` + `tools/play-iap-csv.test.ts` (55 Google Play SKU CSV üretici), 6 dil `skins.ts`
5. **`47c591de`** — `feat(android,meta): add Android Meta SDK bridge, privacy controls, and Capacitor plugin sync`  
   - `apps/web/android/app/src/main/java/space/asteraonline/app/meta/AsteraMetaPlugin.java`, `MetaRules.java`, `src/test/.../MetaRulesTest.java`, `MainActivity.java` kaydı
   - `apps/web/android/app/build.gradle` (`com.facebook.android:facebook-core:18.0.3`, placeholder & release doğrulama), `AndroidManifest.xml` (`AutoInitEnabled=false`, `AdvertiserIDCollectionEnabled=false`, `<queries>`), `cap update android` çıktısı (`capacitor.settings.gradle`, `app/capacitor.build.gradle`)
   - `apps/web/androidRelease.ts`, `apps/web/src/platform/meta.ts`, `ads.ts` (UMP → `syncFromConsent`), `useSession.ts` (`logRegistration`), `useBaseHud.ts` (KM1→KM2 `logTutorialComplete`), `StarterTutorialCoach.tsx` (`farewell` `logTutorialComplete`), `SkinsScreen.tsx` (`$fbAnonId` + `logInitiatedCheckout`), `MenuPanel.tsx` (Android Ayarlar GAID aç/kapa satırı)
   - `apps/web/public/privacy.html`, `apps/web/public/gizlilik-politikasi.html`, 6 dil `ads.ts`
6. **`538c611b`** — `fix(verify): resolve typecheck, eslint, and ui-audit inventory items for v2 monetization`  
   - `PRODUCT_CATEGORY.NON_SUBSCRIPTION` düzeltmesi, `vite-env.d.ts` `VITE_REVENUECAT_ANDROID_KEY`/`VITE_ASTERA_PLATFORM`, `ui-audit` envanterine `GemShopContent.tsx` + `rewarded-offer` kaydı, tüm TS/ESLint düzeltmeleri.
7. **`4375e7f9`** — `docs(monetization): record completed implementation, verification results, and launch runbook`  
   - Ana plana Bölüm 9 eklendi.

### Doğrulanmış Test & Derleme Durumu (2026-12-18)
- `pnpm -r typecheck`: **0 hata** (`rules`, `ui-audit`, `sim`, `server`, `web` 5/5 parça)
- ESLint: Bu dalın dokunduğu tüm dosyalarda **0 hata, 0 uyarı**
- Android Gradle (`./gradlew testDebugUnitTest`, JDK 21): **28/28 PASS** (`AdRulesTest` 4/4, `MetaRulesTest` 2/2, `SessionEngineTest` 12/12, `SessionHttpTest` 9/9, `ExampleUnitTest` 1/1)
- `pnpm --filter @astera/web build`: **PASS** (3.244 modül, 17.02s)
- `packages/rules`: **4.594 + 12 PASS**
- `apps/server` (ilgili 44 test dosyası: tüm `ads*`, `admob*`, `revenuecat`, `web-gem-sales`, `polar*`, `shopier*`, `v2-*`, `contract`, `env*`, `migrations*`, `web-import-boundary`, `stage-deployment`): **44/44 dosya, 464/464 test PASS**
- `apps/web` (ilgili 23 test dosyası: `i18n` 120/120 dahil tüm mağaza/reklam/mobil/meta/gizlilik/menü/hud testleri): **23/23 dosya, 425/425 test PASS**
- `tools/play-iap-csv.test.ts`: **1/1 PASS**
- Diff denetimi: 0 açık `any`, oyuncu metinleri/gizlilik HTML'lerinde 0 yasak ifade.

---

## 5. Neler Eksik / Kalan İşler?

### A. Soğuk Agent'ın (Kod / Release / Test Tarafında) Yapacağı İşler

1. **`feat/astera-v2` Üstüne Rebase / Merge (paralel v2 işi bitince):**
   - Sahip "`blindspace-astera-v2` bitti, birleştirelim" dediğinde:
     - `blindspace-v2-monetization` içinde `git rebase feat/astera-v2` (veya merge) yap.
     - **Göç numarası kontrolü (KRİTİK):** `feat/astera-v2` yeni göç (`0284_*` veya sonrası) eklediyse `apps/server/drizzle/0284_ad_watches.sql` ve `0285_revenuecat_iap.sql` (ve `meta/` snapshot'ları) yeniden numaralandırılmalı (`pnpm --filter @astera/server db:generate` ile taze üretip eski `0284`/`0285`'i sil).
     - `pnpm -r typecheck`, `pnpm --filter @astera/web build`, Android `./gradlew testDebugUnitTest` ve server/web monetizasyon testlerini tekrar koş.
2. **BİTTİ (2026-12-19, bkz. §0) — Web Shopier Elmas Görselleri (Sahip Web'de Shopier ile Elmas satmak isterse):**
   - Şu an `apps/server/src/env.ts` `SHOPIER_PRICES` içinde `gems-80`..`gems-14000` kabul ediyor, ancak `.env.production.example` içine henüz eklenmedi çünkü `apps/server/test/shopier-env.test.ts:82` `.env.production.example`'daki her ürün için `apps/web/public/assets/images/shopier/<item>.jpg` (1200px JPEG) varlığını zorunlu kılar.
   - Sahip 6 adet Elmas paketi JPEG'ini verdiğinde/ürettirdiğinde `apps/web/public/assets/images/shopier/gems-*.jpg` altına koyup `.env.production.example`'daki `SHOPIER_PRICES`'a ekle ve `shopier-env.test.ts` çalıştır.
3. **Stage Provası & Görsel Kontrol (`node tools/visual.mjs`):**
   - Stage sunucusuna göçleri (`0284`, `0285`) uygula; sahip konsol anahtarlarını girince stage APK / Internal Testing AAB ile şu 3 akışı gerçek Android cihazda doğrula:
     1. AdMob test reklamı → `GET /api/ads/admob/ssv` → `v2.shop_gems` (+3 Elmas) ve `v2.queue_speedup` (-30 dk veya 3 Elmas telafi).
     2. Play License Tester ile Elmas + Kozmetik alımı → `/api/store/revenuecat/sync` & `/api/revenuecat/webhook` → harcanmış Elmas iadesinde negatif borç.
     3. Meta Events Manager Test Events → `ActivateApp`, `fb_mobile_complete_registration`, `fb_mobile_tutorial_completion`, `fb_mobile_initiated_checkout` ve RevenueCat sunucusundan `Purchase`.
4. **Tek İmzalı Store AAB Üretimi:**
   - Sahip tüm prod gizli anahtarlarını verdiğinde temiz commit üzerinden:
     ```bash
     ASTERA_ADMOB_APP_ID="ca-app-pub-..." \
     VITE_REVENUECAT_ANDROID_KEY="goog_..." \
     ASTERA_META_APP_ID="..." \
     ASTERA_META_CLIENT_TOKEN="..." \
     pnpm --filter @astera/web android:release
     ```
     komutuyla tek imzalı AAB'yi üret (build script'i eksik/hatalı/sample anahtarları otomatik reddeder; bak: `apps/web/androidRelease.ts`).

---

### B. Sahibin (Owner) Harici Konsol / Mağaza / Sunucu Tarafında Yapması Gerekenler

Aşağıdaki adımlar kod dışı hesap/panel erişimi gerektirir; sahip bunları tamamladıkça anahtarları `.env` ve AAB build ortamına girer:

1. **Google Play Console (55 IAP Ürünü & İzinler):**
   - Repo kökünde CSV üret:
     ```bash
     cd /home/yildirim/Desktop/Coding/MyProjects/blindspace-v2-monetization
     pnpm exec tsx tools/play-iap-csv.ts > play-iap-55.csv
     ```
   - Play Console → *Monetize → Products → In-app products → Import* ile `play-iap-55.csv` dosyasını yükle ve 55 ürünü (6 Elmas paketi + 49 kozmetik) **Active** yap.
   - Google Cloud / Play Console'da RevenueCat için **Service Account JSON** oluştur (*View financial data*, *Manage orders and subscriptions* izinleriyle).
   - *Setup → License testing* altına kendi test Gmail hesabını ekle.
   - *App content → Data safety* ve *Ads* beyanlarını güncelle (Google Mobile Ads, RevenueCat, Meta SDK — `privacy.html` ve `gizlilik-politikasi.html` zaten güncellendi).
   - *App Integrity → App signing* ekranındaki **App signing key certificate SHA-1** değerini kopyala (Meta Key Hash için gerekli).

2. **RevenueCat Dashboard:**
   - Proje altında Android uygulaması (`space.asteraonline.app`) oluştur; Play Service Account JSON'ını yükle; 55 ürünü içe aktar.
   - **Public Android API Key** (`goog_...`) → Android AAB build için `VITE_REVENUECAT_ANDROID_KEY`.
   - **Secret API Key (v2)** (`sk_...`) → Sunucu `.env`: `REVENUECAT_SECRET_API_KEY`.
   - **Webhook** ekle:
     - URL: `https://asteraonline.space/api/revenuecat/webhook`
     - Authorization Header: `Bearer <en az 16 karakterlik güçlü rastgele sır>` → Sunucu `.env`: `REVENUECAT_WEBHOOK_SECRET`.
   - **Integrations → Meta Ads** bölümünü aç, Meta App ID + CAPI/App Events bağlantısını aktif et (böylece `Purchase` sunucudan tek kez Meta'ya gider).

3. **Google AdMob & Cloudflare:**
   - AdMob'da Android uygulaması (`ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY`) ve 1 adet **Rewarded Ad Unit** (`ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ`) oluştur.
   - Ad Unit ayarlarında **Server-side verification (SSV)** aç:
     - Callback URL: `https://asteraonline.space/api/ads/admob/ssv`
     - Doğrulama için **Cloudflare WAF**'ta `GET /api/ads/admob/ssv` yoluna bot-challenge / managed-challenge muafiyeti tanımla.
   - AdMob *Privacy & messaging* bölümünde **GDPR (UMP)** mesajını yayınla.
   - En az 32 karakterlik rastgele sır üret (`openssl rand -hex 24`) → `ADMOB_SSV_USER_SECRET`.

4. **Meta for Developers & Meta Ads Manager:**
   - Meta App Dashboard'da uygulamaya Android platformu ekle:
     - Package Name: `space.asteraonline.app`
     - Class Name: `space.asteraonline.app.debug.MainActivity`
     - Key Hashes: Play App Signing SHA-1'den üretilen Base64 Key Hash (`echo "<SHA1_HEX>" | xxd -r -p | openssl base64`).
   - *Settings → Basic* → **App ID** (`ASTERA_META_APP_ID`, 15–20 rakam) ve *Settings → Advanced* → **Client Token** (`ASTERA_META_CLIENT_TOKEN`).
   - Uygulamayı **Live** moda al; Ads Manager'da Android App Promotion kampanyasını `CompleteRegistration` / `Purchase` optimizasyonuyla kur.

5. **Web Elmas Satışı — Polar & Shopier (Opsiyonel / Kademeli):**
   - **Polar:** 6 Elmas paketi ürünü oluştur, ürün ID'lerini sunucu `.env`'deki `POLAR_COSMETIC_PRODUCTS` JSON haritasına `gems-80`..`gems-14000` anahtarlarıyla ekle.
   - **Shopier:** 6 Elmas paketi için 1200px JPEG görsellerini hazırla (Bölüm 5.A.2) ve TL fiyatlarını `SHOPIER_PRICES` env'ine ekle.

6. **Prod Sunucu `.env` Özeti & Sıralı Açılış:**
   - Önce prod DB yedeği al, göçleri (`0284`, `0285`) çalıştır.
   - Sunucu `.env` değişkenleri:
     - `REVENUECAT_ENABLED=true`
     - `REVENUECAT_WEBHOOK_SECRET=<16+ char>`
     - `REVENUECAT_SECRET_API_KEY=<sk_...>`
     - `REVENUECAT_ACCEPT_SANDBOX=false` *(prod compose'da zaten sabit)*
     - `ADMOB_REWARDED_AD_UNIT=ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ`
     - `ADMOB_SSV_USER_SECRET=<32+ char>`
     - `ADMOB_ENABLED=false` (ilk deployda) → AdMob SSV URL doğrulaması 200 dönünce `ADMOB_ENABLED=true`.
   - Ardından tek imzalı store AAB'yi Play Console'a yükle.

---

## 6. Soğuk Agent İçin Teknik Tuzaklar ve Bilinen Notlar

Bu noktaları bilmek saatlerce gereksiz hata ayıklamayı önler:

1. **Vitest worker & `/tmp` EDQUOT (-122) tuzağı:**
   - Tek worker koşarken `--maxWorkers=1` tek başına Tinypool `RangeError` verir; **her zaman** `--minWorkers=1 --maxWorkers=1` birlikte kullan.
   - Çok büyük paket testlerini (`apps/server` 626 dosya veya `apps/web` 1.228 dosya) varsayılan TTY spinner ile koşmak `/tmp` (`tmpfs`) yazma kotasına (`Unknown system error -122, write`) takılabiliyor. Her zaman `--reporter=basic` veya `--reporter=dot` kullan ve gerekirse testleri mantıklı gruplara böl.
   - Uzun ekonomi simülasyonlarını **asla** (`--include-long-tests`) kullanıcı açıkça istemeden koşma (`CLAUDE.md` §5).
2. **Android Gradle ortamı:**
   - JDK 21 yolu: `JAVA_HOME="$HOME/.local/share/astera/jdk-21"`
   - Android SDK yolu: `ANDROID_HOME="${ANDROID_HOME:-$HOME/.local/share/astera/android-sdk}"`
   - Gradle bellek/worker komutu:
     ```bash
     cd apps/web/android
     JAVA_HOME="$HOME/.local/share/astera/jdk-21" ANDROID_HOME="${ANDROID_HOME:-$HOME/.local/share/astera/android-sdk}" \
       nice -n 10 ./gradlew --no-daemon --no-parallel --max-workers=1 \
       '-Dorg.gradle.jvmargs=-Xmx1024m -XX:MaxMetaspaceSize=512m' testDebugUnitTest
     ```
   - `cap update android` çalıştırmak için `ASTERA_MOBILE_DEBUG=1` gerekir ve taze worktree'de `apps/web/android/app/src/main/assets` dizini yoksa önce `mkdir -p` yapılmalıdır (gitignored).
   - Tek bir `MainActivity.java` vardır ve yolu `apps/web/android/app/src/main/java/space/asteraonline/app/debug/MainActivity.java` şeklindedir (hem debug hem release build tarafından kullanılır).
3. **`ccf3c521` tabanında önceden var olan (bu daldan kaynaklanmayan) 3 bulgu:**
   - `apps/web/test/v2base-battle-view.test.ts` (kullanılmayan `readFileSync` lint hatası) ve `tools/economy-v2-audit.ts` (eski `TECHS` lint hatası).
   - `apps/web/test/v2base-siege-fx.test.ts` (`JET_FLICKER_RATE` 4 vs 15.5).
   - `packages/ui-audit/test/inventory.test.ts` (bizim eklediğimiz `GemShopContent.tsx` ve `rewarded-offer` kayıtlı; kalan 15+ eksiklik v2 paralel dalına ait).
   - Bunlara bu daldan dokunma; `feat/astera-v2` rebase'i sonrası tekrar kontrol et.
4. **Sunucu & Rules test notları:**
   - `v2_gem_ledger_balance` CHECK kısıtı `balance >= 0 OR delta > 0 OR reason IN ('IAP_REFUND', 'POLAR_REFUND', 'SHOPIER_REFUND')` şeklindedir — borçtaki oyuncunun +5 veya +80 Elmas kazanarak borcunu azaltabilmesi için `OR delta > 0` kasıtlıdır, sakın kaldırma!
   - `FixedClock.advance(n)` milisaniye değil **dakika** alır.
   - `apps/web/src/platform/billing.ts` içinde `Purchases.getProducts` mutlaka `PRODUCT_CATEGORY.NON_SUBSCRIPTION` kullanır (`PURCHASE_TYPE.INAPP` değil).
