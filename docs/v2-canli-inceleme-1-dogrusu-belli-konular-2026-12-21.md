# v2 canlı inceleme — 1. bölüm: doğrusu belli olan konular (2026-12-21)

> **Bağlam sıkışırsa önce burayı oku.** Sıradaki adım §2 tablosunda. Ham çıktılar git dışı: `out/v2-canli-inceleme/` (ekranlar, hesaplar, testler).

## 0. Kurallar

- **İncelenen sürüm:** canlı. Roller `f7ddfd39`, web/OTA `1374c822`. Çalışma ağacındaki commit'lenmemiş değişiklikler (`raids.ts`, bildirim dosyaları) canlıda değil, incelemeye girmez.
- **Yöntem:** Kod değiştirilmez, commit ve deploy yapılmaz. Canlı sunucuya yalnız herkese açık adreslerden bakılır; canlıda hesap açılmaz.
- **Kanıt şartı:** Bir bulgu ancak şu yollardan biriyle doğrulandıysa yazılır: kod satırı ve çağrı yolu, çalıştırılan hesap ya da betik, çalışan oyunda ekran veya API cevabı. Doğrulanamayan şüphe "Doğrulanmadı" başlığına gider, sorun sayılmaz.
- **Önem:** Kritik (oyuncu kaybı, para, veri veya hukuk) · Önemli (oyuncuyu yanıltır veya engeller) · Küçük (cila).
- **"Doğrusu belli" ölçütü:** Cevabı zevk ya da hedef kitle değil; matematik, kural, metin-kod karşılaştırması, yayımlanmış standart veya hukuk belirler.

## 1. Konu listesi

| # | Konu | Doğruyu ne belirler |
|---|---|---|
| D1 | Metin ve mekanik uyumu | Oyunun söylediği, kodun yaptığıyla aynı olmalı |
| D2 | Gösterilen ve uygulanan sayılar | İstemcideki sayı sunucudaki kuralla aynı olmalı |
| D3 | Ekonomi aritmetiği | Maliyet depoya sığmalı, süre ve üretim eğrisi tutarlı olmalı |
| D4 | İlerleme ve kilitlenme | Oyuncu hiçbir durumda çıkışsız kalmamalı |
| D5 | Savaş matematiği | Aynı girdi aynı sonucu vermeli; kesin üstün ya da işe yaramaz seçenek olmamalı |
| D6 | Sunucu yetkisi ve suistimal | İstemciye güvenilmemeli; çift işlem ve yarış kaynak üretmemeli |
| D7 | Zaman ve çevrimdışı davranış | Sayaç, tavan ve bildirimler gerçek süreyle uyuşmalı |
| D8 | Para, hukuk ve mağaza kuralları | Tüketici hukuku, mağaza politikası, "kaynak ve gemi satılmaz" kararı |
| D9 | Bot gizliliği | Kilitli karar: metinde ve istemci verisinde iz olmamalı |
| D10 | Okunabilirlik ve dokunma | Kontrast, yazı ve dokunma alanı standartları, 350 px taşma |
| D11 | Dil bütünlüğü | Eksik anahtar, çevrilmemiş metin, bozuk yer tutucu olmamalı |
| D12 | Geri bildirim ve hata durumları | Her komutun sonucu ve hatası oyuncuya anlaşılır dönmeli |
| D13 | Kararlılık ve performans | Çökme, konsol hatası, yük boyutu, kare hızı |

## 2. İlerleme

| Konu | Durum | Bulgu |
| --- | --- | --- |
| D1 Metin ve mekanik uyumu | bitti | 5 |
| D2 Gösterilen ve uygulanan sayılar | bitti | 4 |
| D3 Ekonomi aritmetiği | bitti | 3 |
| D4 İlerleme ve kilitlenme | bitti | 2 |
| D5 Savaş matematiği | bitti | 2 |
| D6 Sunucu yetkisi ve suistimal | bitti | 5 |
| D7 Zaman ve çevrimdışı | bitti | 0 |
| D8 Para, hukuk, mağaza kuralları | bitti | 1 |
| D9 Bot gizliliği | bitti | 1 |
| D10 Okunabilirlik ve dokunma | bitti | 5 |
| D11 Dil bütünlüğü | bitti | 3 |
| D12 Geri bildirim ve hata durumları | bitti | 5 |
| D13 Kararlılık ve performans | bitti | 2 |

## 2b. Düzeltme durumu

Owner 22 Aralık: sıra Kritik, Önemli, Küçük. Her grup başlamadan önce maddeler tek tek sorulur. Commit ve deploy yalnız owner isteyince.

| Madde | Owner kararı | Durum |
| --- | --- | --- |
| D2-1 | Boş üslerde de çalışsın | Yapıldı (22 Aralık). `raids.ts` nötr yolu `equipFleet` kullanıyor; test `v2-modules.test.ts`. İlgili 67 sunucu testi geçti. Diğer oturumun commit'i (`da927414`) ile 22 Aralık'ta canlıya çıktı. İlke: SB-04 (parça bir kez uygulanır). |
| D8-1 | Üç sayfayı v2'ye göre yaz | Yazıldı (22 Aralık): TR ve EN Koşullar, İade, Fiyat. Satıştan kalkmış Akrep, Balina ve Vatoz fiyat sayfasından çıkarıldı. 207 web testi geçti. Yayından önce owner okuyacak, avukat bakacak. İlke: EN-09. |
| D9-1 | Yapma | Atlandı. |
| D6-2 | Aynı oyuncuya 24 saatte en çok 3 saldırı; galaksi kartı nedenini ve açılma zamanını yazsın | Kodlandı (22 Aralık), commit yok. `PAIR_RAIDS`, `pairOpensAt`; sunucu `TARGET_RAID_LIMIT` ile reddeder, kart ne zaman açılacağını yazar. Test: `v2-raid-fairness.test.ts` (8). Görsel kontrol bekliyor. İlke: DI-02, EN-21. |
| D6-3 | Savunan, saldırganın gerçekten kaybettiği kadar kupa alsın | Kodlandı (22 Aralık), commit yok. `trophyResult(offer, stars, attackerTrophies)`. Kural ve sunucu testleri geçti. |
| D6-4 | Klan içi baskın kapalı; filo yoldayken aynı klana girilirse savaşmadan dönsün | Kodlandı (22 Aralık), commit yok. Sunucu `TARGET_CLANMATE` ile reddeder, yoldaki filo `CLANMATE` nedeniyle döner, kart "Klan arkadaşın" yazar. Görsel kontrol bekliyor. |
| D12-2 | Tek satır uyarı ve ayrıca savaşı başlatmadan önce onay penceresi, altı dilde | Kodlandı (22 Aralık), commit yok. `ownShield.ts`; filo gönderme ve savaş hazırlığı satırı, onay penceresi. Görsel kontrol bekliyor. İlke: UI-08, EN-03. |
| D3-1 | "Kademeli yap ve abuse yapılamasın. Edge case'leri düşün. Kâr edilebilsin ama gereğinden fazla değil. Dengeyi koru. Sürekli bir farm yuvasına dönüşmesin." | Kodlandı (22 Aralık), commit yok. Depolar: KM2 40.000, KM5 100.000, KM7 180.000 (döteryum 200 / 300 / 500; önce hepsi 1.000). KM2 deposu 25.000 yerine 40.000, çünkü KM4 filosu KM5 boş üssü hiç yenemiyor (savaş denemesi: 0 yıldız) ve başka hedefi yok. Çiftlik önlemi: son 24 saatte ilk 3 ganimet tam, sonra %50, %25, %10. 0 yıldızla taşınan ganimet de sayılır. Günde 5 baskın, kendi üretiminin 0,33–1,34 günü kadar getirir. Fırlatma ekranı payı ve ne zaman tama döneceğini yazar. Testler: `base2d-neutral`, `v2-neutral`, `v2base-neutral-day`. **Owner 2026-12-27: azalan pay kalktı** ("bu logic'i kaldıralım"): her saldırı ganimetini tam taşır. Yerinde kalanlar: boş üs yenilince 12 saat dinlenir (`NEUTRAL_REST_MS`), aynı oyuncuyla 24 saatte en çok 3 savaş (`PAIR_RAIDS`), KM farkı cezası. |
| D3-2 | Bazı kuleleri alaşıma al, hedef oran 0,8–1,2 | Kodlandı (22 Aralık), commit yok. Bastion, Harpoon, Thorn, Arc Pylon alaşım; Havan ve tuzaklar kristal; tutarlar aynı. Kristal/alaşım oranı KM3–10: 0,95 1,02 1,02 1,02 1,14 0,89 1,03 0,96 (önce 1,42–5,36). KM2: 0,72. Test: `base2d-sinks`. Başlangıç alaşımı (750) eğitimdeki Bastion'a (250) yetiyor. |
| D3-3 | KM6'ya ikinci döteryum sondajı | Kodlandı (22 Aralık), commit yok. KM6–8: 2 sondaj, KM9–10: 3. Tam filo ve bir baskın KM6'da 1,6 yerine 0,8 günlük üretim; KM7'de 0,9 yerine 0,5. KM7 ve KM8 üretimi eşit kalıyor (günde 2.160). KM7 boş üslerinin planı da değişir (yeni sondaj yer kaplar). |
| D5-1 | "İkisi de olmasın" (22 Aralık) | **Yapılmadı, geri alındı.** Sürü'nün binaya vuruşunu ×0,7 yapan değişiklik ve onun yerine önerilen "binalara 3 zırh" reddedildi; motor v4.2'de kaldı. Owner'ın ölçütü: önemli olan filo–filo taş-kâğıt-makas dengesi ve gemilerin meydanda ve kuşatmada aynı olması ("bir gemi neyse o olsun", 16 Aralık). Ölçüm (eşit yer kaplayan tek tip filolar, 60, 120 ve 200 yer): Sürü > Nişancı > Zırhlı > Sürü, her eşleşmede %100. Aşağıdaki §2c ölçümleri bilgi olarak duruyor. |
| D4-1 | Açılamayan parça yuvalarını gizle | Kodlandı (22 Aralık), commit yok. Kart yalnız Modül Atölyesi'nin açabildiği yuvaları gösteriyor (`partSlots`, bugün 1). Atölyeye seviye eklenince kilitli yuva kendiliğinden geri gelir. Testler: `v2base-army`, `v2base-army-sheet`. |
| D4-2 | Boş Tersane seviyelerini kaldır; canlıda 8'in üstünde kimse olmadığını doğrula | Kodlandı (22 Aralık), commit yok. Tersane 12 yerine 8 seviye; her seviye en az bir gemi açıyor (`SHIPYARD_LEVELS`). Canlı veri adımı `0286_v2_shipyard_levels.sql`: eski 1, 2, 5–10 yeni 1–8; eski 3, 4 → 2; ödenen 2.500 ve 5.000 kristal geri; boş seviyeye giden yükseltme durur ve bedeli geri gelir. Canlıda (salt okuma, 16 üs) seviyeler 1: 9, 2: 1, 3: 1, 5: 2; en yüksek 5; süren yükseltme yok. Yani 3 üs değişir: 5 → 3 (iki üs, 7.500 kristal geri), 3 → 2 (bir üs, 2.500). Açık gemi kaybeden yok. Testler: `base2d-shipyard`, `v2-shipyard-migration`. |
| D1-1 | "Seviye X ile gelenler" kutusunu Tersane, Araştırma ve Kapsül Laboratuvarı'na ekle | Kodlandı (22 Aralık), commit yok. Yükseltme ve bilgi ekranında "Seviye X ile gelenler": Tersane gemileri, Araştırma Laboratuvarı gemi seviyeleri ve araştırmaları, Kapsül Laboratuvarı kapsülleri; resim ve ad, hepsi kurallardan (`infoModel.unlocksOf`, `Arrivals.tsx`). Kapsül Lab 5 yeni kapsül getirmiyor, yalnız bir yer ekliyor; o seviyede kutu yok, yer sayısı çubukta görünüyor. Görsel kontrol sırada. |
| D1-3 | İki eski yazıyı v2'ye göre yaz, diğer ekranları da tara | Kodlandı (22 Aralık), commit yok. Kademe yazısı v2'de "Komuta Merkezi 5 · KM 3 ve üstü üslere saldırabilirsin" oldu. **Owner'ın onayladığı "KM 3–7" yazılmadı:** kuralda üst sınır yok (`KM_REACH` yalnız altı kapatır); KM 1–3'te bütün üsler açık olduğu için ikinci satır çıkmıyor. İstihbarat boş ekranı ve açıklaması sonda ile Radar İstasyonu'nu anlatıyor; galaksideki filo kartından teleskop çıktı (v2'de bütün filolar zaten görünür). Altı dil. Test: `v2base-leftovers`. Diğer ekranların taraması görsel kontrolle birlikte yapılacak. |
| D12-4 | Yeniden deneme yok: emir hemen geri alınsın ve "Bağlantı yok, emir gönderilmedi" yazsın | Kodlandı (22 Aralık), commit yok. Bağlantı yokken verilen emir sunucunun son onayladığı hâle hemen döner, arkasında bekleyen emirler gönderilmeden düşer ve bir kez "Bağlantı yok, emir gönderilmedi" yazar. Sunucunun reddi eskisi gibi kendi nedenini söyler. |
| D12-3 | Onar düğmesine fiyat ve süre satırı | Kodlandı (22 Aralık), commit yok. Düğme fiyatı ve süreyi taşır; yetmeyen kaynak kırmızıdır. Fiyat, sunucunun onarımda kullandığı aynı hesaptan (`repairQuote`) gelir. |
| D12-5 | Saldırı satırına ganimet ve kayıp; savunma satırına "Üssüne git" | Kodlandı (22 Aralık), commit yok. Saldırı satırında ganimet (kaynak kaynak) ve kaybedilen gemi sayısı var; savunma satırında "Üssüne git" düğmesi saldıranın üssünü galakside açar. Saldıran oradan taşındıysa düğme çıkmaz. |
| D12-1 | Menüye "Nasıl çalışır?": kalkan, ganimet, kupa, onarım, çevrimdışı üretim, sessiz uzay | Kodlandı (22 Aralık), commit yok. Menüde "Nasıl çalışır?": altı başlık (kalkan, ganimet, kupa, onarım, sen yokken üretim, Sessiz Uzay). Bütün sayılar kuraldan okunur (`rulesFacts.ts`); boş üslerin günlük payı ve aynı oyuncuya 3 savaş sınırı da yazıyor. |
| D1-2 | Eski Wiki'yi kaldır ve yeni Wiki ana sayfasına yönlendir; 10–15 kısa v2 sayfası; ana sayfa metni, Hakkında, Hızlı başlangıç | Kodlandı (22 Aralık), commit yok. İngilizce ve Türkçe 14'er kısa sayfa (`apps/web/src/wiki/site.ts`); sayılar kuraldan, adlar oyunun kendi metninden okunur. Eski kategori ve makale adresleri `/wiki` veya `/wiki/tr` adresine 301 ile gider (`wikiPlugin.ts` ve `deploy/nginx/astera.conf`; nginx dosyası yayın ister). Eski makaleler yayından kalktı, depoda duruyor: yalnız sezonluk oyunun kendi Wiki odası açar. Ana sayfa altı dilde, Hakkında ve Hızlı başlangıç iki dilde v2'ye göre yazıldı. 350 pikselde bakıldı: `out/v2-canli-inceleme/ekranlar/d1-2-ana-sayfa.png` |
| D10-1 | Yönergeyi düğmelerin üstüne taşı, kamerayı panellere göre geri çek; önce/sonra görüntüsü göster | Yönerge kodlandı. Kamerayı aynı gün `blindspace-battle-feel` çalışma kopyasındaki oturum da yazdı (hizalama, meydan ve kuşatma); iki sürüm çakışmasın diye buradaki kamera değişikliği geri alındı, oradaki geçerli |
| D10-3 | Süreyi kartın üst satırına al; "30 dk 00 sn" yerine "30 dk"; üç ekran, altı dil | Kodlandı (22 Aralık), commit yok. Süre artık resmin üstünde, fiyat satırında yalnız fiyat var; tam dakikalar kısa yazılır. 350 pikselde altı dilde ölçüldü: rakamlar hiçbir kartta üst üste gelmiyor, gemi adları sığıyor. Kalan: İspanyolca, Fransızca ve Almancada dört uzun görev/parça adı "…" ile kısalıyor (dil işi, D11 küçük maddeleriyle birlikte bakılacak) |
| D11-1 | "Terk edilmiş üs 7", her dilde; kart, kayıt ve bildirimde aynı ad | Kodlandı (22 Aralık), commit yok. Ad istemcinin tek giriş noktasında çevrilir (`neutralName.ts`), bildirim metni sunucuda çevrilir (`raidPush.ts`). Numara galakside tektir: eski "T1-07" ile "T2-07" ikisi de 7 olmasın diye T1-07 artık 19, T2-07 20'dir. Kartta ad başlıkta, "KM 2" üstünde. |
| D13-1 | Logo, gerçek yüzdeli ilerleme çubuğu ve ilk ekranda gerekmeyen resimleri ertele; süreyi önce/sonra ölç | Kodlandı (22 Aralık), commit yok. Ölçüm (10 Mbit/sn, 4 kat yavaş işlemci): inen veri 7,9–8,2 MB → 5,6 MB, hazır olma 10,2–11,5 sn → 9,2–9,5 sn, logo ile bulut arasındaki 1,4 sn'lik siyah ekran kalktı. Ertelenenler: 850 KB'lık efekt resmi (`AfterOpening`) ve 1,4–1,7 MB'lık müzik (üs açılınca, en geç 12 sn'de başlar). Yüzde gerçek dosya sayısından gelir; kod inerken yüzde bilinmediği için orada çubuk yalnız akar. Görüntü: `ekranlar/pf.png` (önce), `ekranlar/d13-1-sonra.png` (sonra) **25 Aralık (owner):** bulutun üstündeki yazı ve yüzde kaldırıldı; bütün üs yüklemelerinde yalnız ortasında altıgen dönen bulut var. |

### 350 piksel görsel turu (22 Aralık, yerel kopya)

Bakılan ekranlar: galaksi, hedef kartı, saldırı planı (boş üs günlük payı satırı dahil), savaş yönü ve dizilme, Ordu sekmeleri, yükseltme ekranı, savaş kaydı, "Nasıl çalışır?", Klan, İstihbarat, Mağaza, Envanter, Ödüller, Ayarlar, Sohbet, Sinyaller, Kupa sıralaması. Eski oyundan kalan ve bu turda düzelen yazılar: gezegen etiketinde "Ana gezegen" ve "Tarafsız · 1. kademe", sıra rozetinde "Hâkimiyet", mağazada "her sezonda", İstihbarat'ta "tuttuğu her dünyada", savaş kaydında "üs 1 üssüne saldırdın".

Ayrıca bakıldı: rakibe saldırıda kalkan satırı, klan arkadaşı levhası, 3 saldırı sınırı (yazı kısaldı: "Saldırı 3/3 · 19 sa 53 dk"), savaş kaydındaki "Üssüne git". Rakip kartındaki "Ana gezegen" satırı da kalktı. Bakılmayan: oyuncuya saldırıda, savaşı başlatırken çıkan kalkan onay penceresi (testi yeşil).

### Düzeltme sırasında çıkan yeni bulgu

- **Yeni oyuncu korunmuyor (karar owner'ın).** v2'de yeni üs kalkansız açılır: `services/v2/base.ts` üssü `shield_until` olmadan ekler, `cocData.generated.ts` içindeki `NEWBIE_SHIELD_HOURS: 72` hiçbir yerde kullanılmaz. Canlıda 16 üsten hiçbiri açılışta kalkan almamış (salt okunur sorgu, 22 Aralık). KM1 üsse KM3'e kadar olan oyuncular ilk dakikadan saldırabilir. Eski rehber sayfaları 72 saatlik koruma vaat ediyordu; yeni sayfalardan çıkarıldı.

### Küçük grup, owner kararları (22 Aralık)

| Madde | Owner kararı | Durum |
| --- | --- | --- |
| Yeni oyuncu | "24 saat kalkan ver" (yeni üs kalkanla açılır; kendi saldırısı kalkanı 3 saat kısaltır; mevcut üsler değişmez) | Yapıldı. Oyunun "Nasıl çalışır?" sayfası, Wiki "İlk günün" ve iki başlangıç rehberi de bunu söylüyor |
| Savaş zorluğu | "Sonraki bölümde": duvarlar gizliyken her dolu karma filo 3 yıldız alıyor, hedef 1,7–2,3 idi | "Koşula bağlı" bölümüne taşındı |
| D6-1 | Yoldaki kapsülleri de say | Yapıldı. Ordu sayfası yoldaki kapsülleri ayrıca yazıyor |
| D5-2 | Onarımın fiyatını ve süresini yarıya indir | Yapıldı. Metinler fiyatı kuraldan okuyor |
| D2-2 | Doğru say, doğru yaz: karışık kayıpta tür adı yok, Sürü karttaki birimle sayılır | Yapıldı. Kayıp ve düşen düşman karttaki gemi birimiyle sayılıyor |
| D10-2 | Dokunma alanı 44 piksel, mağaza sayılarının yanına kısa ad | Yapıldı. Bilgi düğmeleri 44×44, savaş düğmeleri 92×44, yerleştirme onayı 46×49 dokunma alıyor; görünüm aynı. Mağaza kartında her sayı kendi satırında, adıyla. Uzun bina, kapsül ve parça adları artık kesilmiyor |
| D1-4 | Çerez kutusu: metin, "Ayarla" düğmesi, alt menünün üstüne taşı | Yapıldı |
| D2-3 | Ceza hep 3 saat; kullanılmayan tablo tek sayıya iner | Yapıldı |
| D6-5 | Yeterli: 3 saldırı sınırı bu savaşları da sayıyor; yalnız test eklenir | Yapıldı (yalnız test) |
| D11-2 | Seviye kısaltması her dilde kendi dilinde; filodaki birimlere hep "gemi" | Yapıldı |
| D11-3 | Eğitim de "terk edilmiş üs" ve binanın kendi adını ("Tabya Kulesi") kullansın | Yapıldı |
| D10-4 | Kısa adlar ("LABOR", "REPARATUR") ve altı dilde taşma ölçümü | Yapıldı. Ordu ve mağaza sekmeleri altı dilde 350 pikselde ölçüldü, kesilen sekme yok |
| D10-5 | Filo gönderme: kart sayılarına ad, tekrar eden döteryum ve süre yerine "Taşıma" | Yapıldı |
| D2-4 | Ganimet tam sayıya yuvarlansın, gösterim düzelsin | Yapıldı. Paylaştırma tam sayı, hiçbir birim kaybolmuyor |
| D13-2 | Yapma: paneli oyuncunun telefonu zaten indirmiyor | Atlandı |
| D1-5 | Önemli grubunda D1-3 ile düzeldi (işaret cümlesi altı dilde yenilendi) | Yapıldı |

Commit: owner "Yeşilse commit et" dedi (Kritik ve Önemli grubu). Yayın ayrıca istenecek.

### Ek işler, owner (22 Aralık) — Küçük grup bitince

1. **Reklam izleme akışı.** "Reklam videolarını izleye basınca loading state vs düzgün handle ediliyor mu? Oyuncuya doğru düzgün gösteriliyor mu? Reklam sonrası kazanılan 'şey' oyuncuya gösteriliyor mu?"
2. **Ödüller simgesi ve bedava elmas.** "Ödüller iconu sağ üstteki iconlar arasında hep görünür olsun. Ayrıca mağazadaki elmas satış bölümünde olan free elmas ödülü için de bir alan ekle. (Kaç tane alınabileceğini gösteren sayaç ekle 1/3 gibi)"
3. **Klan oluşturma düğmesi.** Owner gereksinimleri karşılıyor ama düğme kapalı. "Bu sorun neden oluyor ve başka yerlerde de var mı? (Ödüller vs.)"
4. **AdMob geliri.** "Admob hiç para vermiyor. Acaba reklamlar mı izlenmiyor yoksa bir sorun mu var ya da admob panel'e geç mi düşüyor? Test hesabımı deactive ettim ve reklam izledim, panel'e hiç para yansımadı."

## 2c. D5-1 ölçümü (22 Aralık) — uygulanmadı

> Owner iki seçeneği de reddetti; aşağıdaki sayılar yalnız kayıt içindir.

İlk bulgu fazla genişti. Üsteki ana filo tam doluyken yalnız Sürü zaten kaybediyor (KM3–6: 0–0,5 yıldız, KM5'te karma 2,2 yıldız). Zırhlı ve Nişancılı savunmaya karşı alanı hiç kazanamıyor. Sorun yalnız zayıf savunulan üslerde: savunan filosu hangarın yarısı ya da daha azıyken (boş üsler %35).

Yarı dolu savunma, 8–12 tohum, kapsülsüz. "Kayıp", ölen gemilerin kristal fiyatı:

| KM | Yalnız Sürü, önce | Yalnız Sürü, ×0,7 | Karma filo, ×0,7 |
| --- | --- | --- | --- |
| 2 | 2,3 yıldız, kayıp 1.200 | 1,8 yıldız, 1.600 | 3,0 yıldız, 813 |
| 3 | 3,0 yıldız, 100 | 3,0 yıldız, 275 | 3,0 yıldız, 589 |
| 4 | 3,0 yıldız, 1.800 | 1,9 yıldız, 5.875 | 3,0 yıldız, 3.173 |
| 5 | 3,0 yıldız, 1.440 | 2,7 yıldız, 6.360 | 3,0 yıldız, 5.854 |
| 6 | 2,8 yıldız, 5.840 | 2,0 yıldız, 14.000 | 3,0 yıldız, 11.815 |
| 7 | 2,6 yıldız, 14.063 | 1,6 yıldız, 23.563 | 3,0 yıldız, 21.133 |

- ×0,5 denendi: KM3 de 2,2 yıldıza iniyor, başlangıç zorlaşıyor. ×0,7 seçildi. Yarısı Sürü olan karma filo iki ayarda da etkilenmiyor.
- Bedeli: KM1 oyuncusu yalnız Sürü ile KM2 boş üssünden yıldız alma oranı 8 denemede %100'den %75'e indi. KM2 oyuncusu aynı üste hep yıldız alıyor ama bütün Sürü'leri kaybediyor (önce %39). Karma filo %3 kayıpla kazanıyor.
- Aşındırıcı ve Kirpi Flak'a dokunulmadı: Sürü'nün karşıtı zaten Zırhlı (zırhı 9, Sürü'nün vuruşu 11).
- **Ayrı bulgu:** Duvarlar gizliyken yarı dolu savunmaya karşı her dolu karma filo KM3–7'de 3 yıldız alıyor. Owner'ın onayladığı hedef 1,7–2,3 yıldızdı (`siege2d-tournament-g5`). Bu, D5-1'in dışında; owner'a sorulacak.

## 3. Bulgular

Biçim: `kimlik` [önem, tür] başlık. **Kanıt** nasıl doğrulandığını, **Öneri** iyileştirmeyi söyler. Tür: sorun, eksik, yanlış.

### D1. Metin ve mekanik uyumu

- **`D1-1` [Önemli, eksik] Yükseltme ekranı yeni açılan gemileri ve araştırmaları söylemiyor**
  Yalnız Komuta Merkezi 'Seviye X ile gelenler' listesini gösteriyor. Tersane, Araştırma Laboratuvarı ve Kapsül Laboratuvarı yükseltmesinde oyuncu sadece dayanıklılık artışını görür, asıl kazancı (yeni gemi, yeni araştırma, yeni kapsül) göremez.
  - **Kanıt:** `infoModel.ts` 103: `unlocks` yalnız `type === 'COMMAND_CENTER'` iken doluyor; `SHIPYARD` ve `RESEARCH_LAB` için not ya da sayı eklenmiyor. `UpgradeSheet.tsx` başka bir kaynak kullanmıyor.
  - **Öneri:** `infoOf` içine Tersane (gemi), Laboratuvar (gemi seviyesi ve ağaç düğümü) ve Kapsül Lab (kapsül) kazanımlarını ekle; aynı 'gelenler' kutusunda göster.

- **`D1-2` [Önemli, yanlış] Wiki, başlangıç rehberi ve arama motorunun gördüğü ana sayfa eski oyunu anlatıyor**
  Siteyi tarayıcıda açan kişi doğrudan v2 eğitimine giriyor, bu doğru. Ama arama motorlarının okuduğu ana sayfa metni, 124 makalelik Wiki, 'Hakkında' ve 'Hızlı başlangıç' sayfaları hâlâ koloni ele geçirmeyi, sezonu, ortak klan saldırısını, eğitim galaksisini ve Dart/Praetorian/Argosy gemilerini anlatıyor. v2'de bunlar yok; sunucu bu yolları 404 ile kapatıyor. Oyunu aratan ya da kural arayan oyuncu yanlış bilgi buluyor.
  - **Kanıt:** Canlı `/` (HTML metni), `/wiki`, `/hizli-baslangic-rehberi.html`, `/hakkinda.html` okundu; site haritasında 186 adres var. Örnek: 'Ana gezegenindeki Komuta Çekirdeğinin 9, 13 ve 16. seviyeleri koloni yuvalarını açar'. Kapalı yollar: `engineGate.ts` `V1_ONLY_WRITES`.
  - **Öneri:** Eski Wiki makalelerini yayından kaldır (410 ya da yeni sayfaya yönlendirme). Yerine 10–15 kısa v2 sayfası koy: binalar, gemiler, savaş, kalkan, ganimet, elmas. Ana sayfanın gizli metnini ve rehberi v2'ye göre yaz.

- **`D1-3` [Önemli, yanlış] Oyun içinde eski oyundan kalan sözler görünüyor**
  Komuta Merkezi yükselince galakside 'KADEME 2 · Daha gelişmiş rakiplerle karşılaşabilirsin' yazısı çıkıyor. v2'de kademe yok; saldırı sınırı Komuta Merkezi farkının 2 olması. İstihbarat ekranı boşken 'teleskop canlı izler' diyor, v2'de teleskop yok ve izleme yolu sunucuda kapalı.
  - **Kanıt:** Ekranlar c01 ve c_intel. Kod: `CoreLevelUps.tsx:358`, `intel.ts:30`, `engineGate.ts` `/api/intel/watch`, `trophies.ts` `KM_REACH = 2`.
  - **Öneri:** Kademe yazısını 'Komuta Merkezi 5 · Artık KM 3–7 üslere saldırabilirsin' biçimine çevir ya da kaldır. Teleskop cümlesini Radar İstasyonu ve sonda ile değiştir.

- **`D1-4` [Küçük, yanlış] Çerez kutusu yanlış yol gösteriyor ve alt menüyü kapatıyor**
  Kutu 'Menü › Gizlilik'ten açabilirsin' diyor. v2'de bu seçenek Menü › Ayarlar › Gizlilik altında; giriş yapmamış ziyaretçide ise menü hiç yok. Kutu açıkken Galaksi, Filo, İstihbarat ve Klan düğmelerinin üstünü örtüyor.
  - **Kanıt:** Canlı sitenin ilk ekranı (pub12) ve yerel ayarlar ekranı (d_ayar).
  - **Öneri:** Metni altı dilde 'Menü › Ayarlar › Gizlilik' yap, girişsiz ziyaretçiye kutunun içinde 'Ayarla' düğmesi ver, kutuyu alt menünün üstüne taşı.

- **`D1-5` [Küçük, yanlış] İstihbarat ekranı eski oyunu anlatıyor**
  'Galakside bir rakibi dünyasından işaretle; işaret onu tuttuğu her dünyada izler' yazıyor. v2'de her oyuncunun tek üssü var.
  - **Kanıt:** İstihbarat › Gözlem ekranı g_istih; `intel.ts:20`.
  - **Öneri:** 'Bir rakibi üssünden işaretle; saldırıya çıkınca haber al' gibi v2'ye uygun metin yaz (haber alma davranışını önce koddan doğrula).

### D2. Gösterilen ve uygulanan sayılar

- **`D2-1` [Kritik, yanlış] Takılı modüller nötr üslere karşı çalışmıyor**
  Oyuncu gemisine Güç Çekirdeği (+%8 hasar) ya da Takviyeli Gövde (+%10 gövde) takar, arayüz parçayı takılı gösterir. Hedef nötr üs olunca filo savaşa parçasız girer. Yeni galakside en sık yapılan baskın budur, yani ödenen kaynak karşılıksız kalır ve hiçbir ekran bunu söylemez.
  - **Kanıt:** Sunucu testi: aynı filo oyuncu üssüne `modules:[POWER_CORE]` ile, nötr üsse modülsüz kaydedildi. Kod: `apps/server/src/services/v2/raids.ts` `openOrbit`, oyuncu yolu 149. satırda `equipFleet(...)` çağırıyor, nötr yolu 172. satırda yalnız `armyOf(...)`. Modüller 5d426108 ile geldi, nötr yol o zaman güncellenmedi. Bu yolu deneyen test de yok.
  - **Öneri:** 172. satırda da `equipFleet(doc, armyOf(doc, ships))` kullan; `v2-modules.test.ts` içine nötr hedef testi ekle.

- **`D2-2` [Küçük, yanlış] Sonuç ekranında düşman kaybı yanlış gemiye yazılıyor**
  Sonuçta 'Düşman 6 Sürü kaybetti' yazıyor, oysa eğitim savaşındaki düşmanda 1 Sürü (5 küçük gemi), 1 Zırhlı ve 1 Nişancı vardı. Oyun o 3 saniyede düşen bütün gemileri sayıp hepsini en çok düşen türün adıyla yazıyor. Ayrıca kart '×3 Sürü' derken savaşta 15 küçük gemi sayılıyor; oyuncu iki sayıyı eşleştiremiyor.
  - **Kanıt:** Yerel canlı kopyada ilk savaş oynandı, ekran 'b17'. Kod: `fieldStory.ts` `momentOf`, `lost` bütün türlerin toplamı, `ship` yalnız en çok düşen tür.
  - **Öneri:** Karışık kayıpta tür adı yazma ('Düşman 6 gemi kaybetti') ya da yalnız o türün sayısını yaz. Sürü'yü kartla aynı birimde say.

- **`D2-3` [Küçük, yanlış] Art arda saldırıda kalkan cezası hep ilk basamakta**
  Kural tablosunda ceza art arda saldırılarda 3, 4, 5, 6 saat diye artıyor. Sunucu her zaman 0 önceki saldırı gönderdiği için ceza hep 3 saat kalıyor. Ya tablo ölü ya da kural eksik uygulanmış.
  - **Kanıt:** `siege.ts:116` ve `strike.ts:35` üçüncü değeri sabit `0` geçiyor; tablo `COC_ATTACK_SHIELD_REDUCE_HOURS = [3,4,5,6]`.
  - **Öneri:** Artan ceza isteniyorsa kalkan süresince yapılan saldırıları say; istenmiyorsa tabloyu tek değere indir.

- **`D2-4` [Küçük, yanlış] Tam sayılar bir eksik görünüyor**
  25.000 ganimet '24.999', dolu 65.000 '64.999' diye yazıyor. Kesirli değer aşağı yuvarlandığı için oyuncu hesabın hatalı olduğunu düşünür.
  - **Kanıt:** KM5 hesapta üst çubuk 64.999; T1 baskın sonucu 24.999.
  - **Öneri:** Ganimeti ve ödülü sunucuda tam sayıya yuvarla ya da gösterirken en yakın tam sayıyı kullan.

Sağlam çıkanlar:
- Baskında gösterilen 'Alınabilecek' (24.999 / 24.999 / 150) savaş sonunda gelen ganimetle aynı çıktı.
- Dolu depoya gelen hoş geldin kutusu kaybolmuyor; ödül sınırın üstüne ekleniyor, ekrandaki metin de bunu söylüyor. Üretim iptalinde yarı bedel geri geliyor ve onay penceresi bunu yazıyor.

### D3. Ekonomi aritmetiği

- **`D3-1` [Önemli, yanlış] En kolay nötr üs, deposunun 12 katı ganimet taşıyor**
  T1 nötr üs Komuta Merkezi 2 seviyesinde. Deposu en çok 8.500 alaşım alabilirken 99.999 alaşım ve 99.999 kristal veriyor. Bu, KM5 seviyesindeki T2'nin ganimetine (100.000) eşit. Aynı seviyedeki dolu bir oyuncu üssü en çok 11.300 verir. Sonuç: KM3-4 oyuncusu için en kârlı hedef hep en zayıf üs.
  - **Kanıt:** Hesap: `neutralLoot(templateBase(2), 2, KM)` alaşım için KM1-2: 99.999, KM3: 79.998, KM4: 49.999, KM5: 24.999. `storageCapacity` aynı üs için 8.500. Neden: `neutral.ts` ganimeti `storageCap * 0,5` ile hesaplıyor; `storageCap` çalınabilecek üst sınırdır (KM2'de 200.000), deponun boyu değildir.
  - **Öneri:** Havuzu üssün kendi kapasitesinin bir payına bağla (`storageCapacity(layout) * pay`). Yeni oyuncuya bol ödül isteniyorsa bunu T1 için açık bir sayı olarak yaz, tesadüfe bırakma.

- **`D3-2` [Önemli, yanlış] Surlar gizlenince alaşım ve kristal dengesi bozuldu**
  Üretim ve depo iki kaynakta eşit, harcama değil. O seviyeye kadar her şeyi almak için gereken kristal, alaşımın KM4'te 1,5 katı, KM6'da 1,7, KM8'de 3,4, KM10'da 5,4 katı. Gemi üretimi de kristal yediği için gerçek fark daha büyük. Oyuncu kristal beklerken alaşım deposu dolu durur; dolu depo da yalnız yağmacıya yarar.
  - **Kanıt:** Tüm bina, tuzak, araştırma ve ağaç maliyetleri toplandı: KM8 21,7M alaşım / 74,4M kristal, KM10 40,7M / 218,0M. Neden: 2026-12-04'te savunmalar kristale alındı (7417ea6e, G6 notu `settle.ts`), dengeyi surlar tutuyordu (KM8'de 57,3M). Surlar gizlenince alaşımın en büyük harcama yeri gitti. Surlarla oran KM8'de 0,94 çıkıyor.
  - **Öneri:** Surlar kapalıyken savunmaların bir kısmını yeniden alaşımla ödet ya da iki kaynaktan biriyle ödenebilir yap (`altResource` altyapısı hazır, surlarda kullanılıyor). Hedef oran 0,8-1,2.

- **`D3-3` [Önemli, sorun] KM5–6'da döteryum üretimi yetişmiyor**
  KM5–6'da tek sondaj günde 432 döteryum üretiyor. KM6'da dolu bir filo ve ortalama bir baskının yakıtı 1,6 günlük üretim ediyor; KM5'te 0,4 gün, KM7'de 0,9 gün. Yani oyuncu KM6'ya geçince saldırıları bir anda dört kat pahalılaşıyor. Depo da 372–622 saatte doluyor, yani depo sınırı hiçbir işe yaramıyor.
  - **Kanıt:** Kural hesabı `calc/fuel.ts`: KM6 dolu filo 526 döteryum, KM5'te 28; en yakın boş üs ortancası T1 2.222, T2 3.039, T3 3.797 birim.
  - **Öneri:** KM6'ya ikinci sondaj ekle ya da KM6'da açılan gemilerin döteryum bedelini kademeli artır. Hedef: bir tam baskın her seviyede 0,3–0,6 günlük üretim.

Sağlam çıkanlar:
- Her KM'de o seviyenin satın alınabilir her şeyi (bina, gemi araştırması, ağaç, modül) o KM'nin deposuna sığıyor. KM1-KM10 tek tek hesaplandı, taşan yok.
- Bina seviyelerinde maliyet, süre, dayanıklılık, hasar, üretim ve depo hiçbir adımda geriye gitmiyor.

### D4. İlerleme ve kilitlenme

- **`D4-1` [Önemli, yanlış] Arayüz var olmayan Modül Atölyesi 2 ve 3'e yönlendiriyor**
  Her gemide üç parça yuvası çiziliyor. İkisi kilitli ve 'Modül Atölyesi 2 ile açılır', 'Modül Atölyesi 3 ile açılır' yazıyor. Oyunda atölyenin tek seviyesi var, bu yüzden oyuncu ulaşılamayan bir hedefin peşine düşer.
  - **Kanıt:** `asteraBuildings.ts` `MODULE_WORKSHOP_LEVELS` tek satır; hesap: seviye sayısı 1, ulaşılabilir en çok yuva 1. `armyModel.ts` `partSlots` yine de `MODULE_MAX_LEVEL` (3) yuva üretip `opensAt: i + 1` yazıyor.
  - **Öneri:** Yuva sayısını atölyenin gerçek seviye sayısıyla sınırla ya da kilitli yuvada 'yakında' yaz. 2. ve 3. seviye gelince kendiliğinden açılır.

- **`D4-2` [Önemli, sorun] Tersanenin dört seviyesi hiçbir şey açmıyor**
  Tersane 3 (2.500 kristal), 4 (5.000 kristal, 30 dk), 11 (2.600.000 kristal, 2 gün) ve 12 (3.700.000 kristal, 4 gün) ne gemi açıyor ne üretimi hızlandırıyor. Tek kazanç binanın dayanıklılığı. Oyunun en pahalı yükseltmesi böyle bir seviye.
  - **Kanıt:** Hesap: her seviyenin açtığı gemiler listelendi, 3, 4, 11 ve 12 boş. Kod: `SHIPYARD` seviyesi yalnız `army.ts` 62, 65 ve 74'te gemi kilidi için okunuyor; `trainSeconds` tersane seviyesine bakmıyor. Seviye sayısı Clash of Clans tablosundan geldi (12), gemi sayısı 13 ve kilitler 8 seviyeye dağıldı.
  - **Öneri:** En basiti boş seviyeleri kaldırmak. Alternatif: her tersane seviyesine %3-5 üretim hızı vermek; böylece hiçbir seviye boş kalmaz.

Sağlam çıkanlar:
- Komuta Merkezi yükseltmesi, istediği binalar kuruluyken her zaman karşılanabilir (KM1-KM9 hesaplandı).
- KM1'de kaynağı yanlış harcayan oyuncu kilitlenmiyor: rafineri 150 kristal, çıkarıcı 150 alaşım; kaynak gemiye yatırıldıktan sonra da ikisine yetecek kadar kalıyor (denenen en kötü sıra).

### D5. Savaş matematiği

- **`D5-1` [Önemli, sorun] Yalnız Sürü'den oluşan filo KM3–6'da en iyi seçim**
  Bütün filoyu Sürü yapmak hem ucuz hem hızlı hem yeterli. KM5'te dolu Sürü filosu 6.600 kristal, karma filo (Kalkan, Nişancı, Zırhlı) 15.450. İkisi de üssü tamamen yıkıyor, Sürü bunu yarı sürede yapıyor. Seçim kalmayınca filo kurma kararı ortadan kalkıyor. KM7'den sonra Sürü zayıflıyor ve karma filo öne geçiyor.
  - **Kanıt:** Kuralların kendi savaş motoruyla küçük turnuva (kapsülsüz, standart diziliş, savunan filosu alanın yarısı). KM3, 6 tohum: Sürü 3 yıldız, 46 sn, %1 kayıp; karma 3 yıldız, 122 sn, %10 kayıp. KM4, 8 tohum: 63 sn ve %24, karma 147 sn ve %20. KM6, 6 tohum: 60 sn ve %25, karma 134 sn ve %23. Savunan %40 Aşındırıcı koyunca bile Sürü yine 3 yıldız aldı (KM4, 8 tohum, %5 kayıp). Eşit güçte savunmada da (KM3) sahayı Sürü %100, karma %25 kazandı.
  - **Öneri:** Sürü'nün binaya vurduğu hasarı düşür ya da Aşındırıcı ve savunma kulelerini ona karşı gerçekten etkili yap. Ayar yapılınca aynı turnuva tekrar koşulmalı.

- **`D5-2` [Küçük, yanlış] Ağır yaralı gemiyi onarmak, ölmüş gemiyi yeniden yapmaktan pahalı**
  Savunmada vurulan gemi %50 fiyata geri yapılıyor. %90 hasarlı dönen gemi ise %90 fiyata onarılıyor. Yani hayatta kalmak cezalandırılıyor.
  - **Kanıt:** `army.ts`: `startRepair` ücreti hasar oranı × tam fiyat, `REBUILD_SHARE` 0,5. Kalkan gemisi için %90 hasar onarımı 675 kristal ve 43 sn, yeniden yapım 375 kristal ve 24 sn.
  - **Öneri:** Onarım ücretini ve süresini `REBUILD_SHARE` ile çarp; o zaman onarım her zaman yeniden yapımdan ucuz olur.

Sağlam çıkanlar:
- Aynı savaş Node'da ve Chromium 131'de her kare birebir aynı bitiyor (üç altın savaş, motor v4.2). Oyuncunun gördüğü sonuç ile sunucunun hesapladığı sonuç bu yüzden ayrışmıyor.

### D6. Sunucu yetkisi ve suistimal

- **`D6-2` [Önemli, eksik] Aynı oyuncuya art arda sınırsız saldırılabiliyor**
  Kalkan ancak üssün %25'i yıkılınca geliyor. Saldırgan %24'te bırakırsa hedef hiç korunmuyor ve roket döner dönmez yeniden saldırabiliyor. Eski oyundaki 'aynı kişiye şu kadar saldırı' sınırı v2 yolunda hiç çalışmıyor. Güçlü bir oyuncu seçtiği kişiyi bütün gün taciz edebilir; hedefi kendisi seçtiği için bu, rastgele eşleştiren Clash of Clans'tan daha ağır bir açık.
  - **Kanıt:** Sunucu testi: aynı saldırgan aynı üsse 4 kez üst üste saldırdı, dördü de kabul edildi, savunanın kalkanı hep boş. Kod: `trophies.ts` `protectionAfterDefence` %25 altında `{}` döner; `mission.ts` bash sınırını (`canAttack`) yalnız `!onBase` iken soruyor.
  - **Öneri:** Aynı saldırgan-hedef çifti için süreli sınır koy, örneğin 24 saatte 3 saldırı; hedefe ulaşan reddi galaksi kartında önceden göster. Sayı owner kararı.

- **`D6-3` [Önemli, yanlış] Kupa yoktan üretilebiliyor**
  Kupası 0 olan saldırgan yenilince kupa kaybetmiyor ama savunan kazanıyor. İkinci hesabıyla 31 saniye bekleyip çekilen biri ana hesabını besleyebilir: 10 baskında 157, 50 baskında 407, tavanda 760 kupa. Kupa liderlik tablosunu, klan sıralamasını ve kupa ödül zincirini belirliyor.
  - **Kanıt:** Sunucu testi: 0 kupalı hesap 35. saniyede çekilerek 4 kez saldırdı, savunan 74 kupa kazandı, saldırgan 0'da kaldı. Seri `trophyOffer` ile hesaplandı. Erken çekilme cezası 30. saniyede bittiği için bu yolu kapatmıyor.
  - **Öneri:** Savunana en çok saldırganın gerçekten kaybettiği kadar kupa ver (`defender: min(loss, atk.trophies)`). Tek satırlık değişiklik, toplam kupa sabit kalır.

- **`D6-4` [Önemli, eksik] Klan arkadaşına baskın yapılabiliyor**
  Aynı klandaki iki oyuncu birbirini yağmalayabiliyor, kupa ve kaynak aktarabiliyor. Eski oyunda klan içi saldırı ayrı kurallara bağlıydı, v2 yolu bu kontrolü atlıyor. İki sonucu var: klan içi kavga ve hesaplar arası kaynak aktarma.
  - **Kanıt:** Sunucu testi: aynı klanın iki üyesi arasında saldırı kabul edildi, savaş oynandı, savunana 20 kupa yazıldı. Kod: `raidRules.ts` `assertBaseRaid` klana bakmıyor; `prepareClanAttack` yalnız `!onBase` iken çalışıyor.
  - **Öneri:** `assertBaseRaid` içinde aynı klanı reddet ve galaksi kartında 'Klan arkadaşın' de. İstenirse kupasız ve ganimetsiz dostluk savaşı ayrı bir özellik olur.

- **`D6-1` [Küçük, yanlış] Kapsül yeri sınırı aşılabiliyor**
  2 yerlik laboratuvarı olan oyuncu, iki kapsülü baskınla gönderip yolda iken yenisini üretebiliyor. Baskın geri dönünce üste 3 kapsül oluyor. Her baskında tekrarlanabilir.
  - **Kanıt:** Sunucu testi: laboratuvar 1 (2 yer), 2 Öfke gönderildi, 1 Öfke üretildi, baskın iptal edilip dönünce kayıt `{"RAGE":3}`. Kod: `capsules.ts` `makeCapsule` yalnız evdeki ve sıradaki kapsülleri sayıyor, `returnCapsules` sınıra bakmıyor.
  - **Öneri:** Uçuştaki kapsülleri de say (gemi yeri `heldShips` ile zaten böyle hesaplanıyor).

- **`D6-5` [Küçük, eksik] 30. saniyeden sonra çekilen ceza almıyor**
  Erken çekilme cezası yalnız ilk 30 saniyede çalışıyor. 31. saniyede çekilen biri kalan filosuyla aynı hedefe hemen dönebiliyor. D6-2 ve D6-3'teki suistimalleri bu açıklık kolaylaştırıyor.
  - **Kanıt:** `trophies.ts` `EARLY_QUIT.ticks = 900` (30 sn); sunucu testi B1'de 35. saniyede çekilme cezasız kaldı.
  - **Öneri:** Yıldızsız her erken bitişi hedef sınırına say (D6-2 ile birlikte çözülür).

Sağlam çıkanlar:
- Ödüllü reklam ödülü yalnız Google'ın imzalı sunucu çağrısıyla veriliyor; istemci kendi kendine ödül yazamıyor (`routes/ads.ts`, `adWatches.ts`).
- Savaş sonucu istemciden alınmıyor: sunucu komutları kendi motorunda yeniden oynatıyor, geleceğe ya da geçmişe yazılan emri reddediyor (`siege.ts` `addCommands`).
- Aynı isteği aynı anda 5–8 kez göndermek hiçbir şeyi çoğaltmıyor: filo, üretim, iptal, hoş geldin kutusu, toplama, savaş onayı ve savaş bitişi denendi. Eksi, kesirli ve aşırı büyük sayılar reddediliyor; başkasının savaşı bitirilemiyor (404).

### D7. Zaman ve çevrimdışı

Sağlam çıkanlar:
- 24 saat duruş, 3 gün sonra Sessiz Uzay, geri dönüş ve kalkan/koruma bitişi testleri geçiyor (58 test). Telefon saatinin yanlış olması sayaçları bozmuyor: süreler sunucu saatine göre çiziliyor.

### D8. Para, hukuk, mağaza kuralları

- **`D8-1` [Kritik, yanlış] Kullanım Koşulları, İade ve Fiyat sayfaları satılan elması hiç anlatmıyor**
  Android uygulaması Google Play üzerinden, web sitesi de Polar ve Shopier üzerinden elmas satıyor; elmas ilerlemeyi hızlandırıyor. Canlı yasal sayfalar ise yalnız 'gezegen görünümü' satıldığını, satıcının Polar olduğunu ve satın alımın oyun avantajı vermediğini yazıyor. Elmasın iadesi, Google Play'in satıcı rolü, iade edilen elmasın geri alınması ve harcanmış elmas hiç geçmiyor. Ayrıca koşullar oyunu 'sezonluk' diye tanımlıyor ve ilerlemenin sıfırlanabileceğini söylüyor; v2'de sezon yok. Ödeme yapan oyuncuya yanlış bilgi verilmiş oluyor.
  - **Kanıt:** Canlı sayfalar okundu (21 Aralık 2026): `kullanim-kosullari.html` ve `iade-politikasi.html` 'Son güncelleme: 27 Eylül 2026', `fiyatlar.html` elmas içermiyor. Canlı web fiyat adresi (`/api/skins/polar-pricing`, 22 Aralık) altı elmas paketini 1,19–119,99 € ile satışta gösteriyor. Kod: `gemStore.ts` 6 elmas paketi, `revenuecat.ts` teslim ve iade. Yalnız Gizlilik Politikası (18 Aralık) elması anlatıyor.
  - **Öneri:** Üç sayfayı v2'ye göre yeniden yaz: elmas paketleri ve fiyatları, Google Play satın alma ve iade yolu, iade edilince elmasın geri alınması, sezonsuz kalıcı üs. İngilizce ve Türkçe sürümü birlikte güncelle; metni bir hukukçuya okut.

Sağlam çıkanlar:
- Google Play ödemesi çift teslim etmiyor: webhook ve anlık eşitleme aynı sipariş numarasında birleşiyor, iade önce gelirse teslim edilmiyor, iade elması geri alıyor (`revenuecat.ts`, kod okundu).
- Gizlilik Politikası güncel: elmas, RevenueCat, Meta SDK, AdMob ve izin akışını anlatıyor; hesap silme sayfası ve uygulama içi silme yolu var.
- Rastgele içerikli satın alım (kutu, çekiliş) yok; altı elmas paketinin hepsinde alınan miktar belli (`gemStore.ts`).
- Reklam sınırları (saatte 3, günde 10, ödül başına günlük) ve geri dönüş bonusunun net kayıp tavanı testlerle doğrulandı (12 test).

### D9. Bot gizliliği

- **`D9-1` [Kritik, yanlış] Herkese açık oyun dosyasında bot izleri var**
  Oyunu tarayıcıda açan herkes şu izleri bulabilir: liderlik cevabında `you.isBot` alanı, altı dilde `botIneligible` metni, galaksi ayarlarında `botSlots:100` ile botlar için ayrılmış halka (`strata.bot` 0,58–0,65) ve herkesin indirebildiği yönetici panelinde 'Bot ve admin hesapları hariç' yazısı, altı dilde 'Sunucu oynuyor' yönetici metni. Halka bilgisi en ağırı: v2'ye aynı kodla bot eklenirse, gezegenin merkeze uzaklığına bakan biri botu ayırabilir. Bu, 28 Ekim'deki kilitli kararı bozuyor.
  - **Kanıt:** Canlı siteden indirilen 133 JS dosyası tarandı: `index-BnwM613x.js`, `GalaxyView-tRxftWVt.js`, `AdminPanel-Y0xonmld.js`. Sunucu: `routes/galaxy.ts:588` alanı her cevapta gönderiyor. Kod: `player.ts` `joinSeason` 'SERVER' koltuğunu yalnız bu halkaya veriyor.
  - **Öneri:** `isBot` alanını ve `botIneligible` metnini sil; sunucu uygun olmayan hesaba genel bir cevap versin. Bot adreslerini oyuncularla aynı halkaya karıştır, `botSlots` adını istemci paketinden çıkar. Yönetici panelini ayrı, girişe bağlı bir dosyaya al.

Sağlam çıkanlar:
- `/health` (bot sayısını içerir) dışarıya kapalı: canlı adres 403 döndürüyor.

### D10. Okunabilirlik ve dokunma

- **`D10-1` [Önemli, sorun] Savaş hazırlığında yönerge ekranın en altında, gemiler düğmelerin arkasında**
  İlk savaşta ne yapılacağını söyleyen tek satır ('Saldıracağın meydana dokun', 'Batı meydanı · onaylarsan yön kilitlenir') ekranın son 12 pikselinde duruyor. Gemi dizerken düşman filosu ekranın üst kenarında yarım kalıyor. Savaş başlayınca kendi Nişancı'n kapsül düğmelerinin, düşman Nişancı'sı güç çubuğunun arkasında kalıyor; eğitim ise tam o düşmana dokunmanı istiyor.
  - **Kanıt:** 350×812 ekranda ölçüldü: yönerge y=800, yükseklik 12 px, ekran 812 px. Ekran görüntüleri b10, b12, b13a, b15 (düşman y=0–20).
  - **Öneri:** Yönergeyi düğme satırının üstüne taşı. Kamerayı alt ve üst panellerin yüksekliği kadar içeri çek; iki filonun tamamı panellerin arasında görünsün.

- **`D10-3` [Önemli, sorun] Araştırma kartlarında fiyat ve süre üst üste biniyor**
  350 px genişlikte araştırma kartının alt satırında kristal, döteryum ve süre sığmıyor. '10K', '100' ve '30 dk' iç içe geçiyor, süre sağdan kesiliyor; Bombacı ve Avcı'da '120K 1,2K 4 sa' hiç okunmuyor. Atölye'de 'Lv 1' yazısı sürenin üstüne biniyor ('30 dk 00 sn1'). Tersane kartında dayanıklılık, hasar ve süre de bitişik.
  - **Kanıt:** Yerel canlı kopya, 350×812, KM5 hesap; ekranlar d_arast, d_atolye, d_ordu.
  - **Öneri:** Süreyi üst satıra al ya da fiyatı iki satıra böl. '30 dk 00 sn' yerine '30 dk' yaz. Kartları en uzun değerle (120K, 1,2K, 4 sa) ve altı dilde otomatik ekran testine ekle.

- **`D10-2` [Küçük, sorun] Bazı dokunma alanları ve yazılar çok küçük**
  Yerleştirme onayı 29×29, gemi kartındaki bilgi düğmesi 32×32, savaşta 'Geri çekil' 28 px ve 'Savaşı bitir' 28 px yüksekliğinde. Mağaza kartlarındaki dayanıklılık, üretim ve kapasite sayıları 10,9 px ve ne oldukları yalnız simgeyle anlatılıyor (örnek: '2.400' ve '64').
  - **Kanıt:** 350×812 ekranda DOM ölçümü. Apple 44, Google 48 px dokunma alanı öneriyor.
  - **Öneri:** Görüntüyü büyütmeden dokunma alanını en az 44 px'e çıkar. Kart sayılarına basılı tutunca adı çıksın ya da ilk kullanımda kısa etiket koy.

- **`D10-4` [Küçük, sorun] Almancada ordu sekmeleri ve gemi adı sığmıyor**
  350 px genişlikte 'FORSCHUNG' ve 'REPARATURWERFT' sekme yazıları birbirinin üstüne biniyor. Nişancı'nın Almanca adı 'SCHARFSCH…' diye kesiliyor.
  - **Kanıt:** Yerel canlı kopya, dil Almanca, arayüz %100; ekranlar de_ordu ve de_arast.
  - **Öneri:** Almancada kısa sekme adları kullan ('LABOR', 'REPARATUR'). Ordu ekranını altı dilde otomatik taşma testine ekle.

- **`D10-5` [Küçük, eksik] Filo gönderme kartındaki sayıların adı yok**
  Gemi kartında dört sayı alt alta ve etiketsiz duruyor (63 / 310 / 920 / 0,2). Döteryum ve süre aynı ekranda iki kez yazıyor; filonun ne kadar ganimet taşıyabileceği ise hiç yazmıyor.
  - **Kanıt:** Boş üsse baskın ekranı, KM5 hesap; ekran c07.
  - **Öneri:** Sayıların yanına kısa ad ya da simge koy. Tekrarlanan döteryum ve sürenin yerine 'Taşıma: 48K' yaz.

### D11. Dil bütünlüğü

- **`D11-1` [Önemli, yanlış] Boş üslerin adı her dilde İngilizce**
  Galaksi haritasında ve bildirimlerde 'Neutral T1-07' yazıyor. Türkçe, Almanca, Fransızca, İspanyolca ve Japonca oyuncu da aynısını görüyor. 'T1' ve '07' oyuncuya bir şey söylemiyor.
  - **Kanıt:** Türkçe ekranda c02'de görüldü. Ad sunucuda sabit yazılıyor: `services/v2/neutral.ts`; `raidPush.ts` ve baskın başlıkları bunu olduğu gibi kullanıyor.
  - **Öneri:** Sunucu yalnız tür ve numara göndersin, adı istemci çevirsin: 'Terk edilmiş üs 7 · KM 2'. Bildirim metninde de aynı çeviri kullanılsın.

- **`D11-2` [Küçük, yanlış] Atölyede 'Lv' her dilde İngilizce**
  Parça kartları ve parça penceresi seviyeyi 'Lv 1' diye yazıyor; oyunun geri kalanı Türkçede '1. Seviye' ya da 'Sv.' kullanıyor. Uçuş çubuğunda '17 araç', gönder düğmesinde '17 gemi' yazması da aynı türden bir tutarsızlık.
  - **Kanıt:** `ArmySheet.tsx:312, 364`, `PartDialog.tsx:39` sabit metin; ekranlar d_atolye, c07, c08.
  - **Öneri:** Çeviri anahtarı kullan. Gemi için tek kelime seç.

- **`D11-3` [Küçük, yanlış] Aynı üs için dört ayrı ad**
  Boş üs haritada 'Tarafsız · 1. kademe', kartta 'Boş üs', saldırı ekranında 'Terk edilmiş üs', eğitimde 'düşman karakolu' diye geçiyor. Oyuncu bunların aynı şey olduğunu anlayamıyor. 'Boş üs' ayrıca yanlış: içinde savunma filosu var.
  - **Kanıt:** Ekranlar c06 ve c07; `base2.ts` eğitim metinleri. Garnizon: `neutral.ts`.
  - **Öneri:** Tek ad seç ('Terk edilmiş üs'), D11-1'deki çeviriyle birlikte her yerde kullan.

Sağlam çıkanlar:
- v2 metin dosyasının 674 anahtarı altı dilde eksiksiz; yer tutucular ve sayılar İngilizceyle aynı (betikle karşılaştırıldı).

### D12. Geri bildirim ve hata durumları

- **`D12-1` [Önemli, eksik] Oyunun içinde kuralları anlatan hiçbir yer yok**
  v2 menüsünde Rehber ve yardım bölümü kapalı. Eğitim bitince oyuncu kalkanın nasıl geldiğini, ganimetin neye göre hesaplandığını, kupanın nasıl kazanıldığını, sessiz uzayı ya da kapsül sınırını hiçbir yerden okuyamıyor.
  - **Kanıt:** Yerel canlı kopyada menü açıldı: Liderlik, Ödüller, Mağaza, Envanter, Topluluk, Destek ol, Ayarlar. Kod: `MenuPanel.tsx` yardım bölümü `!seasonless` şartıyla gizli.
  - **Öneri:** Menüye kısa bir 'Nasıl çalışır?' sayfası ekle: kalkan, ganimet, kupa, onarım, çevrimdışı üretim. Her biri 2–3 cümle ve kuraldan okunan sayılar.

- **`D12-2` [Önemli, eksik] Saldırının kalkanı kısalttığı söylenmiyor**
  Kalkanlı oyuncu saldırıp filosunu dizince kalkanından 3 saat gidiyor. Saldırı ekranında, hedefin üstündeki savaş çağrısında ve filo dizme ekranında bunun tek kelimesi yok. Yalnız Ölüm Yıldızı ve radyasyon bombası panellerinde uyarı var. Eski oyunda saldırıdan önce onay isteniyordu. Oyuncu kaybını sonradan fark ediyor.
  - **Kanıt:** Kod: `siege.ts:116` `shieldAfterOwnAttack`, `trophies.ts` ilk adım 3 saat. `ownShield` metni yalnız Ölüm Yıldızı ve radyasyon bombası panellerinde (`FocusPanel.tsx:1455`, `RadiationBombControls.tsx:193`); `BaseLaunchSheet.tsx`, `OrbitCall.tsx`, `LiveRaidScreen.tsx` içinde kalkan hiç geçmiyor.
  - **Öneri:** Kalkan varken gönder düğmesinin üstünde tek satır göster: 'Savaşı başlatırsan kalkanın 3 saat kısalır (kalan 5 sa 12 dk)'.

- **`D12-3` [Önemli, eksik] Onarım düğmesi fiyatını ve süresini söylemiyor**
  Tamirhane yalnız '4 yaralı gemi' ve 'Yaralıları onar' gösteriyor. Ne kadar kristal, döteryum ve süre gideceği basmadan önce görünmüyor. Kristali yetmeyen oyuncu da bunu ancak kapalı düğmeden öğreniyor.
  - **Kanıt:** Ekran d_tamir; `ArmySheet.tsx:201-207` ücret ya da süre çizmiyor, oysa `startRepair` ikisini de hesaplıyor.
  - **Öneri:** Düğmenin üstüne fiyat ve süre satırı koy (yeniden yapım satırındaki `CostLine` burada da kullanılabilir).

- **`D12-4` [Önemli, yanlış] Bağlantı kopunca verilen emir sessizce kayboluyor**
  İnternet yokken gemi üretimi başlatılınca oyun 'Bağlantı koptu, yeniden deneniyor' diyor ama emri yeniden denemiyor. Üretim başlamış gibi sayaç işlemeye devam ediyor. Bağlantı gelince gemi ve sayaç hiçbir açıklama olmadan siliniyor. Metroda ya da asansörde oynayan oyuncu bunu 'gemim kayboldu' diye görür. Bağlantı yokken açılan ekranlardaki resimler de bağlantı gelince geri yüklenmiyor.
  - **Kanıt:** Yerel canlı kopyada ağ kesilerek denendi: 1 Sürü sıraya girdi (sırada 5, 28 sn), 8 saniye saydı, bağlantı gelince sıra boşaldı ve 200 kristal geri geldi. Kod: `useBaseCommand.ts` hata dalında tekrar deneme yok. Ekranlar off_1, off_2, off_3.
  - **Öneri:** Ağ hatasında emri gerçekten tekrar dene (emre tek seferlik kimlik ver, sunucu ikinciyi yok saysın). Tekrar denemeyeceksen hemen geri al ve 'Bağlantı yok, emir gönderilmedi' yaz. Kopukluk süresince üstte kalıcı bir 'Çevrimdışı' işareti tut.

- **`D12-5` [Önemli, eksik] Savaş kaydı ganimeti ve kaybı göstermiyor**
  Savaş Kayıtları satırında yalnız yıldız, yüzde ve zaman var. Kaç kaynak kazandığın, kaç gemi kaybettiğin ve kupa değişimi yok. Saldırıya uğrayan oyuncu için 'karşı saldır' düğmesi de yok. 16 Aralık incelemesinde yazılmıştı, hâlâ açık.
  - **Kanıt:** Boş üsse yapılan baskından sonra 'Savaş kayıtları' açıldı: 'Neutral T1-07 üssüne saldırdın · 3 yıldız · %100 · İzle'. Aynı savaşın 50,1K ganimeti yalnız Sinyaller'de görünüyor. Ekran k_kayit.
  - **Öneri:** Satıra ganimet, kayıp ve kupa ekle. Savunma satırına saldıranın üssüne götüren bir düğme koy.

Sağlam çıkanlar:
- İlk açılıştan ilk zafere kadar eğitim yerel canlı kopyada takılmadan oynandı: yapım, üretim, kayıt, ilk savaş, sonuç ekranı.
- Kayıtta üs ve filo eğitimden gerçek galaksiye aynen taşındı (kaynaklar 611/390/50, 499 elmas).
- 16 Aralık'taki yanlış 'kaynak kaybolacak' uyarısı düzelmiş: v2 madenciliği artık üs deposuna bakıyor (`collect.ts` `haulAtBase`).

### D13. Kararlılık ve performans

- **`D13-1` [Önemli, sorun] İlk açılışta yükleme göstergesi yok**
  Orta seviye telefonda siteyi ilk kez açan oyuncu 3 saniye boyunca yalnız siyah ekran ve çerez kutusu görüyor. Sonra 5 saniyeden uzun süre bulut görüntüsü geliyor; ne yüzde var ne yazı. Oyun hazır mı, takıldı mı belli değil. İlk ziyarette kaybın en yüksek olduğu an bu.
  - **Kanıt:** Canlı sitede ölçüldü: 350×812, 10 Mbit/s, 4 kat yavaşlatılmış işlemci. 0,8–2,5 sn siyah; 3,5–8 sn bulut; 12. saniyede oyun hazır. İlk yüklemede toplam 8,3 MB iniyor, bunun 4,6 MB'ı resim. Kare dizisi pf.png.
  - **Öneri:** Siyah ekranın yerine hemen logo ve ilerleme çubuğu koy, bulutun üstüne 'Üssün hazırlanıyor %…' yaz. Sonra eğitimin ilk ekranında gerekmeyen resimleri ertele.

- **`D13-2` [Küçük, sorun] Oyuncuya gerekmeyen kod da yayında**
  Yönetici paneli (493 KB) herkesin indirebileceği dosyalar arasında. Ana dosya 2,3 MB (sıkıştırılmış 759 KB). Yönetici verisi korunuyor, yani sızıntı yok; ama panelin metinleri D9-1'deki bot sızıntısının kaynağı.
  - **Kanıt:** Canlı siteden inen 133 dosya ölçüldü; `AdminPanel-Y0xonmld.js`. Yönetici adresleri girişsiz 401 dönüyor.
  - **Öneri:** Yönetici panelini ayrı, giriş isteyen bir adrese taşı. Bu hem D9-1'i hem boyutu çözer.

Sağlam çıkanlar:
- Canlı sitede ilk açılışta ve yerel oyunda JavaScript hatası çıkmadı; ilk çizim 0,6–0,7 saniye.
- Yönetici, ölçüm ve gizli dosya adresleri dışarıdan kapalı (401/403); güvenlik başlıkları (CSP, HSTS, nosniff) yerinde.

## 4. Doğrulanmadı

Bunlara dışarıdan ya da yerelden bakarak kesin cevap verilemedi. Bulgu sayılmazlar.

- **Botlar v2'de çalışıyor mu? (düzeltme, 22 Aralık)** Hayır. Worker v2 modunda bot sweep'ine hiç ulaşmıyor (`worker/loop.ts:275`, `if (this.v2)` erken dönüyor); `BOTS_ENABLED` açık olsa da v2 galaksisine bot girmez. İlk raporda yazan 'eski tip komutan girebilir' uyarısı yanlıştı. Sonucu: v2'de bugün bot yok, `strata.bot` halkası boş; D9-1'deki halka riski v2'ye bot eklendiği gün başlar.
- **Gerçek telefonda kare hızı ve ısınma.** Ölçümler bilgisayarda, telefon boyutunda bir tarayıcıda yapıldı. Orta seviye bir Android telefonda ölçülmeli.
- **Google Play'den gerçek satın alma ve gerçek reklam.** Sunucu kuralları testlerle doğrulandı; mağaza ve reklam ağının kendisiyle uçtan uca deneme yapılmadı.
- **Hukuki metinlerin yeterliliği.** Eksik ve çelişkili yerler D8-1'de yazıyor. Yeni metnin hukuken yeterli olup olmadığına bir avukat karar vermeli.
- **Savaş dengesi oranları (D5-1).** Az sayıda tekrarla ve kapsülsüz ölçüldü. Yönü gösterir, kesin oran vermez. Uzun denge simülasyonu istenmeden çalıştırılmadı.

## 5. Defter (komutlar, ortam, ara bilgiler)

- Canlı commit'in kopyası: `/tmp/claude-1000/s/353698453445/scratchpad/live` (`git archive 1374c822`). Reboot siler, yeniden üretilebilir.
- `f7ddfd39` ile `1374c822` arasında `packages/` ve `apps/server` farkı yok (web-only iki commit).

### İpuçlarının sonucu

- [x] Modüller boş üsse karşı takılmıyor: doğru, D2-1.
- [x] Onarım ile yeniden yapım fiyatı tutarsız: D5-2.
- [x] Kendi kalkanını kısaltma cezası hep ilk basamakta: D2-3, oyuncuya söylenmemesi D12-2.
- [x] `Neutral T1-01` çevrilmeden gidiyor: D11-1.
- [x] Depoya sığmayan ganimet kayboluyor; savaş sonrası ekran bunu söylüyor (`base2.ts` `noRoom`, `fits`). Sorun değil.
- [x] Girdap ile EMP aynı değil: Girdap atışı yavaşlatır, EMP silahı susturur. İkisi de tek başına filo olarak kazanamıyor, çünkü destek gemileri.
- [x] Depo tavanı yükseltme fiyatlarına yetiyor. Döteryum deposunun sınırı ise hiç dolmuyor: D3-3.
- [x] Taşıma kapasitesi aynı seviyedeki dolu üssün %56–83'ünü alıyor; KM2'de yalnız %22'sini.

### Ek işlerin bulguları (22 Aralık)

- **Klan kurma düğmesi (iş 3).** Kök neden sunucuda: `creationState` kaynağı üs belgesinden okuyordu; kaynaklar gezegen satırında durur, belgede hep 0 yazar. Bu yüzden canlıda hiçbir v2 oyuncusu klan kuramıyor (`8e74343d`, 20 Aralık'tan beri). Düzeltildi. Sayfa ayrıca üssün canlı kaynağını okuyor, eksik kaynağı kırmızı gösteriyor ve geçersiz ad veya etiketi düğmenin üstünde adıyla söylüyor.
- **Aynı türden hata, Ödüller.** Kazanılan savaş ve biten Komuta Merkezi ödül listesini yeniden okutmuyordu; hak edilen ödül bir süre kilitli kalıyordu. Düzeltildi. Üs belgesini doğrudan okuyan öbür yerlerin hepsi yalnız bina, araştırma veya elmas okuyor; onlarda sorun yok.
- **AdMob geliri (iş 4).** Canlıda bugüne dek 2 reklam izlendi, ikisi de tek hesaptan, ikisinin de ödülü verildi. Zincir çalışıyor. 16 gerçek üssün 6'sı uygulamadan giriyor. `app-ads.txt` yayında ve yayıncı numarası doğru.
- **Reklam akışı (iş 1).** Durum düğmenin içinde yaşıyor: reklam işi bitirince düğme kalkıyor, ödül hiç gösterilmiyor. Doğrulama beklerken yazı yok. Mesaj gerçek ödülü değil düğmenin adını söylüyor. **Yapıldı:** uygulama genelinde tek reklam penceresi (`ui/AdWatch.tsx`). Reklam yüklenirken "Reklam hazırlanıyor" der ve vazgeçilebilir; 20 saniyede yüklenmeyen reklamı bırakır. Reklam kapanınca "Ödülün doğrulanıyor" der, oyuncu oyuna dönebilir. Ödül gelince sunucunun gerçekten verdiği şeyi resmi ve sayısıyla gösterir; düğme ekrandan kalksa da pencere açılır.
- **Ödüller simgesi ve bedava elmas (iş 2). Yapıldı.** Hediye simgesi bekleyen ödül olmasa da sağ üstte durur. Bedava elmas iki yerde: mağaza rafındaki kart ve Ödüller sayfasında kendi satırı (`screens/FreeGems.tsx`). İkisi de kalan hakkı sayar ("2/3 hak"). Hak bitince kart kaybolmaz, 0/3 ve yeni hakkın süresini gösterir (19 Aralık'taki "hak bitince kart raftan kalkar" kararının yerine geçer). Yalnız reklam açılabilen Android uygulamasında görünür.

### Kendi işimin incelemesi (22 Aralık)

- **Yanlış kural metni, düzeltildi.** "Nasıl çalışır?" sayfası ve Wiki, kalkanın her savaşta 3 saat kısaldığını söylüyordu. Sunucu yalnız oyuncuya saldırıda kısaltır; terk edilmiş üs kalkana dokunmaz (`siege.ts` `commitRaid`). Altı dilde düzeltildi, testi var.
- **Yayın sırası.** `feat/battle-feel` 22 Aralık'ta canlıya ayrı çıkıyor. Bu dal push veya yayından önce `origin/master` ile birleştirilmeli. Korunacaklar: bir baskında en çok 3 farklı kapsül (`RAID_CAPSULE_KINDS`), `Shot` için `LIFTOFF`, `SkillPick` `most`, `lib/sound.ts` ve `lib/haptics.ts`. Bizim yayınlanmamış geçişimiz `0286_v2_shipyard_levels`.
- **Owner kararı (22 Aralık): yayın onayı.** "Detaylıca review yap ve düzeltmeler bitince, öbür oturum yayınını yapsın, sonra sen de onun üstüne yayınla." Sıra: (1) işi commit'le, (2) öbür yayının bitmesini bekle, (3) `origin/master` ile birleştir, (4) birleşik kodda tipler, lint ve tam testler, (5) push, (6) geçiş 0286'nın canlı yedeğin kopyasında provası, (7) rolleri tek tek yenile, sonra web + OTA, (8) `verify-ota.py`. nginx dosyası da değişti (eski Wiki adresleri), ayrıca kurulmalı.
- **Birleştirme ve tam testler (22 Aralık).** Canlıdaki `a023e34c` birleştirildi; iki çakışmada iki tarafın eklemesi de korundu. Tipler ve lint temiz. Kurallar 4783, web 14.779 ve sunucu 7351 test geçti. Web'de 7 test eski beklentiyle kırmızıydı (reklam penceresinin düzeneği, "gemi" sözcüğü, kayıpların gemi olarak sayılması); düzeltildi ve geçti. Kalan 3 kırmızı v1 kodunda ve bu işle ilgisiz: `power-range` rastgele tohumlu, `bots-guard` ile `probe-defence` tek başına geçiyor.
- **Yayınlandı (22 Aralık, 10:45–10:49 UTC): `4fc46120`.** Geçiş 0286 önce canlı yedeğin kopyasında denendi, sonra canlıda koştu: dört üssün Tersane sayısı düştü (4→2, 5→3) ve toplam 30.000 kristal geri verildi. Dört rol sağlıklı, hata kaydı yok. `verify-ota.py` geçti; eski Wiki adresleri yeni ana sayfaya gidiyor. Geri dönüş dosyaları: `~/releases/review-4fc46120259c`.
