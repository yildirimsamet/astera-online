# Astera Online — Muharebe Sistemi Temel Mimari ve Uygulama Planı (v3 — Kesinleşti ✅)

> **Bağlam sıkıştırıldıktan sonra ve her adımdan önce önce §8'i (Faz 2 Defteri) oku.** Bulgular, kararlar ve açık işler bulunduğu anda oraya yazılır (owner, 2026-11-28: "şuanda aklında olanlar != her zaman aklında olacak").

> **Durum:** **Owner Onaylı & Bağımsız Teknik İncelemeden Geçti (2026-11-27)**  
> **İnceleme Kaynağı:** [muharebe-temel-plani-incelemesi-2026-11-27.md](file:///home/yildirim/Desktop/Coding/MyProjects/blindspace-combat-v4/docs/muharebe-temel-plani-incelemesi-2026-11-27.md) (11 deney, `B1–B5`, `E1–E11` bulgularının tamamı plana işlendi).  
> **Tek Kaynak Adımı (Faz 0a):** Uygulama `master`'dan açılacak **temiz bir worktree** üzerinde yürütülecek ve bu plan reponun `docs/` dizinine tek kaynak olarak taşınacaktır.

---

## 1. Tek Cümlelik Mimari & Sürüm Bölünmesi (Big Bang Riskini Sıfırla)

**Eski soyut zar/çarpan savaş motoru yerine; `200 vs 200`'e kadar 1:1 bireysel gemilerin gerçek zamanlı 2D fizikle çarpıştığı, tek TypeScript çekirdeğiyle (`@astera/rules`) sunucuda deterministik çözülüp `5 Hz` hibrit keyframe kaydıyla mobilde 60 FPS izlenen, iki sezona bölünmüş temiz bir muharebe temeli.**

### Sürüm 1 vs Sürüm 2 Kapsam Sınırı *(Owner Onaylı)*

| Kapsam | **Sürüm 1 (İlk Sezon — Sade, Kurşun Geçirmez Çekirdek)** | **Sürüm 2 (Sonraki Sezon — Canlı Veri Sonrası)** |
| :--- | :--- | :--- |
| **Motor & Replay** | Temiz, modüler, saf-mantık 2D fizik motoru (`SimContext` + 2 fazlı simetrik tick) + **Hibrit `5 Hz` Keyframe Replay (~80–100 KB)** | İnce ayarlar + canlı telemetri optimizasyonu |
| **Birimler** | **8 fiziksel savaş gemisi** (net rol adları) + **3 (seviyesiz) sabit yer topu (`THORN / HARPOON / BASTION`)** + Kargo/Madenci/Hurdacı | **`Lv 1–10` gemi gelişimi & kilometre taşları (`360° Kalkan` vb.)** + yer topu seviyeleri + Flagship |
| **Savunma & Aegis** | **İki yönlü geçilmez fiziksel Aegis duvarı** (savunan içeriden ateş edebilir, iki taraf da geçemez) | Kalibre edilmiş ileri Aegis etkileşimleri |
| **Taktik & Mobil UX** | **Yalnız 4–5 hazır düzen** (`350px` portre uyumlu, bot=insan kilitli kuralına %100 uyumlu!) | Özel `3×3` sürükle/bırak dizilim tahtası |
| **Gece Koruması & Makro PvP** | **En sade çekilme eşiği (`%25/%50/∞`) + `60 dk` toparlanma** (~~mevcut `ESCAPE`~~ → Sürüm 2, owner 2026-11-28) · V5 `O5` (hedef sınıfı yağma) + `O6` (Zorba Kellesi) · **Tek değer ölçüsü (`A+2C+32D`)** | Gerekirse koşullu Ev Gezegeni Hangar Kurtarması (`%25/%40`, `%50` onarım) |

```mermaid
flowchart TD
    A["Sonda (Düzen, Aegis, Taretler — Eşik Gizli)"] --> B["Hazırlık: Hazır Düzen + Çekilme Eşiği"]
    B --> C["Saf Çekirdek Motor (@astera/rules · SimContext · 2-Fazlı 30 Hz · Tek SpatialGrid)"]
    C --> D["Katman 0.5: 2-Yönlü Geçilmez Aegis Duvarı (EMP 2.5–3× · İçeriden Ateş Serbest)"]
    D --> E["Katman 1: Yönlü Gemi Kalkanı (200°)"]
    E --> F["Katman 2: Sabit Zırh + EMP Kırma + Gövde HP (HpDamageLots)"]
    F --> G["60 sn Son Evre: Reaktör Aşırı Isınma (Aegis & Kalkan Sönümü → 0 Timeout)"]
    G --> H["Sunucu Sonucu: Derece + Tek A+2C+32D Değer + Yağma (O5) + Kelle (O6)"]
    G --> I["Hibrit Replay (~80–100 KB: 5 Hz Kuantize Keyframe + Olay Akışı → Mobilde 60 FPS)"]
```

---

## 2. Çekirdek Motorun Zorunlu Teknik Kuralları (`B1–B5` Çözümleri)

### 2.1 Determinizm, Simetri ve Temiz Mimari (`B1`, `B2`, `EN-16`, `EN-17`, `MP-05`)
1. **Sıfır Modül Durumu (`B1`):** Tüm geçici tamponlar (`SpatialGrid`, küme puanları, hedef kotaları) savaş başına oluşturulan **`SimContext`** nesnesinde yaşar ve her tick sıfırlanır. Aynı süreçte ardışık, dönüşümlü ve ayrı süreçte koşulan aynı savaş **bayt-bayt aynı hash**'i üretir.
2. **İki Fazlı Simetrik Tick (`B2`):** Her `dt = 1/30 sn` adımında:
   - *Faz 1 (Salt-Okunur Karar):* Tüm gemiler donmuş tick başı snapshot'ından hedef, hareket, ateş, tamir ve kaçış kararlarını üretir; yan etkiler eylem tamponlarına yazılır.
   - *Faz 2 (Atomik Uygulama):* Tüm hasar, iyileştirme, EMP, Girdap, ölüm ve kaçışlar tick sonunda topluca uygulanır.
   - *Kanıt Şartı:* Taraflar yer değiştirdiğinde (`A ↔ B`) sonuç tam ayna olur (`0` işlem-sırası yanlılığı).
3. **Saf Simülasyon / Sunum Ayrımı:** Motor çekirdeğinde parçacık, emoji yüzen yazı, flaş veya RAF döngüsü **bulunmaz**; motor yalnızca tipli savaş olayları yayar (`FIRE`, `HIT`, `SHIELD_BREAK`, `AEGIS_BREAK`, `EMP`, `VORTEX`, `DEATH`, `ESCAPE`).
4. **Tek Birleşik Yol & Bug Düzeltmeleri (`E10`, `E11`, `O(N²)`):**
   - `nShips > 90` ayrımı kalkar; küçük ve büyük savaşlar **tek birleşik `SpatialGrid` yolundan** geçer.
   - Tüm hedefleme ve küme hesapları yığının kendi `resolvedBlueprints` tablosunu okur (`E11` düzeltmesi).
   - Alan hasarı (Havan) kalkan yönü kontrolü patlama merkezinden değil atıcı/patlama kuralıyla dürüst çalışır (`E10` düzeltmesi).
   - Gizli düşman kontrolü `ships.some` yerine tick başı sayaçla `O(1)` yapılır.
   - Motor modüllere ayrılır (`grid`, `targeting`, `movement`, `weapons`, `damage`, `aegis`, `retreat`, `summary`, `constants`).

### 2.2 Hibrit `5 Hz` Keyframe Replay (`B3` — Seed Replay İptal Edildi!)
- Sunucu savaşı tek Node sürümünde **1 kez** çözer ve iki kompakt veri kaydeder:
  1. **`5 Hz` Kuantize Anahtar Kareler (Keyframe):** Saniyede 5 kez her geminin sıkıştırılmış `(x, y, açı, hp, kalkan, durum)` fotoğrafı (~7 bayt/gemi).
  2. **Olay Akışı:** Ateş, patlama, Aegis kırılması, EMP, Girdap, ölüm, çekilme olayları.
- **Kazanımlar:**
  - `400` gemi × `20 sn` ≈ `~80–100 KB` gzip (bugünkü `8 MB` sınırının 80'de biri!).
  - Tarayıcılar arası (`V8 / Safari JSC / Android`) float determinizm kırılganlığı **tamamen ortadan kalkar**.
  - Denge yaması gelince eski raporları oynatmak için istemcide eski motor sürümlerini taşımak gerekmez.
  - "Sonuca atla" anlıktır; `attackerVisible` (`INSUFFICIENT_FORCE`) gizlilik kuralı sunucuda temizce uygulanabilir.
- **CPU Koruma:** Savaş simülasyonu, `ESCAPE` ön-kontrolü ve rapor sonrası *"Bir dahaki sefere"* önerisi ana event-loop'ta değil, **worker havuzunda** ve katı birim/tick tavanıyla koşar.

### 2.3 Aegis Fiziksel Duvar Kuralları (`B5` — Owner Kararı #4)
- **İki Yönlü Geçilmez Bariyer:** Aegis `> 0` iken **saldıran gemiler içeri giremez, savunan gemiler de dışarı çıkamaz** (iki taraf da duvarı fiziksel olarak geçemez).
- **Tek Yönlü Ateş (Enerji Harcamadan):** Saldıran taraf Aegis kırılana kadar tüm atışlarını **kubbe çeperine** yapmak zorundadır. Savunan taraf kubbe içinden dışarıdaki saldıranlara doğrudan ateş edebilir ve bu ateş **Aegis canını azaltmaz**.
- **Doğal Denge + 3 Zorunlu Sigorta:**
  1. Savunanın kısa menzilli gemileri (`Kalkan`, `Suikastçı`, `Sürü`) kubbe içinde kaldığından dışarıdaki uzun menzilli kuşatmacılara erişemez; yalnız uzun menzilli birimler (`Nişancı`, `Bombacı`, `HARPOON`) dışarıya sıkabilir.
  2. **Menzil Geometrisi Kuralı:** Saldıranlar kubbenin ön çeperini hedef alır; savunan en uzun menzilli birim (`HARPOON` / `Nişancı`) kubbenin en arkasından durup çeper dışındaki saldıran `EMP`'ye erişemez (`R_EMP + kubbe_derinliği > R_HARPOON` testle kilitlenir).
  3. **`EMP` Tek Anahtar Değildir & 60 sn Son Evre:** `EMP` kubbeye `2.5×–3×` bonus vurur ama normal ateş de Aegis'i kırabilir (HP tavanı mekanik kurulduktan sonra analizle kalibre edilir). `60 sn`'yi geçen savaşlarda **reaktör aşırı ısınması** (Aegis + gemi kalkanı kademeli sönümü) devreye girer → zaman aşımı kaplumbağası fiziksel olarak biter (`E9`).

---

## 3. Birim Kataloğu, Tek Değer Ölçüsü & Ölçek (`B4`)

### 3.1 Tek Değer Ölçüsü: `Value = A + 2C + 32D` *(Owner Kararı #5)*
- Canlıdaki `A + C + D` (`hulls.ts:468`) ile `A + 2C + 32D` (`valuation.ts:4`) ayrılığı kapatılır: **reçeteler, Onur, Dominion, Derece ve Hedef Sınıfı'nın tamamı tek ölçü olan `A + 2C + 32D`** üzerinden hesaplanır.
- Eski `Akıncı ▸ Sur ▸ Mızrak` (`×1.6 / ×0.625`) döngüsü ve `T1–T4` 17 savaş gemisi kaldırılır; yerine **8 benzersiz fiziksel savaş gemisi** (net rol adları: `Kalkan, Nişancı, Suikastçı, Sürü, Bombacı, Tamir, Girdap, Bozucu`) + **3 sabit yer topu** (`THORN, HARPOON, BASTION`) + **lojistik gemiler** (`Kargo, Madenci, Hurdacı`) gelir.
- **Sürü (`SWARM`) & Dron CPU Tavanı (`B4` / `E9`):**
  - `200` Sürü paketi = `1.000` dron (`12.4 ms/tick`) CPU patlamasını önlemek için birim/Hangar tavanı fiziksel dron varlıklarını da hesaba katar (veya Sürü paket başına dron sayısı CPU bütçesine göre kalibre edilir).
  - Envanter/hasar tutarlılığı: Sürü'de ölü dronlar ucuza diriltilmez (`HpDamageLots` ile paket onarımı ölü dronun tam maliyetini öder ya da envanter birimi netleştirilir).
- **200–500 Gemi Ölçeği:** Faz 0d'de canlı M8 ölçümü sonrası Hangar tavanı, fiyat ölçeği veya karma bir sınırla kalibre edilir; fazla kaynak akışı (bina/araştırma/prestij) tanımlanır.
- **Yer Topları (`THORN / HARPOON / BASTION`):** Sürüm 1'de **seviyesiz**, sabit (`speed = 0`), `%70` ücretsiz savaş sonrası onarımlı (`defenceSalvage`, enkaz bırakmaz). Sabitlik primi simülatörde kalibre edilir: *`1.000p` karma taret kör `~1.250p` filoyu durdurur, `1.000p` akıllı kuşatma filosuna (`EMP + Bombacı + Nişancı`) yenilir.*

---

## 4. Canlı Astera Sistemleriyle Uyum

| Sistem | Sürüm 1 Uygulaması |
| :--- | :--- |
| **Klan Desteği & Ortak Saldırı** | Motor baştan **çok sahipli (`ownerId / stackId`)** kurulur; her yığın kendi teknolojisi, yarası (`HpDamageLots`) ve çekilme eşiğini taşır. Destekçiler ev sahibinin hazır düzenine yerleşir. |
| **Gece Koruması & Çekilme (En Sade Hal)** | Sürüm 1'de yalnız **çekilme eşiği (`%25 / %50 / ∞`) + `60 dk` toparlanma + mevcut `ESCAPE (3×)`** uygulanır (Hangar kurtarması Sürüm 2'ye ertelendi). |
| **V5 Makro PvP (`O5` & `O6`)** | Hedef sınıfı yağma (`Zayıf ×0.25 · Kolay ×0.60 · Denk ×1.00 · Güçlü ×1.25`) ve Zorba Kellesi (`%15`, yeni kaynak basmadan yağma+enkazdan kesilerek) aynen entegre edilir. |
| **Kalıcı Hasar, Enkaz & Radyasyon** | `shipMaintenance.ts` (`≤ %5` HP savaş dışı) ve `HpDamageLots` savaşa giriş/çıkışta çalışır; radyasyon değişmez. |
| **Komutan Gemisi (Amiral)** | Mevcut `arena/admiral.ts` pasif bonusu, XP ve bekleme kuralı tek kovada (`SB-04`) korunur; yeni `Flagship` gemi türü Sürüm 2+ sonrasına bırakılır. |
| **Kozmetik Gemi Skinleri** | `cosmeticCatalog.ts`'deki 4 ücretli `.glb` skin (`red-dragon`, `scorpion`, `shark`, `stingray`) Hangar/Vitrin + 2D üstten sprite eşlemesiyle yeni gemilere çakışmadan aktarılır. |
| **Botlar *(Kilitli Kural)*** | Sürüm 1'de yalnız hazır düzenler olduğundan insan-bot ayrımı riski sıfırlanır; botlar aynı eşik, hedef sınıfı ve Kelle kurallarını oynar (`CLAUDE.md §1`). |
| **PvE & İzolasyon** | `starter/*`, `pirates.ts`, `pirate-admission-prices.ts`, `monumentCombat.ts`, `navy-package.ts` yeni 8 gemiye güncellenir. `apps/web/src/arena/` dokunulmadan izole kalır. |
| **Mobil (`350px`) & Görsel** | Portre ekranda **dikey çevrilen taktik saha + V5 koridor sayaçları + canlı altyazı**; `src/game-ui/` UI kit + her efekt için 3 satırlık VFX briefi (yumuşak parlama/glow yasak); raporda **"Neler oldu?" (≤ 4 satır)** + **"Bir dahaki sefere"** + **"Simülatörde Dene"**. |
| **Çift Motor Geçişi (Sezonluk)** | Ruleset sezona bağlıdır: eski sezonlar eski motor + eski oynatıcıyla tamamlanır; yeni motor **yeni sezon + sürüm kapısı (`O4`)** ile açılır. |

---

## 5. Kesin Uygulama Yol Haritası (Zorunlu TDD — `CLAUDE.md §3`)

- **Faz 0a — Temiz Temel & Tek Kaynak:**
  - `master`'dan temiz bir worktree aç (kaymış `blindspace-combat-v4` worktree'sine yeni üretim işi ekleme).
  - Bu planı reponun `docs/` dizinine tek kaynak olarak koy ve V5 ile değişen maddeleri açıkça işaretle.
- **Faz 0b — Çekirdeği Sağlamlaştır *(Yeni özellik yok, önce başarısız testler!)*:**
  - `B1` (`SimContext` — 0 modül state), `B2` (2 fazlı simetrik tick), `E10` (Havan kalkan yönü), `E11` (yığın blueprint'i), `O(N²)` stealth düzeltmesi, tek birleşik `SpatialGrid` yolu.
  - Simülasyonu sunumdan (parçacık/emoji/RAF) tamamen ayır ve modüllere böl (`grid / targeting / movement / weapons / damage / aegis / retreat / summary`).
  - Property test paketi: tekrar/dönüşümlü/ayrı-süreç determinizm hash'i, `A ↔ B` tam ayna simetrisi, monotonluk ("gemi eklemek sonucu bozmaz"), `1.000p` counter > `1.400p` kör filo (`C2`), `60 sn` son evre ile `0` zaman aşımı.
- **Faz 0c — En Riskli 4 Varsayımı Ucuza Kanıtla:**
  1. **2-Yönlü Geçilmez Aegis Duvarı prototipi** + `R_EMP > R_HARPOON` geometri testi + Aegis HP kalibrasyon analizi + **3 sabit yer topu (`THORN / HARPOON / BASTION`)**.
  2. **Hibrit `5 Hz` Keyframe Replay** prototipi (paket boyutu & 60 FPS interpolasyon kanıtı).
  3. **Gerçek CPU bütçesi ölçümü** (en kötü durum: `120 sn`, yüksek dron sayısı).
  4. **`350px` portre mobil dikey saha** + koridor sayaçları playtest'i.
- **Faz 0d — Ekonomi & Birim Tavanı Modeli:**
  - Canlı M8 ölçümü (salt okuma izniyle) + `200–500` gemi (ve dron) tavan modeli + tek `A+2C+32D` değer geçişi.
- **Sürüm 1 (Yeni Sezon Çıkışı):**
  - `@astera/rules` yeni motor + 8 gemi + 3 seviyesiz yer topu + çok sahipli sunucu/DB (`apps/server`, temiz migration numarası) + V5 O1/O5/O6 + Hibrit Replay + `350px` mobil UI (hazır düzenler) + bot/PvE/kozmetik migrasyonu.
- **Sürüm 2 (Sonraki Sezon — Canlı Veri Sonrası):**
  - `Lv 1–10` ve kilometre taşları (`360° Kalkan`, `6× Sürü` vb.), yer topu seviyeleri, gerekirse koşullu Hangar kurtarması, özel `3×3` dizilim tahtası, Flagship.

---

## 6. Kesinleşen Owner Kararları (2026-11-27)

1. **Sürüm 1 / Sürüm 2 Bölünmesi:** Kabul edildi.
2. **8 Fiziksel Gemi (Net Rol Adları) + 3 Yer Topu:** Eski `×1.6` döngüsü ve 17 kopya gemi kalkar.
3. **200–500 Gemi Tavanı:** Faz 0d'de Hangar tavanı / fiyat ölçeği / dron sayımıyla kalibre edilir.
4. **Gece Koruması & Çekilme:** Sürüm 1'de işi en az zorlaştıran en sade hâli (Eşik + 60 dk toparlanma + ESCAPE; Hangar Sürüm 2'ye ertelendi).
5. **Aegis Duvarı:** İki taraf da kubbeden geçemez; saldıran kubbeye ateş eder, savunan içeriden dışarıya Aegis harcamadan ateş edebilir; Aegis HP kalibrasyonu mekanik kurulduktan sonra detaylı analiz edilir.
6. **Replay & Görsel:** `5 Hz` Hibrit Keyframe Replay (~80–100 KB) + AAA cilalı 2D/2.5D Taktik Kamera (portrede dikey saha) + 4 mevcut skin eşlemesi.
7. **Tek Değer Ölçüsü & Temiz Dal:** Tüm sistemler tek `A + 2C + 32D` değerine geçer; Faz 0a'dan itibaren `master`'dan temiz worktree açılır.


---

## 7. Faz 0b + Faz 0c Ölçülmüş Kanıtlar Defteri (2026-11-27)

Tüm ölçümler `blindspace-combat-v6` (`feat/combat-2d-core`) üzerinde `@astera/rules/combat2d` çekirdeğiyle alınmıştır (`[MODEL]` tahmini yoktur).

### 7.1 Test & Tip Doğrulaması
- `packages/rules/test/combat2d-core.test.ts`: **8 / 8 geçti** (`B1`, `B2`, `E9`, `E10`, `E11`, `C2`, çok sahipli yığın, `200v200` ayna).
- `packages/rules/test/combat2d-faz0c.test.ts`: **5 / 5 geçti** (`C1` 2 yönlü Aegis duvarı, `C2` `R_EMP + kubbe > R_HARPOON` & EMP'siz kırılım & 60 sn aşırı ısınma, `C3` 3 sabit yer topu kalibrasyonu & `%70` kurtarma, `C4` 5 Hz Hibrit Replay & `attackerVisible` gizleme, `C5` Aegis+taret ayna simetrisi).
- `packages/rules/test/combat.test.ts` (mevcut canlı kurallar): **61 / 61 geçti** (`0` regresyon).
- `pnpm --filter @astera/rules typecheck`: **`0` hata**.

### 7.2 Ölçülen Performans & Replay Boyutu
| Senaryo | Birim Sayısı | Süre (Oyun İçi) | CPU Süresi | ms / Tick | Gzipped Replay |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`200 vs 200` Karışık + 3.000 Aegis** | `400` gemi | `18.47 sn` (`554` tick) | `1.99 sn` (replay dahil) | `3.59 ms` | **`132 KB`** (`94` keyframe, `1.036` olay) |
| **En Kötü Durum `1.000` Dron + `140` Birim** | `1.140` varlık | `34.2 sn` (`1.027` tick) | `4.44 sn` | **`4.33 ms`** | — |
| **`40` Rastgele Ayna + `20` Takaslı Savaş** | `10–35` birim | `0` timeout | — | — | `39/40` DRAW · `20/20` tam ayna |

### 7.3 Ölçülen Aegis HP Kalibrasyonu (`1.200p` Baskın vs `1.000p` Savunma: `2K + 3N + 1B + 2T`)
| Aegis HP | EMP'siz Baskın (`1.200p`) | `2× EMP`'li Baskın (`1.200p`) | Değerlendirme |
| :---: | :--- | :--- | :--- |
| `0` | Saldıran kazanır (`%67` sağ) | Saldıran kazanır (`%92` sağ) | Kubbesiz taban |
| **`600–1.000`** | **Saldıran kazanır (`%33` sağ)** | **Saldıran kazanır (`%67` sağ)** | **İdeal normal gezegen bandı:** EMP şart değil ama kaybı yarıya indirir! |
| **`1.500–3.000`** | Savunan tutar (`%70–100` sağ) | Saldıran kırar (`%42` sağ) | Ağır kale/başkent bandı: EMP kuşatması ödüllendirilir. |

> **Türetilen Kalibrasyon Kuralı:** Normal gezegenlerde `Aegis HP ≈ 0.6×–1.0×` savunma puanı (`1.000p` filo → `600–1.000`, `5.000p` → `3.000–5.000`, `20.000p` → `12.000–20.000`); ağır kale başkentlerde `1.5×–2.5×` bandı.

### 7.4 Ölçülen Yer Topu Sabitlik Kalibrasyonu (`THORN / HARPOON / BASTION`)
- `1.000p` `THORN` (`10` taret) → `1.200p` `SWARM` baskınını ezer.
- `1.200p` karma taret (`3 THORN + 4 HARPOON + 1 BASTION`) → **`1.400p` kör baskını durdurur**, ama eşit bütçeli **`1.200p` akıllı kuşatmaya (`3 EMP + 5 Bombacı + 4 Nişancı`) yenilir**.
- `HARPOON` (`165 HP`, `62` Ray, `8.2` menzil), `THORN` (`195 HP`, `8.5×3` Flak, `3.3` Stealth Radar), `BASTION` (`640 HP`, `320` Kalkan, `8` Zırh, `3.5` Taunt) — hepsi `speed = 0`, Girdap bağışık, çekilmez ve `%70` ücretsiz `defenceSalvage` üretir.


### 7.5 Faz 0d / Sürüm 1 Çekirdek Kuralları (`@astera/rules/combat2d` — Tamamlandı ✅)
- **Sonuç Derecesi & Sadakat ([outcome.ts](file:///home/yildirim/Desktop/Coding/MyProjects/blindspace-combat-v6/packages/rules/src/combat2d/outcome.ts)):** `resolveCombat2DGrade` — Aegis `> 0` iken asla `DECISIVE` vermez (`C13`), çekilen savunanlar hat kaybı sayılır (`≥ %42` → `PARTIAL`, `-15` sadakat; tam temizlik → `DECISIVE`, `-30` sadakat), çekilen/batan saldıran `canLoot = false` (`C7`).
- **V5 `O5` Hedef Sınıfı Yağma (`outcome.ts`):** Canlı `honorChallenge` + `pvpBalanceForTier` + `computeLoot` üstünden `WEAK ×0.25 · EASY ×0.60 · PEER ×1.00 · STRONG ×1.25 · NPC ×1.00`.
- **V5 `O6` Zorba Kellesi ([bounty.ts](file:///home/yildirim/Desktop/Coding/MyProjects/blindspace-combat-v6/packages/rules/src/combat2d/bounty.ts)):** Yalnız `WEAK/EASY` zaferde `%15` kesinti — yağmadan ve enkazdan birebir düşer, **sıfır yeni kaynak basar (`PE-09`)**. `PEER/STRONG` savaşta çekilmeye zorlama veya `≥ %15` kayıpla `%12–%50` doğrusal ödül, ortak saldırıda hasar oranında bölünür (`C21`, `C22`).
- **Kalıcı Gemi Hasarı ([damageLots.ts](file:///home/yildirim/Desktop/Coding/MyProjects/blindspace-combat-v6/packages/rules/src/combat2d/damageLots.ts)):** `≤ %5` HP (`damageBp ≥ 9500`) savaşa girmez (`shipMaintenance.ts` uyumu), yer topları asla hasar lotuna girmez, `SWARM` ölü dronları ucuza diriltilmez (`3/5` dron = `4000 bp` hasarlı paket).
- **`200–500` Ölçek Tavanı, `ESCAPE (3×)` & `60 dk` Toparlanma ([scaleAndEscape.ts](file:///home/yildirim/Desktop/Coding/MyProjects/blindspace-combat-v6/packages/rules/src/combat2d/scaleAndEscape.ts)):** `hangarEntityCapacity` (`Lv 1 = 40 → Lv 15+ = 500` sert varlık/dron tavanı, `200` Sürü = `1.000` dron CPU bombasını önler); `evaluateCombat2DEscape` (`A+2C+32D` `3×` oranı + deterministik dry-run `DECISIVE` + yakıt kontrolü); `RETREAT_RECOVERY_MS = 60 dk`.
- **Doğrulama:** `test/combat2d-s1-rules.test.ts` (**5/5**) + `combat2d-core` (**8/8**) + `combat2d-faz0c` (**5/5**) + canlı `combat` (**61/61**), `escape` (**36/36**), `honor` (**43/43**) = **`158 / 158` geçti**; `pnpm --filter @astera/rules typecheck` **`0` hata**.

---

## 8. Faz 2 Defteri — Devir ve Entegrasyon (2026-11-27'den itibaren)

> Bu bölüm devralan ajanın çalışma defteridir. Her adım bitince §8.5 güncellenir. Mekanik gerçekler için kod ve testler esastır.

### 8.1 Devirde doğrulanan durum (2026-11-27)
- combat2d testleri 29/29 geçiyordu; rules ve web typecheck 0 hata.
- **Lint 70 hata veriyordu** (devir raporunda yoktu; `pnpm verify` kırmızıydı). 2.0'da temizlendi: 8 "koşul hep yanlış" uyarısının hepsi yanlış alarmdı (callback içinde atanan bayrak, `stepCombatSim` sonrası `state.finished`). Davranış değişmedi: golden test (`test/combat2d-golden.test.ts`) hash'leri lint öncesi ve sonrası birebir aynı.
- **Ayna simetrisi tam değil (kayan nokta):** Birebir aynı iki filo, 200 savaşta A 27 / B 28 / beraberlik 145 bitti; taraf değiştirmede sonucun %93'ü tam ayna. Ayrışma işlem sırasından değil, `W − x` ve trigonometri yuvarlamasından doğuyor (ilk sapma tick 279'da 1e-9). **Sistematik taraf avantajı ölçülmedi** (27'ye 28). §2.1/2'deki "tam ayna" kanıt şartı bu anlamda karşılanmıyor; oyuncuya etkisi gizli avantaj değil, kaotik duyarlılık. Faz 5'te daha büyük örneklemle yeniden ölçülecek.
- Ölçülmeyenler: M8 (canlı savaş başına gemi sayısı), VPS'te CPU süresi.

### 8.2 Owner kararları (2026-11-27, Faz 2 öncesi)
1. **Tek kapasite kuralı: canlı HANGAR bulk'u.** Çekirdekteki ayrı `hangarEntityCapacity` (40 + 32/seviye) kalkar. Yeni gemilerin odası Hangar 10 ≈ 500 gemi olacak şekilde ayarlanır (5. maddeyle ~200'e düzeltildi); Sürü 5 dron = 5 kat oda.
2. **Canlıda salt-okuma ölçümü onaylandı** (M8, en güçlü filoların değeri, Hangar seviyeleri) — yalnız SELECT, `default_transaction_read_only = on`. Fiyat ölçeği buna göre seçilir.
3. **Galaksi hızı/kargo/yakıt: mevcut 4 gidiş-dönüş süresine eşleme** (şimdilik; ileride kalibre edilecek): Suikastçı + Sürü 15 dk · Tamir 18 dk · Nişancı, Bombacı, Bozucu, Girdap 20 dk · Kalkan 25 dk.
4. Her doğrulanmış adım `feat/combat-2d-core` dalında ayrı yerel commit; push yok.
5. **Dünya başına ~200 gemi** (Hangar 10 ≈ 200; "daha sonra kalibre edicez").
6. **Fiyat:** karar devralana bırakıldı → plan fiyatı ×1 (100p = 1.000 `A+2C+32D`). Gerekçe: güçlü oyuncunun sınırını Hangar çiziyor; ×2 yalnız oyun başındaki filoyu 1–2 gemiye düşürür.
7. **Savaş araştırmaları Sürüm 1'de kapalı** ("temel yapı otursun, araştırmaya sonra bakarız").

**M8 ölçümü (canlı, salt-okuma, 2026-11-27, EU-1/EU-2 sezonun 30. günü):** iki tarafın savaş gemisi toplamı savaş başına p50 32 · p90 200 · p99 515 · en çok 563. Saldıran p50 18 · p95 140 · en çok 302; savunan p50 6 · p95 242 · en çok 466. En güçlü 6 insan 210–521 gemi tutuyor (1,4M–4,3M değer); medyan insan 6 gemi (~3.000). 236 insan dünyasının 171'i Hangar 1; Hangar 10 yalnız 3 dünyada.

### 8.3 Devralanın kendi kararları
- Yeni motor canlı `BattleResult` sözleşmesini döndüren bir adaptörle bağlanır; yağma, Dominion, Onur, arıza, sadakat ve rapor zinciri değişmeden okur.
- Motor yeni bir ruleset sürümü (22) ile yalnız yeni sezonda açılır; eski sezonlar ve `apps/web/src/arena` dokunulmaz. Sezonlar arası yalnız kayıt ve kozmetik taşındığı için (`game-design.md` "record and cosmetics only") eski filo dönüştürülmez.
- Kargo gemileri canlı kuralı korur: hattın arkasında uçar, kendi tarafında savaş gemisi kaldıkça ateş almaz.
- Fiyatın tek kaynağı canlı `HULLS`/`profileHull` olur; combat2d `SHIP_ECONOMY` ile çift fiyat tutulmaz (BASTION/HARPOON/THORN bugün iki farklı fiyatla duruyor). Yer toplarının canlı fiyatı (eski sezonlar onunla oynuyor) korunur; combat2d onları okur.
- Yeni gemi kimlikleri combat2d'dekilerle aynıdır (`SHIELD`, `SNIPER`, …): adaptörde eşleme tablosu olmaz.
- Yeni gemilerin sınıfı `PHYSICAL`: eski ×1,6 karşı-sınıf mantığını okuyan her yer (forecast, sonda sınıf okuması, `CounterMark` vb.) derleyicide görünür ve bu gemiler için karşı-sınıf göstermez. Seyahat süresi ayrı bir alandır.
- Ruleset 22'de sunulmayan araştırmalar: `STARSHIP_ENGINEERING` (yalnız eski T3/T4 kilidi), `SHIP_POWER`, `SHIP_ARMOR`, `SHIP_SHIELDS`, `EMPLACEMENT_DOCTRINE`. Ödenip hiçbir şey vermeyen proje bırakılmaz.
- Hangar odası gemi başına sabittir (değerden türemez): T4 "oda değerden türer" kuralı bu 8 gemi için owner kararıyla değişir (sayı tavanı + CPU).

### 8.4 Faz 2 adımları
| Adım | İş | Doğrulama |
| :--- | :--- | :--- |
| 2.0 | Lint temizliği, golden test, Faz 0 commit | lint 0 · typecheck 0 · golden aynı |
| 2.1 | Katalog: 8 gemi `HullId`, ruleset 22 kapısı, tek fiyat kaynağı, Hangar odası, M8 ölçümü | katalog testleri, eski ruleset'lerde yeni gemi kurulamaz |
| 2.1b | Çekirdek sınırını yeniden çiz (§8.8) | §8.8 tablosu |
| 2.2 | Adaptör: `Fleet`/`HpDamageLots` ↔ combat2d, `BattleResult` üretimi | sözleşme testleri, kargo kuralı, hasar lotları gidiş-dönüş |
| 2.3 | Sunucu: ruleset'e göre yönlendirme, replay v2 kaydı | sunucu entegrasyon testleri (kendi `_test` DB) |
| 2.4 | Çok sahiplilik: klan desteği + ortak saldırı | yığın başına sonuç testleri |
| 2.5 | ~~ESCAPE (3×)~~ → Sürüm 2 (owner 2026-11-28); ruleset 22 kaçışı kabul etmez | 2.3 testlerinde |
| 2.6 | O5 yağma çarpanı + O6 Kelle | yağma/Kelle testleri, sıfır kaynak basma |
| 2.7 | Çekilme eşiği (DB + API) + 60 dk toparlanma | API ve kural testleri |
| 2.8 | CPU: worker thread + savaş başına varlık tavanı | süre ölçümü |
| 2.9 | Migration | migration testleri |

### 8.4.1 Adım 2.1 kabul ölçütleri (her biri bir test)
- K1. `HULLS`'ta 8 `PHYSICAL` gemi; A/C/D plan fiyatı, değer = maliyet(p) × 10.
- K2. combat2d `SHIP_ECONOMY` 11 türün fiyatını `HULLS`'tan okur; yer toplarının fiyatı eski sezonlardakiyle aynı kalır.
- K3. Hız/kargo/yakıt gidiş-dönüş eşlemesinden: Suikastçı+Sürü 15 · Tamir 18 · Nişancı/Bombacı/Bozucu/Girdap 20 · Kalkan 25 (`hullRoundTrip`).
- K4. Oda: tek varlıklık gemi Hangar 10'a ~200 sığar; Sürü 5 kat oda. Yakıt odadan değil değerden türer (Sürü 5 kat yakmaz).
- K5. `hullOfferedInRuleset`: ruleset ≥ 22 → 8 yeni + lojistik + 3 yer topu; eski 17 savaş gemisi yok. < 22 → 8 yeni yok.
- K6. `researchOfferedInRuleset`: ruleset ≥ 22 → yukarıdaki 5 proje yok.
- K7. Sunucu: sunulmayan gemiyi kurma ve sunulmayan projeyi araştırma reddedilir; klan yardımı sunulmayan gemiyi teklif etmez.
- K8. combat2d'deki ikinci kapasite kuralı (`hangarEntityCapacity`, `validateFleetCapacity`) kalkar; varlık sayımı (2.8 CPU tavanı için) kalır.
- K9. `PHYSICAL` sınıfı için `counterMult` = 1; sınıf okuyan yüzeyler bu gemilere karşı-sınıf göstermez. Silahsız Destek'e (kargo) karşı her silahlı sınıf gibi ×1,6 vurur: eski tablonun "Destek herkesin avı" kuralı korunur.

### 8.5 İlerleme
| Adım | Durum | Commit | Not |
| :--- | :--- | :--- | :--- |
| 2.0 | ✅ | ffe82ed2 | lint 70 → 0; golden test eklendi; `someInRadius` |
| 2.1 | ✅ | a8e6abbd | 8 gemi katalogda; ruleset 22 kapısı (kurma, klan hediyesi, araştırma listesi); taret fiyatı `HULLS`'tan (replay hash'leri yeniden kaydedildi, sim hash'leri aynı); 6 dilde metin; geçici sanat/işaret. rules 1 kırmızı (HEAD'deki bilinen `economy-adjustment`), web 2 kırmızı (HEAD'de de var), ilgili sunucu testleri yeşil |
| 2.1b-1 | ✅ | 4b4840d2 | Lv sistemi, `CUSTOM`/`slots`, `seed`, `baseBlueprints`, blueprint `name/code/cost` çıktı; sim hash'leri aynı, replay hash'leri yeniden kaydedildi (roster'da `level` yok). Not: `shipBp(_state, s)` artık durumu okumuyor; 2.1b-2 bölmesinde doğrudan tabloya bağlanacak |
| 2.1b-2 | ✅ | 4911aea6 | `stepCombatSim` bölündü: `spawn` · `field` (zamanlayıcı/aşırı ısınma, girdap, gizlilik) · `retreat` · `support` · `engage` · `movement` · `projectiles` · `turn` (`ShipTurn`, açı yardımcısı). Kod satır satır taşındı (betik: işaretlerden kes, `continue` → `return`); sim + replay hash'leri birebir aynı. `shipBp(s)` sadeleşti |
| 2.1b-3 | ✅ | 945e0ea6 | `MobileShipTypeId = PhysicalHullId`, `GroundTurretTypeId = GroundHullId` (tip testi). Hasar lotu tipi 2.1b-5/2.1b-9'da canlı `HpDamageLot`'a geçer |
| 2.1b-4 | ✅ | a5924fe8 | Sürü = dron. Katalog dron başına fiyat (168/16, değer 200 = paketin 1/5'i), oda 36, ambar 1/5, yakıt değerden (5 dron ≈ 1 Suikastçı, tavan yuvarlaması ≤ +4). `SWARM_PACK = 5`, `hullBuildBatch`; tersane 5'in katı değilse `BUILD_PACK` (6 dilde metin; 2.1'de unutulan `HULL_NOT_IN_SEASON` metni de eklendi). Motorda `spawnCount` → `drone` bayrağı; paket hesabı, `PHYSICAL_BODIES` ve `as PhysicalHullId` cast'i kalktı. Testlerdeki Sürü sayıları ×5: **sim ve replay hash'leri değişmedi** (davranış birebir). D195 yakıt testi canlı hatla sınırlandı (fiziksel `atk/hp` vekil, B4). **Devir (Faz 4 arayüz):** tersane Sürü adımını 5'er artırmalı, Hangar/filo "N dron" yazmalı |
| 2.1b-5 | ✅ | e270260c | Yaralar gemi gemi girer: `FleetStackInput.wounds: HpDamageLot[]` (canlı tip, `remainderBp` dahil); en yaralı önce, spawner'ın kendi sırasıyla. Savaşamayacak lot / gemiden fazla yara / savaşta olmayan gövde → `RangeError` (eleme canlı `partitionCombatFleet`'in işi). `partitionEligibleCombat2DFleet`, `Combat2DDamageLot`, `COMBAT2D_*_BP` silindi; çıkış lotları da canlı biçimde (`hull`, tam bp + kalan). Golden hash'ler aynı. Ateşsiz savaş yaraları birebir geri verir (test) |
| 2.1b-6 | ✅ | ba85ec6b | Tek doğum yolu, takım bazlı: bir tarafın tüm yığınları liderin (ilk yığın) düzeninde tek filo gibi dizilir (plan §4), her gemi kendi sahibini/yığınını taşır. Düzen artık yığında değil `CombatSimConfig.formations` / `state.formations`; `StackRuntime.formation/slots` kalktı. STANDARD = veri (`STANDARD_GRID`, Sürü/Suikastçı bantları), diğerleri `FORMATION_PRESETS` → bant; tek `SPAWN_ORDER`. Test: 5 düzenin hepsinde ev sahibi+destekçi = aynı gemilerin tek filosu, çakışan koltuk yok. Golden: yalnız multiOwnerJoint ve stealthAndTaunt yeniden kaydedildi; tek yığınlı 4 STANDARD savaş aynı. Not: SPLIT şeritte büyük yarı üst banda gider; birleşik sırada lider önce |
| 2.1b-7 | ✅ | eed243cd | `stackOutcomes(state)` → yığın başına canlı biçim: seyrek `Fleet` `sent/survivors/retreated/losses` + `survivorDamage: HpDamageLot[]` + `retreatTriggeredSec`, giriş sırasıyla. Kurallar testli: `sent = survivors + losses`, `retreated ⊆ survivors` (canlı `activeBattleFleet`), yaralar ⊆ dönenler, yer topu yarası yok, toplamlar motorun gemileriyle birebir. `damageLots.ts` / `extractCombat2DDamageLots` silindi. Fiyat, yağma, iade canlı kuralların işi (2.2 adaptör) |
| 2.1b-8 | ✅ | 4700298b | Tek giriş `simulateBattle(config, { record, attackerVisible })` → `{ result: { summary, stacks }, replay? }`; savaş bir kez koşar, kayıt aynı koşuyu örnekler (`startReplay` / `redactedReplay`). `recordCombatReplay` silindi. Replay'de `summary` kopyası yok, yalnız `durationSec`. Test: kayıt sonucu değiştirmez. Replay hash'leri yeniden kaydedildi; eski biçime çevrilen yeni replay eski hash'i verdi → kareler/olaylar aynı. `createCombatSim/runCombatSim` testler ve kaçış dry-run'ı için açık kalır (dry-run 2.1b-9'da gider). Lab `simulateBattle` kullanır |
| 2.1b-9 | ✅ | 364b6ad0 | Kopyalar silindi: motor notu (`resolveCombat2DGrade`, sadakat 30/15), `evaluateCombat2DEscape` (Sürüm 2), özet değerlemeleri (`value*`, `resources*`), `defenceSalvage` + `groundSalvageFrac`, `fleetResourceCost`, motorun kendi `resourceValue`'su, `SHIP_ECONOMY` (→ `SHIP_VALUE` = rules `resourceValue(HULLS[id])`), `byStack` (→ `result.stacks`), `ResourceCost`. Canlı not iki çözücüden tek `gradeDefence()`'e çıkarıldı (canlı testler aynı, yeni birim testi). O5 → `src/targetClass.ts`, O6 → `src/bounty.ts` (üst seviye); `HONOR_GAIN_FACTOR` adlı sabit (sihirli 500_000 gitti). `scaleAndEscape.ts` → `scaleAndRecovery.ts`. Golden'lar aynı. **2.2'ye devir:** (a) silinen S1-1/R4 senaryoları adaptör testi olarak yeniden yazılır: O1 (çekilen savunan hattan düşmüş sayılır → `standing = survivors − retreated`), saldıranın ayakta gemisi yoksa yağma yok (canlıda kargo 0 zaten), 0v0. (b) **Açık nokta:** canlıda hattı olmayan dünya kalkan dursa da DECISIVE (D173 walkover); 2D'de kubbe fiziksel duvar, motor kopyası kubbe ayaktayken DECISIVE vermiyordu (C13). 2.2'de adaptör `gradeDefence`'e ne verir — kuralı değiştirirse owner'a sorulur. (c) Değer ölçüsü: `gradeDefence` canlı `fleetValue` (A+C+D) okur; tek A+2C+32D geçişi ayrı karar |
| 2.1b-10 | ✅ | bafa6927 | **Gizli kurallar ölçüldü, üçü de kaldırıldı** (owner: "ölç biç tart ve karar ver"). Ölçüm: 40 karışık savaş (20–100 gemi, eşik 0,25/0,5), 37 çekilme. Kazanan hiçbir savaşta değişmedi. Kaçan gemi — taban 899 · çekilme hasar indirimi yok 821 (−%9) · ×0,88 yok 945 · Öncü artçısı yok 925 (artçı kaçışı *azaltıyordu*) · üçü birden yok 880 (−%2). Sonuç neredeyse aynı, kural tek cümle: **"filon gücünün (can + kalkan) %X'ini kaybedince çekilir; çekilen gemi her gemi gibi hasar alır."** Ölçüm betiği: scratchpad `b10/zz-hidden-rules.test.ts` (geçici). Golden: yalnız multiOwnerJoint ve retreatAndWounds yeniden kaydedildi. Kalan motor-içi davranış: süre dolunca kazanan = kalan değer → efektif HP → Aegis (aşırı ısınma yüzünden nadir); Faz 4 rapor metni bunu söyler |
| 2.1b-11 | ✅ | 3f6a46fa | Lab görsel kontrolü (350×812, DPR 2, Playwright, vite :5188): 3 ön ayar açılıyor, konsol hatası yok; dronlar tek tek, 200v200 + Aegis duvarı, çekilme sonu paneli (Sağ 7/12, 🚀7, kayıp gemi sayıları) tutarlı. 200v200 replay ham 474 KB (gzip < 150 KB testi yeşil). Görüntüler scratchpad `b11/` (geçici). **2.1b tamam → sıradaki 2.2 adaptör** |
| 2.2a | ✅ | 9ab82fc6 | Motor istatistikleri (fizik aynı, golden aynı): gemi `hullDamageDealt` → `stackOutcomes[].hullDamage` (canlı `hullDamage`); Aegis `absorbedWhileArmed` (tick başında tarafın ayakta gemisi varken kubbenin emdiği normal ateş; EMP bonus yanması sayılmaz — canlıda Nullifier bonusu gibi) → `summary.teams.B.aegisAbsorbedWhileArmed` (Onur `shieldProtectedArmed`). `applyAegisDomeHit(normal, empBonus)` |
| 2.2b | ✅ | fbe6ce7e | `src/physicalBattle.ts` `resolvePhysicalBattle(stacks, line, shield, { formations, retreatThresholds, record, attackerVisible })` → `{ result: BattleResult, replay? }` (§8.9 tasarımı). 11 sözleşme testi `test/physical-battle.test.ts`: korunum + toplamlar, eski gemi/saldırıda yer topu `RangeError`, kargo hat arkası (kazanırsa sağ, son silahlı düşerse kayıp), ≤%5 savunan evde / saldıran hat arkasında yarasıyla döner, walkover DECISIVE, çekilen savunan hattan düşer (O1, kesin senaryo), 0v0 + savaşamayan saldırı REPELLED, dalga başına `hullDamage`, yara gidiş-dönüş, kayıt aynı sonucu verir. **(b) kapandı, owner sorusu yok:** kubbe 60 sn sonra aşırı ısınmayla söner (E9), yani gemisiz dünya saldıran ayakta kaldıkça her zaman düşer = canlı D173 walkover; adaptörde kubbe koşulu yok. Rules tam takım: bilinen economy-adjustment + paralel yükte dalgalı `power-range` (tek başına 2/2 yeşil) |
| 2.3a | ✅ | 05249a85 | Eski `resolveBattle` fiziksel gemi görürse adıyla `RangeError` (önce `undefined` ile çöküyordu, test kanıtladı). `escapeAllowed` ruleset 22'de her duruşta `false`. **Faz 4'e:** duruş ekranında kaçış anahtarı ruleset 22'de gizlenmeli (sunucu zaten okumuyor) |
| 2.3b | ✅ | 0826ddc6 | `RaidInput.physical?: PhysicalBattleOptions` (var = ruleset 22) → `resolvePhysicalBattle(stacks, [host, ...destek], kalkan)`; `escape` ya da v1 `recording` ile gelirse `RangeError`; `RaidResolution.replayV2?`. Test: doğrudan adaptörle aynı sonuç |
| 2.3c | ✅ | (bu commit) | rules `PhysicalReplayData` (`replay: CombatReplayV2` + v1'in owners/result/environment/aegisCapacity/defenceOffline/control; escape yok). Sunucu: `prepareBattleReplay(..., { physical: true })` v1 kaydı açmaz (erişim politikası ve takma adlar aynı, TOO_LARGE aynı); `buildPhysicalReplay` roster'daki `ownerId`/`stackId`'yi takma adla değiştirir, tanımadığı yığında hata; `persistBattleReplay({ physical })`. `battle_replays.data` tipi birleşim (jsonb, migration yok). Replay hep tam kaydedilir; saldıranın göremeyeceği okuma anında v1 gibi `INSUFFICIENT_FORCE` ile kesilir (adaptörün `attackerVisible` seçeneği sunucuda kullanılmaz) |

### 8.9 Adım 2.2 — adaptör tasarımı (2026-11-28, kodlamadan önce yazıldı)
**Bulgu (canlı kural, owner sorusu değil):** canlı rastgele savaşta not `active = canlı && !çekildi` ile hesaplanır → çekilen savunan hattan düşmüş sayılır (V5 O1 zaten canlı). Hattı olmayan dünya kalkan dursa da DECISIVE (D173 walkover) — canlı kural aynen kullanılır, değişiklik yok.

**Giriş:** `resolvePhysicalBattle(stacks: JointAttackerStack[], line: DefenderStack[], shield, options{ formations?, retreatThresholds?, record?, attackerVisible? })` → `{ result: BattleResult, replay? }`. Ruleset 22'de bakım hep açık, HP kesin (precise); rng/tempo yok.
- Fiziksel 8 gemi + yer topları motora girer; eski savaş gemisi gelirse `RangeError` (kapı sızdırmışsa hata görünür olsun).
- Savunan: canlı `partitionCombatFleet` (≤%5 gemi evde, savaşa girmez; `sent` = eleme sonrası, canlıdaki gibi).
- Saldıran ≤%5 gemi + tüm `SUPPORT` gövdeler (kargo, toplayıcı) = **hat arkası**: canlıda kargo tarafın son silahlısı düşene kadar korunur. 2D karşılığı: tarafın sonunda ayakta (canlı, çekilmemiş) silahlı gemisi yoksa VE karşı tarafın ayakta silahlısı varsa (savunan için ayrıca kubbe 0) hat arkası kaybedilir; yığın çekildiyse ve kaçan gemisi varsa hat arkası onunla kaçar (`retreated`). Sapma (bilinçli, basit): canlıda ≤%5 saldıran gemisi hedef olur ama ateş etmez; 2D'de hat arkasında durur.
- Çıkış alanları: yığın başına `sent/survivors/retreated/losses/lossValue/survivorDamage` (+ saldırana `hullDamage` = gövdeye inen hasar, kalkan/Aegis hariç); not = `gradeDefence(fleetValue(savunan başlangıç), savunan ayakta, kalkan, saldıran savaşamıyorsa)`; `defenceSalvage` = canlı `COMBAT.defenceSalvage`; `defenderLossValue` iade düşülmüş; `shieldLeft`; `shieldProtectedArmed` = silahlı savunan ayaktayken kubbenin emdiği (Onur Aegis payı); `rounds: []` (rapor 2D replay'den, 2.3); `attackerCombatSurvivors`, `*RetreatDamage`, birleşik `attackerDamage/defenderDamage`.
- Motor eklemesi (yalnız istatistik, golden'ı değiştirmemeli): gemi başına `hullDamageDealt`, Aegis'e `absorbedWhileArmed`, `stackOutcomes`'a `hullDamage`.
- **Faz 3'e:** amiral `hullMult`/`damageMult` (Y9) ve diğer `CombatSide` çarpanları ruleset 22'de okunmuyor — sızıntı listesine eklendi.

### 8.10 Adım 2.3 — sunucu yönlendirmesi + replay v2 (2026-11-28, kodlamadan önce)
**Bulgular:** dünya saldırısı (`worker/handlers.ts`) ve klan savaşı (`clanWarSettlement.ts`) savaşı `resolveRaid` (rules/escape.ts) üzerinden çözer; nötr, korsan, anıt ve başlangıç galaksisi doğrudan `resolveBattle` çağırır. Replay v1 (`BattleReplayData`) `battle_replays.data` jsonb'de; oyuncu ve görev kimlikleri takma adla (`ATTACK:P1`, `ATTACK:S1`) saklanıyor. `CombatReplayV2.roster` ise `ownerId` (oyuncu) ve `stackId` (görev) açık taşıyor → v2 de takma adla saklanmalı.
**Alt adımlar:**
- 2.3a rules: eski `resolveBattle` fiziksel gemi görürse `RangeError`; `escapeAllowed` ruleset 22'de hep `false` (kaçış Sürüm 2).
- 2.3b rules: `resolveRaid({ physical })` → `resolvePhysicalBattle`; `escape` + `physical` birlikte gelirse hata; sonuç `replayV2?` taşır.
- 2.3c rules+server: `PhysicalReplayData` (v1 kabıyla aynı alanlar, `replay: CombatReplayV2` takma adlı) + `persistBattleReplay` v2'yi yazar; `data` jsonb aynı sütun (migration yok). Web `battleReplayResponseSchema` v2'yi bugün reddeder → **Faz 4'e:** oynatıcı v2'yi okur (ruleset 22 sezonu Faz 4'ten önce açılmaz).
- 2.3d server: dünya saldırısı + klan savaşı ruleset'e göre yönlenir; kendi `_test` DB'siyle entegrasyon testi (rapor, yağma, replay v2 satırı).
- **NPC yolları (nötr, korsan, anıt, başlangıç) Faz 3'e:** filoları eski gemi; Faz 3 filoları 8 gemiye çevirirken yönlendirme de orada eklenir. O zamana kadar 2.3a koruması karışık savaşı açık hatayla durdurur.

### 8.6 Adım 2.1 notları ve sonraki adımlara devredilenler
**Owner kararları (2026-11-27):** `SHIELD` oyuncuya **Öncü / Vanguard**, `REPAIR` **Şifacı / Medic** adıyla görünür ("Kalkan" gemi kalkanı ve Aegis ile, "Tamir" Tamirhane ile çakışıyordu). Kimlikler değişmedi. Diğer adlar: Nişancı/Sniper, Suikastçı/Assassin, Sürü/Swarm, Bombacı/Bomber, Girdap/Vortex, Bozucu/Disruptor.

**Geçici olanlar (Faz 4 değiştirir; ruleset 22 sezon açılmadan oyuncu görmez, çünkü her sezon `MULTI_WORLD.rulesetVersion` ile kuruluyor):**
- Sanat: 8 gemi en yakın eski gemiden ödünç alır (`apps/web/src/ui/fleet-v2-assets.ts`: Öncü←Rampart, Nişancı←Pike, Suikastçı←Viper, Sürü←Dart, Bombacı←Talon, Şifacı←Warden, Girdap←Sentinel, Bozucu←Nullifier).
- Sınıf işareti: `PHYSICAL` düz kare (`c-ph`, `class_physical`, `PhysicalIcon`). Rütbe rozeti yok (tier yok).
- Tersane bandı: `HULLS_BY_FAMILY.PHYSICAL` var ama `FLEET_FAMILY_ORDER`'da yok; tersane ve fırlatma listesi bu gemileri henüz göstermez.
- Testler: katalog genelindeki sanat/poz/tersane/fiyat merdiveni/tempo/rastgele savaş testleri canlı hatla sınırlandı (`apps/web/test/liveLine.ts`, `packages/rules/test/fixtures/liveLine.ts`). Fiziksel hattın kuralları `combat2d-catalog.test.ts`'te. Faz 4 sanat gelince web testlerini bütün kataloğa geri genişletir.
- Galaksiler arası konvoy dizilimi (`intergalactic-convoy`) fiziksel gemiler için yuva taşımıyor.

**2.3'e:** Eski çözücü (`randomBattle.ts` sınıf havuzları) `PHYSICAL` gemi alırsa çöker. Kapı bu gemileri eski sezona sokmuyor; 2.3'teki yönlendirme ruleset 22 savaşını combat2d'ye vermeli ve eski çözücüye fiziksel gemi gelirse açık bir hata fırlatmalı.

**Faz 3'e — eski gemi ruleset 22 sezonuna sızmasın:** korsan filoları, başlangıç paketleri, donanma paketleri, ele geçirilen gemi, galaksiler arası konvoy, komutan taşıma (`commanderTransfer.ts`), botların tersane kararları (bugün eski gemi seçer → ruleset 22'de `HULL_NOT_IN_SEASON` alır). Sonda ruleset 22'de gemi türü istihbaratını okumalı (bugün `classReading` `PHYSICAL`'ı atlıyor).

**Faz 5 kalibrasyonuna:** taret fiyatı canlı fiyata geçti (THORN 90p, HARPOON 180p, BASTION 360p); §7.4'teki karma savunma artık 1.350p, oradaki denge iddiaları yeniden ölçülmeli. Oda 36/gemi ile Hangar 1 = 2 gemi, L3 = 13, L5 = 43, L8 = 122, L10 = 201: oyun başı filosu küçük. Çekilmede gizli 0,88 katsayısı var (2.7'de bakılacak). Simülasyon DB işlemi içinde koşacak (CPU riski, 2.8).

**HEAD'den kalan, dokunulmayanlar (bildirildi):** `de/data.ts` Destek adı `'-Unterstützung'` (baştaki tire); web `type-scale` (wiki CSS) ve `v2/icons` (`i-clan` sembolü yok) kırmızıları; rules `economy-adjustment` kırmızısı.

### 8.7 Adım 2.1b — çekirdek sınırını yeniden çiz (owner onayı 2026-11-28: "baştan kurmamız gereken her şeyi baştan kurmalıyız")
**Hedef yapı:** motor = yalnız fizik simülasyonu. Girdi: canlıdaki gibi lot bazlı hasar. Çıktı: oyuncu (yığın) × gemi türü bazında gönderilen / kalan / kaçan / kaybedilen ve kalanların hasar lotları. Not (grade), yağma, kaçış, taret hurda iadesi, değerleme tek yerde: canlı hesap zinciri. O5/O6 oraya eklenir. Tek savaş girişi sezon kuralına göre motoru seçer; çağıranlara `rs >= 22` dağılmaz. Aynı sözleşme testleri iki motorda koşar.

**Bulgular (2026-11-28, kodda doğrulandı):**
- B1 Kopya kurallar: `combat2d/outcome.ts` (grade, sınıf yağması, `computeCombat2DLoot`), `scaleAndEscape.ts` (`evaluateCombat2DEscape`), `TeamSummary.defenceSalvage` (%70 taret iadesi), `resourcesInitial/Lost` değerlemesi motorun içinde. Canlıda karşılıkları var → silinecek/taşınacak.
- B2 Yara ortalaması: `damageLots.ts` `partitionEligibleCombat2DFleet` tür başına ağırlıklı ortalama HP (`initialHpFraction`) üretiyor; 5×%10 + 5×tam → 10×%55. Yanlış. Motor girdisi lot bazlı başlangıç HP almalı.
- B3 Eksik çıktı: `StackSummary` yalnız toplam adet/değer; yığın × tür kayıp ve hasar lotu yok. Motor `stackOutcomes` gibi bir çıktıyı kendisi üretmeli.
- B4 (benim 2.1) `profilePhysicalHull` atk/hp değer vekili sahte sayı; eski kodda okuyanlar (güç tahmini, sonda güç aralığı `power-range`, bot gücü, `combatValue`?) ruleset 22'de anlamsız sonuç verir. 2.2'de gerçek ölçüyle değiştirilecek; okuyanların listesi çıkarılacak.

**Denetim ilerlemesi (modül modül):** types · constants · grid · engine · targeting · damage · aegis · replay · summary · damageLots · outcome · scaleAndEscape · bounty · index — durum aşağıda tutulur.


**Denetim — types.ts + constants.ts (2026-11-28):**
- B5 **Gemi seviye sistemi Sürüm 1'de yok ama motora bağlı.** Plan §1 tablosu ve §5: "`Lv 1–10` gemi gelişimi & kilometre taşları" **Sürüm 2**. Kodda: `levels` her yığında, `resolveBlueprintForLevel`/`resolveStackBlueprints`/`defaultShipLevels`, `SHIP_MILESTONES` (Türkçe metin), `unitEntityWeight(type, level)` (Lv10 Sürü 6 dron), replay'de `level`. → Sürüm 1'den çıkarılmalı (silme için owner'a madde madde sorulacak; bkz. "silmeden önce sor" kuralı).
- B6 Motorda sunum/ekonomi: blueprint `name` (Türkçe "Kalkan", "Tamir" — artık i18n'de Öncü/Şifacı), `code`, `cost` (HULLS değerinin kopyası); `fleetResourceCost` + kendi `resourceValue`'su (rules'taki `resourceValue`'nun kopyası); `groundSalvageFrac 0.7` (canlı `defenceSalvage` kopyası). → motordan çıkar, tek kaynaktan oku.
- B7 `ShipTypeId`/`MobileShipTypeId`/`GroundTurretTypeId` kendi birleşimleri; 2.1'den beri `PhysicalHullId | GroundHullId` var. → takma ad yap, iki tanım kaymasın. `FleetCounts` 11 alanlı yoğun kayıt; canlı `Fleet` seyrek. Adaptör tek yerde çevirir.
- B8 `FormationPresetId 'CUSTOM'` + `slots` geçersiz kılma: özel 3×3 tahta Sürüm 2. Sürüm 1 yalnız hazır düzen alır → giriş yalnız preset id.
- B9 `createStackInput` içinde `{} as Record<...>` cast'i (CLAUDE.md: cast yasak).
- **Plan maddesi, adım listesinde yok:** §3.1/§6.7 "tek değer ölçüsü A+2C+32D'ye geçiş" (Onur, Dominion, derece, hedef sınıfı). Hangi adımda ve yalnız ruleset 22'de mi? → 2.2 öncesi karar.
- **Plan maddesi, açık tasarım:** §3.1 "Sürü'de ölü dronlar ucuza diriltilmez" — Sürü paketi (5 dron) kısmi kayıpta envanterde ne olur? Hasar lotu tasarımında (2.1b) çözülecek.

**Denetim — engine.ts (2026-11-28):**
- B10 **Çok sahipli doğum hatası (deneyle doğrulandı):** `spawnStackShips` her yığını kendi adedinden bağımsız yerleştiriyor. Aynı taraftaki 2 yığın (ev sahibi + klan desteği, 6'şar gemi) → ikinci yığının 6 gemisinin 6'sı birincinin tam üstünde doğuyor (STANDARD ve WING_PINCER). Aynı 12 gemi tek yığında 12 ayrı noktada. Klan destekli savaş, aynı gemilerle tek filodan fiziksel olarak farklı oynuyor. Plan §4: "destekçiler ev sahibinin hazır düzenine yerleşir" → **doğum takım bazında yapılmalı** (takımın tüm yığınları birlikte dizilir, gemi sahibini taşır). Deney betiği: scratchpad `overlap.ts` (geçici).
- B11 İki ayrı doğum yolu: STANDARD için elle yazılmış rol yerleşimi, diğer 4 düzen için "3×3 sektör" yolu. Tek yol olmalı (düzen = tür başına derinlik/şerit tablosu).
- B12 Plan §2.1/4 motoru `movement / weapons / retreat` modüllerine bölmeyi istiyordu; yapılmamış: `stepCombatSim` ~1.050 satır tek fonksiyon (hareket, destek, kuşatma, ateş, kaçış, çarpışma, mermi çözümü). Golden test korumasında davranış değiştirmeden bölünecek.
- B13 `seed` hiçbir yerde kullanılmıyor (motorda rastgelelik yok; deterministik). Alan ölü → kaldır ya da belgele.
- B14 Performans (2.8'e): mermi dizisinden döngü içinde `splice` (çok mermide O(P²)); her tick 2–3 kez `rebuildSpatialGrid`.
- İyi olanlar (korunur): iki fazlı tick, `SimContext` (modül durumu yok), olayların kanonik sıralanması, aşırı ısınmayla kesin bitiş, iki yönlü Aegis duvarı, kazanan = kalan değer → efektif HP → Aegis.

**Denetim — damage · summary · damageLots · outcome · scaleAndEscape · bounty · replay (2026-11-28):**
- B15 **Sürü dronları diriliyor (plan §3.1'e aykırı):** çıkışta 5 dronun 3'ü kalan paket "1 paket, %40 hasar" olur (`extractCombat2DDamageLots`); sonraki savaşa girişte bu paket **5 dron × %60 can** olarak doğar (`initialHpFraction` tür ortalaması). Ölü 2 dron yeniden ateş eder, yeniden hedef olur. Onarım da canlı `shipRepairInvoice` ile hasar payı × `pct` öder → ölü dron tam bedelini ödemez. **Owner kararı gerek:** envanter birimi dron mu (her dron normal gemi; paket yalnız satın alma birimi) yoksa paket mi (ölü dron sayısı ayrı tutulur)? Öneri: dron. Bütün `spawnCount` özel durumları (oda ×5, varlık ağırlığı, özet, paketleme) kalkar.
- B16 `Combat2DDamageLot {type,count,damageBp}` canlı `DamageLot {hull,count,damageBp}` (+ `HpDamageLot.remainderBp`) ile aynı şeyin kopyası. Tek tip: canlı `HpDamageLot`.
- B17 **Not (grade) iki kural:** canlı `combat.ts:778` (DECISIVE = savunan hattı 0 gemi ve kalkan 0; PARTIAL = `COMBAT.partialThreshold` 0,42; değer `fleetValue` = A+C+D) ↔ `outcome.ts` (`partialLineLossThreshold` 0,42 kopyası; değer A+2C+32D; çekilen savunan "temizlendi" sayılır (O1); saldıranın ayakta gemisi yoksa yağma yok; ayakta tek taret varsa DECISIVE yok). Tek not fonksiyonu olmalı; farklar owner kararıyla seçilir (O1 onaylı). Sadakat 30/15 de `outcome.ts`'te kopya.
- B18 **Kaçış kuralı owner kararına aykırı:** `evaluateCombat2DEscape` saldıran değeri ≥ 3 × savunan *kaynak değeri* bakıyor (+ Aegis'i `aegisValuePerHp` uydurma katsayısıyla değere çeviriyor). Canlı `ESCAPE` (constants.ts:2463, owner K3 2026-10-25): "3× **eşleşme gücü**, kaynak değeri değil — karşı-sınıf duvarını aşırı güçlü sayıyordu". Ruleset 22'de karşı-sınıf yok; "eşleşme gücü" fiziksel gemiler için tanımlı değil (bkz. B4). Kuru deneme (dry-run) simülasyonu DECISIVE bekçisi olarak kalabilir ama CPU'yu 2 katına çıkarır (2.8). **Owner kararı gerek (2.5'ten önce).**
- B19 `recordCombatReplay` kendi simülasyonunu kurup koşuyor ve yalnız replay döndürüyor; sunucu sonucu için durumu da istiyor → ya iki kez koşar ya özetle yetinir (eksik, B3). Tek giriş: `simulateBattle(config, { record })` → `{ sonuç, replay? }`. Replay `summary` olarak motor özetini gömüyor (rapor formatı motor iç yapısına bağlanıyor) ve `level` taşıyor (B5).
- B20 `bounty.ts` (O6, owner onaylı) ekonomi kuralı; motor klasöründe duruyor. Kaynak basmama özenli yazılmış, mantığı korunur → `packages/rules/src/` üst düzeyine, canlı yağma zincirinin yanına taşınır. `classifyTargetClass` Onur iç değerine sihirli sayıyla bağlı (`gainFactor === 500_000`) → Onur'dan adlandırılmış bir değerle okunmalı.
- B21 Gizli kurallar (oyuncu görmüyor, plan belgesinde yok; owner'a gösterilecek): çekilen gemi **%50 hasar alır** (Girdap'ta %70) (`damage.ts` "Retreat Warp Field"); çekilme eşiği hesabında yaralı gemi kaybı **×0,88** sayılır; Öncü "artçı" kuralı (canı %45'ten fazlaysa 1,25 sn geride kalıp ateş eder); kazanan = kalan değer → efektif HP → Aegis.
- targeting · aegis · grid: fizik, mantık olarak korunur; 2.1b bölme sırasında yeniden okunur.

**2.1b için owner'a sorulacaklar (toplu):** (1) Sürüm 1'den silinecekler, madde madde: gemi seviyesi sistemi (B5), `CUSTOM` düzen (B8), motor içi not/yağma/kaçış/iade/değerleme kopyaları (B1, B17, B18), `Combat2DDamageLot` (B16), `seed` (B13). (2) Sürü envanter birimi (B15). (3) Ruleset 22 kaçış kuralı (B18). (4) Not farkları (B17). (5) Gizli kurallar korunsun mu, oyuncuya gösterilsin mi (B21). (6) Tek değer ölçüsü geçişi hangi adımda (§3.1).

**Owner cevapları (2026-11-28):**
1. **Sürü: envanter birimi dron.** Her dron normal gemi gibi yaşar, hasar alır, ölür. Tersane 5'li paket satar; Hangar/filo "15 dron" yazar. `spawnCount` ve paket hesabı kalkar. (Oda 36/dron → 5'li paket 180, bugünkü ile aynı; fiyat ve yakıt dron başına 1/5.)
2. **ESCAPE Sürüm 2'ye bırakıldı.** Ruleset 22'de kaçış yok; eski sezonlarda canlı ESCAPE aynen sürer. → 2.5 adımı Sürüm 1'den çıktı. 2.3: sunucu ruleset 22'de kaçış duruşunu yok sayar/kabul etmez. Faz 4: ruleset 22'de kaçış seçeneği gösterilmez. `evaluateCombat2DEscape` silinir (Sürüm 2 sıfırdan, owner K3 "eşleşme gücü" ilkesiyle tasarlanır).
3. **Gizli kurallar (çekilme %50 hasar, Öncü artçısı, ×0,88): "sen ölç biç tart ve karar ver".** → 2.1b-10'da ölçülüp karar verilir; karar ve ölçüm buraya yazılır.
4. **"Gereksizleri sil, gerekli olanlar Sürüm 2'ye bırakalım."** Yorumum (geri alınabilir): kopyalar ve ölü alanlar silinir; Sürüm 2'de gerekecek olanlar (Lv 1–10 + kilometre taşları, `CUSTOM` düzen) Sürüm 1 motorundan çıkarılır, ölü kod olarak bekletilmez; asıl uygulamaları git'te durur → **Sürüm 2 arşivi: commit `ffe82ed2`, `packages/rules/src/combat2d/constants.ts` (`resolveBlueprintForLevel`, `SHIP_MILESTONES`, `defaultShipLevels`) ve `createStackInput` `slots`/`CUSTOM`.** Sürüm 2 bunları oradan geri alır.
5. Tek değer ölçüsü (A+2C+32D) geçişi: **yalnız ruleset 22** (O4: süren sezonun kuralı değişmez). Benim kararım; 2.2'de uygulanır.

### 8.8 Adım 2.1b alt adımları (her biri test → kod → test → commit)
| Alt adım | İş | Doğrulama |
| :--- | :--- | :--- |
| 2.1b-1 | Sürüm 1 dışı olanları çıkar: Lv sistemi, `CUSTOM`/`slots`, `seed`, blueprint `name/code/cost` | golden sim hash'leri aynı (hepsi Lv1, hazır düzen) |
| 2.1b-2 | `stepCombatSim`'i modüllere böl (doğum, çekilme, destek, hareket, ateş, mermi, ayrışma) | golden sim + replay hash'leri aynı |
| 2.1b-3 | Tipleri birleştir: `ShipTypeId` = `PhysicalHullId \| GroundHullId`; hasar = canlı `HpDamageLot` | typecheck, golden aynı |
| 2.1b-4 | Sürü = dron (katalog, oda, fiyat, yakıt, motor) | katalog testleri (K1–K4 güncellenir), golden yeniden kaydı + açıklama |
| 2.1b-5 | Lot bazlı yara girişi (ortalama yok) | 5×%10 + 5×tam testi; ≤%5 savaş dışı |
| 2.1b-6 | Takım bazlı tek doğum yolu (B10, B11) | çok yığın = tek yığın yerleşim testi; golden yeniden kaydı |
| 2.1b-7 | Motor çıktısı: yığın × gemi gönderilen/kalan/çekilen/kaybedilen + kalanların `HpDamageLot`'u; ekonomi özetten çıkar | korunum testleri (hiç gemi kaybolmaz/doğmaz) |
| 2.1b-8 | Tek giriş `simulateBattle(config, { record })` → `{ sonuç, replay? }`; replay'den `level` ve motor özeti çıkar | replay testleri |
| 2.1b-9 | Kopyaları sil (`outcome.ts` not/yağma, kaçış, iade, değerleme, `damageLots.ts`); O5 + O6 (`bounty.ts`) rules üst düzeyine taşınır, Onur'a adlı değerle bağlanır | O5/O6 testleri taşınır ve geçer |
| 2.1b-10 | Gizli kuralları ölç ve karar ver (B21) | ölçüm tablosu buraya |
| 2.1b-11 | Laboratuvar (`?combat2d=1`) yeni yapıyla çalışır | görsel kontrol |
