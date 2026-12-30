# Astera Online v2 — Komutan Gemisi (Kahraman) Nihai Tasarım ve Uygulama Planı (Revizyon 2)

> **Durum:** Red-team denetiminde yakalanan tüm K1–K5, Y1–Y4 ve entegrasyon açıkları kapatıldı; sahibi onayları + `3×6` pist kalkış/iniş animasyonu + Pass 4 birleşik KM4–KM15 ve asimetrik Meydan/Kuşatma simülasyonlarıyla yeniden doğrulandı.  
> **Kanıt Etiketleri (`CLAUDE.md` §4.1):** **[Kod]** = v2 kod tabanından · **[Motor]** = gerçek v5.0 `siege2d` Pass 4 ölçümü · **[Sektör]** = yayınlanmış oyun/stüdyo verisi · **[Varsayım]** = canlı playtest gerektirir.

---

## 1. Yönetici Özeti ve Kilitlenmiş Kararlar

| Konu | Kilitli Karar | Dayanak |
|---|---|---|
| **Açılış & Bina** | **KM4**'te **`3×6` dikdörtgen "Komuta Pisti" (`COMMAND_PAD`)** kurulur (`35.000 Alaşım`, 15 dk, tek kaynak, `ccBlockers` dahil, 0 ganimet, yıldız hesabına dahil). Üç gövde (**Akıncı, Hisar, Kılavuz**) pist kurulunca **birlikte** açılır; gövdeye özel kilit yoktur (owner, 2026-12-29; önceki KM4 → KM5 → KM6 sırası kalktı). **KM8** Ustalık; **KM11+** 4. gövdeye açık uçlu. | `DF-04`, `DF-10`, `grid.ts` dikdörtgen bina sözleşmesi (`SHAPES`), CoC TH4 / Boom Beach HQ4. |
| **Seçim** | Gövde **bir kez** seçilir ve **kalıcıdır**; değiştirme yoktur (`COMMANDER_CHOSEN`). | Owner kararı (2026-12-29). |
| **Gidiş / Dönüş** | Gemi **filoyla gider**. Sağ kalan filoyla döner; bütün filo ölürse ya da kendisi düşerse **tek başına, hasarlı görünerek** döner. Kaybedilmez. | Owner kararı (2026-12-29). |
| **Taş kağıt makas** | **Hisar → Akıncı → Kılavuz → Hisar** (ok yenen yönüdür). Yalnız gemiden gemiye hasarda geçerlidir (`COMMANDER_EDGE`). | Owner kararı (2026-12-29). |
| **Kalkış / İniş & Galaksi** | Kargo roketi (`PadRocket`) gibi üs pistinde **hızlanma → burun kaldırma → uçuş** (dönüşte tersi **yaklaşma → teker koyma → frenleme → park**) animasyonu çalışır. Galakside gezegen yörüngesinde (`ParkedShip`) ve **filoyla birlikte uçarken (`EscortShip`, sıfırlanırsa `HomewardShip`)** görünür. | Owner kararı (2026-12-27), `CLAUDE.md` §1 (*Canlı & Güzel*). |
| **Savaş Rolü & Etkileşim** | Hangar alanı harcamaz; `BattlePlan` içinde konumlandırılabilir, Odak ve Bina emri alabilir. **Meydan → Kuşatma** tek can/bekleme ile geçer. Görünür fiziksel pasif + **1 sabit yuvalı Aktif Yetenek düğmesi** (açılışta `6 sn`, kullanım sonrası `24 sn` CD; kapsüllerden bağımsız). | `UI-12`, `SB-12`, `SB-19`, K2/K3/Y1 denetim düzeltmeleri. |
| **Ev Savunması** | Akında değilse **Faz 1 Meydan**'da ev filosuna katılır; savunmada **yalnız temel silah + fiziksel pasif** (`allowActive = false`). | `DI-02`, CoC savunma okunabilirliği. |
| **İlerleme & Araştırma** | **Normalize Savaş XP'si + Mevcut Kaynaklarla Anlık Terfi** (sıfır yeni para birimi!). Laboratuvar'daki `SHIP_GUNS` / `HULL_PLATE` **etkilemez** (tamamen bağımsız formül, `SB-04`). | `PE-01/03/06/08/09`, owner kararı (2026-12-27). |
| **Düşme & *Downtime*** | Kalıcı silinmez, sıfır bekleme/onarım kilidi. Yükseltme anlıktır. Sağ çıkışta **+%25 "Sağlam Çıkış XP Bonusu"** (`PE-02`). | `DI-01`, `PE-02`, `ML-05`, CoC Mart 2025 / Boom Beach. |
| **3D Modeller & Skinler** | Tüm gövdeler ve gelecek skinler `model.glb` (Hangar), `model_lod.glb` (**≤120 KB** — Üs/Savaş/Galaksi, `webgl_context_lost` önlemi), `model_preview.glb` (Mağaza) 3'lü paketiyle ve `COMMANDER` kozmetik kategorisiyle (sıfır stat) yönetilir. | `cosmeticCatalog.ts`, Y2 mobil bellek denetimi, `ML-05`. |
| **Çıkış Stratejisi** | **Önkoşul:** Motor `v5.0` canlıya alındıktan sonra (veya aynı hizada) çıkılır. **Faz 1 (MVP):** `3×6` Komuta Pisti + pist animasyonu + **Akıncı** + tam XP/terfi/savaş/galaksi döngüsü (üç gövde birlikte, owner 2026-12-29). **Faz 2:** KM8 Ustalık ve mağaza skinleri. | `DF-05`, `DF-09`, Y1 dal uyumu. |

---

## 2. Açık Uçlu KM4–KM15 Ölçekleme, XP (Sömürü Korumalı) ve Ekonomi Modeli

Tüm değerler [km-scaling-audit.ts](file:///home/yildirim/.gemini/antigravity/brain/d4e79754-35b2-43d0-9226-515edb7d845f/scratch/km-scaling-audit.ts) Pass 4 betiğiyle **gerçek KM4–KM10 + düzeltilmiş KM11–KM15** verileri üzerinde tek seferde doğrulandı (sıfır tablo/formül çelişkisi).

### 2.1 Açık Uçlu Formüller (`packages/rules/src/base2d/commander.ts`)
- **Tavan Seviye:** `maxCommanderLevel(km) = km < 4 ? 0 : 3 + (km - 4) * 2`  
  *(KM4→Sv3, KM5→Sv5, KM6→Sv7, KM7→Sv9, KM8→Sv11, KM10→Sv15, KM11→Sv17, KM13→Sv21, KM15→Sv25. DB'de üst `CHECK` kısıtı konmaz.)*
- **Stat Ölçekleme (`SHIP_GUNS` / `HULL_PLATE` bağlanmaz — tam bağımsız):**
  - `hpMult(L)    = 1 + min(L - 1, 4) * 0.08 + max(0, L - 5) * 0.095`
  - `dmgMult(L)   = 1 + min(L - 1, 4) * 0.10 + max(0, L - 5) * 0.11`
  - `armorMult(L) = 1 + 0.04 * (L - 1)` *(2 seviye/KM = KM başına +%8 → düz zırh dengesi KM15+'ta da korunur)*
  - `abilityScale(L) = 1 + 0.35 * ((L - 1) / ((L - 1) + 10))` *(asimptotik üst tavan `×1,35` — asla patlamaz, `SB-03`/`SB-06`)*
- **Kapalı Form Kesin Artan Terfi Maliyeti (*Strictly Monotonic*, KM20+'a kadar ≤%25 Depo ve ≤2,1× Rampa Yükü):**
  ```ts
  ratio(nextL)  = 0.55 + 1.55 * ((nextL - 2) / ((nextL - 2) + 12))     // 0.55x -> asimptotik <= 2.10x
  anchorA(nextL)= isFirstInKm ? (padAlloy(km - 1) + padAlloy(km)) / 2 : padAlloy(km)
  alloy(nextL)  = round1k(min(max(prevAlloy * 1.08, anchorA * ratio), storageAlloy(km) * 0.25))
  crystal(nextL)= alloy(nextL)
  deut(nextL)   = km < 5 ? 0 : round10(min(max(prevDeut * 1.08, anchorD * dRatio), storageDeut(km) * 0.20))
  ```

### 2.2 Sömürü Korumalı Normalize Savaş XP Kuralları (K4 Düzeltmesi)
- **Hangi modlar XP verir?**
  - **Gerçek Oyuncu Akını & Rövanş:** `quit !== true` (≥30 sn) VE **`destructionPct >= 20%`** ise XP verir; altında `0 XP`.
  - **Terk Edilmiş Üs (Neutral):** Yalnız **`stars >= 1`** (en az 1★ — bu aynı zamanda üssü dinlenmeye sokar!) ise XP verir; `0★ = 0 XP`. *(1 Sürü ile sonsuz 0★ XP çiftliği kökten kapalı!)*
  - **Gelecek Korsan Filosu (Faz 10):** Galibiyet/yıkım eşiğine göre XP verir.
  - **`0 XP` Olan Modlar (kesin):** `FRIENDLY` (dost savaşı), `PRACTICE` (alıştırma), **`WEEKLY_CHALLENGE`** (ödünç sabit filolu liderlik tablosu + Postgres lock sırası çakışması engellendi!), erken çıkış (`quit = true`), ve **çevrimdışı savunma** (yan hesapla intihar XP beslemesi engellendi!).
- **Tavan XP Kilidi (`PE-03`):** `level >= maxCommanderLevel(km)` iken yeni XP birikmez (`xp = 0` kalır) — düşük KM'de kamp kurup bir sonraki KM'yi savaşmadan max'lama kapalı.
- **Formül:**
  ```ts
  perf     = clamp(destructionPct / 100, 0, 1) * 0.55 + (stars / 3) * 0.45
  kmFactor = attackerKm >= defenderKm
    ? kmPenaltyPercent(attackerKm, defenderKm) / 100   // 1.00, 0.80, 0.50, 0.25, 0.05
    : 1 + Math.min(0.30, (defenderKm - attackerKm) * 0.15)
  baseXp   = Math.round(100 * perf * kmFactor)
  finalXp  = commanderSurvived ? Math.round(baseXp * 1.25) : baseXp // PE-02: +%25 Sağlam Çıkış Bonusu
  ```
- **Gereken XP:** `xpForNextLevel(L) = Math.round(2 + 25 * (L / (L + 7))) * 100`

### 2.3 Pass 4 Birleşik KM4–KM15 Tablosu `[Kod + Ölçüm]`
*(Gerçek KM10 kuleleri `BASTION=13, HARPOON=13, ARC=8`; KM11–15 projeksiyonları bunun üzerinden `+1/KM` devam eder.)*

| Yükseltme | KM | Tavan Sv | Gereken XP | 3★ Akın (Taban / Sağ Çıkış) | Alaşım & Kristal | Döteryum | Depo Payı | Rampa Yükü | 3-Kule TTK (Ak / Hi / Hi+Aegis / Ki) |
|---|---|---|---|---|---|---|---|---|---|
| Lv1 → 2 | **KM4** | 3 | 500 | 5 / 4 | 55.000 | 0 | %11,0 | 0,55× | 5,6s / 9,3s / 13,7s / 5,2s |
| Lv2 → 3 | **KM4** | 3 | 800 | 8 / 7 | 67.000 | 0 | %13,4 | 0,67× | 5,6s / 9,3s / 13,7s / 5,2s |
| Lv3 → 4 | **KM5** | 5 | 1.000 | 10 / 8 | 116.000 | 50 | %11,6 | 0,58× | 5,7s / 9,5s / 14,1s / 5,3s |
| Lv4 → 5 | **KM5** | 5 | 1.100 | 11 / 9 | 172.000 | 70 | %17,2 | 0,86× | 5,7s / 9,5s / 14,1s / 5,3s |
| Lv5 → 6 | **KM6** | 7 | 1.200 | 12 / 10 | 211.000 | 110 | %10,5 | 0,84× | 6,2s / 10,4s / 15,5s / 5,7s |
| Lv6 → 7 | **KM6** | 7 | 1.400 | 14 / 12 | 251.000 | 150 | %12,6 | 1,00× | 6,2s / 10,4s / 15,5s / 5,7s |
| Lv8 → 9 | **KM7** | 9 | 1.500 | 15 / 12 | 448.000 | 850 | %11,2 | 1,12× | 6,5s / 10,9s / 16,4s / 6,0s |
| Lv10 → 11 | **KM8** | 11 | 1.700 | 17 / 14 | 607.000 | 1.820 | %10,1 | 1,21× | 6,3s / 10,5s / 16,0s / 5,9s |
| Lv12 → 13 | **KM9** | 13 | 1.800 | 18 / 15 | 775.000 | 3.180 | %9,7 | 1,29× | 6,6s / 10,9s / 16,7s / 6,1s |
| Lv14 → 15 | **KM10** | 15 | 1.900 | 19 / 16 | 904.000 | 3.970 | %10,6 | 1,39× | 6,7s / 11,0s / 16,9s / 6,2s |
| Lv16 → 17 | **KM11*** | 17 | 1.900 | 19 / 16 | 1.064.000 | 4.750 | %10,1 | 1,41× | 6,9s / 11,5s / 17,7s / 6,4s |
| Lv20 → 21 | **KM13*** | 21 | 2.100 | 21 / 17 | 1.522.000 | 6.690 | %9,4 | 1,50× | 7,4s / 12,2s / 18,9s / 6,9s |
| Lv24 → 25 | **KM15*** | 25 | 2.100 | 21 / 17 | 2.141.000 | 9.310 | %8,6 | 1,57× | 7,8s / 13,0s / 20,2s / 7,2s |

---

## 3. Fiziksel Taş-Kağıt-Makas (RPS) Gemi Kartları — Meydan + Gerçek Kuşatma (K2 Düzeltmesi)

```mermaid
flowchart LR
    AK["Akıncı (Makas)\nHızlı çoklu hafif atış + Arka Hat Avcısı"] -->|"Düşük zırhlı arka hattı eritir"| KI["Kılavuz (Kağıt)\nYavaş yüksek kalibre + Bariyer/Kule Kırıcı"]
    KI -->|"Düz zırhı ve Aegis Duvarını menzilden kırar"| HI["Hisar (Taş)\nYüksek düz zırh + Yakın Şok + Yönlü Aegis"]
    HI -->|"Düz zırh çoklu hafif atışı keser + Şok savurur"| AK
```

| Özellik | **Akıncı** *(Makas)* | **Hisar** *(Taş)* | **Kılavuz** *(Kağıt)* |
|---|---|---|---|
| **Lv1 Can / Zırh / Bariyer** | **690** HP · **2** Zırh · 0 Bariyer | **950** HP · **9** Zırh · **0** Pasif Bariyer | **640** HP · **2** Zırh · 0 Bariyer |
| **Temel Silah (Lv1)** | **21 × 2,94/sn** (`0,34s`, 61,8 DPS) | **38 × 0,74/sn** (`1,35s`, 28,1 DPS, 2 hedef yarık) | **78 × 0,57/sn** (`1,75s`, 44,6 DPS) |
| **Menzil (Meydan / Kuşatma)** | `8,8` / `2,2` karo · Hız `3,6` (`2,7` üs) | `5,8` / `1,45` karo · Hız `2,0` (`1,5` üs) | `16,5` / `4,13` karo · Hız `2,35` (`1,76` üs) |
| **Meydan Pasifi** | **Kanat İvmesi:** İlk 2,3 sn filoyla hizalanır, sonra kanattan düşük zırhlı (`≤3`) arka hat/destek hedeflerini avlar. | **Şok Gövdesi:** Yakın (`≤9,2` karo) düşmanlardan 5 darbe alınca (4,5 sn CD) `6,2` karoda `55×dmgM` hasar + **2,2 karo geri itme**. | **Kırılma Taraması:** Her 1 sn'de `17,5` karodaki en ağır/kalkanlı düşmanın bariyer yenilemesini keser, `38×dmgM` bariyer yakar, zırhının **%70'ini** 2,5 sn söker. |
| **Kuşatma Pasifi *(Gerçek `SiegeBuilding`!)* ** | Kule (`isDefense && revealed`) odaklı çevik avcı; gizli Ark Kulesi açılana kadar hedeflemez (`R2-F4`). | Her 5 kule darbesinde (4,5 sn CD) `4,2` karo içindeki açık kuleleri **2 sn yavaşlatır (`b.slowed`)** + `45×dmgM` şok vurur. | `7` karodaki en yakın açık kuleyi tarar: **yeniden dolumunu yarılar (`b.slowed`)** ve **yakında başka dost gemiler varken** hedef kuleye odak işareti hasarı ekler *(tek başına üs sömürmez!)*. |
| **Aktif — Meydan (`6s` açılış, `24s` CD)** | **Mikro Füze + Kısa Kaçış:** Düşük zırhlı hedefe **4×62** mikro füze (her biri düz zırha ayrı çarpar) + **1,5 karo** geri sekme (ateş temposunu kesmeden hedef düşürür). | **Yönlü Aegis Duvarı:** **4,5 sn** önünde `160°` (`cos 80°`) `420×hpM×abM` yönlü bariyer açar + `8,5` karoda ateş çeker. Süre dolunca veya kırılınca **anında söner (`mendBarrier` istisnası!)**. | **Kalkan Kırıcı Darbe:** Ağır ön hatta `3,8` karoda bariyer/Aegis'in **%75'ini kırar**, 4 sn **%100 zırh söker**, yavaş (`≤2,3`) tankları 3,5 sn **%40 yavaşlatır**. *(Ham can patlaması YOK!)* |
| **Aktif — Kuşatma (`24s` CD)** | En yakın açık kuleye **4×62** füze + **`backOff()` çarpışma kontrollü 0,45s geri sıçrama** *(asla bina içine/duvar üstüne/harita dışına atlamaz!)*. | **4,5 sn** `160°` Aegis Duvarı açar (`mendBarrier` yok!) + `5,5` karodaki açık kuleleri mevcut Çengel **`b.held`** kilidiyle 4,5 sn üstüne çeker. | En yakın açık kule kümesine (`3,8` karo) EMP tarzı **`2,0 sn` kilitleme (`b.locked`)** + `65×dmgM` kule darbesi vurur (`FORTRESS_SHIELD` kırar). |

### 3.1 Tüm Etkileşim Sözleşmeleri (Y1 & K2 Kapanışı)
- **Tuzaklar:** `PULSE_SPRING` Komutan'ı **fırlatmaz**, yerine `220 × levelMult(tuzakSv)` sabit hasar + çarpışma kontrollü `1,5` karo geri sekme uygular. `PLASMA_MINE` ve `EMP_TRAP` normal düz zırh (`armourDealt`) ile işler.
- **EMP Karşı Oyunu:** Hisar'ın Aegis Duvarı yönlü bariyerdir (EMP normalde yalnız `dome > 0` patlatır); planda net kural: EMP gemisi Hisar'ın Aegis Duvarı'na **×2 bariyer hasarı** verir ama tek atışta tamamen silmez (`DI-02` dengeli karşı oyun).
- **Kapsüller:** `RAGE` (+%35 hasar/+%25 hız), `MEND`/`FIELD_MEND` (normal `mendFatigue` ile), `BLIGHT` (-%30 hız) Komutan'a normal işler. **`PLASMA` kapsülü** normalde `%12 × 3 = %36 max HP` gerçek hasar vurur → Komutan gemilerine karşı **yarı etki (`%6 × 3 = %18 max HP`)** ile sınırlanır ki 2 Plazma kapsülüyle kahraman teklenmesin! **`SMOKE` kapsülü** Kılavuz'un tarama çizgisini ve Akıncı'nın aktif hedef kilidini normal görüş kuralıyla (`smokeParts`) keser.
- **Uçuş, Yakıt & Tek Başına Kalkış:** Komutan Gemisi ek Döteryum **yakmaz** (kargo roketi ana yakıtı öder), filo uçuş hızını yavaşlatmaz, normal gemi olmadan (`fleetCount === 0`) **tek başına akına gönderilemez** (bir filo komutanıdır).
- **Konumlandırma & Emirler:** `BattlePlan` içinde opsiyonel `commanderPlace?: FieldPlace` alanı eklenir (keşif ekranında sürüklenebilir; verilmezse `formationPlaces` çakışmasız otomatik yerleştirir!). Oyuncu Komutan'ı **Odak Emri (`FocusCommand`)** ve **Bina Emri (`OrderCommand`)** ile yönlendirebilir ve düşman Komutan'a odak emri verebilir (`commanderIdx` ayrık sözleşmeyle).

---

## 4. Pass 4 Doğrulanmış Ampirik Ölçümler `[Motor — v5.0 siege2d]`

Tüm sayılar [commander-pass4-verify.ts](file:///home/yildirim/.gemini/antigravity/brain/d4e79754-35b2-43d0-9226-515edb7d845f/scratch/commander-pass4-verify.ts) üzerinde gerçek v5.0 `siege2d` motoruyla ve planın birebir nihai kurallarıyla ölçüldü:

1. **Tek Başına Üs Kontrolü (Pass 4 Statları + Gerçek Kuşatma Kuralları — 9/9 `0,00★`):**
   - KM4 Lv3: Akıncı `%5,0` (`35s`) · Hisar `%7,3` (`75s`) · Kılavuz `%8,0` (`65s`) — hepsi `0,00★`
   - KM5 Lv5: Akıncı `%6,8` (`37s`) · Hisar `%6,0` (`87s`) · Kılavuz `%6,8` (`56s`) — hepsi `0,00★`
   - KM7 Lv9: Akıncı `%2,3` (`30s`) · Hisar `%5,5` (`61s`) · Kılavuz `%3,0` (`48s`) — hepsi `0,00★`
2. **Gerçek Faz 2 Kuşatma Katkısı (`85` alan KM5 filosu vs `sampleKm5Base`, 4 cephe ortalaması):**
   - Komutansız: `154,1 sn` → Hisar: `148,2 sn` · Akıncı: `138,0 sn` · Kılavuz: `127,3 sn` (tüm 3 gövde Kuşatma'da somut hız ve koruma sağlıyor).
3. **Gerçek Asimetrik 3×3 RPS Matrisi (Saldıran AKTİF+Pasif vs Savunan YALNIZ PASİF — KM6 `204r` MIX):**
   - **Saldıran Akıncı:** vs Ak `+0,17` · **vs Hi `+0,15` (en zor)** · **vs Ki `+0,46` (en güçlü, +0,31 fark!)**
   - **Saldıran Hisar:** **vs Ak `+0,18` (en güçlü)** · vs Hi `+0,08` · vs Ki `+0,10`
   - **Saldıran Kılavuz:** **vs Ak `+0,05` (en zor)** · **vs Hi `+0,26` (en güçlü, +0,21 fark!)** · vs Ki `+0,17`
   - *(Tüm ayna eşleşmelerde aktif düğme net avantaj veriyor `+0,08..+0,17`; arketip filolarda karşı-oyun 6/6 yeşil `+0,38..+0,83`.)*

---

## 5. `3×6` Komuta Pisti (`COMMAND_PAD`), Pist Animasyonu ve Teknik Mimari

### 5.1 `3×6` Komuta Pisti (`COMMAND_PAD`) ve Kalkış / İniş Animasyonu
- **Grid & Bina Sözleşmesi (`packages/rules/src/base2d/grid.ts` & `asteraBuildings.ts`):**
  - `SHAPES` tablosuna **`COMMAND_PAD: { w: 6, h: 3 }`** eklenir (mevcut `FLEET_HANGAR: { w: 4, h: 3 }` ile aynı dikdörtgen + 90° döndürme `turned: true` altyapısı!).
  - Uzun eksen (`6` karo) pist şeridi, arka `2` karo park/bakım apronu, ön `4` karo kalkış pistidir.
  - Seviye 1: **KM4**, maliyet **`35.000 Alaşım`** (tek kaynak, `CocLevel` uyumlu), süre **15 dk**, **`hp: 900`**, 0 ganimet, yıldız hesabına dahil. Gemi **`level >= 1`** tamamlandığında (inşa bitince) piste iner ve aktifleşir.
  - `templateBase` / mevcut terk edilmiş üs düzenleri bozulmaması için `neutralLayout` KM5–7 şablonları `COMMAND_PAD` hariç (veya yeni şablon versiyonuyla) kontrollü yönetilir; ileride v2 botları açılırsa botlar da KM4+'ta `COMMAND_PAD` + Komutan kurar (`CLAUDE.md` §1).
- **Üs Üstü Pist Animasyonu (`apps/web/src/v2base/PadCommander.tsx` + `commanderRunway.ts`):**
  Mevcut [PadRocket.tsx](file:///home/yildirim/Desktop/Coding/MyProjects/blindspace-growth-a/apps/web/src/v2base/PadRocket.tsx) ve [rocket.ts](file:///home/yildirim/Desktop/Coding/MyProjects/blindspace-growth-a/apps/web/src/v2base/rocket.ts) mimarisini birebir izleyen saf kinematik durum makinesi (`HOME → TAKEOFF → AWAY → LAND → HOME`, bina `turned` yönüne göre pist ekseni otomatik döner):
  1. **Park (`HOME`):** Gemi arka apron noktasında (`localX = -1,7`, `y = DECK_TOP`) burnu pist çıkışına (`+X`) dönük bekler; zeminde yumuşak gölge (`shadowAt(0)`).
  2. **Kalkış (`TAKEOFF` — akın çıkınca tetiklenir, ~3,6 sn):**
     - `0,0–0,5 sn (Isınma):` Takılı `ENGINE` motor alevi `0,3 → 1,0` güçlenir, arkadan toz/kıvılcım fışkırır (`rocketBurn` / itki sesi).
     - `0,5–1,9 sn (Pistte Hızlanma):` `localX: -1,7 → +2,6` boyunca ivmelenerek pisti boydan boya geçer; pist kenar kılavuz ışıkları sırayla koşar.
     - `1,9–3,6 sn (Kalkış & Uçuş):` Pist sonunda burun `0° → 36°` kalkar, irtifa kazanarak (`y: 0,2 → 36+`) üssün üzerinden çapraz yükselip sahneden çıkar.
  3. **İniş (`LAND` — filo/Komutan eve dönünce tetiklenir, ~3,0 sn):**
     - `0,0–1,5 sn (Yaklaşma):` Pistin aksi ucunun üstünden (`localX: +26 → +2,6`, `y: 26 → 0,4`) süzülerek alçalır, son 0,4 sn'de burun hafif yukarı (`+8°` *flare*) kaldırıp fren iticisi yakar.
     - `1,5–1,8 sn (Piste Oturma):` Gövde `0°` düzleşir, `TOUCHDOWN` toz bulutu + metalik iniş sesi (`landLight`).
     - `1,8–3,0 sn (Frenleme & Park):` `localX: +2,6 → -1,7` boyunca yumuşakça yavaşlayıp park apronuna oturur, motor söner.

### 5.2 Sunucu, Veri Modeli ve Güvenlik Düzeltmeleri (K1, K3, M2)
- **`BaseDoc.commander` (`awayMissionId` YOK!):**
  ```ts
  export interface CommanderState {
    hull: CommanderHull;
    level: number;   // >= 1
    xp: number;      // maxCommanderLevel(km) iken 0'da kilitli
    skin?: string | null; // Faz 2 COMMANDER kategorisi kozmetik ID
  }
  ```
- **Dinamik `commanderAway` (K1 Düzeltmesi):** Komutan'ın sefer durumu `BaseDoc`'ta değil, `missions` satırındaki `commander: { hull, level }` alanından `readHome()` içinde dinamik hesaplanır. Akın sıfırlanırsa (`flyHome()`), Komutan için tek başına `HomewardShip` dönüş görevi açılır (böylece galakside dönüş uçuşu ve pistte iniş animasyonu da oynar!); iptal, kalkan açılışı ve yörünge zaman aşımında mevcut `turnMissionHome` yolu Komutan'ı otomatik eve döndürür.
- **`BaseCommand` + `mutateBase()` (M2 Düzeltmesi):** Gövde değişimi (`SELECT_COMMANDER`) ve terfi (`PROMOTE_COMMANDER`) ayrı HTTP ucu değil, mevcut `mutateBase()` komutlarıdır → `underAttackRaidId` kilidini otomatik uygular (keşif sürerken gövde hilesi imkânsız!), atomik kaynak düşümü (`EN-03`) ve istemci iyimser güncellemesi (*optimistic update*) ücretsiz gelir.
- **Deterministik Motor & Tekrar (K3, M2):**
  - `BattleInput` içine açık `autoCommander: boolean` (`raid.auto === true`) ve `attackerCommander` / `defenderCommander` alanları eklenir; `V2RaidSnapshot` ve `replayInputs()` bunları saklar.
  - `FieldShip` ve `SiegeUnit` üzerinde birinci sınıf `commander?: CommanderHull` alanı kullanılır (hiçbir `SHIP_TYPES` vekili yok!).
  - `hashBattle` ve `hashSiege` (`u.barrier`, `activeCd`, `activeLeft`, `hisarHits`, `hisarShockCd`, `shredded` dahil) güncellenir; `BATTLE_ENGINE` Pazartesi 09:05 TSİ penceresinde yükseltilir.
  - Eksik entegrasyonlar dahil edilir: `battleShare.ts:63` (yalnız Komutan savunması da X videosu paylaşabilir), `clip.ts` / `BattleClip.tsx`, `probe.ts` (`probeReport` + `visitDoc`), `V2RaidResult` / `RaidLogEntry`, `battleHaptics.ts`, `nextGoal.ts` (KM4 Komuta Pisti kartı), `RulesPage.tsx` Wiki + 6 dil (`tr/en/de/es/fr/ja`).

### 5.3 Mobil WebGL Bellek Güvenliği & 350px HUD (Y2, M3)
- **Tek `<Canvas>` Kuralı (`webgl_context_lost` önlemi):** 3D Hangar (`HangarStage.tsx`) açılırken arkadaki `BaseScene` unmount edilir / durdurulur (tıpkı `LiveRaidScreen.tsx:92`'nin `BattleClip` için yaptığı gibi!). `HangarStage` içindeki yasaklı yumuşak parlama/Bloom kaldırılır.
- **≤120 KB Savaş/Üs LOD'u:** Her Komutan Gemisi ve her gelecek skin 3 dosya taşır: `model.glb` (Hangar ~400–600 KB), `model_lod.glb` (**≤120 KB**, ≤4k üçgen, 512px WebP — Üs Pisti, Savaş ve Galaksi bunu kullanır!), `model_preview.glb` (Mağaza).
- **350px Savaş HUD'u (`BattleHud.tsx`):** Komutan aktif düğmesi kapsül şeridinin (`SkillBar`) içine sıkıştırılmaz; sağ/sol alt köşede kendi **sabit 48×48px yuvasında** durur. Komutan ölünce düğme gizlenmez, **kırık/devre dışı** hâle geçer — böylece hiçbir kapsül düğmesi kaymaz (`UI-02`, `UI-12`).

---

## 6. Varlık Planı ve Doğrulanmış 3 Satırlık VFX Briefleri (`CLAUDE.md` §4)

- **`3×6` Komuta Pisti (`COMMAND_PAD`) 3D Modeli:** Sahip yeni 3D model ürettirecek (Meshy/Tripo veya sanatçı) → `assets/pipeline/intake.py` ile onarım, `6×3` metre ölçekleme, pist kılavuz ışıkları, `ink` kontur ve enkaz sprite'ı + mağaza ikonu çıkarılacak.
- **Komutan Gemisi Base/Default 3D Modelleri & Skin Hattı:** `cosmeticCatalog.ts` içine `COMMANDER` kategorisi (`model`, `lodModel`, `previewModel`) eklenecek; mevcut 9 `ENGINE` kozmetiği 4 hacimsel alev GLB'sine (`cryo/solar/vacuum/siege` + renk/hız parametresi) temiz eşlenecek.
- **Doğrulanmış 3 Satırlık VFX Briefleri (tüm yollar v2 `public/assets/` içinde doğrulandı!):**
  1. **Akıncı — Mikro Füze + Geri Sekme:** Gövdeden 4 ince güdümlü füze hedefe saplanırken ön iticiler gemiyi geriye iter · Asset: `public/assets/vfx/library/tracer-laserbeam.webp` + `public/assets/vfx/premium-v2/thruster-noise.webp` + `public/assets/vfx/library/impact-spark-3x3.webp` · 4 ayrı iz ve 4 kıvılcım çoklu hafif vuruş fiziğini okutur.
  2. **Hisar — Şok Gövdesi & 160° Aegis Duvarı:** Yakın darbelerle dolan zırh keskin şok halkası savurur; aktifte önünde 160° kavisli enerji duvarı açılır · Asset: `public/assets/vfx/library/em-barrier-rgb.webp` + `public/assets/vfx/library/white-shock-4x4.webp` · Kavisli duvar korunan ön açıyı ve açık yan/arka açıyı sıfır metinle anlatır.
  3. **Kılavuz — Kırılma Taraması & Kalkan Kırıcı Darbe:** Burundan hedefe kesikli lazer tarama çizgisi ve kırık hedef ayraçları kilitlenir; aktifte elektrik arkları bariyer/kuleleri kilitler · Asset: `public/assets/vfx/library/track-frame.webp` + `public/assets/vfx/library/electric-line-4x4.webp` + `public/assets/vfx/library/lightning-5x5.webp` · Hangi tankın/kulenin işaretlenip kilitlendiğini anında gösterir.

---

## 7. Fazlı Uygulama Sırası ve TDD Kapıları (`CLAUDE.md` §3 & §4.1)

1. **Faz 1.1 — Kurallar & Ekonomi (`packages/rules/src/base2d/commander.ts`, `grid.ts`, `asteraBuildings.ts`):** `COMMAND_PAD` (`6×3`), açık uçlu KM4–KM20 formülleri, kesin artan terfi maliyeti, sömürü korumalı XP testleri (önce FAIL → PASS).
2. **Faz 1.2 — Savaş Motoru (`packages/rules/src/siege2d/` — `v5.0` tabanı üstünde):** Birinci sınıf `commander` alanı, `HeroAbilityCommand`, `autoCommander`, `commanderPlace`, Focus/Order, `PULSE_SPRING` / `PLASMA` / `SMOKE` kuralları, Akıncı (Meydan + Kuşatma `backOff`), `hashBattle`/`hashSiege`, 8 altın kaydın değişmediği kanıtı.
3. **Faz 1.3 — Sunucu & Akın Döngüsü:** `BaseDoc.commander`, `BaseCommand` (`SELECT_COMMANDER`, `PROMOTE_COMMANDER`), `missions`-tabanlı dinamik `commanderAway`, wipe dönüş görevi, `probe`/`visitDoc`/`replay`/`battleShare` entegrasyonu, atomik XP, yarış koşulu testleri.
4. **Faz 1.4 — İstemci, `3×6` Pist Animasyonu, Galaksi & 350px HUD:** `COMMAND_PAD` modeli + `PadCommander.tsx` pistte kalkış/iniş, tek-Canvas 3D Hangar, galaksi `ParkedShip`/`EscortShip`/`HomewardShip`, sabit 48px savaş düğmesi, Akıncı VFX + ses + haptik, KM4 hedef kartı, 6 dil + Wiki, `node tools/visual.mjs` + `pnpm verify`.
5. **Faz 2 — Hisar (KM5), Kılavuz (KM6), KM8 Ustalık & Skin Mağazası:** Hisar + Kılavuz motor/VFX/ses, 5 filo boyu asimetrik 3×3 RPS testi, 16 haftalık üs testi, `COMMANDER` kozmetik kaplamaları (sıfır stat, `ML-05` tam uyum).
