# Faz 14: Komutan Gemisi'ni büyüme sürümüne kat ve düzelt

Kaynak dal: `feat/v2-commander` (`36926d8d5`, merge-base `c2c2069a6`). Dalın kendi planı: `docs/komutan-gemisi-v2-plani-2026-12-28.md`.
Hedef: 13 büyüme fazı + Komutan Gemisi, tek sürüm. Commit ve deploy yok; owner söyleyene kadar bekler.
Ekran görüntüleri (bugünkü hâl): `out/komutan-inceleme-2026-12-29/`.

## Owner kararları (2026-12-29)

1. Taş kağıt makas: Hisar Akıncı'yı, Akıncı Kılavuz'u, Kılavuz Hisar'ı yener. Eşit filo ve eşit seviyede üstün gemi savaşların %60-65'ini kazanır.
2. Düşmanın Komutan Gemisi keşifte görünür.
3. Gemi seçildikten sonra şimdilik DEĞİŞTİRİLEMEZ. (Aynı gece daha önce onaylanan "üzerine filo gelirken değiştiremesin" kuralının yerine geçer.)
4. Gemi ganimet kapsülü roketi gibi yol alır: hedefe filoyla gider, filoyla döner. Bütün filo ölse bile tek başına, hasarlı olarak döner.
5. AÇIK: üç gövde bugün KM4, KM5 ve KM6'da açılıyor. Değiştirme yokken bu, KM4'te seçen herkesi Akıncı'ya kilitler. Önerim: üçü de KM4'te açılsın. Owner cevabı bekleniyor.

## Kim ne yapar

- Agent B: 14A + 14B + 14C'nin başlangıç sayıları (kural, sunucu, motor; web'de yalnız birleştirme ve sözleşme).
- Agent A: 14D (web), canlıyla birleştirme raporu bittikten ve iki ağaç birleştikten sonra.
- Yönetici: iki ağacı birleştirir, 14C'nin son ayarı, 14E.

## 14A. Birleştirme (agent B)

- Taban: B'nin çalışma ağacı (`prova-b` = `985f7c1e652ff82688c8b76e0572423de3c1ba0e`). Üç yollu birleşme: ortak ata `c2c2069a6`, bizim `985f7c1e`, onların `36926d8d5`. Canlıyla (`0c147d82b`) birleşmeyi A yapıyor; o çakışmalara dokunma.
- Migration `0291_v2_commander` 0300 olur; journal `when` 0299'dan büyük olur. Snapshot zinciri düzelir.
- Motor adı: birleşik motor `v5.2`. `v5.1` hiçbir yerde canlıya çıkmadı, ama iki farklı motor bu adı kullandı; karışmasın.
- Bilinen 21 çakışma. İki tarafın da davranışı kalır; biri ötekini silmez.
- Büyümenin yeni yolları gemiyi tanır: otomatik saldırı, korsan savaşı (XP modu `PIRATE` hazır, kullanılmıyor), rövanş (`REVENGE` hiç gönderilmiyor), hızlı baskınlar, "Sıradaki hedef" kartında KM4 pist hedefi.
- Doğrulama: iki tarafın bütün hedefli testleri; eski motorla kayıtlı savaş tekrarları yeni ada göre reddedilir.

## 14B. Kural ve sunucu hataları (önce test)

| # | Hata | Beklenen |
|---|---|---|
| B1 | Pist kurmadan gemi seçiliyor | Kurulmuş `COMMAND_PAD` şart: seçme, sefer, savunma, casus sondası, galaksi |
| B2 | XP sınırsız birikiyor | Seviye tavanında XP birikmez; terfi XP'si bir seviyelik bedelde durur |
| B3 | Yetenek boşa gidiyor (Kılavuz kuşatmada %84, Akıncı %24) | Etkisi olmayacaksa komut geri çevrilir, bekleme başlamaz; istemci düğmeyi aynı kuraldan kapatır ve nedenini söyler. Kılavuz'un kuşatmada işe yarar bir etkisi olur |
| B4 | Bağlantı kopunca savaş baştan farklı oynanıyor | Kopma anına kadar oyuncunun komutları aynen; otomatik yetenek yalnız ondan sonraki tick'lerde |
| B5 | `commanderBattle.ts:199` ve `:312` ölüm yolunu atlıyor | `fall()` kullanılır: patlama, hikâye ve intikam çalışır |
| B6 | Gemi değiştirme | İlk seçimden sonra `SELECT_COMMANDER` sunucuda reddedilir (`COMMANDER_CHOSEN`) |
| B7 | Galaksi okuması bütün ana üslerin belgesini çekiyor | Yalnız gereken alanlar SQL'de seçilir; önce ölç (1.000 üs), sonra düzelt |
| B8 | Gemi filoyla gider ve döner | Sunucuda var; testle kilitle: 0 gemi sağ, ganimet yok, kapsül yok, gemi yine döner. Savaşta düşen gemi dönüş görevinde `hurt: true` taşır; galaksi trafiği ve üs bunu istemciye verir (duman ve yanık için). İnince kendiliğinden onarılır, bekleme yok (varsayım, owner'a söylenecek) |
| B9 | Keşifte düşman gemisi gizli | `scout` ve casus sondası pistteki geminin gövdesini ve seviyesini verir; gemi seferdeyse vermez |
| B10 | Diziliş | `commanderPlace` doğrulanır (şerit içinde, başka gemiyle çakışmaz); verilmezse çakışmayan varsayılan yer. Odak ve bina emri gemiyi de kabul eder |

Kötü niyetli girdi ve yarış: iki eş zamanlı seçim, sefer + seçim, sefer + pist yıkma/taşıma, geri çağırma.

## 14C. Denge

Deneme kopyasında ölçüldü (3 filo × 16 diziliş × iki taraf, yalnız meydan). Yön veren kural: gemiden gemiye hasar üstün tarafta artar, zayıf tarafta azalır; Hisar'ın canı ve zırhı iner; Kılavuz'un ve Akıncı'nın hasarı biraz çıkar. Başlangıç noktası: üstün ×3, zayıf ×0,3, Hisar can ×0,75, zırh 8, şok ×0,8, Kılavuz hasar ×1,15 can ×1,1, Akıncı can ×1,1 hasar ×1,1.

- Kabul: seviye 3, 5 ve 9'da her çift %58-67 (96 savaşlık örneğin payı); hiçbir gemi geminin olmadığı eşit filodan %15'ten fazla ek filo değerinde değil (bugün yaklaşık %15).
- Karşı kuralı ekranda yazılı ve savaşta görünür (üstün vuruşun ayrı işareti). Yazılmayan kural yok sayılır.
- Son ayar birleşik motorda benim tarafımdan yapılır; agent sayıları yalnız `COMMANDER_HULL_SPECS` ve tek tablo üzerinden okur.

## 14D. Görünüm ve UX (350×812 önce, sonra masaüstü)

- **Diziliş:** kendi gemi kart olarak şeritte, elle yerleştirilir (`commanderPlace` motorda var). Düşman gemisi keşifte, taraf seçiminde ve dizilişte pistinde görünür; adı, seviyesi ve kimi yendiği bir satır.
- **Savaş:** mavi benim, kırmızı düşman; gövde rengi takımı bozmaz. Dönen halka kalkar. Kamera kendi gemini kadrajda tutar. Gemiye odak ve bina emri verilebilir.
- **Yetenek düğmesi:** yeteneğin kendi ikonu ve adı; hazır, bekliyor (Türkçe "sn"), hedef yok, gemi düştü. Yazı taşmaz.
- **Gemi ekranı:** bina bilgi ekranının kalitesinde sahne; yetenek ve kimi yendiği ilk ekranda; değişmeyen değer yeşil değil; çubuklar üç gemiye göre ölçekli; XP'nin nasıl kazanıldığı yazılı; Türkçe ondalık virgül. Seçim kalıcı: seçmeden önce tek onay, "sonra değiştiremezsin" açıkça yazılı.
- **Üs:** duran geminin motoru kapalı, halka yok, gemi pistin içinde, pist okları kalkış yönünde.
- **Galaksi:** etiket oyunun yazı tipinde ve gezegenin dışında; park hâlinde motor kapalı.
- **Sefer ekranı:** gemi resimli kartla ilk sırada; toplam sayıya katılır; hiç gemi yokken kapalı.
- **Dönüş:** filo ölürse gemi tek başına, duman ve yanık izleriyle uçar ve hasarlı iner (kargo roketi yolu, `HomewardShip`). 3 satırlık VFX briefi yazılır.
- **Sonuç:** geminin kartı: sağ ya da hasarlı döndü, XP çubuğu, terfi hazırsa işareti.
- **Korsan işareti (Faz 10'dan kalan):** ekran kenarındaki korsan işaretinin adı ve süresi sağ üstteki filo sayacının altında kalıyor (`blindspace-growth-b/out/yayin/3a-…png`); işaret oradan kaçar.
- Altı dil, Wiki sayfası, modellerin savaş/üs/galaksi için küçük sürümü (≤ 120 KB).

## 14E. Kabul (ben)

Birleşik motorda denge ölçümü; üç gemiyle baştan sona oynama (seçim, sefer, meydan, kuşatma, yenilip tek başına dönme, zafer, terfi); savunan ekranları; 350 px ve masaüstü; bütün görüntüleri açma; tam test takımları bir kez; yayın provası yeniden (0291-0300, eski ve yeni API yan yana).

## Yayın notu

Owner büyük olasılıkla pazartesiyi beklemeyecek. Motor adı hafta ortasında değişirse haftalık meydan okuma iki motorla oynanır: yayın planına çözüm yazılır (o haftanın tablosu nasıl kapanır) ve owner'a söylenir.

## 14A-14C uygulama planı (agent B, 2026-12-29)

**14A, birleştirme.** `merge-tree` ile üç yollu birleşme scratchpad'de yapılır, fark çalışma ağacına yama olarak uygulanır (merge komutu yok). 21 çakışmada iki tarafın davranışı da kalır; `siege.ts`'te dalın kopyaladığı kod değil, bizim `openScout` / `openBattle` / `scoutBase` / `battleBase` yolları kalır ve gemiyi taşır. Migration `0300_v2_commander`, motor `v5.2`. Etkilenen: `missions.commander`, `v2_raids.commander`, `v2_raids.snapshot`, sonuç, tekrar, paylaşım, otomatik saldırı, korsan (`fieldOnly`), rövanş, hızlı baskın süresi, KM4 hedef kartı.

**14B, kurallar.**
- B1: `commanderHome(doc)` (`base2d/commander.ts`): kurulmuş pist + seçilmiş gövde + seferde değil. Pist şartını yalnız bu işlev ve `commandPadBuilt` bilir; sefer, savunma, sonda, galaksi, seçim bunlardan okur.
- B2: XP seviye tavanında 0, altında bir sonraki seviyenin bedelinde durur.
- B3: `commanderAbilityBlocked(state)` tek işlev: neden döner ya da null. Motor aynı kuralla komutu boş geçer (bekleme başlamaz), `validateBattle` yazılı komutu aynı kuralla süzemez (durumu yok), o yüzden sunucu savaşı yeniden oynarken boşa basışı görür ve saymaz; istemci düğmesi aynı işlevi okur.
- B4: `autoCommander: boolean` yerine `autoCommanderFrom: tick`. Kopan savaşta son duyulan tick'ten sonrası, otomatik saldırıda 0. Geminin kendi seçtiği anlar baskının komutlarına yazılır; tekrar aynı komutları oynatır.
- B5: gemi hasarı motorun kendi vuruş ve ölüm yolundan geçer. B6: `COMMANDER_CHOSEN`. B7: ölç, SQL'de alan seç, yine ölç. B8: `hurt` dönüş uçuşunda. B9: keşif ve sonda pistteki gemiyi gösterir. B10: yer denetimi ve çakışmayan varsayılan yer; emirler gemiyi tanır.

**14C, sayılar.** `COMMANDER_HULL_SPECS` + yetenek/şok sayıları aynı tabloda; `COMMANDER_EDGE` gemiden gemiye her hasarda. `tools/commander-balance.ts`.

**Kaçabilecek durumlar:** eski API'nin yazdığı baskında `commander` null; savaş sürerken motor adı değişir; pist yükseltme/yapım hâlindeyken gemi; pist depoya kalkarken gemi seferde; aynı anda iki seçim; geri çağrılan ve radyasyonda ölen filo; gemisiz savaşın bir bit bile değişmesi; gemi idx'i (`fleetIdx: -1`) kullanan bizim yeni kodlar (hikâye, otomatik diziliş, korsan sağ kalanları, intikam); savunan geminin XP'si (0).

## 14D uygulama planı, D1 (agent A, 2026-12-29)

**Ne, nasıl.**
- Modeller: `tools/v2-commander-lods.mjs` (gltf-transform + meshoptimizer, repodaki öteki araçlar gibi) üç gövdeden ve pistten ≤120 KB `*_lod.glb` üretir. Üs, savaş ve galaksi LOD'u, yalnız gemi ekranının sahnesi tam modeli yükler.
- Gemi ekranı (`CommanderSheet`): `Sheet` + `UnitStage` + `StatBar`, gösterdiği her şeyi saf `commanderView.ts` hesaplar: sekme durumu, düğme (pisti kur, seç, onayla, terfi et; owner 2026-12-29: üç gövde de pistle açılır, kilitli hâl yok), eksik olan (XP ya da hangi kaynak), üç gemiye göre ölçekli çubuklar, kimi yendiği. Sahnede dönen 3B gemi hangarda durur; sekmeler resimli küçük karttır, "Yener / Yenilir" iki rakibin resmidir, açık geminin resmi üçüncü kez çıkmaz.
- Yetenek ikonu: ortak kütüphaneden her gemiye bir ikon (füze, kalkan duvarı, bozucu darbe). Savaş düğmesi D2'de aynı ikonu kullanır.
- Seçim: seçilmemiş gemide tek düğme; basınca kitin onay penceresi, "sonra değiştiremezsin". Seçimden sonra öteki sekmeler okunur ama düğmesizdir.
- Üs: `PadCommander` halkasız, motor yalnız kalkış ve inişte yanar; gemi boyu pistin içine sığdırılır (testi: gövde kutusu ≤ pist kutusu). Pist oklarının yönü modelin boyasında; ters ise model bir kere döndürülür, kinematik değişmez.
- Pist bilgi ekranı: `InfoSheet`'in sahnesinde pist, üstünde seçili gemi; altında "Komutan Gemisi" kapısı.
- Galaksi: etiket kitin yazı tipinde (`gk`), gezegenin altında değil geminin altında ve gezegen diskinin dışında; park hâlinde alev ve halka yok.
- Hasarlı dönüş: şemada isteğe bağlı `admiral.hurt` (galaksi, uçuş) ve belgede isteğe bağlı `commanderHurt` (B8'in adı). Alan yoksa bugünkü görünüş.
- Sefer: `UnitCard` ızgarasında ilk kart; "17 gemi" sayısına 1 eklenir; hiç savaş gemisi gitmiyorsa kart kapalı ve nedeni yazılı.
- Sonuç: `BattleResult`'a isteğe bağlı `hero` yuvası (resim, ad, durum, XP çubuğu, terfi işareti); XP satırı kalkar. Korsan ve otomatik saldırı aynı yuvayı kullanır.
- Üç küçük iş: `homeInEmpty` cümlesi, uçuş şeridinde dengeli satır kırma, korsan işaretinin sayaçtan kaçması.

**VFX briefi: hasarlı dönüş.**
1. Olan: gemi savaşta düştü, bir motoru söndü; yarılan gövdeden kirli gri duman sızıyor, plakaları is ve yanık içinde, uçarken duman arkasında kalıyor.
2. Asset: kütüphanenin duman yaprağı (`t-smoke01`, oyunda `SMOKE`) ve yanık lekesi (`SCORCH`), ikisi de `siege-fx.webp` içinde zaten yüklü. Adaylar uygulamada yan yana denenir: `SMOKE` topakları, `DUST`, `FLAME`+`SMOKE`.
3. Neden: duman ve is hareket eden bir şeyin yaralı olduğunu uzaktan tek bakışta söyler; hale ya da kırmızı yanıp sönme hiçbir şey anlatmaz.

**Ne etkilenir.** `BattleResult` (RaidEnd, AutoRaidEnd, antrenman), `UnitCard` ızgarası, uçuş şeridi, `useGalaxyShipModels` (v1 modelleri değişmez), savaş gövdeleri (`CommanderHulls` yalnız yeni dosya yolunu okur), galeri ve `docs/ui-kit.md`.

**Ne kaçabilir.** XP tavanı ve KM tavanı aynı anda; XP tamam ama kaynak eksik (ve tersi); seferdeyken açılan ekran; pist yokken ya da yapımdayken seçim; eski API'de `hurt` ve sonuç alanlarının olmaması; galakside filosuz gemi (yalnız roket + gemi); Almanca uzun yetenek adları; masaüstünde geniş sahne.

**Kural dosyasından bekleyen.** `COMMANDER_EDGE` bu ağaçta yok: "Yener" satırı o gelene kadar `commanderView.ts` içindeki tek sabitten okunur, birleştirmede kurala bağlanır.

## 14D uygulama planı, D2 (agent A, 2026-12-30)

**Ne, nasıl.**
- Diziliş: `LiveRaid.commander` (gemi, seviye) ve `commanderPlace`. Şeritte ilk kart gemidir; öteki kartlar gibi dokunarak ya da sürükleyerek konur, tutulup taşınır, grupla birlikte gider. Filo gemileri geminin, gemi filonun üstüne konamaz (`commanderFits` iki yönde). Elle konmazsa kuralın kendi yeri (`commanderSpot`); otomatik dizilen filo onun yerini kaparsa en yakın boş yere kayar, plan hiç geri çevrilmez.
- Emirler: geminin numarası kuralın `-1`'i (`COMMANDER`). Kartından ya da üstüne dokunarak seçilir, odak emri (sahada) ve bina emri (kuşatmada) alır. Türdeş arama `commander` alanına da bakar: gemi, vekil türündeki savaş gemileriyle bir tutulmaz.
- Düşman gemisi: baskın keşfi sunucudan zaten geliyor (`defence.commander`); ekran kullanmıyordu. Taraf sorulunca ve dizilişte yerinde uçar, üstünde adı ve seviyesi durur, şeridin üstünde tek satır üstünlük yazar.
- Takım rengi: gövdenin çevresindeki çizgi ve küçük takım işareti yalnız iki renk (`TEAM_MARK`: mavi benim, kırmızı düşman); gövde rengi boyada kalır. Dönen halka kalkar.
- Kamera: savaşın açılış karesi ve kuşatma karesi kendi gemini zorunlu nokta sayar. Kareler yalnız sahne değişince bir kez verilir; oyuncu kaydırdıktan sonra dokunulmaz.
- Yetenek düğmesi: kitin `HeroAbilityButton`'ı, yeteneğin ikonu (`ABILITY_ART`) ve adı. Dört hâl çeviriden gelir: hazır, "24 sn", hedef yok, düştü.
- Üstün vuruş: `commanderEdge > 1` olan isabet kendi işaretini, sayısını ve sesini alır (`edge`).
- Yetenekler ve düşüş: `commanderBattleFx.ts` yeniden yazılır; paylaşılan savaş dosyalarında yalnız gemi satırları değişir.

**VFX briefleri** (üçer aday `?view=fx-lab&show=hero` içinde yan yana denendi; hücreler `tools/v2-siege-fx.py` ile sayfaya girer).
- Yıldırım Salvosu (Akıncı)
  - Olay: kanat altlarından dört roket art arda çıkar, her biri kendi dumanında gider ve hedefte art arda patlar.
  - Asset: `ROCKET` (space-combat-kit `hudsprite-missileweapon`), alevi `TEAR`, izi `SMOKE`, isabeti `BOOM`. Elenenler: `missileicon` (ok gibi), `fireball` (zincir gibi).
  - Neden: oyuncu roketleri sayar, çıkışı ve vuruşu görür.
- Siper Duvarı (Hisar)
  - Olay: gövdeden zırh levhaları çıkar, burnun önünde petek gibi kilitlenir; vurulan levha çatlar, sonra kopar; süre bitince kalanlar dağılır.
  - Asset: `PLATE` ve `SPLIT` (unique-scifi-pack-v1 `t-hexagon`, kenarı ışıklı; çatlağı `decalcrack-02`). Elenenler: `hexapenta` (çevresi hale), düz `t-hexagon` (birbirine karışıyor).
  - Neden: düğmedeki ikonun kendisi; ne kadar dayanacağı levhalardan okunur (her levha iki pay taşır, kalkanla birlikte eksilir).
- Bozucu Darbe (Kılavuz)
  - Olay: yük hedefe koşar, gövdenin bir yanından öbürüne yürür, yanındakilere sıçrar; zırh levhaları kopup düşer.
  - Asset: `ELECTRIC` (`electricline01`), `CRAWL` (unique-magic-abilities-v2 `t-lightningflipbook01`), `SHARD` (levhadan kopan parça). Elenenler: `electric-2x2` (bulut gibi), kendi `emp-arc` çizimimiz (telefonda kıl gibi).
  - Neden: hangi geminin zırhının açıldığı tek bakışta görülür.
- Geminin düşüşü
  - Olay: gövdede üç patlama, sonra reaktör, sonra yanan parçalar yere iner ve orada kalır.
  - Asset: `BOOM`, `DEATH`, `COMET`, `SCORCH`, `TONGUE`, `SMOKE`. Elenenler: yalnız `BOOM`, yalnız `FLAME`.
  - Neden: savaşın bir savaş gemisi olmayan tek kaybı.
- Geminin seçilmesi (`CommanderWon`, 2026-12-30)
  - Olay: seçilen gemi hangarın karanlığından gelir, burnunu oyuncuya çevirir, kaidenin üstünde asılı kalır, sonra ağırlığını bırakır; iniş motorları tozu iki yana süpürür.
  - Asset: geminin kendi 3D modeli, `stage-back.webp`, `plinth.webp`, klanın seviye anındaki toz `sck-smoke-8x8` (`.gk-rankup__dust`), sesler `rocketBurn`, `landHeavy`, `rankup`.
  - Neden: listeden seçilen şey artık burada, ağır ve oyuncunun; toz iniş motorlarının işidir.
- Geminin seviye alması (`CommanderRise`, tasarım denetimi A1, 2026-12-30)
  - Olay: eski rütbe plakası geminin önünde, kaidede durur; yenisi, daha ağır, düşer ve onu yerinden atar. Metalden kıvılcım, kaideden toz çıkar, üstündeki gemi sarsılıp oturur; ardından değerler eskiden yeniye sayar.
  - Asset: kitin seviye plakası (`LevelBadge`), klanın seviye anının düşüşü (`.gk-rankup__*`), toz `sck-smoke-8x8`, kıvılcım `impact-spark-3x3`, sesler `landHeavy`, `rankup`.
  - Neden: seviye bir rütbedir ve eskisi bir daha dönmez; sayılar ondan sonra akar, çünkü onları o vuruş artırdı.
- Yeteneğin menzili (`AbilityReach`, tasarım denetimi A7, 2026-12-30)
  - Olay: hiçbir şey ateşlenmez; geminin nişangâhı menzilini yere ince kesik çizgiyle çizer, iki saniye sonra kaldırır. Büyümez, atmaz, parlamaz.
  - Asset: yok; meydanın kendi kesik sınır çizgisi, geminin çevresinde.
  - Neden: düşman çizginin dışında durur; düğmenin neden kapalı olduğu ve ne kadar yaklaşmak gerektiği aynı anda görülür.
- Gemi konabilen alan (`FieldFrames`, tasarım denetimi A8, 2026-12-30)
  - Olay: güvertenin ışıkları iniş alanını işaretler. Kart eldeyken zemin mavi boyanır, artı işaretleri ve kesintisiz kenarı belirir; yanlış yere dokununca kenar bir kez aydınlanır. Büyümez, atmaz.
  - Asset: yok; meydanın kendi kenar çizgisi ve zemin işaretleri.
  - Neden: yönergedeki "mavi alan" ekrandaki tek mavi alandır; taralı yasak bant ondan sönük durur.
- Üstün vuruş: yenen geminin mermisi sıyırmaz, zırhı deler; `STAR` (`t-star02`) vuranın renginde; düellonun doğru cevabı her vuruşta görülür.

**Ne etkilenir.** `liveRaid`, `battleTouch`, `formationDrag`, `BattleHud`, iki baskın ekranı, tekrar oynatma (yer plandan gelir), `battleView`, `CommanderHulls`, `battleSound`, `siegeFx`.

**Ne kaçabilir.** Gemisiz baskın (bir şey değişmez), yalnız gemiyle gelen filo, sürüsünü koyduktan sonra gemiyi sürüyle aynı yere koymak, geminin düştüğü sırada seçili olması, kuşatmada vurulamayan gemi, savunan geminin emir listesinde -1 olması, antrenman ve arkadaş savaşı (gemi yok), eski tekrarlar, dar ekranda Almanca yetenek adı.

## Tasarım denetimi A1–A7 (agent A, 2026-12-30)

- **A3, kimlik boyası.** Renk ışıkta değil malzemede: Akıncı'nın kanadı ve burnu kızıl-turuncu (şeritleri kemik beyazı), Hisar'ın zırhı ve pruvası çelik mavisi, Kılavuz'un çatalı ve kanadı mor. Boya levhanın kendi çizgisini ve aşınmasını taşır, boyalı yerin metalliği düşer. Hangi levhanın boyanacağı doku atlasından değil, levhanın gemideki yerinden bulunur (`tools/v2-commander-paint.py`).
- **A2, pist.** Gemi pistin en küçük şeyiydi: şimdi yaklaşık bir buçuk katı, kanatları kenar kirişlerinin üstünden geçer (`DECK_ROOM`), kendi boyasının açık tonunda ince konturu var; pistin iki beyaz şeridi grafit.
- **A4, savaş konturu.** 2,2 yerine 1,25 kat (DPR 2'de 1,75 piksel). Tarafı kontur, üstündeki yıldız ve motor yönü birlikte söyler.
- **A5, A6.** Yönerge ve rakip geminin satırı tek plakada, düğmelerin üstünde. Saat, ganimet başlığının satırına geçti; miktarlar altında bütün genişliği kullanır.
- **A7.** `HeroAbilityStatus.far`: menzilde hiçbir şey yok ("MENZİL DIŞI") ile menzildekine işlemiyor ("HEDEF YOK") ayrıdır. `ABILITY_REACH` motorun menzilinin oyuncuya söylenen kopyasıdır, eşitliği `v2base-commander-runway.test.ts` tutar. Savaş kuralı değişmedi.
- **A8, dizilişte yanlış yere dokunmak.** Yönerge "şerit" derken ekrandaki tek belirgin şerit yasak banttı. Şimdi "mavi alana dokun ya da basılı tut" der. Kart eldeyken konamayan yere dokunmak (ya da kartı oraya bırakmak) seçimi yine bırakır (owner 2026-12-18), ama `NOT_HERE` cümlesi nedenini ve doğru yeri söyler, alanın kenarı bir kez aydınlanır, telefon hafifçe titrer. Baskın, haftalık meydan okuma, dost savaşı, bölümler ve antrenman aynı `useBattleTouch` ve `FieldFrames` yolunu kullanır.

## Model dosyası inmezse (agent A, 2026-12-30)

Önce: tek bir `commander_*.glb` inmeyince hata oyunun en üst sınırına çıkıyor, bütün ekran "Oyun arayüzü çalışmayı durdurdu" oluyordu. Şimdi her yer kendi `SkinAssetBoundary`sini taşır, yalnız gemi eksik kalır: gemi ekranında, seçme ve seviye anında portresi durur ve an tamamlanır; pist boş durur; savaşta her geminin dosyası ayrı yüklenir, biri inmezse öbürü çizilir. Test: `v2base-commander-model-failure.test.tsx`.
