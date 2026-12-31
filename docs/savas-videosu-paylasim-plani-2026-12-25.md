# Savaş videosu paylaşımı — plan (owner, 2026-12-25)

Oyuncu kazandığı meydan savaşının videosunu tek tuşla X'te paylaşır; gönderi 24 saat durursa haftada bir kez 50 elmas alır. Amaç: yeni oyuncu kazanmak. Yalnız Android uygulaması.

## 0. Owner kararları (2026-12-25)

1. Paylaş butonu yalnız oyuncu **meydanı kazandıysa** çıkar.
2. Ödül **haftada bir kez 50 elmas** (owner, 2026-12-31; önce 30).
3. Gönderi **24 saat sonra** kontrol edilir; duruyorsa ödül o an verilir, push ve oyun içi bildirim gider.
4. Ödül cezbedici ama ölçülü gösterilir. 5. Bütün durumlar tasarlanır. 6. Ödüller sayfasında küçük bir bölüm.
7. Her dilde 10 ayrı mesaj, paylaşırken biri rastgele. 8. Yalnız uygulama. 10. Videoya kısa giriş, kapanış ve çerçeve.
Rakibin adı ve yeri videoda görünmez.
Oyuncu her ekranda aynı dört adımı görür: X'te paylaş → linkini kopyala → linki buraya getir → 24 saat sonra 50 elmas al. Uyarılar düğmenin hemen üstünde ve belirgindir.
Gönderi metni: mesaj, boş satır, `🌐 link`, boş satır, `@JoinAstera`.
Bilgi kutusu: etkinlik X kullanıcılarına özeldir, X hesabı herkese açık olmalıdır. Ödüller kartında (ödül alınana kadar) ve X'e göndermeden hemen önce görünür.

## 1. Bilinen kısıtlar

- Gönderideki link `asteraonline.space/i/KOD?v`: kod kimin getirdiğini, `?v` videodan gelindiğini (`utm_source=battle_film`) gösterir.
- X uygulaması atılan gönderinin adresini geri vermez. Oyuncu gönderinin linkini kopyalar; oyuna döndüğünde link kendiliğinden alınır (yalnız X açıldıktan sonra kopyalanan metne bakılır). Alınamazsa "Linki kopyaladım" düğmesi vardır.
- Kontrol `publish.x.com/oembed` ile yapılır: ücretsiz, anahtarsız. Gönderinin varlığı, yazarı, @JoinAstera geçip geçmediği ve `t.co` linkleri okunur. X bunu kapatırsa ödül yine verilir (owner, 2026-12-25).
- X'in geliştirici politikası gönderi karşılığı ödülü istemiyor; owner bilerek kabul etti. X API'si kullanılmaz, hesap bağlanmaz.

## 2. Ödül kuralı (sunucu)

- Hafta, haftalık sınavın haftasıdır (`challengeWeek`, pazartesi 06:00 UTC).
- **Okunamayan her şey oyuncunun lehine sayılır (owner, 2026-12-25):** amaç oyuncunun oynamaya ve paylaşmaya devam etmesi. X cevap vermezse gönderi kabul edilir ve ödül zamanında verilir.
- Kabul için: adres bir X gönderisi; içinde oyuncunun davet linki **ya da** @JoinAstera var ve başka bir oyuncunun daveti değil; gönderi son 7 günde ve oyuncunun bir savaşından sonra atılmış. Video aranmaz.
- Tekrar kullanım: gönderi bütün oyunda bir kez; X hesabı haftada bir oyuncu için; cihaz haftada bir hesap için (owner, 2026-12-26: aynı telefondaki ikinci hesap yan hesap sayılır). Son ikisinde oyuncuya yalnız genel ret gösterilir.
- Bekleme gönderinin atıldığı andan sayılır. İlk "yok" cevabı 30 dakika sonra bir daha sorulur. X cevap vermiyorsa (kontrol gönderisi de okunamıyorsa) ödül o anda verilir.
- Bulunamayan gönderinin haftası boşa gitmez: aynı hafta yeni gönderiyle denenebilir. Gönderi aslında duruyorsa oyuncu aynı linki yeniden yapıştırır ve 24 saati dolduğu için ödülünü hemen alır.
- Hafta dönerken: geçen haftanın gönderisi beklerken yeni haftanın ödülü açıktır; kart yeni haftayı gösterir, eskisinin kalan süresini altına yazar. Geçen hafta bulunamayan gönderinin linki de 7 gün içinde yeniden yapıştırılabilir.

## 3. Durumlar

| Yer | Durumlar |
| --- | --- |
| Zafer ekranı | ödül açık · ödül bekliyor · bu hafta alındı (paylaşım yine açık) · eklenti yok veya WebView video yazamıyor (buton yok) |
| Stüdyo | sahne kuruluyor · çekiliyor · hazır · çekilemedi (yeniden dene) · X açıldı → link bekleniyor (X'te nereye dokunulacağı canlandırılır; gönderi atılmadıysa video yeniden hazırlanır) · link kontrol ediliyor · kabul · hata (ne yapılacağıyla) |
| Ödüller | açık · bekliyor (geri sayım) · kontrol ediliyor · alındı (yenilenme süresi) · gönderi silinmiş |
| Ödül anı | elmas teslimi (`GemDelivery`), push, bildirim listesi |
| X'teyken oyun kapanırsa | yeniden açılınca (gönderiden sonraki 30 dakika) stüdyo link adımında açılır (`useShareReturn`) |

## 4. Parçalar

- `packages/rules/src/battleShare.ts` · `apps/server/src/services/v2/{battleShare,xPost}.ts` · `routes/v2/battleShare.ts` · göç `0290`
- `apps/web/src/v2base/share/*` · `apps/web/src/platform/battleShare.ts` · `AsteraSharePlugin.java`
- Anahtar: `BATTLE_SHARE_ENABLED` (davetler açık olmadan açılamaz).

## 5. Telefonda görülen (Galaxy S22, 2026-12-25, yerel sunucu)

- Gerçek baskın → teklif → çekim (17,5 sn'lik video 21 sn'de, 720×1280, 11 MB) → X'te video ve metin hazır → **gerçek gönderi** → link → X'in gerçek cevabı → 24 saat (kayıtta öne çekildi) → 50 elmas. Yeni gönderiyi X üç dakika içinde gösteriyordu.
- X gönderiyi yazma ekranı kapandıktan sonra, arka planda yükler. Intent'in kendi okuma izni o anda bitiyor ve gönderi "paylaşılamadı" diyordu; bu yüzden X'e dosya için kalıcı okuma izni verilir (`grantUriPermission`).
- Gönderi atılınca X kapanıp oyun öne geliyor; oyuncu linki kopyalamadan dönmüş oluyor. Link ekranının ilk düğmesi bu yüzden X'i yeniden açar.
- Metin `@JoinAstera` ile biterse X, videonun üstüne hesap listesi açıyor. Addan sonraki boşluk bunu önler.
- Android, X öndeyken oyunu bellek için kapatabiliyor (`LOW_MEMORY`). Kısa ayrılıkta çekim kaldığı yerden sürer.

## 6. Yayın sırası

1. Canlı sunucudan `publish.x.com` ve `t.co` erişimi denenir (2026-12-25: çalışıyor) → 2. göç `0290` ve anahtar açık sunucu, sırayla → 3. web/OTA → 4. yeni AAB. Kapalı yayın yapılmaz (owner, 2026-12-25): eklentisi olmayan eski uygulamada buton zaten görünmez, özellik yeni AAB'yi alan oyuncuda açılır.

El kitabı: EN-01, EN-03, EN-06, EN-10, EN-13, EN-21, UI-06, UI-07, UI-08, UI-10, UI-11, AU-01, PE-02.
