# Oyun arayüzü kiti — kullanım rehberi

Oyuncunun gördüğü her yüzey bu kitle kurulur. Kit `apps/web/src/game-ui/` altındadır (`gk-` öneki). Bu belge bir haritadır; parçaların gerçek davranışı kodda ve `apps/web/test/game-ui/` testlerindedir. İkisi ayrışırsa kod esastır, bu belge düzeltilir.

## 1. Kural (owner, 2026-11-26)

1. **Kit zorunludur.** Yeni veya güncellenen bir yüzeyde kitte karşılığı olan bir şey (buton, sekme, sayaç, çubuk, kart, rozet, sheet) elle çizilmez; kitin parçası kullanılır.
2. **Karşılık yoksa önce kite eklenir.** Yeni parça `game-ui`'ye yazılır, `index.ts`'ten dışa açılır, galeride gösterilir ve testiyle birlikte gelir; ekran onu sonra kullanır (aşama 4.0, kural 2).
3. **Önemli an kendine özgü olabilir, kitin dışında olamaz.** Ödül, ilk açılış veya sıçrama gibi anlar `apps/web/CLAUDE.md` §6 gereği kendi sunumunu alır. Bu sunum da kitin renk rolleri, yazı ölçeği, boşlukları, hareket süreleri ve malzemeleriyle kurulur. Ham renk ve ölçek dışı boyut kullanılmaz.
4. **Eski v2 parçası yeni kullanım almaz.** `src/v2/kit` altındaki bir parçanın kitte karşılığı varsa dokunduğun ekranda kit parçasına geç. Tabloda karşılığı olmayan v2 parçası (`ForceRuler`, `SignalBars` gibi) kalır. İstisna `Sheet`'tir: sürükleme ve kademe davranışı onda, görünümü kitten gelir (bkz. §4).

| Eski v2 parçası | Kitteki karşılığı |
| --- | --- |
| `HoldButton` | `GameHold` |
| `ClassEmblem` | `Emblem` |
| `Cost` | `CostLine` |
| `StoreBar` | `StoreGauge` |
| `RoomBar` | `RoomGauge` |
| `QueueLane` | `QueueSlot` |
| `Segmented` | `GameTabs` veya `Choices` |

## 2. Nerede

- **Parçalar:** `apps/web/src/game-ui/index.ts` tek giriştir; ekranlar oradan içe aktarır.
- **Renk ve ölçüler:** `game-ui/tokens.css`. Kitte ham renk yazabilen tek dosyadır.
- **Malzeme ve parça stilleri:** `game-ui/game-ui.css`.
- **Ekran düzeyi birleşikler:** `apps/web/src/ui/`. Birden çok ekranın paylaştığı ve kit parçalarından kurulan birleşikler buradadır (ör. `HonorTargetCard`, `CapsuleRow`).
- **Katalog:** `v2-gallery.html?view=ui-kit&lng=tr`. Ayrıntı görünümleri: `ui-kit-base`, `ui-kit-hud`, `ui-kit-launch`, `ui-kit-list`, `ui-kit-report`, `ui-kit-standard`.

## 3. Token'lar

Değerlerin kaynağı `tokens.css`'tir. Aşağıdaki özet 2026-11-26 tarihlidir; değer değişirse dosya kazanır.

| Konu | Token ve değer | Kural |
| --- | --- | --- |
| Renk rolleri | `action` amber, `self` turkuaz, `hostile` kırmızı, `good` yeşil, `warn` sarı, `info` mavi | `action` ekranın tek birincil hamlesidir. `self` sen, seçimin ve seçtiğin sayılardır. `warn` hâlâ kaçınılabilir bir risktir ve hep ikonla gelir. Paneller lacivert metaldir. |
| Rengin üç kuralı | — | 1) Renk hiç yalnız gelmez; yanında ikon, işaret veya yazı olur. 2) Küçük kırmızı, bakır ve soluk yazı yalnız koyu zemine konur. 3) Resim veya 3D üstündeki okunacak bilgi bir plakada durur. |
| Kaynaklar | kendi renkleri (alaşım bakır) | Bir kaynak hiçbir yerde ikonsuz görünmez. |
| Yazı | tek aile Saira. `--gk-t-tag` 10, `floor` 11, `small` 12, `body` 13, `lead` 14, `title` 17, `head` 22, `number` 16, `hero` 27 px | Karar için okunan her şeyin tabanı 11 px'tir. 10 px yalnız büyük harfli, aralıklı etikettir. Japonca bir piksel yukarıdadır. |
| Boşluk | `--gk-s1`…`s6` = 4 / 7 / 11 / 14 / 18 / 22 px; ekran kenarı `--gk-gutter` 11 px | Her boşluğun bir amacı olur. |
| Şekil | `--gk-r-sm/md/lg` 3 / 4 / 6, kesik köşe `--gk-cut` 8, dokunma `--gk-hit` 44 px | Görünen yüz küçük olabilir; dokunma alanı 44 px'ten küçük olamaz. |
| Hareket | `--gk-press` 80, `--gk-quick` 160, `--gk-settle` 280, panel açılışı `--gk-panel` 160 ms; `--gk-ease`, `--gk-pop` | Basış anlık olur, cevap oturur, açılış çok az taşar. |
| Basılı tutma | `GameHold weight`: `reversible` 0,6 s, `spends` 1 s, `final` 1,5 s | Ağırlık eylemin bedelini taşır: klandan çıkmak bir filo gönderimi gibi hissettirmez. |
| Sayı | `lib/format.ts` `compact` | K/M biçimi (240,1K · 1,4M); ondalık ayracı dile göre değişir. |
| Değer renkleri (D1) | `--gk-stat-hp` kırmızı, `dps` turuncu, `range` camgöbeği, `speed` deniz yeşili, `housing` mor, `time` altın, `splash` pembe, `heal` yeşil, `storage` çelik mavisi | Renk yine yalnız gelmez: ikon ve yazı yanındadır. |

## 4. Hangi iş için hangi parça

**Basmak**

| İş | Parça |
| --- | --- |
| Ekranın hamlesi | `GameButton`. Tonlar: `action` tek birincil hamle, `steel` sıradan, `self`, `danger` bir şey harcar veya kaybettirir, `ghost`. Bedel `cost`, bekleme `pending` ile verilir. Kilitli düğme gizlenmez; `disabledReason` nedenini söyler. |
| Kapat, geri, yardım | `RoundButton` (36 px yüz, 44 px hedef). `calm` sayısı turkuazdır: haber değil teklif (izlenecek reklam); kırmızı sayı yalnız bekleyen ödül ve haber içindir. Sheet kapatması kırmızı kalır ama 30 px ve sönüktür; ana hamleden önce göze çarpmaz (owner, 2026-12-22). |
| MAX, filtre | `Chip` |
| Geri alınamayan veya harcayan taahhüt | `GameHold` (`weight` ile) |
| Menünün kapısı | `Medallion` |
| Seçilen şeyin eylemleri | `ActionRow` + `ActionTile` (kare resimli düğme, fiyat üst kenarda; üs köşeleri için daha küçük ve daha şeffaf `size="corner"`; şu an yapılamayan eylem `dim` ile söner, sebebi satırın `note`'unda yazar, basınca yine açılır); sayının artışı `GainStat`. Düğme köşeleri kesik, koyu metal levhadır; rengi kenarındadır (`self` Galaksi, `action` İnşa Et), dünyayı hafif gösterir (`--see`). Resimler eski galaksi ikonlarının elinden: koyu metal, kehribar ışık, camgöbeği dikiş (K5) |
| Sıradaki hedef (üs, Ordu ile İnşa Et arası) | `GoalCard`: hedefin resmi, etiket, başlık (en çok 2 satır), tek satır neden veya durum, sağda ok; iki satırlık başlıkta yukarı doğru uzar. `fill` alt kenarda ince dolum (biriken kaynak veya süren iş). `tone="action"` yalnız alınacak ödül varken: resim arada bir sarsılır. `tone="hostile"` hedef değil, okunmamış ve rövanşı açık bir saldırıdır (`v2base/RaidedCard.tsx`): sol kenarı kırmızı çubuklu levha. `stamped` biten hedefe onay mührü basar (`GOAL_STAMP_MS`, ses ve titreşim parçanın içinde). Bir ekranda tek kart olur; sıra (`cardPlace`): okunmamış saldırı, hazır ödül, KM 3'e kadar yol, KM 3'ten sonra günün işi (etiket "Bugün 1/3"); üç iş de alınınca yer ertesi güne kadar boş kalır. Hangi hedef olduğunu `v2base/nextGoal.ts` söyler |
| Satın alma / eğitim / araştırma kartı | `ShopTile`: resim, `facts` (2–3 sayı, artış yeşil), `info` (ayrıntı düğmesi, kilitliyken de açılır), fiyat ya da kilit (`costLabel` fiyatı sesli okutur). Sebebi sayfada bir kez yazılan geçici engelde (boşta dron yok) `dim`: kart söner, fiyat okunur kalır. Boyalı sahne resmi (Elmas paketleri) `scene` ile yuvayı doldurur; `family="gem"` Elmas rafının rengidir |
| Galakside dokunulan gezegen | `WorldCard` (resim, sahibi, herkesin gördüğü bilgiler, sonda raporu, gönderilecekler) |
| Savaş alanı | `DeployBand` alt şerit (kart grupları, aralarında ince ayraç; ileride hedef işareti üçüncü grup), `TroopCard` şerit kartı (54×66, köşeleri kesik; adı yok: sayı sağ üst, seviye sol alt, alt çizgi kendi renginde; seçilince 6 px kalkar, dört köşe işareti; biten gri; `mark` odak emrini gösterir), `HeroAbilityButton` Komutan Gemisi'nin yetenek düğmesi (yeteneğin ikonu ve adı, altında hâli; dört hâl: hazır, bekliyor, hedef yok, düştü; sözleri çağıran verir; hedef yokken de basılır, ekran nedenini söyler ve menzili yere çizer), `PickLine` parmağın şimdi ne yaptığını söyleyen satır (`.v2-battle__say` plakasında, düğmelerin üstünde; ekranın üstüne çıplak konmaz), `BattleScore` yıkım + yıldız, `HaulList` ganimet, `FloatWord` neden olmadığını söyleyen kırmızı yazı, `BattleResult` sonuç (`of` verilen satır roketin sığasına karşı kargo çubuğudur; `warn` satırda, `aside` sonuçta ters gidendir: ikisi de simge, sözleri bir dokunuş ötede; `stars` verilmezse yıldız satırı yoktur; `note` ganimetin yolu; `story.lines` içindeki bir satır düz metin ya da düğmedir: solda satır, sağda ne yaptığı, `strong` ile kehribar çerçeveli) |

**Seçmek ve ayarlamak**

| İş | Parça |
| --- | --- |
| Açık / kapalı | `Toggle` |
| Birkaç konumlu şalter | `Lever` |
| Sayı veya adet | `Slider` |
| Bir ayarın birkaç seçeneği | `Choices` |
| Sekmeler | `GameTabs`. Kilitli sekme ne gerektiğini söyler; sekmelerin genişliği eşittir. Seçili sekme aynı koyu plakada parlak yazı ve altta turkuaz çubuktur. Bir ekranda tek sekme satırı olur. Bir sayfanın odaları (Mağaza, Ödüller) `rail` ile boyalı ikon rayıdır: her sekme `art` alır, sayı ikonun köşesinde durur, ray kaydırınca üstte kalır |
| Uzun listeden seçim | `Picker` |
| Metin girişi | `TextField` |
| Dil seçimi | `LanguagePicker` |
| Başka sayfaya açılan satır | `SettingLink`, `DoorRow` |
| Gemi seçimi | `UnitCard`, `UnitBay` |

**Göstermek**

| İş | Parça |
| --- | --- |
| Tek değer | `StatPlaque` |
| Bilgi ekranında büyüyen bir değer | `StatBar`: değer ve sonraki seviyenin artışı çubuğun üstünde yazılı; çubuk son seviyedeki değere göre dolar, artış aynı rengin açık parçasıdır; tepedeyse `maxed` çipi. Her değerin kendi rengi var (`--gk-stat-*`), ikonu `STAT_ART` (D1, owner 2026-12-04) |
| Bilgi ekranının kahramanı | `UnitStage`: birim büyük, altıgen metal kaide, aydınlık çelikten karanlığa zemin; arkasında parlama yok |
| Komutan Gemisi | `CommanderSheet`: `UnitStage` içinde dönen tam model (`CommanderFigure`; dosyası inmezse portresi), üç gemi sekmesi, yetenek, yener/yenilir; ne yazacağını `commanderView.ts` hesaplar. Savaş sonunda `BattleResult`in `hero` kartı. Seçme anı `CommanderWon`, seviye anı `CommanderRise` (aynı aile). Üs, savaş ve galaksi `*_lod.glb` yükler. Üç geminin boyası ve hafif modeli `tools/v2-commander-lods.mjs` (boyasız kaynak `assets/source/models/commander`), resimleri `tools/v2-commander-portraits.py` |
| Değişmeyen olgular (menzil, hedef, özellik) | `FactGrid`: iki sütun küçük kart; uzun olgu `wide` |
| Bedel | `CostLine` (karşılanamayan kalem uyarı renginde ve noktalı alt çizgiyle) |
| İlerleme | `ProgressBar` |
| Harcanan stok | `SpendBar` |
| Taşınan yük | `CargoBar` |
| Benim gücüm ve onunki | `RangeBars`. Kesin kısım dolu, olası kısım çizgili, keşfedilmemiş taraf "?" taşır. Hüküm vermez. |
| Depo | `StoreGauge` |
| Yer | `RoomGauge` |
| Üst kaynak çubuğu | `ResourceHud` |
| Etki | `StatusChip` |
| Zaman | `Timer`, `TimerPlate`, `TimerRow` |
| İş kuyruğu | `QueueSlot`, `SlotRing`, `FreeSlot` |
| Seçilen sayı | `CountBadge` |
| Sınıf karşılaşması | `MultiplierBadge` |
| Savaş sınıfı | `Emblem` |
| Seviye, kilit, durum | `LevelBadge`, `LockBadge`, `Dot` |
| Sıralı liste satırı | `ListRow` |

**Yüzeyler**

| İş | Parça |
| --- | --- |
| Metal plaka, cam yuva, kesik köşeli plaka | `Plate`, `Well`, `CutPlate` |
| Bölüm adı | `SectionTag` |
| Sheet | Davranış için v2 `Sheet` (sürükleme ve kademe), görünüm `SheetFrame`'den gelir |
| Pencere | `Dialog` |
| Risk satırı ve toast | `Banner` |
| Boş durum | `EmptyState` (orada olacak şeyin resmi ve onu getiren adım; adım başka bir ekrandaysa oraya götüren buton) |
| Yönlendirme | `CoachMark` |
| Galaksinin altındaki kart | `ContextCard`, katlanmış hâli `ContextStrip` |
| Nadiren okunan veya bir kez ayarlanan | `Fold` |
| Silah akordiyonu | `StrikeFold` |

**Açıklamak:** Paragraf yerine `InfoPeek` kullanılır. Bir uyarı, ilgili olduğu şeyin üstünde sarı ikondur: `WarnPress` (basınca sözü kutuda açılır, altındakiler kaymaz; `BattleResult` satırları). Satır olguyu söyler, "?" kuralı yerinde açar. Uzun kural metni `InfoPeek` ya da `Fold` arkasına gider.

**Listeler**

| İş | Parça |
| --- | --- |
| Dışarıdaki şeylerin sayısı ve listesi | `Tally`, `DropPanel`, `DropGroup`, `PickRow` |
| Haberler | `NewsList`, `NewsRow` (yazılı düğme `foot` ile yazının altına, yuvarlak düğme `tool` ile satırın sonuna) |
| Menü karoları | `TileGrid`, `MenuTile` |
| Laboratuvar gibi resim duvarı | `PortraitTile`: aileye göre zemin (`ships`, `defence`, `economy`, dal renkleri), seviye sol üstte, fiyat altta (yetmezse kırmızı), kilitliyken gri resim ve üstünde açan şey, çalışırken süre bandı. Kilitliyken de basılınca bilgisini açar |
| Gemi kartı (Ordu, Laboratuvar gemileri) | `ShipCard`: parlak resim yuvası (seviye, ×adet, `?` anahtarı, surların üstünden uçma rozeti), ad, rol satırı (`roleOf`, aile rengi), en çok üç rakam, tek alt satır (fiyat+hangar yeri, kilit, süre ya da not). Fiyat en çok üç kaynaktır (`prices`), her biri kendi eksiğinde kırmızı; hangar yeriyle birlikte 2×2 dizilir ve yer hep son hücrededir (owner, 2026-12-27). Durumlar `ready`/`short`/`full`/`locked`; `full` "şu an olmaz" demektir (hangar dolu, laboratuvar meşgul): resim ve yazılar söner; sebep sayfada zaten yazıyorsa karta çizilmez, `wait` ile sesli okunur. Bina seviyesi kilidi her zaman `locked`'tır, iş sürerken de (owner, 2027-01-01); kart tek düğme, `?` ayrı düğmedir. Yuvalı kartların yanındaki kilitli kart `lock` alır: üstte soluk fiyat, altta yuvaların satırında kilit; satır büyümez |
| Atölye parçası (üret, yükselt) | `PartCard`: parça kendi renginde (`tint`), yıldızla seviye, ne yaptığı ve sonraki seviyenin değeri; altta fiiliyle fiyat (`Üret` / `Yükselt`). Seviye 0 = elde yok: kilitli gemi gibi koyu siluet ve yazıyla söylenir (owner, 2026-12-27) |
| Parça takılan gemi | `FitCard`: gemi, adedi, altında yuva şeridi; kartın tamamı takma penceresini açar |
| Parça takma penceresi | `Dialog` içinde `FitStage` (gemi, parçaların yükselttiği değerler, yuvalar) ve parça başına bir `PartRow`: tek düğmesi Tak, Değiştir ya da Çıkar, resmi (`info`) parça bilgisini açar; pencere açık kalır, değerin arttığı görülür. Ordu'da boş ya da dolu her yuva bu pencereyi açar |
| Yuva şeridi | `PartSlots`: `md` gemi kartının altında, `lg` atölyede kenardan kenara; `sm` savaşta küçük yuva. Tek boş yuva ne yapacağını yazıyla söyler |
| Savaşın gidişi (saat altı) | `ForceBalance`: ortadan iki yana büyüyen ince çubuk, solda filonun, sağda savunmanın kalan gücü (başlangıcına oranla); çeyreğin altında koyu tona geçer; rakam yok, `aria-label` söyler |

**Kimlik ve ödül**

| İş | Parça |
| --- | --- |
| Onur rozeti | `HonorBadge` |
| Klan amblemi ve seviyesi | `ClanEmblem`, `ClanLevelBadge` |
| Ödül | `RewardPod`. Ödül açılan bir şeydir. |
| Bir sayfanın sunduğu şey (günün görevi, izlenecek reklam, başka bir odanın kapısı) | `BayCard`: mağazanın plakası; `look` çeliği aydınlatan renk, `size` üçte bir / yarım / tam satır, `tone` `take` (alınacak), `watch` (reklam), `taken` (bitti). Kartın tamamı tek düğmedir; yapılacak bir şey yoksa `onPress` verilmez |
| Bir hedefin sıralı ödülleri | `RewardTrack`: bütün basamaklar tek yolda, yol ilerleme kadar dolu; kazanılan basamağın kendisi alma düğmesidir |
| Bir sıralamanın ilk üçü | `Podium`: boyalı kürsü (`kit/podium.webp`), ortada altın, solda gümüş, sağda bronz. Basamakta gezegen, ad, sonuç ve yerin ödülü durur; boş basamak ödülüyle görünür kalır. `press` verilirse basamağın tamamı tek düğmedir |
| Bir yerin kazandırdığı Elmas | `GemPrize` (0 ise hiç çizilmez) |

**Görsel:** 40 px ve üstündeki boyalı ikon `ArtIcon`'dur. 40 px altındaki işaret `Glyph`'tir; boyalı ikon küçükte çamura döner.

## 5. Yerleşim kuralları

Kaynaklar: owner incelemesi 2026-11-16 (`docs/ui-sadelestirme-plani-2026-11-16.md`), aşama 4.0.1 ve owner'ın "hep kompakt" kararı (2026-09-04).

- **Kompakt:** büyük yazı ve büyük düğme yoktur. Gerekli bilgi kısa ve net verilir; tasarım kendini anlatır.
- **Başlık:** sheet başlığı en fazla 48 px'tir (ikon 32, tek satır başlık, bir satır üst yazı, kapat/geri 40 px).
- **Kartlar:** kart içinde kart yoktur. Resimli kartta resmin %70–80'i görünür.
- **Tekrar yok:** aynı bilgi bir ekranda iki kez gösterilmez.
- **Metin bütçesi:** ekran başına kelime ortancası ≤ 55, uzun blok ≤ 1. Bilineni yazma; kural "?"in arkasında durur (`docs/ux-writing.md`).
- **Ekran boyutu:** önce 350 px telefona göre tasarlanır. Masaüstünde genişlik sınırlanır, gerekirse sütun eklenir; raster görsel büyütülmez.

## 6. Ses ve dokunuş

- Kit parçaları kendi sesini ve titreşimini taşır: `Toggle` tıklar, `Lever` her çentikte ses verir, `GameHold` kendi taahhüt sesini çalar.
- Kendi sesi olan kontrol `OWN_SOUND` işaretini taşır ve genel tık sesi onda çalmaz. Üstüne ikinci bir ses eklenmez.
- Kitte olmayan özel bir kontrolde ses (`lib/sound`, `playSound`) ve titreşim (`lib/haptics`, `haptic`) birlikte kullanılır (`apps/web/CLAUDE.md` §6).

## 7. Kite yeni şey eklerken

- **Ad çakışması:** yeni bir `gk-*` sınıfından önce adı ara: `grep -rnE "\.gk-<ad>([^a-zA-Z_-]|$)" apps/web/src --include='*.css'`. Yüzey önekli ad kullan (`gk-ship…`, `gk-arena…`). `game-ui.css` büyüktür; sonra gelen kural hiçbir test kırılmadan sessizce kazanır.
- **Parçayla gelenler:** `index.ts` dışa açımı, galeri görünümü ve `test/game-ui/` altında test.
- **Testlerin koruduğu kurallar:**
  - `tokens.test.ts`: ham renk yalnız `tokens.css`'te, tek yazı ailesi, lacivert panel, panel 160 ms, kenar 11 px.
  - `type-scale.test.ts`: her yazı boyutu ölçekten gelir; satır içi boyut yoktur.
  - `kit-sounds.test.tsx` ve `own-sound.test.tsx`: parça sesleri.
  - `no-glow-sprite.test.ts`: yumuşak parlama yasağı.
- **Görsel doğrulama:** 350 px'te `node tools/visual.mjs` ve galeri.

## 8. İlgili belgeler

- `docs/ui-v2/gozlemevi.md`: görsel dil, renklerin anlamı, her ekranın altı kuralı. Kit bu dili çizer. Belgedeki bileşen şartnamesi kitten önce yazıldı; aynı parça için kitteki hâl geçerlidir (Gözlemevi'nin kendi notu: "ekranlar kite geçince bu madde değişir").
- `docs/ui-standart-karar-paketleri-2026-11-12.md`: standartların gerekçesi. Sayılar 2026-11-17'de ×0,9 küçüldü; güncel değerler `tokens.css`'tedir.
- `docs/ui-ux-iyilestirme-plani-2026-11-11.md` aşama 4: ekranların kite geçişi. 4.0.1 tablosundaki yazı ölçeği ve kenar değerleri eskidir.
- `docs/ui-kit-varlik-secimi-2026-11-12.md`: ikon, glif, rütbe ve VFX hangi kaynaktan gelir.
- `docs/ui-sadelestirme-plani-2026-11-16.md`: owner incelemesi ve sadeleştirme.
- `docs/ui-envanter-2026-11-13.md`: ekran envanteri.
- `docs/ux-writing.md`: metin kuralları.
- Karar görselleri `out/ui-kit` ve `out/ui-envanter` altındadır (ana checkout, git dışı).
