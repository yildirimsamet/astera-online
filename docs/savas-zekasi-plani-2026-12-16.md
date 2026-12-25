# Savaş Zekası Planı — her gemi kendi işinde en iyi, filo bir takım (2026-12-16)

> Owner isteği (2026-12-16, aynen): "Ben her geminin kendi işini en iyi şekilde yapmasını istiyorum aynı zamanda bu
> gemilerin bir takım gibi bir filo gibi hareket etmelerini istiyorum. Yani sadece onarıcı ve escort örnegine takılıp
> kalma. … Muhafız'ın olayı ne? gemileri korumak demi, o zaman algoritmayı ona göre yapıcaz, uygun kim varsa onu
> otomatik korusun işte. … Senden komple bir iyileştirme istiyorum. Mümkün oldukça kanıtlanmış algoritmaları bularak ve
> kendimize uyarlayarak ilerleyelim, amerikayı yeniden keşfetmeye gerek yok."
>
> Önceki şikâyet (aynı gün): onarımcılar canı dolu gemiye yöneliyor ve balık sürüsü gibi hep birlikte dönüyor; eskort
> korunanın dibine yapışıyor; gemiler titreyerek ilerliyor; "aptal saptal bir şeyler yapmaya çalışan güruh gibi".
>
> Araştırma: `docs/savas-zekasi-arastirmasi-2026-12-16.md` (algoritmalar, açık kaynak oyunlardan doğrulanmış bulgular).
> Kapsam: meydan (`packages/rules/src/siege2d/field.ts`). Kuşatma (`units.ts`) F6'da aynı katmanları alır; **meydandaki
> filo-filo aklı tamamen bitmeden kuşatmaya geçilmez** (owner 2026-12-16).
> Bu belge plan **ve defterdir** (§9): her bulgu ve karar anında buraya yazılır.

## 1. Kararlar

| # | Karar | Kaynak |
|---|---|---|
| Z1 | Muhafız korumaya en uygun dostu **otomatik** korur. Uygunluk = tehdit altında olması × değeri. Oyuncu atama yapmaz. | owner 2026-12-16 |
| Z2 | Hedef iki katmanlı: **her gemi kendi işinde en iyi** + **filo takım gibi**. Onarımcı ve eskort yalnız örnekti. | owner 2026-12-16 |
| Z3 | Mümkün olan her yerde kanıtlanmış algoritma; kendi icadımız yalnız yapıştırıcı kod. | owner 2026-12-16 |
| Z4 | Oyun kuralları (statlar, menziller, RPS, parçalar, kapsüller, odak emri) değişmez; değişen, gemilerin bu kuralları nasıl oynadığıdır. Tek istisna Z5. | plan |
| Z5 | Bombacı mermisini hedefin **varış anındaki tahmini yerine** atar (lead targeting). Bu, nişan almaktır, kural değil. | plan; owner'a teslimde gösterilir |
| Z6 | Sıra: önce meydan (filo-filo) aklı F1–F5 ile tamamen biter, sonra kuşatma (F6). | owner 2026-12-16 |
| Z7 | Her faz AI laboratuvarında senaryo senaryo izlenerek ilerler (`?fieldai=1`); kapı sayıları tek başına yetmez. | owner 2026-12-16 |
| Z8 | Akıl TypeScript'te kalır; Rust servis yok. Motor sunucuda ve istemcinin birebir simülatöründe (`meydanSim.ts`) aynı kodla, deterministik ve ayna simetrik koşmalı; ayrı servis istemci simülasyonunu bozar, WASM iki tarafa da araç zinciri + Android maliyeti ekler. Darboğaz algoritma, dil değil. Bütçe (`< 300 ms`) tutmazsa önce profil (`EN-19`), sonra ortak Rust→WASM çekirdek seçeneği. | owner'ın sorusu 2026-12-16; karar plan |

## 2. Her geminin işi (tasarım + kod + oyuncu metninden)

| Gemi | İşi (bir cümle) | Bugün nasıl yapıyor | İyi yapınca ölçü |
|---|---|---|---|
| Sürü (`SWARM`) | Zırhsız/bariyerli hedefi eritir; tank başına en çok 5 dron, fazlası kanattan arka hatta taşar | en yakın hedef; dakikada 32 hedef değişimi, 99 burun dönüşü | zırhlıya vuruş ≤ %8 (yumuşak hedef varken), titreme yok |
| Zırhlı (`BULWARK`) | Ön hattı tutar, ateşi çeker (alay), yakındaki 3 hedefe vurur | en yakın hedef | ön hat ilk yükü alır (mevcut his testi), kümeye dalar |
| Kalkan (`SHIELD`) | Bariyerini düşman uzun toplarına çevirip arkadaki dostlara gelen atışı keser | burnu yakın hedefe döner; uzun atışların yalnız %27'si duruyor | uzun atış durdurma ≥ %45 |
| Muhafız (`GUARDIAN`) | Tehdit altındaki değerli dostun tehdit tarafında durur, alayla ateşi üstüne çeker, korunanı vuranı vurur | en yakın dostun dibine yapışık (0,12 kare); örtme %55,8 | örtme ≥ %85 |
| Avcı (`HUNTER`) | Hafif gemileri ve arka hatta dalanları avlar | hafif hedef varken vuruşların %53'ü hafife | hafife vuruş ≥ %80; peel'e ilk koşan |
| Suikastçı (`ASSASSIN`) | Görünmezken kanattan dolanır, arka hattı (onarımcı, nişancı) indirir | arka hatta %100 vuruyor (iyi) | korunur; birden çok suikastçı aynı hedefe yığılmaz |
| Tamirci (`REPAIR`) | Yaralıları paylaşarak onarır, ateşten uzak durur | %96,8 sürü, dakikada 15,7 hasta değişimi, %10,8 boşa onarım | sürü (ölüme daha yakın başka gemi varken hepsi tek hastada) ≤ %5, değişim ≤ 4/dk, boşta ≤ %3 |
| Aşındırıcı (`SHREDDER`) | Dostlarının vurduğu zırhlı hedefin zırhını kırar | zırhlı varken %66 isabet | ≥ %85 |
| EMP | Yoğun kümeyi, özellikle kalkan/alaycı gemileri susturur | darbe başına 2,8 yeni susturma | ≥ 3,5; kalkanlı/alaycıyı öncele |
| Girdap (`VORTEX`) | Kümeyi yavaşlatıp çeker, arka hatta dalanları durdurur | kuyu açılışında 2,9 düşman; dakikada 102 burun dönüşü | ≥ 3,5 |
| Bombacı (`BOMBER`) | Kümeye alan hasarı | patlama başına 1,8 isabet, %8,4 boş | ≥ 2,5, boş ≤ %3 |
| Mızrakçı (`LANCER`) | Hattı boydan boya deler | mızrak başına 1,7 gemi | ≥ 2,2 |
| Nişancı (`SNIPER`) | Uzaktan zırhlıyı deler, bariyere ateş etmez | atışların %19,7'si bariyere takılıyor | ≤ %8 |

## 3. Takımın işi

| Takım davranışı | Bugün | İyi yapınca |
|---|---|---|
| Peel: arka hat yakından vurulurken bir savaşçı saldırgana döner | %5,6 | ≥ %60 |
| Yalnız ölüm (8 kare içinde dost yok) | %12,1 | ≤ %6 |
| Ateş paylaşımı: ölecek hedefe boşa atış | %1–7 (gemiye göre) | ≤ %3 her gemide |
| Arka hat ön hattın önünde | %0,3 | ≤ %1 (korunur) |
| Ön hat ilk 15 sn yükü alır, hatlar birlikte ilerler, savaş 25–60 sn | his testleri geçiyor | korunur |
| Combo: Aşındırıcı kırdığına Sürü vurur; EMP kalkanı susturunca Nişancı ateşler; Girdap çektiğine Bombacı atar | tesadüfi | etkinlik puanıyla kendiliğinden (§5.4) |

## 4. Titreme ve akış (bütün gemiler)

Taban: burun dönüş değişimi dakikada 16–102, hedef değişimi 4–32, yanal yön değişimi 3–27 (Sürü).
Hedef: her gemide burun ≤ 12/dk, hedef ≤ 8/dk (Sürü dronu ≤ 12/dk), yanal ≤ 6/dk.

Ölçüm aracı: `packages/rules/test/fleetMetrics.ts` (5 dizilim × 5 × 2 formasyon × 2 = 100 savaş, 13 geminin hepsi).

## 5. Yapı — kanıtlanmış algoritmalar ve yeri

Modüller `packages/rules/src/siege2d/mind/` altında; `field.ts` orkestratör kalır. Determinizm (detMath, `localId`
eşitlik bozma, iki takım aynı tikte düşünür → ayna simetrisi), `< 300 ms` CPU kapısı ve mevcut tüm testler korunur.

### 5.1 Ortak tahta — `board.ts`
- **Gelen hasar defteri** (Zero-K Overkill Prevention): bugünkü `incomingDmg` zaten bunun tek sayılık hali; korunur.
- **İddialar** (Halo 3 kapasite, `DI-09` jeton): `mend[patient]`, `guard[ward]`, `peel[diver]`, `pulse/well alanları`.
- **Tehdit**: kim kimi vuruyor (`f.target`, menzilde) → dost başına gelen saniyelik hasar (DPS) ve saldırgan listesi.
- **Yardım bayrağı** (Starsector `NEEDS_HELP`, süreli): yakından vurulan arka hat gemisi.

### 5.2 Komutan — `commander.ts` (takım başına 2 Hz, iki takım aynı tikte)
Açgözlü kapasiteli atama (Halo 3: en düşük maliyetli (birim, görev) çiftini al, kapasiteyi düş, tekrarla):
- **Onarım:** görev = yaralı dost; öncelik = eksik can × değer × tehdit; kapasite = açığı ufukta kapatacak tamirci
  sayısı (çoğunlukla 1); maliyet = varış süresi. Boştaki tamirci ön hattın arkasında bekler.
- **Muhafız:** görev = tehdit altındaki değerli dost (arka hat, tamirci, düşük zırh); kapasite 1; yapışkan: yalnız
  korunan ölünce ya da yeni aday %50 daha değerliyse değişir.
- **Peel:** görev = yardım bayrağı kalkmış arka hat gemisine dalan saldırgan; adaylar Avcı, Muhafız, Sürü, Zırhlı,
  Kalkan; kapasite = saldırganın canını 3 sn'de indirecek sayı.

### 5.3 Gemi aklı — `utility.ts` (IAUS / Dual Utility)
- Kararlar (uygulandı, F3): menzildeki hedefte silah hazır olunca yeniden düşünür (atış başına bir karar; burun ve rota
  dolumda sabit); hedef menzil dışındaysa 2 Hz, `localId` ile kaydırmalı (Endless Sky: "her gemi hedefini saniyede ~2
  kez değiştirir"). 10 Hz + %25 atalet ölçüldü, Aşındırıcı'yı dakikada 34,7 değişime çıkardı; geri alındı.
- Aday hedef puanı = eğrilerin çarpımı: erişim, rol tercihi, **etkinlik** (zırh/bariyer sonrası beklenen hasar), bitirme
  değeri, defter (ölecek → 0), iddia doluluğu, peel/görev terimi, odak emri.
- **Bağlılık:** şu anki hedefe ×1,25 atalet (değer ve süre); asgari süre yerine atış başına karar; hedef ölür/görünmez
  olur/defter bitirir/odak emri gelirse anında bırakır.
- **Etkinlik atışın indiği gemide okunur** (uygulandı): önünde bariyer olan hedefe atış o Kalkan'a atıştır; bariyer
  darbeyi zırhsız ve bütün alır (atış boşa gitmez, bariyeri kırar). "Bariyere 0" ilk sürümü RPS'yi ve "tanklar yükü
  alır" kuralını kırdı (defter 2026-12-17).
- Alay (taunt) fizik kuralı olarak aynen kalır (karar sonrası).

### 5.4 Rol yetenekleri — kanıtlanmış yardımcılar
- **Alan hedefi (Bombacı, EMP, Girdap):** aday merkezler = düşman konumları; puan = yarıçap içindeki ağırlıklı düşman
  (EMP: susturulmamış, kalkan/alaycı ağır; Girdap: arka hatta dalanlar ağır). Bombacı varışta tahmini konuma nişan alır
  (lead targeting, karşılaşma denklemi; Endless Sky `RendezvousTime`).
- **Mızrak:** her düşman bir yön adayı; puan = o çizgideki düşman sayısı × zırh tercihi.
- **Etkinlik terimi** combo'ları kendiliğinden doğurur: zırhı kırılmış hedefte Sürü'nün etkinliği 0,2'den 0,9'a çıkar;
  EMP'nin susturduğu Kalkan arkasındakileri örtmez, Nişancı onlara açılır.

### 5.5 Konum seçici — `places.ts` (Tactical Position Selection, Crysis/Killzone)
Aday nokta üret → filtrele → puanla; seçilen slot **dayanağa göre ofset** olarak saklanır (dayanak kıpırdadıkça slot
zıplamaz) ve yalnız yeni aday %15 daha iyiyse değişir (histerezis).
- **Yakın dövüşçüler:** hedefin çevresinde, saldıran sayısına göre açılara dağılmış saldırı slotları (battle circle,
  `DI-09`) → itişme biter.
- **Kalkan:** düşman uzun topu → bizim arka hat çizgilerini en çok kesen ön nokta (bodyblock); burnu tehdit ağırlıklı yöne.
  (F4'te kurulan: komutan perde işi verir — şu an uzak topun vurduğu gemi; Kalkan onun gövdesinde, ateş yönünde durur,
  burnu ateşe; iş uzak ateş kesilince biter. Ayrıntı §9.)
- **Muhafız:** korunan + tehdit yönü × (yarıçaplar + 0,6), alay yarıçapı (4,4) içinde.
- **Uzun toplar:** menzil bandında, kendi ön hattının arkasında, düşman bariyeri ateş hattını kesmeyen nokta.
- **Tamirci:** hastanın tehdit tarafının tersinde, `0,7 × menzil`.
- **Herkes (kanatçı hariç):** dost kütlesinden 10 kareden fazla kopma cezası → yalnız ölüm azalır.

### 5.6 Hareket — `steer.ts` (Context Steering, Fray)
16 yön; ilgi = slot; tehlike = dostlarla ayrılma, duvar, düşman yakın menzili; varışta yavaşlama; hız yumuşatma
(mevcut `GRIP`). `settle` yalnız iç içe geçmeyi önleyen son güvenlik olarak kalır.

### 5.7 Burun — Endless Sky ölü bandı
Nişan modu histerezisli: menzil içinde girer, `menzil + 1,5` dışında çıkar. Hedef ve gidiş yönü ağırlıkla karışır;
yön değişince dönüş sönümlenir. Kalkan için hedef yön = tehdit ağırlıklı yön.

## 6. Fazlar (her faz: önce kapı testi kırmızı → uygulama → yeşil → bağlı testler)

| Faz | İş | Kapı (`siege2d-fleet-craft.test.ts`) |
|---|---|---|
| F0 | Ölçüm aracı + taban (bitti) | — |
| F0b | AI laboratuvarı (`?fieldai=1`, `apps/web/src/fieldai-lab/`) + senaryo kütüphanesi (`siege2d/mindScenarios.ts`, 17 senaryo) + karar izi (`createField({ trace: true })`, TARGET/MEND/GUARD + neden) (bitti) | `siege2d-field-trace.test.ts`, `fieldai-lab.test.ts` |
| F1 | Akış: bağlılık (atalet), Sürü kilidi sıradan bağımsız, sıkışan topçu tehdidinde kalır, burun ağırlığı (Endless Sky), menzil histerezisi, HEAL olayı gerçek miktar (bitti, motor v4.2) | titreme ≤ 2/dk (Tamirci, Muhafız F2'de), A→B→A ≤ 1/dk, hedef ≤ 8/dk (Sürü ≤ 12; ölmek üzere olan hedeften ayrılmak sayılmaz), gösterilen = eklenen onarım |
| F2 | Tahta + Komutan: onarım, Muhafız, peel atamaları | sürü (yeni tanım, owner 2026-12-17) ≤ %5, değişim ≤ 4/dk, boşta ≤ %3, örtme ≥ %85, peel ≥ %60 |
| F3 | Gemi aklı: utility + rol yetenekleri (alan, mızrak, lead) | Avcı ≥ %80, Sürü zırhlı ≤ %8, Aşındırıcı ≥ %85, EMP ≥ 3,5, Girdap ≥ 3,5, Bombacı ≥ 2,5/≤ %3 boş, Mızrak ≥ 2,2, boşa atış ≤ %3 |
| F4 | Konum seçici + context steering | Nişancı bariyer ≤ %8, Kalkan durdurma ≥ %45, yalnız ölüm ≤ %6, yanal ≤ 6/dk |
| F5 | Görsel doğrulama (350 px sekans) + denge (uzun test owner izniyle) + owner playtest | his testleri, turnuva kapıları |
| F6 | Kuşatma (`units.ts`) aynı tahta/bağlılık katmanını alır | kuşatma testleri |

**Owner görevleri (2026-12-17, sıraya alındı):**

- **G1 — Meydandan kuşatmaya kesintisiz geçiş:** meydan kazanılınca filo üssün kenarına kayıp toplanmasın, kuşatma
  sonra başlamasın. Meydan biter bitmez kuşatma filonun durduğu yerden başlasın; gemiler kendi hızlarıyla üsse ilerlesin,
  öndekiler daha erken vurmaya başlasın. **Yapıldı 2026-12-17** (§9); hızlıların önden gidip tek başına ölmesi owner kararıyla oyuncu becerisi (A, 2026-12-17).
- **G2 — Sur (ENERGY_WALL) gizli yayın:** sur silinmez, gizlenir (beğenilmezse geri açılır): menüden (yapı dükkânı),
  gemilerdeki "surdan atlar" ikonundan ve görünen başka her yerden gizlensin; Komuta Merkezi seviye atlaması için sur
  şartı varsa kalksın. **Yapıldı 2026-12-17** (§9): tek anahtar `V2_WALLS_ENABLED` (`base2d/flags.ts`).
- **G3 — Muhafız takım kubbesi** (owner K2 2026-12-08, `savas-kalbi-plani` §4.1; onay 2026-12-17 "Bu şekilde
  yapalım. Önce örnekleri araştır"). Alay ve tek gemi koruma (korunan değişimi 5,1/dk) yerine kubbe.
  - **Örnekler:** Spring/Zero-K `PlasmaRepulser.cpp` (küre; güç ≥ hasar ise mermiyi yutar, yoksa geçer; vuruştan sonra
    dolma gecikmesi; yalnız dışarıdan giren), FAF `lua/shield.lua` (can havuzu; yalnız düşman mermisi; gecikmeli dolma;
    0'da çarpışma kapanır, `ShieldRechargeTime` sonra döner; üst üste kubbelere %15 taşma), Zero-K wiki (kubbede
    patlayanın alanı yakındakilere yine değer; içeri sıçrayan atlar; EMP kubbeye 1/3), Overwatch Winston (kubbe 800 can,
    8 sn; dışarıdan içeri atış geçmez, dostlar dışarı atar; içeri giren düşman içeridekileri vurur, dışarı atamaz), CoC
    Grand Warden ("dost birlik kümelerini arar, arkalarında savaşır"; çevresindekilere edilgen aura).
  - **Bizim kural:** Muhafız'ın çevresinde `DOME.radius` yarıçaplı kubbe, onunla yürür. Dışarıdaki düşmanın içeri giren
    her atışı (hedef içeride ya da kubbenin arkasında) kubbenin kenarında durur. İçerideki düşman serbest vurur (Sürü,
    Suikastçı, yakın dövüşçü karşı hamledir). Dostlar dışarı serbest atar. Havuz Kalkan bariyeriyle aynı yapı (Starsector/
    FAF): darbeyi bütün yer, sızdırmaz (R2-F8), sakinlikten sonra dolar, 0'da aşırı yük → `down` → `raised` ile döner.
    Mızrak: içeride/arkada vurduğu her gemi için darbe kubbeye (aşındırır). Bombacı mermisi kubbe içinde patlarsa kubbe bir
    kez yer, içeridekiler korunur, dışarıdakiler yine yer (Zero-K). Ölüm şarapneli ve tuzaklar içeriden: durmaz. EMP
    Muhafız'ı susturursa kubbe patlar (tam `down`). Birden çok kubbe/bariyer: atış yolunda ilk karşılaştığı durdurur.
    Muhafız alay etmez (kubbe alayın yerini alır); Kalkan alayı sürer. Kuşatmada aynı kural (K1): kule/havan atışı.
  - **Akıl:** iş = dost başına küme değeri: o dostun `DOME.radius`'u içindeki her dostun koruma değeri × tehlike (CoC
    "kümeyi ara"); aynı atayıcı + `GUARD_KEEP`. Hedef nokta = kapsanan kümenin ağırlıklı merkezi. Düşman aklı atışın
    nereye düştüğünü `wallFor` ile görür (kubbe dahil): değer kubbe sahibinden okunur.
  - **Başlangıç sayıları (kalibrasyon ayrı):** yarıçap 4,5 (3,5 sıkı üçlüyü hiçbir noktadan örtemedi; 4,5 bir yan + iki
    çapraz örter), havuz 220 (Kalkan bariyerinin ~yarısı: Winston/Reinhardt oranı; 600'de Muhafız Kalkan'dan dayanıklı
    oldu, owner 2026-12-07 kuralı kırıldı), sakinlik 2,2 sn, dolma 20/sn (boştan dolma Kalkan'la aynı ~11 sn), aşırı yük
    5 sn, dönüş %50. **Yapıldı 2026-12-17** (§9).
  - **Kapı testleri:** dışarıdan içeri atış kubbede durur / kubbenin arkasındaki de korunur / içerideki düşman vurur /
    dost dışarı atar / 0'da aşırı yük, süre, %50 dönüş / sakinlikte dolma / EMP patlatır / Bombacı mermisi / mızrak /
    Muhafız alay etmez / kuşatmada kule ve havan / akıl en çok tehlikedeki kümeye gider ve bağlı kalır / düşman aklı
    kubbe arkasını açıktakinden az değerli görür. Ölçüler: "ateş altındaki dost kubbe içinde" payı, korunan değişimi.

Her fazda ayrıca: D1–D5 (`siege2d-fleet-mind.test.ts`), owner his kuralları (`siege2d-field-feel.test.ts`),
determinizm, ayna simetrisi, `< 300 ms` CPU, RPS ve parça kapıları, erken denge turnuvası (`siege2d-early-balance`).
Hedef sayılar varsayımdır; ilk izlemede owner'la ayarlanır. Bir kapıyı geçirmek için kural/test gevşetilmez.

**Senaryo senaryo çalışma (Z7):** her faz başında ilgili senaryolar labda izlenir ve sorun karar izinden okunur
(hangi gemi neyi, hangi gerekçeyle seçti). Düzeltme sonrası aynı senaryo aynı seed'le yeniden izlenir; 350 px ekran
görüntüsü defterde not edilir. Yeni bir sorun görülürse önce senaryosu kütüphaneye eklenir, sonra düzeltilir.
İz yalnız labda tutulur (`trace` yoksa hiçbir şey yazılmaz); savaş sonucunu değiştirmez (golden testler aynı).

El kitabı: `DI-09` (jeton/kapasite), `EN-16` (yumuşatma), `EN-17` (seed'li rastgelelik), `EN-19` (bütçe, önce profil),
`EN-20` (davranış verisi), `GF-15` (okunabilirlik), `PT-04` (tek sayıyı ölçerek iyileştir), `PT-05` (kare kare izleme).

## 7. Riskler

- **Denge kayar:** akıllı gemi aynı statla daha güçlü. F5'te turnuva; uzun testler yalnız owner izniyle.
- **CPU:** utility her gemide her düşmana bakmaz; aday = menzil+8 içindekiler + en yakın 4 + atanmış/odak (ızgara).
- **Ayna simetrisi:** iki takım aynı tikte, aynı sırayla, `localId` eşitlik bozmalı düşünür.
- **Paylaşılan worktree:** web dosyalarında başka ajan çalışıyor; bu plan `packages/rules` içinde kalır, debug
  katmanı yeni dosyada yapılır, yalnız adı verilen yollar stage edilir.

## 8. Taban ölçüm (2026-12-16, `fleetMetrics.ts`, seed 1, 100 savaş, ort. 42,2 sn, A/D/beraberlik 47/45/8)

```
ship      nose/min  target/min  side/min  wasted%
SWARM         99.4        32.1      27.0      3.6
BULWARK       44.0         7.1       3.4      2.2
SNIPER        39.5        11.1       2.6      5.4
SHIELD        56.5         4.9       3.9      1.6
REPAIR        56.4         0.0       4.3        —
SHREDDER      38.2        11.9       4.8      4.0
HUNTER        50.8         6.0       3.2      1.0
BOMBER        52.8        12.9       4.5        —
EMP           61.4        16.6       5.2      4.4
GUARDIAN      79.4         7.3      10.4      2.2
ASSASSIN      16.5         3.6       7.7      0.9
LANCER        54.5        13.3       3.2        —
VORTEX       102.5        15.0       3.5      6.9
REPAIR   herd 96.8%  switches 15.7/min  overheal 10.8%  idle-while-hurt 3.9%
GUARDIAN cover 55.8%
SHIELD   long shots stopped 27.0%
SWARM    hits on armour≥5 12.6%
HUNTER   hits on light 53.4%
ASSASSIN hits on back line 100.0%
SNIPER   shots blocked 19.7%
LANCER   through/lance 1.7
BOMBER   hits/burst 1.8  empty 8.4%
EMP      new jams/pulse 2.8  already-jammed/pulse 0.0
VORTEX   foes in well 2.9
SHREDDER shred on armour≥5 66.4%
TEAM     back line ahead of front 0.3%  lonely deaths 12.1%  peel 5.6%
```

## 9. Defter

- 2026-12-16: Muhafız'ın meydandaki koruması yalnız alay (taunt, `TAUNT_RADIUS` 4,4) + zırh 7 + 520 can; görünmez aura
  kaldırılmıştı. Yani korumak = korunanın 4,4 kare içinde, tehdit tarafında durmak. `COVER_GAP` dışa açık ama
  kullanılmıyor (önceden var olan ölü sabit; silinmedi, bildirildi).
- 2026-12-16: Aynı worktree'de başka ajan `battleView.ts`, `SiegeLayer.tsx`, `battleSound.ts` vb. üzerinde çalışıyor.
- 2026-12-16: Ölçüm aracında ölüm tiki `Int32Array` içine `Number.MAX_SAFE_INTEGER` yazılınca -1'e taşıyordu (boşa atış
  %90 görünüyordu); `0x7fffffff` ile düzeltildi.
- 2026-12-16 (F0b): Lab ilk senaryoda sorunu gösterdi: `heal-share`'de üç tamirci 2,2 sn'de aynı Zırhlı'ya (Zı#1)
  "most hurt in reach" gerekçesiyle geçiyor; F2'nin onarım ataması tam bunu çözecek.
- 2026-12-16 (F0b): `createField` savunmayı elle yerleştirebiliyor (`defence.places`, açık koordinat); senaryolar
  ve lab bunu kullanır. `FieldShip.ward` eklendi (Muhafız'ın koruduğu; şimdilik yalnız ESCORT hedefinde yazılır).
- 2026-12-16 (F1 ölçü): Eski "burun/dk" 0,0001 rad'lık (0,006°) her yön değişimini sayıyordu; hareket eden hedefi izleyen
  burun da sayılıyordu, oyuncunun gördüğü bu değil. Kapı artık **titreme**: burun ≥ 3° bir yana, geri, 0,75 sn içinde yine
  geri (`noseShakes`). Hedef değişimi de iki ölçüye ayrıldı: **A→B→A** 2 sn içinde (kararsızlık, `pingPongs`) ve ölmek
  üzere olmayan hedeften ayrılma. Ölmek üzere olandan ayrılmak Zero-K'nın boşa atış önlemesi, kusur değil.
  HEAD'de aynı ölçü (ayrı worktree): titreme Sürü 22,7, Muhafız 17,3, EMP 4,9, Tamirci 4,8; A→B→A Sürü 23,1, EMP 5,4.
- 2026-12-16 (F1 kök neden): görünür titremenin %60–75'i hedef değişiminden, Muhafız'ınki %50 korunanın peşindeki
  rotadan. Kalan hedef değişimlerinin %75–85'i "hedefi zaten ölmek üzere" (bilinçli).
- 2026-12-16 (F1 sonuç, seed 1, 100 savaş): titreme her gemide ≤ 1,7/dk (Tamirci 2,8, Muhafız 3,9: F2); A→B→A ≤ 0,7/dk;
  Sürü hedef değişimi 32 → 1,8/dk. Atalet (`KEEP` %25, en az 1 kare) iki yakın Suikastçı arasında gidip gelmeyi
  çözmedi; çözüm: sıkışan topçu, tehdidi `near × 0,75` dışına çıkana kadar onda kalır.
- 2026-12-16 (F3'e not): `incomingDmg` zırhtan önceki ham darbe; "ölmek üzere" tahmini iyimser. F3 (boşa atış ≤ %3)
  zırh ve onarım hesaba katılan defterle çözer (Zero-K).
- 2026-12-16 (F1 kontrol): siege2d testleri 313/313, golden `v4.2` (meydan savaşlı iki senaryo değişti, sonuçlar aynı),
  `combat2d-cross-engine` Node/Chromium/WebKit/Firefox aynı.
- 2026-12-17 (F2 yapı): Tek atayıcı `mind/assign.ts` (Halo 3 açgözlü kapasiteli atama + WoW HealComm kalan aciliyet:
  değer × kalan/ihtiyaç; yol indirimi 1/(1+varış/3 sn); mevcut işe `KEEP` %25). Onarım, Muhafız ve peel aynı atayıcıyı
  kullanır. Tahta (`mind/board.ts` `sense`): `threat` = zırh sonrası saniyelik ateş, anında yükselir, yavaş söner
  (Starsector süreli bayrak, zarf izleyici; `THREAT_FADE` 0,985/tik). Alayın (taunt) çektiği ateş `drawnOff` ile asıl
  hedefe yazılır: Muhafız'ın başarısı "iş bitti" diye okunmaz (kontrol teorisi: bozucuyu ölç, kontrol edileni değil).
  `TAUNT_RADIUS` `roles.ts`'e taşındı.
- 2026-12-17 (Muhafız modeli, kanıt): EMA "baskı" sinyali korunan-ateş-altında'yı %75 → %58'e düşürdü (geç tepki);
  "grupla yürümez" Suikastçı titremesini 0,4 → 3,0 ve A→B→A'yı 1,5'e çıkardı. Karar: hızlı tehdit + `drawnOff`; Muhafız
  grubuyla yürür, temasta korunan alır (yürürken koruma ölçüsü sayılmaz).
- 2026-12-17 (ölçü düzeltmeleri): peel yalnız tarafın savaşçısı varken sayılır; ateş-altında alayın çektiği ateşi de
  sayar; F2 Muhafız kapısı "örtme ≥ %85" yerine "korunan ateş altında ≥ %80" + "korunan değişimi ≤ 4/dk"; örtme
  (konum) F4'e (slot) taşındı.
- 2026-12-17 (Sürü titremesi kök neden): dron hedef değişimlerinin %74'ü "hedef öldü"; titreme = hedef ölür → yandaki
  en yakına döner → o da hemen ölür → geri döner. Çözüm (Endless Sky: düşman karşılaşılacağı yere göre sıralanır):
  "en yakın" = **ilk atışa kalan süre** (menzile kapanma ile burnu çevirme sürelerinin büyüğü). Sürü 2,7 → 1,8/dk,
  Muhafız 4,1 → 3,2. Denendi, geri alındı: ölmek üzere olanı atlamak (Sürü 3,4, kötüleşti).
- 2026-12-17 (peel): adaylar plan §5.2'deki gibi yalnız ön hat (CHARGE: Avcı, Sürü, Zırhlı, Kalkan); Suikastçı peel'e
  çekiliyordu (hedef değişimi 6,9/dk → 1,8). `PEEL_REACH` 14 tasması `peel` senaryosunu kırıyor (ön hat dalanlara ~19
  kare); kaldırılınca senaryo geçiyor ama Zırhlı da geri koşuyor. Açık: tasma süre/hız ölçüsüyle mi, F3 fırsat
  maliyetiyle mi.
- 2026-12-17 (açık): Suikastçı titremesi 4,4/dk — kendi Muhafız'ına sıkışmış gemi: `settle` konumu düzeltir ama hızı
  düzeltmez (PBD'de hız = gerçekleşen yer değişimi), burun bu hayali hıza bakar. Kök çözüm F4 context steering (dosta
  çarpma tehlikesi) + PBD hız güncellemesi. Onarım sürü %30 / değişim 6,2: sürü anlarının %85'i "hasta ateş altında,
  diğer yaralı ≥ %15 eksik" — çoğu odaklanan tanka meşru triyaj; kapı ölçüsü owner'la konuşulacak.
- 2026-12-17 (owner'a soru): alay yalnız taze hedef seçiminde işliyor; hedefinde kalan atıcı, yanına gelen alaycıyı
  yok sayıyor (HEAD'de de aynı). Plan §5.3 "alay fizik kuralı olarak aynen kalır" — değişiklik owner kararı.
- 2026-12-17 (alay kararı, owner devretti): alay **her kararda** işler. Oyuncu gözü: Muhafız ateş altındaki gemisinin
  yanına gelince ateş hemen ona dönmeli ("yakındakilerin aldığı hasarı azaltır" kartı); yalnız taze seçimde işleyen alay
  tam ihtiyaç anında çalışmıyordu. Atıcı niyetini hatırlar (`drawnOff`); çekilmiş atıcı alaycı `TAUNT_RADIUS × (1+KEEP)`
  dışına çıkana kadar onda kalır (kenarda gidip gelme yok), alaycı gidince ateş asıl hedefe döner. Muaf: odak emri,
  komutanın peel emri, sıkışan topçu, dron kilidi, arka hat avcısı (Suikastçı). Plan §5.3 "alay karar sonrası fizik
  kuralı": karar ölçüleri (hedef değişimi, A→B→A) niyeti sayar, alayın çekişini değil.
- 2026-12-17 (Muhafız): FreeSpace `AIM_GUARD` emri (korunana ateş edeni vur) kaldırıldı: alay saldırganı zaten Muhafız'a
  çeker; emir yalnız hedef değişimini 2,4 → 8,1/dk, A→B→A'yı 0,2 → 1,4'e çıkarıyordu, koruma ölçüleri aynıydı.
  Korunan tutuşu plan §5.2'deki gibi %50 (`GUARD_KEEP`, `Fit.keep`). "Ateş edilen" = niyet (`Sensed.aimed`: vuran + alayla
  çekilen). Duruş: korunanın gövdesinde tehdit tarafı (`threatSide`: görünen düşmanlara yön, darbe × 1/(1+varış/3 sn);
  en yakın düşmana göre zıplamaz) ve Reynolds offset pursuit (korunanın hızını eşler; dur-kalk yok, `GUARD_SLACK` gitti).
- 2026-12-17 (owner): **mantık doğruysa denge ayrı ayarlanır** (sayı, hasar, can…); denge kaybı mantığı geri almanın
  gerekçesi değildir. Ayar listesi (mantık F4'te oturunca tek seferde): zaman-bazlı hedef seçimiyle KM2 MONO_SWARM
  %67 → %83, KM3 IRON_WALL_SWARM %71 → %86 (`siege2d-early-balance`).
- 2026-12-17 (komutan hızı): plan §5.2'deki "takım başına 2 Hz, iki takım aynı tikte" uygulandı (`COMMAND_TICKS` 15).
  Atamalar düşünceler arasında kalır; tehdit sönümü düşünce başına (`THREAT_FADE` 0,797 = 0,985¹⁵, yarı ömür ~1,5 sn).
  Ölçüm: CPU 205 → 185 ms; Muhafız korunan değişimi 4,9 → 4,1/dk, tamirci değişimi 5,6 → 5,1/dk; ward-hot 74,6 → 69,0
  (yarım saniyelik tepki; aşağıdaki inceleme).
- 2026-12-17 (uzak duvar, kök neden): duvar önündeki durma çizgisine çekilmiş top "olduğun yerde dur" hedefindeydi;
  dost kalabalığı `settle` ile onu çizginin ötesine itince geri dönmüyordu (2,72'de kalıcı). Artık çizginin ötesindeyse
  çizgiye geri adım atar (`backOff`), dostlar çizgi boyunca yan yana dizilir. Test: `siege2d-fleet-mind` "steps back onto it".
- 2026-12-17 (kuşatma titremesi, kök neden): `aimAlong` tuttuğu ara noktayı "yolun 8 adım ötesindeki ucuyla aynı yönde
  mi" diye sınıyordu. 1 karelik geçitten çıkıp duvarın öbür yüzünden geri inen yolda (U dönüşü) uç birimin gerisinde
  kalınca doğru nokta bırakılıyor, birim iki ara nokta arasında gidip geliyordu (Nişancı#13, W, `siege2d-steady`).
  Ölçü artık yolun kendisi: tutulan noktanın karesinde hedefe kalan yol (akış alanı) birimin karesindekinden azsa ileridedir.
  Test: `siege2d-flow` "turns back from beyond". Zaman-bazlı hedef seçimi saha sonucunu değiştirip bu gizli hatayı açtı.
- 2026-12-17 (tamirci önceliği, ölçüldü, geri alındı): sürü anlarının %84'ünde hasta ölüme en yakın gemi (doğru triyaj);
  %16'sında başkası daha yakın, %12'sinde o başkası 3 sn içinde ölüyor (eksik can payı 1'de kesildiği için ufukta ölecek
  her gemi eşit görünüyor). Denenen: (a) kesmeyi kaldırmak → sürü %42, değişim 7,3/dk, boşta %5,1; (b) ihtiyaç kesik,
  önem + "ufkun yaşanamayan payı" → %37, 7,6/dk, %4,4 (kesik model: %29,8, 5,0/dk, %3,7). Ölüm süresine (`hp/tehdit`)
  dayanan her sıralama oynak tehdit tahmini yüzünden hasta değiştirtiyor; kesik model kaldı. Eşzamanlı geçiş ("balık
  sürüsü") yalnız %6,4, A→B→A 5 sn içinde %13,5.
- 2026-12-17 (burun, plan §5.7): `desiredFace` — uçuş yönü ile hedef arasında ağırlıklı karışım (hedef menzil+1,5'e
  kadar tam, ötesinde yarım dönüş bandında azalır; yavaşladıkça hedefe bakar); ikili seçim kalktı, `ON_AIM` gitti.
  Ölçüm: titreme Sürü 2,05 → 2,0, Muhafız 3,8 → 4,0 (değişmedi). Ayrıştırma: Sürü titremelerinin %83'ünde, Muhafız'ın
  %47'sinde 0,75 sn içinde hedef değişimi var (Sürü: %67 "hedef öldü → en yakın"); Muhafız'da %28 ağırlık salınımı
  (istasyon tutarken hız 0,1–0,5 bandında dalgalanıyor).
- 2026-12-17 (burun, son hâl): bakışın ağırlığı hıza değil geminin niyetine bağlı (`FieldShip.onWay`, `steer`): kendi
  yolundaysa uçuş yönü + hedef bandı karışımı; yerini tutuyor ya da istasyon tutuyorsa (Muhafız) hedefine bakar — itiş,
  sürüklenme ve korunanla birlikte taşınma bakışı oynatmaz (Starsector). Mesafeye bağlı sürekli bir "yol payı" denendi:
  kanat dönüşünün sonunda hareketli hedef noktasına uzaklık salınıp Suikastçı titremesini 0,9 → 4,8 yaptı; tür değişimi
  (yol/tutma) ise yalnız hedef zaten menzildeyken olduğundan bakışı oynatmaz. Ölçüm (100 savaş): titreme Muhafız
  4,0 → 2,2, Sürü 2,0 → 1,9, Suikastçı 1,0, diğerleri ≤ 1,5. Muhafız'ın kalanının %64'ü kurallı hedef değişimi (rakip
  alayı %25, "hedef zaten ölecek" %23, "menzil dışına çıktı" %16).
- 2026-12-17 (ölçü düzeltmesi, ward-hot): bir korunana tek Muhafız (plan §5.2); ateş altındaki her yumuşak gemiyi başka
  Muhafız koruyorken bu Muhafız'ın tiki sayılmaz (kaçırmaların %37'si bu imkânsız durumdu). 69,7 → %78,5. Kalan
  kaçırmalar: korunan 1,5 sn önce ateş altındaydı (planın %50 kuralı), arka hat değer tercihi, yol uzunluğu.
- 2026-12-17 (onarım nereye iner): boşta kalma (%3,6) teşhisi — boş anların %34,5'i hastası canı dolu (komutan ateş
  altındaki gemiye önceden yerleştirmiş), %43'ü hastasına yolda; ikisinde de menzilinde %90 altı, kimsenin onarmadığı bir
  gemi vardı. Kök neden: onarım yalnız hastaya inebiliyordu. Yapı: nerede durulacağı komutanın (hasta), onarımın nereye
  ineceği onarıcının — hastada onarılacak yara menzildeyse ona, yoksa menzildeki en eksik gemiye (fırsat hedefi, Endless
  Sky taretleri / StarCraft Medic). `mendLanding` (field.ts). Ölçüm: boşta %3,6 → %0,7, gereksiz onarım %8,6 → %7,3.
- 2026-12-17 (CPU): `isNearerKept` her çiftte iki geminin zamanını ve arktanjantını yeniden hesaplıyordu (en iyinin
  zamanı N kez). `bestFor` her gemiyi bir kez ölçer; sonuç bit bit aynı (golden'lar değişmedi). Isınmış savaş
  184–193 ms (HEAD 195–223). Soğuk ilk koşu (JIT dahil) HEAD'de de 263–382 ms arasında dalgalı; test soğuk koşuyu ölçüyor
  — owner'a soru.
- 2026-12-17 (owner onayı, sürü ölçüsü): eski ölçü "≥2 yaralıyken tüm onarıcılar tek hastada" doğru triyajı da hata
  sayıyordu (bu anların %84,7'sinde hasta ölüme en yakın gemiydi). Yeni ölçü: tüm onarıcılar tek hastadayken başka bir
  yaralı daha önce düşecek (gövde / saniyede aldığı ateş). Hedef ≤ %5 (benim önerim, lab izlemesinde owner'la kesinleşir).
  Diğer F2 kapıları lab izlemesine kadar olduğu gibi.
- 2026-12-17 (owner kararı, CPU bütçesi): test motoru bir savaşla ısıttıktan sonra ölçer (sunucu süreci hep sıcak);
  eşik 300 ms, gerekirse ~350 ms'ye kadar esnetilebilir. Ölçülen: ısınmış 184–193 ms.
- 2026-12-17 (F3 yapı): gemi aklı `mind/utility.ts` (Dual Utility / IAUS): hedef değeri = silahın orada yaptığı iş
  (`worthOf`) × ne kadar çabuk ateş edebileceği (`soon` = 1/(1+t/3 sn)); tutulan hedefe `KEEP` %25 hem değer hem süre.
  Defter (Zero-K) zırh sonrası: `incomingDmg` (uçan) + `aimedDmg` (nişanlanan); bitecek gemiye değer 0. Değer alanın
  kendi kurallarını okur: mızrak çizgisi (`lanceThrough`), mermi patlaması (`burstAt`, öncülü nişan `rendezvous`,
  aday merkez: hedef, komşuyla orta nokta, küme ortası — tek gövdeye kurulan patlama bitişiğine erişmiyor), darbe
  (EMP: taze susturma, tank/bariyer ×2), kuyu (dalan ×2), kırık (yarıçap içindeki zırh × o gemiyi vuran dost sayısı,
  vuran yoksa ¼). Yeniden düşünme: menzildeki hedefte silah hazır olunca (atış başına bir karar; burun ve rota dolumda
  sabit), menzil dışındaysa 2 Hz (Endless Sky `AI.cpp`: "her gemi hedefini saniyede ~2 kez değiştirir"). Ölçüm: boşa
  atış her gemide ≤ %0,7 (taban %1–7).
- 2026-12-17 (değer, kök neden): ilk sürüm bariyere giden atışı 0 sayıyordu ("Nişancı bariyere ateş etmez", plan §2).
  Sonuç: Nişancılar Kalkan'ı hiç vurmadı (ilk 15 sn HEAD 60/60 atış → 0/48), "tanklar yükü alır" (%41,9 → 0), "kalkan
  ateşi çeker", parça RPS'si (Kalkan > Nişancı) ve Faz 2 RPS'si kırıldı. Kural: bariyer darbeyi zırhsız ve bütün alır,
  kırılınca 3,8 sn düşer — atış boşa gitmez; tasarım (`filo-savas-tasarim...` §3.2–3.3) Nişancı'nın zaafını "ön bariyere
  takılır", Kalkan'ın işini "bariyer Nişancı atışlarını yutar" diye yazıyor. Düzeltme: değer, atışın **indiği** gemide
  okunur (`shareOn`: bariyer bütün, gövde zırh sonrası); önünde bariyer olan hedefe atış o Kalkan'a atış sayılır.
  Mızrak puanı plan §5.4'teki gibi "çizgideki düşman × zırh tercihi" (uygulamada zırh tercihi eksikti). Sonra: Nişancı
  60/60, Kalkan gövde payı %38,1 (kapı > %26), RPS ve parça kapıları yeşil.
- 2026-12-17 (alay, karar sonrası — plan §5.3): denendi, geri alındı: değeri alayın çekeceği tanka göre okumak
  (Avcı hafife %84–88) düşmanı alaycının yanındaki gemiden kaçırdı; Muhafız örtmesi %61 → %46–48, alaycı ateş çekmez
  oldu (kedi-fare). Alay plandaki gibi kararın ardından alanın kuralı; Avcı'nın "hafife vuruş" ölçüsü alayın çektiği
  vuruşu da sayıyor (%65,8) → owner'a soru.
- 2026-12-17 (ayna simetrisi, kök neden): zamanlayıcılar (soğuma, susturma, görünmezlik, kırık, bariyer onarımı) kararla
  aynı döngüde gemi sırasıyla düşüyordu: saldıranın gemisi, savunmanın Kalkan'ının bu tik kalkan bariyerini görmeden,
  savunmanınki görerek seçiyordu (HOOK tik 758, parçalı ayna testi). HEAD'de de vardı; değer bariyeri okuyunca açığa
  çıktı. Artık hasar çözümünden hemen sonra bütün saatler düşer, dizin/komutan/kilitler/silahlar aynı alanı okur
  (hareketteki "2 geçiş" ilkesi). Test: `siege2d-field-v4` "holds the cap the tick a tank's jam runs out" (HEAD'de 15
  dron, şimdi ≤ 5).
- 2026-12-17 (dron kilidi gidip gelmesi, kök neden): komutanın peel emriyle **kilitli olduğu tanka** gönderilen dron
  kilidini bırakıyordu; sayı düşünce başka dronlar boş yer sanıp geliyor, ertesi tik yeniden sayımda çıkarılıyordu (bir
  tankta 9 dron, 1 sn'de 6 değişim). Artık yalnız başka gemiye gönderilen bırakır; tanka dışarıdan gelen peel dronu
  kilit sayısına girer. Dron A→B→A (1 sn) 218 → 36; Sürü titreme 2,6 → 2,4, A→B→A 0,5 → 0,1/dk.
- 2026-12-17 (F3 durum, 100 savaş): boşa atış ≤ %0,7; Bombacı 2,7 isabet/%4,1 boş; Avcı hafife %65,8 (alay dahil);
  Aşındırıcı %75; EMP 2,7; Girdap 3,1; Mızrak 1,8 (zırh tercihiyle); Nişancı bariyer %23,5; Kalkan durdurma %32 (taban
  %27). Tavan ölçümü (nişan anında menzilde mümkün en iyi merkez): EMP 3,12, Girdap 3,63 — EMP ≥ 3,5 hedef seçimiyle
  erişilemez (kalibrasyon/geometri).
- 2026-12-17 (F3 kontrol): siege2d 409 testten 18'i kırmızı; hepsi aşağıdaki owner sorularına ya da kalibrasyona bağlı.
  Golden `v4.2` yeniden sabitlendi (fieldAndSiege `a73700d7@3085`, homeHolds `9f2c2f3e@448`; sonuçlar aynı),
  `combat2d-cross-engine` Node/Chromium/WebKit/Firefox aynı, rules + web typecheck ve lint temiz, CPU kapısı yeşil.

- 2026-12-17 (F4 kapı testleri): `siege2d-fleet-craft.test.ts` "F4 gates" (yanal ≤ 6/dk, Kalkan durdurma ≥ %45,
  yalnız ölüm ≤ %6) eklendi; üçü de kırmızı (Sürü yanal 27,8; durdurma %32,1; yalnız %12,1). Nişancı ≤ %8 kapısı
  yazılmadı (soru 5).
- 2026-12-17 (F4 yanal kök neden, ölçüm): Sürü'nün 27,8 "yan/dk"sının çoğu dikey uçuşta 0,3 kare/sn'lik yan kaymanın
  işaret değiştirmesi (|dx| < 0,03 kare/tik, gözle görülmez). Ölçü aracına **görünür sallanma** eklendi (`sways`:
  ≥ 0,25 kare bir yana, geri, 0,75 sn içinde yine geri; burun titremesinin konum karşılığı): her gemide ≤ 0,34/dk
  (x ve y). Sıkı eşikte (0,1 kare, 1,5 sn) de ≤ 2,8/dk (Muhafız). Yani konum titremesi oyuncuya görünen bir sorun
  değil; kapı görünmeyen sayıyı ölçüyor (soru 14).
- 2026-12-17 (F4 denenen ve geri alınan): (a) `settle` sonrası hızı gerçek yer değiştirmeden almak (PBD hız güncellemesi)
  burun titremesini Sürü 2,4 → 5,0, Avcı 2,6 → 4,5 yaptı (itilme hıza, hız buruna geçti). (b) Reynolds ayrışması
  (`apart`, kendi gemilerinden 0,5 kare oda, hız katkısı): Sürü yanı 27,8 → 18,3 ama Sürü titremesi 2,4 → 7,7, Zırhlı
  yanı 4,8 → 8,4. İkisi de geri alındı. Context steering ve saldırı slotları (§5.5–5.6) ölçülmüş görünür bir sorun
  olmadan kurulmadı (basitlik; PT-04).
- 2026-12-17 (F4 Kalkan perdesi, kök neden): uzak ateşin 1276'sında Kalkan hatta 5+ kare uzaktı (Kalkan en yakın
  düşmana koşuyordu); 875'inde hedef bir tanktı (tank tankın ateşini alayla çekmez, kural gereği). Yapı: komutana
  **perde** işi (`commander.ts` `screen`): korunan gemiye şu an vuran (ya da onu perdeleyen Kalkan'a vuran — o ateş
  korunanın, bariyere çekilmiş) uzak, bariyerin durdurduğu top (`board.ts` `farStoppable`: menzil > 7, Bombacı mermisi
  ve mızrak hariç) varken iş açılır; değer = o ateşin korunanda riske attığı pay (`farThreat` zarfı, dolum aralarında
  yumuşak); tek Kalkan tek gemi, Muhafız kadar sıkı tutulur (`GUARD_KEEP`); hiçbir uzak top vurmuyorsa iş biter ve
  Kalkan eskisi gibi hücum eder. Konum (`field.ts` `screenAcross`): korunanın gövdesine 0,3 kare, şu an vuran uzak
  topların ateş yönünde (yoksa görülen uzak topların yönünde), korunanın hızını izleyerek; burun ateşe döner (§5.7).
  Uzak toplar hatlar buluşmadan ateş açtığı için Kalkan işini yürüyüşte de alır ve yürüyüşten ayrılır (`marching`).
- 2026-12-17 (F4 bulunan hatalar): (a) `threatSide` menzil içindeki düşmanda `max(0, …)/hız` hesabı hızı 0 olanda 0/0
  = NaN veriyordu (savaşta hız hiç 0 olmuyor; test sahnesinde ortaya çıktı); "menzildeyse hemen" olarak düzeltildi.
  (b) **Ayna:** hedef seçimi ve konum aynı döngüdeydi; Kalkan'ın konumu düşman hedeflerini okuyunca bir taraf bu tikin,
  öbürü geçen tikin hedeflerini gördü (parçalı ayna testi ATTACK 0 / DEFENSE 16). Artık önce her gemi hedefini, sonra
  her gemi yerini seçer. (c) D3 boşta kapısı perdedeki Kalkan'ı (Nişancı dolum döngüsü 3 sn = kapı penceresi) boşta
  sayıyordu; kapı Muhafız muafiyetinin aynısını perdeleyen Kalkan'a uyguluyor (iş tabanlı; BLOCK'u eylem saymak denendi,
  tek ilke kalsın diye bırakıldı).
- 2026-12-17 (F4 durum, 100 savaş): Kalkan durdurma %32,1 → %37,3; yalnız ölüm %12,1; Sürü yan/dk 30,1 (görünür 0,2).
  Durdurmanın kalan kaybı: bariyer kırık/EMP'li (perdenin tam üstündeki atışların ~%25'i) ve hız (Kalkan 2,1 hızla
  aynı hızda yürüyen korunanın önüne geçemiyor). Yalnız ölümlerin 101/365'i tarafın son gemisi (yanında dost olamaz),
  35'i kanatçı (plan hariç tutuyor); kalan ~%7,2 hücumcuların kütleden > 8 kare önde ölmesi. Avcı titremesi 2,6 → 3,5
  (Kalkan artık arka hattın yanında: dalan Avcı alay sınırını daha sık geçiyor; kararlar alay/peel/hafif).
- 2026-12-17 (F4 oyuncu emri): kod incelemesinde bulundu: odak emri verilen Kalkan perde işi alıyordu, odak emri verilen
  Muhafız (F2'den beri) korunanının yanında kalıyordu; emrin yalnız hedef kısmı uyuluyordu. Peel'deki "oyuncunun sözü
  önce gelir" ilkesi ikisine de uygulandı: odak emirli Kalkan perde, odak emirli Muhafız korunan almaz, gönderildiği
  düşmana gider (iki test, önce kırmızı).
- 2026-12-17 (F4 kontrol): siege2d 419 testten 19'u kırmızı = F3'ün 16'sı (golden'lar yeniden sabitlendi, yeşil) + 3 F4
  kapısı (soru 14–16). Parçalı ayna ve D3 yeşil; `combat2d-cross-engine` ALL ENGINES AGREE; rules tsc + eslint temiz; web
  typecheck 0; web meydan testleri 28/28; lab `sniper-angle` 9 sn: iki Kalkan Zırhlı'nın önünde, bariyer Nişancılara.
- 2026-12-17 (G1, kesintisiz geçiş): `ENTRY` evresi ve kenar şeridi hesabı (`entryOf`, `spreadEntries`, `ENTRY`)
  kaldırıldı; meydan kazanıldığı tik kuşatma başlar (`siegeAt` = o tik). Her gövde meydandaki yerinden, burnu
  (`faceToWorld`) ve can oranıyla girer (`deployShip` tam yer alır). Üs dışında gemi yolu yok: hedefine giden yolun üs
  kenarındaki en kısa kapısına (`doorOf`: düz uzaklık + akış alanı; bina altı ve sur değil) dümdüz uçar, içeride akış
  alanıyla sürer. `spreadOut` üs dışını da ayırır (sarmal kova; uzaklık asıl ölçü): ilk ölçümde üs dışında gemiler
  üst üste biniyordu (en kötü boşluk %1,6, tiklerin %75'i) → test önce kırmızı → düzeltme sonrası en kötü %45, kısa.
  Testler: 7 yeni/uyarlanmış (`siege2d-battle.test.ts` "on from where it stands"), eski ENTRY testleri (çizgi, şerit,
  kalabalık şerit, göz hızı) kaldırıldı. Web: `liveRaid.shipsAt` ENTRY dalı, `meydanSim` evre tipi. Golden'lar yeniden
  sabitlendi, dört JS motoru aynı. **Ölçülen yan etki (owner'a soruldu):** boş gök: ilk gemi 14 sn'de üste, ilk vuruş
  15,4 sn, hepsi içeride 43 sn; savaş 62,6 → 177,6 sn. Hızlı gemiler (Sürü 3,3 kare/sn, Avcı, Suikastçı) yavaşlardan
  ~30 sn önce varıp tek başına ölüyor (Sürü 30. sn'de 15 → 1; eskiden sona dek 9 yaşıyordu). `fieldAndSiege` %100 3★
  99,5 sn → 163,9 sn. Owner kararı (2026-12-17): A — böyle kalsın, oyuncu becerisi; ortak yürüyüş hızı ve süre değişikliği yok.
- 2026-12-17 (G2, sur gizli): `V2_WALLS_ENABLED` false → `V2_HIDDEN_BUILDINGS` surları da kapsar: dikme `LOCKED`,
  şablonlar sursuz, CC önizlemeleri sursuz. CC zaten sur istemiyordu (test). Yalnız sura yarayan Bariyer Gücü düğümü
  (`V2_HIDDEN_TREE_NODES`) açılamaz ve ağaçta çizilmez (Savunma dalı 22 → 18 seviye; uç düğüm 15 ister, ulaşılır).
  Web: dükkânda sur yok, kartta "surların üstünden uçar" rozeti yok, özelliklerde "bariyerin üstünden geçer / bariyere n
  kat" yok, "Sur kırıcı" rolü yok (Bombacı → alan hasarı); Bombacı, Suikastçı, EMP satırları ve Kalkan Kırıcı etkisi
  sursuz metinle (6 dil, `roleNoWalls`, `effectNoWalls`). Sur zinciri testleri `describe.runIf(V2_WALLS_ENABLED)`.
  Kuşatma motoru, sur kuralları ve sur modeli olduğu gibi: anahtar açılınca hepsi döner. Eski yerel veritabanlarında
  önceden dikilmiş surlar durur (yeni galakside hiç olmaz).

### 9.1 Owner'a sorular (2026-12-17 gece; F3–F4 kapıları bunlara bağlı)

1. **Avcı ölçüsü:** "hafife vuruş" alayın çektiği ve peel (arka hatta dalan) vuruşlarını da kaçırma sayıyor (%65,8).
   İş tanımı "hafif + dalan", alay karar sonrası alan kuralı (§5.3). Öneri: ölçü Avcı'nın kendi seçtiğini saysın,
   dalanlar av sayılsın (niyetle ölçüm ~%94).
2. **Kararsızlık ölçüsü (A→B→A, hedef değişimi):** eski hedefe ateş ettikten sonraki değişim kararsızlık değil.
   Aşındırıcı iki zırhlı arasında dönüşümlü atıyor (kırık 5,5 sn, atış 1,55 sn) — iş bu (A→B→A 1,5, değişim 10/dk).
   Öneri: atıştan sonraki değişim sayılmasın.
3. **Aşındırıcı ölçüsü (≥ %85):** kaçırmaların 121/160'ı sahadaki her zırhlı zaten tazece kırıkken. Öneri: yalnız
   kırılmamış (ya da kırığı yarıdan azalmış) zırh varken say.
4. **EMP ≥ 3,5 / Girdap ≥ 3,5:** hedef seçimiyle tavan 3,12 / 3,63 (nişan anında menzildeki en iyi merkez). Şimdi
   2,7 / 3,1. Kalibrasyon (darbe yarıçapı 2,8 merkezden merkeze) ya da kapı düşürülsün.
5. **Nişancı "bariyer ≤ %8" (F4) ↔ tasarım §3.3 "Kalkan > Nişancı":** tasarıma uyuldu (Z4); Nişancı zevkine göre
   Kalkan'ı vurur (%23,5 bariyere). Öneri: ölçü "bariyer arkasındaki gemiye atış" olsun (Kalkan'ın kendisi değil).
6. **Mızrak ≥ 2,2 ↔ plan §5.4 "çizgideki düşman × zırh tercihi":** zırh tercihi 1,8'e indiriyor (Zırhlı + 1 hattı,
   3 hafif hattından önce). Hangisi öncelikli?
7. **Bombacı öncülü nişan (Z5):** üstüne gelen gemiye uçuş 0,6 → 0,5 sn; his testi "≥ 0,6 sn" kırmızı. Z5 kalsın mı,
   eşik mi değişsin?
8. **Bombacı boş patlama ≤ %3:** şimdi %3,9–4,1; boşların 30/32'si hedefin uçuşta (~1,75 sn) henüz nişanlanmamış
   ateşle ölmesi (önceden görülemez). Kapı gözden geçirilsin.
9. **"Bir gemi fazla olan kazanır" (STANDARD/STANDARD) kırmızı:** 160 eşleşmede büyük filo HEAD 131 → 110 (%82 → %69).
   Kalibrasyon listesine (Mızrakçı artık bariyer yerine hattın gövdelerini vuruyor: ilk 15 sn 437 → 1795).
10. **Muhafız korunanı (F2):** düşman alaycının yanındaki gemiden kaçmıyor ama ateş dağılımı değişti: korunan
    değişimi 5,5/dk, korunan-ateş-altında %77,9. Öneri: korunan değerini anlık ateş yerine maruz kalmaya göre ölç.
11. **Onarım sürüsü %6,8 (≤ %5):** anların %54'ünde hasta da diğeri de < 3 sn'de düşecek (F3'ün keskin odağı). Triyaj
    (kesik ihtiyaç) ile ölçü (ölüm süresi) farklı; F4 (konum) sonrası yeniden ele alınsın mı?
12. **Sürü titreme 2,4/dk:** kilit gidip gelmesi düzeltildi; kalanın çoğu "hedef öldü → en yakın". Kapı 2 mi kalsın?
13. Açık kalanlar: `PEEL_REACH` tasması; kullanılmayan `COVER_GAP` silinsin mi; R2-F6 "sıkışan topçu" kuralı korundu
    (F4'te tehditten kaçış hareketi hedeften ayrılmalı). Erken denge turnuvası (`siege2d-early-balance`, KM2/KM3 ≤ %80)
    F3 sonunda yeşil; uzun testler izinsiz koşulmadı.
14. **F4 yanal ölçü:** "yan/dk ≤ 6" görünmeyen kaymayı sayıyor (dikey uçuşta işaret değiştiren 0,3 kare/sn). Görünür
    sallanma (≥ 0,25 kare git-gel, 0,75 sn) her gemide ≤ 0,34/dk. Öneri: kapı burun titremesi gibi görünür sallanmaya
    geçsin (≤ 2/dk). Onay?
15. **Kalkan perdesi:** (a) "durdurma ≥ %45" varsayımdı; şimdi %37,3, kalanı bariyer kapasitesi (430, kalibrasyon) ve
    hız. (b) Tasarım sorusu: Kalkan oyuncunun dizdiği formasyonda yan/arkadaysa, yürüyen korunanın önüne geçemiyor.
    Uzak ateş altındaki grup Kalkan'ın hızında mı yürüsün, yoksa "Kalkan'ı öne diz" oyuncu becerisi mi kalsın?
    (c) Davranış değişikliği: Kalkan artık uzak ateş varken hücum etmiyor, perdeliyor (plan §5.5). Uygun mu?
    **Owner 2026-12-17 (b):** oyuncu becerisi olarak kalsın — grup Kalkan'a göre yavaşlamaz; Kalkan'ı öne dizmek oyuncunun işi.
    Karar tamponu (owner önerisi, ölçüldü): hedef/onarım ×1,25 → ×1,5: titreme Avcı 3,5 → 2,7, Sürü 3,1 → 2,3, onarım
    değişimi 5,3 → 3,8, Kalkan durdurma %37 → %40; bedel: onarım sürüsü %6,6 → %8,0, boşta %0,3 → %1,2. Muhafız ×1,5 → ×2:
    korunan değişimi 4,9 → 3,8 ama korunan-ateş-altında %79,7 → %75,8. Yalnız hedef ×1,5: karışık (Avcı 2,9, EMP boşa %3,4).
- 2026-12-17 (karar tamponu kalibrasyonu, owner sorusu "oranlar hesaplandı mı?"): hayır, ×1,25 (`KEEP`) ve ×1,5
  (`GUARD_KEEP`) tahmindi. 100 savaşta tarandı (kuralların kopyasında, kod değişmedi). `KEEP` 0/0,1/0,25/0,5/0,75/1,0:
  isteyerek hedef değiştirme 8,5 → 6,8 → 5,8 → 4,9 → 4,5 → 4,2 /dk; ort. burun titremesi 2,25 → 1,87 → 1,89 → 1,48 →
  1,48 → 1,51; onarım fikir değişimi 22,1 → 8,2 → 5,3 → 3,8 → 2,9 → 2,3; onarım sürüsü %2,8 → 3,6 → 6,6 → 8,0 → 8,5 →
  9,2. Dirsek 0,5'te: titreme orada durur, sürü ve EMP boşa atış (%1,5 → 2,7) artmaya devam eder. Onarımcıda tek oran iki
  kapıyı (değişim ≤4, sürü ≤%5) birlikte geçirmez. `GUARD_KEEP` 0/0,25/0,5/1,0/1,5: korunan değişimi 11,4 → 7,5 → 5,3 →
  4,0 → 3,7; korunan ateş altında %83,2 → 80,8 → 78,9 → 75,6 → 73,2: tek oran iki kapıyı (≤4, ≥%80) birlikte geçirmez.
  Sonuç: hedef için ×1,5 ölçülmüş dirsek; onarım ve Muhafız'da düz yüzde tamponu yanlış araç (çatışma yapısal).
- 2026-12-17 (yapısal deneme, owner "araştır, olmazsa birinci seçenek"): teşhis (`switch-why`): Muhafız değişimlerinin
  %50'si ateş eski korunandan yenisine geçtiği için (doğru tepki), %28'i ikisi de ateş altındayken, %16'sı ikisi de
  sakinken; 3 sn içinde geri dönüş %10. Onarımcı değişimlerinin %82'si daha önce ölecek gemiye (doğru triyaj), geri dönüş
  %14. Denenen: allocator'a öncelik sırası (Halo 3 görev öncelikleri, Dill dual utility; üst sıradaki iş alttakini
  tamponsuz çeker). Muhafız (sıra = şimdi ateş altında): korunan ateş altında %78,9 → %88,4 ama değişim 5,3 → 9,8/dk,
  geri dönüş 0,55 → 1,3/dk (koşturuyor). Yalnız 3 sn'de yetişilen: %76, 10,2/dk (kötü). Onarımcı (sıra = ufukta
  düşecek / ateş altında, dört tanım): hepsi sürü ve değişimi artırdı (sürü %8–10, değişim 6,7–9,8). Sonuç: yapısal sıra
  çözüm değil; kod geri alındı. Birinci seçenek uygulandı: `KEEP` 0,5 (hedef, alay tutuşu, peel, varsayılan iş),
  onarımcı `MEND_KEEP` 0,25. Ölçü (100 savaş): ort. titreme 1,89 → 1,40, Avcı 3,5 → 2,7, Muhafız 2,7 → 2,0, sürü %6,6 →
  %5,3, EMP boşa %1,2 → %2,3, peel %73,5 → %68,1, onarım değişimi 5,3 → 6,1, boşta %0,3 → %0,8. Not: tek 100'lük örnekte
  0,3'ten küçük farklar gürültü düzeyinde. Açık soru (owner): değişim kapıları doğru tepkileri de sayıyor (herd'deki gibi
  yeniden tanım: yalnız gereksiz değişim + geri dönüş sayılsın mı?).
- 2026-12-17 (F4 hata, `KEEP` 0,5 ile ortaya çıktı): `siege2d-field.test.ts` "a shield draws the fire" kırmızı (60 seed'in
  60'ında < %60; F1–F4 öncesi %100, `KEEP` 0,25'te %77). Kök neden: Kalkan perde işi yalnız ateşin *düştüğü* gemiyi
  görüyordu; Kalkan'ın alayı ateşi üstüne çekince iş kayboluyor, Kalkan hücuma koşup gemilerini bırakıyor, ateş geri
  geliyordu (Muhafız'daki "iş yapılıyor, bitmedi" kuralı Kalkan'da eksikti). Düzeltme: üstüne çekilen uzak ateş de işi
  sürdürür ve değerine sayılır (`commander.ts` `screen`, `aimed`). Test önce kırmızı. Sonuç: 60/60 seed %100; Kalkan
  durdurma %36,9 → %40,2. Son ölçü (100 savaş): ort. titreme 1,46 (taban 1,89), Avcı 3,0, Muhafız 2,2, sürü %6,3,
  Muhafız ateş altında %77,3, değişim 5,1, peel %71,7, EMP boşa %1,9.
16. **Yalnız ölüm ölçüsü:** tarafın son gemisi tanım gereği yalnız ölüyor (101/365). Öneri: dostu yaşayan ölümler
    sayılsın, kanatçı hariç (plan zaten öyle diyor) → ~%7,2. Kalan hücumcu kopması için "10 kare tasma" (§5.5) takım
    hissi verir ama hızlı gemileri yavaşlatır, dengeyi değiştirir — kurulsun mu?
17. **Avcı burun titremesi 3,5/dk (≤ 2):** alay her kararda (owner yetkisiyle seçildi) + Kalkan arka hatta → dalan
    Avcı'nın burnu alaycı ile av arasında. Alay sınırında histerezis var (×1,25). Ölçüyü ya da alay kuralını konuşalım.
18. **Ayna beraberlikleri (F5):** 100 savaştaki 10 birebir aynanın 6'sı 180 sn'de berabere (kubbe + bariyer + onarım
    + EMP eşit güçte yıpratmayı dengeliyor; §9 2026-12-17 F5). Seçenek: (a) kümesi tehdit altında değilken Muhafız ön
    hatta kubbe açsın/ateş etsin, (b) bariyer/kubbe dolumuna da yorgunluk (SB-03), (c) uzayan savaşta ani ölüm.
19. **Kuşatmada boşta tamirci (F6):** kapı (alanınki) "yaralı varken boşta ≤ %3"; kuşatmada %37 (öncesi %39). %95'i
    yürüyüş: tamirci menzili 3,4 kare, gemiler 44 karelik üsse dağılıyor, menzilde yaralı yok. Seçenek: (a) kuşatma
    ölçüsü "menzilindeki yaralıya rağmen boşta" olsun (bugün ~%3), (b) tamirci kümede kalsın (dağılan gemiyi bırakır),
    (c) kuşatmada tamirci menzili büyüsün.
20. **Kuşatmada Muhafız bağlılığı (F6):** değer ↔ yer değişimi ödünleşimi (`GUARD_KEEP`): 0,5 → %80,9 / 4,56 dk⁻¹
    (değişim kapısı kırmızı); 0,75 → %77,6 / 3,09 (değer kapısı kırmızı); 1,0 → %73,6 / 2,32. Alanla ortak sayı 0,5
    korundu; kuşatmaya ayrı sayı mı, kapı mı ayarlansın?

- 2026-12-17 (G3 kubbe, yapıldı): kurallar (saha + kuşatma), akıl (TPS nöbet yeri: kapsanan dostların değeri ×
  tehlike ÷ yol, `GUARD_KEEP` 0,5; nöbet yeri saha içinde ve uç duvarlardan `KITE_WALL` uzakta), düşman aklı kubbe
  arkasını az değerli görür, web (kubbe modeli `guardian-dome.glb`, vuruş hücresi, kırılma, yükselme, kart, 6 dil, lab).
  Testler: kubbe 17 + web 9 yeşil. Ölçüm (100 savaş): kubbe altında ateş altındaki dost %55,5 (kapı ≥ %80, yeni ve daha
  sıkı tanım: seçim + konum), nöbet değişimi 5,6/dk (öncesi korunan değişimi 5,1; kapı ≤ 4), dost örtme %54,6 (öncesi
  %46–48), yalnız ölüm %12,1 → %11,0. Değişimlerin %12'si geri dönüş; çoğu ateşin kaymasından: düşman kubbedekini az
  değerli görüp açıktakine döner, Muhafız ateşi kovalar. Seçenek (lab izlemede owner'a): Muhafız ateşi kovalamasın,
  en değerli kümeye otursun (CoC Warden). CPU: test savaşı 184 ms; Muhafız ağırlıklı uzun savaşlarda nöbet seçimi
  payı %7 (`settle` %22). g9 golden yeniden sabitlendi (61 % 1★ → 100 % 3★, havuz 220 ile de).

- 2026-12-17 (owner kararları, akşam): **Muhafız B** — ateşi kovalamaz, en değerli kümenin yanında durur (CoC Warden);
  değer `coverValue` (arka hat 2, hat 1, tank 0,3), tehlike çarpanı kalktı. Birden çok Muhafız aynı kümeyi örtmez (bir
  kubbenin altındakiler sıradakine değersiz; test). Tutulan nöbet yeri alan dışına/uca kayarsa bırakılır (gövde çakışması
  bırakma sebebi değil: dakikada 11,5 değişim yaptı). **Tamirci:** hasta değiştirmek serbest (≤ 4/dk kapısı kalktı);
  istenmeyen "balık sürüsü": ≥ 2 tamirci ve ≥ 2 yaralı (< %90) varken hepsi tek gemide. Ayırıcı (`assign.ts` `spread`):
  kendi gövdesinin ≥ %10'u eksik (ufukta) her yaralıya önce birer tamirci, sonra katılma. Kapı: sürü ≤ %5. Muhafız kapısı
  "kubbe, en iyi nöbet yerinin tutabileceği değerin ≥ %80'ini tutar" + nöbet değişimi ≤ 4/dk.
  Ölçüm (100 savaş): tamirci sürüsü yeşil; nöbet değişimi 3,1/dk (yeşil); tutulan değer %65,6 (kırmızı): Muhafız
  zamanın 1/3'ünde yolda (%41 tutar), nöbette %78,6; seçilen yer en iyinin %76,6'sı (yol indirimi `TRAVEL_SECONDS`).
  Kalibrasyon adayı: Muhafız'ın yol ağırlığı. Paket: 14 kırmızı (taban 19), hepsi bilinen F1/F3/F4 + Muhafız değeri.
  Görsel: km5 savaşında kubbe çizildi, aşındıkça plakalar sönüyor; parlaklık düşürüldü.

- 2026-12-17 (F5 lab izleme başladı): 18 senaryo × seed 1–3 başsız koşuldu (süre, kazanan, en uzun sessizlik), lab
  ekranından 4–5 kare alındı. İki mantık hatası ve bir denge sorusu çıktı (aşağıda). `guard-cover` senaryosunun "izle"
  metni eski alay/eskort davranışını anlatıyordu; kubbe + B'ye göre güncellendi (dağınık arka hatta kubbe dışındaki
  Nişancı yalnız kalır: B'nin bilinen bedeli).
- 2026-12-17 (F5, ayna kırılması, kök neden): `mirror-late` seed 1'de aynı filo iki yanda iken savunma kazanıyordu
  (94,4 sn). İlk sapma tik 653: iki EMP'nin atışı aynı tikte karşı Muhafız'a indi; saldıranın darbesi (işlem sırasında
  önce) savunmanın EMP'sini susturdu, onun **havadaki** atışı %60'a düştü (22,0 ↔ 13,2). Hata: susturma zayıflaması
  (`rawBlow`) atış indiğinde atanın o anki hâlinden okunuyordu, susturma da hasar çözümünün ortasında yazılıyordu
  ("eşzamanlı çözüm" sözleşmesine aykırı). Düzeltme: zayıflama atış **çıkarken** mermiye yazılır (`blowOf`; indiğinde
  yalnız hedefe bağlı `vsBrokenPct` okunur, `blowOn`), darbelerin susturması hasar çözümünün sonunda topluca uygulanır.
  Testler (önce kırmızı): `siege2d-field-feel` "a whole late fleet mirrored stays a mirror at every tick" ve "a shot
  lands for what it held as it left".
- 2026-12-17 (F5, kafa kafaya kilit, kök neden): `mirror-late` seed 2–3 ve HEAD'de 5 seed'in 5'i 180 sn berabere: iki
  tarafın Suikastçıları aynı x'te burun buruna geldi (t≈3 sn) ve 177 sn birbirini itti; hedefleri arkada (arka hat
  seçimi), aradaki düşman gövdesi yolu kesiyor, `settle` onları tam karşılıklı itiyor. Aynada yana kaçış çözüm değil
  (ayna x'i korur: ikisi aynı yana kayar, hizalı kalır; RVO2'nin "simetri kilidi"ni rastgele sarsıntıyla çözmesi ayna
  simetrisini bozar). Kural (RTS: yolu kesen birimle dövüşmek): kendi yolundaki, hedefi menzil dışında olan, 1 sn boyunca
  hızının %20'sinden az ilerleyen ve önünde (60° içinde) gövdesi değen bir düşman olan gemi o düşmana döner
  (`barrer`, `FieldShip.barred/bar`); görmediği (görünmez) düşmana dönmez. Ölçüm (100 savaş): ayna dışı takılma ≥ 1 sn
  16 → 10 olay, hiçbiri ≥ 5 sn; Suikastçı "arka hatta vuruş" %100 → %87,4 — kayan 48 vuruşun 46'sı aynada iki
  Suikastçı'nın birbirine (kilit çözülmesi), 2'si arka hat kalmayınca Kalkan'a. Peel %58 → %70,7. Test (önce kırmızı):
  `siege2d-fleet-mind` "a ship whose way a foe's hull bars turns on it".
- 2026-12-17 (F5, ayna beraberlikleri — owner'a soru 18): 100 savaşın içindeki 10 birebir aynanın 6'sı 180 sn'de
  berabere bitiyor (HEAD'de 1: Suikastçı kilidi). Hepsinde iki yanda Muhafız var. Örnek `late/PINCER`: sona iki Kalkan +
  Muhafız + Tamirci kalıyor; Kalkanlar önde birbirinin bariyerine ateş ediyor (30 sn'de 54 BLOCK, 10 HIT), Tamirci
  onarıyor, Muhafız 8 kare geride Tamirci'nin yanında, menzilinde düşman yok, hiç ateş etmiyor (B: en değerli küme =
  Tamirci). `mid/STANDARD`: ön hatlar temasta, 100–180 sn arası gövde hasarı ≈ onarım. Eşit güçlerde kubbe + bariyer +
  onarım + EMP yıpratmayı dengeliyor. Seçenekler: (a) Muhafız, kümesi tehdit altında değilken ön hatta kubbe açsın /
  ateş etsin (B'nin "boşta" kenarı); (b) bariyer/kubbe dolumuna da onarım yorgunluğu (SB-03) gibi zamanla azalma;
  (c) uzayan savaşta ani ölüm (hasar artışı). Kalibrasyonla birlikte owner kararı.
- 2026-12-17 (F6 kuşatma aklı, yapıldı): `mind/siegeCommander.ts` — alanın komutanı kuşatmada, 2 Hz (`COMMAND_TICKS`
  artık `commander.ts`'te, ikisi ortak). Tahta: kulelerin her gemideki ateşi (`fireOn`, zırh sonrası, `defenses.ts`;
  kule atış formülü `shotOf`'ta tek yerde). Tamirci: alanın atayıcısı + yayılma + `MEND_KEEP`; iş = yaralı gemi, ihtiyaç
  = eksik + ateş × 3 sn (kulenin vurduğu öne geçer). Muhafız: B — TPS nöbet yeri (`coverValue`, alanla ortak, artık
  gemi türünden), `GUARD_KEEP`, kubbeler üst üste binmez, oyuncu emrindeki nöbet tutmaz; nöbet yeri binaya/sura düşerse
  aynı geminin çevresinde yeni yer (kuşatmada gemiler binaların dibinde yürür; yoksa koruduğunu bırakıp gidiyordu);
  kubbe puanı Muhafız'ın gerçekte duracağı yere göre (`GUARD_SLACK` payı içeride; yoksa kenardaki gemi dışarıda
  kalıyordu). Eski G9 eskort (`nearestWard`, tehdit yönüne öne geçme, `ESCORT_RADIUS`) kalktı; eski G9 testi B kuralına
  çevrildi. Testler `siege2d-siege-mind` (önce 7 kırmızı): 6 yeşil — sürü %83,5 → %3,2, ateş altındakine gitme, arka
  hatta oturma, iki Muhafız iki küme, kubbe değeri %41 → %80,9; 2 kırmızı soru 19–20. Golden'lar (sonuç aynı, süre
  değişti) yeniden sabitlendi. Kuşatma titreme testleri yeşil; sunucu v2 savaş testleri 57/57. Görsel: 350 px km5
  pratik baskını, kuşatmada kubbeler ayrı kümelerin üstünde, sayfa hatası yok.
- 2026-12-17 (owner cevapları 18–20): **Gemi özellikleri meydan/kuşatma diye ayrılmaz** (owner: "şimdilik", ileride
  değişebilir): hız, menzil, karar sayıları ikisinde ortak. **18:** berabere bitsin (owner önerisi; katıldım: beraberlik
  yalnız birebir aynada çıkıyor — 90 ayna dışı savaşta 0 — gerçek baskında aynı filo + aynı diziliş neredeyse yok; meydan
  berabere = kuşatma yok = üs tutundu, oyuncu "Savaşı bitir" ile çıkabilir). Kod değişmedi. **19 (ortalama çözüm):**
  (1) alanın `mendLanding` kuralı kuşatmaya da geldi (hastası menzil dışındayken menzildeki en yaralıya onarır; test
  önce kırmızı); "menzilinde yaralı varken boşta" %0. (2) Kuşatma kapısı "menzilinde yaralı varken boşta ≤ %3" oldu;
  "üsün herhangi bir yerinde yaralı varken" %36 bilgi olarak kalır: kalanın çoğu hastaya yürüyüş (tamirci 1,7 kare/sn,
  menzil 3,4; özellikler ayrılmadığı için değişmedi). **20 (ortalama çözüm):** `GUARD_KEEP` 0,5 → 0,55 (meydan + kuşatma
  ortak). Ölçü 1 seed'den 3 seed'e (60 kuşatma) çıktı: tek seed'de seed farkı sayının etkisinden büyüktü (değer
  %74,5–82,9). 3 seed ortalaması değer/değişim: 0,5 → %79,3/3,61; 0,55 → %81,1/3,19; 0,6 → %79,3/3,26; 0,65 →
  %76,7/3,16. Meydanda 0,55: korunan değer %66,6 → %65,9 (zaten kırmızı, kapı ≥ %80), değişim 2,8 → 2,5, Kalkan durdurma
  %50,3 → %48,8. Kuşatma kapılarının hepsi yeşil; kuşatma golden'ları (sonuç aynı) yeniden sabitlendi. Paket: bilinen 14
  kırmızı (soru 1–17), başka kırmızı yok.
- 2026-12-18 (owner cevapları 1–17): ölçüm 100 meydan savaşı (seed 1), kuşatma 60.
  - **1 Avcı:** ölçü yalnız kendi seçimini sayar (alayın çektiği ve komutanın peel'e yolladığı vuruş sayılmaz) → %92,4
    (kapı ≥ %80 aynı).
  - **2 Aşındırıcı hedef değişimi:** kırdığı zırhlıdan ayrılması iş bitti sayılır (değişim/ping-pong'a girmez).
  - **3 Aşındırıcı zırhta:** ölçü yalnız kubbe arkasında olmayan kırılmamış zırhlı varken, yalnız kendi seçimi (alay ve
    yakın tehdit `PRESS_LET_GO` hariç). İlk tanımda %32 çıktı: kalan kaçışlar Aşındırıcı'nın kendi seçimi — herkesin
    vurduğu zırh 1 gemiyi kimsenin vurmadığı Zırhlı'ya yeğliyordu. Düzeltme `SHRED_SETUP` 1/4 → 1/2 (kimsenin vurmadığı
    zırh yarım silah sayılır) → %90,7; zaferler aynı (45/45/10).
  - **4 EMP/Girdap:** kapı en iyi nişan tavanının %70'i: EMP ≥ 2,2, Girdap ≥ 2,5 (ölçü 2,4 / 3,0).
  - **5:** owner kararsız; önerim "Kalkan > Nişancı" kalsın (kapı yok, kod değişmedi).
  - **6 Mızrak:** zırh tercihi kalır; kapı ≥ 2 (ölçü 2,2).
  - **7 Bombacı uçuşu:** `SHELL_MIN_FLIGHT` 0,75 sn (havan gibi; yakın atışta da) — motor ve nişan (`burstAt`) birlikte;
    his testi ≥ 0,7 sn (önce kırmızı 15 tik).
  - **8 Bombacı:** ≥ 2,2 isabet/patlama. Boş patlamanın %84'ü kubbeye düşen mermiydi (kubbe darbeyi alır, olay yok):
    (a) Bombacı artık yolundaki kubbeyi tartar (kubbe bir darbe değerinde; test: kubbe altındaki üçlü yerine açıktaki
    ikili, önce kırmızı); (b) ölçü kubbeye düşeni ayrı sayar ("on a dome" %10). Gerçek boş %4,1: çoğu hedef uçuşta başka
    ateşle ölüyor, kalanı kaçış (7'nin amacı) → kapı ≤ %5.
  - **9:** test şimdi yeşil; 5 filo × bir gemi eksik × 2 diziliş × 3 seed = 204 savaşta büyük filo %84 kazanıyor.
  - **10 Muhafız:** kapı ≥ %70 (meydan + kuşatma). Meydanda Muhafız'ın seçtiği yer en iyinin %78'i, ama 2,5 kare/sn ile
    yere geç varıyor (%17 zamanda 1,5 kareden uzak) → %67. Denenip geri alınanlar: kubbe payı 0,6/1,2 (%64/%63), yol
    ağırlığı ½/×2/×4/yok (%62/%68/%69/%70 ama değişim 3,9), varış öncülü 1/2/4 sn (%68). Ölçü düzeltmesi: "en iyi yer"
    yalnız Muhafız'ın durabileceği yerler (alan içi, gövdeye çarpmayan; komutanın kuralı) → %73,3, değişim 2,3/dk.
    Her yere göre %66,8 (bilgi).
  - **11:** kapandı. **12:** titreme kapısı 2,5. **13:** `COVER_GAP` silindi; `PEEL_REACH` zaten yok, peel senaryosu
    yeşil. **14:** ölçü görünen sallanma (`SWAY` 0,25 kare, 0,75 sn içinde geri) ≤ 2/dk; en yüksek 0,3. **15:** tamam.
    **16:** tasma yok (owner); ölçüde tarafın son gemisi ve kanatçı (Suikastçı) sayılmaz → %7,7. Kalanı hücumda 8–12
    kare öne çıkmış ön hat (Kalkan, Sürü, Avcı, Zırhlı). Kapı %6 kırmızı, owner'a soruldu.
  - **17 Avcı:** Aşındırıcı testi ilk kırmızı gemide durduğu için Avcı'nın kırmızıları görünmüyordu. Kaynak: ping-pong'un
    ~%70'i komutanın peel emrini iki dalan arasında değiştirmesi → peel `keep` 1 (çift bağlılık; 2'de Zırhlı yan
    değişimi 22/dk, bozuk). Ping-pong 1,1 → 0,9 (kapı 1, yeşil). Kalan hedef değişimi 9,6/dk (kapı 8), titreme 2,7/dk
    (kapı 2,5): her rakibe karşı ~9/dk, Sürü'ye 13,7 — Avcı 0,9 sn'de bir ateş edip her atışta hafif hedef seçiyor ve
    dalanlara peel ediyor; işi bu. Owner'a soruldu (Sürü gibi gevşek kapı mı).
  - `mindScenarios.ts` satır içi `/** */` yorumu determinism taramasına `**` diye takılıyordu (önceki koşularda combat2d
    yoktu); kendi satırına alındı. `homeHolds` golden'ı (sonuç ve süre aynı) yeniden sabitlendi.
  - Paket siege2d + base2d + combat2d: 3 kırmızı (Avcı değişim, Avcı titreme, yalnız ölüm), 764 yeşil. Web 66/66; tsc,
    eslint temiz.
- 2026-12-18 (owner: "ikisi de olur"): Avcı hedef değişimi kapısı 10/dk (Sürü 12, diğerleri 8), Avcı titreme kapısı 3/dk
  (diğerleri 2,5); yalnız ölüm kapısı %8. `siege2d-fleet-craft` 59/59 yeşil; siege2d + base2d + combat2d kırmızısız.
- 2026-12-25 (owner, motor v4.5 ile; Sürü artık 3 dron): EMP kapısı ≥ 2,0 ve bundan aşağı inilmez (kırılırsa EMP veya nişanı düzeltilir),
  Girdap ≥ 2,4, yalnız ölüm ≤ %10. Yukarıdaki 2,2 / 2,5 / %8 geçmiş değerlerdir. Bkz. `kalabalik-savas-plani-2026-12-25.md`.
- 2026-12-18 (inceleme, owner: "detaylıca review yap… doğrula… fixle"): kod okuma + elle testler.
  - **Doğrulanan, düzeltilen:**
    - `mind/siegeCommander.ts` `gapOf` yasaklı `Math.hypot` kullanıyordu (telefon/sunucu farklı sonuç verebilir).
      Determinizm taraması alt klasörlere inmiyordu; artık özyinelemeli (önce kırmızı, sonra `Math.sqrt` ile yeşil).
    - Meydandan kuşatmaya geçişte bariyer ve kubbe tam doluyordu (83/499 → 499/499; kuleye varışta ~265 olacaktı).
      Owner: bariyer/kubbe ve kırık sayacı aynen devam; Suikastçının gizliliği ve ilk vuruşu kuşatmada yenilenir
      (kuleler onu görmedi). İki test, `leaveField`.
    - CPU (EN-19): 250 yuvalık ağır filolar tik başına HEAD'in ~1,7 katı; kapı yalnız Sürü×Nişancı'yı ölçüyordu.
      Sonucu bit bit koruyan kırpmalar (golden ve hash'ler aynı): `settle` içinde her çiftte yeniden yaratılan `still`
      dışarı alındı (`--keep-names` ile sunucu bundle'ında da `__name` maliyeti var); Muhafız nöbet yeri araması
      (meydan + kuşatma) yalnız yakın gemilere bakar (üçgen eşitsizliği, liste sırası korunur), komut başına bir kez.
      Ölçüm (CPU, 7 koşunun en iyisi): Sürü×Tamirci 669 → 615 ms, karışık×tamirci 349 → 296, ağır ayna (180 sn
      berabere) 834 → 792, ağır → KM5 tam savaş 606 → 560. Owner: ikinci kapı ≤1000 ms (ağır → KM5 tam savaş).
    - `GUARD_KEEP` yorumundaki eski ölçüm güncellendi (meydan %73, 2,3/dk).
  - **Doğrulanan, sorun değil:** ayna simetrisi 40 ayna savaşta tik tik sonuna kadar birebir; 120 rastgele savaş fuzz'ı
    (NaN, defter `incomingDmg`/`aimedDmg`, sınırlar, bitiş, determinizm) temiz; `timeToFire` hızı 0'da NaN verir ama
    oyunda hız hep pozitif; kuşatma kubbe yarıçapı kubbe düşükken de sabit (`barrierUp` ayrı); işsiz tamirci
    `actHealer`'da en yakın yaralıya döner; kuşatma saati HEAD'de de savaş başından sayılıyordu (toplam 3 dk).
- 2026-12-23 (owner): yalnız ölüm ölçüsü bir tarafın **savaşan** son gemisini, A→B→A ölçüsü de karşıda son iki gemi
  kalmışken yapılan değişimi saymaz; sınırlar (%8, dakikada 1) aynı. Neden ve ölçüm: `docs/gemi-zekasi-incelemesi-2026-12-22.md`.
