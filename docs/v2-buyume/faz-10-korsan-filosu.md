# Faz 10: Gezen korsan filosu

**Oyuncunun yaşayacağı an:** Galakside kırmızı bir filo ve arkasında ana gemisi durur: "Korsan filosu · 2 sa 10 dk sonra gider". Dokunur: 14 Sürü, 4 Muhafız, 3 Nişancı; dizilişi de görünür. Filosunu ona göre kurar, yola çıkar, yalnız filo filoya savaşır. Kazanırsa ana geminin ambarını alır.

**Neden:** Galakside bugün yalnız üsler ve asteroitler var; hepsi yerinde durur. Gidip gelen bir hedef "şimdi" sorusunu sordurur ve filo kurmayı üs yıkmaktan ayrı bir iş yapar. **Tuttuğu varsayımdır;** yayından sonra çıkan filo başına saldırı ve aynı gün ikinci oturumla ölçülür.

**Owner kararı (2026-12-26):** "Galakside 2–4 saat duran filo ve ana gemisi; yalnız meydan savaşı, ganimet var, kupa yok. Gemilerini ve dizilişini görürsün, yenip yenemeyeceğini sen tartarsın."

## 1. Ne yapılacak
1. Galakside aynı anda 3 korsan filosu: küçük, orta, büyük. Her biri 2–4 saat durur, gider; 1–3 saat sonra başka yerde yenisi çıkar.
2. Gemileri, seviyeleri, dizilişi, ganimeti ve gideceği saat herkese açıktır; sonda gerekmez.
3. Savaş yalnız meydandır. Kazanan ganimeti alır, filo dağılır. Kaybeden gemilerini kaybeder; korsanın kayıpları da kalıcıdır, sonraki komutan eksik filoyla savaşır.

## 2. Nasıl yapılacak
**Savaş.** `BattleInput`'a isteğe bağlı `fieldOnly`. Meydan kazanılınca kuşatma başlamaz, savaş biter (`leaveField`). Bu alan yokken hiçbir savaş değişmez: altın savaşların hiçbiri kıpırdamamalı, `BATTLE_ENGINE` adı aynı kalır. Kazanma ölçüsü `field.winner === 'ATTACK'`; süre biterse saldıran kaybeder. Yıldız, yüzde, kupa yoktur; sonuca `won` yazılır.

**Hedef.** Uçuş, yörünge, keşif, savaş, otomatik saldırı ve dönüş baskınla aynı yoldan geçer; bu yüzden filonun da `planets` satırı olur, yeni tür `PIRATE`. Tablo `v2_pirate_fleets`: dünya, güç (KM), tohum, kalan gemiler, `opens_at`, `leaves_at`, durum. `LockedTarget`'a üçüncü tür `PIRATE` eklenir.
- `PIRATE` satırı **hiçbir zaman** `planets` listesinde gitmez: eski istemci tanımadığı türde bütün galaksiyi okuyamaz. Ayrı alan `pirates`. Eski istemcinin bir başkasının korsana uçuşunu görünce bozulmadığını testle göster.
- `NEUTRAL` sayan bütün sorgular olduğu gibi kalır; `planets`'i türe bakmadan sayan veya gezen her yeri listele ve hariç tut (adres seçimi, sıralama, sessizlik, sezon araçları).
- Kazanılan veya giden filonun satırı durur (savaş kaydı ona bağlıdır), adresi boşalır.

**Güçler.** Küçük KM2–3, orta KM4–5, büyük KM6–7. Gemiler `neutralFleet`'in türleri ve seviyeleriyle, hangarın payı ölçümle seçilir (başlangıç %60). **Ölçüm (owner 2026-12-29, dolu filo kuralının yerine):** aynı KM'de hangarının yarısını dolduran karma filo, standart diziliş, 200 savaş: %65–80 kazanma; KM2'de tek gemi büyük adım olduğu için şimdi %64,5 (sınırda). Diziliş dörtten biri, tohumdan.

**Ganimet.** Kendi tablosu vardır (owner 2026-12-29: "Üslerin tam dolu hali kadar kaynak vermesin"); alaşım ve kristal ayrı ayrı / döteryum: KM2 2.000 / 30, KM3 13.000 / 50, KM4 30.000 / 90, KM5 65.000 / 150, KM6 85.000 / 200, KM7 130.000 / 300. Metal, korsanın kendi gemilerinin fiyatına bağlıdır (v1 kuralı); döteryum yarım filonun yaklaşık 11–20 dakikalık yolunu öder. Büyük komutan küçük filodan `kmPenaltyPercent` kadar az alır.

**Zamanlama.** Tek kuyruk olayı veya var olan v2 taraması; sunucu kapalıyken geçen zaman birikmez, en çok 3 filo açılır. Yer: boş adreslerden, o güçteki komutanların çoğuna 30 dakikadan yakın olan.
- Uçuş filonun gidişinden sonra varacaksa sunucu kabul etmez, tuş nedenini söyler.
- Gitme saati geldiğinde yörüngede veya savaşta biri varsa filo onun işi bitene kadar durur; yoldakiler eve döner.
- Açılış yönetici komutuyladır (`pnpm season open-pirates`): sürüm bütün API ve işçilere yayılmadan filo çıkmaz.

**Ekran**
- *Galaksi:* var olan korsan gemisi çizimi; ana gemi arkasında. Yeni model gerekiyorsa önce `~/Desktop/Coding/MyProjects/game-assets/AGENTS.md`.
- *Kart:* gemiler (tür, sayı, seviye), diziliş, ganimet, kalan süre, saldırı tuşu. "Kolay", "zor", olasılık yok.
- *Savaş:* üs yerine korsanın ana gemisi; kuşatma şeridi, yön seçimi ve üsle ilgili yazı yok. Ana gemi savaşmaz; meydan kazanılınca ambarını bırakır ve kaçar.
- *Sonuç:* "Korsan filosu dağıldı", ganimet, kayıplar; yıldız ve kupa satırı yok. Kayıt ve tekrar baskınlarınkiyle aynı yerde.

## 3. Nelere dikkat edilecek
- Aynı anda tek saldıran kuralı geçerlidir (`assertTargetFree`); kart "Başka bir komutan yolda" der.
- Bildirim yok. Klana veya sohbete duyuru yok.
- v1 korsanları (`pirateField.ts`, `pirateRaid.ts`) aynen kalır.

## 4. Nereler etkilenecek
Kurallar: `siege2d/{battle,field}.ts`, `base2d/pirate.ts` (yeni). Sunucu: `services/v2/{pirates,raids,siege,resolve,raidRules}.ts`, `battleClock.ts`, `routes/fleet`, `publicGalaxy` veya `traffic`, işçi, CLI, şema, migration. Web: galaksi, `FocusPanel`, `BaseLaunchSheet`, savaş ekranı, `RaidEnd`, kayıt, 6 dil, Wiki, `docs/game-design.md`.

## 5. Gözden kaçmaması gerekenler
- Otomatik saldırı korsanda da çalışır; ilk üç hızlı uçuş çalışmaz (yalnız terk edilmiş üsler) ve korsan savaşı bu üç haktan birini harcamaz.
- Faz 5'in kırılma anı meydandan bulunur. Faz 7'nin rövanşı doğmaz. Faz 8'in baskın işi sayılır. Kademe ödülü `RAID` sayılır mı, bugünkü koşula bak ve raporla.
- Paylaşım filmi korsan savaşında ya çalışır ya hiç görünmez.
- Korsan eksildikçe kart ve ganimet: gemiler azalır, ganimet aynı kalır.
- Berabere (iki taraf da biter): saldıran kaybeder, korsan da dağılır, ganimet yok.

## 6. Testler (önce kırmızı)
- Kurallar: `fieldOnly` yokken bütün altın savaşlar aynı; varken kazanma, kaybetme, süre, erken çekilme, berabere; güç ve ganimet tablosu.
- Sunucu: açılış, gidiş, yenisi, 3 sınırı, kapalı kalma; kalıcı kayıp; eşzamanlı iki kalkış; geç varış; gidiş anında yörüngede ve yolda olan; otomatik saldırı; `planets` cevabında hiç `PIRATE` olmaması; terk edilmiş üs sayıları değişmedi; v1 değişmedi.
- Web: işaret, kart, kapalı tuşun nedenleri, savaş ekranı üssüz, sonuç, eski sunucu yanıtı.

## 7. Bitti sayılması için
- Testler, üç alanda typecheck, lint temiz; yerelde bir kazanılan, bir kaybedilen, bir otomatik savaş; ölçüm sayıları raporda.
- Ekranlar 350 px TR: galaksi, kart, kalkış, savaş, zafer, yenilgi; DE kart.

**VFX briefi** uygulamadan önce yazılır: ana geminin kaçışı ve ambarın bırakılması. Işık veya hale yok.
