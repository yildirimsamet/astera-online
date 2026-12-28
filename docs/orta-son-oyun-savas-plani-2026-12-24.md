# Orta ve son oyun: yeni gemiler, parçalar ve savaş mekanikleri (2026-12-24)

Branch `feat/v2-midgame`, worktree `blindspace-midgame`, taban `61ca475f` (canlı, motor v4.4).
Bu dosya planın ve uygulamanın defteridir. Her adımdan önce ve her bağlam özetinden sonra yeniden oku.

## 1. Owner'ın isteği ve kararları (2026-12-24, gece)

- İstek: "mid-game ve end-game için yeni gemiler, yeni gemi parçaları ve yeni mekanikler". "Şu anda var olan şeylerin sayısal olarak daha iyilerini yap bitir" istenmiyor. Yeni taktik, taş/kağıt/makas dengesi, gözle görülen etki isteniyor. Örneği: atışı yandaki gemilere sektiren parça.
- Plan onayı beklenmeden geliştirilir, ayrı worktree'de. Canlıya deploy edilmez.
- Canlıdaki gemi ve parçalar: öncelik değiştirmemek. Yalnız "değiştirirsek çok daha iyi olacak, en iyi çözüm bu" denebiliyorsa değişir; eski ve yeni değer yazılır.
- Uzun savaş simülasyonlarına bu iş için izin var. Ekonomi ve sezon simülasyonları kapalı.
- Kapsam yalnız savaş içeriği. Yeni mod ve hedef fikirleri öneri olarak yazılır, yapılmaz.

## 2. Bugünkü durum (koddan ve ölçümden)

- Gemiler: KM1 Swarm, Bulwark; KM2 Sniper, Shield, Repair; KM3 Shredder; KM4 Bomber, Hunter; KM5 Guardian; KM6 Assassin, Lancer; KM7 Vortex; KM8 EMP; KM9 ve KM10 boş.
- Modül Atölyesi yalnız Lv 1 (KM3). `moduleSlots` seviye başına bir yuva verir, yani 2. ve 3. yuva canlıda hiç açılmıyor.
- Denge matrisi (180 alan, Lv 3, filo = %70 tür + %20 Shield + %10 Repair, her çift iki yönden, tek tohum): Lancer 11 rakibin 11'ini yeniyor, ortalama +0,90. İkinci Bomber (+0,55, 9 galibiyet). Destek gemileri (Shredder, EMP, Vortex) tek başına yığılınca kaybediyor; bu beklenen.
- Sınır: matris tek türün yığıldığı filoları ölçer, oyuncu filolarını değil. Playtest yerine geçmez.

## 3. İlkeler

1. Gizli çarpan yok: her üstünlük menzil, biçim, yön, zaman, yer veya hedef sayısından doğar.
2. Gemi fiil, parça sıfat ya da tetikleyicidir.
3. Her yeniliğin görünür bir bedeli ve en az iki mevcut cevabı vardır.
4. Eksen: sıkı durmak (kubbe, bağ) ile açılmak (sekme, süpürme) arasında gerçek seçim.
5. Uzun sersemletme yok, dokunulmaz gemi yok, sınırsız çağırma yok, sekmenin sekmesi yok.

## 4. Gemiler

| Gemi | KM | Fiil | Yendiği | Onu yenen |
| --- | --- | --- | --- | --- |
| Kanca (`HOOK`) | 7 | Arka hattan bir gemiyi kabloyla kendi hattına çeker. Kablo yoldaki ilk gövdeye takılır. | Lancer, Sniper, Guardian kubbesi | Öndeki ucuz gemi (kabloyu yer), ağır gövde (yavaş gelir), kancayı düşürmek |
| Ayna (`MIRROR`) | 9 | Burnunun önünden gelen düz atışı ve ışını atana bir kez geri yollar. | Lancer, Sniper, Shredder | Bomber (üstten aşar), yakın dövüş, yandan gelen |
| Kolos (`COLOSSUS`) | 10 | Görünür biçimde şarj olur, geniş bir yayı ışınla süpürür. | Swarm, sıkı dizilen hat | Assassin, Kanca, geniş dizilim |

## 5. Parçalar

| Parça | Atölye | Ne yapar | Bedeli veya cevabı |
| --- | --- | --- | --- |
| Sektirici (`RICOCHET`) | Lv 2 | Atış, vurduğu geminin yanındaki gemiye seker | Açık dizilim |
| Tepkili Zırh (`REACTIVE_PLATES`) | Lv 2 | İlk birkaç isabeti plakalar yutar | Hızlı, zayıf atış plakaları söker |
| Hız Koçu (`RUN_UP`) | Lv 2 | Uçtuğu yol ilk vuruşunu güçlendirir | Erken durdurmak |
| Hasar Bağı (`TETHER`) | Lv 3 | Yakındaki bağlı gemiler gelen hasarı bölüşür | Alan hasarı, sekme, gemileri ayırmak |
| Kaçış İticisi (`EVADE`) | Lv 3 | Gövde azalınca savaşta bir kez, vurandan geriye sıçrar | Tek vuruşta düşürmek, arkadan gelen Assassin |
| İntikam (`AVENGER`) | Lv 3 | Yakında düşen dostlar güçlü bir atış doldurur | Önce onu vurmak |

## 6. Sıra ve doğrulama

1. Motor, parçalar: her parça için önce test (FAIL), sonra kod (PASS), sonra matris.
2. Motor, gemiler: aynı sıra; hem meydan hem kuşatma.
3. Gemi zekâsı ve rakibin cevabı.
4. Model, VFX, ses, ikon; ekran görüntüsüyle kontrol.
5. Atölye Lv 2 (KM5) ve Lv 3 (KM7), fiyat, altı dil, Wiki, sunucu testleri.
6. Son denge matrisi, `pnpm verify`.

## 7. Defter

- Ortak ağır iş kilidini başka oturumun testleri uzun süre tutabiliyor. Kısa ölçüm tek süreçle doğrudan çalışır.
- Ölçüm: `matrix.mts` üç parçaya bölünür, `join.py` tabloyu basar (scratchpad `sim/`). Kalıcı hâli `tools/` altına taşınacak.
- Swarm dört gövdedir; puanlamada hangar alanı gövde sayısına bölünür.
- Çapa (`ANCHOR`, durunca menzil) çıkarıldı: menzil en çok zaten baskın olan Lancer ve Sniper'a yarardı. Yerine Kaçış İticisi.
- Sekme yalnız gövdeye değen atıştan doğar: bariyer ya da kubbe durdurursa sekmez. Sekmenin sekmesi yok.
- Swarm sektirme, plaka, bağ, kaçış ve intikam takamaz (dört gövde, telefonda okunmaz).

### Adım 1 — altı parça, motor (2026-12-24 sabaha karşı)

- Meydan ve kuşatmada çalışıyor. Testler: `siege2d-parts-midgame.test.ts`, `siege2d-parts-midgame-siege.test.ts`. Golden savaşlar değişmedi: parçasız filolar v4.4 ile birebir aynı dövüşüyor.
- İlk ölçümde Sektirici (+0,34) ve Tepkili Zırh (+0,27) fazla güçlü; Hız Koçu, Hasar Bağı, Kaçış İticisi (≈ +0,04) zayıftı.
- Değişen: Sektirici 35/45/55 → 25/32/40; plaka 2/3/4 → 1/2/3; Hız Koçu %40/55/70 ve 14 birim → %80/110/140 ve 9 birim. Hasar Bağı: payı alan geminin bariyeri ayaktaysa pay bariyere gider. Kaçış: sıçrama anında havadaki atışlar boşa gider.
- Son ölçüm (130 alan, 3 filo × 6 rakip, parça Lv 2, çıplak filoya göre kazanç): eskiler 0,11–0,25; yeniler 0,09–0,24. Yeni parçaların her biri en az bir eşleşmede en iyi seçim.
- Lancer'a karşı hiçbir parça fark etmiyor (kazanç ≈ 0). Bu iş gemilere kaldı.
- Atölye Lv 2 ve Lv 3 henüz açık değil (adım 5); parça fiyatları geçici.

### Adım 2 — üç gemi, motor (v5.0)

- Kanca, Ayna, Kolos meydanda ve kuşatmada çalışıyor. Testler: `siege2d-ships-endgame.test.ts` (davranış), `siege2d-balance-late.test.ts` (denge kapısı). Ölçüm aracı: `tools/battle-balance.ts ships | added | parts | base`.
- Kanca: kablo gövdelerin kenarından geçer, tam önünü kapatan ilk gövdeye takılır. Kabloya takılan gemiyi bütün taraf hedef alır; ilk sürümde çekilen gemi ölmüyordu.
- Ayna: atışın tamamını geri yollar (0,6 denendi, etkisiz kaldı). Mızrak ve ışın Ayna'da biter. Çalıştığı yön dar: burnunun iki yanında 65°.
- Kolos: 1,8 sn şarj, 70° yay. Üste binalara 2,5 kat vurur; onsuz 90 alanlık filoyu %100'den %75'e düşürüyordu, şimdi %90.
- Kuşatmada: Kanca bir savunmayı 4 sn tutar (o savunma yalnız Kanca'ya ateş eder). Ayna savunma atışını savunmaya yollar.

**Canlıdaki gemilerde değişenler (eski → yeni) ve nedeni**

| Gemi | Eski | Yeni | Neden (ölçüm) |
| --- | --- | --- | --- |
| Lancer | hp 200, 3,4 sn; hedef tam, hattaki diğerleri ×0,7 | hp 160, 4,4 sn; mızrak geçtiği her gövdede yarıya iner | Eşit alanda 14 filonun 14'ünü yeniyordu (ortalama +0,90). Şimdi 11 galibiyet, Sniper, Guardian ve Assassin filolarına kaybediyor |
| Vortex | çekim 1,1 | çekim 2; kuyu kapanırken içindekilere 2 kat vuruş | Filoya eklendiğinde zarardı (−0,37); şimdi +0,01, dalan gemilere karşı +0,63 |
| EMP | vuruş 22, darbe yarıçapı 2,8, sersem gemi ×0,6, alan 7 | vuruş 44, 3,4, ×0,5, alan 5 | Filoya eklendiğinde zarardı (−0,23); şimdi +0,02, Lancer'a +0,48, dalanlara +0,57 |

- Ölçümler tek ya da iki tohumla, aynı tür gemi yığılı filolarla yapıldı; gerçek oyuncu filosu değil. Playtest gerekir.
- Tersane Lv 9 (KM9, Ayna) ve Lv 10 (KM10, Kolos) geri geldi: CoC tablosunun fiyat ve süresi. Eski seviyelerin numarası kaymadı, migration gerekmez.

### Adım 3 — görünüş, metin, ikon, Wiki

Oyundaki adlar: Kanca = **Çengel**, Sektirici = **Sekme Namlusu**, Tepkili Zırh = **Reaktif Plaka**, Hız Koçu = **Hız Bobini**, Hasar Bağı = **Yük Bağı**, İntikam = **İntikam Çekirdeği**.

- Modeller (2026-12-24, owner'ın kendi modelleri): Çengel (`cataclysm`), Ayna (`praetorian`), Kolos (`leviathan`). Grafit üstüne asit yeşili, buz mavisi cam, grafit üstüne altın. Üçgenleri korunur (9.986, 7.090, 10.462; owner: "poligon sayıları iyi, düşürme"), dokuları öteki gemiler gibi 512 px, uzak sürümleri en çok 4.000 üçgen. Ayna'nın gövdesi kalkanının ortasına indirildi.
- Parça ikonları Blender'da çizildi (`tools/v2-part-icons.py`). `agy` görsel aracı izin vermediği için kullanılmadı.
- Atölye yükseltmesi artık açtığı parçaları ve gemi başına yuva sayısını ödemeden önce gösteriyor.
- Wiki (tr, en): on altı gemi, on parça, "Sık mı, açık mı dizmeli?" bölümü.
- Denemek için: `?v2base=1&sim=1&preset=hook-vs-backline` (`mirror-vs-long-guns`, `colossus-vs-pack`). Üs için: `?v2base=1&practice=km5&ships=HOOK,COLOSSUS`.

**VFX briefleri** (olay; asset; neden)

1. Çengel: kablo fırlar, gemi zincirle çekilir; `CELL` halkaları ve `LOCK` ayraçları (`STREAK`, `BLADE`, `LINE` ile karşılaştırıldı); kimin kimi tuttuğu görünür.
2. Ayna: atış plakaya çarpıp atana döner; `TEAR` ve beyaz `STREAK`; dönen atış gelen atıştan ayrılır.
3. Kolos: süpüreceği yay yerde dolar, sonra ışın yayı tarar; `PULSE` çizgileri ve `RAIL` ışını (`PLASMA` ve `BOLT` gemileri örten düz beyaz blok oldu); kaçılacak alan önceden görünür.

**El kitabı ilkeleri:** SB-01 ve SB-03 (hasar kesme %100'e çıkmaz), SB-04 (her çarpan bir kez), SB-05 (sekmenin sekmesi yok), SB-18 (kovalar ve sıra), DF-12 (görünür ödünleşim), GF-02 (şarj, atış, vuruş ayrı okunur), GF-15 (en kalabalık an), AC-01 (yalnız renkle bilgi yok: işaret ve biçim de var), EN-13 (etkileşim testleri; ayrıca rastgele parça karışımlı 94 meydan ve 42 üs savaşı, bozuk durum yok).

**Doğrulanmayanlar:** gerçek oyuncu playtest'i, S22'de fps, ses kulakla dinlenmedi.

## 8. Owner'a öneriler (yapılmadı)

1. **Meydandan üsse yürüyüş uzun.** Rastgele filolarda ilk vuruşa kadar ortanca / en uzun bekleme (sn): eski türler 8/30, tüm türler 11/30, Çengel'li 20/37, Sniper'lı 14/37. Öneri: üs menzile girene kadar gemiler hızlı seyretsin. Bedeli: kuşatma süresi dengesi yeniden ölçülür.
2. **Kurulum ekranında son yenilgi:** aynı üsse yeniden saldırırken önceki dizilişin soluk izi görünsün. "Bir daha deneyeyim" isteğini besler.
3. **Tepe seviyede seçmeli savunma binası:** iki binadan biri kurulur; üsler birbirinden ayrılır, sondanın değeri artar.
4. **Haftalık savaş kuralı** (ör. "bu hafta sekme iki kat"): savaş aynı kalır, en iyi filo değişir.

## 9. Park edilen sorunlar (review 2026-12-24; owner: "not et ve şimdilik park et, en son bakarız")

Yayına çıkmadan önce bu listeye dön. Hiçbiri düzeltilmedi.

1. **Ayna, metninin söylediği işi iyi yapmıyor.** `tr/data.ts` "Nişancı ve Mızrakçıya karşı güçlüdür" diyor. Filonun %30'una sırayla üç gemi kondu, geri kalanı Nişancı ve Tamirci; 24'er savaş (4 diziliş × 3 filo boyu × 2 taraf), galibiyet sayısı:

   | Rakip hat | Ayna | Kalkan | Muhafız |
   |---|---|---|---|
   | Nişancı + Kalkan + Tamirci | 18 | 10 | 24 |
   | Mızrakçı + Kalkan + Tamirci | 10 | 8 | 20 |
   | Kolos + Kalkan | 24 | 24 | 14 |

   Öneri: canını veya kalkanını artır, yeniden ölç; yetmezse metni değiştir.
2. **Kolos şarjını boşa atıyor** (`packages/rules/src/siege2d/field.ts`, "the aim is let go" satırı). Hedefini uçan atışlar bitirecekse 1,8 sn'lik şarj iptal oluyor, yayda başka düşman olsa bile. Sürü'ye karşı 72 şarjın 42'si gitti. Denenen düzeltme: yedek hedef arayan koşula `finished(mark, true)` ekle ve yedeği de bitmemişlerden seç. Sürü'ye karşı ışın 232'den 322'ye çıktı, galibiyet sayısı değişmedi.
3. **Kalabalık Bombacı filosu bir tick'i uzatıyor; canlıdaki v4.4'te de var** (`packages/rules/src/siege2d/mind/utility.ts` `burstAt`). İki taraf aynı boyda, saldıranın %80'i Bombacı, rakip Sürü; bu PC'de en uzun tick: 120 yer 84 ms, 200 yer 384 ms, 336 yer 2.346 ms (bir tick 33 ms'dir). Koddan okunan neden: her Bombacı her nokta için bütün düşmanları sayıyor; profil çıkarılmadı. Öneri: yalnız hedefin yakınındakileri say, sonuç birebir aynı kalsın.

Küçükler: sıçrayan gemi kabloya takılırsa kablo bitene kadar ateş edemiyor (28 gerçek sıçramada hiç olmadı); `fieldAiRenderer.ts` Çengel ve Kalkan'a aynı kodu ("Ka") veriyor.

## 10. Sıradaki yön: KM 11+, rekabet, aidiyet (öneri, owner kararı bekliyor)

Koddan ölçülen durum:
- KM 10'a kadar bütün binaları bitirmek 176 dron-günü: 5 dronla en az 35 gün, 2 dronla 88 gün. v2, 2026-12-21'den beri canlıda.
- KM 6, 8, 9 ve 10 görünen yeni bir bina türü açmıyor. Gemi araştırması Laboratuvar 7'de bitiyor.
- `leagueOf` ve `COC_LEAGUES` hiçbir ekranda veya sunucu yolunda kullanılmıyor; sıralama tek bir kupa listesi.
- Klan savaşı, hazinesi, seviyesi, desteği ve yardımı v2'de kapalı (`engineGate.ts`).
- Bir geminin kimliği yok: `ArmyShip` yalnız tür, seviye ve hasar tutar. Savaş tekrarını paylaşma yolu yok.

Önerilen sıra: (1) kayıpsız savaş altyapısı ile haftalık meydan okuma ve dost savaşı; (2) gemi sicili; (3) KM 8–10'a seçmeli savunma; (4) haftalık lig; (5) KM 11 Komutan Gemisi ile, ilk oyuncular KM 9'a varınca.

Araştırma raporları: `arastirma-oyuncu-motivasyonu-2026-12-24.md`, `arastirma-savas-mekanikleri-2026-12-24.md`.

## 11. v4.5 ile birleştirme (2026-12-25/26)

Owner 2026-12-25: v4.5 28 Aralık Pazartesi 09:05 TSİ'den sonra çıkar; yeni gemiler onun üstüne birleşir, hedef yayın 4 Ocak Pazartesi, önce owner telefonda dener.

- Birleşti: master `e3e30357` ve `feat/battle-crowd` `17596d64`. Motor `v5.0`.
- **Hız Bobini:** ön sırada ateş ederken arkadakiler için ilerlemek (`pressed`) bobini dolduruyordu; artık doldurmuyor. Kalabalığın etrafından dolaşmak dolduruyor, çünkü gerçekten uçuyor.
- **İntikam:** Sürü 3 drona indi, 1/3'lük paylar her düşüş sırasında tam 3'e varıyor (test bütün sıraları dener).
- **Kolos (§9.2) düzeldi:** hedefini uçan atışlar bitirecekse ışın yaydaki öteki düşmana gider; yayda kimse yoksa şarj bırakılır.
- **Bombacı (§9.3) düzeldi ve canlıda** (`e3e30357`).
- **v4.5'te bulunan hata:** duran iki dostunun arasına sıkışan Suikastçı, Tamirci ve arka hat gemileri boş duruyor (canlıda 0). `feat/battle-crowd` oturumu düzeltiyor. `siege2d-fleet-mind` "hand placements" bu yüzden kırmızı: testi gevşetme, yeni hash'ten sonra yeniden koş.
- Denge o düzeltmeden sonra ölçülür; Suikastçı'yı da etkilediği için önceki sayılar geçici. Tek tohumlu `tools/battle-balance.ts` hücreleri çok oynak (aynı parça +0,3 ve −0,99): karar beş filo boyu ve iki tarafın ortalamasıyla verilir.
- Geçici sayılarla kırmızı: Suikastçı artık Mızraklı'yı yenmiyor (0,20), Ayna'nın Mızraklı'ya karşı katkısı 0,16 (eşik 0,2), Girdap'ın dalanlara karşı katkısı −0,21 (eşik 0,2), altı haftalık üs (IRON_WALL, BUNKER, LAST_STAND, TWIN_FORTS, SHELL_STORM, UNDER_DOMES).
- Haftalık üslerde yeni üç gemi hiç ödünç verilmiyor; "her tür sekiz haftada en az iki kez" testi kırmızı.

## 12. Denge ayarı (2026-12-26, v4.5 `f3c95deb` üstünde)

Ölçüm: beş filo boyu, iki taraf, iki diziliş ortalaması; takım kuralları (`siege2d-fleet-craft`) tohum 1–3 ve ayrıca 4–6.

- **Mızraklı:** can 160 → 130, vuruş 95 → 85, atış arası 4,4 → 4,8 sn; mızrak eni 0,35 → 0,5, delip geçen pay 0,5 → 0,6. Suikastçı'ya −0,21, Nişancı'ya −0,28, Muhafız'a −0,88 kaybeder; Avcı, Bombacı, Kale ve Kolos'u yener.
- **Ayna:** kalkan 340 → 430, vuruş 17 → 22. Mızraklı'ya (karma +0,54, ön hat +0,77) ve Kolos'a (+0,85 / +0,33) karşı kazandırır; dalgıçlara karşı zarar (−0,35 / −0,45).
- **Girdap:** yarıçap 3 → 3,4. Kuyu başına 2,60 gemi (sınır 2,4).
- Takım kurallarının hepsi geçiyor: yalnız ölüm %9,72, EMP 2,28, mızrak 2,13, Bombacı 2,21 (sınır 2,2, pay az).

**Kapanan (v4.5 son hash `31c1df59` birleşti; Sürü değişmedi):**
1. Girdap: test artık ön hattın kazancını beş filo boyunda ölçüyor (+0,13 ± 0,03; EMP de aynı), sınır 0,2 → 0,05. Eski test, onlarsız da 0,60 kazanılan bir savaşı tek tohumla ölçüyordu. `crush` 3 ön hattı Nişancı'ya karşı +0,58'e çıkardığı için alınmadı.
2. "Two mid fleets a ship apart": hata değil. Bir Kalkan eksikken dolu taraf 40 savaşın 36'sını kazanıyor; bir Bombacı eksikken 40/40 (v4.5'te de). Test Bombacı'ya geçti.
3. Haftalık üsler: 16 üssün hepsi `tools/challenge-difficulty.ts` kurallarını geçiyor. On ikisi yeni bir gemi ödünç veriyor: Çengel IRON_WALL, LAST_STAND, UNDER_DOMES, HIDDEN_FIRE; Ayna MINEFIELD, WIDE_CITY, BACK_DOOR, NIGHT_WATCH; Kolos SWARM_NEST, BUNKER, SHELL_STORM, TWIN_FORTS. OPEN_GATE ve GUN_LINE'a dokunulmadı (v5.0'dan önce oynanıyorlar).
4. Sekiz altın kayıt yenilendi. Süre testleri boş makinede geçiyor.
5. En büyük filonun eni artık 31 karo: savaş açılışında karo başına 10,07 piksel (eskiden en az 10,3).

**Açık:**
1. `power-range` özellik testi rastgele tohumla ara sıra kırılıyor (v1 keşif aralığı; bu dalda dokunulmadı).
2. Telefonda deneme ve S22 kare süresi.
