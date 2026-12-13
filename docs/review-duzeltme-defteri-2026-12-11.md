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
- [ ] Kalan Faz C (teknik/UX): T-15 beyaz zemin; V-02 gölge; V-03 DPR; T-08/V-09 React `Warm` uyarısı; V-12 `setTimeout` cleanup; T-12 TR metinler; T-18 savaş `%`; T-13 depo dolu mesajı; T-09 dron; T-17 masaüstü zoom; T-03 / T-04 / T-06 / T-10 / T-11 / T-19 / T-07 / T-14 yerleşim/UI; V-07 / V-08 / V-10 / V-11 performans; kırmızı web testleri.
- [ ] Yarım kalan 4 savaş maddesi (uncommitted WIP: ganimet ikonları `LootChunks`/`lootCargo`, `fieldHeight` geçiş yüksekliği, `TEAM_MARK` açıklığı + 4. madde owner'a sorulacak).
- Owner'a sorulacaklar: 4. savaş maddesi (ve uncommitted WIP onayı), T-02 (3D bina çalışma/durma animasyonu), T-05 (SPORE/engeller), V-06 (`base-kit.glb` bölme/ön yükleme), V-14 (ölü kod silme). (Not: V-15 `.merge_file_MNQqUb` zaten temizlenmiş.)

## Notlar

- Worktree'de commit'lenmemiş ~220 dosya var; benim olmayan hunk'lara dokunma, stage yalnız adlandırılmış yollar.
- Merge denemesi: dirty dosyalarla çakışma yok.
- A2: yerel `astera_v2_play` ve `astera_v2_view`'e prod'un 0276'sı elle uygulandı (iki kolon + journal satırı). `drizzle-kit generate` şema farkı yok diyor; prod şeklindeki DB'de 6 adım temiz uygulanıyor.
- A3: `BASE_PACE` (baseRuleset.ts) + `prospectorSpeed/ReturnSpeed/probeSpeed(…, rulesetVersion)`. Web'deki `PROSPECTOR.speed` kullanımları v1 ekranları (tersane kartı, wiki, haulAtHome): sabitler yine canlı değer, dokunulmadı. v2'de `craftSpeed` sunucudan gelir.
- Commit'lenmemiş dosyalara dokunan değişiklikler HEAD sürümüne ayrıca uygulanıp `update-index` ile stage edildi (handlers.ts, intel.ts, v2-tech.test.ts, base2d-miner-probe-speed.test.ts).
- Bilinen kırmızı: rules `economy-adjustment` (1 test, önceden de kırmızı).
- Owner 2026-12-11: worktree'deki commit'lenmemiş işin hepsi commit edildi (61ac5a3c sanat, 2846114b kod). `assets/source/` (ham modeller 1,3 GB), `docs/coc-study/`, `docs/astera-v2-game-design-brief.md` bilerek dışarıda.
- HEAD'de de kırmızı olan web testleri (Faz C'de bakılacak): attack-band, public-sight-ui, wiki-publication, game-ui/tokens (AssetLab), v2/tokens (game-ui.css). Bilinenler: v2base-camera, v2base-ship-names, type-scale. `economy-adjustment` artık yeşil (G8'den kırmızıymış).
- B3 notu: savaş kilidi `loadLocked(expectedPlayerId)` içinde (v2 dünyası). Yörüngede 12-03 kuralı korundu: inşaat serbest, yalnız yerleşim (taşıma) donuk. Ödeme = `lootLost` (savunanın gerçek kaybı).
- B5 notu: düzeltme istemcide (OTA ile eski kabuklara da gider): `VESSEL_NOT_FOUND` = gemisiz.
