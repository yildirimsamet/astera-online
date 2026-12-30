# Faz 12: Klanda yardım dokunuşu

**Oyuncunun yaşayacağı an:** Üssünü açar, klan tuşunda "3" yazar. Dokunur: "Herkese yardım et". Üç arkadaşının inşaatı kısalır. Akşam kendi binası, dört arkadaşı dokunduğu için erken bitmiştir ve kimin dokunduğu yazar.

**Neden:** v2'de klanın sohbet dışında ortak bir işi yok. Yardım dokunuşu en ucuz karşılıklı iyiliktir. **Klanı canlandırdığı varsayımdır;** üye başına günlük dokunuş ve klanlı oyuncunun ertesi gün dönüşüyle ölçülür. Bugün 5 klanda 10 üye var: etki küçük başlayacaktır.

**Owner kararı (2026-12-26):** Klan 5 kişi kalır. Yardım dokunuşu: klan arkadaşının binasını biraz kısaltır, günlük sınırı vardır.

## 1. Ne yapılacak
1. Süresi 10 dakikadan uzun her bina yükseltmesi klana kendiliğinden görünür; "yardım iste" tuşu yoktur.
2. Her arkadaş bir yükseltmeye bir kez dokunur.
3. Dokunuş süreyi kısaltır; sahibi kimin yardım ettiğini görür.

## 2. Nasıl yapılacak
**Sayılar** (4 yardımcıya göre): dokunuş başına yükseltmenin **başlangıç süresinin %3'ü**, en az 1, en çok 60 dakika. Dördü birden en çok %12. Kişi günde 10 dokunuş yapar (UTC günü). Araştırma, gemi ve parça kapsam dışıdır.
- 3 saatlik bina: dokunuş 5 dk, dört kişi 22 dk. 24 saatlik: 43 dk, dört kişi 2 sa 53 dk.
- Elmasla bitirme bedeli kalan süreden hesaplandığı için kendiliğinden azalır; bilerek böyle.

**Kural.** `packages/rules/src/base2d/clanHelp.ts`: `helpMs(totalMs)`, `HELP`. Süre var olan `reduceQueueTime` ile çekilir.
**Kayıt.** Tablo `v2_clan_helps`: yardım eden, yardım alan, bina, hedef seviye, yükseltmenin başlangıcı, kısalan süre, an. Benzersizlik: yardım eden + üs + bina + seviye + başlangıç. İptal edilip yeniden başlatılan yükseltme yeni sayılır; sınırı günlük 10 tutar.
**Sunucu.** `POST /api/v2/clan/help` (hepsine birden, tek istek; kalan hakkı kadar, en az süresi kalan önce). Yardım alanın üssü `lockBases` sırasıyla kilitlenir; bina kaydındaki süre değişir, `base_due` olayı öne alınır.
**Ekran.** Klan sekmesinde "Yardım" bölümü: isim, bina, seviye, kalan süre, tek tuş "Herkese yardım et (3)". Klan tuşunda rozet. Yardım alanda: binanın süre çubuğu kısalır, bina kartında "Kerem ve Selin yardım etti · 11 dk". Bildirim gitmez.

## 3. Nelere dikkat edilecek
- Yardım eden bir şey kazanmaz (Faz 13'ün havuzu yalnız baskın, maden, keşif sayar). Bir karşılık koymak dokunuşu göreve çevirir.
- Klan üyesi olmak yetmez: v1'deki alışma süresi (`adaptationMinutes`) burada da geçerlidir, yoksa klana girip çıkarak yardım alınır.
- Saldırı altındaki üs: yardım yine işler, savaşın donmuş yerleşimine dokunmaz.

## 4. Nereler etkilenecek
Kurallar: `base2d/clanHelp.ts`. Sunucu: `services/v2/clanHelp.ts`, `base.ts` (süre ve olay), rota, şema, migration. Web: `ClanScreen`, klan tuşunun rozeti, bina kartı, `shardEvents`, 6 dil, Wiki, `docs/game-design.md`.

## 5. Gözden kaçmaması gerekenler
- Son saniyede biten yükseltmeye dokunuş: hata yok, sessizce geçer, hakkı düşmez.
- İki arkadaş aynı anda: ikisi de sayılır, süre iki kez kısalır, hiçbiri kaybolmaz.
- Klandan ayrılan kişinin yaptığı yardım geri alınmaz; adı görünmeye devam eder.
- Açık ekran: dokunuş başka cihazda olunca süre kendiliğinden güncellenir; çubuk geri zıplamaz.
- Üsler arası bakışta (`VisitScreen`) yardım tuşu yok; yeri klan sekmesidir.

## 6. Testler (önce kırmızı)
- Kurallar: %3, alt ve üst sınır, dört dokunuşun toplamı, KM1–KM10 sürelerinde.
- Sunucu: bir yükseltmeye ikinci dokunuş, günlük 10, gün dönümü, klan dışı, yeni üye, eşzamanlı iki yardım, biten bina, iptal ve yeniden başlatma, olay öne çekildi ve bina tam zamanında bitti.
- Web: bölüm boş/dolu, rozet, hak bitince tuş, yardım edenlerin adı, canlı güncelleme.

## 7. Bitti sayılması için
- Testler, üç alanda typecheck, lint temiz; yerelde üç hesapla baştan sona.
- Ekranlar 350 px TR: Yardım bölümü (dolu, boş, hak bitti), rozet, bina kartı; DE bölüm.
