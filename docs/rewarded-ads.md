# Ödüllü reklam (izle → kazan) — AdMob

Bu belge reklam altyapısının kurallarını ve yeni bir "izle → kazan" eklemenin sözleşmesini tutar.
Mekanik için kesin kaynak kod ve testlerdir: `packages/rules/src/ads.ts`, `apps/server/src/services/ads/`,
`apps/web/src/ui/AdButton.tsx`.

## Owner kararları (2026-11-10)

| Konu | Karar |
|---|---|
| Hesap tavanı | 3 reklam / saat, 10 reklam / gün, iki reklam arası en az 30 sn |
| Pencere | Kayan 60 dk ve 24 saat. Takvim günü sıfırlaması yok |
| İlk sürüm | Yalnız altyapı. Gerçek ödül yok. `test.signal` yalnız dev/stage'de açılır |
| Platform | Yalnız Android uygulaması. Webde görünmez. İleride webde "Android'de izle" daveti gelebilir; `GET /api/ads` platformdan bağımsızdır |
| Reklam türü | Yalnız ödüllü (rewarded). Geçiş (interstitial) ve banner yok |

## Akış

1. İstemci `GET /api/ads` ile hakları okur: hesap (`hourLeft`, `dayLeft`) ve ödül başına (`available`, `reason`, `retryAt`).
2. Oyuncu "Reklam izle"yi basılı tutar → `POST /api/ads/tickets` bilet açar. Bilet hak tüketmez.
3. Uygulama reklamı bilet kimliği (`custom_data`) ve opak kullanıcı kimliğiyle (`HMAC(secret, accountId)`) gösterir.
4. Google, imzalı SSV çağrısını `GET /api/ads/admob/ssv` adresine yapar. **Yalnız bu çağrı ödül verir.**
   Telefonun "izledi" demesi yalnız ekranın beklemesini sağlar.
5. Sunucu tek işlemde: tekrarlanan `transaction_id` tek satıra düşer, bilet kilitlenir, haklar yeniden sayılır
   (30 sn aralığı bu aşamada uygulanmaz), bilet VERIFIED veya VOID olur. Ardından ödül işleyicisi çalışır → GRANTED.
   Geçici bir engelde bilet VERIFIED kalır; `ad_settle` olayı 15 dakikada bir yeniden dener, 7 gün sonra UNDELIVERABLE ile kapanır.
6. `private:ad` akış olayı ve bilet yoklaması (2 sn, en fazla 60 sn) sonucu ekrana getirir.

Haklar biriktirilmez, sayılır: `ad_watches.verified_at` satırlarından saf `adAllowance` ile hesaplanır.
SSV, biletin verilişinden sonraki 60 dk içinde gelirse kabul edilir; izlenmiş reklam yanmaz.

## Oyuncu reklamı nerede görür (owner, 2026-12-31)

Fark edilir ama itmez: bir düğme ve bir raf. Kendiliğinden açılan pencere, yanıp sönen işaret veya kırmızı sayı yoktur.

- **HUD düğmesi** (`ui/WatchChip.tsx`): sağ üstteki düğmeler arasında, üs ekranında ve galakside. Turkuaz sayı şimdi izlenebilecek ödül sayısıdır; Ödüller'i reklam rafında açar. Günün hakkı bitince, KM 2'den önce ve eğitimde görünmez.
- **Ödüller › Bugün rafı** (`screens/WatchShelf.tsx`): Elmas, 1 saatlik üretim, en yakın bitecek işten 30 dk. Ne kazanılacağı ve kalan hak karttadır; bekleme sırasında kart yerinde kalır ve süresini söyler. Depolar doluysa üretim, hızlanacak iş yoksa 30 dk kartı çizilmez.
- Hangi tekliflerin açık olduğunu tek yer bilir: `ui/watchOffers.ts`. Bağlam içindeki düğmeler (inşaat, depo, akın sonu) ve mağazanın karesi yerindedir.

## Yeni bir izle → kazan eklemek

1. `packages/rules/src/ads.ts`: `AD_PLACEMENT_IDS` ve `AD_PLACEMENTS` satırı (`perDay`, `cooldownMs`, `testOnly: false`). Kural testi.
2. `apps/server/src/services/ads/adPlacements.ts`: işleyici.
   - `context`: Zod şeması (`.strict()`); hedefi tanımlar.
   - `precondition`: bilet açılırken ret kodu veya `null`.
   - `grant`: **total** olmalı. `granted` (verilen şey `outcome`'a yazılır), `void` (neden) veya `retry` (geçici engel) döner. Hedef kaybolduysa sessizce düşmez.
3. Ekran: kitin küçük `<AdButton placement=… reward=… context=… onGranted=… />` düğmesi (tek reklam kontrolü; eski büyük kart 2026-12-19'da silindi). Ödül reklamdan önce yazılır.
   `onGranted` ödülün dünyadaki karşılığını gösterir.
4. Yansımalar: servis testi, 6 dil metni (`locales/*/ads.ts`, yeni ret kodları `errors.ts`), Wiki/yardım. Bot ifadesi yasak.

## Ortam

| Değişken | Not |
|---|---|
| `ADMOB_ENABLED` | Ana şalter. Kapalıyken `GET /api/ads` `enabled:false` döner, uygulama hiçbir şey çizmez |
| `ADMOB_REWARDED_AD_UNIT` | `ca-app-pub-…/…`. Uygulamaya sunucu verir; birim uygulama güncellemesi olmadan değişir |
| `ADMOB_SSV_USER_SECRET` | En az 32 karakter. Google hesap kimliğini görmez |
| `ADS_TEST_PLACEMENT` | Yalnız stage/dev. Prod compose `false`'a sabitler |
| `ASTERA_ADMOB_APP_ID` | Store AAB derlemesinde zorunlu (`ca-app-pub-…~…`). Debug/local/staging Google'ın test App ID'sini kullanır |

Uygulama SDK'yı açılışta başlatmaz; ilk teklif kullanıldığında Google izin formu (UMP) ve SDK başlar.

## Canlı kimlikler (2026-11-11)

| Ne | Değer | Nereye |
|---|---|---|
| App ID | `ca-app-pub-2743431608715099~4210667075` | Store AAB derlemesinde `ASTERA_ADMOB_APP_ID` |
| Rewarded birim ("Astera Online Ödüllü") | `ca-app-pub-2743431608715099/6599573995` | Prod `.env` → `ADMOB_REWARDED_AD_UNIT` |
| Yayıncı | `pub-2743431608715099` | `app-ads.txt` (eşleşiyor) |

## Konsol işleri (kod dışı, owner)

- AdMob: uygulama (App ID) ve bir rewarded reklam birimi. "İş ortağı teklifli sistemi" kutusu boş kalır; AdMob'da sıklık sınırı
  konmaz (tavanı sunucu sayar). Birimin SSV URL'si `https://asteraonline.space/api/ads/admob/ssv`.
  Google URL'yi kaydetmeden önce imzalı bir deneme çağrısıyla doğrular, bu yüzden SSV sunucu yayına çıktıktan sonra eklenir
  (birim → Gelişmiş ayarlar → Sunucu tarafı doğrulama → "Set up and verify callback URL"). Deneme çağrısı bilet taşımaz;
  sunucu imzası doğru olan her çağrıya 200 döner. Stage için ayrı birim ve stage URL'si.
- AdMob → Gizlilik ve mesajlar: AEA/UK için GDPR mesajı (UMP formu buradan gelir).
- Cloudflare: SSV yolu bot/WAF engelinden muaf. Stage parola kapısında da muaf.
- `apps/web/public/app-ads.txt` AdSense ile aynı yayıncı kimliğini taşır; AdMob hesabının yayıncı kimliği farklıysa güncellenir.
  Play listesindeki geliştirici sitesi `asteraonline.space` olmalıdır.
- Play Console: SDK'lı ilk AAB ile "Reklam içerir" ve Data safety'de Reklam Kimliği beyanı.
