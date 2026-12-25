# Astera Online (v2) — Filo Savaş Sistemi, Parça Mimarisi ve İlerleme Yol Haritası

- **Tarih:** 2026-12-14
- **Hedef Kod Tabanı:** `blindspace-astera-v2` (`feat/astera-v2`)
- **Eşlik Eden Canlı Durum & Devir Belgesi:** [filo-savas-uygulama-durumu-ve-devir-2026-12-14.md](filo-savas-uygulama-durumu-ve-devir-2026-12-14.md)
- **Belgenin Rolü:** Bu dosya **"NE yapıyoruz, NEDEN böyle karar verdik, KİLİTLİ spesifikasyon nedir ve İLERİDE ne planlıyoruz?"** sorularının tek yetkili kaynağıdır. Uygulama durumu, kod haritası, keşfedilen tuzaklar ve faz checklist'i için eşlik eden devir belgesine bak.

---

## 1. Amaç, Problem ve Değişmez İlkeler

### 1.1 Owner'ın Ana Hedefi
Astera Online'ın asıl derinlik katmanı **filo vs filo (Meydan)** savaşıdır. Oyuncular sadece "açtığı en güçlü gemiden en fazla sayıda basma" (mono-spam) döngüsüne düşmemeli; farklı gemileri ve takılabilir parçaları birleştirerek **"Bu iki gemi ve şu üçüncü gemi birlikte inanılmaz iyi çalışıyor"** diyeceği özgün kompozisyonlar keşfedebilmelidir.

### 1.2 Mevcut `v3.8` Sisteminde Kanıtlanmış 7 Yapısal Arıza (Baz Denetim Bulguları)
`packages/rules/src/siege2d/field.ts` (`v3.8`) üzerinde yapılan kod ve simülasyon denetimi şunları kanıtladı:
1. **Erken Oyunda Rol Yokluğu:** KM 1–4 arasında `0` Support ve en fazla `1` Tank var; KM 1'de yalnızca `SWARM`, KM 2'de `SWARM + SNIPER`.
2. **Tek Kompozisyon Baskınlığı (Silver Bullet):** KM 3'te `SHIELD + SNIPER` `%100 WR` (`SWARM` `%0 WR`), KM 4'te `SHIELD + BOMBER` `%100 WR`, 100 barınmada `ASSASSIN_DIVE` `%93.8 WR`. Tek başına `MONO_SNIPER` diğer 9 mono filonun 8'ini yeniyor (`%88.9 WR`).
3. **Görünmez Çarpanlar (`FIELD_VS` / `GUARDIAN_AURA`):** `HUNTER` hafiflere `×2`, `LANCER` ağırlara `×2`, `GUARDIAN` yakınına görünmez `-%35` hasar azaltması veriyor — oyuncu ekranda neden kazandığını/kaybettiğini okuyamıyor.
4. **10–0 Ayna Asimetrisi:** Aynı iki filo karşılaştığında `STANDARD/HOOK/FORTRESS` formasyonlarında `10/10` Savunan, `PINCER` formasyonunda `10/10` Saldıran kazanıyor (`y ∈ [0, 64]` IEEE-754 kayması, `idx` sırasına bağlı tie-break, hareket+dönüşün tek döngüde yapılması ve sıralı hasar çözümü nedeniyle).
5. **Bariyer Işınlanma Hatası:** `field.ts` içindeki `faces()` ve `battleView.ts` içindeki `frontOf()`, geminin gerçek burnu (`u.face`) yerine `u.target` yönüne bakıyor — `SHIELD` hedef değiştirince bariyeri anında 180° ışınlanıyor.
6. **Geç Oyun Ters Ölçeklenmesi:** 150 barınma Max Lab simülasyonunda KM 3–4 `SHIELD + BOMBER` (`maxLevel: 5`, `1.32×`), KM 5–8 karma `MAX_ENDGAME_MIX` (`maxLevel: 3`, `1.16×`) filosunu **`%100–0`** yeniyor!
7. **Performans & Overkill:** 200 barınma `Swarm vs Sniper` O(N²) çarpışma/hedefleme döngüleri nedeniyle tek maçta **2.012 ms CPU** yakıyor ve atışların **`%23.0`'ı** zaten ölmüş hedeflere boşa gidiyor.

### 1.3 Değişmez 7 Tasarım İlkesi (Kırmızı Çizgiler)
1. **Sıfır Gizli Çarpan:** `FIELD_VS` tamamen silinir. Tüm taş-kağıt-makas üstünlükleri fiziksel, ekranda görülebilir mekaniklerden doğar (düz zırh, gerçek burun yönlü bariyer, sürü taşması, yakın saçılma, menzil, nokta savunma).
2. **Her Aşamada 3 Rol × 2+ Farklı Mekanik:** Offensive, Defensive ve Support rollerinin her birinde Early, Mid ve End Game boyunca en az 2 mekanik olarak farklı gemi bulunur. Aynı roldeki gemiler birbirinin "+%10 güçlü kopyası" olamaz.
3. **Kademeli Evrim (Early → Mid → End):** Oyuncu ilerledikçe Early gemilerini sonsuza dek taşımaz; benzer ya da gelişmiş mekaniklere sahip daha güçlü Tier 2 (Mid) ve Tier 3 (End) gemilerine geçer.
4. **Önce Early Game Oturur, Üstüne İnşa Edilir:** 20 gemi + 30 parça aynı anda yapılmaz. Önce Early Game (KM 1–3, 6 gemi, 4 parça) simülasyonla ve canlı playtest'le taş gibi oturtulur; sonra Kuşatma birleştirilir, sonra Mid Game, en son End Game eklenir.
5. **Gemi Yeteneği = Fiil, Parça = Sıfat/Tetikleyici:** Görünmezlik, bariyer, alan patlayıcı, çekim kuyusu gibi ana savaş kimlikleri **yalnızca gemilere** aittir. Parçalar geminin kimliğini kopyalamaz; mevcut fiziği modifiye eder veya gemiler arası sinerji tetikleyicisi kurar (`FRACTURE_AMP` gibi).
6. **Sıfır RNG Parça Ekonomisi:** Parçalar kutu/drop şansına bağlanmaz. Temel parçalar açık başlar, diğerleri deterministik kaynak + süre ile açılır ve seviye atlatılır (`PE-01`, `PE-09`).
7. **Savaş Deterministik ve Simetriktir:** İstemci asla sonuç uydurmaz; her kural `@astera/rules` içinde saf fonksiyondur. Ayna maçlar `10/10` bit-exact beraberlikle bitmelidir.

---

## 2. Kilitlenmiş Tüm Owner Kararları (Geri Alınamaz Sözleşme)

Soğuk bir agent aşağıdaki kararları tekrar tartışmaya açmamalı; her birinin gerekçesi ve reddedilen alternatifi kaydedilmiştir:

| Kod | Konu | Kilitli Karar | Neden Seçildi / Ne Reddedildi |
| :---: | :--- | :--- | :--- |
| **K1** | Early Game 2. Support (`SUP-2`) | **Aşındırıcı / Zırh Kırıcı (`SHREDDER`)** *(Mid evrimi: `EMP`)* | Oyunun ana eğlencesi gemi mekanikleri ve taktik sinerji; oyuncu biraz kafa yormalı. Daha pasif `Overclock` (hız aurası) alternatifi reddedildi. |
| **K2** | Parça Takma & Kayıp Modeli | **Gemi Sınıfı Şablonu (Loadout Blueprint)** | Parça kalıcıdır, gemi ölünce silinmez; oyuncunun deneme cesaretini korur ve galaksi `units` tablosuna dokunmaz. "Gemiyle ölür" ve hibrit modeller reddedildi. |
| **K3** | Slot Yapısı | **Serbest Slotlar (`T1: 1`, `T2: 2`, `T3: 3`)** | Aynı parça aynı gemiye 2 kez takılamaz; yalnız anlamsız kombinasyonu engelleyen fiziksel ön-koşul etiketi (`requires`) var. Bug/OP patlamalarını önlemek için katı Modifier/Event-Hook Pipeline + otomatik pairwise/balance test kapısı zorunlu. |
| **K4** | Parça Edinme & Seviyeleme | **Sıfır RNG + Seviyelenebilir (`Lv 1 → Lv 3`)** | Korsanlar, anıtlar ve koloni edinme ilk aşamada kapalı kalacak. 2 temel parça açık başlar, kalanları deterministik kaynak+süre ile açılır ve yükseltilir. |
| **K5** | Early / Mid / End KM Bandı | **Early: KM 1–3**, **Mid: KM 4–6**, **End: KM 7–10** | Early Game 3 KM içinde tüm 3 rol × 2 gemi ve 1. parça slotunu eksiksiz açar. |
| **K6** | Meydan ↔ Kuşatma Sıralaması | **Önce Meydan (`v4.0`) + Early 6 Gemi + Modül Atölyesi**, hemen ardından **Faz 5: Kuşatma Tek Ölçek (`v4.1`)** | İki savaşı aynı anda değiştirmek denge sinyalini bulandırır. Önce Meydan eğlenceli ve dengeli hale getirilir; o zamana dek Kuşatma geçici `combat` override'larıyla sağlam tutulur. |
| **K7** | Parça Binası | **Yeni Ayrı Bina: Modül Atölyesi (`MODULE_WORKSHOP`)** | Kapalı duran `weapons_workshop.glb / _2.glb / _3.glb` 3D modelleri yeniden kullanılır (`WEAPONS_WORKSHOP` gizli kalır). KM 3'te açılır. |
| **K8** | Atölye Kuyruğu & MVP Parça Temposu | **Kısa/Orta Süreli Bağımsız Kuyruk**; **Atölye Lv 1'de toplam 4 parça (2 açık + 2 açılır)**, sonraki her Atölye seviyesinde +2–3 parça (MVP toplam 10–12 parça) | Laboratuvar kuyruğunu tıkamaz. İlk vuruş tamponu (`FIRST_HIT_BUFFER`) breakpoint hesabı nedeniyle (gemiler 7–12 vuruş alıyor) elendi. |
| **A1** | `FLEET_HANGAR` Kapasite Merdiveni | **Hangar Lv 1–8: `30 / 40 / 45 / 55 / 61 / 68 / 76 / 84`** (owner 2026-12-22; önce `… 45 / 50 / 55 / 60 / 65 / 70`) → KM 1: **`30`**, KM 2: **`40`**, KM 3 (2 hangar): **`90`** barınma | `COC_COUNTS_PER_KM` KM 3'te 2. hangarı açtığı için `30/50/75` matematiksel olarak imkânsızdı (`2×50=100`). A1 monoton artar ve CoC adet tablosunu bozmaz. |
| **B1** | Gemi Kimlikleri & 3D Modeller | Kanonik ID **`SHIELD`** (`CITADEL`) ve **`REPAIR`** (`GARBAGE_COLLECTOR`) korunur; yeni **`BULWARK` → `STRONGHOLD`**, yeni **`SHREDDER` → `NULLIFIER`** | `WARDEN` zaten `VORTEX`'e atanmıştı; `SHIELD` 20+ dosyada kanonik ID; `GARBAGE_COLLECTOR`'ın özel tamir kolu silüeti korunur. |
| **C1** | Baskın Parça Dondurma & Gizlilik | Saldırgan parçaları **`openOrbit`** anında dondurulur; savunan parçaları **`scoutRaid`** anında kilitlenir ama **`ScoutView`'da gizlenir** (yalnızca `commitRaid` sonrası `BattleView`'da görünür) | Uzaydaki filo yörüngede donanım değiştiremez; keşifte savunanın parçalarını görüp tek taraflı karşı parça takma istismarı önlenir. |
| **K9** | **3 Net Menzil Bandı (Owner Mobil Playtest 2026-12-14)** | **Yakın (Melee / Tanklar): `5.0–6.0` kare**, **Orta (Support / Kontrol): `12.0–18.0` kare**, **Uzak (Kırılgan Yüksek Hasarlılar): `24.0–28.0` kare** | Mobilde gemilerin iç içe geçmemesi ve 3 taktik hattın gözle okunması için owner tarafından kilitlendi. Bundan sonra eklenecek **tüm Mid/End Game gemileri** bu 3 banda göre konumlandırılacaktır. |

---

## 3. Early Game (Tier 1 — KM 1–3) Tam Spesifikasyon

### 3.1 KM 1–3 Açılış ve Kapasite Akışı

| KM | Hangar Adedi × Kapasite | Toplam Filo Barınması | Açılan Gemiler (`SHIPYARD` KM kapısı) | Açılan Sistemler |
| :---: | :---: | :---: | :--- | :--- |
| **KM 1** | `1 × 30` (Lv 1) | **30** | `SWARM` (OFF-1), `BULWARK` (DEF-1) | İlk "ön hat + saldırı" kompozisyonu |
| **KM 2** | `1 × 40` (Lv 2) | **40** | `SNIPER` (OFF-2), `SHIELD` (DEF-2), `REPAIR` (SUP-1) | 4'lü fiziksel RPS tam çalışır + `Demir Duvar` (`BULWARK + REPAIR`) sinerjisi |
| **KM 3** | `2 × 45` (Lv 3) | **90** | `SHREDDER` (SUP-2) | `MODULE_WORKSHOP` Lv 1 + **1. Parça Slotu** + 4 Tier-1 Parça + `Aşındıran Sürü` sinerjisi |

> `FLEET_HANGAR_LEVELS` (`asteraBuildings.ts` override, `settle.ts:levelsOf` üzerinden):
> Lv 1: `30` (KM 1), Lv 2: `40` (KM 2), Lv 3: `45` (KM 3 → 2×45 = 90), Lv 4: `50` (KM 4 → 2×50 = 100), Lv 5: `55` (KM 5 → 3×55 = 165), Lv 6: `60` (KM 6 → 3×60 = 180), Lv 7: `65` (KM 9 → 4×65 = 260), Lv 8: `70` (KM 10 → 4×70 = 280).

### 3.2 Early Game 6 Gemi Profili (Meydan `v4.0`, Lv 1 Başlangıç Değerleri)

Her gemi seviyesi Meydan'da `levelMult = 1 + 0.08 × (level - 1)` ile büyür. Düz zırh formülü: `etkinHasar = max(hamHasar × 0.20, hamHasar - max(0, zırh - kırılanZırh))`.

**Zırh da seviyeyle büyür (owner 2026-12-22, motor v4.3):** düz zırh ve `SHREDDER`'in zırh kırması aynı `levelMult` ile büyür ve tam sayıya yuvarlanır (`armourAt`, `shredAt`). `BULWARK` zırhı ve `SHREDDER` kırması seviye 1–5'te `9 / 10 / 10 / 11 / 12`. Böylece `Zırhlı > Sürü` ve `SHREDDER > Zırhlı` karşılıkları her seviyede aynı kalır.

| Kanonik ID | Rol | 3D Gövde (`KIT_SHIPS`) | Barınma | Gövde | Can | Düz Zırh | Ön Bariyer | Vuruş / Süre | Menzil (`near`) — Bant | Hız | Fiziksel Fiil & Görünür Zaaf |
| :--- | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **`SWARM`** | OFF | `DART` | 5 | 5 dron | `62×5` | `0` | — | `11 / 0.85s` | **`5.0`** (`0`) — *Yakın* | `4.4` | Zırhsız bariyeri eritir; tank başına maks `5` dron kilitlenir (`SWARM_LOCK_CAP`), fazlası yanlardan arka hatta taşar. **Zaaf:** Düz zırhtan `%20` tabana seker (`11 → 2.2`), yakın saçılmada erir. |
| **`SNIPER`** | OFF | `TALON` | 4 | 1 | `112` | `0` | — | `52 / 3.00s` | **`27.0`** (`13.5`) — *Uzak* | `2.0` | Gerçek uzun menzilden (`fly: 44`) ağır tek atışla düz zırhı deler (`52 - 9 = 43`), `ARMORED` öncelikli hedef seçer, arka hatta mesafe korur. **Zaaf:** Ön bariyere takılır, taşan sürü altında ezilir. |
| **`BULWARK`** | DEF | `STRONGHOLD` | 6 | 1 | `475` | **`9`** | — | `17×3 / 1.75s` | **`5.5`** (`0`) — *Yakın* | `1.95` | 360° yüksek düz zırh + `3.2` karede 3 hedefli yakın saçılma (`%85` yan hasar; owner 2026-12-15: tek tip Sürü KM 2'de %83 kazanıyordu) + alay (`TAUNT_RADIUS: 4.4`). `REPAIR` ile 4× Etkin Can. **Zaaf:** `SNIPER` ağır atışı ve `SHREDDER` zırh kırımı. |
| **`SHIELD`** | DEF | `CITADEL` | 6 | 1 | `330` | `1` | **`430`** *(0 zırh)* | `17 / 1.85s` | **`5.5`** (`0`) — *Yakın* | `2.1` | Gerçek burnu (`u.face`, `190°` yay, `turnRate: 1.3 rad/s`) yönünde enerji bariyeri; arkasındaki dostlara giden atışı keser. Kırılınca `3.8s` Aşırı Yük (`OVERLOAD`), sonra `%50` kalkar; `2.2s` vurulmazsa `38/s` dolar. **Zaaf:** `SWARM` hızlı eritir ve yan/arkadan vurur. |
| **`REPAIR`** | SUP | `GARBAGE_COLLECTOR` | 6 | 1 | `165` | `1` | — | **`-19.5 / 0.90s`** | **`13.5`** (`7.0`) — *Orta* | `2.3` | Orta hattan yalnızca **gövde canı** onarır (bariyer onarmaz!); `1.8` kare küçük alan. Savaş yorgunluğunda (`40s → 100s`) onarım etkinliği `%100 → %35` iner (`SB-03`). **Zaaf:** Kırılgan; `SNIPER`/sürü baskınında düşer. |
| **`SHREDDER`** | SUP | `NULLIFIER` | 6 | 1 | `165` | `1` | — | `13 / 1.55s` | **`16.0`** (`8.5`) — *Orta* | `2.3` | Orta hattan `3.4` kare alanda `5.5s` boyunca **`-9` düz zırh kırar** (`DI-08` yenilenebilir/azalan süre, üst üste binmez). `ARMORED` hedef seçer. **Zaaf:** Düşük ham hasar ve kırılgan gövde. |

*\*Kalibrasyon Sonucu (Faz 2 doğrulandı): `BULWARK` (`475 HP`, `9` zırh), `SNIPER` (`52 / 3.00s`, `range: 27.0`), `SHREDDER` (`13 / 1.55s`, `-9` zırh, `3.4` kare, `5.5s`, `range: 16.0`) ve `REPAIR` (`-19.5 / 0.90s`, `range: 13.5` + `40s` sonrası yorgunluk) ile hem **KM 2 (40 barınma)** hem **KM 3 (90 barınma)** otomatik turnuvaları `0` stalemate, `<= %80` tavan WR ve ilk 2'de 0 mono-filo ile geçmiştir (`siege2d-early-balance.test.ts`).*

### 3.3 Fiziksel 4'lü RPS ve 3 Ana Early Game Sinerjisi
- **Sürü > Nişancı & Kalkan:** Sürü bariyeri (`0` zırh) hızla eritir ve tank başına 5 dron taşma kuralıyla yanlardan arka hatta sızar.
- **Zırhlı > Sürü:** `9` düz zırh `SWARM`'ın `11` hasarını `2.2`'ye düşürür; 2 hedefli saçılma sürü dronlarını hızla temizler.
- **Nişancı > Zırhlı:** `56` tek atış `9` zırhı delip `47` vurur (`%84` verim).
- **Kalkan > Nişancı:** `430` ön bariyer Nişancı atışlarını yutar, arkasındaki müttefiklere giden ışınları keser.
- **3 Keşfedilebilir Kompozisyon Sinerjisi:**
  1. **Demir Duvar (`BULWARK + REPAIR + SNIPER`):** `REPAIR`'in onardığı her `21` can, `9` zırh sayesinde `SWARM`'a karşı `~90+` Etkin Can üretir.
  2. **Aşındıran Sürü (`SHIELD + SHREDDER + SWARM [+ FRACTURE_AMP]`):** `SHREDDER` zırhı `9 → 1` kırınca `SWARM`'ın vuruşu `2.2 → 10` (+450% fiziksel sıçrama!) olur; `FRACTURE_AMP` bunu bir üst seviyeye taşır.
  3. **Bariyerli Hat (`SHIELD + SNIPER [+ POWER_CORE]`):** `SHIELD` karşı `SNIPER` ve `SHREDDER` atışlarını keserek kendi `SNIPER` hattına güvenli ateş koridoru açar.

### 3.4 Early Game Ekonomi, Araştırma ve Geçici Kuşatma Tablosu (`ships.ts`)

`REPAIR`'i KM 5'ten KM 2'ye alırken CoC `Healer`'ın `5.000` Kristal / `450.000` Lab Lv 5 tuzağı aşılır; Faz 5'te Kuşatma birleşene kadar Kuşatma (`units.ts`) dengesi bozulmasın diye geçici `combat` override'ları eklenir:

> **Owner 2026-12-22:** her geminin hangar yeri tablodakinden **1 eksik**, üretim süresi temel sürenin **3 katı** (önce 1,5). Güncel sayılar: `packages/rules/src/base2d/ships.ts`. Bir Sürü artık **4 dron** (önce 5), dron başına 62 can ve **11,5** hasar (önce 11); tank başına kilit sınırı 5 dronda kaldı. Savaş motoru `v4.2.1`.
>
> **Owner 2026-12-25:** bir Sürü artık **3 dron** (önce 4), dron başına 78 can (önce 62), 0,75 saniyede bir atış (önce 0,85); hasar 11,5 aynı. Sürü önceki hâlinden güçlü olmayacak, bir tık zayıf olabilir. Savaş motoru `v4.5` (`docs/kalabalik-savas-plani-2026-12-25.md`).

| Gemi | `unlockKm` | `housing` | Üretim Bedeli (`Lv 1 → Lv 5`, `CRYSTAL`) | Temel Süre (`×1.5`) | `maxLevel` | Araştırma Arketipi | Faz 2–4 Geçici Kuşatma `combat` Override'ı |
| :--- | :---: | :---: | :--- | :---: | :---: | :--- | :--- |
| `SWARM` | 1 | 5 | `200 → 600` | `20s` (`30s`) | 5 | `Barbarian` *(Lab 1: 10k)* | Mevcut CoC `Barbarian` (değişmez) |
| `BULWARK` | 1 | 6 | `450 → 1.400` | `28s` (`42s`) | 5 | `Giant` *(Lab 2: 40k)* | `{ hp: 480, dps: 16, speed: 150, range: 100, attackMs: 1800, splash: 80, prefersDefense: true, jumper: false, flying: false }` |
| `SNIPER` | 2 | 4 | `360 → 1.040` | `22s` (`33s`) | 5 | `Archer` *(Lab 1: 20k)* | `{ hp: 44, dps: 16, speed: 300, range: 350, attackMs: 1000, splash: 0, prefersDefense: false, jumper: false, flying: false }` *(2× barınma = 2× CoC Archer)* |
| `SHIELD` | 2 | 6 | `750 → 2.200` | `32s` (`48s`) | 5 | `Giant` *(Lab 2: 40k)* | `{ hp: 460, dps: 14, speed: 150, range: 100, attackMs: 2000, splash: 0, prefersDefense: true, jumper: false, flying: false }` *(5→6 barınma orantısı)* |
| `REPAIR` | 2 | 6 | `700 → 2.100` | `35s` (`53s`) | 5 | **`Archer`** *(Lab 1: 20k!)* | `{ hp: 220, dps: -16, speed: 200, range: 450, attackMs: 700, splash: 150, prefersDefense: false, jumper: false, flying: true }` *(14→6 barınma = 0.43× CoC Healer)* |
| `SHREDDER` | 3 | 6 | `850 → 2.400` | `36s` (`54s`) | 5 | **`Archer`** *(Lab 1: 20k!)* | `{ hp: 140, dps: 18, speed: 220, range: 350, attackMs: 1600, splash: 120, prefersDefense: false, jumper: false, flying: false }` |

### 3.5 Faz 1–4 Süresince Mevcut KM 4–8 Gemilerinin Geçici Fiziksel Durumu
Faz 1'de `FIELD_VS` silindiğinde Faz 6–7 gelene kadar üst KM gemilerinin kırık kalmaması için `field.ts` içinde temiz geçici fiziksel değerler tanımlanır:
- `HUNTER`: Yüksek seri ateş (`blow: 22`, `every: 0.90s`, `armor: 1`) — `FIELD_VS` olmadan da hafif hedeflere karşı yüksek ham DPS.
- `LANCER`: Zırh delici yüksek tek atış (`blow: 95`, `every: 3.4s`, `armor: 1`, `pick: 'ARMORED'`) — `FIELD_VS` olmadan da düz zırhlı tankları yüksek ham vuruşla deler.
- `GUARDIAN`: Görünmez `-35%` aura yerine geçici olarak `armor: 7`, `hp: 520`, `escort` hareketi (Faz 6'da tam Mid Game yenilemesi yapılır).
- `BOMBER` (`armor: 0`), `ASSASSIN` (`armor: 0`), `VORTEX` (`armor: 2`), `EMP` (`armor: 2`): Mevcut fiziksel yetenekleriyle çalışmaya devam eder, Faz 6–7'de Tier 2/3 yeniden dengelenir.

---

## 4. Modül Atölyesi (`MODULE_WORKSHOP`) ve Parça Mimarisi

### 4.1 Bina Özellikleri ve Ekonomi Tablosu (`asteraBuildings.ts`)
- **ID:** `MODULE_WORKSHOP` (`footprint: 3`, üs başına `1` adet, `OUTSKIRTS` şablon bölgesinde).
- **3D Model:** `buildingModels.ts` üzerinden `MODEL_ALIAS: { MODULE_WORKSHOP: 'WEAPONS_WORKSHOP' }` ve `MODEL_TIER_FROM.MODULE_WORKSHOP = [2, 3]` (`weapons_workshop.glb / _2.glb / _3.glb` doğrudan kullanılır; `WEAPONS_WORKSHOP` gizli kalır).
- **Kuyruk:** `BaseDoc.moduleQueue` — Laboratuvar ve Tersane'den tamamen bağımsız tek işlik kuyruk; elmasla anında bitirme (`finishModuleNow`, mevcut `speedUpGems`) paritesine sahip.

| Atölye Seviyesi | KM | Kaynak & Bedel | İnşa Süresi | Can | Açılan Parçalar |
| :---: | :---: | :--- | :---: | :---: | :--- |
| **Lv 1** *(Early — Faz 3)* | **KM 3** | `6.000 ALLOY` | `600s` *(10 dk)* | `500` | 2 açık temel + 2 açılır taktik = **Toplam 4 Parça** |
| **Lv 2** *(Mid — Faz 6)* | **KM 5** | `90.000 ALLOY` | `14.400s` *(4 sa)* | `650` | +3 Mid Game parçası = **Toplam 7 Parça** |
| **Lv 3** *(End — Faz 7)* | **KM 7** | `450.000 ALLOY` | `43.200s` *(12 sa)* | `800` | +3 End Game parçası = **Toplam 10 Parça** |
| *(Opsiyonel Lv 4)* | *KM 9* | *`1.400.000 ALLOY`* | *`86.400s` (24 sa)* | *`950`* | *+2 Elit Parça = Toplam 12 Parça* |

### 4.2 İlk 4 Parça — Faz 3'te Kodlanacak Early Game Kadrosu (KM 3 Depo Tavanlarına Uyumlu)

Tüm parçalar ön-yüklü (`PE-01`: Lv 1 en büyük sıçramayı verir, Lv 2–3 kademeli ince güç katar) ve iki kaynak (`ALLOY` / `CRYSTAL`) arasında dengelidir:

| Parça (`ModuleId`) | Erişim | Ön-Koşul (`requires`) | Etki (`Lv 1 / Lv 2 / Lv 3`) | Kilit Açma (`0 → 1`) | Yükseltme (`1 → 2`) | Yükseltme (`2 → 3`) |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| **`POWER_CORE`** *(Güç Çekirdeği)* | *Açık Başlar* | Yok | `+%8 / %11 / %14` Silah Hasarı veya Onarım | *Ücretsiz (Lv 1)* | `12.000 CRYSTAL` (`30 dk`) | `32.000 CRYSTAL` (`2 sa`) |
| **`REINFORCED_HULL`** *(Takviye Gövde)* | *Açık Başlar* | Yok | `+%10 / %14 / %18` Maks. Gövde Canı | *Ücretsiz (Lv 1)* | `12.000 ALLOY` (`30 dk`) | `32.000 ALLOY` (`2 sa`) |
| **`FRACTURE_AMP`** *(Çatlak Avcısı)* | *Atölye Lv 1* | `HAS_WEAPON` | Zırhı kırık (`shredded > 0`) veya bariyeri aşırı yükte (`down > 0`) hedefe `+%18 / %23 / %28` hasar | `8.000 CRYSTAL` (`15 dk`) | `18.000 CRYSTAL` (`45 dk`) | `40.000 CRYSTAL` (`3 sa`) |
| **`DEATH_SHRAPNEL`** *(Şarapnel Çekirdeği)* | *Atölye Lv 1* | Yok | Ölünce `2.4` karede `max(22, %12 / %15 / %18 maxHP)` termal şok *(owner 2026-12-15: %16/%20/%24 Lv 3'te Kalkan'ı Sürü'ye karşı RPS dışına çıkarıyordu)* *(etkin zırhın yarısını yok sayar — Sürü'de de işler)* | `8.000 ALLOY` (`15 dk`) | `18.000 ALLOY` (`45 dk`) | `40.000 ALLOY` (`3 sa`) |

### 4.3 Veri Sözleşmesi, Stat Pipeline ve Event-Hook Güvenliği

Serbest slotların (`T1: 1`, `T2: 2`, `T3: 3`) gelecekte 10–12+ parçada bug veya çift katlanan OP kombinasyon üretmemesi için **dağınık `if` koşulları yasaktır**; her şey tek saf pipeline'dan geçer (`packages/rules/src/base2d/modules.ts` + `packages/rules/src/siege2d/modifiers.ts`):

1. **`BaseDoc` & `FleetShip` Sözleşmesi:**
   - `BaseDoc` yeni alanları:
     - `modules?: Partial<Record<ModuleId, number>>` *(1..3; `POWER_CORE` ve `REINFORCED_HULL` Atölye Lv 1 kurulduğunda otomatik Lv 1 sayılır)*
     - `moduleQueue?: { module: ModuleId; toLevel: number; endsAt: number } | null`
     - `loadouts?: Partial<Record<ShipType, readonly ModuleId[]>>` *(slot sınırı `1/2/3`, tekrar yasak, `requires` ortak doğrulama)*
   - `FleetShip` yeni opsiyonel alan: `modules?: readonly { id: ModuleId; level: number }[]`.
   - **Baskın Sözleşmesi (`C1`):** `openOrbit` saldırganın güncel `loadouts` bilgisini `v2Raids.fleet` içine dondurur; `scoutRaid` savunanınkini `V2RaidSnapshot.garrisons` içine dondurur ancak `ScoutView.base.defence.fleet` içinden `modules` alanını soyar (`BattleView`'da açılır). Galaksi `units` tablosuna hiç dokunulmaz.
2. **Sabit 5 Aşamalı Stat Pipeline (`SB-04`, `SB-18`):**
   - `resolveUnitStats(baseSpec, shipLevel, techBoosts, equippedModules)`:
     1. `base × levelMult`
     2. `+ sumFlat` *(örn. ileride `HEAVY_PLATING` `+2` zırh)*
     3. `× (1 + techPct + sumModulePct)` — Araştırma ağacı (`SHIP_GUNS`, `HULL_PLATE`) ve parça yüzdeleri **asla çarpılmaz, tek eklemeli kovada toplanır!**
     4. `clamp` *(atış hızı tavanı maks `+%60`, min bekleme `>= 2 tick`, zırh `>= 0`)*
     5. Nihai tek yuvarlama (`Math.round`).
3. **5 Sabit Event Hook & Güvenlik Kuralları:**
   - `onComputeHitDamage(ctx)` — Koşullu hasarlar (`FRACTURE_AMP`, ileride `PRECISION_CYCLE`) tek eklemeli koşullu kovada toplanır.
   - `onComputeCooldown(ctx)` — Dinamik atış hızı (`RAGE_COIL`), `SB-07` canlı hesap, tavan korumalı.
   - `onHitLanded(ctx)` — Vuruş sonrası etkiler (`RICOCHET_LENS`), `procCoeff` (`SB-05`) ve **`isSecondaryHit` bayrağı zorunlu** (sonsuz sekme imkânsız).
   - `onDeath(ctx)` — Ölüm tetikleyicileri (`DEATH_SHRAPNEL`) **aynı tick'in eşzamanlı hasar tamponuna yazılır** (sıra asimetrisi yok; ikincil ölümler 1 geçişle sınırlandırılır).
   - `onBarrierOverload(ctx)` — Bariyer olayları (`BARRIER_VENT`).
4. **Kara Liste (Asla Parça Olarak Eklenmeyecek RPS Kırıcılar):**
   - Simülasyonda RPS'yi kırdığı kanıtlanan mekanikler: `+düz zırh delme` (Sürü'yü Zırhlı'ya karşı kırar), `Double Shot` (her şeyi aşırı ölçekler), yüksek `%Evasion` (RNG + okunaksız), yüksek `%Lifesteal` (Tamir gemisinin rolünü çalar), `Invisibility` (Suikastçı gemisinin ana fiilini çalar), ölümde mini-gemi spawn (performans + Sürü kimliği ihlali).

---

## 5. Uzun Vadeli Yol Haritası (Faz 1 → Faz 7)

### İlk Teslimat Dalgası — Early Game (Tier 1)
- **Faz 1 — Meydan Çekirdek Motoru (`v4.0`):** `FIELD_VS` temizliği, `field.ts` içi `MID_Y = 32` merkezleme, 2-pass hareket→dönüş, eşzamanlı tick çözümü, düz zırh (`%20` taban), gerçek `u.face` yönlü bariyer + `battleView.ts` senkronizasyonu, `SWARM_LOCK_CAP`, yakın saçılma, overkill önleme, uzaysal ızgara (`< 300 ms` CPU), `40s` sonrası onarım yorgunluğu, yeni `FieldEvent` türleri (`DEFLECT`, `SHRED`, `SHRAPNEL`).
- **Faz 2 — Early Game 6 Gemi & KM 1–3 İlerlemesi:** `BULWARK` (`STRONGHOLD`) ve `SHREDDER` (`NULLIFIER`) kaydı, `FLEET_HANGAR_LEVELS` (`30/40/90`), `REPAIR` ekonomi/araştırma düzeltmesi + geçici Kuşatma `combat` override'ları, 3D gövde ve 6 i18n dili bağlantısı, KM 2 (`40h`) ve KM 3 (`90h`) otomatik denge turnuvası testi.
- **Faz 3 — Modül Atölyesi & Deklaratif Parça Pipeline'ı (İlk 4 Parça):** `MODULE_WORKSHOP` binası (`weapons_workshop` alias, KM 3), `moduleQueue`, `loadouts`, `modules.ts` + `modifiers.ts`, API rotaları (`/api/v2/modules/*`), `openOrbit`/`ScoutView` gizlilik sözleşmesi + pairwise & RPS koruma testleri.
- **Faz 4 — İstemci UI (350 px Mobil), VFX & Pratik Meydan:** Ordu/Tersane kartından 2 dokunuşla parça takma, Modül Atölyesi paneli, VFX brief'li savaş efektleri (`DEFLECT` kıvılcım, `SHRED` çatlak zırh, `SHRAPNEL` şok halkası), `fieldStory.ts` rapor kartı güncellemeleri, `PracticeRaidScreen` (`samples.ts`) içinde **KM 3 — 6 Gemi + 4 Parça** hazır playtest senaryosu.

### Sonraki Dalgalar (Early Game Canlı Playtest'te Tam Oturduktan Sonra)
- **Faz 5 — Kuşatma Tek Ölçek Birleşimi (`v4.1`):** Kuşatma (`units.ts` / `defenses.ts`) CoC mirası sayılardan çıkarılıp Meydan'ın stat/zırh/bariyer ve parça pipeline'ına bağlanır; Faz 2'deki geçici Kuşatma override'ları kaldırılır.
- **Faz 6 — Mid Game (Tier 2 — KM 4–6 + Atölye Lv 2 + 2. Parça Slotu):**
  - Gemi evrimi: Nokta Savunmalı (Point Defense anti-bomber) `HUNTER`, Aşındırıcı evrimi `EMP`, `BOMBER`, `ASSASSIN`, aktif eskort/peel `GUARDIAN`. Eşit barınmada Tier 2 > Tier 1 (prototipte `%57–67` kalan canla doğrulandı).
  - +3 Yeni Parça (Toplam 7): `RAGE_COIL` (eksik canla max `+%20/26/32` hız), `RICOCHET_LENS` (`SINGLE_BODY_WEAPON`, 1 ek hedefe `%22/28/34` sekme), `BARRIER_VENT` (`HAS_BARRIER`, Aşırı Yük `-0.8/-1.1/-1.4s`).
- **Faz 7 — End Game (Tier 3 — KM 7–10 + Atölye Lv 3 + 3. Parça Slotu):**
  - Elit gemi evrimleri (`VORTEX`, `LANCER` ve üst kademe roller — tüm Tier 3 gemilerinin `maxLevel` ve stat tavanları Early gemilerinden üstün olacak şekilde, eski KM 3–4'ün KM 5–8'i yenme hatası kesin kapatılır).
  - +3 Yeni Parça (Toplam 10): `PRECISION_CYCLE` (her 4. atış deterministik `%135/145/155` kritik, `DI-07`), `OVERLOAD_BARREL` (`+%20/24/28` hasar / `-%12` maks can, `DF-12`), `HEAVY_PLATING` (`SINGLE_BODY`, `+2/3/4` düz zırh / `-%15` hız, `DF-12`). *(Opsiyonel Lv 4 / KM 9'da +2 elit parça → toplam 12.)*
- **Kasıtlı Olarak Kapalı Tutulan Sistemler:** Korsanlar, anıtlar ve koloni edinme temel filo savaş ve parça yapısı tamamen oturana kadar kapalı kalır; ileride açıldıklarında parça RNG düşüşüne değil stratejik/ekonomik ödüllere bağlanır.
