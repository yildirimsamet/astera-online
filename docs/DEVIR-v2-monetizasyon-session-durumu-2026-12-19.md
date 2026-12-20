# Devir — v2 Monetizasyon & Meta Ads (session durumu, 2026-12-19)

**Yazıldığı an:** 2026-12-19 21:40 (TR)
**Konu:** Astera Online v2 için para kazanma altyapısı: Android'de Google Play satın alma (RevenueCat), web'de Polar/Shopier Elmas satışı, AdMob izle-kazan reklamları, Meta Ads kurulum bildirimi (Android App Promotion), CoC tarzı Elmas mağazası.

> Ayrıntılı kararlar (K-1…K-9), kimlikler, env listesi ve teknik tuzaklar için ana devir dosyası:
> [`DEVIR-v2-monetizasyon-ve-meta-ads-2026-12-18.md`](DEVIR-v2-monetizasyon-ve-meta-ads-2026-12-18.md) (§0 2026-12-19 itibarıyla günceldir).
> Bu dosya onu tekrar etmez; **session geçmişini, şu anki git durumunu ve sıradaki işleri** özetler.

---

## 1. Session'lar

Her ikisi de **Claude Code** session'ı. Kayıtlar: `~/.claude/projects/-home-yildirim-Desktop-Coding-MyProjects-blindspace/<id>.jsonl`.

| Session | Tarih | Ne ile ilgili | Sonuç |
|---|---|---|---|
| `96a43f57-8b94-4df2-b22f-6e6353d090d2` | 2026-12-18 | 2026-12-18 DEVIR dosyasından devam. Yapılanların review'u, Meta düzeltmeleri, sahiple birlikte konsol kurulumları (Play, RevenueCat, Polar), v20 AAB derleme ve Play'e taslak yükleme. | Play, taslak AAB'yi saymadığı için ürün açtırmadı (`request billing permission`). v20'yi iç teste yayınlamayı da reklam kimliği (AD_ID) beyanı engelledi. Burada kaldı. |
| `1f72737e-b3f4-4dd8-b1bf-8418c9221a40` | 2026-12-19 | `96a43f57`'nin devamı. Konsol kurulumlarının tamamlanması, Elmas mağazası, izle-kazan reklamları, review ve 9 düzeltme, v2 dalına merge. | Kod bitti ve `feat/astera-v2` dalına merge edildi (`de194528`). **Push yok.** Sahip tarafında konsol işleri ve stage provası bekliyor. |

### 96a43f57'de yapılanlar
- Review üç sorun buldu ve düzeltildi (`23c93c29`):
  - Meta otomatik olay kaydı satın almayı iki kez sayabiliyordu.
  - Meta SDK tam başlatılmıyordu.
  - Ödenmiş ama sunucuya eşitlenememiş alımda ekran "ödeme başarısız" diyordu.
- Sahibin isteğiyle CoC tarzı "Önemli bilgi" penceresi eklendi. Kabul edilince sırayla UMP ve Meta SDK başlar; GAID (reklam kimliği) yalnız izin varsa açılır.
- CoC Türkiye Elmas fiyatları, Polar € Elmas ürünleri ve Play ürün eşitleme aracı eklendi (`767b1fcf`).
- Play servis hesabı kuruldu: `~/.config/astera/play-service-account.json`.
- RevenueCat ve Polar MCP'leri yetkilendirildi.
- v20 (1.0.19) AAB derlendi ve Play'e taslak olarak yüklendi.

### 1f72737e'de yapılanlar
- **Play:**
  - Reklam kimliği beyanı yapıldı ("Evet": Analiz + Reklam/pazarlama).
  - v20 iç teste yayınlandı ve 52 tek seferlik ürün açıldı.
  - Lisans testine `samety35@gmail.com` eklendi.
  - RTDN (anlık geliştirici bildirimleri) açıldı: Pub/Sub konusu `Play-Store-Notifications`, RevenueCat abone.
- **RevenueCat:**
  - 52 ürün tanımlandı.
  - Webhook `https://asteraonline.space/api/revenuecat/webhook` adresine bağlandı. Şu an **kapalı**; v2 sunucusu canlıya çıkınca açılacak.
  - `sk_` gizli anahtarı kaydedildi.
- **AdMob:**
  - App ID `ca-app-pub-2743431608715099~4210667075`.
  - Ödüllü birim `ca-app-pub-2743431608715099/6599573995`.
  - SSV gizli anahtarı üretildi.
  - `app-ads.txt` master'dan canlıya çıktı: web+OTA `19247b95`, sunucu `9f0ab501`'de kaldı. Google'ın dosyayı taraması bekleniyor.
- **Mağaza:**
  - Akrep, Balina ve Vatoz gemi görünümleri satıştan kaldırıldı; sahip olanlarda kalıyor. Yalnız Red Dragon satışta (`c581e3d5`). Polar'da da arşivlendi.
  - CoC tarzı Elmas rafı eklendi: 6 boyalı paket, `ShopTile`. HUD'daki Elmas sayacı mağazayı doğrudan Elmas sekmesinde açıyor. Shopier için Elmas JPEG'leri ve TL fiyatları hazır (`78901855`).
  - Elmas kasası görseli yenilendi (`bf62f9bd`).
- **İzle-kazan reklamları** (`eb6ef079`; ayrıntısı ana DEVIR K-1'de):

  | Yer | Ödül | Günlük hak |
  |---|---|---|
  | Hızlandırma | −30 dk | 5 |
  | Bedava Elmas | +5 Elmas | 3 |
  | Toplayıcı takviyesi | 1 saatlik üretim | 2 |
  | Toparlanma bonusu | ganimete +%25 | 3 |

  Hepsi tek, küçük bir `AdButton` düğmesiyle sunuluyor.
- **Review:** Code-review 9 hata buldu, hepsi TDD ile düzeltildi (`235796c6`):
  - İade/geri alma yalnız gerçekten teslim edilmiş Elmas'ı düşüyor.
  - RevenueCat eşitlemesi ile webhook çift Elmas vermiyor.
  - Onay bekleyen Play ödemesi "başarısız" değil, "onay bekliyor" diye gösteriliyor.
  - v1 sunucu Elmas satmıyor; mağazadan gelen alımı 503 ile reddediyor, mağaza sonra tekrar deniyor.
  - Eklentisi olmayan eski APK'larda mağaza ve "Önemli bilgi" penceresi açılmıyor.
  - Takılı kalan reklam izlemelerini saatlik bir tarama kapatıyor.
- Eski büyük `RewardedOffer` kartı silindi (`1f054887`).
- **Merge:**
  - `blindspace-astera-v2`'de bekleyen iş tek commit oldu: `5c6561e0`, 197 dosya.
  - Ardından `feat/v2-monetization-meta` bu dala merge edildi (`de194528`). 5 çakışma çözüldü.
  - Tip kontrolü (web/server/rules) temiz. İlgili 6 web test dosyası 99/99 geçti.

---

## 2. Branch / worktree / commit haritası

| Worktree | Dal | HEAD | Durum |
|---|---|---|---|
| `blindspace-astera-v2` | `feat/astera-v2` | `de194528` | **Entegrasyon dalı; buradan devam.** Upstream tanımlı değil, push yok. |
| `blindspace-v2-monetization` | `feat/v2-monetization-meta` | `1f054887` | Temiz, tamamen merge edildi. Artık arşiv sayılır; sahip onayı olmadan silme. |
| `blindspace-admob` | `feat/admob-rewarded` | `7928c7cc` | Eski snapshot, v2'ye port edildi. Arşiv. |
| `blindspace` (ana) | `master` | `1fcab49d` | Canlı v1. `app-ads.txt` buradan yayınlandı (`19247b95`). Başka session'ların commit'lenmemiş işi var; dokunma. |

**`feat/astera-v2` üzerinde, taban `ccf3c521` (2026-12-16) sonrası commitler (eskiden yeniye):**

```
4fc94877 feat(admob): port rewarded ads infrastructure to astera-v2 (migration 0284)
c446b437 feat(admob,v2): v2.shop_gems + v2.queue_speedup, gem ledger, migration 0285
e17e546a feat(store): RevenueCat IAP backend + Web Elmas (Polar & Shopier)
c89163fe feat(web,android): store via RevenueCat, Gems tab, TopBar entry, Play IAP CSV tool
47c591de feat(android,meta): Android Meta SDK bridge, privacy controls
538c611b fix(verify): typecheck, eslint, ui-audit
4375e7f9 docs(monetization): implementation, verification, launch runbook
79e8d5cd docs(handoff): cold-agent handoff document
23c93c29 feat(android,meta): Important notice → Meta with ad ID; no SDK purchase logging; paid-but-unsynced msg
767b1fcf feat(store): CoC Turkey gem prices, Polar euro gem packs, Play product sync tool
c581e3d5 feat(store): retire Scorpion/Whale/Stingray; only Dragon on sale
5bdd9334 docs(monetization): webhook and SSV URLs use the apex host
78901855 feat(store): CoC-style gem shelf, HUD gem counter opens it, Shopier gem packs
bf62f9bd fix(store): gem vault image
eb6ef079 feat(ads,v2): watch-to-earn — collector boost, comeback bonus, AdButton
235796c6 fix(monetization): nine review findings
1f054887 refactor(web): one ad control — old RewardedOffer card gone
5c6561e0 chore(v2): work before the ad integration (battle AI, clarity, optimisation, ships, capsule)
de194528 Merge feat/v2-monetization-meta into feat/astera-v2
```

**Göçler (migrations):** `0284_ad_watches.sql` ve `0285_revenuecat_iap.sql`, `0283_v2_probe_layouts` sonrasına çakışmadan oturuyor. Numara tekrarı yok.

---

## 3. Bekleyenler

### A. Sahipte (konsol işleri, kod dışı)
1. **Meta for Developers:**
   - Android platformunu ekle:
     - Paket: `space.asteraonline.app`
     - Sınıf: `space.asteraonline.app.debug.MainActivity`
     - Key hash: `NtrpJ0Qq5oaOs46OcHeXWu6c0Bk=`
   - **App ID** ve **Client Token**'ı ver.
   - "Uygulama içi olayları otomatik kaydet" seçeneğini kapat.
   - Bu adım hiç yapılmadı ve AAB derlemesini engelliyor.
2. **RevenueCat → Integrations → Meta Ads:** Meta App ID ile bağla. `Purchase` olayını Meta'ya yalnız sunucu yollar (K-7).
3. **AdMob UMP:** AB onay mesajını oluştur ve yayınla. Dilleri: TR, EN, DE, FR, ES, JA. Gizlilik adresi: `https://asteraonline.space/privacy.html`. Yapıldığına dair onay yok.
4. **AdMob `app-ads.txt` / uygulama onayı:** **TAMAMLANDI (2026-12-20, sahip bildirimi).** AdMob onayladı.
5. **Play → Uygulama içeriği:** "Reklam içerir: Evet" beyanını ve **Veri güvenliği** formunu doldur. Formda cihaz kimliğinin Meta ve Google'a reklam ve analiz amacıyla gönderildiği yazmalı.
6. **Elmas mağazası tasarımı:** Genel onay bekleniyor. Yalnız kasa görseli değiştirildi.

### B. Agent'ta (kod, test, yayın)
1. **Merge sonrası kod denetimi & testler (2026-12-20 TAMAMLANDI):**
   - Denetimde bulunan 3 gerçek hata TDD ile kapatıldı:
     - v2 worker'a `'ad_settle'` (`V2_EVENT_KINDS`) ve saatlik `pruneAdWatches` / `sweepAdWatches` bakım adımı eklendi (`apps/server/src/worker/engineMode.ts`, `loop.ts`).
     - `ComebackOffer.tsx` `useAdSlot` ile bağlandı: reklam kapalı veya günlük hak bitikse düğmesiz teklif kutusu görünmüyor.
     - `revenuecat.ts` Elmas iadesi yalnız teslim edilmiş `IAP_REVENUECAT` işlemlerini geri alıyor; önce gelen `CANCELLATION` geç gelen satın almayı (Elmas + kozmetik) engelliyor ve v1'de v2 üssü açmıyor.
   - Doğrulama: `pnpm -r typecheck` (5/5, 0 hata), ESLint (değişen dosyalarda 0 hata), Android `./gradlew testDebugUnitTest` (`BUILD SUCCESSFUL`), `@astera/web` + `@astera/server` derlemeleri, `tools/play-iap-*` (5/5), `apps/server` 55 dosya (600/600 yeşil), `apps/web` 65 dosya (733/733 yeşil), `packages/rules` 330/331 (1 ilgisiz v1 `power-range.test.ts` property testi).
   - Bilinen, bu işle ilgisiz v2 kırmızılar (önceki not): `v2base-pipeline-model`, `v2base-building-models`, `v2base-ship-look`, `v2base-siege-fx`, `v2base-info-sheets`, `game-ui/type-scale`, `v2/tokens`, `live-update-gate`.
2. **Tek imzalı store AAB:** Meta anahtarları gelince derlenir:
   - Komut: `pnpm --filter @astera/web android:release`
   - Gerekli değerler: `ASTERA_ADMOB_APP_ID`, `VITE_REVENUECAT_ANDROID_KEY`, `ASTERA_META_APP_ID`, `ASTERA_META_CLIENT_TOKEN`.
   - v20 kodu sırası: `ASTERA_ANDROID_VERSION_CODE` şu an 20 kullanıldı; bir sonraki 21 olmalı.
3. **Stage provası** (telefon ve lisans test hesabıyla):
   - Elmas ve kozmetik satın alma; `sync` ile webhook'un ikisinin de çalışması.
   - İade ve negatif Elmas borcu.
   - Ödüllü reklam ve SSV doğrulaması.
   - Meta Test Events: `ActivateApp`, kayıt, eğitim, checkout ve sunucudan `Purchase`.
   - `sk_` anahtarı ilk kez burada denenecek.
4. **v2 yayın günü:**
   - Prod DB yedeği, ardından `0284` ve `0285` göçleri.
   - Canlı `.env`: `REVENUECAT_*`, `ADMOB_*`, `SHOPIER_PRICES` (Elmas), `POLAR_COSMETIC_PRODUCTS` (Elmas).
   - RevenueCat webhook'unu aç.
   - AdMob birimine SSV adresini gir (`https://asteraonline.space/api/ads/admob/ssv`) ve Cloudflare'de bu yola challenge muafiyeti tanımla.
   - Önce `ADMOB_ENABLED=false`; SSV doğrulaması geçince `true`.
5. **Push:** `feat/astera-v2` için upstream yok. Sahip isteyince push edilir.

### C. Temizlik
- ~~`blindspace-astera-v2` içinde commit'lenmemiş 27 adet `zz-*` deneme betiği ve `__pycache__` var.~~ **TAMAMLANDI (2026-12-20):** 24 `zz-*` dosyası (`zz-shot-token.ts` dahil) ve 4 `__pycache__` klasörü silindi.
- ~~`/tmp/claude-1000/...` altında kalan iki worktree `prunable`~~ **TAMAMLANDI (2026-12-20):** `git worktree prune` yapıldı.
- `blindspace-v2-monetization` ve `blindspace-admob` worktree'leri işini bitirdi. Sahip onayıyla kaldırılabilirler.
- Play API betikleri (`play-upload-draft.mjs`, `play-promote.mjs` vb.) yalnız `/tmp/claude-1000/s/380788001329/scratchpad/` altında. PC reset'inde kaybolurlar; gerekirse `tools/` altına alınmalı.

---

## 4. Gizli dosyalar (`~/.config/astera/`, izin 600; sohbete veya commit'e girmez)
- `play-service-account.json`: Play API ve Pub/Sub Admin.
- `revenuecat-webhook.secret`: `REVENUECAT_WEBHOOK_SECRET`.
- `revenuecat-secret.key`: `REVENUECAT_SECRET_API_KEY` (`sk_`). Henüz gerçek bir çağrıyla denenmedi.
- `admob-ssv-user.secret`: `ADMOB_SSV_USER_SECRET`.

## 5. Önce okunacaklar
- `CLAUDE.md` ve `apps/web/CLAUDE.md`: TDD zorunlu, UI kit zorunlu, ekranlar 350 px'te kontrol edilir, ağır işler `tools/heavy.mjs` ile koşar.
- Ana DEVIR dosyası (2026-12-18), özellikle §0, §3 (K kararları) ve §6 (tuzaklar).
- `docs/v2-canli-monetizasyon-ve-meta-ads-plani-2026-12-18.md` ve `docs/rewarded-ads.md`.
