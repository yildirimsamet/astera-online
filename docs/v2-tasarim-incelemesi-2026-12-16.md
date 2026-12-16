# Astera v2 — Oyun tasarımı incelemesi (2026-12-16)

Plan ve defter: `docs/v2-tasarim-incelemesi-plani-2026-12-16.md`. Ham notlar (git dışı): `out/v2-review/a1..a5/`.
İncelenen kod: `blindspace-astera-v2` HEAD `9fe3f28b`. Kod değiştirilmedi.
Kapsam dışı (owner kararı): onboarding/tutorial, hero, klan hangarı, korsanlar, botlar, müzik.
**Owner kararı 2026-12-16:** Canlıya yeni sürüm **taze bir v2 galaksisiyle** çıkılacak; v1 galaksisi dönüştürülmeyecek. İnceleme bu temelde yapıldı: yerel ortam `ASTERA_ENGINE_MODE=v2` ile, v2 `openGalaxy`'nin açtığı taze galakside çalıştı.

**Kanıt seviyeleri:**
- **Kanıtlı:** kod, hesap ya da ekranla gösterildi.
- **Güçlü gerekçe:** ilkeye ve referans oyunlara dayanıyor.
- **Varsayım:** playtest ister.

**Önem:**
- **Kritik:** çözülmeden çıkış olmaz.
- **Önemli:** oyuncu deneyimini belirgin bozar.
- **Küçük:** cila.

---

## 1. Özet

**v2 nerede?** Bu bir *dikey dilim*: oyunun her ana parçasının oynanabilir, cilalı bir örneği var. Üs kurma, üretim, kazı, sonda, uçuş ve iki aşamalı savaş (meydan, sonra kuşatma) uçtan uca çalışıyor. Zafer anı tatmin edici: kargo canlı doluyor, roket ganimetle dönüyor. CoC'den taşınan ekonomi iskeleti tutarlı; alaşım fazlası duvarlara gidiyor, kristal darboğaz.

**Kapı:** Alfa kapısından (dışarıdan oyuncu çağırma) **henüz geçmiyor**. Engel motor değil, döngünün iki ucu:

1. **Saldıracak hedef yok** (B-01, Kritik). Sıfırdan açılan v2 galaksisi hiç nötr üs kurmuyor ve botların üssü yok. Owner'ın 12-04 kararı "ana kaynak yağma"; ama erken galakside yağmanın yakıtı yok. Tek hedef KM±2 bandındaki, kalkansız gerçek oyuncular. Canlıya taze v2 galaksisiyle çıkılacağı için (owner 12-16) bu doğrudan canlıya taşınır.
2. **Saldırmadan önce kazanıp kazanmayacağını bilemiyorsun** (B-02, Önemli). Sonda raporu düşman filosunu listeliyor, ama güç karşılaştırması yapmıyor. Yanlış bir tahmin, saldıranın bütün ordusunu kalıcı olarak siliyor. Yenilgi ekranı da nedenini söylemiyor. A4'te KM4 ordum ~30 saniyede bitti.
3. **Orta-geç savaş dengesi denetimsiz** (B-03, Önemli). Erken oyunun denge testi var ve geçiyor. KM5 ve KM8'de küçük bir turnuva yaptım:
   - Bir kombinasyon %100 kazanıyor (Muhafız + Mızrakçı).
   - Girdap %0, EMP %13 kazanıyor.
   - Girdap ile EMP kartta aynı sayıları gösteriyor.
4. **İlk saat kaya arzına bağlı** (B-04, Önemli). KM1'de tek rafineri var ve yükseltilemiyor. KM2'nin 7 ön koşul yapısı alaşımla ~9 saat sürüyor; kaya varsa ~1 saat. Gemiler kristal istiyor; ilk oturumda filo kurulamadı.
5. **Yanlış öğreten iki küçük hata** (B-05, Önemli, Kanıtlı). Kazı paneli "her şey kaybolacak" diyor ama hiçbir şey kaybolmuyor. Kazıcı dönünce de HUD güncellenmiyor. İkisi birlikte oyuncuya "kazı zararlı" dersini veriyor.

**Belge-kod tutarsızlığı:** Owner'ın brief'i (`astera-v2-game-design-brief.md`) iki konuda eski kalmış:
- Brief "ana gelir pasif" diyor, karar 12-04'te "yağma" oldu.
- Brief "11 gemi" diyor, kodda 13 gemi var.

12-13'te surlar geri geldi ve stratejik silahlar gizlendi. İkisi için de belgede owner kararı yok (B-09).

## 2. Konu karnesi

| Konu | Durum | Gerekçe |
|---|---|---|
| K1 Vizyon tutarlılığı | 🟡 | Kod 12-04 kararlarını izliyor. Brief eski kalmış (Ç1, Ç2, Ç9). Sur ve silah değişikliğinin karar kaydı yok (B-09). |
| K2 Core loop | 🔴 | İnşa → topla → kazı halkası kapanıyor. Saldırı halkası hedef yokluğunda açık (B-01). "Tekrar dene" halkası yok (B-06). |
| K3 Savaş | 🟡 | Meydan okunuyor, güç çubuğu ve odak emri iyi, erken denge testli. Orta-geç denge (B-03) ve "neden kaybettim" (B-02) eksik. Süre 25–60 sn kuralını aşıyor (B-08). |
| K4 Savunan deneyimi | ⚪ | Kod var: kalkan 4/8 sa, 6 sa ×2 üretim, yeniden yapım yarı fiyat. **Oynanarak doğrulanmadı.** |
| K5 Ekonomi | 🟡 | İskelet tutarlı. KM1→KM8 yalnız pasif ≈125 gün. Yağmanın oranı hedef arzına bağlı (B-01, B-04). Orta-geçte döteryum gizli bir saldırı tavanı (B-07). |
| K6 Kartopu ve adalet | 🟡 | KM±2 bandı, KM cezası tablosu ve kalkan var. Taze galakside hedef darlığı adaletsiz değil, ama boş. Üst KM'ye saldırı serbest ve bilgisiz (B-02). |
| K7 Karmaşıklık | 🟡 | v1 sızıntıları duruyor: "Komuta Çekirdeği 9 / koloni" satırı, v1 popup'ları, kayıt ekranındaki v1 başlangıç paketi metni (B-10). Kaynak ve ekran sayısı makul. |
| K8 İlk 5 dk | — | Kapsam dışı. |
| K9 Monetizasyon | ⚪ | v2'de elmas satın alma yolu yok. Kaynaklar 500 başlangıç elması ve engeller. Erken tasarım aşaması; pay-to-win riski şimdilik yok. |
| K10 HUD ve his | 🟡 | Zafer anı, yerleştirme ve "en acil zamanlayıcı" iyi. Etiketsiz kart sayıları, "Neutral T3" çevrilmemiş, sonda ile roket ganimet farkı açıklanmıyor (B-11). FPS ölçülmedi. |
| K11 Yayın hazırlığı | 🔴 | Taze v2 galaksisi (owner 12-16) hedef üretmiyor (B-01). v2 ölçüm olayları yok. v1 yüzeyleri v2'de hâlâ görünüyor (B-10). |

🟢 iyi · 🟡 sorunlu ama yolda · 🔴 çıkışı engelliyor · ⚪ doğrulanmadı

## 3. Bulgular (önem sırasıyla)

### B-01 — Taze v2 galaksisinde saldırılacak hedef yok · K2/K5/K11 · Kanıtlı · **Kritik**

**Gözlem:**
- `services/v2/seat.ts:24 openGalaxy`, shard'ı, sezonu ve göktaşı saatini kuruyor. Ama hiç NEUTRAL dünya oluşturmuyor; nötr dünyalar yalnız v1 sezon kurulumunda üretiliyor (`services/season.ts:410`).
- G4'ün (`c8b58c46`) "terk edilmiş üs" PvE'si yalnız var olan NEUTRAL satırlarına uygulanıyor.
- v2'de botların üssü yok. Bot süpürmesi v1'e ait (`worker/loop.ts:381`).
- Yerel review DB'sinde `v2_neutral_bases = 0` idi.

**Neden sorun:** Owner kararı 12-04: "ana kaynak yağma". Hedef ~3 ayda KM8.
- Yalnız pasif üretimle KM8 ≈125 gün sürüyor (A5).
- Yağma ise pasifi eziyor: KM4 tam ordusu tek T1 baskınında 160K getirdi, yaklaşık 10 saatlik üretim, ordu/yağma ≈%6 (A4).
- Yani ilerleme hızı tamamen hedef arzına bağlı. Hedef yoksa oyun pasif bir bekleme oyununa dönüyor.

20 oyunculu bir galakside en yakın komşunun medyan uzaklığı 2.750 birim. Bunların çoğu kalkanlı, Sessiz Uzay'da ya da bandın dışında olacak. (`DF-03` döngü kapanmalı, `PE-01` kaynak akışı.)

**Referans:**
- **CoC:** Hedef havuzu *global*. Eşleştirme milyonlarca üsten anında rakip buluyor ve "Next" ile rakip değiştirilebiliyor. Hedef bulmak hiçbir zaman sorun değil. Bağlam farkı: bizde galaksi başına ≤1000 oyuncu var ve hedef fiziksel olarak uzayda duruyor.
- **OGame:** Inaktif oyuncular ("inaktif farmı") ve sürekli yeni gelenler hedef havuzunu doldurur. Erken sunucuda hedef darlığı OGame'in de bilinen sorunudur; çözümü sunucuyu kalabalık açmaktır.

**Öneri (seçenekler):**
- (a) **Önerilen:** v2 `openGalaxy` her KM bandı için yeterli sayıda terk edilmiş üs kursun. Sayı aktif oyuncuya göre ölçeklensin, göktaşı arzı gibi (`baseAsteroidLevelWeights` modeli). Yağmalanınca 12 sa dinlensin (`NEUTRAL_REST_MS` zaten var). Altyapı hazır: G4 PvE'si (`raids.ts`, `neutral.ts`) NEUTRAL satırı olan her dünyada çalışıyor; A4'te elle eklenen 3 nötr üsle uçtan uca oynandı.
- (b) v2 botlarına üs vermek: hedef arzı canlı görünür ama owner kararı "önce çekirdek, sonra botlar" (12-02) ve bot işi büyük.
- (c) İkisi birlikte: açılışta nötr üsler, botlar sonra.
- v1 galaksisini dönüştürme seçeneği owner 12-16 kararıyla kapandı.

**Bedel:** (a) orta: üretim kuralı, test ve denge (nötr ganimet ekonomiye ne kadar para basıyor).

### B-02 — Saldırı kararı desteksiz, yenilgi öğretmiyor · K3/K6/K10 · Kanıtlı (ekran) · **Önemli**

**Gözlem:**
- Sonda raporu ganimeti, kuleleri ve evdeki düşman filosunu listeliyor (iyi). Ama benim filomla karşılaştırma yok.
- KM4 → KM7'ye saldırı serbest (`KM_REACH` yalnız aşağıyı sınırlıyor). Hiçbir uyarı yok.
- Sonuç: 19 gemi ~30 saniyede gitti, %0. Kayıp kalıcı (`army 0`, enkaz yok).
- Yenilgi ekranındaki "NELER OLDU?" yalnız kendi başarılarımı sayıyor ("En çok hasarı Nişancı verdi 2.088", "Zırhın 981 hasarı savuşturdu"). Düşmanın ne getirdiği ve neden kaybettiğim yazmıyor.
- "Sürü ×6" kartı ile "23 Sürü kaybettin" satırı farklı birim sayıyor (grup ve tek drone).

**Neden sorun:** Oyunun ana kararı "bu üsse saldırayım mı?". Bedeli günlerin kristali. `DI-02`: kayıp adil ve öğretici olmalı. Kör karar ve ardından açıklamasız kayıp, "haksızlık" hissinin klasik tarifi. (apps/web/CLAUDE.md "Decision support".)

**Referans:**
- **CoC:** Savunan ordu yok. Saldıran, üssü ve kuleleri görerek saldırır ve ordusu zaten harcanabilir; risk küçük.
- **OGame:** Savaş simülatörü (topluluk aracı, sonra resmî) casus raporunu yapıştırıp sonucu tahmin etmeyi sağlar. Kalıcı filo kaybı olan oyunlarda simülatör standart hale gelmiştir.
- **Starsector:** Savaştan önce iki filonun gücünü karşılaştırır ve gerekirse "kaçınılmaz yenilgi" uyarısı verir.

**Öneri:**
- Sonda raporuna ve gönderme ekranına kaba bir güç tahmini koy: "Muhtemel sonuç: ağır yenilgi / yakın / rahat zafer". Kaynak, `createField` ile birkaç tohumluk bir hızlı simülasyon olabilir; sonda verisi zaten var.
- Yenilgi karnesine en az bir "neden" satırı ekle: "Düşman 16 gemi, toplam can ×2", "Bombacıları zırhına karşı etkiliydi".

**Bedel:** Tahmin orta (istemcide birkaç meydan simülasyonu ~1 sn), karne satırı küçük.

**Owner kararı:** Kalıcı saldıran kaybı (12-03/04) değişmiyor; öneri yalnız bilgi ekliyor.

### B-03 — Orta-geç meydan dengesi denetimsiz · K3 · Kanıtlı (küçük örnek) · **Önemli**

**Gözlem:**
- `siege2d-early-balance.test.ts` yalnız KM2/KM3'ü kapsıyor: tek tip ≤%70, lider ≤%80–84.
- KM5 ve KM8'de turnuva yaptım: eşit housing, lv1, 2 tohum, iki taraf (`out/v2-review/a5/meta.ts`).
  - **KM5:** Muhafız + Bombacı %86 (erken testin eşiğinin üstü), tek tip Muhafız %0.
  - **KM8:** Muhafız + Mızrakçı **%100**; tek tip Mızrakçı ve Suikastçı %75; **Girdap %0, EMP %13**.
- Girdap ve EMP aynı CoC arketipinde (Valkyrie). Bu yüzden kartları aynı sayıları gösteriyor (A1).

**Neden sorun:** Baskın bir kompozisyon, çeşitliliği ve counter oyununu öldürür. Ölü gemiler de araştırma ve kristal tuzağına döner (`SB-04`, savaş dengesi bölümü).

**Uyarı:** Örnek küçük. Maliyet farkı hesaba katılmadı (KM6+ gemiler döteryumla ödeniyor). Yetenekler ve modüller dahil değil.

**Öneri:** Erken denge testinin KM5 ve KM8 eşdeğerlerini ekle. Girdap ve EMP'ye ayrı rol ve sayı ver.

**Bedel:** Test küçük; dengeleme orta (FS Faz 5 işiyle birleşir).

### B-04 — İlk saatin hızı kaya arzına bağlı; ilk oturumda filo yok · K2/K5 · Kanıtlı (hesap + ekran) · **Önemli**

**Gözlem:**
- Başlangıç 750 alaşım / 750 kristal (CoC değeri, `base2d/doc.ts:103`).
- KM1'de tek rafineri ve tek çıkarıcı var, ikisi de yükseltilemiyor (200/sa).
- KM2 7 ön koşul yapı istiyor: 1.400 alaşım + 550 kristal + KM 1.000 alaşım. Alaşım tarafı ≈9 saat.
- Kaya varsa kazıcı tek seferde 700 getiriyor (~6 dk), KM2 ~1 saatte geliyor.
- Gemiler kristal: Sürü 200, Zırhlı 450. Yapılardan sonra 150 kristal kaldı; ilk oturumda tek gemi bile yapılamadı (A1).

**Neden sorun:** İlk oturumun tek eğlenceli doruğu savaş, ama ilk oturumda savaşa ulaşılamıyor. Kaya sayısı da aktif oyuncuya göre dinamik (`asteroidSpawn.ts`), yani ilk saatin hızı rastlantıya bağlı. (`PE-08` seviye süreleri; onboarding kapsam dışı, ama bu ekonomi sabiti.)

**Referans:**
- **CoC:** İlk 10 dakikada hazır bir ordu ve goblin haritası saldırısı var (tutorial). İlk saatlerde inşaatlar saniyeler sürer.
- Owner'ın 11-20 tarihli v1 kararı da bu yöndeydi ("5 dk anında inşaat").

**Öneri:**
- KM1'de rafineriyi 2. seviyeye açmak, ya da başlangıç kristalini ~1.200 yapmak (Sürü ×6 = 1 tam KM1 ordusu).
- Ya da bu sorunu onboarding'e bırakmak (hazır filo). **Owner seçimi.**

**Bedel:** Küçük (sabitler).

### B-05 — Kazı uyarısı yanlış, HUD bayat → yanlış ders · K10/K2 · Kanıtlı · **Önemli**

**Gözlem:**
- Kazı panelinde şu uyarı var: "Döndüklerinde havuzda yalnız 0 yer olacak: 287 alaşım ve 413 kristal sığmaz ve kaybolur." Depolar boştu; kazıcı döndü ve hepsi depoya girdi (DB'de 559→849 / 200→610).
- **Kök neden:** `apps/web/src/lib/collect.ts:105 haulAtHome` v1'in `planet.bufferAlloyCap/bufferCrystalCap` alanını okuyor. Bu alan v2'de 0. Çağrı yolu: `GalaxyView.tsx:3123 useHaulHome` → `FocusPanel.tsx HaulHomeLine`. Metin `locales/tr/world.ts:487-489` içinde.
- Ayrıca `mining_return` olayında HUD güncellenmiyor; kaynaklar ancak sayfa yenilenince görünüyor.

**Neden sorun:** İkisi birlikte "uyarı haklıymış, kaynak kayboldu" izlenimi veriyor. Oyuncu erken oyunun en verimli gelirini (kazı) bırakır.

**Öneri:** v2'de bu hesabı base deposundan (`storageCapacity`) yap. `mining_return` olayında base sorgusunu tazele.

**Bedel:** Küçük.

### B-06 — "Son rakibe tekrar dene" yok · K2/K3 · Kanıtlı · **Önemli**

**Gözlem:** Savaş kalbi planı K4/K8 ve S5, "son rakibe 1 ücretsiz tekrar dene" ile dostluk savaşını istiyor. Sunucuda rematch ucu yok (`routes/v2/raids.ts`). Sonuç ekranında tek düğme var: "ÜSSE DÖN". `?sim=1` simülatörü yalnız geliştirici için.

**Neden sorun:**
- Savaş oyunun kalbi, ama öğrenme döngüsü (dene → kaybet → anla → tekrar dene) kalıcı kayıp yüzünden pahalı.
- Ücretsiz deneme, B-02'nin "kör karar" sorununu da yumuşatır.

**Referans:** CoC'de "Practice" ve "Friendly Challenge" ile risksiz tekrar var. Starsector'da "simülatör" (codex) savaşları kayıpsız.

**Öneri:** SK S5'i öne çek. En ucuz sürüm: son savaşın tohumuyla, aynı rakibe karşı kayıpsız bir tekrar. Rapora yazılmaz, ödül vermez.

**Bedel:** Orta.

### B-07 — Orta-geçte döteryum, gizli bir saldırı tavanı · K5 · Kanıtlı (hesap) · **Önemli (Varsayım: his)**

**Gözlem:**
- Sondaj üretimi: KM2 12/sa, KM5 18/sa, KM7–8 45/sa (×1–2).
- KM4+ kristal gemileri housing/2 döteryum, KM6+ gemiler tamamen döteryum istiyor.
- KM8'de bir Mızrakçı ordusu 25×90 = 2.250 D, yani ≈25 saatlik sondaj üretimi. KM8 döteryum yağma tavanı ise 2.400.
- Uçuş yakıtı ucuz: KM8 tam ordusuyla 3.000 birim 178 D.

**Neden sorun:** Kayıp gemilerin yerine koymak döteryumla sınırlı. Bu, oyuncuya açıkça söylenmeyen bir "günlük saldırı enerjisi" gibi çalışıyor. Bilinçli bir tasarım olabilir; ama oyuncu bunu "neden saldıramıyorum" diye yaşayabilir.

**Öneri:** Önce ölç: v2 ölçüm olayları (§6). Bilinçliyse HUD'da görünür kıl (döteryum = ordu yenileme hızı).

**Bedel:** —

### B-08 — Savaş süresi owner kuralını aşıyor · K3 · Kanıtlı (tek örnek + turnuva) · **Önemli**

**Gözlem:**
- Gerçek saldırıda meydan ~12 saniye, kuşatma ~2 dakika sürdü; toplam ≈2–2,5 dk.
- Turnuvada meydan medyanı 25–26 sn, KM8'de p90 71 sn ve en uzun 151 sn.
- Owner kuralı 12-07: savaş 25–60 sn (Ç8).

**Neden sorun:** Telefonda 3–10 dakikalık oturumda tek bir saldırı bütün oturumu yiyor. Ya da kural eski kaldı.

**Öneri:** Owner'a sor (Açık soru S3): kural meydan için mi, tüm savaş için mi? Tüm savaş içinse kuşatmaya hızlandırma (2×) ya da yıkım hızı ayarı.

**Bedel:** Küçük-orta.

### B-09 — Surlar ve stratejik silahlar karar kaydı olmadan değişti · K1 · Kanıtlı · **Önemli (süreç)**

**Gözlem:** `810c5d54` (12-13) "restore walls in siege battles and hide strategic weapons" commit'i:
- Surları kuşatmaya geri getirdi. MK 12-06 belgesi hâlâ "sur yok" diyor.
- Stratejik silahları (ÖY, radyasyon) gizledi. BR'de bunlar "kesinleşen" maddeler.

Belgelerde 12-13 için owner kararı bulunamadı.

**Neden sorun:** Gelecekteki her plan yanlış temelden başlar (CLAUDE.md: karar, yönettiği belgede yaşar).

**Öneri:** Owner bu kararı verdiyse MK ve BR'ye işlensin. Vermediyse geri alınması tartışılsın.

**Bedel:** Küçük.

### B-10 — v1 sızıntıları · K7/K10 · Kanıtlı · **Önemli** (taze v2 ile çıkılacağı için her yeni oyuncu bunları görür)

- Sonda raporunun altında "Sonraki koloni için Komuta Çekirdeği 9 gerekli · şu an 4" yazıyor. v2'de koloni ve Çekirdek yok.
- Kayıt metni "1.500/1.000/50 + hazır yapılar, filo" diyor. Gerçek başlangıç 750/750/50 (onboarding kapsamı ama yanlış vaat).
- Oturumu kesen üç v1 popup'ı var: quiz, yer imi, rozet. v1 "Komuta Mirası" rozetleri de açılıyor.
- Galakside teleskop ikonu duruyor; mekanik kalkmış (Ç5).

**Öneri:** v2 modunda bu yüzeyleri kapat. **Bedel:** Küçük.

### B-11 — Bilgi sunumu (Clarity) · K10 · Kanıtlı · **Küçük**

- Kartlardaki sayılar etiketsiz ("200/sa · 2.400 · 75", gönderme kartında "920 / 0,2"). Ayrıca kart sayıları kuşatma sayıları; meydanın zırh ve bariyer değerleri görünmüyor (FS Faz 5'e ertelenmiş).
- Nötr başlığı "Neutral T3" çevrilmemiş.
- Gönderme ekranı alt başlığı "Terk edilmiş üs · Thistle-131" diyor, ama Thistle-131 benim dünyam.
- Sonda ganimeti 180K diyor, savaş "Alınabilecek 100K" diyor. Fark kargo roketi sınırından geliyor; bu maddenin en önemli parçası bu. KM cezası (%80) da açıklanmıyor.
- Yön seçimi ekranında 4 meydan arasında seçim yapacak bilgi yok (hangi yönde ne var).
- "HIZ dakikada 494.0" etiketinde Türkçe ondalık nokta kullanılmış.

### B-12 — Onaylı karar uygulanmamış: Fırlatma Rampası başlangıçta hazır değil · K5 · Kanıtlı · **Küçük**

TE 11.x K2 (owner onayı 12-04 gece): "Rampa başlangıç yapısıdır, KM gibi hazır gelir". `doc.ts:88 START` içinde rampa yok; yeni oyuncu 500 alaşımla kendisi kuruyor. B-04'teki erken sürtünmeye ekleniyor.

### B-13 — Saldırı bir randevu: varışta çevrimiçi olma zorunluluğu · K2 · Kanıtlı (kural) + Varsayım (his) · **Küçük-Önemli**

**Gözlem:** Filo vardıktan sonra 5 dk yörüngede bekliyor. "Saldır" denmezse kayıpsız dönüyor. İlk denememde ekrana bakmadım ve saldırı boşa gitti (DB `TURNED`).

**Neden sorun:** Uçuş 3–15 dk sürüyor. Oyuncu ya bekliyor ya da bir bildirime güveniyor. Asenkron telefon oyununda bir "randevu" mekaniği. Bilinçli olabilir: savaşı elle oynamak gerekiyor, yani savaş = oturum.

**Öneri:** Varıştan 30 sn önce push bildirimi (Bildirim Merkezi zaten var) gönder. "Filo yörüngede, 5 dk" satırı kilit ekranında görünsün.

**Bedel:** Küçük.

### İyi çalışanlar (korunmalı)

- KM yükseltme ekranındaki "Önce bunları kur" listesi; üstteki "en acil zamanlayıcı" şeridi.
- CoC kadar rahat yerleştirme.
- Meydanda düşman dizilişinin görünmesi, güç çubuğu ve odak emri.
- Zafer ekranı ve canlı dolan kargo sayacı. "Kargo roketi doldu; kalanı orada kaldı" açıklaması.
- Gönderme ekranında "Evde gemi kalmıyor" ve "5 dk yörüngede bekler" uyarıları; basılı tutarak onay.
- Ekonomide CoC'nin "fazla altın duvara gider" lavabosu doğru taşınmış. Döteryum uçuş yakıtı ucuz ve uçuşu cezalandırmıyor.

## 4. Owner kararını değiştiren öneriler

| Öneri | Değişen karar | Kazanç | Bedel |
|---|---|---|---|
| B-01a: v2 galaksisi terk edilmiş üs üretsin | Yeni galaksi kuralı (karar kaydı yok, G4 yalnız v1 nötrlerini dönüştürüyor) | Yağma döngüsü ilk günden çalışır | Para basan PvE; denge |
| B-04: KM1 başlangıç kristali ~1.200 ya da rafineri L2 | 12-02 "CoC başlangıcı 750/750" | İlk oturumda filo ve ilk savaş | Erken ekonomi biraz hızlanır |
| B-08: kuşatma 2× ya da süre sınırı | 12-07 "savaş 25–60 sn" (kural mı yanlış, kod mu?) | Kısa oturum | Kuşatmanın ihtişamı kısalır |
| B-06: ücretsiz tekrar dene | Kalıcı kayıp ilkesi değişmez; yalnız kayıpsız prova eklenir | Öğrenme döngüsü | Orta iş |

**Değiştirelim mi?** Her satır ayrı onay ister.

## 5. Owner için S22 playtest listesi

1. Taze hesapla ilk 30 dk: kaya var mı, ilk gemi ne zaman yapılabiliyor? Süreyi not al.
2. Kazıcı gönder; uyarıyı ve dönüşte HUD'un güncellenip güncellenmediğini gör (B-05).
3. Sonda at, raporu oku. Kazanır mıyım tahmin et; sonra saldır. Tahmin tuttu mu (B-02)?
4. Uçuş sırasında uygulamayı kapat. Varışta bildirim geliyor mu (B-13)?
5. Kuşatmayı kronometreyle ölç: toplam süre ne kadar, uzun geldi mi (B-08)?
6. İkinci bir hesapla kendi üssüne saldırt, savunan olarak gir. Ne gördün, kayıp ve kalkan anlaşılıyor mu (K4, doğrulanmadı)?
7. Savaş sırasında FPS: S22'de meydanda 40 gemi (K10, ölçülmedi).

## 6. v2 ölçüm olayı önerileri

Şu an v2'ye özel olay yok. Asgari set (`PT-04`, `ML-03`):
- `v2_first_ship_trained` (hesap yaşı, KM)
- `v2_raid_launched` (hedef tipi oyuncu/nötr, KM farkı, ordu housing'i, sonda yaşı)
- `v2_raid_orbit_expired` (B-13 kaç kez oluyor)
- `v2_raid_result` (yıldız, yıkım %, saldıran ve savunan kayıp değeri, ganimet, savaş süresi meydan/kuşatma)
- `v2_defence_seen` (savunan raporu açtı mı, kaç dk sonra)
- `v2_km_up` (KM, hesap yaşı saat; ilerleme eğrisi)
- `v2_resource_source` (günlük pasif / kazı / yağma payı: "ana kaynak yağma" kararının kanıtı)
- `v2_deuterium_blocked` (gemi ya da uçuş döteryum yüzünden reddedildi; B-07)

## 7. Açık sorular

1. ~~Canlıya nasıl çıkılıyor?~~ **Cevaplandı (owner 2026-12-16): taze v2 galaksisi.** Sonuç: B-01 Kritik ve çıkış engeli; önerilen çözüm (a).
2. **12-13'te surların geri gelmesi ve stratejik silahların gizlenmesi senin kararın mıydı?** Kararsa MK ve BR'ye işleyelim (B-09).
3. **"Savaş 25–60 sn" kuralı meydan için mi, tüm savaş için mi?** Şu an tüm savaş ≈2–2,5 dk (B-08).
4. **İlk oturumda ilk savaş:**
   - (X) Ekonomi sabitleriyle (B-04): herkes için geçerli, basit.
   - (Y) Onboarding'in hazır filosuyla: CoC yolu, ama onboarding'i bekler.
5. **Döteryumun orta-geç saldırı tavanı bilinçli mi (B-07)?** Bilinçliyse görünür yapalım; değilse sondajı ya da tavanı açalım.
6. **v2'de elmas satılacak mı?** Satılacaksa ne zaman tasarlanacak? Şu an satın alma yolu yok (K9).

## Ek: Yöntem ve sınırlar

- **A1:** Taze hesapla ~1 saatlik oyun, kodu okumadan önce.
- **A2:** 107 satırlık niyet tablosu ve 10 çelişki.
- **A3:** Her niyet satırının koddaki durumu.
- **A4:** KM4 seed hesabıyla gerçek sonda → uçuş → meydan → kuşatma akışı (yenilgi ve zafer).
- **A5:** Kural tablolarından ekonomi, uçuş ve küçük bir meydan turnuvası. Uzun simülasyon yok.
- **A6:** Referanslar bilinen oyun bilgisinden; CoC bu oturumda telefonda oynanmadı.
- **Doğrulanmadı:** Savunan deneyimi (P4), uzun yokluk dönüşü (P6), klan (P7), telefon FPS.
- **El kitabı ID'leri:** `DF-03`, `DI-02`, `PE-01`, `PE-08`, `SB-04`, `PT-04`, `ML-03`, `ML-05` (ihlal yok).
