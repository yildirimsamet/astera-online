# Gemi ve filo yapay zekâsı incelemesi — 2026-12-22

Owner aynı gün "onaylı olanları ve kesin düzelmesi gerekenleri fixle" dedi: hata 1–3 düzeltildi (motor `v4.3`, commit'siz).
Aşağıdaki bulgu sayıları düzeltmeden önceki motorundur.

## Yapılan düzeltmeler (2026-12-22)

- **Hata 1:** savaşan gemi kalmayınca Muhafız nöbet tutmaz, kendi saldırır (`commander.ts` ve `siegeCommander.ts` `guard`).
- **Hata 2:** Muhafız koruduğu gemiye bakmaz; uçarken yönüne bakar, dururken burnunu korur (`units.ts` `markOf`,
  `siegeView.ts` `Headings.observe`). Gidiş yönüne dönmediği hâlde yan gitme: %11,4 → %0 (48 kuşatma).
- **Hata 3:** korunan gemi bina vururken nöbet yeri, kubbe hiçbir değer kaybetmiyorsa o binaya yetişen en yakın boş yere
  kayar (`siegeCommander.ts` `strikePost`).
- **Ölçü (160 eşli baskın, KM3–6, seviye 3, güney ve doğu):** Muhafız'ın ateş süresi %27 → %39, yıkım %50,8 → %53,1
  (fark +2,3 ± 1,0; 67 baskın iyi, 22 kötü, 71 aynı), kilitli bitiş 3 → 0.
- **Bedel:** kubbe altındaki değer en iyinin %79,8'i → %77,8'i (kapı ≥ %70), nöbet değişimi 3,62 → 3,80/dk (kapı ≤ 4).
- **Bilerek bırakılanlar:** 4 (EMP'nin hedef seçimi yeni davranış ister), 5 (hata değil, aşağıda), 6 (Mızrakçı/Nişancı:
  son yaklaşmada hedefe bakma payı 2026-12-05 owner isteği), 7 (tek sahnelik kanıt), odak emri (incelenmedi).
Yöntem: `packages/rules/src/siege2d` baştan sona okundu; her aday, savaşlar motorla oynatılıp ölçülerek doğrulandı veya
elendi. Ölçülen filolar 13 gemi türünü kapsar, hepsi seviye 3; üsler şablon KM3–7.

## Doğrulanan hatalar

1. **Muhafız + Tamirci kalınca kimse saldırmıyor.** Muhafız Tamirci'yi, Tamirci Muhafız'ı bekliyor.
   Meydan: tek Muhafız 1 Nişancı'yı 24 sn'de yeniyor; yanına Tamirci eklenince 180 sn'de 1 atış, süre bitiyor (saldıran
   kaybeder). Aşındırıcı, Girdap, EMP'ye karşı da aynı. Kuşatma: Muhafız + Tamirci'li 45 baskının 16'sı böyle bitiyor,
   ortalama 79 sn boş bekleme; KM3'te 3 Muhafız + 3 Tamirci %0 yıkım.
   Neden: `mind/siegeCommander.ts` `guard` (`covered`) ve `mind/commander.ts` `guard` (`covered`) Tamirci'yi de korunacak
   gemi sayar; `units.ts` `stepSiege` (`spent`) Muhafız'ı savaşçı sayar, savaşı bitirmez.
   Düzeltme denemesi (motor kopyası): savaşan gemi kalmayınca Muhafız Tamirci'yi bırakır. Dört meydan eşleşmesi de
   kazanılıyor (24–48 sn). Kuşatmada kazanç küçük: 45 baskının 8'i değişti (7 iyi, 1 kötü), ortalama +1,8 puan yıkım.
2. **Kuşatmada Muhafız yan yan kayıyor.** Ekranda hareket süresinin %51'i (motorda %36), hepsi dostuna bakarken.
   Diğer 12 türde %0–14. Neden: `units.ts` `actGuardian` nöbet yerine uçarken hedefi dostu yapar; `turnNose` ve
   web'de `siegeView.ts` `Headings.observe` hedef menzildeyse gidiş yönüne değil hedefe bakar.
3. **Kuşatmada Muhafız dostu ateş ederken susuyor.** Dostu binaya ateş ederken yalnız %22 ateş ediyor. Sustuğu sürenin
   %97'sinde hem binanın menzilde hem dostun kubbede olacağı bir yer var (yalnız mesafe hesabı: yerin boş
   olduğuna ve kubbedeki diğer gemilere bakılmadı, üst sınırdır). Neden: nöbet yeri binaya bakmadan seçilir,
   `actGuardian` yalnız durduğu yerden menzildeki binaya ateş eder, bir adım yaklaşmaz (menzil 1,375 kare, kubbe 4,5).
   Düzeltme denemesi (36 baskın): ateş süresi %31 → %46, yıkım %55,5 → %58,7, kubbe altındaki değer %75 → %73.

## Doğrulanan eksikler (daha küçük)

4. **Kuşatmada EMP'ler aynı kuleyi kilitliyor:** 321 kilidin 84'ü (%26) süresinin yarısından fazlası duran bir kilidin
   üstüne. Meydanla karşılaştırması ölçülmedi. Neden: `chooseBuilding` kilide bakmaz.
5. **Hata değilmiş:** Tamirci sürenin %4,7'sinde bir binanın üstünde, çünkü bilerek uçan şifacıdır (CoC Healer;
   `units.ts` `ROLE` açıklaması). Muhafız için bu süre %0,5.
6. **Kuşatmada burnun iki ayrı hesabı var** (motor `turnNose`, web `Headings.observe`). Mızrakçı %14, Nişancı %11
   hareket süresinde ekranda hafif yan gidiyor; motorda bu %0. Kalkan'da çizim ile motor %3 sürede 30°'den fazla ayrı.
7. **Karışık seviyeli Zırhlılarda boş Tamirciler en yüksek seviyelinin yanına toplanıyor** (`commander.ts` `standBy`,
   `armor === most`). v4.3'ün yan etkisi: önce üç Zırhlı eşitti. 2/3/5 seviyede 3 Tamirci'den 2'si 5'in yanında.

## Elenenler

- Kalkan kuşatmada yanlış yöne bakmıyor: ona ateş eden kulelerin %91'i bariyerinin önünde.
- Yıkılmak üzere olan binaya yürüme: Bombacı'nın yaklaşma süresinin %52'si, Mızrakçı'nın %49'u; ama önlemek yıkımı
  %55,5 → %56,3 yapıyor (fark yok sayılır).
- Yol olarak 5 kareden fazla yakındaki aynı tür bina yerine uzağı seçme: 0 / 1245. Yaşayan binayı bırakma (Muhafız dışında): 0.
- Aşındırıcı'nın binanın içinde durması: köşede 0,2 kareden az taşma, görünmez.
- Odak emrinde ölmek üzere olan hedefi bekleme: %3,6 (emirsiz %2,4).
- Meydanda karışık 24 savaşın hiçbiri berabere bitmedi.

## Hata değil, bilinen karar

- Meydanda Muhafız süresinin %23'ünde boşta: owner "Muhafız B" (2026-12-17), kümenin yanında durur.
- Meydanda Muhafız'ın düşmana dönük yan uçması (%24): plan §5.7, nöbet tutan gemi hedefine bakar.
- Avcı ve Suikastçı menzildeki gemiyi geçip kendi hedefine gider (Suikastçı görünmezken bilerek ateş etmez).

## Ölçülmeyenler

Odak emri: Nişancılara odak emri verilen 12 ayna savaşın 0'ı, emirsiz 12'nin 3'ü kazanıldı. Örnek küçük, nedeni
incelenmedi. Hata 2'nin düzeltmesi denenmedi. Hata 3'ün yıkım farkının (+3,2 puan) tesadüf olup olmadığı sınanmadı;
yıldız ortalaması değişmedi (1,28).

Seviye 3 dışı filolar, farklı diziliş ve yönlerle kuşatma, oyuncu emirli kuşatma ölçülmedi. Sur kapalı (owner kararı).

## 13 maddelik inceleme (owner 2026-12-22: "Bu maddelere tek tek özenli bir şekilde bak")

Bu bölümdeki sayılar düzeltmeden öncedir; owner onayıyla yapılan düzeltmeler en altta. Ölçümler düzeltilmiş motorla (`v4.3`, commit edilmemiş), L3 filolarla.

- **M1 kilitlenme.** Meydan: 1'li ve 2'li bütün "son kalanlar" eşleşmeleri, 5151 savaş. Kilitlenme yok (15 sn'den uzun sessizlik 0). 136 savaş (%2,6) süre dolunca berabere bitti; hepsinde ateş sona kadar sürdü. Çoğunda Koruyucu veya Tamir var. Kuşatma: 1'li, 2'li ve 3'lü kombinasyonlar × KM3 ve KM6, 908 baskın. Kalıcı kilitlenme yok. En uzun hasarsız ara 26 sn; hızlı gemiler ölünce yavaşların üsse yürümesi.
- **M2 kural çakışması.** 60 karışık savaş, izli. A→B→A dönüşü (1,5 sn içinde) gemi başına dakikada en çok 0,71 (Kalkan). En sık: Kalkanın siper olacağı gemiyi değiştirmesi (29), alay ile kendi hedefi arasında gidip gelme (toplam ~60), Dev Zırhın nöbet ile en yakın hedef arasında kalması (9).
- **M3 emirler.** Kuşatma: 12 tür × 6 emir; hepsi emre uydu, bina düşünce kendi aklına döndü, boşta durma 0 sn. Meydan odak emri: 27 temel savaş × gemi grubu × hedef grubu. Uzun menzilliyi arka hatta yollamak +12,0 puan can farkı, kazanma %34 → %52. Bütün filoyu yollamak −15,8, tank ve yakıncıları yollamak −9,1. Sebep adayı: odaklı yakıncı, silahı hazır ve menzilinde düşman varken sürenin %41–57'sinde ateş etmiyor (`field.ts` `choose` odak dalı).
- **M4 durum geçişi.** Rastgele emir, odak ve kapsülle 419 canlı savaş. Kuşatmaya geçen 398'inde yer, can oranı, en yüksek can ve gövde sayısı birebir taşındı. **Bulgu:** meydan sürerken üsse atılan kapsül o an düşmüyor, kuşatma başlayınca düşüyor (`battle.ts` `throwDue`). Ölçülen örnekte 11 sn sonra düştü, ilk gemi oraya 11 sn daha sonra vardı; içinde geçen gemi süresi 0,0 sn. Meydanın bittiği anda açık olan alan kapsülünün kalanı (ortalama 3,9 sn) siliniyor.
- **M9 aynı sonuç.** Aynı 419 savaşta telefonun oynadığı ile sunucunun komutlardan yeniden oynadığı: 419/419 aynı (`hashBattle` ve sonuç).
- **M3 ek (karşı deney).** Kopya motorda odaklı gemi, hedefi menzil dışındayken yolda menzilindeki düşmana ateş etti: bütün filo → arka hat −15,8 → +5,1 puan, yakıncılar → arka hat −9,1 → +8,5, tanklara emir −11,8 → −2,6. Sebep doğrulandı.
- **M3 ek (Tamir gemisi).** Yalnız Tamir gemileri seçiliyken verilen odak emri 3 haktan birini yiyor ve 6 sn bekletiyor, hiçbir gemi emri almıyor (`liveRaid.ts` `focusAt`, `field.ts` `focusField`). Kuşatmada Tamir gemisine bina emri verilince hedef işareti çiziliyor, gemi bir şey yapmıyor.
- **M5 Suikastçı (kuşatma).** Görünmezlik (10 sn) kuşatma başlayınca sayıyor, gemi üsse yolda. Ev filosu yokken kule menziline 15,0 sn'de varıyor: 72'de 0'ı hâlâ görünmez. Küçük ev filosunda %33 (0,4 sn kala), eşit filoda %100 (2,0 sn kala). Suikastçıların %100'ü kayıp, gemi başına 1,0–2,3 vuruş. `units.ts` `actAttacker` `u.stealth--`. Owner kararı (2026-12-18) "kuleler onu görmedi, yeniden görünmez" boşa düşüyor.
- **M6 EMP (kuşatma).** Kilitli kuleye tekrar darbe %34 → %17'ye indirilebiliyor; yıkım +1,1 ± 0,8 (48 baskın). Kazanç küçük, kanıt zayıf.
- **M7 hareket.** Meydan, 36–420 gövdelik filolar: NaN yok, alan dışı 0 sn, %35'ten derin iç içe girme 0, takılma en çok %1,1. Kuşatma: aynı hava katmanında duran gemi başka gemiye %35'ten derin girmiş: normal filoda sürenin %4,2'si, çok kalabalıkta %11,5; uçarken %7,8 / %23,0. En çok yan yana duran iki Tamir gemisi, Koruyucu ile Nişancı.
- **M9 adalet.** 261 rastgele savaş, taraflar değiştirilerek: kazanan hiç değişmedi. Bir savaşta son bitte (1e-17) fark var, sonucu etkilemedi. Filo listesinin sırası 261'de 6 kazananı değiştirdi (yer dizilişi değişiyor).
- **M10 uç değerler.** Boş üs, tek gemi, yalnız Tamir, L1/L10 karışık, %0,01 canlı filo, son tikte emir ve kapsül: çökme yok, bozuk can yok. Yalnız Tamir'den oluşan filo 0. saniyede baskını kaybediyor.
- **M11 ekran (kuşatma).** (a) Bariyerin veya kubbenin durdurduğu kule mermisi ekranda gövdeye kadar gidiyor: tek atışlı anlarda 817/817 (`siegeView.ts` `SiegeWatcher`, `blocked` yok; meydanda var). (b) Tamir sayısı hep +23 yazıyor; gerçekte ortalama 14,2, 100. saniyeden sonra 7,8.
- **M13 performans.** Bu PC'de tam savaş 1,2–3,6 sn (240–320 yuva, ısınmamış). En ağırı yalnız Sürü: 420 gövde 2,8 sn, 560 gövde 3,6 sn. Sunucu bunu olay döngüsünde ve transaction içinde koşuyor (`resolve.ts` `runBattle`).
- **M1 ek.** Karışık seviyeli (L1–L10), 1–3 türlü 3245 rastgele küçük savaş: sessiz biten 0, süreyle berabere 43 (%1,3).
- **M5 Suikastçı (karşı deney).** Kopya motorda görünmezlik sayacı gemi üsse girince başladı: kule menziline varanların %100'ü görünmez (9,2 sn kala), vuruş 2,0 → 3,3, yıkım 19,1 → 23,8 (+4,7 ± 1,7; 24 baskın). Kayıp yine %100.
- **M8 yapı.** Bariyer onarımı ve görev dağıtıcı iki savaşta aynı. Bilinçli farklar: kuşatmada alay yok, tamir yorgunluğu kuşatma başında sıfırlanıyor. Ayrışma ekran kodunda: meydan motorun olay listesini çiziyor, kuşatma iki kareyi karşılaştırıp tahmin ediyor (M11'in kök nedeni). Kuşatmada gemi–gemi savaşı kodu (`fightUnit`, `nearestFoe`, `prefersShips`) ölü: üste ev gemisi yok.
- **M12 testler.** 21 kural kopyalarda tek tek bozuldu; altın (golden) testler hariç 463 test. 19'u yakalandı. Kaçan 2: (a) "bina düşünce emir silinir" satırı (`units.ts` `actAttacker`, `u.order = -1`): silinince emirli gemiler savaş sonuna kadar yıkılmış binada kalıyor, hiçbir test fark etmiyor. Kod bugün doğru, test eksik. (b) Ateş anındaki "bitmiş hedefe atma" kontrolü: silinince boşa atış oranı ölçülür biçimde değişmiyor, hedef seçimi zaten aynı işi yapıyor.
- **M13 ek.** Isınmış ölçüm, KM8 yuvası (240): Sürü–Sürü 1,8 sn, Sürü–Tamir/Koruyucu/Kalkan 2,6 sn, karışık 1,2 sn. PC o sırada yüklüydü (yük 7,8), sayılar üst sınır sayılmalı. Owner kapısı ≤ 1 sn (ağır → KM5). Telefonda savaşın ilk 10 sn'sinde adım PC'de ortanca en çok 3,6 ms (bütçe 33 ms); telefonda ölçülmedi.

**Bakılmayan:** gerçek telefonda akıcılık, uzun denge turnuvası (izin ister).

## 13 maddelik incelemenin düzeltmeleri (owner onayı 2026-12-22, uygulama 2026-12-23)

Owner: "1. Tamam. 2. Evet yolda giderken atış yapabilirler. 3. Meydan sürerken üsse kapsül atmayı kapatabilirsin."

- **Odak emri:** emirli gemi gruba giderken menziline giren düşmana ateş eder; hedefi ve yönü değişmez (`field.ts`). Görünmez
  Suikastçı yolda ateş etmez. Ölçü (seçenek başına 117 savaş): arka hatta emirle kazanma bütün filo %34 → %42, kısa
  menzilliler %34 → %45, uzun menzilliler %34 → %53. Tanklara emir hâlâ kazandırmıyor (%38, emirsiz %38).
- **Suikastçı:** görünmezlik yalnız üssün üstünde sayılır (`units.ts` `actAttacker`). Kule menziline görünmez varan %0–100 → her
  durumda %100 (9,2 sn kala). Ev filosu yokken gemi başına vuruş 3,3.
- **Kapsül:** meydan sürerken üsse atılmaz, harcanmaz, uyarı çıkar (`battle.ts` `takesCapsule`, `liveRaid.ts` `FIELD_FIRST`).
  Sunucu eski bir istemciden gelen böyle bir kapsülü harcamaz; kapsül filoyla eve döner.
- **Tamir gemisi:** saldırı emri almaz; yalnız onlar seçiliyken hak yanmaz, uyarı çıkar (`REPAIR_ORDER`).
- **Kuşatma ekranı:** kule mermisi bariyerde veya kubbenin kenarında biter; tamir sayısı motorun gerçekten verdiği candır
  (`types.ts` `ShotStop`, `mends`). 16 baskın: durdurulan 844 atışın 844'ü doğru, ekrandaki tamir toplamı 14.225, gerçek 14.199
  (yuvarlama). Meydanda kubbenin durdurduğu atışta aynı hata vardı, o da düzeldi (`battleView.ts`).
- **Eksik test:** "bina düşünce emir silinir" artık testli; kural bozulunca test kırılıyor.
- **Değişmeyenler:** 621 rastgele canlı savaş, sunucu tekrarıyla birebir aynı bitti. Görev ölçüleri aynı. Motor hızı aynı
  (en iyi 158 → 160 ms; ağır savaş 644 → 666 ms). Node, Chromium, WebKit, Firefox aynı sonucu veriyor.
- **Tarayıcıda bakıldı** (350×760): iki uyarı ve bariyerde duran kule mermisi. Kubbede duran mermi yalnız testle doğrulandı.
- **Son review (2026-12-23):** bütün fark baştan okundu. İki kusur bulundu ve düzeldi: yalnız Tamirci seçiliyken alttaki yazı
  "bir düşmana dokun" diyordu (`BattleHud.tsx` `fieldPick`); Suikastçı kartı "en fazla 10 saniye" diyordu, kuşatmada yol
  sayılmadığı için yanlıştı (6 dil).
- **Bilinen etki:** kuşatmada tamir sayısı artık meydandaki kurala uyar: 1 sn'de gemi canının %5'inden az tamir sayı göstermez.
  Tamir olan saniyelerin yaklaşık %60'ında sayı görünüyor (27 baskın, L1/L3/L6).
- **Alıştırma savaşının donması düzeldi (owner onayı 2026-12-23; eski kod):** oyuncu emri veya kapsülü ders başlamadan verdiyse
  ders açılıp hemen kapanıyordu; o arada gelen eski bir sahne karesi dersi yeniden açıyor, savaş duruk kalıyordu. Artık
  dersin istediği zaten yapıldıysa ders hiç açılmaz (`PracticeRaidScreen.tsx` `ordered`, `threw`; test
  `v2base-practice-lesson.test.tsx`).
- **Dört dronlu Sürü ile birleşme (2026-12-23):** yayın motoru v4.3 = v4.2.1 (dört dron, `feat/v2-fleet-room`) + bu inceleme.
  Bu incelemenin dokunmadığı sabit savaşlar v4.2.1 ile bit bit aynı; yalnız `emptySky` (Suikastçı) ve `g9SynergyRaid` (Muhafız)
  değişti. `g9SynergyRaid` 60 küçük zaman farkıyla: ortalama yıkım %97,7 → %95,9, ortanca iki motorda %100. 24'er tam savaşta
  ortalama yıkım: Muhafızlı filo %51,8 → %52,8, zırhlı %45,5 → %46,5, Suikastçılı %9,0 → %16,2.
- **Muhafız gemisini daha sık bırakıyordu, düzeldi (2026-12-23):** bina vurmak için uzaktaki yerine geçince kendi gemisini daha
  kolay değiştiriyordu (kuşatmada dakikada 3,5 → 3,9; kapı 4). Artık gemisi bina vururken geminin yanındaki yerler de aynı
  sıkılıkla tutulur: 3,1 (`siegeCommander.ts` `guard`; 6 tohum).
- **Dört dronlu Sürüden gelen pay (10 tohum, v4.2 → v4.2.1):** Avcının A-B-A hedef değişimi dakikada 0,95 → 1,01 (kapı 1);
  yalnız ölen gemi %7,76 → %8,04 (kapı 8). Bu incelemenin eklediği (1,11 ve %8,13) yalnız şu andan gelir: bir tarafta sadece
  Muhafız ve Tamirci kalınca Muhafız artık savaşır (owner 2026-12-22). **Owner kararı 2026-12-23:** sınırlar 8 ve 1 kalır; ölçüm
  bir tarafın savaşan son gemisinin ölümünü ve karşıda son iki gemi kalmışken yapılan hedef değişimini saymaz
  (`fleetMetrics.ts`). Üç tohumda: %7,76 ve 0,86.
