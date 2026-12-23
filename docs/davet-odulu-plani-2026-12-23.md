# Arkadaşını davet et, elmas kazan — ayrıntılı plan

## 0. Bağlam sıkışırsa buradan devam et
- **Bu dosya tek kaynaktır.** Her adıma başlarken ve her sıkışmadan sonra önce §0, §1 ve §9 okunur. Bulgu ve karar çıktığı anda §9'a yazılır, adım bitince kutusu işaretlenir.
- Owner 2026-12-23'te "başla" dedi. Defter artık bu dosyadır (`docs/davet-odulu-plani-2026-12-23.md`).
- **Kodun yeri:** worktree `~/Desktop/Coding/MyProjects/blindspace-invite`, dal `feat/v2-invite` (taban `a8041ba3`). `blindspace-astera-v2` ve `blindspace-state-sync` başka oturumların, orada çalışılmaz.
- **Beklenen commit yok:** hepsi indi. Davet yayınından önce origin/master yeniden birleştirilir.
- Yayın yalnız sen o anda söyleyince yapılır.

## 1. Kilitlenen kararlar (owner, 2026-12-23)
- Davet eden: 1. arkadaş 100, 2. arkadaş 150, 3. arkadaş 250 elmas + skin. En fazla 3 arkadaş, toplam 500 elmas, ömür boyu bir kez.
- Arkadaş: maili onaylı ve Komuta Merkezi 3 olunca 100 elmas. Davet edenin 3 hakkı dolsa da arkadaş kendi ödülünü alır.
- Skin yeni üretilir, mağazada satılmaz.
- Oyundaki yazı geneldir; kontrolün nasıl çalıştığını ele vermez.
- Bana bırakılanlar: aynı IP reddedilmez, incelemeye düşer ve arkadaş 3 farklı gün oynayınca onaylanır. İlk mail bağlamada bu cihazın oturumu açık kalır.
- Skin türü önerim: "Elçi" gezegen halkası. 2–3 görünümden sen seçersin.

## 2. Nasıl çalışır

**Davetin durumları** (`EN-01`, tek alan): `PENDING` → `READY` → `CLAIMED`; yan yollar `REVIEW` ve `REJECTED`.
- `PENDING`: iki adımdan biri eksik. Oyuncu yalnız adımları görür.
- Karar **ancak iki adım da bitince** verilir. Böylece hile yapan, neyin takıldığını o anda anlayamaz.
- `REVIEW`: aynı IP. 3 farklı oyun günü dolunca `READY` olur. Günler kodun bağlandığı andan sayılır; yavaş ilerleyen gerçek arkadaş hiç beklemeyebilir.
- `REJECTED`: aynı cihaz, aynı posta kutusu, geçici mail veya banlı hesap. İki taraf da ödül almaz.
- Karar bir kez yazılır; `READY` geri alınmaz. Neden veritabanında `verdict_reason` alanında durur, API'ye çıkmaz.

**Hesaplama:** Adımlar mevcut veriden okunur (`accounts.email_verified_at`, `v2_bases.km >= 3`). Bina ve savaş koduna kanca eklenmez. Durum, panel açılınca ve ödül alınırken satır kilidi altında güncellenir.

**Veritabanı (migration 0288):**
- `referral_codes`: `account_id` (birincil), `code` (benzersiz, 8 karakter, karışan 0/O/1/I/L yok).
- `referrals`: davet eden, davetli (hesap silinirse boşalır), durum, neden, `mail_key`, oyun günü sayısı, son gün, basamak, iki tarafın alma zamanı. Benzersizler: davetli, `mail_key`, (davet eden + basamak).
- `account_traces`: hesap, tür (`ip` / `device`), HMAC özeti, son görülme. 90 günden eskiyi worker'daki mevcut temizlik turu siler.

**Sunucu:** yeni `services/v2/referrals.ts` ve `routes/v2/referrals.ts`; yalnız v2 motorunda ve `REFERRALS_ENABLED=true` iken.
- `GET /api/v2/referrals`: kodum, basamaklar, arkadaşlarım, varsa kendi davetim.
- `POST /api/v2/referrals/code`: kodu ilk istekte üretir; cihaz izini alır.
- `POST /api/v2/referrals/accept`: kodu bağlar. Kayıt isteğinin içine konmaz; kayıttan hemen sonra ayrı çağrıdır. Web, yeni uygulama ve eski uygulama aynı yolu kullanır.
- `POST /api/v2/referrals/claim`: davet edenin veya arkadaşın ödülü.
- `GET /api/v2/referrals/from/:code`: girişsiz, yalnız davet edenin görünen adı; IP başına sınırlı.
- Cihaz ve IP izi, oyun açılışında `GET /api/v2/referrals` ile her hesaptan alınır; var olan iz günde en çok bir kez yenilenir. `markSeen` yalnız davetlinin oynadığı günü sayar.

**Ödül yazımı** (`EN-03`, `EN-09`): `creditAccountGems`, yeni nedenler `REFERRAL` ve `REFERRAL_FRIEND`. Defter anahtarı `referral:<hesap>:<basamak>` olduğu için aynı basamak iki kez ödenemez. Halka `cosmetic_entitlements`'a aynı işlemde yazılır; halka yuvası boşsa takılır (hoş geldin haftasının mevcut fonksiyonu genelleştirilir).

**Mail onayında oturum:**
- İstemci onay isteğine `keepSession: true` ekler. Eklemeyen eski istemci bugünkü gibi çıkışa gider; yoksa eski ekran yeni cevabı okuyamaz.
- Web: cevap yeni oturum çerezini ve access token'ı taşır. Uygulama: yalnız bu cihazın `native_sessions` satırı yeni sürüme taşınır, ardından normal yenileme yapılır; Java değişmez, OTA yeter.
- Mail değiştirme ve parola sıfırlama her oturumu kapatmaya devam eder.

**Davetin yakalanması** (`apps/web/src/lib/invite.ts`):
- `/i/KOD` açılınca kod saklanır, adres `/` olur. Kod 30 gün durur; bağlanınca veya kesin ret gelince silinir. Ağ hatasında sonraki açılışta yeniden denenir.
- nginx bugün bilinmeyen adrese 404 verir; `/i/` için ayrı kural ve arama motoruna kapatma başlığı gerekir.
- Android telefonda karşılama iki yol sunar: Play'den indir (link kodu taşır) ve tarayıcıda oyna.
- Android: küçük `AsteraInvite` eklentisi Install Referrer'ı bir kez okur; App Links için manifest filtresi ve `/.well-known/assetlinks.json`; paylaşma için `@capacitor/share`.

## 3. Oyuncunun yaşadığı
- **Arkadaşlar sekmesi** (Ödüller içinde, `GameTabs`): üstte 100 / 150 / 250 + halka basamakları; halkanın canlı görünümü. Altında tek ana düğme "Davet gönder" ve kopyalanabilir kod. Sonra arkadaş satırları: ad, mail adımı, Komuta Merkezi adımı, "Al".
- **Arkadaş kartı:** üssünde "X'in davetiyle geldin", iki adım, 100 elmas. Mail adımı doğrudan mail ekranını açar.
- **Kayıt ekranı:** link ile gelene "X seni çağırdı" satırı; gelmeyene kapalı duran "Davet kodun var mı?".
- **Ödül anı:** mevcut `GemDelivery` gösterisi, elmaslar sayaca uçar; 3. basamakta ardından halka gezegenin çevresinde açılır (`UI-06`, `UI-07`, `UI-08`). Bu an için 3 satırlık VFX briefi yazılır; parlama ve hale yok.
- **Rozet:** alınabilir davet ödülü ayrı sayılır; hediye düğmesinin toplamına ve Arkadaşlar sekmesine eklenir, Hedefler sekmesine karışmaz.
- **Genel yazılar:** "Davet inceleniyor." · "Bu davet kabul edilmedi. Başka bir arkadaşını davet edebilirsin." · silinen arkadaş: "Ayrılan komutan". 6 dil, `docs/ux-writing.md` kuralları.

## 4. Nelere dikkat edeceğiz
- **Neden sızmasın:** API cevabı, hata kodu, cevap süresi ve istemci paketi "ip", "device" gibi bir neden taşımaz. Paketteki alan adı da nötr olur.
- **Eski uygulama + yeni OTA:** OTA paketi eski AAB'lerde de çalışır. Yeni eklentiler `isPluginAvailable` ile sorulur; yoksa kopyala ve elle kod yolu kalır. Kontrolsüz çağrı eski sürümü bozar.
- **Yeni halkayı tanımayan istemci:** Eski paketler bilinmeyen skin kimliğini reddedebilir. Mevcut `x-astera-cosmetics` süzgeci ve dünya verisi bu kimlikle sınanır.
- **Halka satışa sızmasın:** Polar, Shopier, Play ürün listeleri ve fiyat sayfaları değişmemeli.
- **Kilit sırası:** önce üs, sonra davet satırı. İki üs aynı işlemde kilitlenmez; aksi savaş koduyla kilitlenme (deadlock) yaratabilir.
- **Yalnız sunucu karar verir** (`EN-21`): istemciden kod, davet kimliği ve cihaz izi gelir; elmas miktarı veya durum gelmez.
- **Posta anahtarı yalnız davet içindir:** Gmail noktası ve `+etiket` sadeleştirmesi giriş mailini değiştirmez.
- **Cihaz izi** rastgele üretilen bir değerdir, çıkış yapınca silinmez. Çerez sayfası saklanan her kaydı listeler; davet kodu ve cihaz izi oraya eklenir.
- **Kapatma:** `REFERRALS_ENABLED=false` sekmeyi gizler, bağlama ve almayı durdurur; satırlar kalır, açılınca devam eder. Değişken `docker-compose.prod.yml`'a da girmeli; girmezse canlıda sessizce kapalı kalır.
- **Botlar:** Arayüzde bot olduğunu belli edecek hiçbir şey çıkmaz; bot hesabına kod üretilmez.
- **Hesap silme:** kod ve izler silinir; `mail_key` özeti kalır, yoksa sil-yeniden aç yolu açılır. Hesap silme sayfasına yazılır.
- **Gizlilik metni:** gizlilik, KVKK ve koşullara (TR + EN) genel cümle: "Kötüye kullanımı önlemek için IP ve cihaz bilgisi işlenir; bazı davetler kabul edilmeyebilir." Kural ve eşik yazılmaz (`ML-05`).
- **Play politikası:** ödül kuruluma değil ilerlemeye bağlı. Güncel metin AAB'den önce okunur; mağaza yazısında "indir, kazan" denmez.
- **Bilinen sınır:** farklı telefon, farklı ağ ve gerçek mail kullanan kişi geçer. Kayıp hesap başına 500 elmasla sınırlı.

## 5. Neleri test edeceğiz
Her madde kodlamadan önce teste dönüşür: önce FAIL, sonra PASS.

**Kurallar (`packages/rules`)**
- Basamaklar 100/150/250, toplam 500, halka yalnız 3.'de, 4. basamak yok; arkadaş ödülü 100.
- Halka katalogda var; hiçbir mağaza listesinde yok.
- Posta sadeleştirme: Gmail noktası, `+etiket`, `googlemail`, büyük harf; diğer sağlayıcıda nokta korunur.

**Sunucu: mutlu yol**
- Kod üret → bağla → mail → Komuta 3 → iki taraf da alır; bakiye, defter ve halka doğru.
- Adım sırası ters olsa da sonuç aynı. 4. arkadaş kendi 100'ünü alır, davet eden bir şey almaz.

**Sunucu: abuse**
- Kendi kodu, karşılıklı davet, davet edenden eski hesap, 48 saati geçmiş hesap, ikinci kod: hepsi reddedilir.
- Aynı cihaz, aynı posta kutusu, geçici mail, banlı hesap: iki taraf da ödül almaz.
- Aynı IP (davet edenle ve diğer davetliyle; IPv6 aynı ağ dahil): 1. ve 2. günde inceleme, 3. günde alınabilir. Aynı günde 10 giriş tek gün sayılır.
- Hesap silip aynı maille yeniden gelmek sayılmaz.
- Cevaplarda neden, IP ve cihaz alanı yok; `REVIEW` ve `REJECTED` cevap şeması sabit.
- Bağlama ve kod sorgulama hız sınırına takılır; bozuk kod ve fazla alan Zod'da reddedilir.

**Sunucu: eşzamanlılık ve hata**
- Aynı "Al" 10 kez aynı anda: bir ödeme. İki arkadaş aynı anda: 100 ve 150, ikisi de 100 değil.
- İşlem ortasında hata: elmas da halka da yazılmaz. Üs saldırı altındayken alma, satın alınan elmasla aynı davranır.
- Kapatma anahtarı kapalıyken uçlar kapalı; v1 motorunda hiç kayıtlı değil.
- 90 günlük temizlik; hesap silme testleri; dolu veritabanında migration.

**Oturum**
- Mail bağlayınca bu cihaz açık, ikinci cihaz kapalı: web ve native ayrı ayrı. Eski istemci (`keepSession` yok) eski cevabı alır. Mail değiştirme ve parola sıfırlama herkesi kapatır.

**Web**
- `/i/KOD` yakalama, küçük harf kod, geçersiz kod, süresi dolmuş kod, ağ hatasında yeniden deneme, girişli oyuncunun linki açması.
- Sekmenin beş durumu, arkadaş kartı, boş liste, 6 dilde anahtar eşliği, çift basış.
- Eklentisi olmayan eski uygulamada paylaş düğmesi kopyalamaya düşer.
- nginx: `/i/KOD` 200, `/i/bozuk/yol` 404, `assetlinks.json` doğru tür.

**Gözle ve cihazda**
- 350×812 ekran görüntüleri: sekme, kart, kayıt, karşılama, ödül anı, halka.
- S22: linkten Play iç test kurulumu → kod kendiliğinden bağlanır; uygulama kuruluyken link uygulamayı açar; WhatsApp'a paylaşma; halka açıkken 50–60 fps bakışı.
- Uçtan uca: iki gerçek hesapla link → kayıt → mail → Komuta 3 → iki tarafta ödül.

## 6. Adımlar
- [x] **A. Hazırlık:** 0287 commit durumu, plan kopyası, hafıza işareti, `el kitabı` ve `apps/web/CLAUDE.md` okuması → temiz ağaç.
- [x] **B. Kurallar:** basamaklar, posta sadeleştirme, halka kaydı → kural testleri geçti.
- [x] **C. Veritabanı:** `0288_v2_referrals` → boş veritabanında 289 migration, dolu veritabanında 5000 hesap korunarak çalıştı.
- [x] **D. Servis:** bağlama, izler, karar, alma → §5 sunucu testleri geçti (42/42, oturum testleriyle birlikte).
- [x] **E. Oturum:** `keepSession` → sunucu ve web testleri geçti.
- [x] **F. Halka:** owner 2026-12-23: **A görünümü, gemiler olmadan.** Tek shader (`envoyFragment`), mağaza görseli, 6 dilde ad ve hikâye yazıldı.
- [x] **G. Web:** link yakalama, karşılama, kayıt satırı, Arkadaşlar sekmesi, üs rozeti, hediye sayacı, ödül ve halka anı, nginx `/i/` kuralı → web testleri, 350 px görüntüler, gerçek sunucuyla uçtan uca deneme.
- [x] **H. Metinler:** 6 dil; gizlilik, KVKK, koşullar, çerez ve hesap silme sayfaları → metin testleri.
- [~] **I. Android:** referrer, App Links, paylaşma → Java birim testi ve S22. Derlendi, 30 JVM testi geçti. **Kalan: S22 denemesi.**
- [~] **J. Kapanış:** `pnpm verify`, el kitabı ödül ve ekran kontrol listeleri, **kendi işimin ayrıntılı incelemesi (owner 2026-12-23: iki oturumun commit’lerinden ve Arkadaşlar sekmesinden sonra)**, teslim notu. Uzun simülasyonlar çalışmaz. İnceleme bitti (18:40, §9). Kalan: tam test turunun sonucu.

F görünümleri B'den sonra herhangi bir anda hazırlanabilir; seçimini beklerken diğer adımlar sürer.

## 7. Yayın sırası (sen söyleyince)
1. Migration 0288 ve sunucu, `REFERRALS_ENABLED=false`.
2. nginx kuralı, web ve OTA.
3. Yeni AAB: iç test → S22 → kademeli yayın.
4. Anahtarı aç. Geri dönüş: anahtarı kapat; tablolar kalır, eski sunucu onlara dokunmaz.

Anahtar AAB'den önce de açılabilir; o arada uygulamadan gelenler kodu elle girer. Önerim: AAB yayında olunca açmak.

## 8. Senden gerekecekler
- Halka görünümünü seçmek (adım F).
- Play Console → Uygulama imzalama → SHA-256 parmak izi (App Links için; gizli bilgi değildir).
- Yayın onayı.

**Kapsam dışı:** "arkadaşın hazır" push bildirimi, admin paneli, davet eden adına özel WhatsApp önizlemesi, davet istatistik ekranı. Haksız ret şikâyeti gelirse nedeni veritabanından bakarım.

## 9. Defter
- 2026-12-23: Canlıda `email: true`, motor v2, `assetlinks.json` yok (404).
- Mail onayı bugün `authVersion` artırıp her oturumu kapatıyor; onaydan sonra kullanıcı adıyla giriş de kapanıyor, yalnız mail geçerli.
- Komuta 3 = 4000 alaşım + 30 dk; bekleme ~10 elmasla atlanır, yeni oyuncu 500 elmasla başlar. 500 elmas = 3. inşaat dokunun fiyatı.
- Halkalar `cosmeticShaders.ts` içindeki shader'larla çizilir; yenisi `NEW_RINGS` ve `RING_SPANS`'e eklenir. `retired: true` satıştan gizler, sahibi takabilir mi B adımında sınanacak.
- Kayıt ve giriş uygulamada Java köprüsünden geçer, köprü alan düşürebiliyor; bu yüzden kod ayrı çağrıyla bağlanır.
- `facebook-core` zaten `installreferrer:1.0` getiriyor; biz 2.2'yi açıkça ekleriz.
- Oturumlar (SendMessage adı): "Shopier üzerinden elmas teslimi" (0287, `GemDelivery`), "Mesaj, bildirim ve ödül butonları" (rozetler), "Günlük reklam elmas ödülü ve welcome skin tasarımı" (migration yok, dosya çakışması yok; `SkinStage.tsx` ve `SkinReveal.tsx` yazıyor, commit edilmedi). 0288 bana ayrıldı.
- `packages/rules` istemci paketine girer: oraya yalnız oyuncunun gördükleri yazılır (`referral.ts`: basamaklar, seviye, kod biçimi). İnceleme günü, posta sadeleştirme, geçici mail listesi ve iz kuralları yalnız sunucuda.
- Halka kimliği `ring-envoy`, `retired: true` ile satış dışı (Polar, Shopier, Play ve mağaza rafı bu alanı zaten süzüyor).
- 0287 commit edilene kadar migration bu dalda geçici adla üretilir; 0287 merge edilince silinip 0288 olarak yeniden üretilir.
- `holdGems` tek bir rakam tutar (ikinci çağrı birinciyi ezer): davet teslimi `GemPurchases` ile aynı anda çalışmamalı. `PURCHASE_REASONS`'a davet nedeni eklenmez; davetin kendi yazısı olur. `GemDelivery` içi hâlâ değişiyor, eski okumadan kopyalanmaz.
- `grantWelcomeCosmetic` genelleşirken korunacak: halka yalnız yuva boşsa takılır, `granted.cosmeticId` cevapta kalır. "Elçi" altın renkli parçalı kuşağa (`ring-helios`) benzemeyecek.
- Paralel iş: başka bir oturum kırmızı rozetleri `blindspace-state-sync` ağacında (`fix/v2-state-sync`) düzeltiyor; o ağaç kullanılmaz. Ortak dosyalar: `queries.ts`, `shardEvents.ts`, `RewardsScreen.tsx`, `V2Shell.tsx`. Önce o iş iner, davet onun üstüne kurulur, çakışmayı ben çözerim.
- `useGoalRewardsWaiting` hem hediye düğmesini hem Hedefler sekmesini besler; davet sayısı sunucudaki `claimable`'a eklenirse yanlış sekmede görünür.
- IP penceresi 30 gün yerine 90 güne alındı: saklama süresiyle tek sayı.
- Kod adları planın §2 adlarından ayrıldı: durumlar DB'de `STEPS / REVIEW / READY / REFUSED`; API ayrıca `CLAIMED` ve `FULL` (4. ve sonraki arkadaş) gösterir. Neden alanı `verdict`. Ödenmiş taraf `inviter_claimed_at` / `friend_claimed_at` ile bilinir.
- Tek abuse kuralı: davet yalnız iki adım bitince ve yalnız **davetliden eski** hesaplara karşı yargılanır. Aynı cihazda veya posta kutusunda ilk hesap sayılır, sonraki sayılmaz. IP yalnız `REVIEW` yapar; iz bırakmış her eski hesaba bakar (çapraz davet takası da böyle yakalanır).
- Cihaz değeri API'de `seal` adıyla gider (nötr ad). `GET /api/v2/referrals/from/:code` girişsiz; `from` ve `accept` giriş bütçesiyle sınırlı.
- Mail listesi: `services/v2/disposableMail.generated.ts`, disposable-email-domains (CC0), 12 717 alan adı.
- `keepSession`: istemci yalnız `/api/auth/security` cevabında `canKeepSession: true` görürse gönderir; eski sunucu bilinmeyen alanı reddederdi. Onaydan sonra istemci `api.restore()` çağırır (web çerezle, uygulama kendi oturumuyla).
- `/api/auth/capabilities` → `referrals: boolean`. Web sekmeyi buna göre gösterir.
- Test veritabanım: `astera_invite_test` (5433). İş bitince silinecek.
- Halka seçildi (owner 2026-12-23): A, gemisiz. Diğer iki shader, `envoyLook()` ve geçici çekim betikleri silindi.
- VFX briefi: üç iyon izi aynı yörüngede birbirini kovalar; her iz sivri bir uçtan çıkar, burulur ve dağılır. Asset yok: diğer halkalar gibi yalnız shader (`galaxy/cosmeticShaders.ts` `envoyFragment`). Neden: üç iz, getirilen üç arkadaş.
- İlkeler: `EN-01`, `EN-03`, `EN-06`, `EN-09`, `EN-21`, `ML-05`, `UI-06`, `UI-07`, `UI-08`.
- Durum (17:00): sunucu davet ve oturum testleri 42/42; 13 bozma denemesinin 12'si testlerle yakalandı, 13.'sü (posta kilidi) gereksizdi: `mail_key` benzersiz indeksi aynı işi yapıyor, kilit kaldırıldı.
- Web'de biten: `lib/invite.ts` (yakalama, 30 gün, `seal`), `platform/invites.ts` (Android link, mağaza kodu, paylaşma), `v2base/invites/` (`InviteNote` kayıt satırı, `InviteArrival` Android tarayıcı karşılaması, `InviteRedeem` girişten sonra kodu sunucuya götürür, `FriendsTab` + `useReferrals`), 6 dil, politika sayfaları (`data-invites` paragrafları).
- Android'de biten (derlenmedi, kuyrukta): `AsteraInvitePlugin.java` (`installCode` bir kez okur, `share`), `InviteRules.java` + testi, App Links filtresi, `installreferrer:2.2`. `@capacitor/share` eklenmedi: tek intent kendi eklentimizde.
- Durum (17:25): `FriendsTab` galeride (`v2-gallery.html?view=invites|invites-empty|invites-friend|invites-full`), 350 px'te TR/DE/JA bakıldı. Alınacak ödül varken tek parlak düğme odur; "Davet gönder" çelik olur. Alınabilir satır üstte. Halkanın 32 web kozmetik test dosyası (174 test) ve sunucu uyumluluk testleri geçti. Politika sayfaları testli (`invite-policies.test.ts`).
- Test veritabanlarım: `astera_invite_test`, `astera_invite2_test`, `astera_invite3_test` (5433). İş bitince üçü de silinecek.
- Durum (17:40): tip kontrolü rules, server, web temiz; değişen dosyaların lint'i temiz. Android derlendi, 30 JVM testi geçti (`JAVA_HOME=$HOME/.local/share/astera/jdk-21` şart, varsayılan Java 25 ile Gradle açılmıyor; önce `android/app/src/main/assets` klasörü olmalı). Polar 27 + Shopier 45 satış testi geçti. S22'de hiçbir şey denenmedi.
- **Taban (19:00):** `a8041ba3` (welcome tasarımı `252605d4` + rozetler). HEAD buraya ileri sarıldı, benim işim üstünde commit edilmemiş duruyor. Onların dosyalarında benim değişikliğim yalnız: `welcomeSkins.ts`'te `ring-envoy`, `tools/skin-cutouts.mjs`'te kimlik, `RewardsScreen.tsx`'te sekmeler.
- **Sunum (owner 18:10: "Cezbediyor mu? Bak 7 günlük ödülleri ne güzel yapmış"):** Arkadaşlar sekmesi 7 günlük tablonun dilini kullanır (`screens/welcome.css` + `SkinStage`): üstte canlı dönen Elçi Halkası ve kaç arkadaş kaldığı; altında üç kutu (100 yığını, 150 yığını, halka + 250). Ödül **kutunun kendisinden** alınır (`AL`), arkadaş satırı yalnız durum söyler. Üçüncüde elmas teslimi bitince `SkinReveal` açılır, "Galakside göster" gezegene götürür. Karşılama ekranında ve arkadaşın kartında elmas yığını (`InviteGift`). Yığınlar mağaza resimlerinden kesildi: `public/assets/v2base/invites/`.
- Arkadaş kartı ayrı kart değil, üssün rozet sırasında `InviteChip`: üs üstünde bant yok (owner 2026-12-18).
- **İnceleme bulguları (hepsi düzeltildi):** halka kazanılınca `keys.galaxy` tazelenmiyordu, "Galakside göster" halkasız gezegen açıyordu (uçtan uca denemede bulundu, testi var); çift basış iki istek atıyordu; `grantPlanetSkin` açıklaması yanlış yerdeydi; `InviteReward` başka teslimin sayacını bırakabiliyordu; indirme oku yukarı bakıyordu; "Alındı" iki kez yazıyordu.
- **Uçtan uca (gerçek sunucu, `REFERRALS_ENABLED=true`):** link → karşılama → kayıt → kod kendiliğinden bağlandı → aynı ağ `REVIEW` → 3 gün oynayınca `READY` → davet eden 100/150/250 + halka (sayaç 500→600→750→1000) → arkadaş 100 (500→600). Mail onayı ve Komuta 3 SQL ile verildi; mail kodunun kendisi sunucu testlerinde.
- Durum (18:45): sunucu 89, web 278 + 436 test yeşil. Tip kontrolü ve lint ortak kuyrukta. Commit yok, yayın yok.
- **App Links (owner anahtarları verdi):** `apps/web/public/.well-known/assetlinks.json`, Play imza anahtarı + kuantum sonrası anahtar, `space.asteraonline.app`. Testi `invite-route.test.ts`. nginx kuralı gerekmedi: `location /` dosyayı `application/json` olarak sunuyor (gerçek nginx'te denendi), `publish-web.sh` noktalı klasörü taşıyor. Yayından sonra doğrula: `https://asteraonline.space/.well-known/assetlinks.json` 200 dönmeli, sonra yeni AAB.
- **Canlı:** dcc9107f yayında, 0287 `when` 1798025639227; bizim 0288 daha geç. Sırada rozet, sonra welcome yayını var; davet yayınından önce origin/master yeniden birleştirilir.
- **İz artık bütün hesaplardan (owner "Okey", 2026-12-23):** ana hesabı davet sistemini hiç kullanmamış oyuncunun ikinci hesabı yakalanmıyordu. Oyun her açılışta `GET /api/v2/referrals` sorar; cihaz değeri `x-astera-seal` başlığıyla gider (adres satırı günlüğe yazılıyor, sorguya konmadı), sunucu cihaz ve ağ özetini yazar, var olanı günde en çok bir kez yeniler (`leaveTraces`). Kod açma isteği artık değer taşımaz; `noteInviteVisit` yalnız oynanan günü sayar. Gizlilik, KVKK ve çerez metinleri "oyunu açan her hesap" diyor (testli). Bedeli: mobil ağ adresleri paylaşıldığı için bazı dürüst arkadaşlar da 3 gün "Davet inceleniyor"da bekleyebilir.
- **Son doğrulama (20:35, taban `a8041ba3` = canlı):** rules 4816, web 15.092, sunucu 7421 test yeşil (638 dosya, 4 parça); rules ve sunucu tip kontrolü temiz. Tek kırık bulundu ve düzeltildi: `polar-catalog.test.ts` satılmayan `ring-envoy` için fiyat bekliyordu. Web tip ve lint temiz. ui-audit: `invites` görünümü listeye eklendi; kalan 2 kırık canlı tabanda da var (`FreeGems`, `SkinReveal`, `SkinStage`, `ui-kit-gems`), sahiplerine bildirildi.
- **Taban (21:17): `a6d7fb7e` = canlı.** Bildirim ayarları yayını birleştirildi; `MainActivity.java` ve `mobile-android.test.ts` iki eklentiyi de taşıyor. Birleştirme sonrası 297 bağlı web testi, web tip kontrolü ve Android derlemesi + JVM testleri yeşil. Tam turlar bir önceki taban `a8041ba3` üstünde koştu.
- **Yayın adımları (owner söyleyince):** son origin/master'ı birleştir (welcome oturumu web + OTA çıkarıyor) → commit → 0288'i uygula → `REFERRALS_ENABLED=true` → roller → nginx `/i/` kuralı → web + OTA → `assetlinks.json` 200 mü bak → iki eklentili yeni AAB → S22: mağaza kurulumu kodu taşıyor mu, link uygulamada açılıyor mu, WhatsApp paylaşımı, halka fps.
- **Taban (21:55): `fc62e3f2` = canlı** (roller, web, OTA, origin/master). VPS web derlemesi artık 3 GiB heap alıyor; bizim derleme yerelde 3 GiB sınırında 15 sn'de geçti, `assetlinks.json` çıktıda. Birleştirme sonrası bağlı web testleri, web tip kontrolü ve ui-audit koştu. Yayın sırası boş; owner'ın commit + yayın onayı bekleniyor.
- **Commit (owner "Tamam"):** 929e56c6, fc62e3f2 üstünde, 137 dosya. Push ve yayın YOK. Owner durdurdu ve "başka canlıya / AAB'ye girecek varsa sor, ekle; owner telefondan test etmeyecek" dedi. İki oturuma soruldu, cevap bekleniyor. AAB'ye zaten girenler: davet eklentisi, AsteraSettingsPlugin, VIBRATE izni. Hazır betikler (shipai, touch, gemship) nginx değişikliğini reddeder: `/i/` kuralı ayrı adım.
- **CANLI (2026-12-23 20:25-20:41 UTC): `97ca88d9`** = origin/master; worker, api1-3, web, OTA. Migration 0288 (289 satır), `.env`'e yalnız `REFERRALS_ENABLED=true`, nginx `/i/` kuralı. Betik `~/invite-roll.sh <sha> <çalışan sha>`. Geri dönüş: `~/releases/invite-97ca88d9d888/rollback-compose.yml` (roller fc62e3f2), `/var/www/astera-previous`. Yalnız daveti kapatmak için `.env`'de `REFERRALS_ENABLED=false` yapıp rolleri yeniden oluştur.
- **Dışarıdan doğrulandı:** `/i/KOD` 200, `assetlinks.json` 200 iki anahtarla, girişsiz istek 401, uygulama başlığına CORS izni, verify-ota geçti, ilk gerçek hesap izi yazıldı.
- **AAB v23 (`1.0.22`), aynı commit:** `out/mobile-artifacts/native-production-release/astera-native-production-v23.aab`. v22'den farkı: `/i/` linki, VIBRATE izni, AsteraInvitePlugin, AsteraSettingsPlugin. Telefonda HİÇ denenmedi (owner test etmeyecek): Play iç test, ardından ön rapor, ardından kademeli yayın.
- **S22 denemesi (2026-12-24, owner istedi):** aynı koddan yan yana deneme paketi (`native-local`, kendi sunucusu ve veritabanı). Geçti: `/i/KOD` uygulama açıkken ve kapalıyken kodu taşıdı, girişten sonra davet kendiliğinden kabul edildi, 100 elmas teslimi, Arkadaşlar sekmesi 120 fps, telefonun paylaşım menüsü, titreşim, bildirim ayarı sayfası; çökme yok. Denenemedi: Play kurulum kodu ve linkin sormadan uygulamada açılması (ikisi de Play'den kurulum ister), imzalı v23'ün kendisi. Not: hediye kartı görünürken "Davet gönder" ekranın altında kalıyor.
- **S22 sonrası iki düzeltme (2026-12-24, owner "ikisini de düzelt"):** (1) eğitimin karşılama perdesi (`z-index: 58`) üst çubuğu örtüyordu; perde varken çubuk 59'a çıkıyor, "Giriş yap" basılıyor. (2) "Davet gönder" `position: sticky`, ekranın altından kaybolmuyor. **CANLI `9f7c91f0`** (web + OTA, 22:03 UTC). Owner v23'ü Play'e yükledi. Kalan: ön rapor, kademeli yayın, Play kurulumuyla mağaza kodu ve App Link denemesi.
- **Davet linki tarayıcıda açıldı (2026-12-24, owner'ın Play kurulumu v23):** `assetlinks.json` 23 Aralık 17:36 UTC'ye kadar 404, 21:04'ten beri 200; Google'ın denetimi iki imza için de `linked: true`. Telefonun kendi doğrulaması henüz okunmadı (`adb shell pm get-app-links space.asteraonline.app`). Kesin hata: davet sayfası, tarayıcının tanıdığı oyuncuya hiç gösterilmiyordu. Düzeltme: Android'de hep görünür; "Uygulamada oyna" `intent://` ile kurulu oyunu açar, yoksa kodla Play'e gider; uygulama içi tarayıcılarda doğrudan Play. Yalnız web. **CANLI `014313be`** (web + OTA, 23:38 UTC).
- **Baştan sona inceleme (2026-12-24, owner "baştan sona review yap"):** sunucu, veritabanı, istemci, Android, nginx, metinler okundu; canlı toplamlara bakıldı (6 hesap, 8 cihaz, 6 ağ izi, çakışma yok, 1 davet kodu, bağlanmış davet yok). Bulunup düzeltilen iki hata, ikisi de testli: (1) Android açılış linkini her yeniden yüklemede tekrar veriyor, eski oyuncu ret uyarısını tekrar tekrar görüyordu; link artık bir kez okunur (`astera:invite:launch`). (2) Bekleyen davet sayfası düzeltmesi eski oyuncuya da 100 elmas vaat ediyordu; artık yalnız yeni oyuncuya söylenir. Bilinen, kabul edilen sınır: oyun günü UTC'ye göre ve saatte en çok bir kez sayılır. **CANLI `014313be`** (web + OTA, 23:38 UTC).
