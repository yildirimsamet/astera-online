# v2 Tasarım İncelemesi — Plan ve Defter (2026-12-16)

Owner isteği (2026-12-16): Profesyonel bir game designer gibi düşün ve "v2 şu an ne durumda?" sorusunu cevaplayan ayrıntılı bir inceleme yap. Bu dosya incelemenin planı ve defteridir. Kod değişmez. Çıktı bir rapordur: `docs/v2-tasarim-incelemesi-2026-12-16.md`.

**Her context sıkıştırmasından sonra:** önce §1 (Unutma) ve §8 (Defter) okunur, sonra defterdeki "sıradaki adım"dan devam edilir. Bir bulgu ortaya çıktığı an rapor dosyasının "Ham bulgular" bölümüne yazılır. Hiçbir bulgu "sonra yazarım" diye bellekte tutulmaz.

---

## 1. Unutma — her aşamada geçerli kurallar

1. **Esas olan koddur, ama çelişkinin iki yönü var.**
   - (a) Belge eski veya yanlış kalmış, kod doğru olabilir.
   - (b) Belge owner'ın istediğini doğru yazıyor, kod tersini yapıyor ve bu henüz fark edilmemiş olabilir.
   - Her çelişkide hangisinin doğru olduğunu owner'ın **en yeni tarihli kararı** belirler. Bakılacak yerler: belge tarihi, commit mesajı, memory.
   - Karar bulunamıyorsa kendin seçme. "Çelişki" bulgusu olarak yaz ve açık sorulara ekle.
2. **Belge önceliği** (yukarıdaki kazanır):
   1. Owner'ın konuşmadaki son sözü.
   2. Konu planlarındaki tarihli owner cevapları.
   3. Brief: `docs/astera-v2-game-design-brief.md` (12-04, vizyon belgesi).
   4. `docs/astera-v2-tam-entegrasyon-plani.md`.
   5. `docs/game-design.md` (çoğunlukla v1).

   Brief'ten sonraki tarihli bir karar brief'le çelişiyorsa yeni karar geçerlidir. Brief'in güncellenmemiş olması ayrı bir bulgudur.
3. **Referans gözü:** CoC, OGame, Starsector ve GSB aynı sorunu nasıl ve neden çözmüş, bağlam farkı ne?
   - Yüzey değil gerekçe kopyalanır (`DF-06`).
   - CoC rakamları owner kararıyla (12-02) birebir alındı. Bu rakamlar CoC döngüsüne göre ayarlı. CoC'de uçuş süresi, yakıt, galaksi ve kalıcı filo kaybı yok. Her ekonomi ve ilerleme bulgusunda bu bağlam farkı sorulur.
   - CoC telefonda: adb `R5CT62VLZWW`, owner izinli. Gerçek para, sohbet ve klan eylemi yok. Ekran görüntüleri `docs/coc-study/` altına (untracked).
   - Starsector ve GSB için WebSearch, wiki ve geliştirici blogları kullanılır.
4. **Doğru/yanlış ölçütü, sırayla:**
   1. Kanıtlanabilir yanlış: hesap, simülasyon veya kodla gösterilen (baskın strateji, kaçınılmaz kartopu, ölü kaynak, imkânsız zamanlama, belge-kod çelişkisi, birbirini iptal eden sistemler).
   2. Hedef hisse ters: brief'teki his ve "savaş oyunun kalbi" (owner 12-07/08).
   3. Owner ölçütü (CLAUDE.md): daha eğlenceli mi, daha çok hırs yaptırıyor mu, daha çok taktik ve akıl oyunu açıyor mu?
   4. Anlaşılırlık: oyuncu sonucu önceden tahmin edebiliyor mu, kaybedince nedenini görüyor mu?
   5. Maliyet ve değer: eklediği eğlence getirdiği karmaşıklığa değiyor mu?
5. **Kurallar fikir eleme filtresi değildir** (CLAUDE.md, 2026-11-18). Bir öneri owner kararını değiştiriyorsa elenmez. Ödünleşim olarak sunulur: hangi kararı (belge ve tarih) nasıl değiştirir, oyuncuya kazancı ve bedeli ne?
6. **Kanıt dürüstlüğü:**
   - Her bulgu üç seviyeden biriyle etiketlenir: **Kanıtlı** (hesap, sim, kod veya ekran), **Güçlü gerekçe** (ilke ve referans) ya da **Varsayım** (playtest ister).
   - v2'nin gerçek oyuncusu yok, bu yüzden oyuncu davranışı tahminleri varsayımdır.
   - El kitabında `Elaboration` veya `Claimed, unverified` etiketli bir ilke kanıt gibi sunulmaz.
   - Simülatör kural tutarlılığında güvenilirdir. v1'de gelir, istihbarat ve savaş davranışında yanıldı (`reports/sim-gerceklik-2026-09-22.md`, ana checkout).
7. **Taze göz değilim.**
   - v2'nin büyük kısmını ben yazdım, bu yüzden kendi işimi "anlaşılır" bulma yanılgısına açığım.
   - Önlem: ilk oynayış (A1) kod ve belge okumadan önce yapılır.
   - Her ekranda sorulacak soru: "Kodu bilmeyen biri yalnız ekrana bakarak ne anlar?"
   - Gerçek taze göz yalnız yeni bir testçidir (`PT-01`). Bu sınır rapora yazılır.
8. **Telefondaki hissi ölçemem.** Game feel, dokunuş hissi ve S22 akıcılığı yargıları owner'ın S22 playtest listesine aktarılır. Masaüstü FPS telefonu temsil etmez.
9. **Kod ve dosya sınırları:**
   - Kod değişmez. Owner istemedikçe commit yapılmaz.
   - v2 worktree'sinde başkasına ait yaklaşık 142 commit edilmemiş değişiklik var (3D bina `.glb` dosyaları vb.). Dokunma, stash yapma.
   - Yalnız iki yeni dosya yazılır: bu plan ve rapor. Ekran görüntüleri ve scriptler `out/v2-review/` altına gider (`out` gitignore'da).
10. **Yerel oyun kurulumu:**
    - Kendi veritabanım `astera_v2_review`. Owner'ın `astera_v2_play` veritabanına ve 3101/5175 portlarındaki süreçlere dokunma.
    - Migrate komutu `ASTERA_ENGINE_MODE=v2` ile çalıştırılır.
    - API kendi portumda (öneri 3111), web kendi portumda (öneri 5185) açılır. API'ye `RATE_LIMIT_SIGNUP_MAX=50` verilir.
    - Tüm hesaplar tek script çalıştırmasında açılır (signup limiti).
    - Viewport 350×812, DPR 2.
    - Yalnız benim başlattığım süreçler durdurulur. Local Postgres tmpfs üzerinde, reboot veritabanını siler.
    - Ayrıntı: memory `astera-v2-local-db`. Seed örneği: `apps/server/zz-local-seed.ts` (untracked, owner'ın; okunur, değiştirilmez).
11. **Uzun testler yok.** Ekonomi ve sezon simülasyonları, snowball audit'i çalıştırılmaz (CLAUDE.md uzun test kuralı).
    - Rakamlar kurallardan küçük bir hesap scriptiyle çıkarılır (scratchpad veya `out/v2-review/`).
    - Oyun içi savaş simülatörü (`MeydanSimScreen`) serbesttir.
    - Ağır komutlar `tools/heavy.mjs` ile çalıştırılır.
12. **Sub-agent yok.** Owner 12-08: işi ben yaparım.
13. **Soru disiplini:**
    - İnceleme sırasında owner'a soru sorulmaz. Sorular rapordaki "Açık sorular" bölümünde X ve Y seçenekleri ile ödünleşimleri birlikte toplanır.
    - Yalnız incelemeyi durduran bir engel varsa sorulur.
14. **Botlar:** Rapor iç belgedir, botlar konuşulabilir. Oyuncuya görünecek metin önerilerinde bot ifadesi geçmez (CLAUDE.md §1 kilidi). Botlar core tamamlandıktan sonra gelir (owner 12-02), bu yüzden bot yokluğu bulgu sayılmaz.
15. **Bulgu sayılmayanlar** (owner kararıyla ertelenmiş işler): onboarding ve tutorial (12-02; owner 12-16: "onboarding eski, henüz yapılmadı, bakma, pas geç"), hero, klan hangarı ve korsanlar (ilk sürümden sonra, 12-04), botlar, müzik (owner bulacak, 12-15).
    - Bunların yokluğu bulgu değildir.
    - Bunların yokluğunun başka bir sisteme etkisi bulgudur. Örnek: "tutorial olmadan oyun kendini anlatıyor mu?"
16. **Owner acemi.** Raporda geçen her terim bir cümleyle, oyundaki karşılığıyla açıklanır. Rapor kısa ve net olur.

---

## 2. Hedef ve kapsam

**Soru:** v2 bir oyun olarak şu an ne durumda? Hangi geliştirme aşamasında (prototip, vertical slice, alpha)? O aşamanın kapısından geçiyor mu? Nesi doğru, nesi yanlış, nesi eksik? Release'e ne kalmış?

**Kapsam içi (11 konu):**

| # | Konu | Ana soru | Dayanak |
|---|---|---|---|
| K1 | Vizyon tutarlılığı | Brief, planlar ve kod aynı oyunu mu anlatıyor? | `DF-01`, `DF-07` |
| K2 | Core loop ve iç içe döngüler | Döngü kapanıyor mu? Oyuncu 10. dk, 3. gün ve 4. haftada ne yapıyor? | `DF-03` |
| K3 | Savaş (kalp) | Okunuyor mu? Counter net mi? Savaş içinde anlamlı karar var mı? Kaybeden nedenini görüyor mu? Baskın kompozisyon var mı? | Bölüm `05`, `06`, `DI-02`, `DF-12` |
| K4 | Savunan deneyimi | Offline saldırıya uğrayan ne hissediyor? Geri dönüş sebebi var mı? | `DI-02` |
| K5 | Ekonomi ve ilerleme | Kaynak/gider, seviye süreleri, inşaatçı darboğazı, ölü kaynak, enflasyon | `PE-01`, `PE-08`, `PE-09` |
| K6 | Kartopu ve adalet | Hedef bandı, KM farkı, yeni oyuncu koruması, geride kalanın dönüşü | `PE-10`, `DI-02` |
| K7 | Karmaşıklık yükü | v1 galaksisi artı CoC üssü iki oyun mu? Kaç kaynak, bina, ekran var? Ne kesilebilir? | `DF-05`, CLAUDE.md §1 |
| K8 | ~~İlk 5 dakika~~ | **KAPSAM DIŞI** (owner 12-16: onboarding eski, yapılmadı, pas geç) | — |
| K9 | Monetizasyon | Gem, hızlandırma, rewarded reklam; pay-to-win algısı | `ML-05` |
| K10 | HUD, his, performans | 350 px okunabilirlik, karar desteği, geri bildirim, ölçülmüş FPS | `apps/web/CLAUDE.md`, bölüm `02`, `04` |
| K11 | Yayın hazırlığı | v1'den v2'ye geçiş, v2 ölçüm olayları, soft launch yolu | `ML-03`, `PT-04` |

**Kapsam dışı:** onboarding/tutorial/FTUE (K8, owner 12-16), kod kalitesi review'u, optimizasyon uygulaması, lore, deploy, bot tasarımı.

---

## 3. Aşamalar

Her aşama aynı şekilde kapanır: defter (§8) güncellenir ve ham bulgular rapora yazılır. Bir aşama bitmeden sonrakine geçilmez. Toplam tahmin 7–9 saat; ilk tahmin olan 5–7 saat, plan ayrıntılanınca güncellendi.

### A0 — Hazırlık (≈20 dk)

- **Ne:** Kaynak envanteri (§6) doğrulanır ve tamamlanır. Owner kararlarının zaman çizelgesi çıkarılır (§7). Yerel v2 oyunu ayağa kaldırılır.
- **Nasıl:**
  - Belgeler için `git log -1 --format=%cs -- <belge>` kullanılır.
  - Memory'deki v2 dosyaları ve brief §2 ile §6 okunur.
  - Kurulum §1.10'daki gibi yapılır.
- **Dikkat:**
  - Belgelerdeki "durum" veya "ilerleme" bölümleri koddan eski olabilir.
  - Worktree HEAD'i not edilir (başlangıçta `6f214828`). İnceleme sırasında başka bir oturum commit atarsa fark yazılır.
- **Doğrulama:** v2 üssü 350 px'te açılıyor, envanter ve zaman çizelgesi defterde.

### A1 — İlk oynayış: taze göz (≈45 dk)

- **Ne:** Yeni oyuncu (P1) olarak ilk 15 dakika oynanır: üs, ilk inşaat, ilk toplama, galaksi, ilk saldırı denemesi. Onboarding/tutorial yargılanmaz (owner 12-16); bakılan, çekirdek ekranların ve döngünün kendisinin okunup okunmadığıdır.
- **Nasıl:**
  - Bu aşamadan önce kod ve plan **okunmaz**. Yalnız ekrana bakılır.
  - Her adım için yazılanlar: beklediğim, gördüğüm, kaç dokunuş sürdüğü, belirsiz kalan, geri bildirim gelip gelmediği.
  - Her adımın ekran görüntüsü alınır.
- **Dikkat:**
  - "Bunu biliyorum çünkü yazdım" bilgisi kullanılmaz (§1.7).
  - Onboarding'e hiç bakılmaz (owner 12-16). Ekran okunabilirliği K10, döngünün görünürlüğü K2 bulgusudur.
- **Doğrulama:** P1 notları ve ekran görüntüleri `out/v2-review/a1/` altında. K2/K10 ham bulguları raporda.

### A2 — Niyet: belgeler (≈60 dk)

- **Ne:** Owner ne istiyor? Her sistem için istenen davranış ve kaynağı çıkarılır.
- **Okunacaklar** (§6, tarih sırasıyla): brief'in tamamı, mekanik listesi, entegrasyon planının §1 ve §10–11 defterleri, araştırma ağacı, okunabilirlik, meydan-kuşatma (§6, §14), savaş kalbi, dikdörtgen yerleşim, filo savaş (2 dosya), filo zekâsı, odak emri, savaş review'u, optimizasyon planı, v2 UX karşılaştırması ve memory'deki owner cevapları (ekonomi 12-09 vb.).
- **Çıktı:**
  - Raporda bir "Niyet tablosu": sistem, istenen davranış, kaynak (belge §, tarih).
  - Hedef his tek cümle olarak yazılır, tasarım sütunları listelenir.
  - Belgeler arası çelişkiler bulgu olarak yazılır (K1).
- **Dikkat:**
  - Niyet durum demek değildir. Bu aşamada kod yok, yalnız "istenen" var.
  - Çelişkide en yeni tarih kazanır (§1.2).
  - Ertelenmiş işler işaretlenir (§1.15).
- **Doğrulama:** Niyet tablosu 11 konunun hepsini kapsıyor.

### A3 — Gerçek durum: kod (≈90 dk)

- **Ne:** Niyet tablosunun her satırı için kod ne yapıyor? Karşılaştırma sonucu dört durumdan biridir: var, kısmen, yok, **tersi**.
- **Okunacaklar:**
  - Kurallar: `packages/rules/src/base2d/*` (econ, ships, tech, defence, loot, trophies, orbit, gems, neutral, modules, weapons, probe, settle), `packages/rules/src/combat2d/*`, `packages/rules/src/siege2d/*`, `research.ts`, `baseRuleset.ts`, `combat2dRuleset.ts`.
  - Sunucu: `apps/server/src/services/v2/*` ve `/api/v2` rotaları.
  - İstemci: `apps/web/src/v2base/*` (V2Shell bayrakları).
  - Feature flag'ler.
  - Kural testleri: bir test, niyetin koddaki kanıtıdır.
- **Çıktı:** Niyet tablosuna "Kod durumu" sütunu eklenir. Rakamlar koddan alınır, belgeden alınmaz. "Tersi yapılmış" ve "belge eski" bulguları yazılır.
- **Dikkat:**
  - Kapalı flag arkasındaki özellik "yok" sayılır ve bu ayrıca not edilir.
  - v1'den gelen kodun v2 modunda gerçekten çalışıp çalışmadığına bakılır (`ASTERA_ENGINE_MODE=v2` yolu).
  - Commit edilmemiş değişiklikler de mevcut durumun parçasıdır (`git diff --stat`).
  - Ölü kod bildirilir, silinmez.
- **Doğrulama:** Her niyet satırının kod durumu dolu ve kanıtı `dosya:satır` olarak yazılmış.

### A4 — Derin oynayış: personalar (≈75 dk)

- **Ne:** A2–A3'te çıkan sorular oynayarak doğrulanır.
- **Personalar:**
  - **P2, 7. gün oyuncusu:** Seed ile KM4–5 üs. Günlük döngü oynanır: topla, inşa et, araştır, saldır, savunma raporunu oku.
  - **P3, hırslı oyuncu:** En hızlı ilerleme yolu, gem ile hızlandırma, hedef seçimi.
  - **P4, saldırıya uğrayan:** Saldırı sonrası rapor, kayıp, kalkan, intikam, tamir.
  - **P5, saldıran:** Keşif, meydan, kuşatma, odak emirleri, kapsüller. Kazanan veya kaybeden nedenini görüyor mu?
  - **P6, uzun süre girmeyen:** 24 saat toplanmayan üretim, 3 günlük Silent Space ve geri dönüş anı.
  - **P7, klan:** Klan v2'de ne sunuyor?
- **Nasıl:** Gerekli hesaplar tek script çalıştırmasında açılır (§1.10). Durumlar seed ile kurulur. Savaşlar için `MeydanSimScreen` kullanılır.
- **Dikkat:**
  - Bu aşamada artık bilgiliyim. Yargı yine yalnız ekrandaki bilgiyle verilir.
  - Telefon hissi S22 listesine gider (§1.8).
- **Doğrulama:** Her persona için yolculuk notu ve ekranlar `out/v2-review/a4/` altında.

### A5 — Sistem gözü: rakamlar (≈75 dk)

- **Ekonomi:**
  - Her kaynağın KM'ye göre saatlik girişi ile giderleri (bina, gemi, araştırma, tamir, yakıt) karşılaştırılır.
  - Seviye başına süre hesaplanır (`PE-08`).
  - İnşaatçı darboğazı ve gem ile hızlandırmanın etkisi ölçülür.
  - Bir saldırının beklenen ganimeti (collector %50, storage %20) ile maliyeti (yakıt, uçuş süresi, kalıcı gemi kaybı) karşılaştırılır. Saldırmak kârlı mı?
  - Kalkan süreleri incelenir.
- **Savaş:**
  - Gemi tipi matrisi kurulur: her tipin counter'ı var mı?
  - Baskın kompozisyon aranır.
  - Saldırı-savunma dengesi incelenir. "Savunan çok güçlü" sorunu owner'ın 12-03 tarihli açık konusudur.
  - KM farkının etkisi ölçülür.
- **Uç durumlar:** hiç girmeyen oyuncu, en zengin oyuncu, gem harcayan oyuncu, yeni oyuncu ile KM10 karşılaşması.
- **Nasıl:** Kural tablolarını okuyan küçük bir hesap scripti yazılır, uzun simülasyon kullanılmaz (§1.11). Savaş için `MeydanSimScreen` ve kural fonksiyonları kullanılır.
- **Dikkat:**
  - CoC bağlam farkı (§1.3).
  - Kanıtlı bir bulgunun hesap çıktısı rapora girer.
  - Ekonomi rakamları owner kararıdır (12-09), değişiklik önerisi ödünleşim olarak sunulur (§1.5).
- **Doğrulama:** Ekonomi tablosu ve savaş matrisi raporda.

### A6 — Referans gözü (≈45 dk)

- **Ne:** A1–A5'te çıkan her ciddi soru için CoC, OGame, Starsector ve GSB'nin çözümü incelenir: nasıl, neden, bağlam farkı ne, Astera'ya uyar mı?
- **Nasıl:** CoC telefonda oynanır. Diğerleri için WebSearch ve wiki kullanılır.
- **Dikkat:** Yalnız açık sorulara bakılır, genel tur yapılmaz. Referans kanıt gibi abartılmaz; başka oyunda işe yaraması bizde işe yarayacağını kanıtlamaz.
- **Doğrulama:** Her ciddi bulgunun referans satırı var.

### A7 — Sentez ve rapor (≈75 dk)

- **Ne:** Ham bulgular birleştirilir, tekrarlar ayıklanır, bulgular önem sırasına konur.
- **Bulgu formatı:** ID (B-01), konu (K1–K11), gözlem, kanıt (`dosya:satır`, ekran, hesap), neden sorun (ilke ID ve referans), kanıt seviyesi, önem (Kritik / Önemli / Küçük), öneri, bedel, değiştirdiği owner kararı (belge ve tarih).
- **Rapor bölümleri:**
  1. Bir sayfalık özet: v2 hangi aşamada, kapıdan geçiyor mu, en kritik 3–5 konu.
  2. Konu karnesi: K1–K11 için yeşil, sarı veya kırmızı, gerekçesiyle birlikte.
  3. Bulgular, önem sırasıyla.
  4. Owner kararını değiştiren öneriler (ayrı liste).
  5. Owner için S22 playtest listesi.
  6. v2 ölçüm olayı önerileri.
  7. Açık sorular (X ve Y seçenekleri, ödünleşimleriyle).
- **Dikkat:**
  - El kitabındaki `checklists.md` dosyasının ilgili bölümleri geçirilir. Kullanılan ilke ID'leri yazılır.
  - Terimler açıklanır (§1.16).
- **Doğrulama:** Rapor §1.4–§1.6 kurallarına uyuyor ve her bulgunun kanıtı var.

---

## 4. Persona listesi

| ID | Kim | Hangi aşamada |
|---|---|---|
| P1 | Yeni oyuncu, ilk 15 dk | A1 |
| P2 | 7. gün oyuncusu | A4 |
| P3 | Hırslı oyuncu | A4, A5 |
| P4 | Saldırıya uğrayan | A4 |
| P5 | Saldıran | A4, A5 |
| P6 | Uzun süre girmeyen | A4, A5 |
| P7 | Klan üyesi veya lideri | A4 |

## 5. Rapor dosyası

`docs/v2-tasarim-incelemesi-2026-12-16.md` dosyası A1'de açılır. A7'ye kadar içinde yalnız "Ham bulgular" ve "Niyet tablosu" bölümleri büyür.

## 6. Kaynak envanteri (A0'da doğrulanır)

v2 worktree'sindeki belgeler (dosya değişiklik tarihi). **A0 doğrulaması (git son commit tarihi):** hepsi commit'li ve temiz, tek istisna `astera-v2-game-design-brief.md`: **hiç commit edilmemiş (untracked)**. Vizyon belgesi yalnız bu diskte duruyor (süreç riski, raporda "Yayın hazırlığı" altında küçük not). Commit tarihleri: mekanik-listesi 12-03, ux-karsilastirma 12-03, arastirma-agaci 12-11, muharebe-okunabilirlik 12-06, tam-entegrasyon 12-09, savas-kalbi 12-10, dikdortgen 12-11, game-design 12-05 (dosya 12-11 ama commit 12-05; v1 ağırlıklı, v2 için dikkatli oku), filo-uygulama-durumu 12-14, review-duzeltme 12-14, filo-yol-haritasi 12-15, filo-zekasi 12-15, meydan-kusatma 12-15, meydan-odak 12-15, savas-review 12-16, optimizasyon 12-15.

- 12-03: `astera-v2-mekanik-listesi-2026-12-03.md`, `v2-ux-karsilastirma-2026-12-03.md`
- 12-04: `astera-v2-game-design-brief.md` (vizyon)
- 12-06: `arastirma-agaci-plani-2026-12-06.md`, `muharebe-okunabilirlik-plani-2026-12-06.md`, `ui-kit.md`
- 12-09: `astera-v2-tam-entegrasyon-plani.md`
- 12-10: `savas-kalbi-plani-2026-12-08.md`, `asset-pipeline.md`
- 12-11: `dikdortgen-yerlesim-plani-2026-12-11.md`, `game-design.md`, `review-sight.md`
- 12-14: `filo-savas-uygulama-durumu-ve-devir-2026-12-14.md`, `review-duzeltme-defteri-2026-12-11.md`
- 12-15: `filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md`, `filo-zekasi-plani-2026-12-14.md`, `meydan-kusatma-plani-2026-12-06.md`, `meydan-odak-emri-plani-2026-12-15.md`, `savas-review-2026-12-15.md`, `v2-optimizasyon-plani-2026-12-15.md`

Memory'deki v2 dosyaları: `astera-v2-plan`, `v2-keep-v1-galaxy`, `astera-v2-economy-1209`, `astera-research-tree-1206`, `astera-two-phase-battle`, `astera-battle-heart-plan-1208`, `astera-fleet-modules-handoff-1214`, `astera-fleet-mind-plan-1214`, `astera-ships-review-1215`, `astera-v2-optimisation-plan`, `astera-v2-local-db`, `astera-v2-tutorial-deferred`, `astera-v2-core-before-bots`, `battle-is-the-heart`, `battle-references-starsector-gsb`, `design-references-ogame-coc`, `coc-phone-free-use`, `astera-aggressive-look`, `astera-base-camera-perspective`, `astera-asset-pipeline-1209`.

El kitabı: `~/Desktop/Coding/MyProjects/game-dev-handbook/`. Bölümler `01`, `04`–`07`, `09`, `10` ve `checklists.md`.

## 7. Owner kararları zaman çizelgesi (A0'da doldurulur)

Bu kararlar sorgulanabilir. Değiştirmeyi öneren her bulgu "Değiştirelim mi?" diye sorar (§1.5). Bilinen başlıca kararlar:

- 12-02: v2 v1'in yerine geçer, herkes KM1'den başlar. CoC rakamları birebir alınır. Gem satılır ve hızlandırma vardır. Yaralar kalıcıdır. Tutorial ertelenir. Botlar core'dan sonra gelir.
- 12-03: v1 küre galaksisi kalır, üs üçüncü ekrandır. Yakıt, hız ve istihbarat kalır. En uzak uçuş 15–25 dk sürer. Bütün ev filosu savunur ("savunan çok güçlü" konusu açık).
- 12-04: Brief vizyon belgesi oldu. Hero, klan hangarı ve korsanlar ilk sürümden sonra gelir. En yakın komşuya uçuş 2–3 dk sürer. Görünüm yarı cosy, yarı agresif sci-fi.
- 12-06/07/08: İki fazlı savaş (meydan, sonra kuşatma); düşman formasyonu görülür; erken çıkış cezası. Araştırma PoE benzeri ağaçtır.
- 12-07/08: Savaş oyunun kalbidir. K1–K4 kararları (savaş kalbi planı).
- 12-09: Ekonomi rakamları (Silent Space 3 gün, 24 saat toplayıcı durması, gemiler ×1,5, gemi döteryumu, 12 saat rafineri).
- 12-14/15: Filo modülleri, odak emri 3 hak ve 6 sn aralık, meydan ile kuşatma tek savaş gibi hissettirir.

---

## 8. Defter

**Durum:** A0 bitti (2026-12-16 02:10). A1 başlıyor.

**Sıradaki adım:** İNCELEME BİTTİ (2026-12-16 ~07:10). Rapor: `docs/v2-tasarim-incelemesi-2026-12-16.md`. Temizlik yapıldı (zz-review-km.ts silindi, süreçler kapandı, astera_v2_review düşürüldü). Owner'ın §7 açık sorularına cevabı bekleniyor. Commit yok.

**Tarayıcı aracı:** `scratchpad/play/server.mjs` (port 9411, tek sayfa 350×812 DPR2 mobil). Komut: `echo "<js, page değişkeni>" | ./run.sh <shot|-> [bekle_ms]`; düğme koordinatları `cat btn.js | ./run.sh - 100`. `getByText` büyük harf dönüşümü yüzünden `/^metin$/i` regex ister; echo içinde `\n` ve `/.../` regexleri bozuluyor → heredoc dosyası kullan. Scratchpad: /tmp/claude-1000/s/724633492620/scratchpad/play.

**Kurulum (yeniden başlatmak gerekirse):**
- DB `astera_v2_review` (5433, tmpfs: reboot siler). Migrate: `apps/server` içinde `DATABASE_URL=postgres://astera:astera@localhost:5433/astera_v2_review ASTERA_ENGINE_MODE=v2 node --env-file=../../../blindspace/.env --import tsx src/cli/migrate.ts`.
- API :3111: aynı env + `PORT=3111 RATE_LIMIT_SIGNUP_MAX=50 BOTS_ENABLED=false`, `node --max-old-space-size=1536 --env-file=../../../blindspace/.env --import tsx src/index.ts`, log `out/v2-review/api.log`. Rules değişirse API yeniden başlat (tsx, watch yok).
- Web :5185: `apps/web` içinde `ASTERA_API=http://localhost:3111 pnpm exec vite --configLoader runner --host 0.0.0.0 --port 5185 --strictPort` (`--configLoader runner` şart, yoksa config yüklenmez). Log `out/v2-review/web.log`.
- Owner'ın 3101/5175 (`astera_v2_play`) ve 3100 süreçlerine dokunma.
- Seed (A4 için, A1'de KULLANMA): `apps/server/zz-local-seed.ts <kullanıcı>` kaynak+gem+3 nötr üs verir.
- İş bitince: API/web süreçlerini kapat, `astera_v2_review` DB'sini sil.

**HEAD takibi:** başlangıç planında `6f214828`; A0'da `9fe3f28b` (başka oturum 12-16 01:41–01:47 iki commit attı: kuşatma review belgesi + "üs çalışırken tezgâh/lab ışıkları"). **Worktree'de başka bir oturum aktif olabilir**: dosyalara dokunma, bulguları hangi HEAD'e göre yazdığını belirt. Rapor HEAD'i A3 başında yeniden not edilecek.

**Usul kararları:**
- 2026-12-16 owner: onboarding eski, henüz yapılmadı; bakılmaz, K8 kapsam dışı.
- 2026-12-16: Oynayış koddan önce yapılır (A1), çünkü ilk bakış tek kullanımlıktır (`PT-01`) ve ben taze göz değilim (§1.7).

**Ara notlar:**
- (boş)
