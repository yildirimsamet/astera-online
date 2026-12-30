# Faz 8: Günde 3 küçük iş

**Oyuncunun yaşayacağı an:** Akşam oyunu açar, üssünün altında kart durur: "BUGÜN 1/3 · 2 maden uçuşu yap · 1 / 2". Dokunur, en yakın asteroide gider. Uçuş bitince kart damgalanır, kaynak depoya uçar, sıradaki iş gelir. Üçü bitince kart kaybolur; o gün için bitmiştir.

**Neden:** Yeni oyuncuların yaklaşık %16'sı ertesi gün dönüyor ve o güne ait bir hedef yok. **İşe yarayacağı varsayımdır;** yayından sonra ertesi gün dönüşü ve yapılan iş sayısıyla ölçülür.

**Owner kararı (2026-12-26):** "1 akın, 2 maden uçuşu, 1 keşif; biten her iş küçük kaynak verir, kaçan gün ceza getirmez." Ödül yapılan işe verilir; uğramaya ve üst üste gelmeye verilmez.

## 1. Ne yapılacak
1. Her gün aynı üç iş: 1 akın, 2 maden uçuşu, 1 sonda. Gün 03:00'te (TSİ, UTC gece yarısı) yenilenir.
2. Biten her iş küçük bir ödül verir; ödül elle alınır.
3. Üs kartı ve Ödüller ekranının "Günlük" sekmesi aynı bilgiyi gösterir.

## 2. Nasıl yapılacak
**Sayım (yazılan sayaç yok, oyunun zaten tuttuğu kayıtlardan):**
| İş | Sayılan | Sayılmayan |
| --- | --- | --- |
| Akın | o gün biten (`RESOLVED`) savaş, yenilgi de olsa | erken teslim (`quit`), savaşmadan dönüş, dost savaşı, meydan okuma |
| Maden | o gün asteroide varan uçuş | geri çağrılan, kayası gitmiş |
| Sonda | o gün gönderilen sonda | oyunun iptal ettiği |

**Ödül** (`packages/rules/src/base2d/daily.ts`, üssün o anki hâlinden):
- Akın: her iki kaynaktan `min(1 saatlik üretim, roketin taşıdığının %30'u)`. KM1 yaklaşık 200 + 200, KM2 750 + 750, KM3 3.900 + 3.900.
- Maden: iki dolu ambarın %30'u, ikiye bölünmüş. İskele 1: 210 + 210, 2: 1.350 + 1.350, 3: 3.600 + 3.600.
- Sonda: roketin taşıdığı döteryumun %30'u. Rampa 1: 6, 2: 9, 3: 15, 4: 30. Keşif, sonraki akının yakıtını verir.
- Rampa veya iskele yoksa 1. seviye sayılır. %30 sınırı owner'ın 2026-12-22 kuralıdır; test bütün seviyelerde korur.

**Sunucu.** `services/v2/daily.ts`: görünüm ve alma. Var olan tablo `daily_quest_claims` (birincil anahtar oyuncu + gün + iş, iki kez ödenmez), eksik `deuterium` sütunu eklenir (migration). Aynı yollar (`GET /api/daily-quests`, `POST …/claim`), v2 dalı boş yerine gerçek görünüm döner; `engineGate` bu yolu v2'de açar. Ödeme `claimReward`'ın v2 yolu gibi üs kilidi altında. Honor yok.

**Ekran**
- *Üs kartı:* var olan `GoalCard`. KM3 ve üstünde etiket "Bugün 1/3", başlık sıradaki iş, satır ilerleme ve ödül. Dokununca: maden en yakın kayaya, sonda ve akın galaksiye götürür (KM3 üstünde hedefi oyuncu seçer; hangi üssün kolay olduğu söylenmez). Biten işin ödülü kartta alınır ("Ödülün hazır", Faz 2'deki yüz). Üçü alınınca kart ertesi güne kadar gider.
- *Kartın yeri tektir, sıra:* 1. görülmemiş saldırı ve rövanş (Faz 7), 2. hazır ödül, 3. KM1–2'de "Sıradaki hedef", 4. KM3+'ta günün işi. KM1–2'de günlük ödül hazırsa 2. sırada görünür.
- *Ödüller ekranı:* "Günlük" sekmesi v2'de de açılır; var olan `DailyQuests` yüzeyi, üç satır, kalan süre. Sekme sayısı ve hediye tuşunun rozeti hazır ödülü sayar.

## 3. Nelere dikkat edilecek
- "Seri", "üst üste gün", geri sayım baskısı ve kaçan gün uyarısı yok.
- Bildirim gönderilmez.
- v1 kodu (`dailyQuests.ts`) v1 kipinde aynen çalışır.
- Sunucu saati esastır; telefonun saati yanlış olsa da gün sunucununkidir.

## 4. Nereler etkilenecek
Kurallar: `base2d/daily.ts`. Sunucu: `services/v2/daily.ts`, `routes/dailyQuests.ts`, `engineGate`, şema, migration. Web: `nextGoal.ts`, `NextGoal.tsx`, `V2Shell`, `RewardsScreen`, `DailyQuests`, `schemas`, `queries`, 6 dil, Wiki, `docs/game-design.md`.

## 5. Gözden kaçmaması gerekenler
- Gece yarısından önce başlayıp sonra biten savaş, bittiği günün işidir.
- Otomatik saldırı (Faz 4) ve rövanş (Faz 7) akın sayılır.
- Ekran açıkken gün dönerse kart ve sekme kendiliğinden yenilenir; dünkü alınmamış ödül kaybolur ve bu Wiki'de yazar.
- Depo doluysa ödül yine yatar (öbür ödüller gibi).
- İki sekmeden aynı anda alma: biri alır, öbürü sessizce doğru hâle döner.
- Eski istemci v2'de bu yolu hiç sormaz; yine de yeni kimliklerle bozulmadığını testle göster.

## 6. Testler (önce kırmızı)
- Kurallar: ödül tablosu KM1–KM7, %30 sınırı, rampasız ve iskelesiz üs.
- Sunucu: her satırın sayılan ve sayılmayan hâli; gün sınırının iki yanı; iki kez alma, eşzamanlı alma; kilitli iş; v1 kipi değişmedi.
- Web: kartın dört önceliği tek tabloda, KM3 sınırı, üçü bitince kartın gitmesi, gün dönümü, sekme ve rozet.

## 7. Bitti sayılması için
- Testler, üç alanda typecheck, lint temiz.
- Yerelde bir gün baştan sona: üç iş, üç ödül, kartın gidişi, gün dönünce geri gelişi (sunucu saati ileri alınarak).
- Ekranlar 350 px TR: kart (akın, maden 1/2, sonda, ödül), Günlük sekmesi; DE kart ve sekme.

**İlkeler:** DF-03 iç içe hedef döngüleri; `ML-05` tablosundan hiçbiri kullanılmaz (seri, kaçırma korkusu, geri sayım baskısı).
