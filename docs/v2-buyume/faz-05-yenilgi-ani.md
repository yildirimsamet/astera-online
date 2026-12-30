# Faz 5: Yenilgi anını izlet

**Oyuncunun yaşayacağı an:** Akın kaybedilir. Sonuç ekranında tek cümle durur: "0:36 · 3 saniyede 6 gemin düştü". Yanında "İzle". Dokunur, savaş o andan 4 saniye önce açılır, düşen gemileri ve onları vuranları görür. Bir sonraki akını kafasında kurmuştur.

**Neden:** Kaybeden oyuncu bugün neden kaybettiğini ancak bütün savaşı baştan izleyerek bulabilir. Üstelik var olan "Neler oldu?" satırı yalnız meydanı sayıyor: en az 2 gemi kaybedilen 33 canlı savaşın 28'inde en ağır 3 saniye **kuşatmada** (v4.4, 58 savaş yeniden oynatıldı, kayıp sayımı 58/58 tuttu).

## 1. Ne yapılacak
1. Kırılma anı bütün savaşta aranır: meydan ve kuşatma.
2. Sonuç ekranında bu anı izleten düğme.
3. Tekrar o andan 4 saniye önce açılır; an yavaş geçer, düşenler ve vuranlar seçilir.
4. Savaş kaydından açılan tekrarlarda da aynı ana gidilebilir.

## 2. Nasıl yapılacak
**An.** `fieldStory.ts` içindeki kural kalır (bir tarafın 3 saniyede en çok, en az 2 gemi kaybettiği an), kayıtlar kuşatmayı da kapsar. Kuşatmada gemi `drop` ile sayılır (`aliveFleet` nasıl sayıyorsa). Vuran: o 3 saniyede en çok gemi düşüren tür; kuşatmada bir yapı olabilir. Eşitlikte ilk düşüren.
- Beraber gösterilecek bilgi: zaman, düşen sayısı (hepsi aynı türdense adı), en çok vuran.
- Savaş canlı oynandıysa sayım zaten tutuluyordur. Kayıttan açılıyorsa savaş önce çizilmeden sonuna kadar oynatılır, an bulunur, ikinci oturum o ana sarılır (`clip.ts` `planClip`/`seekClip` aynı işi yapıyor; ortak adımı oradan al).

**Sonuç ekranı (`RaidEnd`).** "Neler oldu?" içindeki an satırı düğme olur: solda satır, sağda "İzle". Yenilgide ve ağır kayıpta (filonun yarısı) belirgin; zaferde aynı satır sade kalır ama yine dokunulur. An yoksa düğme yok.

**Tekrar (`ReplayScreen`).** `from: 'START' | 'MOMENT'`.
- Yüklenirken var olan yükleme ekranı; hazır olunca savaş an − 4 sn'den 1× akar.
- Kamera ana bakar: düşen gemilerin ortası çerçevede.
- An boyunca (3 sn) hız yarıya iner. Düşen her gemi üstünde kitin işareti, vuranlarda ayrı işaret; ekranda tek satır: "3 saniyede 6 gemin düştü · en çok vuran: Plazma Kulesi".
- An geçince hız 1× döner, savaş sonuna kadar sürer. Üst sırada iki küçük düğme: "Kırılma anı" (yeniden) ve "Baştan".
- Satırlar bilgidir; "şunu yapmalıydın" gibi bir cümle yok.

**Kayıt.** `RaidLogRow` izle düğmesi savaşı baştan açar; içeride "Kırılma anı" düğmesi vardır. Savunan için de aynı: kendi tarafının en çok gemi kaybettiği an.

## 3. Nelere dikkat edilecek
- Eski motorun savaşı yeniden oynatılamaz; o kayıtlarda düğme yok, var olan not kalır.
- Sarma telefonda uzun sürebilir (bilgisayarda 0,2–0,6 sn): yükleme ekranı arkasında ve parça parça yapılır, sayfa donmaz.
- Sarma sırasında ses, titreşim ve efekt çalmaz; an açılınca eski seslerin yığını boşalmış olur.
- Tekrarın sonucu sunucununkiyle aynı kalır: hız ve kamera savaşın hesabına dokunmaz.
- Paylaşım filmi (`clip.ts`) aynı davranışı korur.

## 4. Nereler etkilenecek
`fieldStory.ts`, `liveRaid.ts` (kuşatma olayları), `RaidEnd.tsx`, `ReplayScreen.tsx`, `replay.ts`, `clip.ts` (ortak sarma), `BaseGame.tsx` (izleme isteğine `from`), `RaidLogRow.tsx`, savunma raporu ekranı, 6 dil, testler. Sunucu ve savaş kuralları değişmez.

## 5. Gözden kaçmaması gerekenler
- Alıştırma, dostluk ve haftalık meydan okuma savaşlarının sonuç ekranı aynı parçayı kullanıyor: anları izlenebiliyorsa izlenir, izlenemiyorsa düğme görünmez.
- Sürü beş parçadır; son parçası düşünce bir gemi sayılır.
- An savaşın ilk 4 saniyesindeyse baştan açılır.
- Sonuç ekranında zaten reklam, paylaşım ve tersane düğmeleri var: yeni düğme satırın içinde kalır, yeni sıra açmaz.
- Otomatik saldırının (Faz 4) sonuç kartından gelen oyuncu da aynı düğmeyi görür.

## 6. Testler (önce kırmızı)
- An: yalnız meydan, yalnız kuşatma, ikisi birden (büyük olan), eşitlik, 2'den az kayıp, Sürü, vuranın yapı olması.
- Sarma: an − 4 sn'de durur; ilk 4 saniye; eski ses ve efektler boşalmış; sarılan ve baştan oynatılan savaş aynı sonla biter.
- Ekran: yenilgi, ağır kayıplı zafer, sade zafer, an yok, eski motor; kayıttan açılış; "Baştan" ve "Kırılma anı".

## 7. Bitti sayılması için
- Testler, web typecheck, lint temiz.
- Ekranlar 350 px TR: yenilgi sonucu, tekrarın açılışı, an (yavaş, işaretli), savunan görünümü; DE sonuç satırı.

**VFX briefi (uygulamadan önce teslim notuna):** işaretler ışık veya hale değildir; kitin çizgi işaretleri kullanılır.

**İlkeler:** DI-01 sürtünmeyi zorluktan ayır; yenilgi öğretir ama hüküm vermez (owner 2026-12-26).
