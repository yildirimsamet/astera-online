# Savaş oyunun kalbi — plan (taslak, owner ile netleşecek)

Tarih: 2026-12-08. Kaynak istek: owner 2026-12-08 ("asıl eğlence savaş olacak; oyun bunun üstüne kurulacak; cesur plan,
kilitli konulara takılma"). Yönlendirici: agy raporu `~/.gemini/antigravity/brain/b54c737e-…/astera_v2_savas_analizi_ve_kiyaslama.md`
(kural değil, düşünme tarzı). Defter: `docs/meydan-kusatma-plani-2026-12-06.md` (§13 R2, §14 durum). Bu belge onun üstüne
kurulur; bitince oradaki K/X adımları bu plana göre yeniden sıralanır.

El kitabı: DF-02, DF-03, DF-06, DF-12, DI-02, DI-08, SB-09, SB-19, GF-05, GF-15, UI-15, PT-04.
Referanslar: Mechabellum (yem/karşılık, görünen rakibe diziliş), Starsector (yönlü kalkan, aşırı yük, zırh, nokta savunma),
GSB / Ridiculous Space Battles (gemi başına basit emir, savaş sonu karnesi; uyarı: görsel çorba, ortada tek yığın).

## 0. Raporun koda göre doğrulanması

| Rapor iddiası | Bugün (2026-12-08 akşam) |
| --- | --- |
| Savunan diziliş gizli | **Eskidi.** V bitti: alan seçince rakip filo ve dizilişi görünür. |
| R2 F1–F10, D1 determinizm riski | **Eskidi.** Hepsi kapandı; motor `v3.2`, dört JS motoru bit bit aynı. |
| `FIELD_VS` / `DAMAGE_VS` görünmez çarpanlar | **Doğru.** `field.ts:59`, `units.ts:29`. |
| `battleView.ts` WELL/PULSE/BURST/HIT olaylarını atlıyor | **Doğru** (`battleView.ts:107`). Kalıcı durum çizimi yok. |
| Gemi boyları birbirine yakın, `SHIP_H = 2.3`, izometrik 35° | **Doğru** (`siegeFx.ts:63`). |
| Meydan ve kuşatma iki ayrı kimlik (menzil, kalkan, mızrak kaybolur) | **Doğru.** |
| Overkill önleme, sürü taşması, akıllı EMP, düz zırh yok | **Doğru.** |
| Sonuç ekranı teşhis vermiyor | **Doğru** (yıldız, yağma, kupa, kayıp). |

## 1. Hedef his (DF-02)

Tek kelime: **ustalık** (challenge) + **keşif** (discovery). Oyuncu bir savaştan sonra "şunu yapsaydım kazanırdım" demeli ve
hemen denemek istemeli. Ölçüt: her kayıpta oyuncu nedenini **gözüyle gördüğü** bir olayla söyleyebilmeli (DI-02).

Savaşın çekirdek döngüsü (DF-03):

```
OKU (rakip filo + diziliş + üs)  →  PLANLA (yan, diziliş, gemi emirleri)  →  İZLE + MÜDAHALE (kapsül anları)
   ↑                                                                                      ↓
TEKRAR DENE (simülatör, sıfır maliyet)  ←  ANLA (karne: kim neyi yaptı, neden kaybettim)
```

Üs geliştirme bu döngüyü besler (gemiler, araştırma, savunma düzeni); kendisi asıl oyun değildir.

## 2. Tasarım ilkeleri (bu planın kuralları)

1. **Görünmez sayı yok.** Her karşılık ekranda görülen bir fiziksel olaydır: kalkan durdurdu, zırhtan sekti, havada vuruldu,
   yem yedi, kuyuya çekildi. `×2` gibi gizli çarpanlar kalkar (SB-09: her bağışıklığın pahalı ama görünür bir delgisi var).
2. **Her gemi = 1 fiil + 1 görünür zaaf.** Oyuncu gemiyi siluetinden 0,1 sn'de tanır.
3. **Karmaşıklık seçeneklerden ve birleşimlerden gelir, zeki yapay zekâdan değil** (Positech dersi). Gemi zekâsı basit,
   öngörülebilir, kuralları tek cümleyle anlatılabilir.
4. **Tek dünya, tek kimlik.** Bir gemi meydanda neyse kuşatmada da odur.
5. **Okunabilirlik efekt bütçesinden önce gelir** (GF-15). Görsel çorba yasak; her efekt bir VFX briefi ile.
6. **Hızlı ilk temas, üç perde.** İlk atış ≤ 2,5 sn; temas → kırılma anı → temiz bitiş.
7. **Deney ucuz olmalı.** Bir fikri denemenin bedeli sıfıra yakın (simülatör).

## 3. Savaş mekanikleri

### 3.1 Dört fiziksel savunma katmanı (Starsector'dan, sadeleştirilmiş)

| Katman | Kim taşır | Nasıl delinir (görünür) |
| --- | --- | --- |
| **Yönlü kalkan** (yay, dayanım, aşırı yük) | Kalkan, (Muhafız kubbesi) | Yandan/arkadan vurmak (Kıskaç, Suikastçı), Mızrak aşındırır, EMP söndürür, aşırı yük 3,5 sn çıplak |
| **Düz zırh** (her vuruştan sabit düşüm, en az %15 geçer) | Kalkan, Girdap, ağır gövdeler | Büyük tek vuruş (Mızrak, Nişancı, Bombacı); EMP zırhı kırar → küçük atışlar eritir |
| **Nokta savunma** (havadaki mermiyi vurmak) | Avcı | Doygunluk: çok mermi aynı anda; Avcıyı önce öldürmek |
| **Yem / atış ekonomisi** | Sürü (çok gövde, ucuz) | Alan hasarı (Bombacı, Girdap+Bombacı), Avcının seri atışı |

`FIELD_VS` ve `DAMAGE_VS`'nin gemi-gemi sütunları (LIGHT/HEAVY) bu katmanlar gelince silinir; rol farkı kalkan/zırh/PD/yem
etkileşiminden çıkar. `DAMAGE_VS`'nin bina sütunları (Avcı ×0,3 bina/savunma/duvar, Mızrakçı ×2,5 savunma) de görünür bir
karşılığa döner: binalar da düz zırh taşır (küçük seri atış seker, Mızrak deler), yoksa Avcı bina yıkıcısına dönüşür.

### 3.2 Kalkan gerçek buruna bağlı

Kalkan yayı geminin gerçek yönünde (`u.face`) durur. Burun bugün zaten `TURN` hızıyla dönüyor (`turnNose`); yanlış olan
`faces()`'in burun yerine hedefin yönünü kullanması (küçük düzeltme, büyük sonuç). Kıskaç ve kanat saldırısı kalkanı yetiştiremez →
diziliş gözle görülür şekilde maç çevirir. Kalkan aşırı yükü kapsül için "doğru saniye" anıdır.

### 3.3 Tempo

- Yürüyüş hızı ön hat hizasında, ama ilk temas ≤ 2,5 sn (ölçülür; R2 ölçümünde tick'lerin %54'ü boştu).
- Hedef meydan süresi 20–40 sn, kuşatma ≤ 2 dk. Toplu ölüm yığılması yerine dağılmış ölümler (overkill önleme).

### 3.4 Tek dünya: meydan ↔ kuşatma

Gemi yetenekleri kuşatmaya taşınır: Kalkan kule atışını bariyerle durdurur ve aşırı yüklenir; Mızrak binayı delip arkadakine
geçer (üssü tek hatta dizmek cezalanır); Nişancı uzun menzilini korur (kule menzilleriyle orantılı); havan mermisi uçar, Avcı
onu havada vurabilir. Kuşatmanın kendi sayıları (CoC tablosu) tek ölçeğe çekilir. **Owner kararı K1** (aşağıda).

## 4. Gemiler ve gemi zekâsı

### 4.1 Kadro önerisi (fiil + zaaf)

| Gemi | Fiil | Görünür zaaf |
| --- | --- | --- |
| Sürü | Yem + yakın dalış; tanka en fazla 6 dron kilitlenir, fazlası yanlardan arka safa akar | Alan hasarı; zırhtan seker |
| Nişancı | Uzaktan ağır tek atış; overkill yapmaz | Yakına gelen; yem atışını yer |
| Kalkan | Yönlü bariyer + zırh + alay (taunt) | Yan/arka, EMP, aşırı yük |
| Bombacı | Havan: yerde dolan düşüş halkası, alan hasarı | Nokta savunma (Avcı), kaçan hedef |
| Tamir | Yeşil onarım ipi | İp kopar (Suikastçı, EMP) |
| Suikastçı | Kanattan dolanıp desteği vurur | Avcı "arkayı koru"; Kalkan alayı |
| Girdap | Kuyu: 2,5 sn içine çeker | Dağınık diziliş; kendisi yavaş |
| EMP | Susturur, kalkan söndürür, zırh kırar | Kısa menzil, kırılgan |
| Avcı | Nokta savunma + arkaya sızanı keser (peel) | Ağır zırh; az hasar |
| Mızrakçı | Düz hatta delen atış, kalkanı aşındırır, zırh yok sayar | Yem (tek drona dev atış), yavaş ateş |
| Muhafız | 6-gen takım kubbesi (K2): içerideki dostlara gelen atışı kubbe yer; bugünkü −%35 aura (`GUARDIAN_AURA`, iki aşamada) kalkar | EMP kubbeyi tek vuruşta patlatır; kubbe dışındaki |

**Owner kararı K2:** 11 gemi keskinleşir mi, 9'a mı iner?

### 4.2 Zekâ kuralları (her biri tek cümle, test edilir)

0. Kurallar Sürü için **dron** başına sayılır (bir Sürü gemisi 5 dron); sayılar (N, eşikler) varsayımdır, ölçülerek konur.
1. **Overkill önleme:** yoldaki mermiler hedefi zaten öldürecekse yeni atış başka hedefe.
2. **Sürü taşması:** bir hedefe en fazla N dron; fazlası sıradaki en yakına.
3. **Yayılan kontrol:** ikinci EMP/Girdap zaten susturulmuş kümeye değil, kalkanı/ipi açık olana.
3b. **Azalan kontrol (DI-08):** aynı gemiye kısa sürede gelen ikinci susturma/çekme yarım süre işler; zincirle kilitleme yok.
4. **Kalkan yüzü:** kalkan en çok hasar gelen yöne döner, ama dönüş hızıyla; iki yönden gelene yetişemez.
5. **Avcı:** menzildeki havan/mızrak mermisini önce vurur, yoksa arkaya sızana koşar.
6. **Geri çekilme:** kalkanı aşırı yüklenen gemi 3,5 sn geri adım atar (Starsector "vent" hissi), sonra hatta döner.

### 4.3 Gemi emirleri (GSB/RSB dersi, sade)

Gemi **türü** başına (gemi başına değil) savaş öncesi emir, varsayılan otomatik: `Hedef: Ağır · Hafif · Destek · En yakın`
ve `Davranış: Hat tut · Arkayı koru`. Kanattan dolanma dizilişle (gemiyi kanada koymak) ve savaş içi grup emriyle yapılır;
aynı fiil iki yerde olmaz. Savaş içi grup emirleri (K3, taslak): `Odaklan` (dokunulan hedefe) · `Geri çekil` · `Hücum`. Rakamsız; kart üstünde
bir ikon. Savunan da kendi filosuna aynı emirleri verir (savunmanın taktik derinliği). **Owner kararı K3** (savaş içi kontrol).

## 5. Oyuncuya sunuş (UI/UX)

### 5.1 Okuma (savaş öncesi)

- Rakip filo + diziliş görünür (V, bitti). Eklenecek: alan seçerken rakip gemilerin üstünde **tür ikonu ve emri**.
- "Güç puanı" yok (Mechabellum): karar oyuncunun okumasına kalır.
- Diziliş ekranında her gemi kartında menzil halkası ön izlemesi (sürüklerken).

### 5.2 İzleme

- **Kamera, kontrast, efektler:** §10 (araştırma ve ölçümle yeniden yazıldı; raporun 58–65° önerisi boyanmış üs görselleri
  yüzünden doğrudan uygulanamaz).
- **Boy ve silüet:** K6 (ortalama aynı, fark açılır).
- **Kalıcı durumlar** (VFX briefi her biri için): Girdap kuyusu, EMP arkları, havan düşüş halkası, Tamir ipi, yaralı gemi
  dumanı (%50) ve kıvılcımı (%25), kalkan aşırı yük çatlaması + kısa hit-stop (GF-05, yalnız büyük anlarda), zırh sekmesi
  kıvılcımı, nokta savunma vuruşu.
- **Hedef kilidi:** seçilen gemi için ince kilit çizgisi (yalnız dokununca; sürekli değil, GF-15).
- **Kapsül anı:** aşırı yük / kuyu gibi pencereler kısa bir zemin işaretiyle görünür; kapsülü doğru saniyeye bırakmak oyuncunun
  canlı becerisi.

### 5.3 Anlama (savaş sonrası karne)

Sonuç ekranına 4 satırlık **"Neler oldu?"**: en çok hasar veren tür · kalkanın durdurduğu · nokta savunmanın kestiği ·
belirleyici an ("0:14 Kalkan aşırı yüklendi, 3 Nişancı düştü"). Tekrar izlemede zaman çizgisi işaretleri. Savunan da kendi
karnesini görür.

### 5.4 Tekrar dene (simülatör)

"Aynı düşmana tekrar dene": son savaşın rakip anlık görüntüsüne karşı sıfır maliyet, sıfır uçuş, sonuç kayıt dışı.
Klan dostluk savaşı aynı altyapıyla. **Owner kararı K4.**

## 6. Aşamalar (önerilen sıra; her aşama ölçülür)

| Aşama | İçerik | Doğrulama |
| --- | --- | --- |
| S0 | Okunabilirlik: kamera, boylar, kalıcı durumlar, karne | 350 px ekran görüntüsü; 5 kişilik "neden kaybettin" sorusu (PT-04) |
| S1 | Fizik katmanları: yönlü kalkan + zırh + EMP kırımı + nokta savunma; `FIELD_VS` silinir | Karşılık matrisi testi: her kompozisyonun görünür bir karşılığı var |
| S2 | Zekâ: overkill, taşma, yayılan kontrol, kalkan yüzü, geri çekilme; tempo | İlk temas ≤ 2,5 sn; boş tick oranı < %25 |
| S3 | Kadro (K2) ve emirler (K3) | Her emrin tek cümlelik testi |
| S4 | Tek dünya: yetenekler kuşatmada (K1) | Kuşatma altın savaşları yeniden pinlenir, motor `v4.0` |
| S5 | Simülatör + dostluk savaşı (K4) | Tekrar deneme oranı ölçülür |
| S6 | Ses, haptik, cila | S22'de 50–60 fps |

Her aşama sonunda motor sürümü artar; eski tekrarlar `replayable: false`.

## 7. Sonra ele alınacak bağlantılı konular (owner: "önce plan, sonra uymayanları planlarız")

Araştırma ağacı düğümleri (rol keskinleştiren teknoloji), kuşatma CoC sayıları, savunma binaları ve kuleler, botların
savaş zekâsı (gerçek oyuncudan ayırt edilemez kalır), yağma ve kupa dengesi, eğitim savaşı içeriği, sunucu doğrulama maliyeti.

## 8. Owner kararları (2026-12-08)

- K1 **İki aşama, tek kimlik**: meydan → kuşatma kalır; gemiler kuşatmada da aynı yeteneklerle savaşır, kuşatma sayıları tek
  ölçeğe çekilir (§3.4, aşama S4).
- K2 **11 gemi kalır, keskinleşir**: çarpanlar silinir; Avcı nokta savunma + arkayı koruma, Mızrakçı delen hat + zırh yok sayar,
  Muhafız EMP'nin tek vuruşta patlattığı 6-gen takım kubbesi (§4.1).
- K3 **Kapsül + 2–3 grup emri**: tür grubuna savaş içinde bekleme süreli kısa emirler (Odaklan / Geri çekil / Kanattan dolan);
  savaş öncesi tür emirleri (§4.3) de gelir.
- K4 **Son rakibe tekrar dene**: son savaşın rakip anlık görüntüsüne karşı ücretsiz, uçuşsuz, kayıtsız tekrar; klan dostluk
  savaşı aynı altyapıyla (§5.4, aşama S5).

Açık kalan, sıradaki netleştirme: grup emirlerinin tam listesi ve bekleme süreleri; simülatör hakkı (sınırsız mı, günlük mü);
S0'dan başlama sırası.

## 9. Review (2026-12-08) — eksikler, düzeltmeler, açık sorular

### 9.1 Eksik konular (plana eklenecek)

- **E1 İki yönlü akıl oyunu (owner: "anti-counter").** Saldıran rakibi tam görüyor ve bedava tekrar deneyebilecek; savunanın
  saklayabildiği hiçbir şey yoksa saldıran her savunmayı "çözer", savunma taktiği ölür. Savunana görünür olmayan bir koz
  gerekir (gizli yedek grup, temasla açılan emir, meydanda gizli tuzak gibi). Karşılık matrisi testi ayrıca **her karşılığın
  da bir karşılığı** olduğunu doğrular (çıkmaz sokak yok). Owner sorusu.
- **E2 Savunanın deneyimi.** Savunan oyunda değil (asenkron): savunma tekrarı + kendi karnesi + bildirimi, Ordu ekranında
  tür emirleri; "neden üssüm düştü" cevabı.
- **E3 İzleme zevki.** Tekrarda hız (×0,5 / ×1 / ×2), zaman çizgisinde belirleyici anlara atlama, belirleyici anda kısa yavaş
  çekim (yalnız çizim, motor değil), klan sohbetinde tekrar paylaşma.
- **E4 Öğretme (oyuncular Wiki okumaz).** Gemi kartında fiil + zaaf (tek satır, 6 dil, ux-writing); bir katman ilk kez
  görüldüğünde savaşta kısa yer etiketi ("sekti", "havada vuruldu"); karne satırı aynı kelimeyi kullanır. Eğitim savaşı
  ertelemesi bunu kapsamaz.
- **E5 Emirlerin motor sözleşmesi.** Tür emirleri `BattlePlan`'a, grup emirleri `BattleCommand` günlüğüne girer; sunucu ikisini
  de doğrular (S3 gibi), bekleme süresi motorda, 600 komut sınırı, sürdürme (A) ve tekrar aynı günlükten kurulur.
- **E6 Determinizm.** Her aşama altın savaş ekler ve çapraz motor koşusu (`tools/combat2d-cross-engine.mjs`) geçer; yeni
  fizikte `Math.sin/cos/hypot/atan2` yasak (koruma testi var), motor sürümü artar.
- **E7 Sunucu CPU bütçesi.** Bugün 37 gemilik meydan ~210 ms. Tam filo (120 Nişancı, 240 dron) + nokta savunma + taşma ile
  her aşamada ölçülür; hedef ve gerekirse uzaysal ızgara (Lab'daki `SpatialGrid`) S2'de.
- **E8 Telefon performansı.** Kalıcı efektler ve en kalabalık filo S22'de 50–60 fps (kaba kontrol).
- **E9 350 px HUD.** Kapsül tepsisi + 3 grup emri + tekrar hızı aynı alt şeritte; UI kit; ekran görüntüsüyle.
- **E10 Hazırlık süresi.** SIDE 60 sn + FORM 45 sn tür emirleriyle yetmeyebilir; ilk oyuncu testinde ölçülür.
- **E11 Botlar.** Saldıran ve savunan botlar yeni dizilişleri ve emirleri insan gibi kullanır; ayırt edilemez kuralı geçerli.
- **E12 Ölçüm tabanı.** Raporun "%54 boş tick" ölçümü R2 öncesi; F5/F7/F9 sonrası yeniden ölçülür. Bugün ayna MIXED meydanı
  ~48–58 sn; §3.3 hedefi filo boyuna göre yazılır (küçük filo 15–25 sn, tam filo ≤ 45 sn, owner'ın 40 sn hücum kuralı ve
  3 dk saati içinde).
- **E13 Risk/ödül.** Raporun 1. nedeni "gerçek gemi kaybı deney isteğini öldürüyor"; plan bunu yalnız simülatörle karşılıyor.
  Gerçek savaştaki kayıp kuralı ayrı bir owner kararı.
- **E14 Eşleştirme.** Savaşın tadı rakibe bağlı (Onur bantları); §7'ye eklenir.

### 9.2 Yanlış veya çelişkili notlar

- **Y1 Boylar.** §5.2'deki Sürü ~0,85 / Kalkan ~2,55 raporun sayısı, doğrulanmadı. 2026-12-06 okunabilirlik planı K1'deki
  ölçülmüş tablo (bugün Sürü 1,45 … Kalkan 2,3) ve owner'ın 2026-12-05 "gemiler büyük olsun" isteğiyle çelişiyor; `SHIP_SIZE`
  kuşatma cismini ve S3 dizilim alanını (`placeRoom`) da değiştirir. Owner sorusu.
- **Y2 Uçuş yüksekliği.** `SHIP_H` 2,3 → 0,8 yalnız meydanda olabilir; kuşatmada gemiler binaların üstünden uçuyor. Geçişte
  yükselir.
- **Y3 Kamera.** Owner 2026-12-06: "savaş başında iki filoyu kadrajlar, sonra serbest (zoom, kaydırma oyuncuda)". Dik açı
  bunu korur.
- **Y4 Hit-stop** (GF-05) yalnız çizimi durdurur; motor ve saat akmaya devam eder (determinizm, sunucu saati).
- **Y5 Muhafız kubbesi** yumuşak yuvarlak parlama yasağına girmemeli: sert kenarlı altıgen hücreler, VFX briefiyle.
- Düzeltilenler (bu belgede): `DAMAGE_VS` bina sütunları (§3.1), kalkan yüzü notu (§3.2), Muhafız satırı (§4.1), dron birimi
  ve DI-08 eşlemesi (§4.2), "Kanattan dolan" çakışması (§4.3).

### 9.3 Owner kararları (review sonrası, 2026-12-08)

- **K5 Savunanın gizli kozu (E1):** (a) savunanın **tür emirleri saldırana gizli**; dizilişi ve gemileri görünür kalır.
  (b) savunan meydana **az sayıda gizli tuzak** koyabilir ("hafif, abartmadan"). Taslak: KM'ye göre 1–2 tuzak, kuşatmadaki
  tuzak türlerinden (Plazma mayını, İtme yayı, EMP tuzağı), saldırana yeri ve sayısı görünmez, tetiklenince açılır;
  savunanın karnesinde ve tekrarında görünür. Ayrıntı S3'te.
- **K6 Boylar (Y1):** ortalama boy aynı kalır, hafif–ağır farkı açılır (taslak Sürü ~1,2 … Kalkan ~2,8); ölçülür, 350 px
  ekran görüntüsüyle owner'a sunulur. Kuşatma cismi ve `placeRoom` birlikte güncellenir.
- **K7 Gemi kaybı (E13):** gerçek savaşta kayıp ve onarım bugünkü gibi kalır; deney simülatörde.
- **K8 Simülatör hakkı (K4):** her gerçek savaştan sonra **1 tekrar deneme hakkı**; şimdilik ücretsiz. İleride AdMob ödüllü
  reklamla açılır (mevcut kural: yalnız ödüllü, 3/saat 10/gün, sunucu doğrulamalı, yalnız Android; web oyuncusu için ayrı
  karar gerekecek). Sonuç: hak ve rakip anlık görüntüsü sunucuda baskın kaydına bağlanır (tek kullanım), simülasyonun kendisi
  istemcide koşar, ödülü yoktur.

## 10. Görsel sunuş: kamera, kontrast, efektler (araştırma + plan, 2026-12-08)

### 10.1 Bugünün kanıtı (350 px, DPR 2, pratik savaş KM5, savaşın 2. sn'si)

Görüntü: `?v2base=1&practice=km5`, Playwright, 350×760 (scratchpad `look/3-battle-2s.png`, kalıcı değil).

1. **Meydan ekranda çapraz.** Kamera tek yönlü (yaw 45°, pitch 35,26°, `CameraRig.tsx:11-13`); meydan dünya eksenlerine
   hizalı (`fieldToWorld`). Hangi yandan saldırılırsa saldırılsın iki ordu ekran köşegeninde durur. Hesap: 48×46 meydanın
   ekrandaki kutusu ~66 karo geniş × ~38 karo yüksek, yani **yatay**; dikey telefonda tamamı sığarsa 350 px / 66 ≈ 5 px/karo,
   2 karoluk gemi ≈ 10 px. Gemilerin "minik ve birbirine karışık" görünmesinin geometrik kök nedeni bu.
2. **Zemin gemiyle aynı değer aralığında.** Kahve-gri lekeler, krater dokusu ve büyük bulut gölgeleri; gövdeler de gri.
   Takımı yalnız ince kenar ayırıyor (`Hulls.tsx:34-36`: `RIM_ALPHA 0,42`, `BATTLE_PAINT 0,55`).
3. **Gölgeler nesne sayısını ikiye katlıyor.** Her geminin altında koyu, kaydırılmış gölge (`SHIP_H 2,3` yüksekte uçtuğu için
   uzak düşüyor).
4. **Menzil halkaları savaş boyunca açık.** Kesikli mavi/kırmızı halkalar sürünün altında ek gürültü.
5. **Kalıcı durumlar çizilmiyor** (`battleView.ts:107`).

Kısıt: üssün binaları (`SpriteLayer`, `spriteArt.generated.ts`) ve kayaları (`rockQuads`) bu açı için **boyanmış** görseller;
gemiler 3D (`.glb`). Kamera yaw/pitch'i değişirse boyanmış dünya bozulur. Zemin düz doku olduğu için dönmeye dayanır.

### 10.2 Araştırma özeti

- **Clash Royale (Supercell, dikey telefon):** arena dikey, kendi tarafın altta, rakip üstte, sabit hafif eğik kamera. Dikey
  telefonda iki ordunun karşılaştığı en olgun çözüm; owner'ın Supercell referansıyla uyumlu.
- **Mechabellum:** kendi ordun altta, rakip üstte; serbest yakınlaştırma; büyük alan saldırılarında yerde önceden görünen
  çember (telgraf).
- **Starsector:** 90° tepeden; isabetin **katmanı** efektinden okunur: kalkana gelen vuruş kalkan yayında parlar, zırha gelen
  kıvılcımla seker, gövdeye gelen enkaz ve ateş çıkarır; EMP gövdede dallanan ark; aşırı yükte gemi çatırdar. Hasar türü
  mermiden okunur (kinetik, patlayıcı, enerji).
- **GSB (uyarı):** "görsel çorba": aynı anda çok uzun ömürlü parlama, filonun neden eridiği izlenerek anlaşılmıyor.
- **StarCraft II:** birimler okunsun diye takım rengi bilerek güçlü kondu, sonra aşırı doygunluk için bir tur yumuşatıldı
  (takım rengi oyun için çalışır, göz yormaz).
- **VFX okunabilirlik şeritleri** (gamineai, top-down combat VFX): 1 tehdit telgrafı, 2 isabet onayı, 3 durum, 4 ortam. Doygunluk
  = aciliyet; ortam asla en doygun değil; gri tonlama testi; süreler: telgraf girişi 120–220 ms, tutma 250–550 ms, isabet
  parlaması tepe 40–90 ms + sönüm 120–220 ms, durum nabzı 600–1200 ms. Yazarı olmayan birine "kör okuma testi".
- **El kitabı:** GF-15 (okunabilirlik sırası: tehdit > birim durumu > hedef > geri bildirim > süs; alt katman daha düşük kontrast
  ve doygunluk; en kalabalık anı test et), UI-15 (bilgi nerede yaşar: gemi üstünde mi, katmanda mı), GF-05 (hit-stop),
  GF-01 (her olay ses + görüntü birlikte).
- **Proje kuralları:** `visual-design.md` "Near-black ground. No ornament that carries no information." ve "renk kategori taşır";
  tehdit kırmızısı rezerve; VFX briefi + yumuşak parlama yasağı; asset kütüphanesi önce.
- Riot VFX stil rehberi okunamadı (bağlantı yönleniyor); ondan bir kural alınmadı.

### 10.3 Kamera planı

Hedef: savaş ekseni dikey; saldıran altta, rakip üstte; gemi 350 px'de en az ~24 px.

- **Seçenek A (önerilen, "taktik görünüm"):** meydan seçilince kamera meydana süzülür ve **dönerek** meydanın derinlik eksenini
  ekranda dikey yapar, pitch ~50–60°'ye kalkar. O sırada boyanmış çevre (kayalar, binalar) kararır ve görünmez olur; meydanda
  yalnız düz zemin + 3D gemiler + düz işaretler kalır, dönme bozmaz. Meydan biter, giriş uçuşunda (8 karo/sn) kamera izometriye
  geri döner; kuşatma bugünkü gibi. Owner'ın 12-06 kararı korunur: başta iki filoyu kadrajlar, sonra serbest.
- **Seçenek B (en az değişiklik):** kamera aynı; meydanda `SHIP_H` alçalır, halka ve kalkan yayı gemi düzleminde çizilir
  (paralaks biter), meydan ekranda köşegen kalır. Okunabilirlik kazanır ama 5–10 px'lik gemi sorunu çözülmez.
- **Seçenek C (motor):** meydanı dikey telefona uygun dar ve derin yapmak (ör. 36×56). A ile birleşebilir; formasyon şekilleri
  ve altın savaşlar değişir. A'nın ölçümünden sonra karar.
- Yöntem: A ve B laboratuvarda prototip, 350 px ekran görüntüleri yan yana owner'a. Ölçüt: gemi piksel boyu, iki ordunun
  ekranda kapladığı oran, 5 sn kör okuma testi.

### 10.4 Kontrast planı (değer hiyerarşisi)

Sıra (GF-15): telgraf ve tehdit > gemi ve takımı > durum > isabet > zemin ve süs.

1. **Savaş zemini ("battle grade"):** meydan aşamasında zemine shader ile değer −%40, doygunluk −%60; bulut gölgeleri kapalı.
   Owner'ın zemin görseli değişmez, yalnız savaşta bastırılır. Hedef "near-black ground".
2. **Takım rengi büyük yüzeyde:** ince kenar yerine gövdenin boyalı panellerinde takım rengi (StarCraft II yolu, aşırı doygun
   değil) + daha kalın kenar. `BATTLE_PAINT` ve `RIM_ALPHA` yeniden ayarlanır. Saldıran mavi, savunan kırmızı-turuncu; mavi
   kristal kaynağının akuasından ayrışacak tonda; renk körlüğü simülasyonuyla kontrol.
3. **Gölge:** meydanda gemi alçak uçar, gölge gövdenin hemen altında küçük ve sıkı; uzağa düşen koyu leke yok.
4. **Halkalar:** savaşta menzil halkaları yalnız dokunulan gemide veya diziliş adımında; sürekli açık değil.
5. **Silüet:** K6 boy farkı + her tür için tek ayırt edici çizgi (Kalkan geniş ön, Mızrakçı uzun burun, Sürü minik üçlü…).
6. **Ölçüm:** gri tonlama testinde gemi ile zemin ayrışır; gemi/zemin parlaklık oranı ≥ 3:1 (WCAG 1.4.11 sezgisel eşiği);
   yazarı olmayan biri 5 sn'de takımı ve 3 türü söyler.

### 10.5 Efekt planı (şeritler + katman dili)

Her efekt yazılmadan önce 3 satırlık VFX briefi; kaynak önce `game-assets` (ör. `vfx/beam/00gamedevs-vfx/arc-ray.js`,
`vfx/shield/00gamedevs-vfx/aegis-weave.js`, Gabriel Aguiar `vfx-graph-hits-impacts-v2` ve `vfx-graph-scifi-shield-v1`
dokuları), repodaki VFX laboratuvarında kurulur.

| Şerit | Olay | Görünüm (sert kenarlı, yumuşak hale yok) | Süre |
| --- | --- | --- | --- |
| 1 Telgraf | Bombacı havanı düşecek | Yerde kapanan turuncu çember, iniş anına kadar | uçuş süresi |
| 1 Telgraf | Mızrak nişanı | İnce düz nişan çizgisi, ateşte kalınlaşır | nişan süresi |
| 1 Telgraf | Girdap açılacak | Mor sarmal yerde | 0,2 sn giriş |
| 2 İsabet | Kalkana vuruş | Yayda vuruş noktasındaki altıgen hücreler yanar | tepe 60 ms, sönüm 180 ms |
| 2 İsabet | Zırhtan sekme | Sekme kıvılcımı çizgisi + "tınk" | 120 ms |
| 2 İsabet | Gövdeye vuruş | Küçük enkaz + kıvılcım | 150 ms |
| 2 İsabet | Nokta savunma | İnce iz + mermi havada patlar | 150 ms |
| 3 Durum | EMP susturması | Gövdede dallanan mavi-beyaz ark | 3 sn, 0,8 sn nabız |
| 3 Durum | Kalkan aşırı yükü | Yay altıgen kırıklara bölünür + 70 ms hit-stop (yalnız çizim) | 3,5 sn çıplak |
| 3 Durum | Zırh kırık | Gövdede sarı çatlak işareti | kırık kalana dek |
| 3 Durum | Girdap çekimi | Yerde dönen sarmal + içeri kayan toz çizgileri | 2,5 sn |
| 3 Durum | Tamir ipi | Yeşil akan ip; kopunca kıvılcım | sürekli |
| 3 Durum | Muhafız kubbesi | Altıgen hücre kubbe; EMP'de cam gibi dağılır | sürekli |
| 3 Durum | Yaralı gemi | %50 ince duman, %25 kıvılcım | sürekli |
| 4 Ortam | Motor izi | Kısa, düşük doygunluk | sürekli |

Mermi dili (Starsector): kinetik (Nişancı, Avcı) sarı-beyaz iz, patlayıcı (Bombacı) turuncu top mermisi, enerji (Mızrakçı)
mavi-beyaz ışın, EMP mor-beyaz. Oyuncu mermiden hangi katmana karşı iyi olduğunu öğrenir.

Bütçe (GSB uyarısı, GF-15): kare başına parçacık tavanı; aynı anda çok ölüm olursa efektler birleşir; uzun ömürlü efekt sayısı
sınırlı; en kalabalık an (tam Sürü filosu × tam Sürü filosu) S22'de 50–60 fps; her efekt sesiyle birlikte (GF-01).

Gemi üstü bilgi (UI-15): can çubuğu yalnız yaralı ağır gemilerde ve kalkanın bariyer çubuğunda; küçük gemilerin durumu duman ve
kıvılcımla (oyun içinde) okunur; 100 gemiye 100 çubuk yok.

### 10.6 S0'ın sırası (güncel)

1. Kamera A/B prototip + ekran görüntüleri → owner seçer.
2. Savaş zemini + takım rengi + gölge + halkalar (kontrast), gri tonlama ve kör okuma testi.
3. Şerit 1–3 efektleri, `battleView.ts:107` kalıcı durumlar; her biri VFX briefiyle, S22 ölçümüyle.
4. Karne (§5.3).

### 10.7 Asset seçimi (2026-12-08; `game-assets`, her ihtiyaç için 4–5 aday, koyu ve gri zeminde yan yana)

Yöntem: her aday hedef renge boyanıp koyu (#0d1014) ve gri (#3e424a) zeminde karşılaştırıldı; ölçüt 350 px'de okunuş, sert
kenar (yumuşak hale yasağı), olayı anlatması. Yollar `library/vfx/` altına göredir. "Bugün" = `tools/v2-siege-fx.py` atlasında
zaten olan.

| # | İhtiyaç | Seçilen | Elenen adaylar (neden) |
| --- | --- | --- | --- |
| N1 | Kinetik iz (Nişancı, Avcı, Sürü) | `trails/unique-projectiles-v2/…laserbeam06.png` (bugün LINE): ince, keskin çekirdek | laserbeam02 (kalın, ışın gibi), laserbeam03 (testere, elektrik gibi), laserbeam04, line001 (yedek) |
| N2 | Bombacı havan mermisi | `textures/unique-toon-projectiles-v1-5/…toonprojectile01.png`: sert damla silüeti, küçükte okunur | fireball (alev gürültüsü, bugün COMET), projectile-energy (yumuşak), flare02 (yıldız), flame01 |
| N3 | Mızrakçı ışını | `textures/space-combat-kit/…weapons--beam.png` (bugün PLASMA) + N1 çekirdeği | beam-gun (enkaz gürültüsü), beam01 ve t-beam (yumuşak yuvarlak parlama: yasak), stylizedtrail06 |
| N4a | EMP gövde arkı (durum) | `flipbooks/unique-projectiles-v1/…electric-2x2.png`: dallanan ark | electricline01 (bugün ELECTRIC; bulanık leke), lightning-curly (tek ince çizgi) |
| N4b | EMP vuruşu (atış) | `flipbooks/unique-aoe-magic-v1/…lightning03-5x5.png`: ince uzun yıldırım | t-lightningflipbook01 (köşeli, çizgi film) |
| N5 | Kalkan yayı ve Muhafız kubbesi | `textures/space-combat-kit/…shields--hexagons.png`: döşenebilir sert altıgen ağ; vuruşta tek hücre için `textures/unique-scifi-pack-v1/…t-hexagon-1x2.png` | t-hexagongrid02 (yumuşak), shield05-02 ve shield01 (beşgen karışık) |
| N6 | Zırhtan sekme | `textures/unique-projectiles-v2/…impactwhite01.png`: yönlü kıvılcım yelpazesi (sekme açısına döner) + `…effects--spark.png` tek kıvılcım | t-impact-2x2 (bugün SPIKES; yıldız, yönsüz), t-impact02 (bugün SPARK; bulanık), impacttriangle01 |
| N7 | Gövdeye isabet | `textures/vfx-graph-hits-impacts-v2/…t-fire3-3x2.png`: sert yönlü ateş dili | impactflame01 (bugün FLAME; yumuşak), fire4 (yedek), t-flash-3x3 (halka; kalkan vuruşuna ayrıldı) |
| N8 | Gemi ölüm patlaması | `flipbooks/space-combat-kit/…explosionanimated.png` (bugün BOOM) turuncu-beyaz renk geçişiyle + ardından `textures/polygon-scifi-space/…explosioncloud.png` duman + ilk 60 ms `t-flash-5x4` | softline explosion ikonu (çizgi film yıldız), impact03 (alakasız dalga) |
| N9 | Yaralı gemi dumanı | `flipbooks/unique-magic-abilities-v2-urp/…t-smoke01-6x6.png` (bugün SMOKE) | explosionsmokeanimated (yedek), t-flipbookpuff (dumana benzemiyor), toonsmoketrail (çizgi film) |
| N10 | Yaralı gemi ateşi | `flipbooks/realistic-fire-vfx/…flame-style-3.png`: küçük gerçekçi alev (kullanımda) | flame-style-1 (büyük, enkaz yangınına), whiteflames01 (leke), flames01, spiky-glow (yumuşak parlama) |
| N11 | Havan iniş telgrafı | `textures/polygon-scifi-space/…circle-dashes.png`: kapanan kesikli çember + düşük opaklıkta büyüyen dolgu `t-circle05` | t-circlesthin ve t-circlesoutlines (arayüz süsü gibi), t-circle12 (ağır) |
| N12 | Girdap | `textures/vfx-graph-hits-impacts-v2/…t-vortex-1.png` (bugün VORTEX): sert kanatlı sarmal | spiralwhite01 (tırtıklı halka), twirl01 (yedek), swirl01 (yumuşak), t-circle09 (arayüz) |
| N13 | Tamir ipi | `trails/unique-projectiles-v2/…laserbeam04.png`, akış yönünde kayan doku | stylizedtrail02 (bulanık), constelationtrail01 (kopuk), exhaust-trail (düz bant), trail01 |
| N14 | Ölüm yeri yanığı (zemin) | `textures/unique-magic-abilities-v2-urp/…t-groundmark01.png`, koyu (çarpma) karışımla | groundcracksmall01 (bugün SCORCH; gürültü), t-groundburn-1 (soluk), groundcrack03 (parlak çizgiler efekt sanılır), groundshatter05 |
| N15 | Kalkan aşırı yükü (kırılma anı) | `textures/unique-aoe-magic-v1/…circleshatter06.png` + N5 hücreleri dağılır | circleshatter02/03 (küre; bizim kalkan yay), t-voronoi01 (yumuşak), brokenglass (cam, arayüz) |
| N16 | Zırh kırık işareti | `textures/unique-aoe-magic-v1/…circleshatter05.png`, sarı | groundcrack01 (soluk), voronoi01-background (döşeme), impact01/05 (alakasız) |
| N17 | Motor izi (ortam) | `textures/space-combat-kit/…exhausts--exhaust-trail.png`, düşük doygunluk | exhaust-trail2 (gürültü), windtrail (dikey), traillines, stylizedtrail10 (süs) |
| N18 | Nokta savunma: mermi havada | `textures/vfx-graph-hits-impacts-v2/…flash-3x2.png` (bugün GLINT) tek kare + `t-impactwave-2` ince halka 120 ms | t-star02 (büyük, çizgi film), impact04, impact02 |
| N19 | Namlu ateşi | `…muzzleflash--muzzlespit.png` (bugün MUZZLE) | — |
| N20 | Enkaz parçaları | `models/vfx-meshes/unique-stylized-explosions-v1/…debris01.fbx` (küçük, örneklenmiş) | Blender'da bakılacak; seçim teyitsiz |

**Savaş zemini.** Aday: bugünkü `GROUND_WILD` (krater + kahve lekeler; savaş tonunda bile parlak tepe noktaları kalıyor),
`GROUND_FIELD` (koyu plakalar), ambientCG `rock058` (koyu kayrak, pas damarları), `ground110` (çakıl; çok gürültülü),
`concrete044c`, `ground099`, `asphalt033` (düz ve kahve), `rocks011`. Seçim: **bugünkü zemin + savaş tonu** (değer −%40,
doygunluk −%60, bulut gölgesi kapalı); yetmezse meydanın altına `rock058` savaş tonunda. Ölçüt §10.4-6 (3:1, gri tonlama).

**Kayalar.** Meydanın çevresindeki kayalar owner'ın boyanmış görselleri; taktik görünümde (§10.3 A) kararıp çekilir, yeni asset
gerekmiyor.

**Hazır kod efektleri** (`vfx/burst/00gamedevs-vfx/*.js`: fire-explosion, starblade-explosion, energy-burst, shockwave…):
parçacık sayıları 256–2738; 100 gemilik savaşta telefona ağır. Yalnız nadir büyük an (Komuta Merkezi düşüşü) için aday.

**Eksikler (owner'a; kütüphanede iyi karşılığı yok):**
- **Renkli sci-fi gemi patlaması flipbook'u** (ateş topu + şok halkası + enkaz kıvılcımları tek sette). Elimizdeki
  `explosionanimated` gri bir duman setine renk verilerek kullanılıyor; büyük gemi ölümünde "oha" anı için zayıf.
- **Kalkan vuruş flipbook'u** (altıgen hücrelerin yanıp dalgayla sönmesi). Statik altıgen dokusuyla shader'la yapılabilir, ama
  hazır set daha zengin.
- **Yönlü sekme kıvılcımı flipbook'u** (Starsector'daki "tınk"). Bugün tek kare `impactwhite01` ile yapılıyor.
- Ses: kalkan vuruşu, sekme, kalkan kırılması, EMP cızırtısı için ayrı ses taraması gerekiyor (bu turun dışında).


## 11. Çalışma defteri (S0 başladı, 2026-12-08)

### 11.1 Owner talimatları (bu tur, kelimesi kelimesine özü)

- "Ben olmayanları bulacağım." Blender'da yapılabilecek her iş **agy** ile, model **Neon High** (`gemini-4-neon-high`), Blender
  MCP üzerinden. agy'nin Blender skill'i: `blindspace/.agents/skills/astera-blender/` (SKILL.md, astera-standards,
  patterns-variants-vfx, `blender_utils.py`, `optimize_glb.mjs`).
- "Her phase'i en iyi şekilde bitir. Sadece simülasyon, matematiksel testlerle kalmayacaksın! Görsel olarak da inceleyerek
  ilerleyeceksin. Her phase nasıl test edilmesi gerekiyorsa o şekilde test edeceksin. Sallama!"
- Owner dışarıda: "Bana bir şey sorma, gösterme. Ben gelince gösterirsin." Kararlar bende; dönünce önce/sonra görüntüleri ve
  verdiğim kararlar (§11.3) gösterilir.

### 11.2 Owner'ın bulacağı assetler (agy/Blender ile yapılamayan; owner dönünce verilecek liste)

Sesler (kütüphanede `shield`, `ricochet`, `emp` için hiç dosya yok; `metal`, `explos` var ama sci-fi savaş değil):
1. Kalkana isabet (enerji "vızt", kısa), 2. kalkan kırılması / aşırı yük (cam-enerji çatlaması), 3. zırhtan sekme "tınk"
(metal, kısa, 3–4 varyasyon), 4. EMP cızırtısı (elektrik ark, döngülü), 5. nokta savunma: havada vurulan mermi (kısa
"pıt"), 6. Mızrakçı ışını: şarj + ateş, 7. girdap uğultusu (döngülü), 8. havan ıslığı + iniş, 9. küçük gemi patlaması
(2–3 varyasyon), 10. büyük gemi patlaması (gürleyen, 2 varyasyon), 11. tamir ipi vızıltısı (döngülü).
Önerilen kaynak: Sonniss GDC paketleri (ücretsiz, ticari lisans), Soundly/ BOOM Library "Sci-Fi Weapons" (ücretli, premium).
Yedek görsel: agy'nin Blender patlaması (B1 E1) yetersiz kalırsa premium renkli sci-fi patlama flipbook paketi.

### 11.3 Kararlar ve ilerleme

- B1 (agy, Neon High, Blender MCP): E1 gemi ölümü, E2 gövde isabeti, E3 sekme, E4 kalkan isabeti, E5 EMP arkı flipbook'ları;
  M1 enkaz, M2 Muhafız kubbesi. Görev `astera-agy/B1.md`, çıktı `assets/source/battle-fx/<ad>/`. agy headless çalışırken
  `settings-blender.json` (`mcp(blender/*)` izni) gerekir; Blender MCP sunucusu Blender açıkken 9876'da kendiliğinden açılır.
- Kamera prototipi (geçici URL parametreleriyle, commit edilmez): yaw 45/0/±90, pitch 35–70, zoom 13–17 karşılaştırıldı.
  En okunur: **meydanın derinlik ekseni dikey (saldıran altta, savunan üstte), pitch ~60°, zoom ~15 px/karo**: iki ordu ekranı
  dolduruyor, diziliş satırları okunuyor; bugünkü çapraz görünümde aynı an tek yığın. Karar: **Seçenek A** uygulanıyor
  (owner dönünce önce/sonra gösterilecek). Boyanmış çevre (kayalar, binalar) dönen kamerada bozuk görünür → taktik görünümde
  kararır.
- **S0.1 bitti (taktik kamera).** `cameraView.ts` artık bir `Pose` (yaw, pitch) ile çalışır: `ISO` üs, `tacticalPose(side)`
  meydan (pitch 60°, saldıran altta, savunan üstte). `raidPose`: dokunulan meydan, diziliş ve meydan savaşı taktik; yan seçimi
  ve kuşatma izometrik. Dönüş `TURN_MS` 700 ms, yumuşak giriş/çıkış. Boyanmış üs (binalar, gölgeleri, kayalar) dönüşün ilk
  çeyreğinde kararıp kaybolur (`PAINTED_SEEN`). Savaş açılışı iki filoyu tam ve sıkı kadrajlar (`fieldFrame`, en yakın 16 karo).
  Parmak: zemin ve uçan gövde her pozda parmağın altında (`atHeight(.., pose)`). Can çubukları ve kapsül parçacıkları kameraya
  göre döner. Kanıt: 350 px DPR 2 akış (üs → meydan → diziliş → 3 sn → 8 sn → kuşatma), dönüş kare dizisi, dokunarak yerleştirme
  (üç dokunuş, gemiler tam altında). Testler: camera-view 14, terrain 19, battle-view 31; v2base 817/817; typecheck, lint temiz.
- **B1 (agy) teslim, gözle incelendi:** E1 gemi ölümü (renkli ateş topu, dikenli ilk parlama, kıvılcım çizgileri, duman; 32 px'de
  okunuyor), E2 gövde isabeti (sert pop + kıvılcım), E3 sekme (sağa yönlü kıvılcım yelpazesi), E4 kalkan (altıgen dalga; ¾
  karede seyrek), E5 EMP (ince dallanan arklar, döngülü). M1 enkaz, M2 Muhafız kubbesi (91 hücre, 338 üçgen) oyuna konunca
  gözle bakılacak (S0.3).
- **S0.2 bitti (kontrast).** Savaş zemini (meydanda, `1 − PAINTED_SEEN`): doygunluk −%60, lekeler ortalamaya %55 çekilir, değer
  ×0,44 (`Ground.tsx` `BATTLE_GRADE`). Gövde: savaşta takım rengi tüm plakalarda (saldıran soğuk mavi, savunan sıcak kırmızı;
  `Hulls.tsx` `BATTLE_OWN/FOE`, ×1,65 aydınlık, kendi ışığı 0,26); kenar owner'ın 12-06 isteğiyle ince kaldı. Kalkan çekim
  halkası savaşta yalnız seçilen kendi Kalkanında; diziliş adımında hepsi; bariyer cephesi (durum) her Kalkanda kalır.
  Gölge: koyu zeminde gölge kendiliğinden geri çekildi, ayrıca değişiklik gerekmedi. Ölçüm (350 px DPR 2, savaşın 3. ve 8.
  sn'si): gövde/zemin parlaklık oranı 2,18 → **3,03 / 3,51** (hedef ≥ 3:1); gri tonlamada gemiler zeminden ayrışıyor;
  döteranopi ve protanopi simülasyonunda iki takım ayrışıyor (mavi / sarımsı). Kuşatma etkilenmedi (zemin izometrikte
  eski hâlinde). **Açık:** "yazarı olmayan biri 5 sn'de takımı ve 3 türü söyler" testi bir insan ister → owner'a (PT).

## 12. Sahne denetimi: zemin ve mekân (owner 2026-12-08: "önce bu savaş sahnesini mekânı doğru düzgün incele… temelimiz bozuksa üstüne koyduklarımız sonradan değişmek zorunda kalmasın")

Kanıt: owner'ın telefonu (yan sorma, uzak görünüm) + 350 px çekimler (üs, yan sorma, diziliş, 3 sn, 8 sn, kuşatma).

### 12.1 Sorunlar

**A. Temel (dünya ve zemin)**
1. Sahne sanatı tek açıya bağlı: üs, kayalar, zemin 45° izometrik için boyanmış 2B resimler. Kamera dönünce bozuluyor, S0.1'de
   gizlendi; sonuç: yan seçerken hedef üs bulanık gri bir kare (owner ekranı). Kök neden.
2. Zemin kamuflaj gibi: büyük turuncu/kahve/gri lekeler, ölçek ve detay yok; savaş karartması onu çamura çeviriyor.
3. Meydanın fiziksel kimliği yok: siyah bant + ince kesikli çizgiler (editör görünümü).
4. Üs döşemesi ile meydan arasında sert dikiş; döşeme tekrar eden düşük detaylı kare desen.
5. Uzaktan 4 meydan dikdörtgeni ile üs karesi hizasız; batı oku ekran kenarında kesik.
6. Gökyüzü/ufuk/uzay yok: savaşta "içinde uçulan NASA fotoğrafı" hissi sıfır.
7. Işık düz: zeminde ışık/gölge dili yok, derinlik yok.
8. Savaşta üs içinde inşa ızgarası çizgileri görünüyor.

**B. Kamera ve kompozisyon**
9. Yan sorulurken kamera dokunulan meydanı çerçevelemiyor; uzaktan düşman dizilişi 10 px yığın.
10. Savaşta ekranın 1/3'ü boş (üstte döşeme, altta saldıranın arkası); çatışma ortada ince şerit.
11. Oklar dünyaya yapışık düz UI şekilleri; filonun üstüne biniyor.

**C. Okunurluk**
12. Takım rengi tutarsız: lila/mor gövdeler iki tarafta da; savaş öncesi gemiler savaş renginde değil.
13. Her gemide minik can çubuğu: kalabalıkta gürültü (S0.3 duman/kıvılcım bu işi yapıyor).
14. Meydan savaşında "Yıkım %0" paneli: o anda karar desteği yok, kuşatmaya ait.
15. Alt yazı güvenli alana yapışık.

### 12.2 Temel planı (sıra)

- **Z1 (yapıldı/yapılıyor, iki seçenekte de geçerli):** yan sorma izometrikte kalır (üs görünür, karar üsse bakarak verilir) ve
  dokunulan meydanı + üs kenarını çerçeveler (9, 1'in acil kısmı); savaşta inşa ızgarası yok (8); meydanda yıkım paneli yok (14);
  meydanda can çubukları yok (13); oklar filonun önünde küçük yer işareti (11); alt yazı güvenli alanda (15); lila gövdeler takım
  rengine (12); kadraj temas hattına (10).
- **Z2 (owner kararı 2026-12-08: "tüm bu alanı 3d yapıcaz, üs section'ı"; zemin görselini owner yaptırıyor, prompt'lar sohbette):** açıdan bağımsız dünya: binalar 3B (agy B2, sürüyor), kayalar 3B mesh, zemin tepeden de izometrikten de
  doğru görünen döşenebilir malzeme (PBR doku, ölçek detayı), meydan = üs önü iniş apronu (plakalar, iniş işaretleri, uyarı
  şeritleri), uzay gökyüzü + ufuk, tek anahtar ışık. Bu, owner'ın boyadığı zemin/kaya sanatının yerini alır (2–7).

### 12.3 İlerleme (2026-12-08 akşam)

- Z1: yan sorma izometrik + dokunulan meydana yakın (f9a17f89); meydanda yıkım paneli yok (8aa37ff5).
- Z2 zemin (45251a64): owner'ın yaptırdığı üç doku (gezegen yüzeyi, inşa zemini, çelik iniş platformu "apron-3"),
  dikişsiz + türetilmiş normal haritası (`tools/v2-ground.py`), bölgeye göre tek çizim (`groundZones`). Boyalı üs zemini
  artık çizilmiyor. Kontrast: gövde/zemin 2.82 (3 sn), 3.41 (8 sn).
- Binalar: agy B2a (ilk 9) owner tarafından "çocuk oyunu gibi" bulundu → B2.md PASS 3 gerçekçilik kuralları; pilot
  `bastion_r` onaylandı (owner 2026-12-08 "Devam"); zincir B2b → B2c → B2a2 çalışıyor. Işık laboratuvarı
  (scratchpad/lab): oyunun bugünkü ışığı modeli zeminde kaybettiriyor; "NASA ışığı" (sert alçak güneş, az dolgu, IBL,
  soğuk arka ışık, dipte toz) en iyisi → binalar oyuna girerken oyunun ana ışığı olacak.
- Owner onayı bekleyen silme: artık kullanılmayan boyalı zemin kodu (`FieldPlates`, `PaintedField`, `DrawnPlates`,
  `platesTexture`, `fieldFade`, `paintFade` — Ground.tsx) ve `GROUND_WILD/MINERAL/FIELD.webp`.
- Sıradaki: 3B bina katmanı (glb → oyun, boyalı sprite'ların yerine), sonra kayalar 3B (agy), NASA ışığı, gökyüzü.

### 12.4 Defter — owner 2026-12-08 gece ("bir süre yokum, agy sana emanet")

Owner'ın emri: elindeki işleri bitir, sonra **3B üs entegrasyonu**: savaşın filo-filo (meydan) aşaması hariç üs üzerinde
ekran **döndürülebilmeli** ("boşuna 3B model yaptırmıyoruz"). Yarım kalan / unutulan işleri de unutma. Dönüşte hepsine toplu bakacak.

Bitti (bu gece):
- 325de03f zemin: iki toz ovası + işaretli plakalar savaş pad'i. Üs zemini için owner'a yeni prompt verildi (ızgarasız, çizgisiz) — **owner'ın görseli bekleniyor**; gelene dek üs zemini de slab-1.
- 9232fb22 + 7b68a805 gemiler: her tür kendi dokusunun renginde (`HULL_COLOR`), çerçeve aynı renk bir ton açık (sRGB), 1.05 px
  (eskisinden %25 ince), taraf = küçük mavi/kırmızı üçgen, titanyum metal (beyaz kendinden ışık yok).
- 7b68a805 meydan: yerleşim şeridi 18 → 27 (alan 46 → 64, genişlik aynı), ilerleme tavanı 10 sn, motor v3.3 (yeni golden);
  arazi 140 → 165; savaş kamerası 82 → 96 karo. Düşman filo savaş öncesi bize dönük (`lineUpYaw`).
- Oklar: kodda zaten 3 (`CHEVRONS = 3`, alanın ortasında — owner 12-07 "alanda ortalanmalı"). Owner daha fazla görüyorsa ekran görüntüsü istenecek.
- Yerel oyun DB (astera_v2_play): johnnylesh +1M alaşım, +1M kristal, +5000 elmas; diğer 8 üssün hangarları gemiyle dolu.
- agy: 30 binanın hepsi yapıldı (B2b, B2c, B2a2). PASS 4 (kimlik rengi, metal, orta gri, mor cam kristal, detay) B2d olarak
  başladı; Blender çöktü (command_center sonrası), Blender MCP ile yeniden açıldı, B2d devam ediyor.

Açık (sırayla):
1. B2d'yi izle; bitince 30 binayı laboratuvarda NASA ışığıyla çek, kontrol et, gerekirse düzeltme turu.
2. **3B üs entegrasyonu**: glb binalar boyalı sprite'ların yerine (seviye/yapım/yıkım hâlleri, seçme, taşıma), animasyon
   klipleri (taret yaw/pitch, ateş, rafineri iş döngüsü), NASA ışığı oyunun ana ışığı, **kamera döndürme** (üs + kuşatma;
   meydan aşaması hariç), dönerken etiketler/işaretler/dokunma doğru kalsın.
3. Kayalar 3B (agy), gökyüzü.
4. Z1 kalanları: 12 (lila gövdeler — gemi renkleriyle çözüldü mü kontrol), 13 (meydan can barları gürültüsü), 15 (alt yazı güvenli alanı), 10 (temas hattına kadraj).
5. Owner onayı bekleyen silme: boyalı zemin kodu (FieldPlates, PaintedField, DrawnPlates, platesTexture, fieldFade, paintFade) ve GROUND_*.webp.
6. Bilinen kırmızı test (bu işlerden önce de kırmızı): server `v2-siege` "a fought base clears its sky" → TARGET_UNDER_ATTACK 409.
7. Teslimde tam regresyon (web + rules + server shard'lı).

Owner ek görevler (2026-12-08 gece, aynen):
- E1. "Gemilerin outline'ı incelecek. 1px daha inceltmen yeterli." (1.05 px → ~0.5 px veya en ince görünür çizgi)
- E2. "galaksideki gemi modellerinin boyutları çok orantısız… Birisi pire gibi birisi dev gibi" → galaksi gemi boyut oranları birbirine yaklaşsın.
- E3. "Galaksi ekranındaki modellerin de outline'ı aynı savaş ekranındaki gibi üs'deki gibi olmalı. Aynı yöntemle" → galakside de inverted-hull, gövde renginde bir ton açık çerçeve.
- E4. "filomu alana diziyorum ancak savaşı başlatma tuşuna bastığımda hata… invalid formasyon" → meydan derinliği değişti; yerel API eski kurallarla çalışıyor olabilir (yeniden başlat + test).
- "Modeller koyu değil bozuk!" → düzeltildi: paketli (int16) köşeler birleştirilirken ±1 m'ye kırpılıyordu (`buildingRig.unpacked`).

### 12.5 Sıra — owner 2026-12-09 gece ("Chatteki ve buradaki tüm taskları sıraya al kaydet. Hepsi düzgün temiz bir şekilde yapılsın!")

Durum: E1 bitti (8a67beb2, 0.7 px). E4 bitti (yerel API eski meydan kurallarıyla çalışıyordu; yeniden başlatıldı).
E2 + E3 bitti (bu turun commit'i): galakside boyutlar √(1.4 × eser ölçüsü), uç oranı 3.9× → 1.9×; galaksi çerçevesi savaşla aynı
yöntem (arka yüzler ekranda 0.7 px dışarı, gövdenin arkasına itilmiş, gövde rengi bir ton açık).

Owner'ın oyun içi sohbeti (astera_v2_play, johnnylesh, 2026-12-08 21:27–21:36, aynen):
- C1. "Kristal rafineri ve kristal depo modelleri mor. Kristal rengimiz mor değil!" → model rengi = HUD kristal rengi; B2 PASS 4'teki
  "violet glass" kuralı yanlış, B2.md'de düzeltilecek; agy.
- C2. "Kapsül füzesi çok çirkin, basit duruyor. Daha kaliteli yapılmalı." → agy yeni model (gemilerle aynı kalite çıtası).
- C3. "Taretler boştayken arada 2–3 sn'de bir sağa sola kafa çevirme animasyonu yapsınlar" → yaw düğümü olan her silah, boşta.
- C4. "Döteryum rafinerisi modelinin yeşil rengi de bizim döteryum rengimize pek uymamış" → HUD döteryum rengi; agy.
- C5. "Modellerde yer yer inceden parlatma ve yer yer inceden neon efekti vermemiz lazım. Sci-fi atmosferi oyuna yansısın" →
  ince neon şeritler (kendinden ışık, hale yok) + metal parlaklık; oyundaki malzemede emissive kapısı gözden geçirilecek.
- C6. "Üs ekranında çıkan sarı warning modal da bildirim modelleri gibi ekranın üstünde çıkmalı, şu an neredeyse ortasında"
- C7. "Üste zoom out sınırına ulaşınca galaksi ekranına otomatik geçişi kapatalım. Bottom menüdeki buton ile yapılsın."
- C8. "Galaksi ekranında ilerleyen gemi modelleri çok parlak. Galaksi daha karanlık bir ortam. Parlaklığı biraz azaltalım"
- C9. "Savaş kapsülü filom ile yola çıkıyor ama aynı zamanda evde görünüyor" → hata; kök neden bulunup testle kapatılacak.

Owner ek görevler (2026-12-09 gece, aynen özü):
- N1. Alan seçiminde (bir alana dokununca) yere çizilen oklar rakip filoyla iç içe. "Rakip filo neden bu kadar önde? Savaş alanının
  ortasında kimsenin filo koyamayacağı bir alan yok mu?" → tam ortada iki bölümü ayıran, yatayda pad genişliğinde, dikeyde yerleşim
  şeritlerinden kısa (~%10–20) bir **tarafsız şerit**; oraya kimse gemi koyamaz (görünür olmalı). Düşman filosu kendi şeridinin
  ortasında dursun, öne uca dayanmasın. Oklar düşman filosuna değmesin.
- N2. Düşman gemilerinin altındaki kırmızı kesikli halkalar ve düz yaylar: "Bunları neden effect, animasyon, model kullanmak yerine
  çizgi ile gösteriyoruz?" Benzer şeyleri (bomba düşüş alanı çizgileri hariç; kalkan gibi görsel olarak gösterilmesi gerekenler)
  incele, sırala; her biri için kütüphaneden 3–4 aday bul, en iyisini seç, tek tek uygula. Kütüphane yetmezse agy.
- N3. Yerleştirmede seçili gemi türü bitince otomatik sonraki karta geçmesin; oyuncu başka kartı elle seçsin.
- N4. Gemilerin üstündeki mavi/kırmızı işaretler neredeyse görünmüyor → owner'ın örneği kadar (küçük dolu nokta, çok büyük değil).
- N5. Tamirci gemisinin mantığı: "bir o gemiye heal atıyor, bir bu gemiye… durmadan ne yapacağını şaşırmış gibi" → hedefe bağlılık
  (iyileşene / menzilden çıkana / ölene dek aynı hedef), ayrıntılı incele; motor sürümü + golden.
- N6. Formasyon süresi 1 dk 30 sn.

İlerleme (2026-12-09 gece): E2/E3 79cf55fd · N6 d4c4c4ed (90 sn, pencere 165 sn tek kaynak rules) · N3 93430c7d ·
N4 f5cec059 (8 px dolu nokta) · N1 03bcd99e (tarafsız şerit 10 karo, setback 6, oklar küçüldü, motor v3.4; fieldFrame'de
sin(pitch) ters taraftaydı, düzeltildi) · N5 5c1e2145 (tamirci hedefine bağlı kalır, %25 eşik; kuşatmada en yakın yaralı;
motor v3.5, dört JS motoru aynı).
Devam (2026-12-09): C9 de87311b (kapsül filoyla giderken evde görünmez) · C7 614a3cb0 (en uzak zoom'da galaksiye
otomatik geçiş yok) · C6 edd636ac (ret uyarısı bildirim katmanında, çubuğun hemen altında) · C8 af901ca0 (galaksi gövde
tonu ×0.74) · C3 ad26dbef (boştaki silah 2–3 sn'de bir ±30° bakar) · N2 469ab760 (Kalkan yemi = zeminde hex alan +
dönen parçalı yayıcı halka `gate-ring-scifi`; bariyer = `em-barrier-rgb` kavisli enerji perdesi; elenenler commit'te) ·
13+14 agy B2f'de (B2.md PASS 6: kristal buz mavisi #7fd0ff, döteryum limon #a8ea4c, her binada ince neon; yeni kargo
roketi modeli, oyunun bağlantı sözleşmesiyle).
15 · 40e85547 kamera döndürme: iki parmak çevirme (12° eşik, düz pinch döndürmez) ya da masaüstünde sağ tuşla sürükleme;
üs ve kuşatma döner, meydan dönmez; zemin rengi dönüşte korunur (`baseGrade`, yalnız eğime bağlı); dokunma, seçim
çerçevesi ve kaynak baloncukları dönüşe uyar (canlı üste kontrol edildi). **Açık:** boyalı kayalar (LAND.webp) yalnız
izometrik açıya çizili, dönünce sönüyor → 3B gerçekçi kaya seti agy'ye (B2f bitince; Synty kayaları oyuncak görünümlü).
16 · Z1 kalanları kontrol edildi, iş gerekmedi: 13 can çubukları yalnız kuşatmada; 12 takım rengi N4 noktaları +
gövde kenarıyla okunuyor; 15 alt yazı kart şeridinin üstünde boşlukla; 10 açılış kadrajı iki filoyu sıkı tutuyor
(fieldFrame sin(pitch) düzeltmesi, N1).
Not (owner'a): HEAD tek başına derlenmiyor — cd9a9738 (12-07) `field.ts`'i commit edilmemiş `tech.ts`'teki
`raisedHp/raisedBy/SiegeBoosts`'a bağladı (araştırma ağacı işi çalışma ağacında, commit'siz). Golden pin'ler ortak çalışma
ağacına göre. Araştırma ağacı commit edilince düzelir.

Sıra (savaş kalptir; önce hatalar ve küçükler, sonra büyükler):
1. E2/E3 commit · 2. N6 · 3. N3 · 4. N4 · 5. N1 · 6. N5 · 7. C9 · 8. C7 · 9. C6 · 10. C8 · 11. C3 ·
12. N2 (envanter → kütüphane adayları → tek tek) · 13. B2e incelemesi + C1/C4/C5 model renkleri (agy, B2.md düzelt) · 14. C2 (agy) ·
15. 3B üs: kamera döndürme (meydan hariç) ve bağlıları (§12.4 sırası) · 16. Z1 kalanları · 17. teslimde tam regresyon.

### 12.6 Defter — 3B üs kamerası perspektif (owner 2026-12-09)

Owner: "3d üs konusu önemli … perspektif istemiyorum, zemin düz olmalı … kamerayı döndürdüğümde resmen tepe taklak duruyor,
insanın beyni kayıyor. Kamera açısı 5-10 dereceye kadar inebilmeli, yukarıya doğru 90 derece dik şekle kadar çıkabilmeli.
Normal 3 boyutlu oyunlarda nasılsa öyle … dikkatli, temiz … testlerini düzgünce yap, kendin test et." Soru-cevap: ortografik
yanılsamanın kaynağı olduğu anlatıldı → owner **perspektif kamerayı** seçti. Bu iş bitince kalan işlere dönülecek.

Araştırma (harita uygulamaları = oyuncunun en alıştığı dil; Google Maps/Mapbox): tek parmak kaydırır (parmağın altındaki
zemin parmakta kalır, fırlatma süzülür); iki parmak sıkıştırma yakınlaştırır (ortası sabit), çevirme döndürür (eşikten sonra,
sıkıştırmayla aynı anda); iki parmak birlikte dikey sürükleme eğer ("shove": parmak hattı yataya ≤ ~20–30°, ikisi aynı yöne;
eğme ötekilerle karışmaz); yukarı sürükleme ufka doğru alçaltır. Masaüstü: tekerlek imlece yakınlaştırır, sağ tuş sürükleme
yatayda döndürür, dikeyde eğer. Döndürülmüş/eğilmiş görünümü tek dokunuşla düzelten pusula iyi uygulamadır (öneri).

Tasarım: View {x,z hedef zemin noktası, zoom = hedefte piksel/karo, pose}. Perspektif dikey FOV 40°, uzaklık =
h / (2·zoom·tan20°). Eğim 8°–90°; yakında göz yüksekliği ≥ 6 karo (binalara girmesin). Meydan aşaması dönmez/eğilmez.
Zemin rengi (BASE_GRADE) eğime değil, üs/meydan pozuna bağlı. Zemin ufka kadar uzar, gökyüzü kara (NASA ay fotoğrafı).
Sıra: cameraView matematiği + testler → gestures eğme + testler → CameraRig → terrain clamp/zoom → fieldFrame (projeksiyonla
sığdırma) → useBattleTouch (atHeight göze göre) → SiegeLayer sarsıntı → zemin/ufuk → ekran görüntüsüyle kendim test.

Durum (2026-12-09): **bitti.** 49873486 perspektif kamera (cameraView, gestures, CameraRig, terrain, fieldFrame, dokunuş
görüş hattı `sightOf`, sarsıntı, zemin ufka `GROUND_HALF` 3000), e51c8c84 ufkun üstünde yıldızlar (900 nokta, havasız ay).
Kendi testim (Playwright, 350×760, gerçek dokunuş CDP): iki parmak yukarı → 8°'ye iner, aşağı → 90° tepeden; çevirme ve
sıkıştırma çalışır, kamera hiç yatmaz; sağ tuş masaüstünde döndürür/eğer; meydan kadrajı ve kuşatma çalışır. v2 testleri
1784/1784 yeşil, typecheck/lint temiz. Açık: alçak açıda boyalı LAND kayaları düz kart gibi → B2g 3D kayaları gelince
gider; pusula (tek dokunuşla düzelt) öneri olarak bekliyor.

Devam (2026-12-09): 0011615b araziyi agy'nin 3D parçaları yaptı (B2g + B2h sarp dağlar; parça başı üçgen bütçesi,
~370k üçgen, 283 KB; önde duran kaya alçak gözde dither ile incelir). f610d561 PASS 6 binalar oyunda. 9678a8cb kargo
roketi agy modeli (B2f + B2h: is, ısı karoları, CR-07, uyarı bantları); pist, akın ve galaksi aynı modeli çizer.
Masaüstü GPU 60 fps; S22 ölçümü açık. Eski boyalı LAND atlası (`art/LAND.webp`, `LAND_ART` üretimi
`tools/v2-base-sprites.py`) artık kullanılmıyor: silmek için owner onayı beklenir.

**12.6 devamı (owner 2026-12-09 akşam/gece).** Serbest kamera "beklediğim gibi hissettirmiyor … bu kadar serbest olması pek
iyi olmadı" → benzer oyunlar araştırıldı (CoC/Boom Beach: sabit açı; Civ VI/Anno: eğim zoom'a bağlı, dönüş sınırlı) → önce A
seçildi (eğim zoom'a bağlı, 4 köşe, pusula; b48fee3f). Owner A'yı da beğenmedi: **izometrik açı sabit, yalnız iki parmakla
yatayda dönüş (küre çevirir gibi), bırakınca olduğu yerde durur**; yakınlaştırma ve pusula kalır.

### 12.7 Sıra — owner 2026-12-09 gece, 12 madde ("Her biri ile tek tek ilgilen. Baştan savma yapma.")

Owner'ın sözleri (aynen, kısaltılmış yerler "…"):
- M1. "bu effect yoğunluğu ne böyle? Effectler uygun miktarda, gerektiği kadar kullanılmalı. Effect'e boğmamalıyız." (meydan
  seçimi: gemi gruplarının altındaki kırmızı altıgen halkalar, seçili geminin büyük kırmızı halkası)
- M2. "Görünmez gemilerin effecti saçma olmuş. Yarıktaki görünmezlik effectini incele benzer uygun bir şekilde yap."
- M3. "Savaş dikey izlenmeli tepeden. Oyuncuya kameranın dikey açısını azaltma özelliği savaş anında kapatılmalı … dikey değil şuanda."
- M4. "Gemilerin tepelerindeki mavi kırmızı badgelerin rengi çok çirkin. Daha hoş kırmızı ve mavi seç ve çok hafif küçült."
- M5. "Gemi kartlarında vs. gemilerin seviyeleri Lv: 1 gibi değil yıldızlar ile gösterilmeli"
- M6. "Savaşta üstün tarafın pushlaması biraz fazla, bir tık azaltabilir miyiz. Çok fazla değil."
- M7. "zoom out yaptıkça gemiler küçülüyor ama badgeleri scale down olmadığı için … gemi boyutu/badge oranı saçma bir hal alıyor."
- M8. "Siege aşamasında savaş başladığında alttaki gemi kartları seçilebilir olmasın. Greyish olsun. Siege bitince tekrar açılsın."
- M9. "Üs'de … hareketli modellerin gölgeleri hareketi geç takip ediyor. Özellikle turretler incelenmeli … yeteri kadar smooth değil."
- M10. "Agy'nin yeni modelleri bitti mi? … modeller siyah görünüyor bir sorun mu var … Modellerin kendisini incele ve oyundaki
  görünümleri ile karşılaştır."
- M11. "gemilerin outline'ları kayıyor. Bakış açımıza göre dış çevresinde outline olmalı, kayıp bir yere toplanmamalı."
- M12. "üs kamera taskı için: kamera dikey açı biraz daha artsın. Hafif daha dik olsun. Ayrıca yatayda döndürmeye başladığımda ilk
  anda … kamerada bir hoplama sekme gibi bir şey oluyor bu neden oluyor fixle."

Sıra: M12 (kamera işiyle birlikte) → M10 → M3 → M1 → M2 → M4 + M7 → M11 → M8 → M5 → M9 → M6.
Durum: (her madde bitince buraya commit'iyle yazılır)
- M12 + üs kamerası + M3 bitti (bu commit): üs açısı 40° sabit (ISO), eğme hareketi yok; iki parmak çevirmesi 12° eşiği
  geçince eşiği bir anda eklemiyor (hoplamanın kökü buydu), oradan 1:1 başlıyor; bırakınca yerinde kalır; pusula üs ilk
  yönünden 1°'den fazla dönükken çıkar. Meydan savaşı ve diziliş tam tepeden (TACTICAL_PITCH 90°); kuşatma üste (40°) kalır.
- M10 bitti (bu commit): siyahlık 01222c32'deki ışık ayarından (yansıma 0.2, boya ×0.6) — açık gri PASS 6 boyaları için
  doğruydu, koyu modelleri kararttı. Orta ayar: yansıma 0.4, boya ×0.85, neon ×3. B2i Komuta Merkezi (agy, gerçekçi yüzey:
  boyalı mavi zırh, derz, perçin, CMD-01, tehlike şeridi; 14 504 üçgen) oyunda; haritaları 1024/512 (tek bina, en çok
  bakılan; 512'de yazılar ve derzler eriyordu). Diğer 28 bina owner kararını bekliyor.
- M1 bitti (bu commit): hazırlıkta rakip Kalkanların yem alanları (her biri altıgen disk) üst üste binip kırmızı leke
  oluyordu → hazırlıkta yalnız benim Kalkanlarımın alanı; rakibinkinde yalnız duvar ön yüzü. Alan dolgusu 0.16→0.08, kenar
  0.6→0.45 (yan yana iki Kalkan tek parlak leke olmasın). Savaşta zaten yalnız seçili Kalkan (§10.4-4).
- M2 bitti (bu commit): gizlilikteki gemi önce gövdesiz, dolu, yanıp sönen kırmızı/mavi bir silüetti (arka yüz kenarı
  gövde olmadan tüm şekli dolduruyordu). Artık Yarık'ın gizlenmesi (arena `cloakMaterial`): gövde yalnız ışığın sıyırdığı
  kenarlarda, içinden dalga geçen ince bir parıltı; toplamalı ışık, taraf renginde; kenar çizgisi, takım işareti, gölge ve
  motor alevi yok. `outlineOf` artık yalnız gemi türünü alır.
- M4 + M7 bitti (bu commit): işaret renkleri gök mavisi #4fb2ff / domates #ff4b3e → azur #3f8cff / kızıl #ff3352. Boyut
  artık sabit 8 px değil, 0.6 karo (ekranda o derinlikte karonun boyuna göre, gölgelendiricide): büyük filoda ~6.9 px
  (hafif küçük), uzaklaşınca gemilerle birlikte küçülür, en az 3.5 px, en çok 14 px.
- M11 bitti (bu commit): kenar çizgisi gövdenin arkasına görüş derinliği ekseninde (z) itiliyordu; perspektifte ekranın
  ortasından uzak gemide bu, çizgiyi ortaya doğru kaydırıyordu (bir yana toplanan kalın kenar). Artık galaksideki gibi kendi
  bakış doğrusu boyunca itiliyor: ekranda gövdenin tam çevresinde kalır.
- M5 bitti (bu commit): kitte `LevelStars` (yıldız glifi, altın dolu / koyu çelik boş, sert koyu kenar, parlama yok).
  Savaş kartı: seviye kadar yıldız (sayı yok); ordu kartı (ShipCard): en yüksek seviyeye kadar yıldız, gelinen kadar dolu.
  Sesli etiket seviyeyi kelimeyle söyler.
- M9 bitti (bu commit): üssün gölge haritası performans için yalnız değişiklikte çiziliyor (`autoUpdate = false`); taret
  bakınması, dönen anten gibi her karede değişen parçalar bunu tetiklemiyordu, gölge başka bir olayla geç yetişiyordu.
  Artık hareketli bir parça o karede kıpırdadıysa (`shadowMoved`, 1e-5 eşik) gölge aynı karede yeniden çizilir; duran üste
  ek maliyet yok. Masaüstü 60 fps; S22 ölçülmedi.
- M6 bitti (bu commit, motor v3.6): itmenin kaynağı `settle` içinde düşmanlar arası boşluk (STANDOFF); örtüşen her
  parça her tick dışarı itiliyor. 1,2 → 1 karo: altı eşleşmede kaybeden tarafın itilme toplamı 1185 → 973 karo (~%18,
  "bir tık"), kazanan değişmedi, gövdeler yine kaynaşmıyor. Daha düşük (0,6) itmeyi yarıya indiriyordu, "çok fazla"
  olurdu. Yeni golden pinler; dört JS motoru aynı.
- M8 bitti (bu commit; owner seçimi "Meydan savaşında gri"): meydan savaşı sürerken (`battle.phase === 'FIELD'`) gemi
  kartları gri ve basılamaz (`cardsLocked`, `chooseType` reddeder, nişangâh ve seçili görünüm yok); kuşatma başlayınca
  açılır (kart → bina emri). Kapsül kartları açık kalır.

### 12.8 Sıra — owner 2026-12-09 gece, 6 madde ("Ek tasklar ve fixler")

- R1. "Bu üs'te bir yamukluk mu var? Bir garip duruyor gibi. … Bu okların ucuna doğru daralıyor mu yoksa bana mı öyle geliyor?" (saldırı tarafı seçerken üssün çevresindeki yollar uzağa doğru daralıyor)
- R2. "Sana söylediğim bu fazla effect yoğunluğu düşman tarafta kısılmış ama saldıran tarafta benim tarafımda hala aynı gibi?" (dizilişte saldıran tarafın kırmızı alanı)
- R3. "Kırmızı Mavi badge'lerin renk değişimi ve küçültülmesi yapıldı mı?"
- R4. "Gemilerin üstünde çıkan can göstergeleri pek belli olmuyor. Birazcık daha belirgin olsun. Ayrıca can göstergesi çıkınca badge'ler yok oluyor, can göstergesi badge'in üstüne çıkıyor. Badge'leri gemiye dikey baktığımız açıya göre biraz daha alta veya üste doğru kaydırabilirsin."
- R5. "Savaş esnasında kamera kendi kendine hareket ediyor, odak falan değiştiriyor. Yapmasın. Ben başka bir yere çekiyor kamera geri başka yere odaklıyor kendi kendine."
- R6. "Modellerin hepsini agy ile düzelttirmedin mi? Yoksa henüz güncellemedin mi? Hala bir çoğu beyaz/gri yoğunlukta. Sanki texture'ları yapılmamış gibi"

Durum:
- R2 bitti (bu commit): dizilişte kendi Kalkan halkaların yan yana mavi bir halı gibiydi (ekran görüntüsüyle doğrulandı).
  Halka artık yalnız dış kesik çizgi (iç kalın bant atıldı, 0,45 → 0,3) ve hücreler sadece kenarın içinde (%3): menzili
  gösterir, zemini kaplamaz. Owner'ın görüntüsündeki düşman tarafındaki kırmızı hücre yığını M1 öncesi koda benziyor;
  telefondaki sayfanın yenilenmesi gerekir.
- R1 bitti (bu commit): yamukluk yok; perspektif kısalması. 40° lensle, taraf seçerken bütün savaş zemininin uzak kenarı
  ekranda yakın kenarın %63'üydü. Lens 26°: %74 (göz daha geride), sabit açının istediği izometriğe daha yakın.
  Ölçüt teste bağlandı (>%70). Ulaşılamayan 8° ufuk testi sabit 40° açıya göre yeniden yazıldı.
- R4 bitti (bu commit): kök neden M3: savaş kamerası dikey bakınca yükseklik farkı ekranda sıfırlanıyor, çubuk rozetin
  üstüne oturuyordu. Çubuk artık gövdenin ortasından ekranın üstüne doğru (kameranın yukarı yönü, zemine izdüşüm)
  `SHIP_BAR.lift` kadar kayık: gövdeyi ve rozeti örtmüyor. Boyut 1,1 × 0,24 → 1,5 × 0,34 karo. Kalkan bariyer çubuğu
  hemen üstünde.
- R5 bitti (bu commit): kaynak 12-07 kararı `fieldFollow`: meydanda savaşın ortası 3 karo kayınca kamera oraya gidiyordu,
  oyuncu kaydırınca geri çekiyordu. Artık meydanda kamera yalnız oyuncunun (`cameraCue`); kendi kendine tek hareket,
  meydan bitip filo üsse girerken bir kez (sahne değişiyor). Doğrulama: kaydırdıktan sonra 2. ve 10. saniyede kamera
  0 px oynadı. `fieldFollow` / `FOLLOW_STEP` artık kullanılmıyor; silinmesi owner onayı bekliyor.
- R3: yapıldı (M4/M7, 0f99d211): mavi #3f8cff / kırmızı #ff3352, 0,6 karo, zoomla ölçekli.
- 2026-12-17 (okunabilirlik R7, R9): takım işareti artık biçimle de ayrılır — saldıran yuvarlak, savunan eşkenar dörtgen (`TEAM_SHAPE`, aynı alan). Savaşta gövde boyası `BATTLE_HULL` ile hafif titanyuma çekilir (beyaz 0,8, doygunluk 0,75): güçlü renkler efektlerin. Geri almak: ikisini 1 yap. Owner beğenmezse geri alınacak.
- 2026-12-31 (owner): savaşta titanyum yerine geminin kendi boyası, koyu kenarlık, küçük takım işareti (3,8 px), gemi şeklinde gölge. Ayrıntı: `savas-okunabilirlik-plani-2026-12-17.md`, R9.
- R6 sürüyor: owner "Hepsini B2i gibi yaptır". agy zinciri `astera-agy/runb2j.sh` 18:47'de başladı: B2j1–B2j6, 29 bina,
  kimlik rengi korunur, üçgen sınırları boyuta göre; yedek `astera-agy/backup-pre-B2j/`. Her grup bitince oyunda
  fotoğraf + `tools/v2-buildings.mjs` dışa aktarma (SHARP listesi genişler) + commit.
- Owner 2026-12-09 gece: "Kamera açısını biraz daha dikey yapar mısın, 60 derece yap bakalım nasıl olacak." ISO eğimi
  40° → 60° (deneme; owner bakacak). Boyalı üs solma penceresi daraltıldı (8°–26°), çünkü savaşın 90°'si artık yalnız
  30° uzakta.
- Owner 2026-12-09 gece: "55 derece yapalım." ISO eğimi 60° → 55° (karar). Solma penceresi aynı (savaşın 90°'si 35° uzakta).

### 12.9 Sıra — owner 2026-12-09 gece, 4 madde ("Yeni tasklar")

- S1. "Binalara tıklanınca CoC'deki gibi adı seviyesi yazmalı. Hangara da ve varsa büyü üretim binamızda adının yanında durumu da yazmalı. "(55/90)" gibi." (CoC: binanın üstünde "İksir Deposu / 11. Seviye", "Kara Büyü Fabrikası (9/9) / 4. Seviye", "Ordu Kampı (217/220) / 7. Seviye")
- S2. "Gemi üretince layout shift oluyor. Buraya que'nun geldiği alana dashed borderlı bir que alanı ekleyelim. Gemi yokken de boş olarak kalmaya devam etsin." (Army → Shipyard, Hangar Room altındaki kuyruk satırı)
- S3. "Bottom menü fleet tab'ın tasarımı içler acısı. Komple yenilenmeli." (Fleet sheet: üst üste binen "Capital 14 ships home", taşan gemi çipleri, kırpılan Damaged ships kartı ve SELECT SHIPS butonu)
- S4. "Üs ekranında sağ alttaki düzenleme butonu kalksın. Üstteki boşluk 4px azalsın." (kaynak çubuğu ile altındaki rozet satırı arası)
- S5. "Uygulamada astronotun kullanıldığı resimler (app icon, splash screen vs.) bu yeni astronot ile değişmeli" (yeni görsel: zırhlı kask, vizörde savaş yansıması)
- S6. "siteye girdiğimde (sanırım cold start'larda) bottom menü browser'ın kendi bottom menüsünün altında kalıyor. Siteyi yenileyince düzeliyor."

Durum:
- S4 bitti (bu commit): sağ alttaki "Edit layout" butonu kalktı (binalar sürükleyerek taşınıyor). Rozet satırı ve alarm
  4 px yukarı. Toplu düzenleme modu (draft, `editModel`, `raidModel.layoutLocked`) artık açılamıyor; silinmesi owner onayı
  bekliyor.
- S6 yapıldı, telefonda doğrulanmadı (bu commit): `--app-h` yalnız açılışta ve resize/pageshow/visualViewport olaylarında
  `innerHeight` ile yazılıyordu. Yenileyince düzelmesi, ilk ölçümün yanlış olduğunu ve sonra hiç düzeltilmediğini
  gösteriyor: tarayıcı çubuğu olay göndermeden geliyor (varsayım; telefon bağlı değildi). Artık yarım saniyede bir de
  bakılıyor, değişince yazılıyor. Sabit ve kenarlara yapışık ölçüm kutusu kullanılmadı: B3 notuna göre Brave'de o
  çubuklar gizliyken olan yüksekliği veriyor.
- S2 bitti (bu commit): kuyruk satırı (`TrainQueue`) artık hep duruyor: kesik çizgili, bir kart boyu (98 px), boşken
  `data-empty`; ilk emir onu dolduruyor, altındaki gemiler kaymıyor. Kapsül kuyruğu da aynı. "Kuyruk boş: bir gemiye
  dokun" satırı artık çerçevenin içinde (yalnız hiç gemi yokken).
- S1 bitti (bu commit): seçili binanın çatısı üstünde CoC etiketi (`NameTagMark`): beyaz ad + koyu kontur, altında altın
  "3. Seviye"; Filo Hangarı adın yanında hangar yerini "(55/90)", Kapsül Lab kapsül yuvalarını gösterir (`nameTagOf`,
  Ordu ekranının sayıları). Alttaki eylem satırı tek binada adı artık yazmıyor (`ActionRow quiet`, ekran okuyucu söyler);
  sur hattı başlığı kalıyor. Taşırken etiket gizli.
- R6 B2j1 oyunda (bu commit): mortar, harpoon, bastion, thorn B2i yoluyla (kırmızı kimlik rengi korundu, PBR, normal
  bake, neon şeritler). Oyuna 512 px renk haritasıyla aktarıldı (her biri ~300 KB); oyunda fotoğraflandı, boyutlar/düğümler
  değişmedi (buildingModels.generated.ts aynı). bastion_r oyun modeli değil (SKIP).
- S3 bitti (bu commit; owner "İki sekme" seçti): üs sezonunda Fleet sayfasının "Üste" sekmesi yeni `FleetHome`: Ordu'nun
  saydığı hangar odası (çubuk), evdeki gemiler tür+seviye başına savaş kartı (resim, ×adet, yıldızlı seviye) ve adı,
  3 sütun; hasarlı gemi varsa tek satır + "Tamirhane" düğmesi (Ordu sayfasını Tamir sekmesinde açar, `openArmy`).
  Gemi kartı Tersane'yi açar. Uçuş yuvaları yalnız "Havada"da. v1 dünya/garnizon düzeni v1 sezonunda aynen duruyor.
  350 px'te fotoğraflandı. Yerel hesapta hangar binası yok, o yüzden "134 / 0" görünüyor (Ordu ekranıyla aynı sayı).
- R6 B2j2 + B2j3 oyunda (bu commit): arc_pylon, intercept_ramp, probe_battery, radar_station, energy_wall, plasma_mine,
  emp_trap, pulse_spring, launch_pad, builder_dock B2i yoluyla (koyu metal, PBR, normal bake, kimlik renkleri korundu).
  Önce/sonra görselleri incelendi, oyunda yakın çekimle fotoğraflandı; boyutlar ±0.02 karo, animasyon klipleri aynı.
- S5 bitti (bu commit): yeni astronot (owner'ın görseli, `~/Downloads/app-icon.jpeg`) uygulama simgesi, Android açılış
  ekranı ve yuvarlak simgeler, web favicon/PWA/Apple simgeleri, site ve Wiki logosu, Play Store simgesi (512) olarak
  üretildi. Logo yeni içerik adresinde (`logos/53c4b783a434/`), simge adresleri `?v=20261209`. Yeni simgede yazı yok.
  Telefondaki Android simgesi yeni AAB ile değişir (OTA simgeyi değiştiremez); Play Store simgesi elle yüklenir.
- R6 B2j4 oyunda (bu commit): alloy_refinery, crystal_extractor, deuterium_drill, mining_dock, alloy_storage B2i yoluyla.
  Önce/sonra incelendi, oyunda fotoğraflandı; boyutlar ve klipler aynı (generated dosya değişmedi).
- Owner 2026-12-09 gece, T1: "binalara tıklayınca üstünde çıkan bina isimleri, üs de zoom out yaptıkça oranlı
  scale-down yapılmıyor ... yazının boyutu hep aynı kalıyor." Bitti (bu commit). Kök neden: kamera işaret ölçeğini
  (`--v2-tag`) canvas'ın iç kutusuna yazıyordu, drei `Html` işaretleri dıştaki olay kutusuna koyuyor; hiçbir çatı
  işareti ölçeği almıyordu (M7'deki rozet küçülmesi de bu yüzden görünmüyordu). Ölçek artık işaretlerin kutusunda
  (`marksHost`). Ad etiketi kendi ölçeğiyle: en yakın zumda çizildiği gibi (1), en uzakta 0,6 (`nameScale`).
- T2: "Bu modellere effect falan bişeyler ekleyip renk doyumlulukları, parlaklıkları vs. gibi şeylerle oynayabilir
  miyiz? Basit bir panel yapsan ve bazı şeyleri değiştirsem oynasam?" Yapılıyor: `?tune` ile açılan geliştirici paneli.
- R6 B2j5 oyunda (bu commit): crystal_storage, deuterium_storage, research_lab, capsule_lab, weapons_workshop B2i
  yoluyla. Önce/sonra incelendi, oyunda fotoğraflandı; boyutlar ve klipler aynı. Kalan: B2j6 (4 bina, çalışıyor).

### Asset pipeline 2026-12-10: ortak PBR yüzeyler + KM yeniden (not defteri)

- Ortak yüzey: 11 katman (ambientCG CC0 + FreePBR), `apps/web/public/assets/v2base/surfaces/` (detail/normal webp + surfaces.json). Her köşe `_SURF` (tint×ao, katman) + `_MAT` (metal, pürüzlülük, ışık, aşınmış kenar) taşır; oyun `surfaceMaterial.ts`, Blender `shading.py` aynı toplamı yapar. Paketli köşeler (byte/short): KM 213 KB. Commit 4dde4b79, dec43a08.
- Kamera eşleme: `astera_pipe/reference.py` resmin kaide köşelerinden ortografik kamerayı bulur, siluet örtüşmesi (IoU) + `review/<id>-match.png`. KM: 0.69 → 0.81. Commit 8f50bc71.
- Kit: wedge, band, ribbed_dome, gate. Cam koyu pencere (emission 0.5, glow sayılmaz). KM ref-core.png'ye göre yeniden: 706ea772. **Owner onayı bekleniyor**; sonra diğer 28 bina için alt-ajan brifi.
- Açık: kaburgalar referansta daha koyu/ince; oyun kamerası referanstan dik (kubbe baskın).
- 2026-12-10 akşam: owner "parlak titanyum, aralarda mavi", koyu ton reddedildi. Referans: `assets/source/reference/ref-core-sheet.jpg` (Gemini düzenleme: iso + ön/yan/üst + yakın çekimler). Bake eklendi (detay parçaları → 512 px rölyef + AO, ikinci uv), oyunda stüdyo ışığı (`studioLight.ts`, varyant b). KM yeniden: 9654 üçgen, 272 KB, siluet 0.89. **Owner onayı bekleniyor**, sonra 28 bina.
