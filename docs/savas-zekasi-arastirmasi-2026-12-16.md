# Savaş Zekası Araştırması — en iyi yapı (2026-12-16)

> Owner isteği (2026-12-16): filoların toplu ve tekli aklı yeterince iyi değil. Onarımcı canı dolu gemiye yöneliyor;
> onarımcılar balık sürüsü gibi hep birlikte bir gemiye, sonra hep birlikte başka gemiye dönüyor; eskort korunanın
> dibine yapışıyor; gemiler titreyerek ilerliyor. Soru: (1) hazır algoritma var mı, (2) benzer oyunları inceleyip
> debug edebilir miyiz, (3) sektör bunu nasıl kuruyor, (4) maliyet/süre önemsiz, en iyi yapı ne?
>
> Kapsam: meydan (`packages/rules/src/siege2d/field.ts`). Kuşatma (`units.ts`) aynı ilkelerle sonra ele alınır.
> Bu belge rapordur; kod değiştirilmedi. Uygulama planı owner onayından sonra ayrı belgede, TDD adımlarıyla yazılır.

## 0. Özet

- **Sorunun adı:** koordinasyonsuz, tepkisel birim aklı. Her gemi saniyede 30 kez, tek başına, hafızasız karar veriyor.
  Eksik üç şey: **karara bağlılık** (commitment/histerezis), **takım içi iş paylaşımı** (task allocation) ve
  **amaca dayalı konum seçimi** (tactical position selection).
- **Hazır algoritma var ve hepsi yerleşik:** kapasiteli görev dağıtımı (Halo 3), Macar algoritması, saldırı jetonu
  (`DI-09`), fazla ateş önleme defteri (Zero-K), utility AI + atalet bonusu (IAUS), taktik konum seçimi (Crysis),
  context steering / ORCA ve kritik sönümlü yay (critically damped spring).
- **Benzer oyunlar:** açık kaynak olanların (Endless Sky, FreeSpace 2 Open, Zero-K) kodunu indirip okudum; aradığımız
  davranışların her birinin çalışan bir örneği var (§3). Starsector'ün çekirdeği kapalı ama API'si mimarisini gösteriyor.
- **Önerilen yapı:** 6 katman — Takım hafızası (blackboard) → Komutan (görev dağıtımı, 2 Hz) → Gemi aklı (utility +
  bağlılık, ~10 Hz) → Konum seçici → Hareket (context steering, 30 Hz) → Sunum (yay, yalnız istemci). Yanında birinci
  sınıf bir **AI debug ekranı** ve bugünkü ölçümlerden türeyen **sayısal kapı testleri**.
- **Owner kararı (2026-12-16):** Muhafız uygun dostu otomatik korur; kapsam bütün gemiler + takım (§7).

## 1. Bugünkü durum — ölçüm (taban çizgisi)

48 meydan savaşı: 3 seed × 4×4 formasyon. Saldıran: 2 Bulwark, 3 Sürü, 2 Nişancı, 3 Onarım, 2 Muhafız, 2 Avcı.
Savunan: 2 Kalkan, 3 Sürü, 1 Mızrak, 2 Onarım, 1 Muhafız, 2 Parçalayıcı. Bu simülasyon ölçümüdür, playtest değil.
Betikler: oturum scratchpad'i (`ai-measure.ts`, `nose-jitter.ts`, `overheal.ts`); kapı testine dönüştürülecek.

| Ölçü | Bugün | Kök neden (kod) |
|---|---|---|
| ≥2 onarımcı varken hepsinin aynı gemide olduğu süre | %91,3 | `ward()` `field.ts:537`: herkes "canı en düşük dostu" seçer; kimin kimi iyileştirdiğine bakılmaz |
| Onarımcı başına hedef değişimi | 40,7 / dk | aynı; eşik (`WARD_SWITCH`) herkes için aynı anda aşılır |
| ≥2 onarımcının aynı karede hedef değiştirdiği kare | 2313 | aynı |
| Gösterilen iyileştirmenin boşa giden kısmı | %15,1 | olay, eklenen değil tam miktarı yazar (`field.ts:1175`); 3 onarımcı neredeyse dolu gemiye vurur |
| Onarımcının hedefinin canı dolu olduğu süre | %12,1 | iyileştirecek kimse yoksa en zırhlı (dolu) gemiye döner, arkasına park eder |
| Menzil+6 dışında yaralı dost varken onu görmediği süre | %13,2 | `ward()` yalnız `range + 6` içine bakar |
| Muhafız ↔ en yakın dost ortalama boşluk | 0,12 kare | `ROLE_GOAL.ESCORT` `field.ts:899`: hedef nokta korunanın ≤1,6 kare yanı; korunan her kare "en yakın dost" |
| Burun dönüş yönü değişimi (Muhafız / Sürü / Onarım) | 78,6 / 58,7 / 57,3 dk⁻¹ | `turnNose` `field.ts:990`: 0,25×hız eşiğinde burun hedef ↔ gidiş yönü arasında gidip gelir |
| Gemi başına hedef değişimi | 21,4 / dk | `choose` `field.ts:430` her kare yeniden seçer; "zaten ölecek" kontrolü açılıp kapanır |
| Yanal konum dönüşü (Muhafız / Avcı) | 10 / 7 dk⁻¹ | `settle` `field.ts:1004` konumu doğrudan iter, yönelme geri sürer |

Kapsam notu: 12-14 Filo Zekası planı (A1–A3) temasa kadarki yürüyüşü düzeltti. Yukarıdakilerin hepsi temas sonrası.

## 2. Soru 1 — Hazır algoritmalar

| Sorun | Algoritma | Ne yapar | Kaynak | Astera'ya uyumu |
|---|---|---|---|---|
| Sürüleşme (herkes aynı işe) | **Kapasiteli görev dağıtımı** (Halo 3 Objectives) | Görevlerin önceliği ve kapasitesi var; birimler en düşük maliyetli boş göreve açgözlü (greedy) atanır. Filtre = sonsuz maliyet. | Damián Isla, GDC 2008 (slaytlar) | Çok iyi. n küçük; deterministik. |
| Aynı | **Macar algoritması** (Kuhn–Munkres) | 1:1 atamada toplam maliyeti en aza indiren kesin çözüm, O(n³) | standart | Onarımcı↔hasta, Muhafız↔korunan için; n ≤ ~40 → önemsiz CPU |
| Aynı | **Saldırı / iş jetonu** | Hedef başına sınırlı izin; izin alan saldırır/iyileştirir, diğerleri başka işe | El kitabı `DI-09` (Basis: Elaboration); FS2Open `ai_maybe_limit_attackers` | Kapasite fikrinin basit hali; iyileştirme ve odak ateşi için |
| Fazla ateş (overkill), "ölecek" titremesi | **Gelen hasar defteri** (Zero-K Overkill Prevention) | Hedefe varış karesine göre dizili gelen hasar; vakti geçen kayıt silinir; onarım kazancı sağlığa eklenir; ölecek hedefe ateş edilmez | Zero-K `LuaRules/Gadgets/unit_overkill_prevention.lua` | Bizdeki tek sayılık `incomingDmg` bunun kaba hali; aynı defter iyileştirmeye de (gelen iyileştirme) |
| Fikir değiştirip durma | **Utility AI + atalet (inertia) bonusu** | Her seçenek 0–1 eğrilerle puanlanır; şu anki işe sabit bonus; ayrıca asgari bağlılık süresi | Dave Mark, IAUS; Project Borealis IAUS wiki (inertia bonus); Kevin Dill, Dual-Utility Reasoning (Game AI Pro 2) | Çok iyi; bugünkü if-zincirlerinin (`choose`, `ROLE_GOAL`) yerine veri tabanlı puan (`EN-20`) |
| "Nerede durmalıyım?" | **Taktik konum seçimi (TPS)** | Aday noktaları üret → filtrele → puanla (menzil bandı, korunana uzaklık, dosttan açıklık, maruziyet) | Matthew Jack, Tactical Position Selection (Game AI Pro, Crysis); Killzone konum değerlendirme | Eskort slotu, onarımcı slotu, kaçışçı (KITE) bandı için |
| Titreme, itişme | **Context steering** | 16 yönlük ilgi + tehlike haritası; tehlikeli yön maskelenir, kalan en ilgili yön seçilir | Andrew Fray, Game AI Pro 2 bölüm 18 | Çok iyi; 12-14 planında zaten seçilmişti, uygulanmadı |
| Aynı | **ORCA / RVO2** | Her ajan çarpışmadan kaçınmanın yarısını üstlenir; makale salınımsız ve pürüzsüz hareketi ispatlar | van den Berg vd.; RVO2 kütüphanesi (Apache 2.0) | İyi; ama doğrusal program çözer, determinizm için kendi kodumuz gerekir. Context steering yeterliyse gerekmez |
| Burun/dönüş titremesi | **Ölü bant + dönüş sönümü** | Hedef yönü ile gidiş yönünü ağırlıkla karıştır; yön değişince dönüş hızını sıfırdan yeniden artır ("turn jitter") | Endless Sky `AI.cpp` (KeepStation, satır ~2920–2990) | Doğrudan uygulanır |
| Görsel pürüzsüzlük | **Kritik sönümlü yay** | Değer hedefe aşmadan ve kare hızından bağımsız yaklaşır | Daniel Holden, "Spring-It-On"; el kitabı `EN-16` | Yalnız istemci (yaw/konum); determinizmi etkilemez |

Seçmediklerim:

- **GOAP / HTN planlama:** 30–60 sn'lik savaşta plan zinciri gereksiz ağırlık.
- **Makine öğrenmesi:** Supreme Commander 2 taktik kararlarda sinir ağı kullandı (GDC). Bizde eğitim altyapısı ister,
  davranışı açıklanamaz ve ince ayarı zordur; deterministik ve okunabilir bir sistem daha uygun.

## 3. Soru 2 — Benzer oyunları inceleyebilir miyiz?

Evet. Açık kaynak olanları indirip okudum. Kodu kopyalamıyoruz (lisanslar farklı); fikir ve yapı alıyoruz.

| Oyun | Açık mı | Bulduğum (doğrulanmış) | Bize dersi |
|---|---|---|---|
| **Endless Sky** (2D uzay, filolar, eskortlar) | Evet, GPL-3, C++ | Hedef seçimi saniyede ~2 kez, gemiler arasında kaydırılarak yapılır ("so that it can focus on damaging one particular ship"; `AI.cpp:826–968`). Hedef yalnız geçersizleşince erken değişir (`ShouldSwitchTarget`). Burun: hedef konum, hız ve hedef yönü ölü bantlı ağırlıklarla karışır; yön değişiminde dönüş sönümlenir ("Avoid turn jitter"; `AI.cpp:2970–2990`). | Karar seyrek ve kaydırmalı; burun eşikle değil karışımla döner |
| **FreeSpace 2 Open** (uzay savaşı) | Kaynak açık (Volition kaynak lisansı) | Koruma (`AIM_GUARD`): eskortun korunana göre **kendi sabit ofseti** (`guard_vec`) var, dibine yapışmaz. Korunanı vuran ya da korunanı hedefleyen düşman eşik içindeyse saldırıya geçer (`guard_object_was_hit`, `ai_guard_find_nearby_ship`), sonra eski görevine döner (`previous_mode`). Bir hedefe saldıran sayısı sınırlıdır (`ai_maybe_limit_attackers`). | Eskort = "korunanı tehdit edeni vur, sonra slotuna dön" |
| **Zero-K** (RTS, Spring/Recoil) | Evet, GPL-2, Lua | Gelen hasar defteri, varış karesine göre (`unit_overkill_prevention.lua:240–325`); sağlık hesabına onarım kazancı katılır; `lastShot` "to stop target switching". | Ölecek hedef kararı tek sayıya değil zaman çizelgesine bakmalı |
| **Starsector** | Çekirdek AI kapalı (obfuscate); API açık | Gemi başına **süreli bayrak tahtası** (`ShipwideAIFlags`, varsayılan `FLAG_DURATION = 0.5` sn): `NEEDS_HELP` ("wants to be escorted by nearby friendlies"), `ESCORT_OTHER_SHIP`, `BIGGEST_THREAT`, `MANEUVER_TARGET`, `BACK_OFF_MIN/MAX_RANGE`, `HAS_INCOMING_DAMAGE`. Amiral görevleri: `LIGHT/MEDIUM/HEAVY_ESCORT`, `DEFEND`, `HARASS`, `INTERCEPT`… (`CombatAssignmentType`). Geliştirici (2011): AI'nın aptalca şey yapmaması akıllıca şey yapması kadar, belki daha çok önemli; çarpışmadan kaçınma gemi niyetini ezmez, istenen yönü alır. | Katmanlı yapı: amiral görevi → gemi aklı ↔ süreli ortak tahta |
| **Gratuitous Space Battles** | Kapalı | Cliffski (2015): eskort olmayan gemiler korunanla hedefi arasındaki açıda yarıçap üstündeki noktaya gider → "frigate bunching"; avcılar o arada rastgele nokta seçer. | Eskort slotu tehdide bakmalı ve eskortlar slotlara yayılmalı |
| **Halo 3** | Kapalı; slaytlar açık | Görev ağacı: öncelik + kapasite + filtre; açgözlü en düşük maliyet ataması; "AI can look really stupid with wrong H(f)". | Komutan katmanının tam modeli |
| **0 A.D.** | Evet | Onarımcı, menzil sorgusundaki ilk iyileştirilebilir birimi alır (`UnitAI.js` `RespondToHealableEntities`); koordinasyon yok. | Basit taban; bizim hedefimiz bunun üstü |

**Debug imkânı:**

- **Açık kaynak oyunlar:** derleyip aynı senaryoyu kurabilir, log ekleyip adım adım izleyebiliriz. Endless Sky
  Debian/Ubuntu paketi olarak da var. Şu an gerekmedi: aradığımız cevaplar kodun okunmasıyla çıktı.
- **Starsector:** oyun satın alınırsa `ShipAIPlugin.getAIFlags()` bayraklarını loglayan küçük bir modla canlı izlenebilir.
  Kapalı çekirdeği decompile etmeyi önermiyorum.
- **Görsel inceleme:** Starsector / GSB savaş videoları kare kare izlenebilir (`PT-05`).

## 4. Soru 3 — Sektör bu yapıyı nasıl kuruyor?

Ortak desen (Halo 3, Starsector, Killzone, Endless Sky): **katmanlı akıl + ortak tahta + düşük frekanslı karar +
yüksek frekanslı hareket + güçlü debug aracı**.

```
 Komutan / filo aklı      ~2 Hz   kim hangi işi yapar (kapasite, maliyet)      Halo 3 Objectives, Starsector amiral
        │ görev
 Gemi aklı                ~5–10 Hz hangi eylemi (puan + atalet + bağlılık)       IAUS, Dual Utility, Endless Sky ~2 Hz
        │ niyet + hedef
 Konum seçici             karar ile aday noktayı puanlar                          Crysis TPS, Killzone
        │ hedef nokta
 Hareket / steering       30 Hz   pürüzsüz, çarpışmasız yol                       context steering, ORCA
        │ konum, hız, burun
 Sunum (istemci)          kare    yay ile yumuşatma, eğilme                       critically damped spring
 ─────────────────────────────────────────────────────────────────────────────
 Ortak tahta (blackboard): kim kimi hedefliyor / iyileştiriyor / koruyor, gelen hasar ve iyileştirme defteri,
 "yardım istiyorum" gibi süreli bayraklar (Starsector ShipwideAIFlags)
 Debug: her geminin niyeti, hedef çizgisi, puan dökümü, zaman çizelgesi (Unreal Visual Logger benzeri)
```

İlkeler:

1. **Karar fizikten yavaş.** Fizik 30 Hz, karar 2–10 Hz, gemiler arasında kaydırılarak.
2. **Her kararın bağlılığı var.** Asgari süre + "daha iyi olan en az %X daha iyi olmalı" marjı. İstisna: hedef ölür,
   görünmez olur ya da menzil dışına çıkarsa hemen bırakılır.
3. **Bilgi ortak.** Gemi, arkadaşının iddia ettiği işi görür; aynı işi kapasitesi doluysa almaz.
4. **Rol veri ile tanımlanır.** Yeni gemi yeni if dalı değil, yeni puan eğrileri ve konum sorgusudur (`EN-20`).
5. **Debug birinci sınıf.** Görmediğin aklı düzeltemezsin. Bizim sim deterministik; geri sarma bedava.

## 5. Soru 4 — Astera için en iyi yapı

### 5.1 Modüller

`packages/rules/src/siege2d/mind/` altında: `board.ts` (ortak tahta), `commander.ts` (görev dağıtımı),
`utility.ts` (gemi kararı), `places.ts` (konum seçici), `steer.ts` (context steering). `field.ts` bunları sırayla
çağıran ince bir orkestratör olur. Aynı motor sunucu ve istemci simülatöründe (`meydanSim.ts`) çalıştığı için
determinizm ve `< 300 ms` CPU kapısı korunur (detMath, `localId` ile eşitlik bozma, rastgelelik yalnız seed'li).

### 5.2 Ortak tahta (her kare güncellenir, ucuz)

- **Gelen hasar defteri** (Zero-K): hedef başına varış karesine göre dizili. Bugünkü tek sayılık `incomingDmg` yerine.
- **Gelen iyileştirme defteri:** aynı yapı; onarımcılar birbirinin yolladığını görür → fazla iyileştirme biter.
- **İddialar:** `healing[patient] → onarımcılar`, `guarding[ward] → muhafızlar`, `targetedBy[foe] → gemiler`.
- **Süreli bayraklar** (Starsector): `NEEDS_HELP` (yüksek hasar alan dost), `THREAT_ON[ward]`.

### 5.3 Komutan (takım başına, 2 Hz)

- **Onarım dağıtımı:** görevler = yaralı dostlar. Öncelik = eksik can × gemi değeri × tehlike. Kapasite = o hastanın
  açığını ufuk süresinde kapatacak onarımcı sayısı (çoğunlukla 1). Maliyet = varış süresi + maruziyet. Atama Macar
  algoritması veya Halo 3 açgözlü yöntemiyle. Boştaki onarımcı canı dolu gemiye değil, **en çok hasar alan kümenin
  arkasındaki bekleme noktasına** gider. Menzil sınırı (`range + 6`) kalkar; tüm takım görülür.
- **Eskort dağıtımı:** korunan adayı = değerli ve tehdit altındaki dost (arka hat topu, onarımcı). Bkz. §6 owner sorusu.
  Atama yapışkandır; yalnız korunan ölünce ya da değeri marjı aşacak kadar düşünce değişir.
- **Odak ateşi:** hedef başına kapasite = etkin can / grup hasarı. Ölecek hedefe yeni ateş yok (defter). Mevcut odak
  emirleri (3 adet, owner 2026-12-15) komutan katmanında en yüksek öncelikli görev olur.

### 5.4 Gemi aklı (utility, ~10 Hz, gemiler kaydırmalı)

- Eylemler: `ATTACK(t)`, `HEAL(p)`, `GUARD(w)`, `REPOSITION`, `BACK_OFF`.
- Puan = eğrilerin çarpımı (mesafe, tehdit, zırh uyumu, rol uyumu, komutan görevi). Komutan görevi güçlü bir terimdir,
  mutlak emir değil: Muhafız korunanını beklerken burnunun dibindeki düşmanı yine vurur.
- **Bağlılık:** şu anki eyleme +%20 atalet; asgari 0,8 sn; geçersizleşince anında bırak. Sayılar playtest ile ayarlanır.
- Bugünkü `choose()` pick türleri (`ARMORED`, `HEAVIEST`, `DENSEST`, `LIGHT`, `BACKLINE`) puan terimlerine dönüşür;
  davranış korunur, ayar veriye taşınır.

### 5.5 Konum seçici (TPS)

Her rolün kısa bir sorgusu var. 8–16 aday nokta üretilir, filtrelenir, puanlanır:

- **Muhafız:** korunan ile en büyük tehdit arasında, korunanın 1,5–3 kare önü; birden çok muhafız slot açısıyla yayılır
  (GSB "frigate bunching" dersi). Korunanı vuran ya da hedefleyen düşman koruma yarıçapındaysa `ATTACK`, sonra slota
  dönüş (FreeSpace 2 Open).
- **Onarımcı:** hastanın tehdide göre arkası, `0,7 × range`, düşman ateş konisi dışında.
- **Kaçışçı (KITE):** `near…range` bandında, duvardan uzak, dostlardan açık.
- **Hücumcu / kanat:** mevcut yaklaşma ve kanat (`FLANK`) mantığı aday puanına dönüşür.

### 5.6 Hareket (30 Hz)

- Context steering, 16 yön: ilgi = hedef nokta; tehlike = dostlar (ayrılma), duvarlar, düşman ateş konisi.
- Ayrılma **hız** düzeyinde yapılır; `settle` yalnız iç içe geçmeyi önleyen son güvenlik olarak kalır. Bugünkü
  "yönelme iter, `settle` geri iter" çatışması biter.
- Varışta yavaşlama (arrive) ve hız yumuşatma.

### 5.7 Burun ve sunum

- **Simde:** burun = hedef yönü ile gidiş yönünün ağırlıklı karışımı, ölü bantlı (Endless Sky). "Nişan modu"
  histerezisli: `range` içinde girer, `range + 1,5` dışında çıkar. Yön değişiminde dönüş sönümlenir.
- **İstemcide:** yaw ve konuma kritik sönümlü yay; kare hızından bağımsız (`EN-16`). Bu kısım determinizmi etkilemez.
- **İyileştirme yazısı** gerçekten eklenen miktarı gösterir; dolu cana "+19" yazılmaz.

### 5.8 AI debug ekranı (önce bu)

Meydan simülatöründe (`meydanSim.ts` / Combat2D lab) açılıp kapanan katman:

- Hedef çizgileri: kırmızı saldırı, yeşil iyileştirme, mavi koruma.
- Her geminin üstünde niyet etiketi (`HEAL→#7`, `GUARD→#3`, `BACK_OFF`).
- Seçili gemi için puan dökümü (hangi eylem kaç puan, neden).
- Zaman çizelgesinde geri sarma (sim deterministik). Karar olayları yalnız debug modunda yazılır.

### 5.9 Kapı testleri (§1 ölçümleri → hedef)

Öneri hedeflerdir; ilk izlemeden sonra owner ile kesinleşir.

| Ölçü | Bugün | Hedef |
|---|---|---|
| ≥2 onarımcı ve ≥2 yaralı dostken hepsinin aynı hastada olduğu süre | %91,3 | ≤ %25 |
| Onarımcı hedef değişimi | 40,7 / dk | ≤ 6 / dk |
| Boşa giden gösterilen iyileştirme | %15,1 | ≤ %3 |
| Yaralı dost varken boşta/dolu gemide bekleyen onarımcı | ölçülecek | ≤ %5 |
| Muhafız ↔ korunan boşluk | 0,12 kare | 1,5–3 kare slot |
| Koruma yarıçapındaki düşmana ateş eden Muhafız süresi | ölçülecek | ≥ %80 |
| Burun dönüş yönü değişimi | 21–79 / dk | ≤ 8 / dk |
| Gemi başına hedef değişimi (ölüm hariç) | 21,4 / dk | ≤ 6 / dk |

Mevcut kapılar aynen sürer: D1–D5 (`siege2d-fleet-mind.test.ts`), owner savaş hissi (`siege2d-field-feel.test.ts`),
determinizm, ayna simetrisi, `< 300 ms` CPU, RPS ve parça kapıları.

### 5.10 Denge etkisi

Akıllı onarımcı ve eskort, aynı statlarla daha güçlüdür. Onarım yorgunluğu, Muhafız hasarı ve KM 2/3 turnuvası yeniden
ölçülür. Uzun turnuva testleri yalnız owner açıkça izin verince koşulur (CLAUDE.md §5).

## 6. Yol haritası (her faz kendi kapısıyla, TDD)

| Faz | İş | Neden bu sırada |
|---|---|---|
| F0 | AI debug ekranı + §5.9 ölçüleri test olarak (önce kırmızı) | Görmeden düzeltme yok; ilerleme sayıyla görünür |
| F1 | Ortak tahta + burun histerezisi + iyileştirme yazısı | Ekranda en çok göze batan titremeyi düşük riskle keser |
| F2 | Komutan: onarım dağıtımı, eskort dağıtımı, gelen hasar defteri | Balık sürüsü ve köpek eskort burada biter |
| F3 | Gemi aklı: utility + bağlılık (`choose` / `ROLE_GOAL` if-zincirlerinin yerine) | Tüm rollerde fikir değiştirip durma biter |
| F4 | Konum seçici + context steering (`settle` çatışması biter) | Akış ve pürüzsüz hareket |
| F5 | Denge (izinle uzun test) + owner playtest | Akıllı gemiyle statlar yeniden oturur |

El kitabı: `DI-09` (jeton/kapasite), `EN-16` (kare hızından bağımsız yumuşatma), `EN-20` (davranış verisi),
`GF-15` (okunabilirlik önce), `PT-04` (tek sayıyı ölçerek iyileştir), `PT-05` (kare kare inceleme). `DI-09` ve
`EN-16` Basis: Elaboration; Astera'da işe yaradığı F0 kapısı ve playtest ile gösterilecek.

## 7. Owner kararı (2026-12-16)

Muhafız korumaya en uygun dostu otomatik korur. Owner ayrıca kapsamı genişletti: yalnız onarımcı ve eskort değil, her
gemi kendi işinde en iyi ve filo bir takım. Uygulama planı: `docs/savas-zekasi-plani-2026-12-16.md`.

## Kaynaklar

- Halo 3 Objectives — Damián Isla, GDC 2008 slaytları: https://web.cs.wpi.edu/~rich/courses/imgd4000-d09/lectures/halo3.pdf
- IAUS — Dave Mark: https://gameai.com/iaus.php · Project Borealis IAUS (inertia bonus): https://github.com/ProjectBorealis/IAUS/wiki
- Dual-Utility Reasoning — Kevin Dill, Game AI Pro 2 bölüm 3: https://www.oreilly.com/library/view/game-ai-pro/9781482254792/K23980_C003.xhtml
- Tactical Position Selection — Matthew Jack, Game AI Pro (bölümler ücretsiz): https://www.gameaipro.com/
- Context Steering — Andrew Fray, Game AI Pro 2 bölüm 18: https://www.oreilly.com/library/view/game-ai-pro/9781482254792/K23980_C018.xhtml ·
  https://gamedev.net/tutorials/programming/artificial-intelligence/smarter-steering-using-context-for-direction-r3149
- ORCA / RVO2: https://gamma.cs.unc.edu/ORCA/ · https://github.com/snape/RVO2
- Spring-It-On — Daniel Holden: https://theorangeduck.com/page/spring-roll-call
- Zero-K: https://github.com/ZeroK-RTS/Zero-K (`LuaRules/Gadgets/unit_overkill_prevention.lua`)
- FreeSpace 2 Open: https://github.com/scp-fs2open/fs2open.github.com (`code/ai/aicode.cpp`)
- Endless Sky: https://github.com/endless-sky/endless-sky (`source/AI.cpp`)
- 0 A.D.: https://github.com/0ad/0ad (`simulation/components/UnitAI.js`)
- Starsector API (topluluk kopyası): https://starsectorcommunityapidocs.github.io/CommunityApiDocs/ (`ShipwideAIFlags`, `CombatAssignmentType`)
- Starsector geliştirici blogu, "Thoughts on AI, collision avoidance" (2011): https://fractalsoftworks.com/tag/collisions/
  (sayfa otomatik erişime kapalı; içerik arama özetinden)
- GSB eskort — Cliffski (2015): https://www.positech.co.uk/cliffsblog/2015/05/05/musing-on-space-battle-tactics-and-improving-the-escort-order/
- Supreme Commander 2 sinir ağı — Michael Robbins, GDC: https://gdcvault.com/play/1015405/Off-the-Beaten-Path-Non
- Unreal Visual Logger: https://dev.epicgames.com/documentation/en-us/unreal-engine/visual-logger-in-unreal-engine
- Doğrulanamayan: DOOM (2016) saldırı jetonu iddiası birincil kaynakta bulunamadı; desen el kitabındaki `DI-09` ile anılır.
