# Filo Zekası Planı — Grup aklı + gemi aklı + yön seçimi (2026-12-14)

> Meydan (`packages/rules/src/siege2d/field.ts`) gemi davranışının yeniden kuruluşu. Kuralları (taş-kağıt-makas,
> parçalar, formasyonlar, statlar) değiştirmez; gemilerin bu kuralları **nasıl oynadığını** değiştirir.
> Owner isteği (2026-12-14): "Tek tek case'leri incelemek yerine temiz, sürdürülebilir bir yapı; her şey lego gibi
> otursun, kendi kendine aksın." Suikastçı gibi gemilerin düşmanı kanattan dolanıp arkalaması **istenen** davranıştır.

## 1. Sorun ve ölçüm

Owner ekranları: Kıskaç Sürü ↔ ortada toplanmış filo; iki taraf birbirine saldırmadan dümdüz alanın sonuna gidiyor,
33. saniyede hâlâ duvarda bekliyor.

Ölçüm (seed 1, 4 kompozisyon × 4 formasyon × 2 taraf = 256 eşleşme; kompozisyonlar: 12 Sürü / 2 Kalkan + 5 Nişancı /
6 Early karışık / 4 Bulwark + 3 Nişancı):

- **96 / 256 eşleşmede** silahlı gövdelerin en az %20'si yaşayan düşman filosunun **tamamının arkasına** geçti
  (hedefsiz geçiş; o ölçüm kanat gemisi ile hatayı ayırmıyordu, §4'teki kurallar ayırır).
- En kötüsü: Kıskaç 12 Sürü ↔ Standart/Kale 2 Kalkan + 5 Nişancı: gövdelerin %91'i geçti, savaş 57 sn.

## 2. Kök neden (kod)

| # | Yer | Ne |
|---|---|---|
| K1 | `march()` + `goalOf()` | Takım geneli `marching` bayrağı. Açıkken CHARGE/ESCORT/KITE gemisi hedefini yok sayıp `sy - 4` dümdüz ilerler. Bayrak yalnız bir çift `CONTACT` (6) içine girince ya da `chargeSeconds` (40 sn) dolunca kapanır. Kanatlar ortadaki düşmana 6'dan yaklaşmaz → ateş altındayken bile duvara kadar yürür, 40 sn bekler. |
| K2 | `march()` | Yanal düzeltme = düşmanın **ortalama x'i** − kendi ortalama x. Kıskacın ortalaması boş merkez; ortadaki filonunki de merkez → fark 0 → iki taraf birbirinin yanından geçer. |
| K3 | `choose()` ↔ `goalOf()` | Hedef seçimi ile hareket ayrı; yürüyüşte hareket hedefi görmez. |
| K4 | `goalOf()` | Rol başına yamalanmış if-zinciri (KITE kaçışı, SUPPORT, ESCORT, FLANK `leg`, çok gövdeli kanat açma). Her yeni gemi/formasyon/parça yeni dal; dallar birlikte hiç test edilmez. |
| K5 | `steer()` + `settle()` | Tek hedef noktasına seek; çakışma sonradan itmeyle çözülür (owner 12-05 "kaotik itişme"). |
| K6 | `settle()` | Duvar yalnız clamp; gemi duvarı bilmez, orada yığılır. |

Muhtemel diğerleri: sabit 40 sn; görünmez düşmanda (stealth) amaçsız yürüyüş; bölünmüş filolar (Kanca); yalnız kalan
kanat; kaçış/geri çekilmenin bu yapıya bağlı olmaması.

## 3. Sektör nasıl yapıyor (araştırma)

- **Grup / komutan aklı:** filo gruplara bölünür, her gruba görev verilir; gemi görevi yerine getirir.
  Gratuitous Space Battles: gemi başına emirler ("menzilde kal", "koru", "formasyonu koru").
  Starsector: filo görevi (assignment) → gemi aklı. Gruplar düşman **kümelerine** bakar, ortalamaya değil.
- **Gemi kararı — Utility AI:** her aday (hedef/eylem) puanlanır; puan = eğrilerin çarpımı (mesafe, tehdit, zırh,
  görev uyumu, sinerji). Yeni davranış = yeni puan terimi, yeni if dalı değil.
  Dave Mark, *Infinite Axis Utility System*, GDC 2013 AI Summit — https://gameai.com/iaus.php
- **Hareket — Context Steering:** her davranış N yönlük iki haritaya yazar: *ilgi* ve *tehlike*. Tehlikeli yönler
  maskelenir, kalan en ilginç yön seçilir. Davranışlar birbirini bozmadan üst üste biner; klasik steering
  ağırlık toplamının çelişkilerini çözer.
  Andrew Fray, *Context Steering: Behavior-Driven Steering at the Macro Scale*, Game AI Pro 2 bölüm 18 —
  https://www.oreilly.com/library/view/game-ai-pro/9781482254792/K23980_C018.xhtml ·
  https://gamedev.net/tutorials/programming/artificial-intelligence/smarter-steering-using-context-for-direction-r3149
- **Akış alanı (flow field):** Supreme Commander 2 (Elijah Emerson, Game AI Pro). Bizim engelsiz meydanda
  gerekmiyor; ileride engel/arazi gelirse context steering'in "ilgi" kaynağı olarak eklenir.

Basis: bunlar yerleşik endüstri teknikleri; **Astera'da işe yaradığı ölçülmedi**. Kanıt §4 kapısı ve §6 playtest'tir.

## 4. Kabul kuralları (değişmezler → kalıcı test kapısı)

Kurallar **konuma değil niyete** bakar; kanattan dolanma serbesttir, amaçsızlık yasaktır.

- **D1 — Her hareketin bir hedefi var.** Düşman *gören* silahlı geminin hedefi bir düşmandır; SUPPORT/ESCORT'un bir
  dosttur. Boş nokta (alan sonu, duvar) asla hedef değildir.
- **D2 — Hedefe ilerler.** Ölçü **hedef dönemi** başına: hedef alındığı andan itibaren, menzil dışındaysa mesafe 3 sn
  içinde azalır. Hedef değişimi, hedefin ölümü, `settle` itmesi yeni dönem başlatır. Rol istisnaları: KITE yalnız
  `near…range` bandında geri çekilir; FLANK sapması yol ≤ 1.8 × düz mesafe ve hedefe varır.
- **D3 — Boşta kalma yok.** Düşman gören silahlı gemi ≤ 3 sn içinde ateş eder ya da D2'ye göre yaklaşır (görünmez
  düşman, silahsız gemi muaf). Hiçbir gemi duvar bandında (≤ 2 kare) 2 sn'den uzun durmaz — hedefi oradaysa hariç.
- **D4 — Kanat çalışır (pozitif).** Suikastçı (ve kilit fazlası Sürü) arka hat hedefine belirli sürede ulaşıp vurur.
- **D5 — Owner'ın savaş hissi kuralları korunur** (`siege2d-field-feel.test.ts`, owner 2026-12-07): hatlar birlikte
  ilerler (Sürü/Avcı Kalkan'ın önüne geçmez), ilk 15 sn yükü tanklar alır, savaş 25–60 sn, ilk 4 sn dron dışında ölüm
  yok, her gemi kendi menzil bandında. Ayrıca RPS, parça kapısı, KM 2/3 turnuvası, determinizm, `< 300 ms` CPU.

Kapı: 4 kompozisyon × 4 formasyon × 2 taraf (256) **+ elle yerleşim örnekleri** (tek kanat, iki kanat, dağınık) ×
2 seed (`siege2d-fleet-mind.test.ts`); ihlal eşleşme + gemi + saniye ile raporlanır. Yeni gemi/formasyon/parça
eklenince kapı ona kendiliğinden uygulanır. **Sürdürülebilirliğin asıl kaynağı bu kapıdır**, mimari değil.

## 5. Mimari (review sonrası, en az değişiklik)

İlk taslak üç yeni sistemi birden öneriyordu (filo aklı + utility + 16 yönlü context steering). Review (§9) sonrası:
gözlenen hataların hepsi **yürüyüş katmanında**; hedef seçimi (`choose`) zaten puanlamalı bir seçicidir ve bir hata
üretmedi. Bu yüzden katmanlar kanıta göre eklenir:

1. **Grup ilerleyişi (zorunlu, K1/K2/K3):** takım geneli `marching` bayrağı, ortalama-x kayması ve 40 sn zamanlayıcı
   silinir. Başta kendi gemiler **mekânsal kümelere** ayrılır (formasyondan değil: saldıran elle yerleştirir), üyelik
   savaş boyu sabit, sıra `localId` ile deterministik. Her grup **kendi en yakın görünen düşman kümesine** ilerler;
   hız = grubun en yavaş ön gemisi (D5 "hatlar birlikte"). Grubun bir gemisi düşmanı kendi menzilinde görünce ya da
   vurulunca o grup çatışmaya geçer. KITE'ın 40 sn'ye bağlı geri çekilme koşulu da bu duruma bağlanır.
2. **Rol davranışları tek kayıtta (K4):** `goalOf` içindeki dallar `ROLE_GOALS: Record<Move, (u, target, ctx) => Goal>`
   kaydına taşınır; her rol tek, saf, ayrı test edilen fonksiyon. Yeni rol = kayda satır. `goalOf` içindeki
   `u.target` yazma yan etkisi `choose` tarafına alınır (hedefi tek yer seçer).
3. **Duvar ve ayrışma (K5/K6, ölçüme bağlı):** 1–2 sonrası kapıda duvar/itişme ihlali kalırsa `steer` içine duvar
   itişi ve yumuşak dost ayrışması eklenir; 16 yönlü context steering ancak bu yetmezse.
4. **Utility hedef seçimi: şimdilik yok.** Kapı bir hedefleme hatası gösterirse (D1/D4) `choose` puanlamaya çevrilir.

## 6. Aşamalar (her biri ayrı commit; önce test)

| Adım | İş | Doğrulama |
|---|---|---|
| A1 | §4 kapısı (D1–D4 + elle yerleşim örnekleri), bugünkü motorda kırmızı ihlal listesi | kırmızı; sayılar notebook'a |
| A2 | Grup ilerleyişi; `march`, `marching`, `pace`, 40 sn yürüyüşü silinir; R2-F7 testleri yeni ölçüye çevrilir | owner senaryoları + D1–D3 büyük ölçüde yeşil; D5 yeşil |
| A3 | Rol davranışları kaydı (`ROLE_GOALS`), hedef yazma tek yerde | davranış değişmez: A2 sonuçları birebir (aynı seed → aynı olay akışı) |
| A4 | Kalan duvar/itişme ihlali varsa steer'e duvar + ayrışma | §4 tamamen yeşil, `< 300 ms` |
| A5 | Denge yeniden ölçümü: RPS, parça kapısı, KM 2/3 turnuvası; gerekirse kalibrasyon | tüm kapılar yeşil; değişen sayılar notebook'a |
| A6 | Görsel: simülatör 350 px, owner ekranlarındaki eşleşmeler + `practice=km3`; owner playtest | ekran görüntüleri; owner onayı |

İstemci aynı motoru oynattığı için web tarafında ayrı iş yok; `FieldShip`'e alan eklenirse web test fixture'ları
güncellenir, `battleView` testleri regresyon olarak koşar.

## 7. Riskler

- Kazanma oranları değişir → A5 zorunlu. Kural değişikliği değildir; formasyonların gücü yeniden dağılabilir.
- Formasyon kimliği yalnız başlangıç yerleşimidir (kodda formasyona özel davranış yok); grup kümeleri yerleşimden
  çıktığı için Kıskaç iki grup, Kale tek grup olarak doğal kalır.
- Küme değişimi titreşimi: düşman kümeleri her 0.5 sn yeniden hesaplanır; grup hedef kümeyi ancak belirgin biçimde
  daha yakın biri çıkınca değiştirir (histerezis).
- Kuşatma (`units.ts`) kendi hareketini taşır; aynı hastalık orada da olabilir → Faz 5 tek ölçek birleşiminde ölçülür.

## 8. Notebook

- 2026-12-14: plan yazıldı; owner "Yaz" dedi. Ölçüm script'i silindi, A1 kapısı onu kalıcı test olarak yeniden kuracak.
- 2026-12-14 review (owner "doğru mu, temiz mi"): kök neden doğru; taslak fazla geniş ve 4 doğruluk açığı vardı:
  (1) owner'ın savaş hissi testleri (hatlar birlikte, tanklar yükü alır, 25–60 sn) kapıda yoktu → D5;
  (2) saldıran elle yerleştirir, "formasyondan grup" yanlıştı → mekânsal küme;
  (3) D2/D3 yanlış kırmızı üretecekti (hedef değişimi, görünmezlik, silahsız) → hedef dönemi + muafiyetler;
  (4) KITE geri çekilmesi de 40 sn'ye bağlı. Utility ve context steering kanıta bağlandı (§5).
  Mevcut R2-F7 testleri (`siege2d-field-feel`) yürüyüşün iki kez vaka vaka yamandığını gösteriyor.
- 2026-12-15 A1+A2 bitti (motor `v4.0.1`):
  - Kapı `siege2d-fleet-mind.test.ts`: formasyon × formasyon (yalnız seed 1) + el yerleşimi (tek kanat / iki kanat /
    dağınık) × formasyon. HEAD motorunda 12.141 ihlal → yeni motorda 0.
  - Kapının bulduğu 4 gerçek hata: (1) takım bayrağı + ağırlık merkezi kayması (grup ilerleyişiyle değişti);
    (2) flanker hedefinden uzak duvara iniyordu → `flankLane` düşman hattının açık ucunu seçer, açık uç yoksa düz gider;
    (3) KITE geri çekilirken arka duvara yapışıyordu, Guardian da peşinden → `room` sınırı (`KITE_WALL`);
    (4) duvardan duvara hatta flanker yanlış uca gidiyordu.
  - Plandan sapma: KITE geri çekilmesinin `chargeSeconds` koşulu çıkarılmadı; kilitlenme bekçisi olarak kaldı.
  - Kapı muafiyetleri: hedefine giden (`going`), yaklaşan (`closing`), duvardaki hedefi izleyen ve duvara itilmiş
    koruduğunun yanında kalan Guardian. Bunlar niyetli hareket; ihlal sayılmaz.
  - Denge (owner 2026-12-15): Şarapnel `%16/20/24` → `%12/15/18` (Lv 3 Kalkan Sürü'yü yeniyordu). Tek tip Sürü KM 2'de
    %83 → Bulwark `19×2 @2.6` → `17×3 @3.2`; KM 2: IW_SWM 75, M_SWM 67; KM 3: M_SWM 57. RPS 4 kenar sağlam.
    Yeni kapı: hiçbir tek tip filo KM 2/3'te %70'i geçemez (`siege2d-early-balance`).
- 2026-12-15 A3 bitti: `goalOf` iki katman — grup ilerleyişi, sonra `ROLE_GOAL[move]` (yaklaş / geri çekil / kanattan
  dolaş / destek / eskort). Altın hash'ler aynı: davranış değişmedi. Süre aynı (200 barınmalık savaş tek işçide ~130 ms).
  A4 (duvar/ayrışma) gereksiz: kapı 0 ihlal. A5 denge ölçümü A2'de yapıldı. Sıradaki: owner playtest (A6).

## 9. Review özeti

- **Doğru mu:** Teşhis doğru (256 taramada yeniden üretildi; K1–K3 kodda). Çözüm yönü doğru; §8'deki 4 açık kapatıldı.
- **Temiz/sürdürülebilir mi:** Kalıcı niyet kapısı + tek kayıtta rol davranışları sürdürülebilirliği sağlar. Üç
  sistemi birden yazmak (ilk taslak) dengelenmiş 1173 satırlık motoru gereksiz riske atıyordu; katmanlar kanıta göre.
