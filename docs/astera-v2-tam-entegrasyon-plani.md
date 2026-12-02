# Astera v2 — Tam Entegrasyon Planı *(Rev 3 — Tam Devir / Handoff Sürümü)*
**Yarı-Cosy Uzay Üssü · Clash of Clans Grid & Ekonomi · 1–3–5 dk Galaksi Uçuşu + Canlı 2D Drop + Filo vs Filo Muharebe**

> [!IMPORTANT]
> **Bu belge tamamen kendi kendine yeten tek kaynak devir (handoff) dokümanıdır.** Önceki sohbetleri hiç görmemiş bir geliştirici veya soğuk bir agent, yalnızca bu belgeyi ve referans verilen repo kurallarını okuyarak Astera v2'nin amacına, tüm kesinleşmiş tasarım kararlarına, Clash of Clans'tan birebir alınacak vs Astera'ya uyarlanacak mekaniklere, teknik mimariye, kritik tuzaklara ve Faz 0–7 uygulama sırasına eksiksiz hâkim olabilir.

---

## 0. Soğuk Agent / Geliştirici İçin Hızlı Devir Brifingi

### 0.1 Vizyon ve Amaç (60 Saniyelik Özet)
Mevcut **Astera Online** (`master @ 1fcab49d`), sezonluk sıfırlanan, çoklu kolonili, 25 gemili RPS (`×1.6`) döngüsüne, Savaş Gücü hesaplayıcısına ve yüksek stresli OGame benzeri mekaniklere (Aegis, Ay patlatma, Radyasyon, Koloni Arızaları, Sadakat Fethi) sahip bir uzay strateji oyunudur.

**Astera v2'nin amacı**, oyunu **yarı-cosy ama rekabetçi** bir çizgiye taşımaktır:
1. **Tek Kalıcı Ana Gezegen Grid Üssü:** Oyuncu Clash of Clans gibi yerleştirilebilir, duvarlı, yükseltilebilir tek ana üssünü kurar; üssü asla fethedilmez ve sezon sonunda **sıfırlanmaz**.
2. **Savaş Gücü Yok:** `matchupPower / powerRange` kalıcı olarak kaldırılır. Oyuncu rakibe "kazanır mıyım" rakamıyla değil, **üssün düzenini gözle okuyarak** karar verir.
3. **Clash of Clans Ekonomisi & Kilit Ağacı:** Depo, rafineri, üretim hızları, bina yükseltme süreleri, Komuta Merkezi (= Town Hall) kilit açılımı, Kışla/Hangar barınma alanı, `1→5` İnşaat Dronu (Elmas/Zümrüt ile), ganimet tavanları ve KM farkı cezası doğrudan **Clash of Clans Wiki** modelinden alınır.
4. **Bizim 2D Fiziksel Savaş Motorumuz — Çift Mod:**
   - **`BASE_SIEGE` (`Filo vs Filo + Üs`):** `1–3–5 dk` kısa galaksi uçuşu → yörüngeye varınca `2–3 dk` **gerçek zamanlı canlı parmakla gemi bırakma (CoC Drop)** → 8 öz uzay gemimiz + üs binaları + enerji duvarları + 5 kule + 3 gizli tuzak + **savunanın üs garnizon filosu** gerçek 2D fiziksel motorla çarpışır!
   - **`FLEET_VS_FLEET` (Açık Uzay):** Anıt savaşları, korsan filoları ve açık uzay çatışmaları için saf 2D filo savaşı aynı motor çekirdeğinde hazırdır.
5. **Yarı-Cosy Kayıp & Geri Dönüş Dengesi:** Üs binaları, kuleler, duvarlar ve tuzaklar savaş sonrası **ücretsiz otomatik onarılır**; ancak **hem saldıranın hem savunanın savaşta ölen gemileri gerçek kayıptır (yeniden üretilir)**. Savunan ağır hasarda **8 saat Kalkan + 6 saat `×2` Üretim Boost'u**, hafif-orta hasarda **4 saat Kalkan** kazanarak güvenle toparlanır.

### 0.2 Çalışma Alanı, İzolasyon ve Mevcut Varlık Haritası
> [!CAUTION]
> **Mevcut canlı Astera reposuna (`/home/yildirim/Desktop/Coding/MyProjects/blindspace`, dal `master`) TEK SATIR DOKUNULMAZ!** Tüm Astera v2 çalışması temiz izole bir worktree ve ayrı geliştirme/staging veritabanında yürütülür; gerekirse eski canlı oyundan sıfır kayıpla devam edilebilir.

| Kaynak / Yol | Rolü | Ne Yapılacak? |
| :--- | :--- | :--- |
| `/home/yildirim/Desktop/Coding/MyProjects/blindspace` (`master @ 1fcab49d`) | Canlı Astera v1 (son migration: `0275_rift_hour.sql`) | **Salt okunur referans.** Faz 0'da buradan yeni worktree açılır: `git worktree add ../blindspace-astera-v2 -b feat/astera-v2 master`. |
| `/home/yildirim/Desktop/Coding/MyProjects/blindspace-combat-v6` (`feat/combat-2d-core`) | Hazır ve doğrulanmış saf 2D filo motoru (`packages/rules/src/combat2d/*`, `169/169` test yeşil, `0` tip hatası) + `?combat2d=1` web replay laboratuvarı | **Motor başlangıç noktası.** `packages/rules/src/combat2d/*` (8 gemi rolü, 2 fazlı simetrik tick, `SpatialGrid`, `SimContext`, yönlü kalkan, EMP/Girdap/Bombacı/Tamir/Suikastçı fiziği) `blindspace-astera-v2`'ye aktarılıp `Int32` sabit-noktalı + `BASE_SIEGE` yetenekleriyle genişletilir. *(Not: eski `scaleAndEscape.ts`'teki yapay `200-500` sınırı ve `aegis.ts` v2'de kullanılmaz.)* |
| `/home/yildirim/Desktop/Coding/MyProjects/blindspace/CLAUDE.md` ve `apps/web/CLAUDE.md` | Zorunlu mühendislik & tasarım kuralları | **Her fazda zorunlu:** TDD (§3), `tools/heavy.mjs` sıralı çalıştırma, Node heap ≤ `3 GiB` (lint ≤ `5 GiB`), `any` yasak + Zod doğrulama, `350px` mobil-öncelikli, `src/game-ui/` UI kiti zorunlu, 3 satırlık VFX briefi (glow/hale yasak), **botların oyuncu gibi görünmesi kilitli kuralı (§1)**. |
| `~/Desktop/Coding/MyProjects/game-dev-handbook/` | Oyun tasarım & mühendislik el kitabı (`CLAUDE.md §4.1`) | Kullanılan ilkeler: `DF-01, DF-03, DF-04, DF-05, DF-06, DF-09, DF-12` · `PE-01, PE-02, PE-06, PE-08, PE-09, PE-10` · `LD-06, LD-11, LD-12` · `MP-01, MP-05, MP-06, MP-07` · `ML-05`. |
| `~/Desktop/Coding/MyProjects/game-assets/AGENTS.md` | Ortak hazır GUI, ikon, VFX, ses kütüphanesi | Efekt/ikon çizerken önce `python3 -I tools/find.py` ile buradan aranır, oyun içine kopyalanıp lisans kaydı yazılır. |

---

## 1. Kesinleşen Tüm Owner Kararları (Sıfır Belirsizlik)

| # | Konu | Kesinleşen Karar |
| :-: | :--- | :--- |
| **1** | **İzolasyon** | Ayrı git worktree (`blindspace-astera-v2`, `feat/astera-v2`) + ayrı staging DB. Eski canlı Astera hiç bozulmaz. |
| **2** | **Gezegen / Koloni / Ay** | Sadece **1 Ana Gezegen (grid üssü)**, asla fethedilmez. Çoklu koloni ve Ay şimdilik **kapalı**. |
| **3** | **Savaş Tipi** | **Gerçek Zamanlı Canlı CoC Drop (`2–3 dk`):** Saldırı ekranında üs açılır, oyuncu parmağıyla grid kenarından gemileri dalga dalga bırakır; bizim **2D fiziksel motorumuz** anlık akar. |
| **4** | **Saldırı Başlatma** | **Kısa süreli `1–3–5 dk` galaksi uçuşları** ile başlar → yörüngeye varınca `10 dk` canlı başlatma penceresi açılır (bölüm `4.3`'te tam durum makinesi). |
| **5** | **Kayıp Kuralı** | **Üs yer birimleri (binalar, kuleler, duvarlar, tuzaklar) ücretsiz otomatik tamir olur**; **hem saldıranın hem savunanın savaşta ölen gemileri ölür** (gerçek kaynakla yeniden üretilir). |
| **6** | **Kalkan & Üretim Boost** | Hafif–orta hasar (`%25–49`) → **4 saat Kalkan** · Orta–ağır hasar (`≥ %50` veya Komuta Merkezi yıkımı) → **8 saat Kalkan + 6 saat `×2` Üretim Boost'u** (+ 1 saat Muhafız). |
| **7** | **Duvarlar & Aegis** | **`1×1` Enerji Duvarları** var (standart gemiler kırmadan geçemez; Bombacı/EMP kırar; Suikastçı/Sürü aşar/sızar). **Aegis Kubbesi** şimdilik **kapalı**. |
| **8** | **Galibiyet & Yağma** | **CoC 1–2–3 Yıldız** (`%50` = 1★, `Komuta Merkezi` = 1★, `%100` = 3★) + **Fiziksel Depo/Rafineri Yağması** (bina vuruldukça anlık ganimet akar). |
| **9** | **Çift Savaş Modu & Hangar** | **`Filo vs Filo + Üs`** (gezegen baskını) ve **`Filo vs Filo`** (Anıtlar / açık uzay) hazır olacak. **Yapay 200 tavanı YOK:** Kışla, Filo Hangarı (`Army Camp`), Klan Hangarı (`Clan Castle`), Savunma Garnizonu ve gemi barınma alanları doğrudan **Clash of Clans** sisteminden örnek alınır. |
| **10** | **Kalıcı İlerleme** | **Sıfırlama yok (Saf CoC):** Üs, binalar ve gemiler kalıcıdır; CoC Wiki yükseltme süreleri ve kilit açılımı esas alınır. Aylık **Kupa Ligleri** ile rekabet döner. |
| **11** | **İnşaat Dronları & Elmas/Zümrüt** | Birebir **CoC Builder's Hut** modeli: `1.` ücretsiz, `2.` `250`, `3.` `500`, `4.` `1.000`, `5.` `2.000` **Elmas/Zümrüt** (`v2_gems`). Başlangıç eğitimi, gezegen engeli (enkaz/kristal kaya) temizleme ve başarım ödülleriyle ücretsiz biriktirilebilir. |
| **12** | **Savaş Gücü & İstihbarat** | **Savaş Gücü kalıcı silinir.** Savaş Gücü kalktıktan sonraki saldırı öncesi istihbarat/görüş kuralı tüm mekanikler oturunca **Faz 6 Karar Kapısı**nda değerlendirilir (o zamana dek standart CoC açık üs önizlemesi kullanılır). |

> **Değiştirilen Eski Kilitli Kararlar (`CLAUDE.md §2`):** `feat/astera-v2` dalında Savaş Gücü (`2026-10-25`), sezonluk sıfırlama ve Aegis/Koloni/Ay/Radyasyon/Arıza sistemleri owner onayıyla kaldırılır/kapatılır. **Bot gizliliği (`owner, 2026-10-28`) %100 korunur.**

---

## 2. Clash of Clans → Astera v2 Çeviri Matrisi (Soğuk Agent Pusulası)

Bir agent kod yazarken **"Bunu CoC Wiki'den mi almalıyım, yoksa Astera'ya özgü mü yazmalıyım?"** sorusunun kesin cevabı:

| Alan | Birebir CoC Wiki'den Alınacaklar | Astera v2'ye Özgü Uyarlama / Entegrasyon |
| :--- | :--- | :--- |
| **Grid & Yerleştirme** | Bina ayak izleri (`4×4`, `3×3`, `2×2`, `1×1`), dış bırakma şeridi (`3` kare), her bina/duvar etrafında `1`-kare kırmızı yasak bırakma sınırı, gizli tuzakların kırmızı alan yaratmaması, duvarların `%` yıkıma dâhil olmaması. | `36×36` inşa + `3` kare kenar = `42×42` üstten **2D/2.5D taktik grid** (`350px` mobil okunabilirliği + 2D motorumuzla `1:1` piksel eşleşmesi). |
| **Ekonomi & Kilit Ağacı** | 3 kaynak eşlemesi (`⚙️ Alaşım = Gold`, `💎 Kristal = Elixir`, `⛽ Döteryum = Dark Elixir`), `KM 1→8` (`9–10+` yol haritası) bina/kule/duvar/Tersane/Hangar/Lab kilit tablosu, saatlik üretim, depo kapasiteleri, yükseltme maliyet/süreleri, anlık duvar yükseltme (`Lv5+` çift kaynak). | Mevcut `player_asterium` dokunulmadan v2'ye temiz **`Elmas/Zümrüt` (`v2_gems`)** eklenir. Tüm süreler tek `V2_ECONOMY.buildTimeScale` (varsayılan `1.0`) sabitinden geçer. |
| **Ordu & Hangar (`Army Camp`)** | CoC Army Camp barınma alanı eğrisi (`20 → 30 → 70 → 80 → 135 → 150 → 200 → 220 → 240+`, yapay 200 tavanı yok!), CoC birlik barınma alanları (`1/2/4/5/8/14`), tek birleşik Tersane (modern CoC Barracks) sırayla gemi açılımı, Clan Castle (`10 → 35` alan) bağış sistemi. | **8 Öz Uzay Gemimiz** (`SWARM, SNIPER, SHIELD, BOMBER, REPAIR, ASSASSIN, VORTEX, EMP`) CoC barınma alanlarına oturtulur. Savunan ayrıca kendi **Savunma Garnizon Hangarı**'ndan (`CoC Clan Castle + Hero eşdeğeri` ölçeğinde) savunmaya filo sokar. |
| **İnşaatçı & Elmas/Zümrüt** | Builder's Hut `1→5` (`Free / 250 / 500 / 1.000 / 2.000`), başlangıç `500` Elmas (`250` ile 2. dron alınır), haritada beliren enkaz/kaya temizleyince rastgele `0–6` Elmas, Kupa/Lig başarımlarıyla büyük Elmas ödülleri (`450 / 1.000 / 2.000`). | Uzay temasında engeller **Gezegen Enkazı / Meteor Krateri / Kristal Kümesi** olarak görünür. P2W olmayan adil çizgi korunur (`ML-05`). |
| **Muharebe Motoru** | `30 sn` önizleme + `180 sn` canlı drop süresi, 1–2–3 Yıldız (`%50`, `KM`, `%100`), Depo/Rafineri vuruldukça anlık ganimet akışı, savunmaların öncelikli hedeflenmesi, gizli tuzak tetiklenmesi, Klan Hangarı `10` kare tetikleme çemberi. | CoC'un basit stat savaşı yerine **bizim 2D fiziksel motorumuz (`Int32` sabit-noktalı)**: yönlü ön kalkan (`200°`), düz zırh + EMP zırh kırma/kilitleme, Girdap çekimi, Bombacı `×4` duvar kırma, Suikastçı gizli duvar aşma, Tamir ışını + ayrıca **`FLEET_VS_FLEET`** açık uzay modu! |
| **Saldırı Akışı & Koruma** | Yağma tavanları (`%20→%12`, toplayıcı `%50/%75`), KM farkı ganimet cezası (`%100→%5`), Elo Kupa (`0–59`), Aylık Kupa Ligleri, Günlük 5★ Yıldız Bonusu, Kalkan altında saldırınca `-3s / -4s / -5s` kesinti. | **Anlık eşleştirme yerine `1–3–5 dk` kısa galaksi uçuşları** → yörüngede `10 dk` canlı başlatma penceresi! **Kayıp kuralı:** Yer birimleri ücretsiz onarılır, **savunan ve saldıran ölen gemiler ölür**; savunana **4s Kalkan** (hafif-orta) veya **8s Kalkan + 6s `×2` Üretim Boost** (orta-ağır) verilir! |

---

## 3. CoC Wiki Referanslı Grid, Ekonomi, Hangar & İnşaatçı Spesifikasyonu (`@astera/rules/base2d`)

### 3.1 Saha Geometrisi & Bina Ayak İzleri (`LD-12`)
- **Toplam Saha:** `42 × 42` kare (`1` kare = `1000` sabit-noktalı `Int32` birim).
  - `[3..38, 3..38]` = **`36 × 36` inşa edilebilir üs alanı**.
  - `[0..2]` ve `[39..41]` = **`3` karelik dış bırakma (deploy) şeridi**.
- **Kırmızı Yasak Alan:** Her bina ve duvarın etrafındaki `1` kare saldıran için bırakma yasaktır (`2×2` veya daha büyük iç boşluklara gemi bırakılabilir). Gizli tuzaklar kırmızı alan oluşturmaz.

| Kategori | Bina ID | Türkçe Adı | Ayak İzi | Savaş Rolü |
| :--- | :--- | :--- | :---: | :--- |
| **Merkez** | `COMMAND_CENTER` | Komuta Merkezi *(TH)* | `4×4` | Yıkılınca **+1★**; dâhili depo tutar. |
| **Üretim** | `ALLOY_REFINERY` | Alaşım Rafinerisi | `3×3` | Saatlik ⚙️ üretir; toplanmamış stokun **`%50`'si** yağmalanır. |
| **Üretim** | `CRYSTAL_EXTRACTOR` | Kristal Çıkarıcı | `3×3` | Saatlik 💎 üretir; toplanmamış stokun **`%50`'si** yağmalanır. |
| **Üretim** | `DEUTERIUM_DRILL` | Döteryum Sondajı | `3×3` | KM 7+; toplanmamış stokun **`%75`'i** yağmalanır. |
| **Depo** | `ALLOY_STORAGE` | Alaşım Deposu | `3×3` | Yüksek HP; hasar aldıkça KM tavanlı ⚙️ akar. |
| **Depo** | `CRYSTAL_STORAGE` | Kristal Deposu | `3×3` | Yüksek HP; hasar aldıkça KM tavanlı 💎 akar. |
| **Depo** | `DEUTERIUM_STORAGE` | Döteryum Deposu | `3×3` | KM 7+; yüksek HP, öncelikli ganimet hedefi. |
| **Ordu** | `SHIPYARD` | Tersane *(Barracks)* | `3×3` | Tek birleşik Tersane; seviye arttıkça 8 gemi sırayla açılır. |
| **Ordu** | `FLEET_HANGAR` | Filo Hangarı *(Army Camp)* | `3×3` | Saldırı ordusu barınma alanı sağlar (`1→4` adet). |
| **Ordu** | `GARRISON_BAY` | Savunma Hangarı *(Üs Garnizonu)* | `3×3` | Savunanın üs savunmasına atadığı kendi filosunu tutar (`10` kare tetik). |
| **Ordu** | `RESEARCH_LAB` | Araştırma Laboratuvarı | `3×3` | 8 geminin savaş seviyesini yükseltir. |
| **Klan** | `CLAN_HANGAR` | Klan Destek Hangarı *(Clan Castle)* | `3×3` | Klan bağış gemilerini (`10 → 35` alan) taşır (`10` kare tetik). |
| **Altyapı** | `BUILDER_DOCK` | İnşaat Dronu İstasyonu *(Builder's Hut)* | `2×2` | `1 → 5` adet (Elmas/Zümrüt ile açılır); yıkım `%`'sine dâhil. |
| **Duvar** | `ENERGY_WALL` | Enerji Bariyeri *(Wall)* | `1×1` | Yıkım `%`'sine dâhil değildir. Standart gemileri bloklar. |
| **Savunma** | `BASTION` | Tabya Kulesi *(Cannon)* | `3×3` | Menzil `9` kare · Tek hedef yüksek HP + ön zırh + `3.5` kare taunt. |
| **Savunma** | `HARPOON` | Zıpkın Kulesi *(Archer Tower)* | `3×3` | Menzil `10` kare · Uzun menzil tek hedef (duvar aşanlar dâhil). |
| **Savunma** | `MORTAR` | Plazma Havanı *(Mortar)* | `3×3` | Menzil `4–11` kare (`4` kare kör nokta!) · Ağır alan hasarı. |
| **Savunma** | `THORN` | Kirpi Flak *(Wizard Tower)* | `3×3` | Menzil `7` kare · Seri alan hasarı + `5.5` kare gizli radar. |
| **Savunma** | `ARC_PYLON` | Gizli Ark Kulesi *(Hidden Tesla)* | `2×2` | KM 7+ · `6` kareye girilince çıkar, yüksek tek-hedef enerji hasarı. |
| **Tuzak** | `PLASMA_MINE` / `EMP_TRAP` / `PULSE_SPRING` | Plazma Mayını / EMP Tuzağı / İtici Tuzak | `1×1` / `2×2` / `1×1` | Gizli · Yalnız savaşta görünür; ücretsiz otomatik yeniden kurulur. |

### 3.2 Komuta Merkezi (`KM 1 → KM 8` İlk Çıkış · `KM 9–10+` Doğal Devam) Kilit Ağacı
*Her kademede **`Sonraki KM Maliyeti ≤ (Max Depo × Max Kapasite) + KM Dâhili Depo`** değişmezi matematiksel olarak doğrulanmıştır. Yapay 200 barınma tavanı yoktur; CoC Army Camp + Clan Castle eğrisi birebir izlenir:*

| KM | KM Maliyet (⚙️ / Süre) | KM Dâhili Depo (⚙️/💎/⛽) | Max Depo (Adet × Max Lv → Toplam) | Max Üretim Binası | CoC Filo Hangarı *(Army Camp)* | Savunma Garnizonu *(Kendi + Klan)* | Max Duvar (Max Lv) | Açılan Yeni Savunma & Tesisler |
| :-: | :---: | :---: | :---: | :---: | :---: | :---: | :-: | :--- |
| **1** | Başlangıç | `1k / 1k / 0` | `1` × Lv1 → **`2.5k`** | `1 / 1` (Lv2) | `20` *(1×Lv1)* | `0` | `0` | `1× BASTION`, Tersane Lv1 (`SWARM`), 1. Dron *(Eğitimde 2. Dron = 250 Elmas)* |
| **2** | `1.000` / `10 sn` | `2.5k / 2.5k / 0` | `1` × Lv3 → **`8.5k`** | `2 / 2` (Lv4) | `30` *(1×Lv2)* | `5` + `0` | `25` (Lv2) | `+1 BASTION`, `1× HARPOON`, `GARRISON_BAY`, Tersane Lv2 (`SNIPER`) |
| **3** | `4.000` / `2 sa` | `10k / 10k / 0` | `2` × Lv6 → **`100k`** | `3 / 3` (Lv6) | `70` *(2×Lv3)* | `10` + `10` | `50` (Lv3) | `1× MORTAR`, `CLAN_HANGAR`, `LAB`, `2× Mayın`, Tersane Lv3 (`SHIELD`) |
| **4** | `25.000` / `1 gün` | `50k / 50k / 0` | `2` × Lv8 → **`500k`** | `4 / 4` (Lv8) | `80` *(2×Lv4)* | `15` + `15` | `75` (Lv4) | `+1 HARPOON`, `1× THORN`, `2× İtici`, Tersane Lv4 (`BOMBER`) |
| **5** | `150.000` / `2 gün` | `100k / 100k / 0` | `2` × Lv9 → **`1.0M`** | `5 / 5` (Lv10) | `135` *(3×Lv5)* | `20` + `15` | `100` (Lv5) | `+1 BASTION`, `+1 HARPOON`, `+1 THORN`, `1× EMP Tuzağı`, Tersane Lv5 (`REPAIR`) |
| **6** | `750.000` / `4 gün` | `300k / 300k / 0` | `2` × Lv10 → **`2.0M`** | `6 / 6` (Lv10) | `150` *(3×Lv6)* | `25` + `20` | `125` (Lv6) | `+1 MORTAR`, `+1 THORN`, `+1 EMP Tuzağı`, Tersane Lv6 (`ASSASSIN`) |
| **7** | `1.500.000` / `5 gün` | `500k / 500k / 2.5k` | `2` × Lv11 → **`4.0M`** | `6 / 6` (Lv11) + **`1× ⛽`** | `200` *(4×Lv6)* | `30` + `20` | `175` (Lv7) | `2× ARC_PYLON`, `+1 BASTION`, `+1 HARPOON`, `⛽ Depo`, Tersane Lv7 (`VORTEX`) |
| **8** | `3.000.000` / `6 gün` | `750k / 750k / 5k` | `3` × Lv11 → **`6.0M`** | `6 / 6` (Lv12) + **`2× ⛽`** | `200` *(4×Lv6)* | `35` + `25` | `225` (Lv8) | `+1 MORTAR`, `+1 THORN`, `+1 ARC_PYLON`, Tersane Lv8 (`EMP`) |
| *9* | *5.000.000 / 7 gün* | *1M / 1M / 10k* | *4 × Lv11 → 8.0M* | *6 / 6 + 3× ⛽* | *`220` (4×Lv7)* | *`40` + `30`* | *250 (Lv10)* | *İçerik yaması: Ağır Ray Kulesi (X-Bow), üst gemi seviyeleri* |
| *10* | *7.000.000 / 8 gün* | *1.5M / 1.5M / 20k* | *4 × Lv11 → 8.5M* | *6 / 6 + 4× ⛽* | *`240` (4×Lv8)* | *`45` + `35`* | *275–300* | *İçerik yaması: Işın Kulesi (Inferno), Komutan Gemisi / Hero inişi* |

### 3.3 CoC Wiki Birebir Üretim, Depo, Tesis, Savunma & Duvar Tabloları
- **Rafineri & Çıkarıcı (`Lv 1 → Lv 12`):** Üretim `200 / 400 / 600 / 800 / 1.000 / 1.300 / 1.600 / 1.900 / 2.200 / 2.500 / 3.000 / 4.200` /sa · Bina içi kap. `500 → 200.000` · Maliyet `150 → 170.000` · Süre `10 sn → 4 gün` · HP `400 → 800`.
- **Döteryum Sondajı (`Lv 1 → Lv 3` @ KM 7–8):** `20 / 30 / 45` ⛽/sa · kap. `160 / 300 / 450` · maliyet `250k / 500k / 1M 💎` · süre `8 sa / 2 gün / 3 gün`.
- **Alaşım & Kristal Depoları (`Lv 1 → Lv 11`):** Kapasite `1.5k / 3k / 6k / 12k / 25k / 45k / 100k / 225k / 450k / 850k / 1.75M` · Maliyet `300 → 500k` · Süre `10 sn → 16 sa` · HP `400 → 2.100`.
- **Döteryum Deposu (`Lv 1 → Lv 4` @ KM 7–8):** Kapasite `10k / 17.5k / 40k / 75k` · Maliyet `250k / 500k / 1M / 1.5M 💎` · Süre `8 sa / 16 sa / 1 gün / 1.5 gün`.
- **Tersane (`Lv 1 → Lv 8`):** Maliyet `200 / 1k / 2.5k / 5k / 20k / 80k / 120k / 270k 💎` · Süre `Anlık / 10 dk / 2 sa / 4 sa / 10 sa / 1 gün / 2 gün / 4 gün`.
- **Filo Hangarı (`Lv 1 → Lv 8`):** Kapasite/adet `20 / 30 / 35 / 40 / 45 / 50 / 55 / 60` · Maliyet `Free / 2k / 20k / 150k / 500k / 1.2M / 2.2M / 3.0M 💎` · Süre `Anlık / 15 dk / 2 sa / 5 sa / 12 sa / 2 gün / 2.5 gün / 4 gün`.
- **Savunma Hangarı (`GARRISON_BAY`, `Lv 1 → Lv 7` @ KM 2–8):** Garnizon alanı `5 / 10 / 15 / 20 / 25 / 30 / 35` · Maliyet `500 / 8k / 45k / 150k / 450k / 900k / 1.5M ⚙️` · Süre `1 dk / 1 sa / 4 sa / 8 sa / 16 sa / 1 gün / 1.5 gün`.
- **Klan Hangarı (`CLAN_HANGAR`, `Lv 1 → Lv 6`):** Kapasite `10 / 15 / 20 / 25 / 30 / 35` · Maliyet `10k / 100k / 800k / 1.8M / 2.5M / 4.2M ⚙️` · Süre `Anlık / 8 sa / 12 sa / 1 gün / 2 gün / 4 gün`.
- **Laboratuvar (`Lv 1 → Lv 6` @ KM 3–8):** Maliyet `25k / 50k / 90k / 270k / 540k / 1.08M 💎` · Süre `30 dk / 5 sa / 12 sa / 1 gün / 2 gün / 4 gün`.
- **Enerji Duvarları (`Lv 1 → Lv 8`):** HP `300 / 500 / 800 / 1.2k / 1.8k / 2.3k / 3.0k / 4.0k` · Maliyet `0 / 1k / 5k / 10k / 25k / 50k / 100k / 200k` (`Lv 5+` ⚙️ veya 💎, **anlık yükselir**).
- **Savunma Kuleleri Max Lv (`KM 1..8`):**
  - `BASTION` *(Cannon)*: `1 / 3 / 4 / 5 / 6 / 7 / 8 / 10` (`250 → 1.0M ⚙️`, `10 sn → 2 gün`)
  - `HARPOON` *(Archer)*: `— / 2 / 3 / 4 / 6 / 7 / 8 / 10` (`1k → 1.2M ⚙️`, `10 sn → 2 gün`)
  - `MORTAR` *(Mortar)*: `— / — / 1 / 2 / 3 / 4 / 5 / 6` (`8k → 1.6M ⚙️`, `2 sa → 2 gün`)
  - `THORN` *(Wizard/Flak)*: `— / — / — / 1 / 2 / 3 / 4 / 6` (`120k → 2.0M ⚙️`, `2 sa → 3 gün`)
  - `ARC_PYLON` *(Tesla)*: `— / — / — / — / — / — / 3 / 6` (`500k → 2.2M ⚙️`, `12 sa → 3 gün`)

### 3.4 İnşaat Dronları (`Builder's Hut 1→5`) & Elmas/Zümrüt (`v2_gems`) Ekonomisi — Birebir CoC!
- **İnşaat Dronu Maliyetleri (`1 → 5`):**
  1. **1. İnşaat Dronu:** Ücretsiz (oyun başlangıcı, KM 1)
  2. **2. İnşaat Dronu:** **`250` Elmas/Zümrüt** *(Oyuncu `500` Elmas ile başlar; KM 1→2 eğitiminde `250` ile 2. dronu alır, `250` cebinde kalır!)*
  3. **3. İnşaat Dronu:** **`500` Elmas/Zümrüt**
  4. **4. İnşaat Dronu:** **`1.000` Elmas/Zümrüt**
  5. **5. İnşaat Dronu:** **`2.000` Elmas/Zümrüt** *(Toplam 5 dron = `3.750` Elmas/Zümrüt; başlangıç `500` dahil F2P tamamen kazanılabilir!)*
- **Ücretsiz Elmas/Zümrüt Kaynakları (CoC Wiki Modeli):**
  - **Gezegen Engelleri (Obstacles):** Üssün dış çevresinde her `8 saatte` bir uzay enkazı / meteor taşı / kristal kümesi belirir (max `45` engel). Bir İnşaat Dronu ile `10–30 sn`'de temizlenince CoC'un deterministik ödül döngüsüne benzer ortalama `2` (0–6) Elmas/Zümrüt verir + haftalık **Elmas Sandığı (`25` Elmas)**!
  - **Başarımlar (Achievements):**
    - *Kupa Yükselişi ("Zafer Yolu"):* `450 Kupa → 5`, `750 Kupa → 10`, **`1.250 Kupa → 450` Elmas** (3. Dronu anında açar!).
    - *Lig Yıldızı ("Lig Efsanesi"):* **Kristal Ligi (`2.000`) → `250`**, **Usta Ligi (`2.600`) → `1.000`** (4. Dron!), **Yıldız Ligi (`3.200`) → `2.000`** (5. Dron!).
    - *Üs / Yıkım / Bağış Başarımları:* Toplam `~1.500+` ek ücretsiz Elmas.
- **Mevcut `player_asterium` ile Çakışma Kuralı:** `player_asterium` v1 Ay/Sentez kapsül sistemine aittir; v2'de **dokunulmaz** ve yeni Elmas/Zümrüt bakiyesi tamamen temiz **`v2_bases.gems`** kolonunda (+ denetim kaydı `v2_gem_ledger`) tutulur!

### 3.5 "Az ve Öz" 8 Gemi — Birebir CoC Barınma Alanı (Housing Space) & Üretim Dengesi
*Not: Her geminin barınma alanı CoC karşılığına (`Barbarian 1, Archer 1-2, Wall Breaker/Wizard 4, Giant 5, Hog Rider 5, Valkyrie 8, Healer 14`) göre sabitlenmiştir. Tam bir ordunun üretim maliyeti aynı KM'deki ortalama baskın ganimetinin **`%18–%28`'i** bandındadır.*

| Gemi | CoC Arketipi | Açılış (KM) | Barınma Alanı | Üretim Maliyeti (`Lv1→Lv5`) | Üretim Süresi | Lab Max Lv | Üs & Duvar Özel Rolü |
| :--- | :--- | :-: | :-: | :---: | :---: | :-: | :--- |
| **`SWARM`** *(5 dron)* | `5×` Barbarian (`1`) | KM 1 | **`5`** *(dron=1)* | `200 → 600 💎` | `20 sn` | `1→5` | Duvar aşar/sızar, dış binaları temizler (`THORN / MORTAR` zayıf). |
| **`SNIPER`** | Archer / Keskin | KM 2 | **`2`** | `180 → 520 💎` | `15 sn` | `1→5` | `7.8` kare menzille duvar arkasındaki binaları/taretleri vurur. |
| **`SHIELD`** | Giant (`5`) | KM 3 | **`5`** | `900 → 2.600 💎` | `35 sn` | `1→5` | **Savunma kulelerine** öncelikli yürür; ön kalkan (`200°`) + zırh tankı. |
| **`BOMBER`** | Wall Breaker + Wizard | KM 4 | **`4`** | `850 → 2.400 💎` | `30 sn` | `1→5` | **Duvarlara `×4` hasar** + bitişik binalara alan sıçraması. |
| **`REPAIR`** | Healer (`14`) | KM 5 | **`14`** | `5.000 → 10.000 💎` | `1.5 dk` | `1→3` | Arkadan Kalkan/Nişancı iyileştirir (`HARPOON / EMP Tuzağı` zayıf). |
| **`ASSASSIN`** | Hog Rider (`5`) | KM 6 | **`5`** | `35 → 80 ⛽` | `35 sn` | `1→4` | Gizli sızma + duvar aşma; **Depo & arka kule** avcısı (`THORN` açığa çıkarır). |
| **`VORTEX`** | Valkyrie (`8`) | KM 7 | **`8`** | `65 → 140 ⛽` | `50 sn` | `1→3` | Savunma garnizonunu merkeze çekip kule ateş hızını yavaşlatır. |
| **`EMP`** | Stratejik Bozucu (`8`) | KM 8 | **`8`** | `75 → 160 ⛽` | `50 sn` | `1→3` | `2.6` kare alanda kuleleri **2 sn kilitler**, zırh kırar, **duvara `×3`** vurur. |

### 3.6 Yağma, Kupa, Kalkan & Geri Dönüş Boost Formülleri (`PE-02, PE-06, PE-09`)
- **Yağma Tavanı:** Depo + KM: `KM 1–6: %20 (500..200k)`, `KM 7: %18 (250k)`, `KM 8: %16 (300k)` · Rafineri/Çıkarıcı: **`%50` (tavansız)** · Döteryum Sondajı: **`%75` (tavansız)** · KM farkı cezası: `≤0: %100 · +1: %80 · +2: %50 · +3: %25 · ≥+4: %5`.
- **Elo Kupa & Aylık Ligler:** Teklif aralığı `+0..+59` / `-0..-39` (eşit kupada `+30 / -20`); `1★ = 1/3`, `2★ = 2/3`, `3★ = 3/3`. Ligler: `Bronz (400+) → Gümüş (800+) → Altın (1.400+) → Kristal (2.000+) → Usta (2.600+) → Yıldız (3.200+)`. Günlük **`5★` Yıldız Bonusu** sandığı!
- **Kademeli Kalkan & `×2` Üretim Boost'u (Owner Kararı):**
  - `%25–49` yıkım (hafif–orta hasar) → **4 saat Kalkan**
  - `≥ %50` yıkım veya `KM yıkımı` (orta–ağır hasar) → **8 saat Kalkan + 1 saat Muhafız + 6 saat `×2` Üretim Boost'u**
  - Kalkan altından saldırınca Kalkan'dan `-3 sa / -4 sa / -5 sa` düşülür (Muhafız bozulmaz).
  - `×2` Üretim Boost'u cron olmadan `collectResources(lastTick, now, boostUntil, boostMult)` aralık kesişimiyle deterministik hesaplanır.

---

## 4. Çift Modlu `Int32` 2D Muharebe Motoru & `1–3–5 dk` Uçuş + Canlı Drop Mimarisi

### 4.1 Cross-Engine `%100` Determinizm: `Int32` Sabit Noktalı Çekirdek (`MP-05`)
- `packages/rules/src/combat2d/fixed.ts`: `FIXED_SCALE = 1000` (`42×42` saha = `0..42_000`). Tüm konum, hız, mesafe (tam sayı `isqrt`), açı (`1024`-girdili `SIN_LUT / COS_LUT / atan2Fixed`), hasar, yağma ve yıkım `%` hesabı **saf tam sayı**dır (`Math.sin / Math.cos / Math.atan2 / Math.sqrt` yasak!).
- **Garanti:** iOS Safari (JSC), Android WebView/Chrome (V8), Firefox ve Node.js sunucusunda **5.400 tick boyunca 0 ULP fark** — istemcide görülen sonuç sunucuda bit-birebir aynı çıkar!

### 4.2 `42×42` Paylaşımlı Flow-Field / NavGrid (`LD-06`)
- Her gemi her tick A* koşmaz!
- Ortak `BaseNavField` önbelleği: duvar hücresi maliyeti `10 + wallHp / 25`, açık hücre `1`, bina engel. Yalnız **bir duvar veya bina yıkıldığında** (3 dk'da en fazla `~50–70` kez) hedef sınıfına göre (`DEFENSE_FIRST`, `ANY_BUILDING`, `STORAGE_FIRST`) `42×42` Dijkstra/Flow-Field güncellenir (`< 0.3 ms/tick` amortize maliyet).
- `SWARM` & `ASSASSIN` duvar maliyetini yok sayarak üstünden/boşluktan sızar; diğerleri açık kapıya veya en ince duvar segmentine yönelip kırar!

### 4.3 `1–3–5 dk` Uçuş + Canlı Drop Durum Makinesi (`BASE_SIEGE`) & Tüm Uç Durumlar

```mermaid
stateDiagram-v2
  [*] --> IN_FLIGHT: "Saldırı Başlat (1 / 3 / 5 dk uçuş)\nGemiler kilitlenir · Savunana uyarı gider"
  IN_FLIGHT --> RETURNING: "Saldıran iptal etti VEYA\nhedefte kalkan açıldı (0 kayıp)"
  IN_FLIGHT --> ORBIT_READY: "Varış (10 dk canlı başlatma penceresi)\nPush bildirim + HUD çağrısı"
  ORBIT_READY --> RETURNING: "10 dk doldu veya vazgeçildi (0 kayıp)"
  ORBIT_READY --> SCOUTING: "Saldıran 'Saldırıyı Aç' bastı\n(30 sn · Tuzaksız görünüm · 45 sn kilit)"
  SCOUTING --> RETURNING: "'Geri Çekil' (ilk gemi bırakılmadı, 0 kayıp)"
  SCOUTING --> ACTIVE: "İlk gemi bırakıldı (COMMIT)\nKilitli · Tuzak & Garnizon açılır · 180 sn canlı"
  ACTIVE --> RESOLVED: "180 sn / %100 / Gemiler bitti / TTL 225 sn\nSunucu Int32 doğrulama (~50 ms)"
  RESOLVED --> RETURNING: "Sağ kalan gemiler + ganimet 1-3-5 dk döner"
  RETURNING --> [*]: "Üsse iniş"
```

**Kritik Uç Durum Kuralları (Asla Atlanmayacak):**
1. **Mesafe → Uçuş Süresi:** Aynı sektör = **`1 dk`**, orta sektör = **`3 dk`**, uzak sektör = **`5 dk`**.
2. **Savunan Erken Uyarısı & Garnizon Duruşu:** `IN_FLIGHT` başladığında savunana *"Gelen filo — 3 dk!"* uyarısı düşer. Savunan çevrimiçiyse `GARRISON_BAY` duruşunu (**Savunmaya Katıl / Hangarda Bekle**) değiştirebilir veya klandan acil bağış isteyebilir! *(Çünkü `K3` gereği savunmaya çıkan ve ölen garnizon gemileri gerçek kayıptır!)*
3. **Çakışan Baskın / Kalkan Yarışı:** A oyuncusu uçarken C oyuncusu B'ye saldırıp Kalkan açarsa, A'nın filosu varışta `ABORTED_SHIELDED → RETURNING` ile güvenli geri döner (0 kayıp).
4. **Tuzak Sızıntısı Önleme (`SCOUTING` vs `ACTIVE`):** `SCOUTING` yanıtında tuzak ve garnizon içeriği **ASLA gönderilmez**. İlk gemi bırakıldığı anda `POST /api/v2/raids/:id/commit` çağrılır, saldırı geri dönülmez biçimde kilitlenir ve gizli yük (`hidden_payload_jsonb`) o an simülasyona açılır.
5. **Force-Quit & Bağlantı Kopması Koruması:** `ACTIVE` iken istemci her `10 sn`'de `checkpoint` (yeni `DropCommand[]`) yollar. Bağlantı `30 sn` kesilirse veya `ttl_at = committed_at + 225s` dolarsa sunucu v2 worker'ı son gönderilen komutlarla savaşı otomatik çözer — harcanan gemiler düşer, kupa ve kalkan işlenir.
6. **Savunan Saldırı Altındayken Oyuna Girerse:** `under_attack_raid_id` kilidi savunanın bina taşımasını/kaynak harcamasını engeller ve savunana *"Üssün saldırı altında — Canlı İzle"* ekranını açar.
7. **Savaş Sonrası Kayıp İşleme (`K3`):**
   - Savunanın tüm yer binaları, kuleleri, duvarları, tuzakları **ücretsiz tam onarılır**.
   - Savunanın `GARRISON_BAY` ve `CLAN_HANGAR`'dan çıkıp **ölen gemileri envanterden kalıcı silinir** (sağ kalanlar yerlerinde kalır).
   - Saldıranın **ölen gemileri kalıcı silinir**; **sağ kalan gemileri + çalınan ganimet** `RETURNING` (`1–3–5 dk`) uçuşuyla ana üsse döner!
8. **Replay Sürümleme:** Her `v2_live_raids` satırı `engine_version` (`"v2.1"`) taşır; denge yaması sonrası eski sürüm replay'leri bozuk oynatılmaz, *"Önceki sürüm — Savaş özeti mevcut"* olarak gösterilir.

### 4.4 `FLEET_VS_FLEET` Modu (Anıtlar & Açık Uzay)
- Aynı `Int32` sabit-noktalı `combat2d` motoru `mode: 'FLEET_VS_FLEET'` parametresiyle üssüz/duvarsız açık uzayda (Anıt savaşları, Korsan filo çatışmaları) çalışır; hazır düzenlerle (`STANDARD / WING_PINCER / BACK_GUARD`) çözülür ve `5 Hz` hibrit veya komut-tabanlı replay üretir.

---

## 5. Mevcut Astera Kod Tabanı Etki Haritası & Worker İzolasyonu

### 5.1 `ASTERA_ENGINE_MODE=v2` ve Feature-Flag Kilidi
- `packages/rules/src/featureFlags.ts` içine `ENGINE_MODE: 'v1' | 'v2'` + açık/kapalı bayraklar (`AEGIS_ENABLED`, `MULTI_PLANET_ENABLED`, `MOON_ENABLED`, `RADIATION_ENABLED`, `FAULTS_ENABLED`, `POWER_RANGE_ENABLED`, `HONOR_ENABLED`, `SYNTHESIS_ENABLED`, `SEASON_WIPE_ENABLED`) konur.
- `apps/server/src/worker/loop.ts` v2 modunda **yalnız v2 worker işlerini** (`v2_flight_arrival`, `v2_raid_ttl_sweep`, `v2_return_arrival`, `v2_obstacle_spawn`, `v2_trophy_month_rollover`, `v2_bot_activity`, `monument_handlers`) çalıştırır; eski `fault_spawn`, `onSeasonRollover`, `radiationBombHandlers`, `moon*` ve eski `bots/brain.ts` tamamen kapalı kalır.
- Kaynak üretimi, `×2` Üretim Boost, bina inşaatı, Tersane kuyruğu, Lab araştırması ve Kalkan/Muhafız süreleri cron'suz **lazy timestamp uzlaştırması (`settleBaseAt(now)`)** ile çözülür.

### 5.2 Mevcut Modül Bazlı İşlem Tablosu

| Mevcut Modül / Ekran | v2 Durumu | Somut Değişiklik |
| :--- | :---: | :--- |
| `matchupPower.ts`, `powerRange.ts`, `LaunchSheet` güç bandı | ❌ **SİLİNİR** | v2 API & UI'dan tamamen çıkarılır. |
| `planetAegis*`, `moon*`, `radiation*`, `faults*`, `loyalty.ts` fetih, `SettlementSheet`, `ColonyAbandonment`, `synthesis*` | ⏸ **KAPALI** | `V2_FEATURE_FLAGS` ile route/worker/UI kapalı. *(Not: `db/migrate.ts` içindeki `armEstablishedFaultColonies` v2 modunda çağrılmaz!)* |
| `hulls.ts`, `combat.ts`, `randomBattle.ts`, `escape.ts`, `honor*.ts`, `season.ts` wipe | 🔄 **YERİNİ ALIR** | `base2d` + `Int32 combat2d` + kalıcı üs + aylık Kupa Ligi + KM farkı ganimet cezası. |
| `starter/*`, `newcomerScenario.ts`, `welcomeWeek.ts` | 🔄 **YENİLENİR** | 3 dk interaktif **KM 1 → KM 2 CoC Eğitimi** (`500` Elmas → `250` ile 2. İnşaat Dronu → 1 kule koy → Rafineri topla → 1 Korsan Üssüne canlı Sürü bırak → KM 2 + 25 Duvar). |
| `apps/web/src/arena/` & `apps/server/src/arena/` | ⏸ **İZOLE/GİZLİ** | Dokunulmaz, v2 menüsünde gizli (KM 10 Hero adayı). |
| `intel.ts`, `sight.ts`, `probeDefence.ts` | ⏳ **FAZ 6 KAPISI** | Mekanikler oturana kadar basit açık üs önizlemesi; Faz 6'da owner kararı. |
| `clan*`, `chat*`, `monument*`, `pirates*`, `cosmeticCatalog.ts`, `services/bots/*`, `dailyQuests.ts` | ✅ **UYARLANIR** | Klan Destek Hangarı; Anıt `FLEET_VS_FLEET`; Korsan PvE üs haritaları; `4 .glb` skin → 8 gemi; Botlara KM 1–8 hazır üs şablonları (`CLAUDE.md §1` gizlilik %100); Günlük 5★ Yıldız Bonusu. |

---

## 6. Veritabanı Şeması (`0276_astera_v2_core.sql`) & API Sözleşmesi

Son mevcut migration `0275_rift_hour.sql`'dir. Eski tablolara yıkıcı `DROP` uygulanmaz; tüm v2 verileri temiz `v2_` tablolarında yaşar:

### 6.1 Yeni Tablolar (`apps/server/src/db/schema.ts` + `0276_astera_v2_core.sql`)
- **`v2_bases`:** `planet_id (PK)`, `player_id (UNIQUE)`, `command_center_level (1..10)`, `active_slot (1..3)`, `builder_count (1..5)`, `gems`, `alloy`, `crystal`, `deuterium`, `garrison_posture ('DEFEND' | 'HOLD')`, `shield_until`, `guard_until`, `boost_until`, `boost_mult`, `shield_attacks_used`, `scout_lock_until`, `under_attack_raid_id`, `last_settled_at`.
- **`v2_base_buildings`:** `id (PK)`, `planet_id`, `slot (1..3)`, `building_type`, `level`, `grid_x`, `grid_y`, `stored_resource`, `last_tick_at`, `upgrading_until`.
- **`v2_base_wall_maps`:** `planet_id`, `slot` (PK), `walls_jsonb` (`Array<[x, y, level]>`).
- **`v2_base_traps`:** `id (PK)`, `planet_id`, `slot`, `trap_type`, `level`, `grid_x`, `grid_y`.
- **`v2_base_obstacles`:** `id (PK)`, `planet_id`, `kind`, `grid_x`, `grid_y`, `clearing_until` *(CoC engel temizleme → Elmas/Zümrüt kaynağı!)*.
- **`v2_builder_jobs`:** `id (PK)`, `planet_id`, `target_kind ('BUILDING' | 'OBSTACLE')`, `target_id`, `target_level`, `started_at`, `finish_at`.
- **`v2_ship_inventory`:** `(planet_id, unit_type, role ('ATTACK' | 'GARRISON'))` PK, `count` · **`v2_training_queue`** · **`v2_research_state`** *(Lab gemi seviyeleri)*.
- **`v2_clan_hangar_garrison`:** `id (PK)`, `planet_id`, `donor_player_id`, `unit_type`, `level`, `count`.
- **`v2_live_raids`:** `id (PK)`, `engine_version`, `attacker_player_id`, `attacker_planet_id`, `defender_player_id`, `defender_planet_id`, `status ('IN_FLIGHT' | 'ORBIT_READY' | 'SCOUTING' | 'ACTIVE' | 'RESOLVED' | 'RETURNING' | 'COMPLETED' | 'ABORTED')`, `flight_sec (60 | 180 | 300)`, `arrives_at`, `orbit_expires_at`, `return_arrives_at`, `seed`, `base_snapshot_jsonb`, `hidden_payload_jsonb`, `attacker_fleet_jsonb`, `commands_jsonb`, `stars`, `destruction_pct`, `loot_jsonb`, `attacker_losses_jsonb`, `defender_losses_jsonb`, `trophy_delta`, `shield_granted_hours`, `boost_granted_hours`, `ttl_at`, `last_heartbeat_at`, `created_at`, `resolved_at`.
- **`v2_trophy_leagues`**, **`v2_star_bonus`**, **`v2_achievements`**, **`v2_gem_ledger`** *(her Elmas/Zümrüt giriş-çıkışı denetlenebilir muhasebe kaydı!)*.

### 6.2 Deadlock Önleme & API Yüzeyi (`apps/server/src/routes/v2/`)
- **Kilit Sırası (`battleSettlement.ts` geleneği):** İki gezegene dokunan her transaction (`raids/finish`, `clan/donate`) `v2_bases` satırlarını daima **`ORDER BY planet_id ASC FOR UPDATE`** ile kilitler → sıfır deadlock!
- **Endpoint'ler (Zod doğrulamalı, mutasyonlar güncel `BaseView` döner):**
  - Üs & Ekonomi: `GET /api/v2/base` · `POST /api/v2/base/collect` · `POST /api/v2/base/place` · `PUT /api/v2/base/layout/:slot` · `POST /api/v2/base/upgrade` · `POST /api/v2/base/builders/buy` · `POST /api/v2/base/obstacles/:id/clear`
  - Ordu & Lab & Garnizon: `POST /api/v2/shipyard/train` · `DELETE /api/v2/shipyard/queue/:id` · `POST /api/v2/garrison/assign` · `POST /api/v2/garrison/posture` · `POST /api/v2/lab/research`
  - Uçuş & Canlı Baskın: `GET /api/v2/raids/targets` *(galaksi/band hedefleri)* · `POST /api/v2/raids/launch` *(1–3–5 dk uçuş)* · `POST /api/v2/raids/:id/abort` · `POST /api/v2/raids/:id/scout` *(30 sn tuzaksız)* · `POST /api/v2/raids/:id/commit` *(ilk gemi, kilit+tuzaklar)* · `POST /api/v2/raids/:id/checkpoint` · `POST /api/v2/raids/:id/finish` · `GET /api/v2/raids/:id/replay`

---

## 7. `350px` Mobil UX, Görsel Strateji & Faz 6 İstihbarat Kapısı (`apps/web/CLAUDE.md`)

- **Görsel Asset Yolu (`Akıl Hocası`):**
  1. **Önerilen ($0):** Mevcut 3D `.glb` gemi ve bina modellerimizden tek açılı (`55°` tepeden) `256×256` WebP sprite üretimi + `~/Desktop/Coding/MyProjects/game-assets/` VFX/ses efektleri (her efekt 3 satırlık **VFX briefi** ile, yumuşak glow/hale yasak).
  2. **Hızlı Prototip Alternatifi:** Faz 2–4 boyunca temiz vektör/CC0 [Kenney Sci-Fi RTS](https://kenney.nl/assets/sci-fi-rts), Faz 5'te pre-rendered `.glb` / ticari sci-fi paket cila.
- **Zorunlu Ekranlar (`src/game-ui/` Kiti ile):**
  - `BaseScreen` (pinch-zoom `36×36` grid, kaynak + Elmas/Zümrüt + İnşaat Dronu + Kalkan/Boost barı, engel temizleme dokunuşu, akıllı duvar çizimi, kule menzil çemberi, gelen filo alarm bandı).
  - `LiveRaidScreen` (üstte geri sayım + `%`/3★ + canlı akan ganimet; ortada `42×42` saha + kırmızı yasak alan + ses/titreşimli iniş halkası; altta 8 gemilik başparmak `TroopTray`).
  - `ReplayViewerV2` (komut-günlüğü 60 FPS oynatıcı + `1×/2×/4×` + özet kartı).
- **Faz 6 İstihbarat & Görüş Kapısı (Owner 7. Kararı):** Faz 5 sonunda tüm v2 akışı canlı oynanabilir hâle gelince owner ile *"Savaş Gücü olmadan, `1–3–5 dk` uçuş öncesi ve `30 sn` yörünge önizlemesinde üssün ne kadarı görünmeli?"* kararı playtest ile kilitlenir.

---

## 8. Soğuk Agent İçin 10 Kritik Tuzak (Mutlaka Dikkat Edilecekler!)

1. **`Math.sin / Math.atan2 / Math.sqrt` Yasağı (`combat2d`):** Canlı drop + sunucu doğrulamada tek 1 float çağrısı bile iOS Safari ile Node arasında yıldız uyuşmazlığı doğurur → **yalnız `fixed.ts` `Int32` fonksiyonları!**
2. **Tuzakları & Garnizonu `SCOUTING`'de Gönderme:** Sadece `POST /raids/:id/commit` sonrası aç! Aksi hâlde DevTools ile hile yapılır.
3. **Mevcut `db/migrate.ts` Post-Migrate Kancası:** `armEstablishedFaultColonies(db)` eski `buildings`/`scheduled_events` üstünde `fault_spawn` yazar; `ASTERA_ENGINE_MODE=v2` iken mutlaka atla!
4. **Drizzle `pendingMigrations` Boot Kilidi (`D47`):** Sunucu, bekleyen migration varsa bilerek açılmaz; her yeni `.sql` dosyası `drizzle/meta/_journal.json` ile uyumlu olmalı ve test öncesi `_test` DB'ye uygulanmalıdır.
5. **`tools/heavy.mjs` Çift Sarma Tuzağı:** `pnpm run typecheck` ve `pnpm test` zaten içten `tools/heavy.mjs` kullanır — dıştan tekrar `node tools/heavy.mjs pnpm run typecheck` diye sarma (kilit bekler!). Yalnız doğrudan `npx vitest` / `npx tsc` çağırırken başına ekle; paralel test/typecheck/lint koşma.
6. **Node Bellek Sınırları (`CLAUDE.md §5`):** Typecheck/test ≤ `3 GiB` (worker başına `1024 MiB`), lint ≤ `5 GiB`. Uzun ekonomi simülasyonu/snowball audit'leri **yalnız owner açıkça isterse** koşulur.
7. **`Math.floor` vs `Math.round` Ekonomi Açıkları:** Yağma, kupa bölümü ve ganimet kesintilerinde asla kaynak basma (`PE-09`) — daima `Math.floor` + stok korunumu değişmez testi yaz!
8. **Vite Başlatma Komutu (`apps/web`):** `@astera/rules` ESM import'u yüzünden çıplak `npx vite` hata verir; daima `npx vite --configLoader runner --port ...` kullan!
9. **Bot Gizliliği (`CLAUDE.md §1` Kilitli Karar):** Bot üsleri, bot saldırıları, UI metinleri, API yanıtları veya Wiki'de hiçbir dilde "bot" kelimesi ya da `isBot` flag'i client'a sızamaz.
10. **Zorunlu TDD (`CLAUDE.md §3`):** Her kural/API/motor değişikliğinde önce başarısız test (`RED`) görülür, sonra en sade implementasyonla yeşile (`GREEN`) çekilir.

---

## 9. Adım Adım TDD Uygulama Yol Haritası (`Faz 0 → Faz 7`)

| Faz | Kapsam & Dosyalar | "Bitti" Tanımı (Definition of Done) |
| :-: | :--- | :--- |
| **Faz 0** | **İzole Worktree (`blindspace-astera-v2`), `combat2d` Aktarımı & Feature-Flag Kilidi** | `master @ 1fcab49d`'dan `feat/astera-v2` açıldı; bu plan `docs/astera-v2-tam-entegrasyon-plani.md` olarak eklendi; `combat2d` taşındı (`169/169` yeşil); `V2_FEATURE_FLAGS` & `ASTERA_ENGINE_MODE=v2` worker/migrate kapısı test edildi. |
| **Faz 1** | **CoC Ekonomi, KM 1–8 Kilit Ağacı, Elmas/İnşaatçı & Grid Kuralları (`packages/rules/src/base2d/*`)** | Tüm CoC Wiki tabloları, depo sığma değişmez testleri, `36×36` yerleştirme/kırmızı alan/çakışma doğrulayıcısı, `1→5` İnşaat Dronu + Elmas/Zümrüt, Kupa Elo & lazy `4s/8s` Kalkan + `×2` Üretim Boost testleri `%100` yeşil. |
| **Faz 2** | **`Int32` Sabit-Noktalı Çift Modlu Motor (`BASE_SIEGE` + `FLEET_VS_FLEET`) & Canlı Prototip** | `fixed.ts` (`0` ULP cross-engine fark), `BaseNavField` paylaşımlı Flow-Field, duvar kırma/aşma, 5 kule + 3 tuzak, `GARRISON_BAY` + `CLAN_HANGAR` tetikleyici, fiziksel yağma, 1–3★, `DropCommand` doğrulama + tarayıcıda **parmakla canlı gemi bırakılan `?raid2d=1` prototipi (`DF-09`)** (`< 4 ms/tick`). |
| **Faz 3** | **Sunucu & DB (`0276_astera_v2_core.sql` + `1–3–5 dk` Uçuş + Güvenli Canlı Raid)** | `v2_*` şeması, lazy kaynak/inşaat/Tersane/Lab/engel temizleme, `IN_FLIGHT → ORBIT_READY → SCOUTING → ACTIVE → RESOLVED → RETURNING` tam durum makinesi, anti-cheat & TTL/force-quit & kalkan yarışı testleri, deadlock'suz kilit sırası. **Kapı:** İzole `_test` PG DB'de tüm API & eşzamanlılık testleri yeşil. |
| **Faz 4** | **`350px` Mobil Üs Editörü, Canlı 3 dk Drop Ekranı & KM 1→2 İnteraktif Eğitimi (`apps/web`)** | `BaseScreen` (grid + akıllı duvar çizimi + menzil çemberi + engel temizleme + gelen filo alarmı), `ShopSheet`, `ShipyardSheet`, `LiveRaidScreen`, `ReplayViewerV2`, 3 dk KM 1→2 eğitimi. **Kapı:** `350×740` mobil & `1440×900` masaüstü canlı tarayıcı playtest'i, `0` konsol/overflow hatası, `src/game-ui/` uyumu. |
| **Faz 5** | **Sosyal, PvE, Bot Üs Şablonları & Görsel Cila** | Klan Destek Hangarı bağış/savunma, Anıt `FLEET_VS_FLEET`, Korsan PvE üs haritaları, KM 1–8 Bot üs şablonları (bot gizliliği %100), 4 `.glb` skin → 8 gemi, `.glb → 2D sprite` + `game-assets` VFX/ses (her efekt 3 satırlık VFX briefli). |
| **Faz 6** | **İstihbarat & Görüş Karar Kapısı (12. Madde!) + Canlı Denge Kalibrasyonu** | Owner ile Savaş Gücü olmadan keşif/görüş kesinleştirilir; canlı playtest ile 8 gemi + 5 kule + duvar + garnizon HP/DPS son kez kalibre edilir. |
| **Faz 7** | **Tam Doğrulama & Ayrı Staging Çıkışı** | `pnpm verify` (0 type, 0 lint, tüm testler yeşil), `node tools/visual.mjs` mobil görsel kontrolü, anti-cheat & yük denetimi, ayrı staging ortamında uçtan uca playtest. |

---

## 10. Defter — Uygulayıcının Notları *(her bulgu/karar anında yazılır; her sıkıştırmadan sonra ilk okunan yer)*

### 10.1 Owner cevapları (2026-12-02, bağlayıcı)
- **Hedef kuralı** ("kupa bandı veya KM, sen karar ver") → uygulayıcı kararı: hedef listesi = saldıranın **kupa bandındaki** üsler **ve** `KM ≥ kendi KM − 2`; uçuş süresi galaksi uzaklığından (1/3/5 dk); §3.6 KM farkı yağma cezası aynen.
- **Elmas/Zümrüt:** gerçek parayla **satılır + hızlandırma** (CoC modeli, "monetizasyon gerekli"). `ML-05` tablosundakiler yine yazılı onaysız yapılmaz.
- **CoC sayıları:** şimdilik **birebir** ("Amerika'yı yeniden keşfetmeye gerek yok"); gereken yerler sonra değişir. Play taklit-uygulama ve hukuki risk owner'a bildirildi, kabul edildi. Ad, sanat, tema bizim.
- **Çıkış:** v2 **v1'in yerini alır**, herkes KM1'den başlar; hesap, klan, kozmetik korunur; v1 son sezonunu bitirince kapanır; aynı uygulama, OTA.
- **Üs görünümü (owner 2026-12-02):** **3D, eğik ortografik kamera** (three.js), Synty POLYGON Sci-Fi Worlds/Space modelleri (`~/…/game-assets`, lisanslı). Savaş kuralı 2D ızgara kalır; görünüm onun üstüne çizilir.
- **§10.2b v1 artıkları (owner 2026-12-02):** silinsin (3.10).
- **Ertelenen:** İstihbarat → Faz 6 (owner).

### 10.2 Uygulayıcı kararları
- `feat/combat-2d-core` (combat-v6) Faz 2'si **2.3c'de (283811ee) durdu**: 2.2–2.3 v1 sezonu içindi (adaptör `physicalBattle.ts`, ruleset 22 yönlendirmesi, Onur/kaçış). v2'ye yalnız `packages/rules/src/combat2d/*` + testleri gelir, v1 `HULLS`/yara/bakım bağımlılıkları koparılarak.
- **Belirlilik önce kanıtlanır (Faz 0 denemesi):** `+ − × ÷` ve `sqrt` IEEE gereği her motorda aynıdır; fark `sin/cos/atan2/exp/pow`'dan doğar. Kendi `sin/cos/atan2`'mizle aynı savaşın hash'i Node + Chromium + WebKit + Firefox'ta karşılaştırılır. Birebir aynıysa double kalır; değilse §4.1 tam `Int32`.
- **Lab gemi seviyeleri** (§3.5) yeniden eklenir: çekirdeğin dışında, kural seviyesinde stat çarpanı (eski Lv sistemi 2.1b-1'de silinmişti).
- **Yaralar kalıcı (owner 2026-12-02):** saldıranın sağ dönen gemileri yaralı döner; savunanın hayatta kalan yaralı gemileri yaralı kalır; **Tamirhane mantığı (`dockDamaged`, Repair Station) korunur.** Motorun `HpDamageLot` yara girişi/çıkışı ve `shipCanFight` (≤%5 savaş dışı) v2'de aynen kullanılır.

### 10.2b Birleştirmeyle gelen v1'e özgü parçalar (Faz 3'te v2 savaş sonucu yazılınca kaldırılacak; §5.2 SİLİNİR/YERİNİ ALIR onayı kapsamında)
- `packages/rules/src/physicalBattle.ts` (v1 `BattleResult` adaptörü), `escape.ts` `RaidInput.physical`, `combat.ts` fiziksel gemi koruması, `clanSupport.escapeAllowed` ruleset 22 dalı, `combat2dRuleset.ts` (ruleset 22 kapısı, `hullOfferedInRuleset`), sunucu `battleReplay.buildPhysicalReplay` (takma ad mantığı v2 replay'inde yeniden kullanılabilir).
- combat-v6'da commit'lenmemiş `apps/server/test/combat2d-world-battle.test.ts` (2.3d) bilinçli olarak taşınmadı.
- combat-v6'nın defteri `docs/muharebe-temel-plani-2026-11-27.md` geçmiş olarak geldi; motor kararlarının gerekçesi orada (§8.5–8.10).

### 10.2c Belirlilik kuralları (kalıcı; Faz 2 `BASE_SIEGE` kodu da uyar)
- Savaş koduna `Math.atan2/sin/cos/tan/exp/log/pow/hypot/cbrt/…`, `**` ve `Math.random` girmez; gerekirse `detMath.ts`'e aritmetikle yazılır. Tarama testi şimdilik yalnız `src/combat2d/`'yi tarar → Faz 2'de yeni savaş klasörleri (ör. üs yol bulma) taramaya **eklenecek**.
- `sqrt`, `+ − × ÷`, `Math.round/floor/ceil/min/max/abs/sign/imul` serbest (IEEE ile kesin; JS FMA birleştirmesi yapmaz).
- Her motor değişikliğinden sonra `node tools/combat2d-cross-engine.mjs` (Playwright WebKit+Firefox `~/.cache/ms-playwright`'a kurulu). **Faz 7'ye:** gerçek cihazda (S22 Android + bir iPhone) aynı hash.

### 10.2d Çalışma notları (tekrar kurulum)
- Sunucu testleri kendi `_test` DB'sinde: scratchpad `srvtest.sh` (createdb → `tsx src/cli/migrate.ts` → vitest 1 worker → dropdb). Yeniden başlatma scratchpad'i ve `astera-pg` DB'lerini siler; `docker start astera-pg` gerekir.
- Süreç öldürürken `pkill -f` KULLANMA (kendi kabuğunu da öldürüyor, exit 144): portu `ss -ltnp` ile bul, PID ile `kill`.

### 10.3 Faz 0 alt adımları
| # | İş | Doğrulama | Durum |
| :-- | :-- | :-- | :-- |
| 0.1 | Worktree `blindspace-astera-v2` (`feat/astera-v2` @ `1fcab49d`), plan `docs/` altında, bu defter | commit | ✅ |
| 0.2 | `feat/combat-2d-core` (283811ee) v2 dalına **birleştirildi** (çakışmasız; ortak taban 96a0b978). Neden kopyalama değil: 8 gemi v1 `HULLS`/`HullId`'de (`PHYSICAL` ailesi) durunca yara (`HpDamageLot`), `shipCanFight`, Tamirhane ve `units` tablosu değişmeden çalışır (owner: yaralar + Tamirhane kalır) | typecheck rules/server/web 0; combat2d + adaptör testleri 9 dosya 77/77 | ✅ |
| 0.3 | **Belirlilik kanıtlandı → motor double kalır, §4.1 Int32 yeniden yazımı YAPILMAZ.** Motorun tek belirsiz çağrısı `Math.atan2`'ydi (6 yer; sin/cos/exp/pow yok). Yerine `combat2d/detMath.ts` `detAtan2` (fdlibm, yalnız aritmetik). Ölçüm: ham `Math.atan2/sin/exp` aynı 200k girdide Node, Chromium, WebKit, Firefox'ta **farklı** sonuç veriyor (Node ≠ Chromium bile); `detAtan2` dördünde aynı (`71b9f778`, fdlibm ile bit bit aynı). 6 golden savaş her tick'te (konum/hız/açı/can/kalkan bitleri + replay baytları) dört motorda aynı. Golden hash'ler değişmedi | `test/combat2d-determinism.test.ts` (sapma <1e-15, eksenler/±0 birebir, motor kaynağında yasaklı `Math.*`/`**` taraması); `node tools/combat2d-cross-engine.mjs` → ALL ENGINES AGREE | ✅ |
| 0.4 | rules `ENGINE_MODES` + `ENGINE_FEATURE_FLAGS` (plandaki `V2_FEATURE_FLAGS`; `FEATURE_FLAGS` adı rules'ta zaten başka işte) — v1 hepsi açık, v2 hepsi kapalı. Sunucu `ASTERA_ENGINE_MODE` (varsayılan v1, Zod). v2 worker: **izin listesi** `worker/engineMode.ts` `V2_EVENT_KINDS` (şimdilik boş; v2 işleri Faz 3'te, anıtlar Faz 5'te eklenir — plan anıtları hemen açıyordu ama v1 anıt savaşı fiziksel gemide çöker); v1 olayı talep edilmez, `pending` kalır; başlangıç galaksisi kuyruğu, stranded/starter/spawn/sinyal/bot süpürmeleri ve Silent Space kapalı; kuyruk bakımı (`reap`) ve medya silme açık. `runMigrations(db, { engineMode })` v2'de koloni arızası kurmaz; CLI env'den geçirir. `index.ts` açılışı v2'de Onur, admin başkenti, sezon perdesi, galaksi olayı, asteroit, nötr sayımı zamanlamaz | rules 2/2; sunucu `engine-mode` 3/3 + bağlantılı worker/migrate/env 10 dosya 93/93; **açılış duman testi:** kendi DB'de v2 modunda sunucu açıldı, health 200, zamanlanmış olay 0 (index.ts'in otomatik testi yok) | ✅ |

### 10.4 Faz 1 — `packages/rules/src/base2d/*` (saf kurallar, DB yok)
**El kitabı:** PE-09 (kaynak/harcama dengesi), PE-10 (yetişme), ML-05 (+ AB CPC 2025 sanal para ilkeleri: gerçek para fiyatı açık; tek premium para; paket boyutu oyuncuyu ihtiyaçtan fazla almaya zorlamaz; cayma hakkı; reşit olmayanlar → **dükkân aşamasında uygulanacak**), ML-06, EN-20 (içerik veride, kimlik sabit, veri doğrulama testi), EN-21.
**Kaynak kuralı:** plan §3.3 çoğu tabloda yalnız uç değer veriyor ("150 → 170.000"). Owner kararı "CoC birebir" → **seviye seviye değerler güncel CoC Wiki'den** (KM1–8 = TH1–8) alınır, `docs/v2-coc-reference/` altına kaynak URL + erişim tarihiyle ham olarak yazılır. Plan ile CoC çelişirse: CoC karşılığı olan yerde CoC; Astera'ya özgü yerde (8 gemi, Elmas kaynaklarının uzay karşılığı, Kalkan 4s/8s + ×2 boost owner kararı) plan.
| # | İş | Doğrulama | Durum |
| :-- | :-- | :-- | :-- |
| 1.1 | **Kaynak: Supercell'in kendi oyun verisi** (CoC Wiki/fandom otomatik okumayı HTTP 402 ile engelliyor). Oyunun indirdiği resmî CSV'ler: `game-assets.clashofclans.com/0f781c13…/logic/*.csv` (sürüm **18.350.7**, imzalı LZMA: 68 bayt `Sig:` + 5 bayt özellik + 4 bayt boyut → `lzma.FORMAT_ALONE`'a 4 sıfır bayt eklenerek açılır). **Ham CSV'ler Supercell'in telifli dosyası → REPOYA GİRMEZ**; repo dışında `~/Desktop/Coding/MyProjects/coc-reference/` (README + `extract.py` + `18.350.7/*.csv` + `v2-extract.json`, KM1–10). Repoya yalnız kullandığımız sayılar tipli veri olarak girer. **Bulgu:** planın §3.2–3.3 sayıları gerçek CoC'den farklı (ör. KM4 süresi plan 1 gün / CoC 3 sa; Rafineri HP plan 400→800 / CoC 75→1.080; KM6 maliyeti plan 750k / CoC 1M) → owner kararı gereği **CoC değerleri geçerli**. CSV kuralı: Town Hall satırında `TownHallLevel` = bir önceki KM (seviye N için N−1); diğer binalarda gereken KM; boş hücre bir önceki seviyeden miras. `townhall_levels.csv` KM başına bina adetlerini + yağma yüzdesi/tavanını taşıyor | dosyalar + kaynak | ✅ |
| 1.2 | `base2d/cocData.generated.ts` — üretici repo DIŞINDA `coc-reference/gen_ts.py` (ham veri repoya giremediği için). İçerik KM1–10: 18 bina + 3 tuzak seviye tabloları (`km` = açan KM; Komuta Merkezi için kurulduğu KM, ör. seviye 2 → km 1), `COC_COUNTS_PER_KM` (KM başına adet; **CSV'de boş hücre = önceki KM ile aynı**, üretici bunu uygular), `COC_LOOT_PER_KM` (depo %/tavan, döteryum %/tavan), `COC_GLOBALS` (hızlandırma/kaynak→elmas kırılımları, engel 8 sa/45, yeni oyuncu kalkanı 72 sa, başlangıç 250 elmas + 750/750, toplayıcı %50/%75, saldırı 30+180 sn, boost ×2, muhafız 15, kişisel mola 4 sa, yıldız bonusu 5★/24 sa, intikam 720 dk). **Eksik CoC'de CSV'de yok:** inşaatçı kulübesi elmas fiyatı (250/500/1000/2000, planın değeri = bilinen CoC fiyatı → 1.4'te). **GARRISON_BAY** CoC'de yok → 1.8'de plan §3.3 tablosuyla. Bulgu: plan KM7 yağma tavanı 250k, CoC 360k → CoC | `test/base2d-data.test.ts` 6/6 (kaynak sürüm, tam liste, seviye/km/maliyet tutarlılığı, örnek CoC değerleri, adetler azalmaz, §3.2 depo değişmezi KM1–9'da tutuyor, yağma her KM'de) | ✅ |
| 1.3 | `base2d/grid.ts`: `GRID` (42, şerit 3, inşa 3..38), `footprintOf` (CoC verisi + `GARRISON_BAY` 3×3 KM2'den 1 adet, plan), `limitAt(type, km)`, `validateLayout(items, km)` (tam kare, inşa alanı, çakışma — tuzak/duvar/engel dâhil, KM adet tavanı, tam 1 Komuta Merkezi; hatalar girdi sırasında, öğe başına), `deployMask` + `canDeployAt` (bina/duvar + 1 kare halka; tuzak ve engel işaret bırakmaz; halka şeride taşar). **Varsayım:** engel kırmızı alan yaratmaz, üstüne gemi bırakılabilir (CoC'de saldırıda engel etkisiz). Not: CoC TH1'de Klan Kalesi 1 adet (yıkık, sonra onarılır) ve İnşaatçı Kulübesi tavanı her KM'de 5 | `test/base2d-grid.test.ts` 8/8 | ✅ |
| 1.4 | `base2d/gems.ts`: `speedUpGems(sn)` / `resourceGems(miktar)` = CoC `globals.csv` kırılımları (1 dk 1, 1 sa 20, 24 sa 260, 1 hafta 1000; 100→1 … 10M→2000), aralarda doğru + kesir atılır, son eğim devam eder (**varsayım:** topluluk sunucu kodundaki CoC interpolasyonu; canlı oyunla doğrulanmadı). `STARTING_GEMS` 500 (plan; CSV `STARTING_DIAMONDS`=250 öğretici sonrası değer olmalı), `BUILDER_DOCK_PRICES` 0/250/500/1000/2000, `nextDockPrice`, `freeBuilders(dock, işler, now)` (iş `endsAt`'te biter). **Engel elmas ödülü ertelendi:** CSV'de miktar yok (CoC'de ayrı ödül döngüsü); plan değeri 0–6 ort. 2 → engel sistemiyle (Faz 2 sunucu, deterministik tohum) | `test/base2d-gems.test.ts` 5/5 | ✅ |
| 1.5 | `base2d/settle.ts`: `BaseState {buildings, resources, gems, boostUntil, settledAt}`; `settleBaseAt` (geri saat → aynı nesne; toplayıcı stoku **tam sayı birim = kaynak×ms/sa** → 1000 küçük adım = tek adım, birebir), ×2 boost aralık kesişimi, toplayıcı kendi `collectorMax`'ında durur; yükseltme `endsAt ≤ now` → seviye+1; **yükseltmedeki toplayıcı üretmez** (CoC), diğer binalar eski seviyeyle çalışır (depo/KM). `collect` (depoya sığdığı kadar, kalan stokta), `storageCapacity` (KM + depolar), `commandCenterLevel`, `startUpgrade(state,id,now,pay?)` ret sırası NO_SUCH_BUILDING→MAX_LEVEL→BUSY→BUY_WITH_GEMS (dron yükseltmeyle değil elmasla alınır)→WRONG_RESOURCE (duvar Lv5+ kristal)→KM_TOO_LOW→NO_BUILDER→NOT_ENOUGH; toplayıcı önce toplanır; 0 sn iş anında biter. `finishNow` = `speedUpGems(ceil(kalan sn))`. Not: CoC'de duvar Lv1 0 altın (resmî veri) | `test/base2d-settle.test.ts` 11/11 | ✅ |
| 1.6 | `base2d/loot.ts`: `lootTable(defender, attackerKm)` — depolanan havuz KM+depolara **kapasite oranında** bölünür (tek havuz `resources`, CoC gibi), savunan KM'sinin %'si (CoC: KM1–6 %20 / 200k tavan, KM7 %18 / 360k, KM8 %16 / 480k…; döteryum %6 / 2k), tavan aşılırsa paylar orantılı küçülür; rafineri/çıkarıcı stokunun %50'si, sondajın %75'i tavansız; `kmPenaltyPercent` 100/80/50/25/5 her paya. `lootTaken(table, {id: yıkılan oran})` (0..1'e kırpılır), `applyLootLoss` (toplayıcı stoktan, kalanı havuzdan) → savunanın kaybı = saldıranın kazancı | `test/base2d-loot.test.ts` 6/6 | ✅ |
| 1.7 | `base2d/trophies.ts`: `trophyOffer` (Elo 400 ölçek, K 60/40 → eşitte +30/−20, tavan 59/39 — **varsayım**, CoC formülü yayımlamıyor; `globals.csv`'deki `*_SCALED_K_FACTORS`/`ELO_OFFSET_DAMPENING_*` anlamı çözülmedi), `trophyResult` (yıldız başına 1/3, 0★ → kayıp teklifi savunana), `destructionPercent` (bina sayısıyla, aşağı yuvarlı; duvarı çağıran dışlar), `starsOf` (%50 / KM / %100), `leagueOf` (CoC `leagues.csv` → `COC_LEAGUES`: 400 Bronz3 … 2000 Kristal3 … 5000 Efsane; galibiyet lig bonusu + günlük yıldız bonusu sandığı verisi üretilmiş dosyada), `protectionAfterDefence` (owner: <%25 yok, %25–49 4 sa, ≥%50/KM 8 sa kalkan + sonra 1 sa muhafız + 6 sa ×2), `shieldAfterOwnAttack` (CoC 3/4/5/**6** sa; plan 3/4/5 dedi, CoC 4.+ saldırıda 6). **Ertelendi (Faz 2):** lig bonusunun yıldız/yıkıma göre oranı (`LEAGUE_BONUS_PERCENTAGES` = [50,70]/[80,100], anlamı doğrulanmadı), günlük 5★ sayacı, kişisel mola (4 sa) | `test/base2d-trophies.test.ts` 7/7 | ✅ |
| 1.8 | `base2d/ships.ts` + `asteraBuildings.ts`. **Kural:** 8 gemi Astera içeriği → barınma (5/2/5/4/14/5/8/8), açılış KM 1–8, eğitim fiyatı (planın Lv1→LvMax uçları arası doğrusal, yuvarlı), eğitim süresi, Lab max (5/5/5/5/3/4/3/3) **plandan** — güncel CoC'de eğitim ÜCRETSİZ (CSV'de `TrainingCost` yok) ama owner K3: ölen gemi gerçek kayıp → fiyat şart. Araştırma maliyet/süre/gereken lab ve HP/DPS çarpanı **CoC arketipinden** (`COC_TROOPS`: Barbar/Okçu/Dev/Büyücü/Şifacı/Domuz Binicisi/Valkür; BOMBER=Büyücü, **EMP=Valkür (varsayım, CoC karşılığı yok)**). `shipyardLevel` = açılış KM'sinin izin verdiği ilk Tersane seviyesi (1/2/5/6/7/8/9/10). `researchStep`, `shipStatMultipliers` (Lv1 = ×1; motor Faz 3'te kullanır), `housingOf`, `armyCapacity` (CoC Army Camp), `clanHangarCapacity` (CoC Clan Castle 10→35), `garrisonCapacity`. `GARRISON_BAY_LEVELS` (plan §3.3: 7 sv, KM2–8, 5..35, 500→1.5M alaşım) `grid`/`settle`/`loot` tarafından ortak kullanılır (`levelsOf` dışa açıldı). HP'si Faz 3'te | `test/base2d-ships.test.ts` 8/8; base2d toplam 51/51 | ✅ |
| 1.9 | Faz 1 kapanışı: `@astera/rules/base2d` girişi (`package.json` exports) + **sunucu `build` betiğine `combat2d` ve `base2d` esbuild alias'ı** (v6 birleştirmesinden beri `combat2d` eksikti → üretim paketi `@astera/rules` önekiyle yanlış çözerdi; alias sırası: özelden genele). Paket denemesi: kalan `@astera/rules` yalnız yorumlarda | `test/base2d-entry.test.ts` 1/1; rules tam takım 4048/4050 (bilinen kırmızı `economy-adjustment` + **`power-range` fast-check rastgele tohumla ara sıra kırmızı**, tek başına 4/4 yeşil — v1 Savaş Gücü testi, v2'de silinecek); server+web typecheck 0 | ✅ |

### 10.2e Faz 2 mimari kararları (benim, 2026-12-02)
- **Üs kuşatması ayrı, deterministik modül: `packages/rules/src/siege2d/`.** Filo motoru (`combat2d`: dizilişler, geri çekilme, Aegis, aşırı ısınma, yönlü kalkan mermileri) açık uzay filo savaşı için kurulu; CoC tipi üs saldırısı başka bir model (birlik karoda akış alanıyla yürür, hedef binayı seçer, kule en yakına ateş eder). Plan §4.1'in "aynı motor + `mode` bayrağı" fikri yerine: aynı belirlilik kuralları (`detMath`, tarama testi, çapraz motor aracı) + ayrı çekirdek. `FLEET_VS_FLEET` (Faz 5) `combat2d`'de kalır. Gerekçe: daha basit, CoC'a sadık, SB-13 (PvP/PvE ayrı ayar katmanı).
- **Kuşatma sayıları CoC'dan (owner: birebir):** gemi HP/DPS/menzil/hız/saldırı hızı/sıçrama = CoC arketipi × Lab seviyesi; bina HP = CoC seviye; 5 kule hasar/menzil/hız/sıçrama/min menzil = CoC; tuzaklar = CoC. Gemilere özgü yetenekler (plan §3.5 "Üs & Duvar Özel Rolü") bunun üstüne.
- **Hava/kara ayrımı yok:** uzayda her kule her gemiyi vurur (CoC'da Hava Savunması bizim 5 kulede yok).
- **Birim:** 1 motor birimi = 1 karo; CoC menzili ÷100 = karo. 30 Hz, 180 sn = 5.400 tick. Çiftler (0.3 kararı), Int32 değil.
- **Yaralar:** yaralı gemi kuşatmaya eksik HP ile girer; sağ kalanın kaybettiği HP döner (owner 2026-12-02).

### 10.5 Faz 2 adımları (TDD; her adım commit)
| # | İş | Doğrulama | Durum |
|---|---|---|---|
| 2.1 | Üretilmiş veriye savaş: kule `combat {range, minRange, attackMs, splash, trigger, hidden}` + seviye `dps` (CoC `buildings.csv` `DPS` kolonu; atış hasarı = DPS × attackMs/1000), tuzak `combat {damageRadius, trigger}` + seviye `trapDamage`/`ejectHousing`, `COC_TROOP_COMBAT` (hız, menzil, attackMs, sıçrama, `prefersDefense`, `jumper`, `flying`). CoC birimi: 1 karo = 100. **Varsayım:** CoC `Speed` = birim/sn → karo/sn = Speed/100 (Barbar 2.2, Dev 1.5, Domuz 3.0); oyun testinde ayarlanır. Ham dosyalara `projectiles/weapons/building_classes.csv` eklendi (hasar orada değilmiş) | `test/siege2d-data.test.ts` 4/4 | ✅ |
| 2.2 | `siege2d/{types,setup,index}.ts`: `SIEGE` (30 Hz, 5.400 tick, 42), `createSiege({layout: SiegeLayoutItem[], seed})` — sv≥1 binalar CoC HP + merkez + `isDefense` (`combat` olanlar) + `revealed` (Ark gizli), duvarlar `Float64Array` karo ızgarası (`wallAt`), tuzaklar silahlı, engeller ve sv0 şantiye yok; `countedBuildings` = bina sayısı. Belirlilik taraması artık `src/siege2d/`'yi de kapsıyor | `test/siege2d-setup.test.ts` 5/5 | ✅ |
| 2.3 | `siege2d/flow.ts`: **hedef BİNA başına** mesafe alanı (plan "hedef sınıfı başına" diyordu; CoC'da birlik seçtiği binaya gider → bina başına daha doğru ve önbellekle ucuz), anahtar `hedef:duvarYoksay`. Hedef ayak izi 0, diğer ayakta binalar kapalı, duvara girmek `wallCost = 10 + hp/25` (plan), atlayıcı için 1, çapraz √2 yalnız iki yan açıksa; Dijkstra + ikili yığın, eşitlikte karo sırası; `nextStep` komşu sırası B-D-K-G sonra çaprazlar (eşitlikte ilk). `invalidateFields` her duvar/bina düşüşünde. Ölçüm: 64 bina + 72 duvar, **0,58 ms/alan** (masaüstü; telefonda ~3×, 2.11'de gerekirse kapalı-karo maskesi önbelleğe alınır) | `test/siege2d-flow.test.ts` 5/5 | ✅ |
| 2.4 | `siege2d/units.ts`: `deployShip(state, {ship, level, x, y, hpLost?, team?})` — arketip satırı (HP, DPS) + `COC_TROOP_COMBAT` (hız/100 karo/sn, menzil/100, `attackTicks` = round(attackMs×30/1000), darbe = DPS×attackMs/1000, sıçrama, atlayıcı, savunma tercihi); SWARM = 5 dron (Barbar); yaralı gemi `hpLost` kadar eksik (en az 1). `stepSiege`: saldıran gemiler bırakılış sırasıyla: hedef öldüyse en yakın ayakta bina (merkez mesafesi, eşitlikte idx; Kalkan/Suikastçı önce savunma; ulaşılamayan atlanır) → menzildeyse (hedef dikdörtgenin kenarına) bekleme bitince vur, değilse ortak alandan bir sonraki karoya yürü; sonraki karo duvarsa (atlayıcı değilse) duvarı hedefle. Bina/duvar düşünce alanlar silinir. REPAIR (DPS<0) burada vurmaz → 2.10. Sıçrama hasarı 2.10'da | `test/siege2d-units.test.ts` 6/6 | ✅ |
| 2.5 | `siege2d/defenses.ts` (`stepSiege`: önce gemiler, sonra kuleler): menzil/ölü bölge kule MERKEZİNDEN; hedef canlı ve içerideyse korunur, değilse en yakın (eşitlikte bırakılış sırası); darbe = DPS × attackMs/1000, **anında iner** (mermi uçuşu yalnız istemci görüntüsü — varsayım; CoC havanında kaçma payı var, oyun testinde bakılır); sıçrama işaretin etrafındaki tüm saldıranlara. Gizli Ark: tetik (6 karo) içine gemi girene kadar ateş etmez, hedeflenmez ve **yolları bükmez** (görünmeyen binanın yeri sızmasın); açılınca alanlar silinir. `hurtUnit/killUnit` | `test/siege2d-defenses.test.ts` 5/5 (tarama `**` yakaladı → `sq()`) | ✅ |
| 2.6 | `siege2d/traps.ts` (`stepSiege`: gemiler → tuzaklar → kuleler): tek atış; tetik içine ilk saldıran girince. Mayın (Bomba) ve EMP Tuzağı (Dev Bomba) hasar yarıçapındaki tüm saldıranlara `trapDamage`. İtici Yay: fırlatma yarıçapındaki (2 karo) en ağır gemileri barınma sınırına kadar alandan atar (**kayıp**, K3), Lv2+ sığmayanlara hasar (güncel CoC). Tuzak **anında** patlar (CoC'daki kısa gecikme yok — varsayım). Üretici düzeltmesi: `ejectHousing` yalnız `EjectRadius`'lu tuzakta (Dev Bomba'da da 30 yazıyordu), `combat.ejectRadius` eklendi. Hava/kara ayrımı yok → her gemi tetikler; savunan gemiler tetiklemez | `test/siege2d-traps.test.ts` 5/5, veri testi güncel | ✅ |
| 2.7 | `siege2d/drops.ts`: `validateDrops(cmds, fleet: FleetShip[{ship, level, hpLost}], mask)` → tam sayı tick `0..5399`, azalmayan sıra, sonlu + alan içi konum, `canDeployAt` (kırmızı alan), filoda kalan gemi (aynı tipten sırayla → hangi yaralının çıktığı belli); ret `{index, code}`: BAD_TICK / OUT_OF_ORDER / BAD_POSITION / RED_ZONE / NO_SHIP_LEFT. `queueDrops` → `state.pending`; `stepSiege` tick başında vadesi gelenleri indirir, `firstDropTick` = commit. Canlı besleme ile tek seferde verme **aynı savaşı** verir (EN-21: sunucu aynı komutlarla yeniden oynar). Zod JSON şekli sunucu rotasında (Faz 3), anlam doğrulaması burada. SWARM yarası: `hpLost` her drona uygulanır | `test/siege2d-drops.test.ts` 4/4 | ✅ |
| 2.8 | Bitiş (`stepSiege` sonu): tick ≥ 5.400, tüm binalar düştü (%100), ilk bırakmadan sonra bekleyen yok + `reserve` 0 + ayakta saldıran yok, ya da `surrender` (bir sonraki adımda, tick ilerlemez). `createSiege({…, reserve})` = filonun bırakılmamış gemi sayısı (her inişte −1). `siegeResult`: `percent` (bina sayısı, duvar/tuzak yok), `commandCenterDestroyed`, `stars`, `destroyed {binaId: düşen HP payı}` (yıkılan 1) → `lootTaken`, `ships [{drop, ship, level, alive, hpLost}]` — SWARM bir dron yaşadıkça yaşar, kaybı 5 dronun eksik HP'sinin ortalaması (ölü dron = tamamı), `ticks`. Birime `drop` sırası eklendi | `test/siege2d-result.test.ts` 5/5 (2.4'ün bir beklentisi %100'de durmaya göre güncellendi) | ✅ |
| 2.9 | `createSiege({…, garrisons: [{buildingId, ships: FleetShip[]}]})` (Garnizon Hangarı ve Klan Hangarı aynı mekanik; duruş HOLD ise çağıran gemi vermez). Saldıran binanın merkezine 10 karo yaklaşınca **ya da bina düşünce** gemiler binanın merkezinde hepsi birden çıkar (`team DEFENSE`, kendi sıra sayacı `released`). Savunan gemi en yakın saldıranı avlar (hedefi canlıyken korur), **düz çizgide** gider (duvar/bina yok sayılır — prototip basitliği, varsayım). Saldıran, 7 karo içinde savunan gemi varsa ona döner (CoC `CHAR_VS_CHAR_RADIUS_FOR_ATTACKER`). Gemi-gemi vuruş menzili = menzil + 0,5 gövde; sıçrama hedefin tarafına. `siegeResult.defenders` ayrı rapor (saldıranın `drop` numaraları etkilenmez) | `test/siege2d-garrison.test.ts` 5/5 | ✅ |
| 2.10 | Roller (plan §3.5, arketipin üstüne; `units.ts` `ROLE`): SWARM duvar aşar; BOMBER duvara ×4, EMP ×3; REPAIR (Şifacı) en yakın yaralı dostuna gider (yoksa en yakın dosta), menzilde |DPS|×reload kadar onu ve sıçrama içindeki dostları iyileştirir (Repair'i iyileştirmez, vurmaz); ASSASSIN inişten sonra **5 sn görünmez** (Thorn görür; CoC Sinsi Goblin modeli — plan "gizli sızma" dedi); EMP darbesi kendi konumundan 2,6 karo içindeki kuleleri **2 sn kilitler**; VORTEX darbesi 2 karo içindekilerin dolumunu **3 sn yarıya** indirir (`locked`/`slowed`). Yalnız Repair kaldıysa savaş biter (CoC). **CoC kazandı:** SNIPER menzili Okçu'nun 3,5'i (plan 7,8), SHIELD'e ön kalkan yok; EMP zırh kırma uygulanmadı (CoC'da zırh yok) | `test/siege2d-specials.test.ts` 7/7 | ✅ |
| 2.11 | `siege2d/hash.ts` `hashSiege` (birim konum/HP, bina/duvar HP, tuzak, tick — tam bit; MP-05 uyuşmazlık kontrolü için de). `test/fixtures/siegeScenarios.ts`: yasal KM5 üssü (duvarlı çekirdek, 5 kule tipi, tuzaklar, garnizon + klan gemileri) üzerinde `km5Mixed` ve `specialsRaid`; `siege2d-golden.test.ts` sabit: `fe1901bd@5400 70% 2★`, `e948c01e@1906 100% 3★`. Çapraz motor aracı kuşatmaları **her tick** hash'liyor → Node/Chromium/WebKit/Firefox **aynı**. Ölçüm (masaüstü): ort. **0,01–0,03 ms/tick**, en kötü ~2 ms (yıkım sonrası alan kurulumu). Bayat alan bütçesi: düşüşten sonra alanlar silinmez, bayatlar; tick başına en çok 2 yeniden kurulum (`beginTick`), eksik alan her zaman kurulur. **Not:** KM5 üssünü 14 gemilik özel akın 63 sn'de %100 yaptı — denge değil belirlilik senaryosu; denge oyun testinde | golden 2/2, flow 6/6, `ALL ENGINES AGREE` | ✅ |
| 2.12 | `?raid2d=1` (yalnız DEV; `pnpm --filter @astera/web dev` → `/?raid2d=1`): `apps/web/src/raid2d-lab/` — `raidSession.ts` (örnek KM5 üssü `siege2d/samples.ts`'ten, 27 gemilik karışık filo, tepsi, `dropAt` = sunucuyla aynı `validateDrops`, saat ilk bırakışta başlar, 30 tick/sn biriktirici, kare başına en çok 1 sn yetişme), `raidRenderer.ts` (düz vektör; VFX briefi dosya başında: kule izi, tuzak kıymığı, yıkıntı — büyüyen hale yok), `Raid2DLab.tsx` (saat, yıldız, %, ipucu, 4×2 tepsi, kırmızı alan seçiliyken görünür, ret → titreşim + `refuse` sesi + mesaj, "Saldırıyı bitir", sonuç kartı + "Yeniden dene"). `@astera/rules/siege2d` girişi + sunucu build alias'ı. **Görsel doğrulama (Playwright 350×812 DPR2) bir hata yakaladı:** ipucu 2→1 satıra inince alan 16 px kayıyor, sonraki dokunuşlar 2 karo yanlış yere düşüyordu → ipucu sabit 32 px. Düzeltmeden sonra 13/13 bırakış doğru, konsol hatası 0. Nişancı menzildeyse bırakıldığı yerden vurur (CoC). **Owner'a:** görünüm geçici prototip (renkli kareler/noktalar); üssün gerçek görünümü (2D / 2.5D / 3D) Faz 4 öncesi owner kararı | `test/raid2d-lab.test.ts` 4/4 (tepsi, ret kodları, saat, **kayıtlı bırakışlar yeni kuşatmada aynı hash'i verir**) | ✅ |
El kitabı (Faz 2): MP-05 (belirlilik), EN-16 (sabit adım), EN-17 (tohumlu rastgele), EN-19 (kare bütçesi), EN-21 (istemciye güvenme: sunucu yeniden simüle eder), SB-13 (PvP/PvE ayrı), SB-19 (öldürme süresi hedefleri), DI-02 (adil kayıp: tuzak/kule görünür telgraf — prototipte).

### 10.2f Faz 3 mimari kararları (benim, 2026-12-02)
- **Üs tek belge:** `v2_bases.doc` (JSONB, okurken Zod) = ekonomi (`BaseState`) + yerleşim + ordu + kuyruk + Lab + garnizon. Yanında yalnız **oyuncular arası sorgulanan** kolonlar: `km`, `trophies`, `shield_until`, `guard_until`, `sector_x/y`, `under_attack_raid_id`, `version`. Plan §6.1'in ayrı bina/duvar/tuzak/envanter tabloları yerine: her değişiklik satırı `FOR UPDATE` kilitler → belgeyi okur → **aynı saf kural fonksiyonu** (`@astera/rules/base2d`, istemci de tahmin için çağırır) → yazar. Gerekçe: tek kilit, yerleşim doğrulaması zaten bütün üs üzerinde, en az kod (EN-21, PE-09).
- **Anahtar hesap (`account_id`):** v1 `players` satırı sezonluk; v2 üssü kalıcı.
- **Elmas:** belgede (`econ.gems`); her giriş/çıkış `v2_gem_ledger` satırı (gerçek para → denetlenebilir).
- **Uzaklık:** üs açılışta bir sektöre (`sector_x/y`, 8×8 ızgara) konur; aynı sektör 1 dk, Chebyshev ≤ 2 → 3 dk, ötesi 5 dk (plan §4.3-1).
- **v2 rotaları yalnız `ASTERA_ENGINE_MODE=v2`'de** kaydolur; testler `testEnv({ ASTERA_ENGINE_MODE: 'v2' })`.
- **Baskın kuyruğu = `v2_raids` tablosunun kendisi** (`scheduled_events` değil: o tablo `season_id NOT NULL` ister, v2'de sezon yok). Durum + zaman sütunları; `advanceRaid` vadesi gelen geçişleri (varış → yörünge / kalkanlıysa dönüş, yörünge 10 dk doldu → dönüş, dönüş inişi → ordu) **hem worker süpürmesinde (`maintain` v2 dalı) hem okumada** yapar (Anlık ilkesi: worker gecikse de oyuncu doğru durumu görür). Kilit sırası: baskın satırı → üs satırları (`account_id` artan).
- **Hedef listesi tek doğruluk kaynağı:** `launch` hedefi ancak o anki `raidTargets` listesindeyse kabul eder (bant atlatılamaz). Bant: saldıranın kupası ±200, boşsa ±400, ±800, sonra sınırsız; KM ≥ kendi − 2; kalkan/muhafız/saldırı altında olan yok; en yakın kupa, en çok 10. Bir saldıran aynı anda tek çözülmemiş baskın.

### 10.6 Faz 3 adımları (TDD; her adım commit; sunucu testleri kendi `_test` DB'sinde, `srvtest.sh`)
| # | İş | Doğrulama | Durum |
|---|---|---|---|
| 3.1 | rules `base2d/doc.ts`: `BaseDoc {econ, placed{id→x,y}, obstacles, army: ArmyShip{ship,level,hpLost}[], nextId}`; `starterBase(now)` = CoC başlangıcı (KM1 `cc` 19,19 · `dock1` · `ref1` · `ext1`, CoC `STARTING_GOLD/ELIXIR` 750/750, 500 elmas, 8 enkaz); `layoutOf` → `LayoutItem[]` (kuşatmaya doğrudan girer); `placeNew(doc, type, x, y, now)` (yerleşim kuralı → sv0 ekle → `startUpgrade`; id `n<k>`; ret `BAD_PLACE {errors}` veya yükseltme kodu, dron = `BUY_WITH_GEMS`); `moveItem` (enkaz taşınmaz). **Tuzaklar artık bina gibi** (`BaseItemType` = bina ∪ tuzak; `levelsOf` tuzak seviyelerini de verir) → tek inşa/yükseltme yolu | `test/base2d-doc.test.ts` 7/7; base2d+siege2d 116/116; 3 paket typecheck 0 | ✅ |
| 3.2 | `drizzle-kit generate --name astera_v2_core` → `0276_astera_v2_core.sql` (yalnız v2 tabloları; snapshot temizdi). `v2_bases` (PK `account_id` → accounts cascade; `doc` `$type<BaseDoc>`; `km` 1–10, `trophies` ≥0, `sector_x/y` 0–7 CHECK; `shield_until`, `guard_until`, `under_attack_raid_id`, `version`), `v2_gem_ledger` (`delta`, `balance` ≥0 CHECK, `reason`, `ref`), `v2_raids` (durum CHECK 8 değer, `flight_sec` ∈ 60/180/300, `engine_version` 'v2.1', zaman damgaları, `fleet`, `snapshot {layout, garrisons}`, `commands`, `result`). Her hesap FK'si kendi indeksinin başında (reclaim testi kuralı) | `v2-schema` 3/3 + schema-drift + migration + account-deletion + fk-index: 18 dosya 109/109 | ✅ |
| 3.3 | `services/v2/base.ts` `openBase` (ilk okuma kurar; sektör seçimi `pg_advisory_xact_lock` altında en boş sektör, eşitlikte en düşük `y×8+x`; `onConflictDoNothing` → yarışan ilk okumalar tek satır) + `baseView` (okuma **yazmaz**, `settleBaseAt(now)` ile gösterir; `serverNow` döner). `routes/v2/base.ts` `GET /api/v2/base`, `app.ts`'de yalnız `ASTERA_ENGINE_MODE=v2`. İstemci sınırı: `apps/web/src/api/v2Schemas.ts` `baseViewSchema` (Zod; tip `isBaseItemType` koruyucusuyla, rules `grid.ts`). Test yardımcısı `test/v2helpers.ts` `v2App()` (boş DB, sabit saat, `commander(name).call(method, url, body)`, `later(ms)`) | `v2-base` 5/5 (kurulum + 1 sa üretim, 6 yarışan okuma = 1 satır, sektör sırası, 401, v1'de 404), grid 9/9 | ✅ |
| 3.4 | rules: `buyDock` (CoC dron fiyatı elmasla, hemen hazır; NO_MORE_DOCKS / BAD_PLACE / NOT_ENOUGH_GEMS{price}), `clearObstacle` (CoC `obstacles.csv`: `OBSTACLES` DEBRIS=Small Stone 2×2 500 alaşım 10 sn, WRECK=Tree Trunk, ICE_SHARD=Pine Tree, SPORE=Mushrooms, ASTEROID=Large Stone 3×3 20k 15 sn; dron gerekir — `econ.otherJobs`, `idleBuilders` bunları da sayar), `settleDoc` (üretim + biten temizlik → enkaz gider, `OBSTACLE_GEMS` döngüsünden elmas, `obstaclesCleared`). **Elmas döngüsü (6,0,4,5,…) birincil kaynaktan DOĞRULANMADI** (wiki erişilemedi; CSV'de yok). `placeNew` önce `settleDoc`. Sunucu: `mutateBase(db, hesap, saat, sebep, op)` — satır `FOR UPDATE`, `under_attack_raid_id` varsa `UNDER_ATTACK` 409, `settleDoc` → op → yaz (`km` = KM seviyesi, `version`+1); elmas değiştiyse defter satırları: önce `OBSTACLE` (settle), sonra işlem sebebi. Rotalar: `POST /api/v2/base/{place, move, upgrade, finish, collect, builders/buy, obstacles/:id/clear}` (Zod; kural reddi 409 `{error: kod, params}`). **Bilinen:** `km` kolonu KM yükseltmesi tembel bittiğinde bir sonraki yazıma kadar eski kalır (hedef aramasında ±1 gecikme; baskın anlık görüntüsü settle eder). Plan'daki `PUT layout/:slot` (çoklu düzen) Faz 4 editörüne kaldı | `v2-economy` 8/8 (yarışan 2 inşa → 1 evet + NO_BUILDER, tek ödeme), base2d 63/63 | ✅ |
| 3.5 | rules `base2d/army.ts` (belge alanları: `training`, `research`, `researching`, `repair`, `garrison`, `garrisonPosture` DEFEND/HOLD, `clanHangar`; `settleDoc` önce `settleArmy`): `trainShips` (Tersane seviyesi ≥ geminin `shipyardLevel` yoksa LOCKED; Filo Hangarı odası = ordu + kuyruk + tamirdeki; fiyat peşin, araştırma seviyesinin fiyatı; sırayla biri bitince öteki), `cancelTraining` (iade, sonrakiler öne çekilir — CoC), `startResearch` (Lab yok NO_LAB, tek iş BUSY, LAB_TOO_LOW, MAX_LEVEL; bitince ordu + garnizon + tamirdeki o tip yükselir — CoC), `landFleet` (**v1 Tamirhane kuralı:** ≤%20 yara inişte iyileşir, fazlası kalır), `startRepair` (tüm yaralılar rıhtıma: eğitim fiyatı ve süresinin yara payı, iş bitene kadar ordudan çıkar; tek iş), `shipCanFight` (≥%95 HP kaybı savaşamaz — v1), `shipMaxHp` (CoC arketip HP; SWARM'da bir dron), `moveToGarrison/moveToArmy`. Bu fonksiyonlar **settle edilmiş belge** bekler (`mutateBase` yapar; döngüsel import olmasın diye). Sunucu `routes/v2/army.ts`: `POST /api/v2/shipyard/train`, `DELETE /api/v2/shipyard/queue/:index`, `POST /api/v2/lab/research`, `POST /api/v2/dock/repair`, `POST /api/v2/garrison/move {ship,count,to}`, `POST /api/v2/garrison/posture`. Plan'daki tek `garrison/assign` yerine `move` (iki yön). Klan Hangarı bağışı Faz 5 (klan) | `base2d-army` 8/8, base2d+siege2d 125/125, `v2-army` 3/3, v2 sunucu 19/19 | ✅ |
| 3.6 | Baskın: hedefler (kupa bandı + KM ≥ kendi−2), launch (1/3/5 dk), abort; worker varış → ORBIT_READY, 10 dk dolunca dönüş, kalkan yarışı | rota + worker testleri | ⏳ |
| 3.7 | rules `siege2d/aftermath.ts`: `fleetAfter` (k. bırakış = o tipin ilk kullanılmamış gemisi; ölen gider, yaşayan yarasıyla, inmeyen bırakış → gemi sağlam döner), `garrisonsAfter` (bölme başına; açılmamış bölme dokunulmaz; `garrisons[].firstDrop` eklendi, hash değişmedi). Sunucu: `services/v2/siege.ts` — **scout** (ORBIT_READY şart; hedef o an korumalıysa `RETURNING SHIELDED`; başka baskın altındaysa TARGET_BUSY; `snapshot {layout, garrisons (duruş DEFEND ise bölme + Klan Hangarı), loot: lootTable(hedef, saldıran KM)}` dondurulur; savunan `under_attack`; yanıt: tuzaksız, gizli kulesiz, gemisiz yerleşim + ganimet toplamı), **commit** (ilk bırakış; tick ≤ 60 (2 sn pay) yoksa FUTURE; `validateDrops` → `BAD_DROPS {index, code}`; saldıranın kalkanı `shieldAfterOwnAttack`; `ACTIVE`, TTL +225 sn; yanıt: tam yerleşim + garnizonlar + tohum), **checkpoint** (tick ≤ geçen + 60, sıra korunur), **finish** (`endTick` = teslim anı, son bırakış ≤ endTick ≤ geçen + 60, yoksa BAD_END; yoksa savaş doğal sonuna oynar). `services/v2/resolve.ts` `resolveRaid`: saklı girdilerden aynı kuşatma (yedek = bırakış sayısı) → `fleetAfter`/`garrisonsAfter`/`lootTaken(snapshot.loot)` → iki üs sıralı kilit → savunan: settle, `applyLootLoss`, garnizon/klan gemileri güncel, kalkan/muhafız `max`, boost, kupa, `under_attack` temiz; saldıran: kupa; baskın `RETURNING` + `result {survivors, stars, percent, ccDestroyed, loot, trophies, defenderTrophies, ticks}`. `advanceRaid`: SCOUTING 45 sn → `RETURNING EXPIRED` + savunan serbest; ACTIVE TTL veya 30 sn sessizlik → `resolveRaid(null)`; dönüş inişi ganimeti depoya **sığdığı kadar** ekler (CoC). abort SCOUTING'de savunanı bırakır. Görünümde `result` (çözüldükten sonra iki taraf da görür). **Kararlar/eksikler:** ganimet tüm gemiler ölse de döner (CoC: ganimet anında saldıranın); saldıranın kalkanı her saldırıda 3 sa düşer (`priorAttacks` sayacı yok — sonra); geri tarihli bırakış penceresi ≤ son checkpoint (≤10 sn) — sunucu yeniden oynadığı için hile alanı dar, Faz 7'de bakılacak | `siege2d-aftermath` 3/3; `v2-siege` 7/7 (keşif gizliliği + kilit, 45 sn zaman aşımı, commit retleri, **sunucu sonucu = saklı girdilerin yeniden oynanışı**, ganimet/kupa/kalkan/garnizon, dönüşte ordu + ganimet, sessiz komutan 30 sn'de worker'la çözülür, yarışan 2 finish → 1, teslim tick'i); v2 sunucu 39/39 | ✅ |
| 3.8 | 3.6–3.7 içinde bitti: TTL + 30 sn sessizlik → worker/okuma `resolveRaid`; dönüş inişi (ordu + ganimet); scout'tan sonuca `under_attack` kilidi (`mutateBase` UNDER_ATTACK). Savunanın "Canlı İzle"si = 3.9 replay (ACTIVE'de de açık) | `v2-siege` sessiz komutan + kilit, `v2-raids` iniş, `v2-economy` UNDER_ATTACK | ✅ |
| 3.9 | `GET /api/v2/raids/:id/replay` (`raidReplay`): iki taraf da, **ilk bırakıştan itibaren** (canlı izleme + sonrası); öncesi `NOT_STARTED` (tuzaklar sızmasın); yabancıya 404. `V2_ENGINE_VERSION = 'v2.1'`; satırın sürümü farklıysa `replayable: false` + yalnız özet (plan §4.3-8) | `v2-siege` 8/8 | ✅ |
| 3.10 | (owner onayı 2026-12-02) Silindi: `physicalBattle.ts` + testi, `escape.ts` `RaidInput.physical`/`replayV2` dalı, `battleReplay.buildPhysicalReplay` + `persistBattleReplay.physical` + `captureBattleReplay` `physical` seçeneği + `battle-replay-physical` testi, `combat2d-routing` testinin fiziksel `resolveRaid` bölümü. **Bilerek BIRAKILDI:** `combat2dRuleset.ts` (ruleset 22 kapısı) + `PHYSICAL` gövde ailesi + `clanSupport` dalı + `combat.ts` koruması + okuma tarafı `PhysicalReplayData` tipi — kapı silinirse fiziksel gemiler v1 kural setlerine sızar; tamamen kaldırmak `hulls/types/intel/flight/hullAccess/clanWar` + web `roster/reportScene/schemas/Gallery`'yi kapsayan geniş bir geri alma, ayrı owner kararı (v1 kapanınca toplu temizlik) | rules 4112/4113 (yalnız bilinen `economy-adjustment`), sunucu replay/escape/klan 14 dosya 218/218, 3 paket typecheck 0 | ✅ |
| Kapı | **Tam sunucu paketi** 4 parçada, kendi `_test` DB'lerinde (scratchpad `srvshard.sh`, ~10 dk): 590 dosya, 6.975 test; tek kırmızı `n1-contract` "her istemci şema modülü N-1 kaydında" → `test/n1/record.setup.ts`'e `v2Schemas` eklendi, 10/10. **Faz 7'ye not:** `tools/n1-contract.mjs` (dağıtım öncesi, canlı istemciyle kıyaslar) v2'de canlı istemcide olmayan `v2Schemas`'ı görecek; v2 kırıcı sürüm olduğundan o kontrol v2 çıkışına göre ayarlanacak | ✅ 3.1–3.9 |

### 10.7 Faz 4 — 3D üs arayüzü (owner 2026-12-02: 3D eğik ortografik kamera + Synty)
Okunanlar: `apps/web/CLAUDE.md` (beş ilke + game feel), `docs/ui-kit.md` (kit zorunlu, token'lar, 350 px), el kitabı yönlendirme (UI-*, GF-*, AN-*, EN-19 kare bütçesi). Varlık: `~/…/game-assets/library/models/buildings/polygon-scifi-worlds` + `space-props/polygon-scifi-space` (Synty, owner lisansı teyitli; FBX, cm birimi, 1,5k–25k üçgen/model, `SciFi_Planets_SHD` atlas malzemesi). **Dönüşüm:** Node'da `FBXLoader` (+ küçük `document` şimi; doku yüklenmez, atlas elle bağlanır) → `GLTFExporter` (`FileReader` şimi, `tools/radiation-bomb-assets.mjs` deseni) — Blender gerekmez.
| # | İş | Doğrulama | Durum |
|---|---|---|---|
| 4.1 | Model seçimi `apps/web/src/v2base/kitModels.ts` (18 bina + 3 tuzak + 5 enkaz, Bastion Lv 1/4/7/10 dört görünüm) + `pnpm exec tsx tools/v2-base-assets.mjs` → `public/assets/v2base/base-kit.glb` (meshopt, 3,07 MB; ham 16,8 → weld 11,5 → meshopt 3,07) + `atlas-worlds/space.webp` 1024 px; tavan: ayak izinin %86'sı (duvar %100), yükseklik ≤ 1,5 × ayak izi; `CREDITS.md` + kütüphane `usage.json` | `v2base-kit.test.ts` 2/2 (her node yerde, ayak izi içinde, ortalı); kontak sayfaları gözle | ✅ |
| 4.2 | `v2base/baseView.ts` (karo↔dünya, sahne öğeleri, duvar yönü, `itemAt`, zoom 42/28/10 karo, hedef kelepçesi) + `BaseScene.tsx` (R3F, izometrik ortho 45°/35,26°, `MapControls` döndürmesiz, düğüm başına bir `InstancedMesh`, canvas güverte dokusu, ≤ 8 px hareket = dokunma) + DEV `?v2base=1[&base=km5]` | `v2base-view` 9/9; 350×740 Playwright: modeller + atlas doğru, merkez dokunuşu → KM Lv5. **Sonraya not:** KM modeli kahraman olacak kadar büyük değil; boş dikey alana uzay arka planı; ışık düz; tuzaklar kendi üssünde görünür (saldırıda gizlenmeli); 44 duvar × 1,6k üçgen — S22 ölçümü 4.10'da | ✅ |
| 4.3 | `v2base/gate.ts` (giriş yapmışken `GET /api/v2/base`; yalnız 404 → v1, diğer hata v2'de kalır) + `App.tsx` kapısı (`servers`/`ready` aşamasında; v2 kabuğu tembel yüklenir) + `Api.v2Base`, `keys.v2Base` + `hudModel.ts` (telefonda `settleDoc` ile saniyelik tahmin, EN-21; `layoutMoment` sahneyi yalnız inşaat bitince yeniler) + `V2Shell.tsx` (kit `ResourceHud` 3 kaynak + Elmas; KM/kupa/dron/kalkan `StatusChip`) + kite `gem` tonu ve `--gk-gem` + `V2_ART.gem` (Layer Lab, CREDITS) + `base2` i18n 6 dil | `v2base-gate` 3/3, `v2base-hud` 5/5; i18n + app-height + tokens yeşil; **uçtan uca:** yerel v2 sunucusu (`astera_v2_view` DB, port 3190, `ASTERA_ENGINE_MODE=v2`) + vite 5191 → API ile kayıt → yeniden yükleme → v2 üssü + HUD, 350×740 taşma yok. **Bilinen kırmızı (bu daldan değil):** `game-ui/type-scale` `.gk.wiki-room` 14px. Düzeltme: `raid2dLab.css` 100dvh → `var(--app-h, 100dvh)` (2.12'den kalmıştı). **Sonraya:** v2 kabuğunda menü/çıkış yok; başlangıç üssünde binalar küçük | ✅ |
| 4.4a | Kurallarda tek komut tablosu `base2d/ops.ts` `applyCommand` (PLACE/MOVE/UPGRADE/FINISH/COLLECT/BUY_DOCK/CLEAR); sunucu rotaları ona bağlandı | `base2d-ops` 6/6; sunucu v2 6 dosya 37/37 | ✅ `3df870a4` |
| 4.4b | Bina kartı: `cardModel.ts` (ret = aynı komutun kural cevabı; KM şartı, bitirme elması, toplanabilir stok, enkaz bedeli) + `BuildingCard.tsx` (kit `ContextCard`/`GameButton`/`CostLine`; `NOT_ENOUGH` düğmeyi kilitlemez, bedel eksik işaretli kalır) + `commands.ts` `predict`/`newer` + `useBaseCommand` (anında tahmin → yanıt; eski sürüm yanıtı yok sayılır; hata → yeniden çek) + `api/v2Commands.ts` + sahnede seçim çerçevesi (yere yatık kare halka, `--gk-self`) + ret tostu (ses `refuse` + titreşim `warn`) + kite `CostLine` `gem` kalemi + `baseDocSchema` artık `BaseDoc` tipinde + `base2.items/card/refuse` 6 dil | `v2base-card` 7/7, `v2base-predict` 3/3, `cost-line` 7/7; oynanış: KM kartı, enkaz → Temizle → alaşım 750→250 + dron 0/1 anında, 11 sn sonra dron 1/1 + elmas 500→506, enkaz sahneden kalktı. **Sonraya (VFX briefli):** temizleme sürerken dron/toz yok, elmas ödül anı yok | ✅ |
| 4.4c | `shopModel.ts` (4 raf, kurulu/limit, kilitliyse açan KM, ilk seviye bedeli, dron elmas fiyatı; `fitsAt` = sunucunun yerleşim kuralı, taşınan kendisiyle çakışmaz; `freeSpot` merkeze en yakın yasal yer; `ghostOrigin`) + kite `ShopTile` (`gk-bshop`, kilitli = neden + basmaz; galeride) + kite `move` glifi + `tools/v2-base-icons.mjs` (22 model ikonu, oyun açısı, 128 px) + `ShopSheet` (kit `Sheet` + `GameTabs` + `TileGrid`) + sahnede hayalet (yarı saydam model + yeşil/kırmızı ayak izi, hayalete basılı sürükleme kamerayı kilitler) + `PlacementBar` + kartta Taşı aracı + Mağaza düğmesi + `cost.ts` | `v2base-shop` 7/7, `shop-tile` 2/2, `icons` 46/46; oynanış 350×740: Mağaza → Alaşım Deposu → hayalet → Yerleştir → kristal 750→450 + dron 0/1 anında; KM seç → Taşı → sürükle → onay; sunucu günlüğü clear/place/move 200. **Sonraya (VFX briefli):** inşaat süren bina bitmiş gibi görünüyor (iskele/dron yok) | ✅ |
| 4.5 | Ordu komutları (TRAIN, CANCEL_TRAIN, RESEARCH, REPAIR, GARRISON, POSTURE) ortak `applyCommand` tablosunda; sunucu ordu rotaları buna devreder; `commandRequest` artık yöntem de taşır (sıradan çıkarma DELETE) + `armyModel.ts` (hangar yeri, sıra, 8 gemi satırı: fiyat/kilit/ret, Lab satırları, garnizon, yaralı sayısı) + `ArmySheet` (4 raf: Tersane/Araştırma/Garnizon/Tamirhane; kit `GameTabs`, `ShopTile`, `QueueSlot`, `ProgressBar`, `Choices`) + alt-solda Ordu düğmesi, bina kartında ilgili rafı açan düğme + gemi adları ve yeni ret metinleri 6 dilde. Gemi görseli: v1'in geçici `HULL_ART` eşlemesi | `base2d-ops` 7/7, `v2base-army` 4/4, `v2base-card` 7/7, sunucu v2 37/37, i18n 120/120; oynanış 350×740: Tersane + Filo Hangarı kur → Ordu → 2 Sürü sıraya → kristal 450→50, hangar 10/20; Lab yokken tek satır uyarı; sheet açıkken alt düğmeler gizli. **Sonraya:** v2 gemilerinin kendi görselleri | ✅ |
| 4.6 | İstemci baskın şemaları (`raidViewSchema`, `raidTargetsSchema`) + API (hedefler, liste, gönder, geri çağır) + `raidModel.ts` (her ayağın saati sunucu zamanlarından; süresi dolan ayak `due` → istemci yeniden sorar; `nextRefresh` en yakın bitişte sorgu; `myRaid`; `incomingAlarm`; `readyShips` = savaşabilen gemiler) + `RaidSheet` (hedefler kitin `PickRow`'u ile, filo kitin `UnitCard`'ı ile, gönder; baskın sürerken ayak + saat + filo + geri çağır) + alt-solda Saldır + Ordu yuvarlak düğmesi + baskın `TimerPlate`'i + savunana gelen filo `Banner` alarmı (ses + titreşim) | `v2base-raid` 7/7, web v2 + i18n 169/169; iki oyunculu oynanış 350×740: gönder → savunanda "Üssüne bir filo geliyor 2:39" → durum → Geri çağır → "Filo dönüyor 28 sn · Geri çağrıldı"; konsol hatası 0. **Yörüngede Saldır düğmesi 4.7'de** (canlı ekran gelince). **Bulgu (Faz 5'e):** herkes aynı kupadayken hedef listesi eşitlikte hesap kimliğine göre sıralanıyor → herkes aynı 10 üssü görür (yığılma); CoC gibi rastgele/dönüşümlü seçilmeli. Gelen filo alarmı 30 sn sorgu + ayak bitişinde sorgu; anlık bildirim (event stream / push) Faz 5 | ✅ |
| 4.7 | `LiveRaidScreen`: keşif, tepsi, bırakma, 3D canlı kuşatma, checkpoint/finish, sonuç kartı (VFX briefli) | testler + oynanış | ⏳ |
| 4.8 | `ReplayViewerV2` (1×/2×/4×) | testler + görüntü | ⏳ |
| 4.9 | KM 1 → 2 eğitimi | testler + oynanış | ⏳ |
| 4.10 | Kapı: 350×740 + 1440×900 Playwright oyun testi, 0 konsol/taşma hatası, kit uyumu, S22 FPS | `tools/visual.mjs` + ölçüm | ⏳ |
