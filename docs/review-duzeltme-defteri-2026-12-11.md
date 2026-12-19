# Review düzeltme defteri (2026-12-11)

Kaynak raporlar: `out/review-2026-12-11/1-frontend-tasarim.md`, `2-frontend-veri-state.md`, `3-backend-logic.md`, `4-backend-etki.md` (gitignore'da, yalnız bu makinede).

Bu defter uzun işin hafızasıdır: her adımda önce bunu oku, karar ve bulguyu anında buraya yaz.

## Owner kararları (2026-12-11)

- Görsel kontrolleri owner yapar. Ben testleri eksiksiz yazarım (happy path + edge case).
- Basit, bariz kararları ben veririm; gerçek ürün kararlarında durup sorarım.
- **G8 hızları yalnız v2 için.** Kazıcı ×3, yüklü dönüş tam hız, sonda %10 yavaş v1'e sızmaz.
- **Sonda Bataryası v2'de çalışır.** `probe_defence` v2 worker'ında işlenir.
- **Savunan oyuncu ve savaş:**
  - Yörünge (orbit) aşamasında savunan bina kurabilir, taşıyabilir: normal oynar.
  - Yörünge dışındaki saldırı aşamalarında (kuşatma, savaş …) savunan **hiçbir şey yapamaz**:
    - yeni inşaat ya da yükseltme başlatamaz;
    - bina taşıyamaz;
    - galaksiden kaynak harcayamaz.
  - O anda süren bir inşaat savaşa denk gelip biterse biter; durdurulmaz.
  - Saldıran, savaşı başlattığı anda **gördüğü üs sürümüyle** savaşır (düzen ve ganimet o andaki hâli).

## Sıra ve durum

### Faz A: canlıyı koruyanlar
- [x] A1 (19fb2300). `origin/master` (`9f0ab501`, 4 commit) branch'e merge. Çakışma yalnız `drizzle/meta` (0276 iki tarafta da var).
- [x] A2 (19fb2300, 60438305). K-01: v2 migration'ları prod'un `0276_abandon_reclaim_monument_capsules`'ından sonraya: 0277–0282, `when` > prod'un son `when`'i. Test: journal sırası = numara sırası ve `when` artan. Yerel DB'ler (`astera_v2_play`, `astera_v2_view`) elle uzlaştırılır.
- [x] A3 (d063f11b). Y-02: G8 hızları v2 kapısının arkasına; v1 sabitleri eski değerine; gevşetilen testler geri sıkı.
- [x] A4 (8ac81546). O-01: compose'a `ASTERA_ENGINE_MODE`.

### Faz B: v2'de v1 kapısı ve worker
- [x] B1 (1430a74c). B-02 / Y-03 / B-01: v2 modunda v1 ekonomi ve giriş yazma route'ları kapalı (planet upgrade/build/research…, tersane, servers join, starter). v2 istemcisinin kullandığı v1 route'ları (galaksi, görev, sonda …) açık kalır: önce envanter.
- [x] B2 (98a04e02). B-05 / Y-04: `/health` v2'de yalnız `V2_EVENT_KINDS`'e bakar; `probe_defence` v2 listesinde ve çalışıyor.
- [x] B3 (acb3519b). B-03 + owner kuralı: savaş kilidi. Detay yukarıda.
- [x] B4 (6db93bb5). B-04: `openOrbit` ledger çifte yazımı.
- [x] B5 (9e92d368). Y-05: eski Android kabuğu + v2 claim → `/api/starter/vessel` 404.
- [x] B6 (283d134f). D-02: savaş simülatöründen v2 gemileri filtrelendi (`SideEditor` + `scenarioSchema`).

### Faz C: frontend
- [x] T-01 (73aaf77d, b39f7cbb). Bilgi ve yükseltme sahnesinde 3D modeller; duvarlar resmini koruyor.
- [x] V-01 (1f03f559). `PLACE` ve `MOVE` wire gövdelerinde `turned`.
- [x] V-04 / V-05 (912c0779). `raid` ve v2 `build_complete` dar base okumalarına eşlendi.
- [x] T-16 (bf15aa9e). `TauntRings.tsx` vertex shader `USE_INSTANCING_COLOR` / `USE_INSTANCING` koruması.
- [x] Yarım kalan 4 savaş maddesi (40822ff9, 5ab2dcde):
  1. Ganimet kargosu küçük kaynak ikonu olarak çiziliyor (`LootChunks`, `lootCargo`, `Rocket`).
  2. Sahadan kuşatmaya geçişte gemi yükseklik eşliği (`fieldHeight`, `SiegeLayer`).
  3. Daha açık takım işaretleri (`TEAM_MARK` `l ∈ [0.68, 0.74]`).
  4. Salıncak gibi yatış (banking) animasyonu tamamen kaldırıldı (`hullModel.ts`, `Hulls.tsx`, `v2base-hulls.test.ts`). **2026-12-17:** Owner hafif yatışı geri istedi. Sallanmayı önleyen biçimde geri geldi: yumuşatma, ölü bölge, yatış hızı sınırı. Ayrıntı `savas-okunabilirlik-plani-2026-12-17.md` §9.
- [x] T-15 (40fc61ba). **Kritik beyaz zemin / kaybolan gölge**: `Warm` içindeki `advance(0)` saat geri sarımının `BASE_GRADE.value`'yu negatife itip ACESFilmic'te beyaz patlamasına yol açması 4 katmanda düzeltildi (`cameraView.ts`, `CameraRig.tsx`, `BaseScene.tsx`, `Ground.tsx`).
- [x] V-02 / V-03 / T-08 / V-09 / V-12 (8b907b2a). Gölge güncellemesi 8 Hz'e indirildi; `BaseScene` render quality DPR tavanına bağlandı; `useProgress` mikro-görevle ertelendi (`useLoadingActive`); `useCleared` / `useRaised` unmount timer temizliği eklendi.
- [x] V-06 / V-07 / V-11 (66a45cf5). `FX_FRAME` / `FX_DRONE` / `OB_DEBRIS` 51,5 KB `fx-kit.glb`'ye ayrıldı (`base-kit.glb` 3,81 MB tembel fallback kaldı); sınır kayaları `MeshStandardMaterial` + `castShadow = false` yapıldı; tam örtülü galaksi `frameloop="never"` ile durduruldu.
- [x] T-12 / T-18 / T-13 (0ca6129a). TR süre birimleri ve `Lab` yerelleştirildi (`ArmySheet`, `TreeScreen`); savaş yüzdesi `formatPercent` ile yerelleştirildi (`battle.tsx`); depo doluyken `ResourceSheet` doğru neden (`base2.site.storageFull`) gösteriyor.
- [x] T-09 / T-17 / T-03 / T-04 / T-06 (2b312cc9). İnşaat dronu ayak izi dışına ve çatı üstüne alındı; masaüstü açılış zoom'u sınırlandı (`terrain.ts`); mağaza gövdesi sabit min-yükseklik aldı; mağaza kartında saatlik üretim (`/h`/`/sa`), kalp HP ikonu ve kompakt radar menzili; seçili binada yinelenen çatı iş etiketi gizlendi.
- [x] T-10 / T-11 / T-19 / T-07 / T-14 (f832ccda). Araştırma ağacı 350 px telefonda tüm genişliği kesmeden açılıyor (`treeCamera.ts`); kilit rozetlerine kilit simgesi + kaynak dal adı eklendi (`TreeScreen.tsx`); seçili bina ad etiketi ekran kenarına kıstırılıyor (`nameTag.ts`, `NameTagMark.tsx`); 1. seviye küçük kapasite çubukları görünür taban + artış dilimi gösteriyor (`game-ui/info.tsx`); `BrandQuiz` TR kaynak adları büyük harfle eşitlendi ve `quietTitle` kit kapatma düğmesi kırmızı kit görseline bağlandı.
- [x] Bilinen kırmızı web testleri + typecheck (55dfcf73). 8 testin tamamı yeşil (`FocusPanel` v2 `!baseGame` koruması geri geldi, `wiki/catalog.ts` v2 gemilerini filtreleyerek `Muhafız` çakışmasını çözdü, `game-ui.css` ve `AssetLab.tsx` ham renkler token'lara taşındı, `v2base-camera` ve `v2base-ship-names` kurulumları ve `attack-band` regex'i güncellendi). `tools/typecheck-parts.mjs` `testParts: 4` ile `@astera/web typecheck` 3 GiB sınırında 0 hatayla geçti.
- [ ] Ertelenenler (owner kararları 2026-12-13):
  - **T-02** (3D bina çalışma/durma görsel durumu): modeller değişeceği için bekliyor.
  - **T-05** (SPORE ve engel modelleri): bekliyor.
  - **V-14** (ölü kod silme): şuanlık duruyor. (Not: V-15 `.merge_file_MNQqUb` zaten temizlenmişti.)
- [ ] İsteğe bağlı düşük öncelikli performans iyileştirmeleri:
  - **V-08**: `V2Shell` 1 sn saat yenilemesinin alt bileşenlere daraltılması (`BuildingModels` bağımlılıksız `useLayoutEffect` kısmı V-02'de düzeltildi).
  - **V-10**: `v2Schemas` / `en/base2.ts` entry paketinden tembel ayrılması (~55 KB gzip).

## Notlar

- Worktree'de commit'lenmemiş ~220 dosya var; benim olmayan hunk'lara dokunma, stage yalnız adlandırılmış yollar.
- Merge denemesi: dirty dosyalarla çakışma yok.
- A2: yerel `astera_v2_play` ve `astera_v2_view`'e prod'un 0276'sı elle uygulandı (iki kolon + journal satırı). `drizzle-kit generate` şema farkı yok diyor; prod şeklindeki DB'de 6 adım temiz uygulanıyor.
- A3: `BASE_PACE` (baseRuleset.ts) + `prospectorSpeed/ReturnSpeed/probeSpeed(…, rulesetVersion)`. Web'deki `PROSPECTOR.speed` kullanımları v1 ekranları (tersane kartı, wiki, haulAtHome): sabitler yine canlı değer, dokunulmadı. v2'de `craftSpeed` sunucudan gelir.
- Commit'lenmemiş dosyalara dokunan değişiklikler HEAD sürümüne ayrıca uygulanıp `update-index` ile stage edildi (handlers.ts, intel.ts, v2-tech.test.ts, base2d-miner-probe-speed.test.ts).
- Bilinen kırmızı: rules `economy-adjustment` (1 test, önceden de kırmızı).
- Owner 2026-12-11: worktree'deki commit'lenmemiş işin hepsi commit edildi (61ac5a3c sanat, 2846114b kod). `assets/source/` (ham modeller 1,3 GB), `docs/coc-study/`, `docs/astera-v2-game-design-brief.md` bilerek dışarıda.
- HEAD'de kırmızı olan web testlerinin tamamı (attack-band, public-sight-ui, wiki-publication, game-ui/tokens, v2/tokens, v2base-camera, v2base-ship-names, chat-type-scale) `55dfcf73` ile yeşile döndü (127/127 PASS). `economy-adjustment` de yeşil.
- B3 notu: savaş kilidi `loadLocked(expectedPlayerId)` içinde (v2 dünyası). Yörüngede 12-03 kuralı korundu: inşaat serbest, yalnız yerleşim (taşıma) donuk. Ödeme = `lootLost` (savunanın gerçek kaybı).
- B5 notu: düzeltme istemcide (OTA ile eski kabuklara da gider): `VESSEL_NOT_FOUND` = gemisiz.
- CR 2026-12-14 (diğer ajanın b39f7cbb..ddeac82f işi): d29106cd yatış sallanmasını geri getirmişti → fb349f0e geri aldı. 810c5d54 public-sight pin testini kırmızı bırakmıştı → 4da4de9f. v2-mining testi var olmayan `/api/session` ile varlık damgalıyordu → c93cb414. İzotop şeridi saatle hiç dönmüyordu (küçük galakside sezonların %54'ünde zengin kaya yok) → fd07c43d (`rotateByHour`, yalnız base nesli). Açık: ddeac82f, commit'lenmemiş `ships.ts`'teki BULWARK/SHREDDER'a dayanıyor; HEAD tek başına typecheck'ten geçmiyor. `type-scale` (`.gk.wiki-room` px) master'dan beri kırmızı, 55dfcf73 "hepsi yeşil" demişti.
