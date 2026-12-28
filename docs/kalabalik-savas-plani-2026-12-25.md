# Kalabalık savaş: gemiler iç içe geçmesin, arkadakiler ateşe yetişsin

Owner, 2026-12-25: "Kalabalık savaşlarda gemiler birbirinin içine sıkışıyor, birbirlerini itmeye çalışıyor… ortada
sıkışanların bir çoğu ortada sıkışık kalıyor ateş bile edemiyor… Gemilerin birbirinin içine girmesini istemiyorum
(birazcık daha yakınlaştırabiliriz)." Öneri sunuldu, cevap: "Tamam yap ve en son bana göster."

Dal: `feat/battle-crowd`, yayın dalı `release/engine-v4.5`. Owner 2026-12-28'de yayını istedi ("tekrar bir hafta beklemek istemiyorum"): v4.5 hafta içinde çıkar, o sabah başlayan 2. haftanın v4.4 ile oynanmış meydan okuma savaşları yayından sonra silinir, herkesin üç hakkı geri gelir. 1. haftanın sonucu ve ödülleri kalır.
Owner kararları (2026-12-25): ön sıra en çok 33 kare; Sürü 3 dron, canlıdan güçlü olmayacak, bir tık zayıf olabilir; Bombacı
takılması ayrı iş (`fix/bomber-stall`, 2026-12-25'te canlıya çıktı). Alan (48×64), gemi boyu ve `SHIP_PX` değişmedi.

## Kök neden (ölçüldü, canlı motor v4.4)

- Her gemi hedefine düz uçar ve önündeki dost gemiyi yok sayar. `settle` iç içe geçenleri sonradan iter; hız düzelmez,
  gemi ertesi adımda yine içeri girer. 45 Sürüye 45 Sürüde gemi-anların %34,8'i iç içe, saniyede 1,19 karo itilme.
- Öndeki gemi menzilin %92'sinde durur; ikinci sıranın menzile girecek yeri kalmaz.
- Kimse kalabalığın yanından dolaşmaz: yol hesabı yok.
- "Boşta gemi" testi hıza bakar. Sıkışan geminin hızı kâğıt üstünde ileri olduğu için test sıkışmayı göremiyordu.

## Kurallar (yalnız kalabalıkta çalışır)

1. **Sıra** (`mind/crowd.ts`): hedefine giden yolda, yakınında duran bir dost varsa gemi "sırada" sayılır.
2. **Sıklaşma:** arkasında sıra olan ön gemi, ateş ederken ağır ağır öne yanaşır; sıra birlikte ilerler.
3. **Yandan dolaşma:** sıradaki gemi, dolu yerin pahalı olduğu bir yol haritasından boş ateş yerine yürür.
4. **Fren** (`field.ts`): gemi dostunun gövdesine girecek hızı almaz, gövde boyunca kayar.
5. **Yoldayken ateş:** sıradaki gemi menzilindeki düşmana ateş eder.
6. **Safları sıkma** (`CLOSE_UP 2.5`): yakınında bekleyeni olan her ön gemi de yanaşır; en yakın düşmana 1,3 karo kala durur.
7. **Yakın bekleme** (`HOLD_ON 0.5`): menziline yarım karo kalan gemi dolanmaz, öndekinin arkasında bekler.
8. **Geniş ön sıra:** Standart dizilimde ön, üç sıradan derin duracaksa 33 kareye kadar açılır. Küçük filolar, diğer dizilimler ve
   elle yerleşim canlıdaki gibi.
9. **Kendi yolu:** uzak silah, Tamirci, kanattan dolanan Suikastçı ve perde Kalkan sıraya girmez. Kendi filosu onu durdurursa, gövdesinin sığdığı
   aralıklardan işine (hedefi, hastası, koruduğu gemi) giden kendi yolunu bulur. Uzak silah dolanırken atışını hedefine saklar.

El kitabı: `GF-15` (okunurluk önce gelir), `PT-04` (ölç, sonra söyle), `EN-16` (sabit adım), `EN-19` (önce profil, sonra hızlandırma),
`MP-05` (sunucu ve istemci aynı motor), `SB-16` (vuruş eşiği: Sürü'nün canı), `SB-19` (denge değişimi turnuvayla ölçülür).

## Defter

- Duran gemi yol haritasında ucuz sayılınca sıradakiler dostunun içine yürümek istiyor: boşta kalan gemi 115. Duran gemi
  "dolu yer" sayılınca 9. "Duruyor" gerçek hızla ölçülünce ve seçilen yan korununca 0–2 (700 savaş).
- Muhafız frenlenirse gemilerinin arasındaki yerine giremiyor (koruduğu değer eşikte); Muhafız frensiz.
- **2026-12-26, yayından önce bulunan hata** (v5.0 oturumu ölçtü): fren her gemide çalışıyordu ama sıra ve dolanma yalnız öne atılanlarda vardı; ötekiler
  filosunun arkasında kapalı kalıyordu. 150 rastgele savaşta 2 sn veya daha uzun duran gemi: canlı 0, düzeltmeden önce 194 (en uzunu 21,8 sn), sonra 12
  (en uzunu 4,9 sn; kalkışta kalabalığın ortasında kalanlar). İç içe geçme aynı: %0,15 (canlı %1,23). Test: `siege2d-field-crowd`, "no ship is shut in".
- Aynı işe giden gemilere tek harita denendi: üçte bir ucuz, ama geminin kendi gövdesi de engel sayıldığı için takılma geri geldi. Harita gemi başına.
- Yolu yumuşatılmış haritadan okumak dar geçitte sahte çukur üretti; kendi yolunu bulan gemi hücre hücre ilerler.
- Eşikler canlı motorda da sınırda: EMP 2,20 (en az 2,2), yalnız ölüm 7,77 (en çok 8). 

## Son hâl (2026-12-25, motor v4.5; commit'li, canlıda değil)

- Yol haritası yoğunluğa göre: `FULL 7`, `FULL_FROM 0.6`, `CORE 0.3` (gövdenin sığmadığı aralık kapalı sayılır). "Gemi sığar mı" haritası bırakıldı: filoyu dağıtıyordu.
- Kalkan, koruduğu geminin önünde durur; gemi onu engel saymaz ve onun için frenlemez.
- Burun: kalabalıkta ve menzilde 0,35 radyan içindeyse dinlenir.
- Ön sıra iki sıraya sığana kadar açılınca KM 3'te tek tip Zırhlı filo %71 kazanıyordu (en çok 70). Üç sıra kuralıyla %57.
- Sürü: 3 dron, 78 can, 11,5 vuruş, 0,75 sn. Vuruş artırılmadı: Zırhlı'nın sabit zırhı (9) yüzünden geçen hasar katlanırdı. Can 78: Çekirdek 3 takan Kalkan'ın dört vuruşu 77,5 eder; 77 ve altında Sürü, Kalkan'a karşı üstünlüğünü yitiriyor.

| Savaş | Ateş eden, canlı → yeni | İç içe gemi-an, canlı → yeni |
|---|---|---|
| Ekran görüntüsündeki filo | %74,7 → %89,8 | |
| 20'ye 20 Sürü | %86,0 → %95,6 | |
| 45'e 45 Sürü | %71,1 → %76,6 | %34,8 → %0 |
| Sürü'ye karşı zırhlılar | %65 → %86,8 | |
| Karışık | %81,1 → %88,7 | |

Sürü'nün gücü canlıya göre: saha savaşlarında 6 filo boyunda −0,086 (sonuç payı, −1..1), KM 5 üs baskınında 15 Sürü %60,9 → %53,0, 12 Sürü + 6 Zırhlı %47,4 → %45,5, 15 Sürü + 5 Zırhlı + 3 Onarım %76,5 → %67,5; 25 ve 35 Sürü %100 aynı.
15 filo boyunda (36–200 oda) canlıya göre ortalama fark −0,082; 140 oda ve üstü karma filoda da −0,04..−0,14, yani canlıdan zayıf.

**Owner, 2026-12-26:** Sürü canlıdan iyi olmasın, birazcık kötü olabilir; tüm filonun onunla doldurulduğu tercih edilen gemi olmasın, işe yaramaz da olmasın.
Ölçüldü, sayılar bu isteği karşılıyor, değişmedi (canlı → v4.5; saha değeri +1 tam galibiyet, −1 tam yenilgi):

| Ölçüm | 60 oda | 120 oda | 200 oda |
| --- | --- | --- | --- |
| Bütün filo Sürü, sekiz karma filoya karşı | −0,21 → −0,44 | −0,47 → −0,55 | −0,46 → −0,59 |
| Filonun yarısı Sürü | −0,10 → −0,26 | −0,26 → −0,40 | −0,27 → −0,39 |
| 12 gemi içindeki sırası, v4.5 (bütün / yarım filo) | 8 / 8 | 8 / 8 | 7 / 8 |

Üs baskını, kendi seviyesindeki hazır üsse yarı dolu filo (yıkım, yalnız Sürü): KM3 evde filoyla %42 → %23; KM4 boş %54 → %50, evde filoyla %30 → %17;
KM5 boş %62 → %42, evde filoyla %14 → %6. Hiçbirinde en iyi filo yalnız Sürü değil; önde hep bir tankla bir silah var (Nişancı + Kalkan, Avcı + Muhafız).
Tam dolu filoda KM5'e kadar çoğu gemi 3★ alıyor; KM7'de evde filo varken yalnız Sürü yıldız alamıyor (%13).

### Üç craft eşiği (owner, 2026-12-25)

Eşikler alandaki gövde sayısını sayar ve 4 drona göre yazılmıştı. Owner'ın yeni sınırları: EMP ≥ 2,0 (**daha aşağı inilmez**: kırılırsa
EMP veya nişanı düzeltilir), Girdap ≥ 2,4, yalnız ölüm ≤ %10.

| Eşik | Canlı (4 dron) | Canlı + 3 dron | v4.5 |
|---|---|---|---|
| EMP, darbe başına gemi (eski ≥ 2,2) | 2,20 | 2,14 | 2,16 |
| Girdap, kuyu başına gemi (eski ≥ 2,5) | 2,60 | 2,46 | 2,49 |
| Yalnız ölüm, % (eski ≤ 8) | 7,77 | 8,61 | 8,63 |

### İnceleme (2026-12-25)

- Dört tarayıcı motoru bit bit aynı; iki eş filo hiçbir savaşta gözle görülür ayrışmıyor; eğitim savaşı 12 denemede 3★.
- Düzeltilen: `startOf` kopyaları `Float64Array.from` ile alıyordu, Sürü savaşında sürenin %12'si; düz döngü oldu (sonuç bit bit aynı).
- Odak emri değerini koruyor (192 savaş: %97'sinde daha çabuk, süre oranı 0,55 → 0,54). Testin sahnesi Kanca dizilişine alındı.
- Diziliş toleransları (owner onayı): alan ortasından kayma 1,5 → 1,6, karma filonun orta noktası 2,5 → 2,6 kare;
  bir gemi eksik filoda yalnız ön sıranın yeri ölçülür. Neden: Sürü daha az yer tutuyor, filo bir sıra kısalıyor.
- Kuşatma aşaması değişmedi: orada gemiler canlıdaki kadar iç içe.

### El kitabı listesi (`checklists.md`, 2026-12-26)

- Savaş formülü: zırh ve değiştirici formülleri aynı (`SB-01`, `SB-04`, `SB-18`). Değişen sayı yalnız Sürü'nün; vuruş eşiği ve KM turnuvalarıyla
  ölçüldü (`SB-16`, `SB-19`).
- Oyun kodu: adım sabit, yeni kodda rastgele sayı yok (`EN-16`, `EN-17`). Eski motorun tekrarları kapanır, sonuçları kalır (`EN-18`).
  Üslerin ve gemilerin kimlikleri aynı (`EN-20`).
- Ağ: motor dört tarayıcı motorunda bit bit aynı (`MP-05`).
- Metin: v2 metinleri dron sayısını motordan okur; "4 dron" yazan metin yok.
- **Açık:** en zayıf hedefte kare süresi (`EN-19`). S22'de ölçülmedi.

## Haftalık meydan okuma (owner: "deploy ile birlikte değişmesi gerekli ise çöz")

16 üs v4.5'te yeniden ölçüldü (`tools/challenge-difficulty.ts`, üs başına 71 filo; 2026-12-26 düzeltmesinden sonra bir daha). Yedisi ölçütleri olduğu gibi geçiyor. Dokuzunda küçük ayar yapıldı;
yerleşimler, kapsüller ve oyuncu metinleri aynı:

| Üs | Bozulan | Değişen |
|---|---|---|
| Açık Kapı | yalnız Nişancı 3★ alıyordu | ödünç Nişancı seviye 2 → 1, evdeki Nişancı 1 → 2 |
| Mayın Tarlası | dengeli karma 3★ alıyordu | ödünç Nişancı 4 → 3 |
| Geniş Şehir | yalnız Suikastçı 3★ alıyordu | ödünç Suikastçı 3 → 1 |
| Mermi Fırtınası | yalnız Suikastçı 3★ alıyordu | ödünç Suikastçı 2 → 1 |
| Son Direniş | tek çözüm kalmıştı | evdeki Muhafız 2 → 1 |
| Arka Kapı | yalnız Nişancı ve dengeli karma 3★ | ödünç Zırhlı 3 → 2, evdeki Avcı 1 → 2 gemi |
| Hafif Filo | yalnız Nişancı 3★ | ödünç Nişancı 4 → 3 |
| Kubbe Altı | dengeli karma 3★ | ödünç Zırhlı 5 → 4 |
| Gece Nöbeti | yalnız Nişancı 3★ | ödünç Nişancı 5 → 4 |

Yayın: hafta dönümünden hemen sonra, Pazartesi 09:05 TSİ (ilki 2026-12-28). Hafta ortasında yayın, iki motorun puanını tek sıralamada karıştırır ve
Açık Kapı'yı haftası sürerken değiştirir. Kural `docs/deployment.md`'de.

## Hesap yükü (2026-12-25, bu PC, savaşın ilk 30 saniyesi, iki taraf eşit, iki ölçüm)

| Filo (bir taraf) | Canlı toplam | v4.5 toplam | En uzun tick, canlı → v4.5 |
|---|---|---|---|
| 45 Sürü | 0,8–0,9 s | 0,8 s | 24–27 → 36–39 ms |
| 84 Sürü | 2,2–2,5 s | 2,2–2,3 s | 17–19 → 22–26 ms |
| karışık 84 gemi | 2,1–2,2 s | 1,7–1,8 s | 122–135 → 87 ms |
| 60 Bombacı | 0,8–0,9 s | 1,1 s | 78–81 → 85–94 ms |

Telefonda ölçülmedi. Bombacı'daki uzun tick `burstAt`'tan geliyordu; düzeltmesi (`e3e30357`) bu dala da birleşti.

Kalabalık hesabı her 6. tick'te yapılır ve o tick'i uzatır. Yol haritasının iç döngüsü düzleştirildi; 50 kalabalık savaşta
(57.359 tick) sonuç bit bit aynı. Isınmış motorda bu tick'lerin en uzunu, önce → sonra: 25 Sürü 5,6 → 3,4 ms; 45 Sürü 8,6 → 6,3 ms;
84 Sürü 20,7 → 16,4 ms; karışık 84 gemi 14,4 → 9,3 ms (PC başka işlerle yüklüydü; iki motor aynı süreçte sırayla koştu).

Kendi yolunu bulan her gemi 6 tick'te bir harita çizer. En kötü örnek, 84 Nişancı: aynı anda 26 harita, en uzun tick 8,3 ms (84 Sürü'nün altında).

## v5.0 (`feat/v2-midgame`) ile birleştirme

Sıra: v5.0, commit'li v4.5'in üstüne birleşir; v5.0 bu dala alınmaz. EMP ve Girdap sayıları bu dalda değişmez (v5.0 onları güçlendiriyor). Metin çakışması vermeyen noktalar:

- `RUN_UP`, `onWay` iken dolar; `pressed` ve dolanan gemi de `onWay`'dir, pay atışlar arasında da dolar.
- `EVADE` sıçraması fren yapmaz, kendi gemilerinin üstüne inebilir.
- `startOf`, çekilen gemilerin döngüsünden önce alınır.
- Ayna'nın yansıtma oranı `LOOK_REST` ile yeniden ölçülür.
- Golden kayıtları, craft eşikleri ve KM turnuvaları yeniden alınır.
