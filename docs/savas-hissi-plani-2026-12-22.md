# Savaş hissi planı — 2026-12-22

Dal: `feat/battle-feel` (worktree `blindspace-battle-feel`, taban `da927414`). Kapsam: Formasyon + Meydan + Kuşatma.

## Owner kararları (2026-12-22)

1. Titreşim izni bir sonraki AAB'ye kalır; v22 yüklendi.
2. Son ölümde yaklaşık 0,5 sn ağır çekim: olsun. Yalnız görüntüde; kurallar ve sunucu saati değişmez. Aşama 3'te yapılır.
3. Zafer/yenilgi müziği ve yoğunluk katmanları: şimdilik geçildi. Owner parça bulunca bakılacak.
4. Aşama 1 ayrı dalda yapılır.

Owner (aynı gün, sonra): "Tüm aşamaları bitir öyle test edicem". Aşama 2–4 ara test beklenmeden yapılır, test en sonda.

## Aşamalar

| Aşama | İçerik | Durum |
| --- | --- | --- |
| 1 Temel | Titreşim izni, ses önceliği, kadraj, ölen seçim, bitiş sesi | kodlandı, owner testi bekliyor |
| 2 Ağırlık | Vuruş bantları, gemi boyuna göre ölüm, yerleştirme hissi, ses çeşitleri | kodlandı, owner testi bekliyor |
| 3 Büyük anlar | Meydanın kazanılması, yıldız, Komuta Merkezi, son ölümde ağır çekim, Muhafız kubbesi | kodlandı, owner testi bekliyor |
| 4 Atmosfer | Savaş uğultusu | kodlandı, owner testi bekliyor (müzik owner'ın parçasına bağlı) |

## Aşama 1: bulgu → çözüm

- **Titreşim hiç çalışmıyordu.** Android manifestinde `VIBRATE` izni yoktu; WebView `navigator.vibrate` çağrısını sessizce yutuyor. İzin eklendi, OTA ile gelmez. (GF-14)
- **Patlamalar yarıda kesiliyordu.** Aynı anda 6 ses sınırı vardı ve en eski ses kesiliyordu. `lib/voices.ts`: en çok 20 ses, üç öncelik sırası; önce kalabalığın sesi (atış, metal) yer verir. Kesilen ses 40 ms'de söner. (AU-05)
- **Yerleştirme sesi dakikada bir kez çalıyordu.** Dokunma sesleri tek `key` paylaşıyordu, `key` 60 sn susturur. Kaldırıldı. (GF-01, GF-03)
- **Ses yönü meydanda yanlıştı.** Yön izometrik hesaplanıyordu; meydan dik görünür. Yön artık kameranın kendi izdüşümünden gelir.
- **Filonun arka yarısı kartların altında açılıyordu.** `battleShot.ts` HUD'u ölçer, `battleView.ts` boş kalan alanı kadrajlar: dizilişte şerit butonların hemen üstünde, meydanda iki filo bütün, kuşatmada üs ve gelen filo birlikte. (GF-13)
- **Ölen gemiler seçili kalıyordu** ("SÜRÜ ×12", kart ×0). Ölen seçimden düşer; hepsi ölünce seçim kapanır.
- **Yenilgide kutlama sesi çalıyordu.** Ekranların kendi `rankup` sesi kaldırıldı; sonucu yalnız `BattleResult` söyler.
- **Meydanda yenilince 3,2 sn boş ekran kalıyordu.** Roket yoksa bekleme 1,2 sn.

### Ses ölçümü

Aynı savaş (KM5, tüm gemi türleri, oyuncu emri yok), kod kurallarıyla hesaplandı; dinleme testi değildir.

| | Eski | Yeni |
| --- | --- | --- |
| Meydan: gemi patlamasının duyulan kısmı | %25 (72 sesin 68'i kesildi) | %96 (14'ü kesildi) |
| Kuşatma: büyük yıkım sesinin duyulan kısmı | %45 (28 sesin 24'ü kesildi) | %100 (hiçbiri) |
| Aynı anda en çok ses | 6 | 20 (ortalama 10) |
| Karışımın tepe değeri (kırpılma yok) | 0,79 | 0,78 |

## Açık

- Titreşim ayarı eklendi (owner, 2026-12-22: "evet"): Ayarlar'da "Titreşim" anahtarı, cihazda saklanır, varsayılan açık. Oyundaki her titreşim `lib/haptics.ts` içindeki `vibrate` üzerinden geçer. Titreşimi olmayan cihazda anahtar görünmez. (GF-14)
- Telefonda 20 sesin işlemci maliyeti ölçülmedi; S22 testinde bakılacak.
- `blindspace-astera-v2` içinde başka oturumun kaydedilmemiş değişiklikleri var (`BattleHud.tsx`, `LiveRaidScreen.tsx`). Birleştirmede `LiveRaidScreen.tsx` elle kontrol edilmeli.

## Aşama 2–4: tasarım (not defteri)

Okunan ilkeler: GF-03, GF-05, GF-06, GF-14, GF-15, AU-02, AU-03, AU-04, AU-05, UI-08.

Ölçümler:
- Meydan vuruşları (3 savaş, 2714 vuruş): eşik 0,06/0,15 ile %51 "ağır". 0,10/0,30 ile %37 hafif, %49 orta, %14 ağır. Sürü mermisi 0,177 (orta), Mızrakçı ortancası 0,317 (ağır).
- Savaş seslerinin enerjisinin %85–94'ü 150 Hz altında. Telefon hoparlörü bu bandı çok az çalar. Yeni çeşitler orta bant katmanıyla kurulur (AU-03).

| Parça | Karar |
| --- | --- |
| 2a Vuruş bantları | Eşik 0,10/0,30. Ağır vuruş daha büyük, kendi sesi var (`hitHeavy`). |
| 2b Ölüm | Boya göre üç ses: `boomLight`, `boomShip`, `boomHeavy`. Benim gemim daha pes, düşmanınki daha tiz. |
| 2c İniş | Gemi konunca motorla iner, toz kalkar, boya göre ses ve titreşim. |
| 2d Sürükleme | Şerit üstünde kart resmi yerine geminin 3D modeli. |
| 2e Çeşitler | Sık çalan sesin 3–4 çeşidi; aynı çeşit arka arkaya çalmaz. |
| 3a Son ölüm | 0,5 sn ağır çekim, yalnız görüntüde. Görüntü sunucu saatinden en çok 0,4 sn geride kalır, sonra yetişir. |
| 3b Meydan kazanıldı | Kamera sahada kalır, başlık gelir, sonra kuşatma açılışı. |
| 3c Yıldız | Yıldız ekranın ortasında çakılır, puan kutusuna uçar. Her yıldızda ses tizleşir (AU-04). |
| 3d Komuta Merkezi | Zincirleme patlama, uzun titreşim, başlık. |
| 3e Muhafız kubbesi | Boşta yalnız alt kenar sırası; vurulunca plakalar yanar. |
| 4 Uğultu | Uzak savaş uğultusu döngüsü; şiddeti savaşın yoğunluğunu izler. Müzik katmanı yok (owner kararı 3). |

### VFX briefleri

- **İniş (`blownOut`).** Dünyada: gemi motorlarıyla fren yapar, jetler sahanın tozunu altından dışarı üfler. Asset: `SMOKE` (`t-smoke01`). Neden: yerde alçaktan yayılan toz "buraya ağır bir şey indi" der; halka ve ışık demeti kaldırıldı.
- **Komuta Merkezi (`coreChain`).** Dünyada: reaktör delinir, depolar gövde çevresinde 0,34, 0,60 ve 0,86 sn'de art arda patlar, sonuncusu en büyüktür. Asset: `BOOM` (Space Combat Kit `explosionanimated`) ve parçalar. Neden: reaktör yalnız bu binada var; ödülün alındığını tek patlama anlatmıyordu.
- **Muhafız kubbesi (`TauntRings`, `domeHits.ts`).** Dünyada: atış kubbenin kenarında durur, değdiği plakalar 0,35 sn yanar. Asset: `guardian-dome.glb` plakaları. Neden: boşta üst üste binen kubbeler gemileri örtüyordu; şimdi yalnız alt plaka sırası görünür.

### Kayıtta bulunup düzeltilenler (KM5 laboratuvarı, 350×812)

- Kamera açısı, "Meydan kazanıldı" yazısı dururken kuşatma açısına dönüyordu. `raidPose(live, won)` yazı bitene kadar meydan açısını tutar.
- İniş tozu geminin üstüne biniyordu; şimdi gövdenin kenarından başlar.
- Yıldız kutuya konunca bir an kayboluyordu (iki giriş animasyonu üst üste); şimdi yerinde yaylanır.
- Kuşatmada üs ekranın sol kenarına sıkışıyordu (Komuta Merkezi x = 44 px). Şimdi kenardan en az ekranın beşte biri kadar içeride.

### Ses ölçümü (aynı KM5 savaşı, hesaplanan karışım)

| | Aşama 1 | Aşama 4 |
| --- | --- | --- |
| Toplam seviye | -14,8 dB | -15,1 dB |
| 150 Hz altı | -16,3 dB | -18,9 dB |
| 300–3000 Hz (telefon hoparlörünün çaldığı bant) | -26,4 dB | -21,4 dB |
| Tepe değer (kırpılma yok) | 0,78 | 0,82 |

Aynı savaşta gemi patlamalarının %96–100'ü sonuna kadar duyulur. Ağır vuruş sesi 53 kez, hafif top 305 kez çalar. Uğultu döngüsünün birleşme yerindeki fark, uğultunun kendi seviyesinin %19'u kadardır; kulakla dinlenmedi.

### Sınırlar

- Laboratuvar sayfası ses karıştırıcısını açmaz, bu yüzden savaş kaydı sessizdir. Karıştırıcı ses sayfasında gerçek tarayıcıda denendi: 59 dosya yüklendi, uğultu döngüye girdi.
- Ağır çekim laboratuvar savaşında yalnız meydanın son ölümünde görüldü; o savaşın kuşatması süre dolunca bitti.
- Tekrar izlemede (`ReplayScreen`) meydan kazanılınca kamera üsse gitmez, izleyici kendisi kaydırır. Önceden de böyleydi, değiştirilmedi.

### Son doğrulama (2026-12-22)

- Tüm web testleri: 14636 geçti, 1 kaldı. Kalan test eskiydi: Komuta Merkezi'nin zincir patlamasının iki ek sesini beklemiyordu. Beklenti güncellendi; ilgili beş ses ve savaş test dosyası geçti (81 test). Tüm takım bu düzeltmeden sonra yeniden koşulmadı.
- Tip kontrolü ve değişen dosyaların lint'i temiz.
- Laboratuvar kaydı (350×812): iniş tozu, meydanın kazanılması, kuşatma açılışı ve yenilgi ekranı görüldü. S22'de denenmedi.
- Titreşim ayarı: yeni testler önce kaldı, sonra geçti (14 ilgili dosya, 215 test). Tip kontrolü ve lint temiz. Üretim derlemesinde anahtar açılıp kapatıldı, seçim cihazda saklandı.
- Gerçek sunuculu savaş (yerel API, üretim derlemesi, KM 8 filosu ile KM 5 nötr üs, 113 sn): meydan kazanıldı, üç yıldız geldi, 14 ara kayıt, başlangıç ve bitiş istekleri 200 döndü. 2384 ses çaldı, aynı anda en çok 19; uğultu bir kez başladı. Ses kulakla dinlenmedi.
- Gözlem: kamera kuşatma açılışında filo ile Komuta Merkezi'ni birlikte kadrajlar, sonra oyuncunundur. Oyuncu dokunmazsa üssün bir köşesi savaş boyunca ekranın dışında kalabilir. Owner testinde bakılacak.

## Owner isteği: 3 kapsül sınırı ve füze kamerası (2026-12-22)

Owner: "1. Savaş'a max 4 farklı kapsül ile gidilebilsin. 2. Savaş bittiginde kapsül füzesi havalanırken -> kamera kapsül füzesine otomatik odaklansın. Kamera yukarı doğru hareket etsin demiyorum. Füzeye odaklansın ve dursun."

Okunan ilkeler: GF-13 (kamera), GF-15 (okunurluk önce), UI-12 (seçim az ve açık olmalı).

- **3 farklı kapsül.** Owner önce 4 dedi; ücretsiz Saha Onarımı'nın sayıya dahil olmadığını görünce "Saha onarımı madem kalsın ancak sayıyı 4 değil 3'e düşür" dedi. Kural tek yerde: `RAID_CAPSULE_KINDS = 3` ve `takeCapsules` (`packages/rules/src/base2d/capsules.ts`). Sunucu 4. türü `BAD_CAPSULES` ile reddeder ve depodan hiçbir şey almaz. Aynı türden kaç tane götürüldüğüne sınır yoktur. Her savaşa ücretsiz gelen Saha Onarımı bu 3'e dahil değildir; savaşta en çok 4 kapsül düğmesi olur.
- **Gönderme penceresi.** 3'ten fazla türü hazır olan oyuncu kuralı ve sayacı (`0/3`) baştan görür. 3 tür seçilince diğerlerinin artı düğmesi söner; biri geri konunca açılır. 3 veya daha az türü olan oyuncuya kural gösterilmez.
- **Füze kamerası.** Kameranın kendiliğinden hareket ettiği dördüncü an (`Shot = 'LIFTOFF'`, `battleShot.ts`). Savaş bitince son patlama ağır çekimde oynar (0,5 sn), sonra kamera füzenin durduğu yere kayar ve orada durur. Füze yükselip ekrandan çıkar. Ekranın kısa kenarı 16 kareyi gösterir. Meydanda biten savaşta füze inmediği için kamera hareket etmez. Tekrar izlemede de aynıdır; havalanma, izleme hızı ne olursa olsun normal hızda oynar.

### Baştan sona inceleme: bulunan ve düzeltilenler

- **Komuta Merkezi'nin uzun titreşimi hissedilmiyordu.** Kayıtta ölçüldü: 30 ms sonra gelen yıldız titreşimi onu kesiyordu. Artık kısa bir titreşim, süren daha uzun bir titreşimi kesmez (`vibrate`, `lib/haptics.ts`).
- Bilgisayar tarayıcısında titreşim anahtarı görünüyordu, hiçbir işe yaramıyordu. Dokunmatik ekranı olmayan cihazda artık görünmez.
- Savaş uğultusu ses motoruna her karede komut yazıyordu. Artık yalnız duyulabilir bir değişimde yazar (`BED_STEP`).
- Savaş verilip "Kuşatma" çekimi hâlâ yoldaysa kamerayı füzeden geri çekemez (`frameOf`).
- İki savaş ekranında kare işleyicisinin bağımlılık listesi düzeltildi.

### Yayın öncesi canlıda bulunan hata (2026-12-22)

Canlıda bir savaş 01:54 UTC'den beri kapanamıyordu (`bad HP damage lot`). Güçlendirilmiş Gövde geminin canını taban değerin üstüne çıkarır; kuşatmadan az canla çıkan gemi taban canından fazlasını kaybetmiş sayılıyordu (ölçülen: 62,8 / 62) ve sunucu bu yarayı reddediyordu. Artık yaşayan bir gemi en çok canının %95'ini kaybetmiş sayılır (`outcomes`, `siege2d/result.ts`): eve döner, tamir edilmeden savaşamaz. Takılı savaş aynı verilerle yerelde oynatılarak doğrulandı.
