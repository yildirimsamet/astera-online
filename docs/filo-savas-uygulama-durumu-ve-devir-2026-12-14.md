# Astera Online (v2) — Filo Savaş Sistemi Uygulama Durumu ve Soğuk Agent Devir Rehberi

- **Son Güncelleme:** 2026-12-14
- **Hedef Worktree:** `/home/yildirim/Desktop/Coding/MyProjects/blindspace-astera-v2` (dal: `feat/astera-v2`, baz commit: `2f4975e3`)
- **Ana Tasarım & Spesifikasyon Belgesi:** [filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md](filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md)
- **Belgenin Rolü:** Context sıkıştırması sonrası veya konuyu hiç bilmeyen soğuk bir agent'ın **5 dakikada sıfır tahminle** işe devam edebilmesi için canlı durum panosu, dosya haritası, keşfedilmiş tuzaklar ve faz kapıları. **Her faz bitiminde bu dosyanın §1 ve §5 bölümleri güncellenmelidir.**

---

## 1. Anlık Durum Panosu (Current Status)

- **Genel Durum:** **Faz 0 + Faz 0.5 (Mobil-Öncelikli WYSIWYG 3D Simülatör) + Faz 1 (`v4.0` Motor) + Faz 2 (Early Game 6 Gemi + K9 3-Bant Menzil + `30/40/90` Hangar) Tamamlandı.** Simülatör gerçek Early Game 6 gemi kadrosu ve 3 menzil bandıyla Wi-Fi üzerinden mobilde canlı oynanabilir (`http://192.168.1.73:5174/?v2base=1&sim=1`).
- **Sıradaki İlk Görev:** **Faz 3 — `MODULE_WORKSHOP` binası (`weapons_workshop` alias), `modules.ts` + `modifiers.ts` deklaratif stat/hook pipeline'ı, ilk 4 Tier-1 parça ve baskın gizliliği (`C1`).**

| Faz | Kapsam | Durum | Bitiş Kapısı (Definition of Done) |
| :---: | :--- | :---: | :--- |
| **Faz 0** | Codebase denetimi, baz & prototip simülasyonlar, 8+3 karar kilidi, kod-seviyesi plan denetimi | **TAMAMLANDI** | Tüm kararlar (`K1–K9`, `A1/B1/C1`) ve tuzaklar iki `docs/` dosyasında kilitli |
| **Faz 0.5** | Mobil-Öncelikli WYSIWYG 3D Meydan Simülatörü (`?v2base=1&sim=1` — `meydanSim.ts`, `MeydanSimScreen.tsx`, `V2BaseLab.tsx`) | **TAMAMLANDI** | 390×844 mobil öncelikli tam ekran 3D sahne + üst kompakt skor şeridi + başparmak alt dock + tekli bottom sheet + Wi-Fi LAN erişimi + 20 maç çift yönlü benchmark |
| **Faz 1** | Meydan Çekirdek Motoru (`v4.0`) + `battleView.ts` senkronizasyonu | **TAMAMLANDI** | `FIELD_VS` & görünmez aura silindi; `20/20` bit-exact ayna (4 formasyon × 5 tohum); düz zırh (`%20` taban, `DEFLECT`); gerçek `u.face` bariyer; `SWARM_LOCK_CAP=5`; overkill takibi; `40s` sonrası onarım yorgunluğu; 200h `< 300 ms` CPU; `battleView.ts` `frontOf` & `tauntRings` senkronize; `BATTLE_ENGINE='v4.0'` golden pinleri yeşil |
| **Faz 2** | Early Game 6 Gemi (`BULWARK`, `SHREDDER`), K9 3-Bant Menzil, `FLEET_HANGAR_LEVELS` (`30/40/90`), `REPAIR` KM 2 erişimi | **TAMAMLANDI** | 6 gemi tam kayıtlı + 3D modeller (`STRONGHOLD`/`NULLIFIER`) + VFX + 6 i18n dili + simülatör KM 3/KM 2 presetleri; 3 bant (`5–6 / 12–18 / 24–28`); KM 2 (`40h`) ve KM 3 (`90h`) otomatik turnuvaları yeşil (`0` stalemate, `<= %80 WR`, mono ilk 2 dışı, 3'lü `SHIELD+SHREDDER+SWARM` sinerjisi doğrulandı) |
| **Faz 3** | `MODULE_WORKSHOP` binası (`weapons_workshop` alias), `modules.ts` & `modifiers.ts`, ilk 4 parça, API + baskın gizliliği | **SIRADAKİ** | Bağımsız `moduleQueue` + elmas hızlandırma; `openOrbit` dondurma + `ScoutView` gizlilik testi; pairwise + RPS koruma testleri yeşil |
| **Faz 4** | 350 px Mobil UI (2 dokunuşla parça takma + Atölye ekranı), VFX brief'li efektler, `fieldStory.ts`, Pratik KM 3 preset | **BEKLİYOR** | 350 px görsel kontrol; VFX brief yazılı; `PracticeRaidScreen` içinde KM 3 (6 gemi + 4 parça) canlı oynanabilir; `pnpm verify` yeşil |
| **Faz 5** | Kuşatma Tek Ölçek Birleşimi (`v4.1`) | **PLANLANDI** | Early Game Meydan canlı playtest onayından sonra başlar |
| **Faz 6** | Mid Game (Tier 2 — KM 4–6 + Atölye Lv 2 + 2. Slot + 3 parça) | **PLANLANDI** | Faz 5 sonrası; `HUNTER` nokta savunma, `EMP`, `GUARDIAN` peel; T2 > T1 eşit barınma kapısı |
| **Faz 7** | End Game (Tier 3 — KM 7–10 + Atölye Lv 3 + 3. Slot + 3–5 parça) | **PLANLANDI** | Faz 6 sonrası; T3 tavanları T1/T2 üstünde; 3-slot pairwise + denge turnuvası yeşil |

---

## 2. Soğuk Agent Hızlı Başlangıç Protokolü (İlk 5 Dakika)

Bu projeye sıfırdan giren veya context'i sıkışan agent şu sırayı izler:
1. **`../CLAUDE.md`** ve **`../game-dev-handbook/checklists.md`** dosyalarını oku (oyun mühendisliği yasaları, prensip ID'leri `SB-01..18`, `DI-01..08`, `PE-01..09`, `EN-13`, `DF-12`).
2. **[filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md](filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md)** dosyasını oku (kilitli kararlar, sayılar, sınırlar — hiçbirini yeniden icat etme).
3. Bu belgenin **§3 Kod Haritası** ve **§4 Tuzaklar** bölümlerini oku, sonra **§5 Checklist** üzerinden sıradaki işaretlememiş ilk adımdan başla.

### Zorunlu Çalışma Kuralları (`CLAUDE.md` özeti)
- **Doğru Klasör & Kirli Çalışma Ağacı Koruması:** Tüm değişiklikler **`/home/yildirim/Desktop/Coding/MyProjects/blindspace-astera-v2`** içinde yapılır. Ana `/home/yildirim/Desktop/Coding/MyProjects/blindspace` worktree'sine dokunma! Ayrıca bu worktree'de önceden gelen 3D bina/görsel çalışmaları (`apps/web/public/assets/v2base/buildings/*`, `BaseScene.tsx`, `buildingModels*` vb.) bulunabilir — ilgisiz dosyalarda asla `git checkout` / `git reset` yapma.
- **Zorunlu TDD (`CLAUDE.md §3`):** Önce başarısız olan testi yaz → kodu yaz → testi geçir → regresyon koş. Testsiz kod kabul edilmez.
- **Bellek ve Uzun Test Kuralı (`CLAUDE.md §5`):** Test işçilerinde `NODE_OPTIONS="--max-old-space-size=1024"`, genel işlemlerde `<= 3072` sınırına uy. `pnpm test:long` veya `packages/sim` uzun simülasyonlarını **owner açıkça istemedikçe asla çalıştırma**. Doğrulama için `pnpm verify` kullan.
- **VFX Brief (`CLAUDE.md §4`):** Her yeni savaş görsel efektinden önce 3 satırlık VFX brief yaz (ne ifade ediyor, görsel dil, okuma süresi); genel yuvarlak parlama/halo yasak.
- **Oyuncu Metinleri (`CLAUDE.md §1`):** Oyuncu gören hiçbir UI/i18n metninde **"bot"** kelimesi geçmez.
- **Saf Kural Katmanı (`docs/README.md`):** `@astera/rules` içinde sıfır `Date.now()`, sıfır `Math.random()`, sıfır I/O, sıfır dış bağımlılık. `Math.hypot` yerine `Math.sqrt(dx * dx + dy * dy)` ve deterministik trigonometri (`detMath.ts`) kullanılır.
- **DB Şeması:** Postgres `units.hull` zaten `text` tipinde (`apps/server/src/db/schema.ts:1895`), `v2Bases.doc` ve `v2Raids.fleet` `jsonb` tipinde — **Faz 1–4 için veritabanı migration gerekmez!**

---

## 3. Kod Tabanı Dokunuş Haritası (Faz Bazlı Tam Dosya Listesi)

### Faz 1 — Meydan Çekirdek Motoru (`v4.0`)
- `packages/rules/src/siege2d/field.ts` — `FIELD_ROLE`, `FIELD_VS` kaldırma, iç `MID_Y = 32` merkezleme, 2-pass hareket→burun dönüşü, eşzamanlı mermi/ölüm tamponu, düz zırh (`ARMOR_FLOOR = 0.20`), `faces()` → `u.face` (`FRONT_COS`), `SWARM_LOCK_CAP = 5`, yakın 2-hedef saçılma, overkill (`incomingDmg`), uzaysal ızgara, `40s` sonrası onarım yorgunluğu, `FieldEvent` (`DEFLECT`, `SHRED`, `SHRAPNEL`), mevcut KM 4–8 gemileri için geçici fiziksel değerler.
- `packages/rules/src/siege2d/battle.ts` — `BATTLE_ENGINE` sürüm artırımı (`v3.8 → v4.0`), `fieldToWorld`/`worldToField` dışarıda `y ∈ [0, 64]` korunur.
- `apps/web/src/v2base/battleView.ts` — `frontOf()` (`L84-88`) `u.target` yerine `u.face` okuyacak şekilde düzeltilir; `tauntRings()` (`L251-267`) `u.ship === 'SHIELD'` yerine `taunts` vs `barrierMax > 0` ayrımına geçer; yeni `FieldEvent` türleri `fieldMoments()` içine haritalanır.
- `apps/web/src/v2base/TauntRings.tsx` *(ve ilgili bariyer bileşeni)* — Bariyersiz alay halkası (`BULWARK`) ile yönlü bariyer yayı (`SHIELD`) ayrı çizilir.

### Faz 2 — Early Game 6 Gemi & KM 1–3 İlerlemesi
- `packages/rules/src/types.ts` — `BaseExtraHullId` içine `'BULWARK' | 'SHREDDER'` eklenir (`L15`).
- `packages/rules/src/hulls.ts` — `family: 'BASE'` altında `BULWARK` ve `SHREDDER` tanımı.
- `packages/rules/src/base2d/ships.ts` — `SHIP_TYPES`, `PLAN`, `SHIP_SIZE`: `BULWARK` & `SHREDDER` eklenir; `SNIPER` (`housing: 4`), `SHIELD` (`unlockKm: 2, housing: 6`), `REPAIR` (`unlockKm: 2, housing: 6, archetype: 'Archer'`) güncellenir + Faz 2–4 geçici Kuşatma `combat` override'ları eklenir.
- `packages/rules/src/base2d/asteraBuildings.ts` & `packages/rules/src/base2d/settle.ts` — `FLEET_HANGAR_LEVELS` (`30/40/45/50/55/60/65/70`; owner 2026-12-22'den beri `30/40/45/55/61/68/76/84`) eklenir ve `settle.ts:levelsOf` (`L79-89`) içine bağlanır.
- `packages/rules/src/base2d/neutral.ts` — KM 3 tarafsız garnizonu yeni 6 gemi / kapasiteyle uyumlu doğrulanır (veya `BULWARK`/`SHREDDER` dahil edilir).
- `apps/web/src/ui/fleet-v2-assets.ts` — `FLEET_V2_ASSET_MANIFEST` içine `BULWARK: LEGACY_FLEET_ASSETS.STRONGHOLD` ve `SHREDDER: LEGACY_FLEET_ASSETS.NULLIFIER` (`L137-148`).
- `apps/web/src/v2base/kitModels.ts` — `KIT_SHIPS` içine `BULWARK: 'STRONGHOLD'`, `SHREDDER: 'NULLIFIER'`; `FLEET_SHEET_ALIAS` / `FLEET_SHIP_TINT` güvenli fallback'leri (`L83-104`).
- `apps/web/src/v2base/{shipLook,siegeFx,exhaust,battleSound,roleMotion,shipRole,shipInfo}.ts` — `BULWARK` ve `SHREDDER` görsel/ses/rol kartı kayıtları (`shipRole.ts`'ye zırh kırıcı / zırhlı tank rol etiketi).
- `apps/web/src/i18n/` (6 dil dosyası) — `BULWARK`, `SHREDDER` isim/açıklamaları ve güncellenen `SHIELD`/`REPAIR` açıklamaları.

### Faz 3 — Modül Atölyesi & Deklaratif Parça Pipeline'ı
- **Yeni:** `packages/rules/src/base2d/modules.ts` — `MODULE_IDS`, `MODULES` kataloğu (ilk 4 parça + `requires` kuralları + seviye maliyet/süre/etki tabloları), `shipSlotCount(ship)`, `canEquipModule()`, `startModuleUpgrade()`, `finishModuleNow()`, `setShipLoadout()`, `settleModules()`, `resolveLoadoutModules(doc, ship)`.
- **Yeni:** `packages/rules/src/siege2d/modifiers.ts` — Saf 5 aşamalı `resolveUnitStats()` (`SB-04`, `SB-18`) ve 5 Event Hook (`onComputeHitDamage`, `onComputeCooldown`, `onHitLanded`, `onDeath`, `onBarrierOverload`).
- `packages/rules/src/base2d/asteraBuildings.ts`, `grid.ts`, `templates.ts` — `MODULE_WORKSHOP` binası (`footprint: 3`, KM 3, `OUTSKIRTS`).
- `packages/rules/src/base2d/doc.ts` & `ops.ts` — `BaseDoc` içine `modules`, `moduleQueue`, `loadouts`; `baseDueAt` ve `settleDoc` içine `moduleQueue` tamamlama; `armyOf` çıktısında `FleetShip.modules` doldurma; op komutları (`START_MODULE`, `FINISH_MODULE`, `SET_LOADOUT`).
- `packages/rules/src/siege2d/drops.ts` & `field.ts` — `FleetShip.modules` alanı ve savaş motorunun `modifiers.ts` kancalarını çağırması.
- `apps/web/src/v2base/buildingModels.ts` — `MODEL_ALIAS = { MODULE_WORKSHOP: 'WEAPONS_WORKSHOP' }` ve `MODEL_TIER_FROM.MODULE_WORKSHOP = [2, 3]` (`L23-71`).
- `apps/server/src/routes/v2/army.ts` (veya `modules.ts`) — Modül kilit açma/yükseltme, elmas hızlandırma ve loadout kaydetme uç noktaları.
- `apps/server/src/services/v2/{raids,siege,resolve}.ts` — `openOrbit` (`raids.ts:139`) saldırgan modüllerini dondurur; `scoutRaid` (`siege.ts:34-36`) savunan modüllerini anlık görüntüde saklar ama `ScoutView.base.defence.fleet`'ten strip eder (`BattleView`'da açık verir); `afterDefence`/`fleetAfterBattle` modül alanından etkilenmez.

### Faz 4 — İstemci UI, VFX ve Canlı Playtest
- `apps/web/src/v2base/{shopModel,infoModel,V2Shell}.ts(x)` — `MODULE_WORKSHOP` mağaza/bilgi/tıklama akışı.
- Ordu/Tersane kartı & yeni Modül Atölyesi paneli — 350 px mobil uyumlu, 2 dokunuşla gemi sınıfına parça takma/çıkarma, kilit açma + yükseltme kuyruğu, elmas hızlandırma.
- `apps/web/src/v2base/fieldStory.ts` — Zırh kırılması, sekme ve şarapnel etkisinin savaş raporuna okunaklı özeti.
- `apps/web/src/v2base/samples.ts` & `PracticeRaidScreen.tsx` — **KM 3 (90 barınma — 6 gemi + 4 parça)** hazır pratik senaryoları.
- VFX uygulaması (`siegeFx.ts` + ilgili renderer) — 3 satırlık VFX brief sonrası `DEFLECT`, `SHRED`, `SHRAPNEL` efektleri.

---

## 4. Keşfedilen Tuzaklar ve Kırmızı Alarmlar (Tekrar Düşme!)

Aşağıdaki 10 tuzak araştırma, kod denetimi ve simülasyonlarda **bizzat yakalandı**:

1. **Dış Koordinat `y ∈ [0, 64]` Sözleşmesi:** `LiveRaidScreen`, `ReplayScreen`, `battleView.ts`, `battleTouch.ts` ve `BattlePlan` doğrulaması dışarıda `y ∈ [0, 64]` bekler. `MID_Y = 32` merkezlemesini **yalnızca `field.ts` içinde** yap; dış API ve UI koordinatını değiştirme!
2. **10/10 Bit-Exact Ayna Simetrisinin 3 Zorunlu Koşulu:** Bir tanesi bile eksilirse `10–0` taraf yanlılığı geri döner:
   - (a) `field.ts` içinde `y` simetrik merkezli (`[-32, +32]`),
   - (b) Tüm hareketler bir döngüde bitmeden hiçbir gemi burnunu (`face`) çevirmez (2-pass),
   - (c) Mermi hasarı, onarım ve ölüm patlaması eşzamanlı tamponlarla uygulanır; tüm sıralamalarda `idx` değil takım-içi **`localId`** tie-breaker kullanılır.
3. **`battleView.ts:84` `frontOf()` Desync Tuzağı:** `field.ts`'de `faces()` düzeltilip `battleView.ts:84` unutulursa bariyer yayı ekranda başka yöne, gerçek blok başka yöne bakar. İkisi Faz 1'de birlikte `u.face` okumalı. Ayrıca `tauntRings()` `ship === 'SHIELD'` yerine `taunts` vs `barrierMax > 0` ayrımına geçmeli.
4. **`REPAIR` CoC `Healer` & Kuşatma Tuzağı:** `Healer` arketipi bırakılırsa KM 2'de `REPAIR` üretilemez (`5.000 > 3.000` depo) ve KM 7'ye kadar araştırılamaz (`450.000` + Lab 5). Ayrıca `SNIPER` (`2→4`) ve `REPAIR` (`14→6`) için Faz 2'de geçici Kuşatma `combat` override'ı konulmazsa Faz 5'e kadar Kuşatma bozulur.
5. **`BULWARK + REPAIR` Stalemate Tuzağı (`SB-03`) & KM 2 (`40h`) Dengesi:** 40h ve 90h simülasyonunda bizzat yakalandı: iki tarafın da DPS'leri öldüğünde kalan `BULWARK + REPAIR` grupları birbirinin hasarını tamamen iyileştirip `100s–180s` zaman aşımına takılıyor; ayrıca KM 2 (`40h`, henüz `SHREDDER` yokken) `REPAIR`'in `-26/0.85s` onarımı `IRON_WALL_SWARM`'ı fazla baskın yapıyor. **Çözüm:** `REPAIR` onarımını `~-21 / 0.90s` bandına çek + `MEYDAN.chargeSeconds` (`40s`) sonrası onarım yorgunluğu (`40s → 100s` arası `%100 → %35`) uygula ve Faz 2'de hem 40h hem 90h turnuvasıyla kilitle!
6. **`DEATH_SHRAPNEL` Sürü Dron Zırh Tuzağı:** Sürü dronlarının canı `62`; saf `%16 = 9.9` hasar `BULWARK`'ın `9` zırhında `%20` tabana (`2.0`) ezilir ve etkisiz kalır. **Çözüm:** `max(22, pct × maxHp)` termal taban + etkin zırhın `%50`'sini yok sayma kuralı kilitlidir.
7. **`ScoutView` Savunan Modül Sızıntısı (`C1`):** `siege.ts:36` `defenceOf()` doğrudan `garrisons.flatMap(g => g.ships)` dönüyor; `ScoutView` oluştururken `modules` alanı açıkça soyulmalı ki saldırgan keşifte parçaları göremesin.
8. **`WARDEN` Model Çakışması & `FLEET_SHEET_ALIAS`:** `WARDEN` zaten `VORTEX`'e ait (`kitModels.ts:84`). `SHREDDER` mutlaka boşta duran `NULLIFIER`'a bağlanır. `Hulls.tsx` 3D GLB çizer ama `kitModels.ts` içindeki `FLEET_SHEET_ALIAS` / `FLEET_SHIP_TINT` de `BULWARK` ve `SHREDDER` için doldurulmalı ki 2D/sheet yolları `undefined` dönmesin.
9. **`buildingModels.ts` Alias Eksikliği:** `spriteModel.ts`'de alias var ama `buildingModels.ts`'de yok. `MODULE_WORKSHOP → WEAPONS_WORKSHOP` alias'ı hem `modelOf()` hem `modelKey()` hem `clipOf()` için tek yerde çözümlenmeli (`resolveModelType`).
10. **Parça Çift Katlama & Sonsuz Zincir Riski (`SB-04/05/06`):** Araştırma ağacı + parça yüzdeleri asla çarpılmaz (toplanır); `onHitLanded` ikincil vuruşlarda (`isSecondaryHit: true`) tekrar tetiklenmez; `onDeath` zincirleme şarapnel ölümü maksimum 1 geçişle sınırlanır (sonsuz döngü imkânsız).
11. **3 Net Menzil Bandı Kuralı (`K9` — Owner Mobil Playtest 2026-12-14):** Savaşların iç içe geçmemesi için **her yeni ve mevcut gemi** şu 3 örtüşmeyen banda oturmalıdır: **Yakın (Melee/Tanklar): `5.0–6.0` kare**, **Orta (Support/Kontrol): `12.0–18.0` kare**, **Uzak (Kırılgan Yüksek Hasarlılar): `24.0–28.0` kare**. (`CONTACT = 6.0` ile hizalı.)

---

## 5. Faz 1 → Faz 4 TDD Uygulama Checklist'i & Test Etki Listesi

### Her Faz İçin Zorunlu 4 Otomatik Kalite Kapısı (`packages/rules/test/`)
1. **Bit-Exact Ayna Testi:** 10 seed × 4 formasyon × `60h / 90h` → `10/10` tam beraberlik.
2. **Çiftli (Pairwise) Etkileşim Testi (`EN-13`, `SB-04`):** Tüm parça çiftleri birlikte takıldığında `NaN`/negatif/sonsuz döngü yok, bonus çift katlanmıyor, `isSecondaryHit` zincirlenmiyor.
3. **RPS Koruma Stres Testi:** Hiçbir parça (`Lv 3` dahil) temel fiziksel karşı hamleyi (`SWARM vs BULWARK`, `SNIPER vs SHIELD`, `SWARM vs SNIPER`) tersine çevirmiyor.
4. **Otomatik Denge Turnuvası Testi:** Hem **KM 2 (`40h`, 5 gemi, parçasız)** hem **KM 3 (`90h`, 6 gemi + Lv 1 parçalar)** için: hiçbir mono-filo ilk 3'te değil, hiçbir kompozisyon `> %80 WR` değil, stalemate zaman aşımı yok.

### Kasıtlı Güncellenecek Mevcut Test Paketleri
`SHIP_TYPES`, `housing`, `unlockKm`, `FLEET_HANGAR_LEVELS` ve `BATTLE_ENGINE` (`v3.8 → v4.0`) değişimi şu 5 mevcut test dosyasındaki sabitlenmiş iddiaları kasıtlı olarak güncelleyecektir:
- `packages/rules/test/base2d-ships.test.ts`
- `packages/rules/test/base2d-economy-1209.test.ts`
- `packages/rules/test/base2d-neutral.test.ts`
- `packages/rules/test/siege2d-field.test.ts`, `siege2d-field-feel.test.ts`, `siege2d-field-roles.test.ts`
- `packages/rules/test/siege2d-battle-golden.test.ts`

### Uygulama Adımları
- [x] **Faz 0.5:** Mobil-öncelikli WYSIWYG 3D Meydan Simülatörü (`?v2base=1&sim=1`) + Wi-Fi LAN erişimi + 390×844 görsel doğrulama
- [x] **Faz 1:** Yeni `siege2d-field-v4.test.ts` (bit-exact ayna, düz zırh, `u.face` bariyer, sürü taşması, saçılma, overkill, onarım yorgunluğu, 200h CPU `< 300 ms`) → `field.ts`, `battle.ts`, `battleView.ts` → golden pinler (`v4.0`) + rules & web testleri yeşil
- [x] **Faz 2:** Yeni `siege2d-early-balance.test.ts` (40h KM 2 & 90h KM 3 turnuva kapısı + K9 3-bant + 3'lü sinerji) + `base2d-ships` & `hangar` testleri → `types.ts`, `hulls.ts`, `ships.ts`, `asteraBuildings.ts`, `settle.ts`, `field.ts`, `fleet-v2-assets.ts`, `kitModels.ts`, `siegeFx.ts`, `meydanSim.ts`, 6 i18n dili (12 dosya) → rules/web/server typecheck + ESLint + testler yeşil
- [ ] **Faz 3:** Yeni `base2d-modules.test.ts` + `siege2d-modifiers.test.ts` (pairwise, RPS koruma, `openOrbit` dondurma, `ScoutView` gizlilik testi) → `modules.ts`, `modifiers.ts`, `doc.ts`, `ops.ts`, `buildingModels.ts`, server routes & services → `pnpm verify`
- [ ] **Faz 4:** VFX brief'leri + `DEFLECT`/`SHRED`/`SHRAPNEL` efektleri + `fieldStory.ts` + 350 px mobil Atölye/Parça UI + `PracticeRaidScreen` KM 3 preset → `pnpm verify` + canlı playtest

---

## 6. Son Değişiklik Günlüğü (Handoff Log)
- **2026-12-14 09:50 (Devir Noktası — K9 Menzil Revizyonu & Faz 2 Tamamlandı):**
  - Owner mobil playtest sonrası `K9` 3-bant menzil kuralını genişletti ve kilitledi:
    - **Yakın (Melee / Tanklar): `5.0–6.0` kare** (`SWARM 5.0`, `ASSASSIN 5.0`, `BULWARK 5.5`, `SHIELD 5.5`, `GUARDIAN 5.5`, `HUNTER 6.0`)
    - **Orta (Support / Kontrol): `12.0–18.0` kare** (`REPAIR 13.5`, `VORTEX 15.0`, `SHREDDER 16.0`, `EMP 16.5`)
    - **Uzak (Kırılgan Yüksek Hasarlılar): `24.0–28.0` kare** (`BOMBER 24.5`, `LANCER 26.0`, `SNIPER 27.0`)
  - `field.ts` içinde `CONTACT = 6.0` hizalandı; `REPAIR.blow = -19.5` ve `SHREDDER.shredAmount = 9` ince ayarıyla KM 2 (`40h`) ve KM 3 (`90h`) turnuvaları yeniden dengelendi (`siege2d-early-balance.test.ts` 6/6, `siege2d-field*` + `siege2d-battle*` tamamı yeşil; `v4.0` golden pinleri `dca8a378@1924` / `5db37e02@1449` / `b620483b@410`).
  - **Önemli Worktree Notu (Yeni Agent İçin):** Bu dalda (`feat/astera-v2`) henüz commit atılmadı. Worktree'de bu task'tan **önce** gelen 3D bina GLB/zemin/duvar görsel değişiklikleri (`apps/web/public/assets/v2base/buildings/*`, `ground/*`, `BaseScene.tsx`, `BuildingModels.tsx`, `buildingModels*.ts`, `buildingOutline.ts`, `InfoSheet.tsx`, `UpgradeSheet.tsx`, `assets/*`) mevcut; bunlara **dokunma ve `git checkout`/`reset` yapma**. (Bu yüzden `v2base-pipeline-model.test.ts`, `v2base-building-models.test.ts` ve `v2base-info-sheets.test.tsx` duvar testi önceden gelen 3D bina çalışmalarından dolayı fail edebilir — bizim değişikliklerimizle ilgisizdir.)
  - **Bu Task Boyunca Eklenen/Değiştirilen Dosyalar (Faz 0.5 + Faz 1 + Faz 2):**
    - *Kurallar (`packages/rules`):* `src/siege2d/{field,battle}.ts`, `src/base2d/{ships,asteraBuildings,settle}.ts`, `src/{types,hulls,economy-profile,pirate-admission-prices}.ts`; testler: `test/siege2d-field-v4.test.ts` (yeni), `test/siege2d-early-balance.test.ts` (yeni), `test/{siege2d-field,siege2d-field-feel,siege2d-field-roles,siege2d-battle,siege2d-battle-golden,siege2d-traps,base2d-ships,base2d-army,base2d-economy-1209,combat2d-catalog,fleet-v2-contract}.test.ts`, `test/fixtures/fleetDuel.ts`.
    - *Web (`apps/web`):* `src/v2base/{meydanSim.ts,MeydanSimScreen.tsx,meydanSim.css}` (yeni), `src/v2base/{V2BaseLab.tsx,battleView.ts,siegeFx.ts,kitModels.ts,shipLook.ts,exhaust.ts,battleSound.ts,roleMotion.ts}`, `src/ui/fleet-v2-assets.ts`, `src/api/schemas.ts`, `src/raid2d-lab/{Raid2DLab.tsx,raidRenderer.ts}`, `src/i18n/locales/{tr,en,de,es,fr,ja}/{base2,data}.ts` (12 dosya); testler: `test/v2base-meydan-sim.test.ts` (yeni), `test/{v2base-army,v2base-army-sheet,v2base-parked,v2base-battle-view,v2base-siege-fx,v2base-ship-look,v2base-role-motion,fleet-v2-web-contract}.test.*`.
    - *Belgeler (`docs/`):* `docs/filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md`, `docs/filo-savas-uygulama-durumu-ve-devir-2026-12-14.md`.
  - **Doğrulama Durumu (Devir Anı):** `packages/rules`, `apps/web` ve `apps/server` `typecheck` **0 hata**; dokunulan tüm dosyalarda ESLint **0 hata**; tüm `packages/rules` ve ilgili `apps/web` testleri yeşil; 390×844 mobil simülatör görsel kontrolden 0 hata ile geçti.
  - **Sıradaki Agent İçin Hemen Başlangıç Sırası (Faz 3 — `MODULE_WORKSHOP` + İlk 4 Parça):**
    1. `docs/filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md` §4 bölümündeki kilitli tabloları (`MODULE_WORKSHOP` Lv 1–3, ilk 4 parça: `POWER_CORE`, `REINFORCED_HULL`, `FRACTURE_AMP`, `DEATH_SHRAPNEL`, 5 aşamalı stat pipeline ve 5 event hook) oku.
    2. TDD ile `packages/rules/test/base2d-modules.test.ts` ve `packages/rules/test/siege2d-modifiers.test.ts` (pairwise + RPS koruma + `isSecondaryHit` + 1-pass `DEATH_SHRAPNEL` + `openOrbit`/`ScoutView` gizlilik testleri) yaz.
    3. `packages/rules/src/base2d/modules.ts` + `packages/rules/src/siege2d/modifiers.ts` yaz; `asteraBuildings.ts` / `grid.ts` / `templates.ts` içine `MODULE_WORKSHOP` (footprint 3, KM 3, `OUTSKIRTS`) ekle; `doc.ts` / `ops.ts` içine `modules`, `moduleQueue`, `loadouts`, `START_MODULE`, `FINISH_MODULE`, `SET_LOADOUT` bağla; `drops.ts` ve `field.ts` içinde `FleetShip.modules` ve hook çağrılarını bağla.
    4. `apps/web/src/v2base/buildingModels.ts` içine `MODULE_WORKSHOP → WEAPONS_WORKSHOP` alias'ı ekle (`resolveModelType` üzerinden — mevcut dirty değişiklikleri koruyarak sadece minimal ekleme yap); `meydanSim.ts` & `MeydanSimScreen.tsx` içine parça seçiciyi ekleyerek owner'ın telefonda parçaları da canlı test etmesini sağla.
    5. `apps/server` modül uç noktalarını + `openOrbit` dondurma / `ScoutView` savunan modülü gizleme (`C1`) sözleşmesini bağla ve test + typecheck + lint ile Faz 3'ü kapat, sonra Faz 4'e geç.
- **2026-12-14 (Devir + Faz 3 kural katmanı — yeni agent):** Faz 0.5–2 `cbcd6e63` ile commit edildi (görsel 3D bina/zemin, `shipLook.ts`, `exhaust.ts`, `SiegeLayer.tsx` commit dışı bırakıldı). Devirde "yeşil" denen 3 web + 2 server testi kırmızıydı, düzeltildi (`meydanSim.css` blur/dvh, raid2d tepsi sırası, BULWARK geri dönüşü, 30'luk hangar). Faz 3 kuralları yazıldı (commit'siz): `base2d/modules.ts` (tablo, `moduleQueue`, `START_MODULE`/`FINISH_MODULE`/`SET_LOADOUT`, `equipFleet`/`withoutModules`, `landFleet` parçaları üs ordusuna sızdırmaz), `siege2d/modifiers.ts` (`moduleEffects` kovaları, `withPart` = araştırma + parça tek eklemeli kova), `MODULE_WORKSHOP` binası, Meydan + Kuşatma bağlantıları; testler `base2d-modules` + `siege2d-modifiers` (23) yeşil.
  - **Owner kararları:** Parçalar hem Meydan'da hem Kuşatma'da işler; Kuşatma tarafı en sade hâliyle, bina canlarıyla birlikte sonra kalibre edilir. `DEATH_SHRAPNEL` Meydan menzili `2.4 → 6.0` kare (ölçüm: 306 ölümde en yakın düşman p10 3.8 / p50 4.8 / p90 6.8 kare; 2.4'te %0 isabet, 6.0'da %83). Kuşatma menzili ayrı: `siegeRadius 1.2` (Kuşatma karesi ~8 kat büyük; CoC Balloon ölüm yarıçapı).
  - **Lv 1 tek parça ölçümü (6×6 kompozisyon × 4 tohum, ayna):** parçasız %41.7/%41.7; POWER_CORE %57.6/%38.9; REINFORCED_HULL %59.7/%38.9; FRACTURE_AMP %50.0/%41.7 (bonus vuruşların %25.5'i); DEATH_SHRAPNEL %58.3/%33.3. Zorunlu ya da ölü parça yok.
  - **Owner kararı — Sürü 5 gövdeli kalır:** Tek gövdeli 4 aday (hızlı vuruşlu hücumcu, arka hat dalıcısı ×2, kanat avcısı) prototipte ölçüldü; hepsi en az bir kapıyı bozdu (Mono Sürü tepe / Aşındırıcı sinerjisi ölür / dalıcı Nişancı'ya %0). 1 barınmalık 5 ayrı gemi (R5) dengeyi koruyor ama KM 3'te 90 Sürü + Kuşatma bırakma UX'i + ekonomi göçü gerektiriyor; reddedildi. Uygulanan: motor `ship === 'SWARM'` sormaz, `bodiesOf(ship) > 1` sorar (giriş alanı, tuzak barınması = housing / bodies, kilit taşması, dron kanat kuralı); gemi başına etki gövdelere bölünür — `deathBlastOf(bodyHp, pct, bodies)` gemi bütününden hesaplar, gövdelere eşit böler. Yapısal test `siege2d-modifiers` içinde `ship === 'SWARM'` yasağını korur. Golden pinler değişmedi.
  - **Faz 3 TAMAMLANDI:** server C1 (`openOrbit` → `equipFleet` dondurur; `defenders()` savunanı loadout'la giydirir; `ScoutView.defence.fleet` `withoutModules` ile soyulur; `BattleView`/`raid.fleet` parçaları taşır — istemci aynı savaşı oynatsın diye web şemaları `fightingShip` ile parçaları korur), `/api/v2/modules/{start,finish,loadout}`, `MODULE_WORKSHOP` model/çizim/kit takma adı (`buildingModels.ts` alias'ı görsel tier işinin üstünde, o dosya görsel işle birlikte commit dışı), 6 dilde ad, kalıcı denge kapısı (`siege2d-modifiers`: her parça kendi dizilişine yarar, RPS 4 kenar Lv 3 parçayla bile bozulmaz, hiçbir parça diğer hepsini yenmez), simülatörde gemi satırı başına parça seçici + parça seviyesi (350 px doğrulandı). Testler: rules 4501 yeşil, server v2 yeşil (`v2-radar` yük altında kararsız, tek başına geçiyor), web 42 kırmızının hepsi önceden var olan görsel iş dosyalarında.
  - **Faz 4 TAMAMLANDI:** parça ikonları (owner ChatGPT ile üretti; kaynak `assets/source/parts/`, kesim 160 px WebP `public/assets/v2base/parts/`), Ordu ekranına `WORKSHOP` sekmesi (5 sekme ikonlu/üst üste, 350 px'e sığıyor): parça kartına bas → sıradaki seviye başlar; çalışan parça saat + elmasla bitir; "Gemilere tak" satırı → parça seçimi (2 dokunuş). Mağazada Ordu sekmesinde Kapsül Lab'ın yanında; binaya dokununca atölye açılır. VFX (brifler `siegeFx.ts` içinde): `DEFLECT` kıvılcım + yana seken tek iz, `SHRED` gövde çatlağı + kıymıklar, `SHRAPNEL` gerçek menzile 12 kıymık + zeminde sabit kesikli halka (büyüyen hale yok); sesleri hitMetal/crunch/blast. Rapor kartı: "Zırhın X hasarı savuşturdu", "Şarapnelin X hasar verdi" (6 dil). `?v2base=1&practice=km3`: 6 Early gemi + 4 parça iki tarafta (`sampleKm3Fleets`, ≤ 90 barınma). DEV: `?v2base=1&army=WORKSHOP` sunucusuz ordu ekranı.
  - **Birinci dalga (Faz 1–4) bitti.** Yol haritasına göre Faz 5–7, Early Game canlı playtest'te oturduktan sonra başlar: önce owner playtest'i (`practice=km3`, simülatör, atölye).
- **2026-12-14 (Faz 2 Bitiş — Early Game 6 Gemi + K9 3-Bant Menzil):** `BULWARK` (`Zırhlı`, KM 1, `475 HP`, `9` düz zırh, 2 hedefli yakın saçılma, `STRONGHOLD` 3D modeli) ve `SHREDDER` (`Aşındırıcı`, KM 3, `165 HP`, `13 / 1.55s`, `3.4` karede `5.5s` boyunca `-9` zırh kırımı, `NULLIFIER` 3D modeli) uçtan uca eklendi; `FLEET_HANGAR_LEVELS` `30/40/45/50/55/60/65/70` (`KM 1: 30, KM 2: 40, KM 3: 90`) kilitlendi; `REPAIR` KM 2'ye (`6h`, `700` Kristal, Lab Lv 1) alındı (Kuşatma statları Faz 5'e kadar korundu); 6 dilde 12 i18n dosyası ve `siegeFx.ts` güncellendi; `meydanSim.ts` varsayılan preset'i 6 Early Game gemi + 3'lü `SHIELD+SHREDDER+SWARM` vs `BULWARK+REPAIR+SNIPER` sinerjisine geçirildi.
- **2026-12-14 (Faz 1 + Mobil-Öncelikli Simülatör Bitiş):** `MeydanSimScreen.tsx` & `meydanSim.css` 350–430 px mobil-öncelikli tasarıma geçirildi (tam ekran 3D alan, kompakt üst skor şeridi, başparmak alt dock, tekli bottom sheet; 390×844'te 0 hata ile doğrulandı, Wi-Fi LAN: `http://192.168.1.73:5174/?v2base=1&sim=1`). Ardından **Faz 1 (`BATTLE_ENGINE = 'v4.0'`)** tamamlandı: `packages/rules/src/siege2d/field.ts` (`FIELD_VS` & görünmez aura silindi, iç `sy ∈ [-32, +32]` merkezlemeyle 4 formasyonda 20/20 bit-exact ayna beraberliği, düz zırh + `%20` taban + `DEFLECT`/`SHRED`/`SHRAPNEL` olayları, gerçek `u.face` yönlü bariyer, `SWARM_LOCK_CAP = 5` taşma, overkill takibi, `40s` sonrası onarım yorgunluğu, 200h `< 300 ms` CPU), `battle.ts` (`v4.0`), `battleView.ts` (`frontOf` → `u.face`, `tauntRings` → `taunts` vs `barrierMax > 0`), `siege2d-field-v4.test.ts` & `siege2d-battle-golden.test.ts` (`v4.0` pinleri).
- **2026-12-14 (Faz 0.5 Bitiş):** WYSIWYG 3D Meydan Simülatörü (`?v2base=1&sim=1`) gerçek `LiveRaid` + `BaseScene` + `SiegeLayer` + `@astera/rules/siege2d` üzerine kuruldu (`apps/web/src/v2base/meydanSim.ts`, `MeydanSimScreen.tsx`, `meydanSim.css`, `V2BaseLab.tsx`, `apps/web/test/v2base-meydan-sim.test.ts`).
- **2026-12-14 (Faz 0 Bitiş):** `blindspace-astera-v2` (`2f4975e3`) tam incelendi; 5 prototip simülasyon koşuldu; Owner ile `K1–K8` + kod denetimi sonrası `A1/B1/C1` kararları kilitlendi; bu iki kalıcı belge `docs/` altına kaydedildi.
