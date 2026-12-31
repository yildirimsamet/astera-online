# Savaş okunabilirliği ve premium görünüm planı (2026-12-17)

Bu belge plan ve defterdir. Her adımda önce §9 Defter okunur; bulgu ve karar çıktığı an oraya yazılır.

## 0. İstek ve owner kararları (kısaltılmadan)

**Owner isteği (2026-12-17):**

> "blindspace-astera-v2 worktree'sini inceleyeceksin. Güncelleme yapmayacaksın, rapor ve net somut öneriler sunacaksın.
> Savaş'ı görsel ve kodsal olarak tasarımı, effectleri incelemeni istiyorum. Görünümü nasıl çok daha premium kaliteli
> yapabiliriz. Effectleri nasıl daha anlaşılır yapabiliriz. Örn: Alan vuran skiller, seken mermiler, kalkan tarafından
> soğurulan hasarlar, azalan canlar, kritik hitler, arkadaşına heal verme... gibi bir sürü mekanigin -> oyuncu gözünden hem
> güzel gözükmesi hemde **insan tarafından anlaşılır** olmasını istiyorum. Yani savaş'ı izlerken ne oluyor **anlamak, idrak
> etmek** istiyorum. Gemilerin mekaniklerinin oyuncuya, oyuncunun anlayacagı şekilde göstermek istiyorum. Amacım oyunu
> effect'e boğmak değil. Effectleri, yazıları, çizimleri, animasyonları vs.. akıllıca, best practice'lere uygun, sektör
> standartlarında kullanmak istiyorum. Yani oyunu oynayan bir oyuncu şöyle demeli UI -> "premium ve kaliteli" UX -> "evet ne
> oluyor, ne bitiyor her şeyi gayet anlayabiliyorum""

> "El kitabındaki bilgilerin de -> bize yani oyunumuza uygun mu doğru mu bu konuyu da incele. Ayrıca şunuda unutma ->
> oyuncular ortalama bir uzaklıktan izliyor. Ekranı maximum zoom-in yapmıyor."

**Owner kararları (2026-12-17):**

1. Takım için ikinci kanal: "Ekleyebiliriz, buna sen karar ver."
2. Hasar sayıları: ""an"'larda çıksın."
3. Onarım ipi: "görünüm olarak kısa akışa çevirebiliriz (mekanigin kendine dokunmadan)."
4. Titanyum gövde ve düşük doygunluk: "Olabilir, yapalım ama begenmezsem geri alırız."
5. Zemin ışık flaşı: "Olur."
6. Kamera: "Bence tam tepede kalsın. Bu tarz oyunlarda savaşların en okunabilir açısının dik açı oldugunu düşünüyorum.
   Ama yapacagımız güncellemeler ile -> 70–75° çok daha iyi olur dersen, deneyelim derim."
7. "lng=tr parametresini boşver, biz işimize bakalım."

## 1. Durum (inceleme 2026-12-17)

**Kanıt:**
- Kayıt ortamı: `?v2base=1&practice=km5`, 350×812, DPR 2.
- İki savaş, yaklaşık 47 sn kare dizisi; kod okuması.
- Araştırma kaynakları §8'de.

### 1.1 İzleme uzaklığı (ölçüldü)

Kavga `fieldFrame` ile açılır (`battleView.ts`). Bu, iki filonun kutusunu ekrana sığdıran en yakın zoom'dur; sınırları 6,7 ve 21,9 px/karo arasıdır (`FRAME_NEAREST` 16 karo).

- **km5 filosu, ölçüldü:** Açılış ≈12 px/karo.
  - Kare `b00` (DPR 2): zemin hücresi 95 cihaz px = 4 karo, yani ≈48 CSS px.
  - Sürü gövdesi ≈15 CSS px.
- **Büyük filo:** ≈11,5 px/karo (`shipLook.ts`, `MARK_TILES` yorumu). Filo enine yayılırsa alt sınıra (6,7) iner.
- Oyuncu en yakın zoom'a (31,8 px/karo) inmiyor (owner).

**Tasarım ölçüsü:** Her öğe 12 px/karo'da okunur, 8 px/karo'da bozulmaz, yakınlaşınca (20 px/karo) premium görünür. Üç uç da her pakette çekilir.

| Öğe | Dünyada | 12 px/karo | 20 px/karo |
|---|---|---|---|
| Gemi gövdesi | 1,45–2,3 karo | 17–28 px | 29–46 px |
| Takım işareti (`MARK_TILES`) | 0,6 karo | 7 px | 12 px |
| Can barı (`SHIP_BAR`) | 1,5 × 0,22 karo | 18 × 2,6 px | 30 × 4,4 px |
| Onarım "+N" harfi (`HealNumbers.tsx:46`) | 0,49 karo yüksekliğinde sprite | ≈3 px | ≈5 px |
| Zırh sektirme kıvılcımı (`deflectOf`) | 0,55 karo, 0,24 sn | 7 px | 11 px |
| Gövde itmesi (`knockOf`) | 0,12 karo | 1,4 px | 2,4 px |

### 1.2 Bulgular

| # | Bulgu | Kanıt |
|---|---|---|
| B1 | Ekranın en parlak ve en uzun öğesi onarım bağları; tehditlerden baskın (GF-15). Bağlar düz yeşil çizgi, lazer atışı gibi okunuyor, iki tarafta da aynı renk. Tamirci 0,9 sn'de bir onarıyor ve bağ 1 sn tutuluyor; bu yüzden bağ hiç sönmüyor. | `siegeFx.ts:882-892` `tetherMotes`, `SiegeLayer.tsx:218` |
| B2 | Kalkan tuttuğunda da gövdede turuncu isabet patlaması çıkıyor. Motor aynı atış için hem `SHOT` hem `BLOCK` gönderiyor; istemci ikisini de çiziyor. | `field.ts:679-680`, `siegeFx.ts:180` `hit`, `:376` `guardOf` |
| B3 | Zırh sektirmesi tam bir isabet gibi görünüyor: gövde patlaması + 7 px'lik kıvılcım. Normal isabetten daha küçük okunuyor. | `siegeFx.ts:444` |
| B4 | Süreli durumlar görünmüyor: zırh yırtığı 5,5 sn sürüyor ama yalnız 0,7 sn çiziliyor; Girdap kuyusu (2,5 sn) hiç çizilmiyor; Öfke kapsülünün gemide izi yok; alaya çekilen atış sıradan bir atış gibi görünüyor. | `siegeFx.ts:461`, `battleView.ts:143` |
| B5 | Takım ayrımı tek kanallı: 7 px'lik bir renk noktası. Kırmızı aynı anda üç anlam taşıyor: düşman işareti, düşman ateşi ve iki tarafta da aynı boyanan gövdeler (Avcı, Suikastçı, Mızrakçı kırmızı; Bombacı turuncu). | `shipLook.ts` `TEAM_MARK`, `HULL_COLOR`, `hullTint` |
| B6 | Hasar sayısı yok. Onarım sayısı ≈3–5 px; okunmuyor. | `HealNumbers.tsx` |
| B7 | Alan hasarı ve biçme kurbanlarında yalnız 0,15 sn beyaz flaş var; kurbanlar vuruşun kaynağına bağlanmıyor. Bulwark'ın tek vuruşla üç hedefe vurduğu okunmuyor. | `Hulls.tsx:240`, `field.ts` cleave |
| B8 | Suikastçının ilk darbesi (×1,75) normal darbeyle aynı görünüyor. Kritik vuruşa en yakın mekanik bu. | `field.ts` `release`, `units.ts:206` |
| B9 | Zemin ışık flaşı ortalama uzaklıkta yumuşak, yuvarlak bir leke gibi okunuyor. | `battleLight.ts`, kare `crop-b05` |
| B10 | Beyaz gövdeler ekranın sürekli en parlak nesnesi; isabetler ve tehditler değer olarak geride kalıyor. Savaş zemini üssünkiyle aynı resim (owner'ın işaretli levhaları, `slab-1`; owner 2026-12-08: "savaş pisti"). Dikişler 4 karoda bir, ekranda ≈48 px: gemilerin 2–3 katı, aynı görsel ölçek bandında. Şerit, köşe oku ve menfezler de bilgi taşımadan aynı bantta. | `ground/apron.webp` = `build.webp`, `tools/v2-ground.py:21` |

**İyi olanlar, korunur:**
- Bombacı halkası ve Nişancı/Mızrakçı kilidi (telgraflar).
- Ölüm patlaması, kalkan kırılması, EMP arkı.
- Yaralı gemide duman ve kıvılcım.
- Barların yalnız isabetten sonra görünmesi (B2 kararı).
- Bizim ateşimiz soğuk, düşmanınki sıcak renk disiplini.

## 2. Hedef ve başarı ölçütleri

**Oyuncu ölçütü (kör test, owner yürütür):**
- 3 kişi; işe hiç dokunmamış olmalılar.
- Her kişi 5 sn'lik savaş klibini izler ve 5 soruyu cevaplar:
  1. Kim kazanıyor?
  2. Kalkan ne yaptı?
  3. Kim kimi iyileştiriyor?
  4. Bomba nereye düşecek?
  5. Hangi gemi zırhı delemiyor?
- F0'da taban ölçülür, F7'de tekrarlanır.
- Hedef: ≥%80 doğru. Bu bir varsayım; tabana göre ayarlanır.

**Teknik ölçütler:** Her paketin testleri (§3).

**Görsel ölçüt:**
- 350×812, DPR 2; savaşın en kalabalık anı; 12 ve 20 px/karo.
- Her yeni efekt fx-lab'de 2–3 adayla karşılaştırılır.

**Performans:**
- S22'de en kalabalık anda ≥50 fps (mevcut çıta).
- Çizim çağrısı artışı en fazla +6.

## 3. İş paketleri

Ortak kurallar:
- Kurallar (`packages/rules`) değişmez. Hepsi sunum katmanı (`apps/web`).
- Gereken veri motorda zaten var: `HIT.amount`, `DEFLECT.absorbed`, `BLOCK`, `FieldShip.struck`/`shredTicks`/`drawnOff`, `FieldState.wells`, `SiegeUnit.struck`.

### R1. Bir atış, bir sonuç: üç isabet ailesi (P1)

**Ne:** Her atışın ekranda tek bir sonucu olur.

| Aile | Şekil | Renk | Ses |
|---|---|---|---|
| Gövdeye işledi | Sıcak patlama + gövdeden kıymık (bugünkü) | Turuncu, beyaz | Bugünkü `hitMetal` |
| Kalkan tuttu | Gövde patlaması yok. Vuruş bariyer yüzeyinde; altıgen dalga oradan yayılır | Soğuk mavi | Yeni `block` |
| Zırh sektirdi | Patlama işlenen pay kadar küçülür (en az %35); açıyla seken ≥1,6 karo iz, 0,22 sn | Beyaz-gri | Yeni `ping` |

**Neden:** DI-02 (neden kaybettiğini anlamak), GF-15, UI-01. Sektör: Starsector'ın katmanlı isabet dili (`savas-kalbi-plani` §10.2), World of Tanks'in seken ve delemeyen atış işaretleri, StarCraft II'nin kalkan alanı, GSB2'deki zırh parlaması şikâyeti.

**Nasıl:**
1. **Meydan.** İsabet çizimi atış anından iniş anına taşınır.
   - `strikeMotes` ikiye ayrılır: `launchOf` (namlu ve uçuş) ve `impactOf` (isabet).
   - `SHOT`, `LANCE` ve `SHELL` yalnız `launchOf` çizer.
   - İniş anındaki `HIT` olayı (bugün `battleView.ts:143`'te atlanıyor) `impactOf`'u tetikler.
   - Boy `amount / maxHp` oranından 3 kademeye ayrılır: hafif, orta, ağır.
2. **Sektirme.** Aynı tick'te aynı `by`/`to` için `DEFLECT` varsa aile "sektirdi" olur. Oran: `dealt / (dealt + absorbed)`.
3. **Blok.** `BLOCK`'lu atışın inişinde `HIT` gelmez; gövde patlaması çizilmez. Bariyer vuruşunu bugünkü `guardOf` çizer; vuruş noktası bariyer yüzeyindedir.
4. **Kuşatma.** `SiegeWatcher` aynı karede bir gemi için hem bariyer düşüşü (`GUARD`) hem de o gemiye bir atış görürse, atışın gövde kıvılcımı çizilmez. Önce doğrulanacak: kuşatmada silah hasarı atışla aynı tick'te mi düşüyor (`defenses.ts`) (§9). Kuşatmada sektirme bu planda yok (§4).
5. **Ses.**
   - `GUARD` → `block`. Adaylar: Kenney `forcefield-000…004`.
   - `DEFLECT` → `ping`. Adaylar: Kenney `impactmetal-000…004`, space-combat-kit `collision-metallic`.
   - 3'er aday dinlenir; her ses ≤1,5 sn (`tools/v2-battle-audio.mjs`).

**Test (önce):**
- `v2base-battle-view.test.ts`: `HIT` iniş anında an üretir; `BLOCK`'lu atış isabet üretmez.
- `v2base-siege-fx.test.ts`: bloklanan atışta `HULL` yok; sektirmede `STREAK` ≥1,6 karo ve `HULL` boyu oranlı; isabet boyu 3 kademe.
- `v2base-battle-sound.test.ts`: yeni sesler ≤1,5 sn.

**Görsel:** fx-lab `show=impact` (üç aile yan yana, 3'er aday) ve 350 px savaş kareleri. **VFX briefi:** her aile için ayrı.

### R2. Onarım: kalıcı bağ yerine kısa akış (P1, owner kararı 3)

**Ne:**
- Her onarım anında 0,35 sn'lik bir akış: Tamircinin burnundan hedefe 2–3 küçük yeşil paket.
- Akış hafif kavisli; iz ≤1,5 px; %35 opak.
- Kalıcı bağ yok.
- Odak alıcıda: bar yeşil uçla dolar (R3), "+" işaretleri yükselir (bugünkü), sayı R4'teki kuralla çıkar.

**Neden:** GF-15. Onarım geri bildirim katmanındadır, tehditlerin önüne geçmemeli.

**Nasıl:**
- `TETHER_S`/`tetherMotes` kalkar.
- Akışın parlaklığı `mendFatigue(t)` ile çarpılır. Kural aynı kalır; onarımın yorulduğu yalnız görünür olur.

**Test:** Son 0,35 sn'de `HEAL` yoksa ekranda onarım çizgisi yok; akış süresi ve paket sayısı; yorgunlukla opaklık düşer.

**Görsel:** fx-lab `show=mend`, 3 aday: paket, kesik yay, ok uçları.

**Belge:** `savas-review-2026-12-15.md` C8 "yerini R2 aldı" diye işaretlenir.

### R3. Can barı (P1)

**Ne:**
- **Beyaz kayıp parçası.** Ön bar gerçek değere anında iner. Arkadaki beyaz parça 0,4 sn bekler, sonra saniyede ~1,2 bar boyu erir (UI-02).
- **Onarım.** Dolum ucu 0,3 sn yeşil-parlak.
- **Bariyer barı.** Griden soğuk maviye geçer. Kırıkken 3,8 sn'lik geri dönüşünü kesik çizgiyle dolarak gösterir.

**Değişmeyenler:**
- Bar yalnız isabetten sonra 2,5 sn ya da %35 can altında görünür.
- Bar rengi takım rengidir. Can durumuna göre renk değişmez: UI-02'nin bu adımı takım rengiyle çatışıyor.

**Nasıl:**
- `shipLook.ts`'e saf bir `barChunk()` fonksiyonu.
- `SiegeLayer.tsx` `barAt` içine üçüncü bir sprite.
- `UnitSprite`'a bariyerin kalan kırık süresi eklenir (meydanda `FieldShip.down`).

**Test:** `v2base-ship-look.test.ts` (parça matematiği, geri sayım, görünme kuralı aynı).

### R4. "An" sayıları ve okunur onarım sayısı (P2, owner kararı 2)

**Anlar (yalnız meydanda):**
- Mızrakçı'nın delişi: vurduğu gemilerin toplamı; sayı her geçişte büyür.
- Bombacı patlaması: toplam.
- Suikastçının ilk darbesi: "!" ile.
- Ölüm şarapneli: toplam.
- Plazma kapsülü: her darbe.

Hepsi `HIT` olaylarının `by` başına 0,6 sn'lik toplamıdır; darbenin odak noktasında tek bir sayı çıkar.

**Onarım sayısı:** Hedef başına 1 sn'lik toplam; maksimum canın ≥%5'iyse çıkar.

**Boyut ve hareket:**
- Ekran pikselinde sabit (`sizeAttenuation: false`); zoomdan bağımsız.
- Rakam yüksekliği ≥10 CSS px; koyu kontur.
- Doğuşta 0,08 sn'de 1,25'ten 1'e iner, yükselir, söner (UI-03).
- Ağır an 1,3× büyük çıkar. Ağır an: hedefin ≥%25'i ya da ilk darbe.

**Renk:**
- Hasar beyaz; ağır an açık sarı-beyaz; onarım yeşil "+".
- Turuncu kullanılmaz: düşman ateşi ve bomba rengi.

**Üst sınır:** Ekranda en fazla 4 hasar ve 3 onarım sayısı. Taşınca en küçük, sonra en eski düşer.

**İlk darbe tespiti:** `FieldShip.struck` bayrağının false'tan true'ya dönmesi. Kesin; tahmin yok. R8'in yırtığı kuşatmada da `SiegeUnit.struck` ile çalışır.

**Nasıl:** `floatNumbers.ts` toplama, an süzgeci ve üst sınırla genişler. `HealNumbers.tsx`, tek havuzlu `BattleNumbers.tsx` olur.

**Test:** `v2base-float-numbers.test.ts`.

### R5. Süreli durumlar (P1)

- **Zırh yırtığı:** Süresi boyunca gövdede turuncu-kızgın çatlak dikişleri (`CRACK` adayları; hale değil). Süre biter bitmez söner.
- **Girdap kuyusu:** `FieldState.wells`'ten çizilen zemin girdabı.
  - Yarıçap 3 karo, süre 2,5 sn; koyu mor, yavaş döner, son 0,3 sn'de söner.
  - Adaylar: `TWIRL`, `VORTEX` (`t-vortex-1`), `twirl01`.
- **Öfke kapsülü:** Alandaki saldıran gemilerin egzozu kırmızı-mor (`exhaust.ts`).
- **Alay:** Bir atış tanka çekildiğinde (`drawnOff`), asıl hedefin kilidi 0,25 sn içinde tanka kayar.
- **Öncelik kuralı:** Bir gemide aynı anda en fazla bir durum işareti; öncelik susturma > yırtık > öfke. Can dumanı ve kıvılcımı ayrı kalır.

**Test:** Yırtık süresince `statusMotes`; kuyu durumdan çizilir; öncelik.

### R6. Alan hasarı ve biçme kurbanları (P1, R1 ile birlikte)

- R1'den sonra her kurban kendi `HIT`'iyle küçük bir isabet alır.
- Bulwark'ın biçmesi: Aynı tick'te aynı `by`'dan ana hedef ve ek hedefler varsa, 0,15 sn'lik bir süpürme yayı çizilir (`SLASH` ve `CRESCENT` adayları).

**Test:** Ek hedeflerin her biri isabet alır; yay yalnız birden fazla hedefte çizilir.

### R7. Takım: ikinci kanal (P1, owner kararı 1: karar bende)

**Karar:** Takım işareti şekil de taşıyacak. Bizimkiler bugünkü yuvarlak nokta; düşman eşit alanlı bir elmas (◆). Yeni öğe eklenmiyor, aynı öğe renk + şekil taşıyor (UI-01).

**A (zemin işareti) seçilmedi:** Tam tepeden bakan kamerada gövde işaretin üstünü örter. Görünen dış kısmı da seçim halkasıyla (`ChosenRing`) ve alay halkasıyla karışır.

**B (düşmana kontur) yedekte:** Kör testte "hangisi benim" sorusu %80'in altında kalırsa düşman konturu koyu kızıla kayar. Bizim konturumuz bugünkü gibi kalır.

**Nasıl:** `Hulls.tsx` işaret materyali, takıma göre şekil çizer; `MARK_TILES` aynı kalır.

**Test:** Şekil takımdan seçilir; alan eşit.

**Belge:** M4 kararı `savas-kalbi-plani-2026-12-08.md`'de güncellenir.

### R8. Kritik dili: Suikastçının ilk darbesi (P2)

**Ne:**
- Gizlenmeden çıkışta 0,2 sn'lik dikey bir yırtık (`SLASH` adayı).
- Darbe kesiği 1,5×; isabet ağır kademede.
- "!" sayısı (R4).
- Keskin bir ses. Adaylar: Vefects `slash-circle` electric, dark, generic.

**Hit stop yok:** Yüz gemilik savaşta bütün ekranı dondurmak yanlış. GF-05 yalnız sunum için ve yalnız büyük anlarda uygulanır.

**Test:** Yalnız ilk darbede ağır kademe, yırtık ve "!" çıkar.

### R9. Premium görünüm (P1; tasarım işi, TDD dışı; owner kararları 4 ve 5)

- **Beyaz gövdeler (SWARM, GUARDIAN) titanyum:** Örnek rengi ×0,8; `shipLook.ts`'te tek bir sabit. Geri almak tek satır.
- **Gövde doygunluğu:** Yalnız savaşta −%25. Zemindeki `BATTLE_GRADE` gibi bir savaş tonu; hangar ve kartlar değişmez. Yer: `Hulls.tsx:189` `onBeforeCompile`.
- **Zemin ışık flaşı kısalır:**
  - LOSS: 0,34 → 0,18 sn.
  - FALL: 0,45 / 0,6 → 0,25 / 0,35 sn.
  - Ötekiler aynı oranda; erişim aynı.
  - Yer: `battleLight.ts`; `v2base-battle-light.test.ts` sayıları güncellenir.
- **Zemin:** Owner'ın yeni savaş zemini (§7) gelene kadar `BATTLE_GRADE.value` 0,62'den ~0,5'e indirilip denenir. Karar karelerle verilir.
- **Kamera:** Tam tepeden kalır. F3'ten sonra gövdeler hâlâ düz görünürse 72°'lik tek bir A/B denemesi önerilir; owner onaylamadan uygulanmaz.

**Belge:** D2 `savas-review-2026-12-15.md`'de; gövde tonu, 12-08 gövde rengi kararının yanına not.

### R10. Efekt bütçesi (P3)

`SiegeFx.tsx` havuzu 1024 mote tutuyor ve taşınca öncelik gözetmeden en eskiyi atıyor.

**Önce ölç:** En kalabalık anda tavan aşılıyor mu? Dev sayacıyla bakılır.

**Aşılıyorsa öncelik:** ölüm > blok/kırılma > ağır isabet > kapsül > hafif isabet > ortam.

## 4. Yapılmayacaklar (bu planda)

| Yapılmayacak | Neden |
|---|---|
| Kural, hasar, zırh, kalkan, onarım değeri değişikliği | Owner: mekaniğe dokunma. `packages/rules` ve golden testler aynı kalır. |
| Kritik vuruş ya da seken mermi mekaniği eklemek | Sunum yeter: ilk darbe ve sektirme zaten var. |
| Her vuruşa hasar sayısı | Owner kararı 2; GF-15. 12 px/karo'da okunur bir sayı gemiden geniş olur. |
| Kuşatmada hasar sayıları ve sektirme ailesi | Kuşatma motoru darbe başına olay üretmiyor; kare farkından tahmin yanlış sayı gösterebilir. Meydan oyun testinden sonra ayrıca ele alınır. **2026-12-29 owner kararıyla yapıldı:** kuşatma motoru artık olay üretiyor, sayılar tahmin değil (docs/kusatma-atis-plani-2026-12-29.md). |
| Kamera eğimi | Owner: tam tepeden kalsın (R9 son madde). |
| Kameranın kendiliğinden hareketi | Owner kararı (2026-12-09, 12-15). El kitabındaki GF-13 burada uygulanmaz. |
| Can durumuna göre bar rengi | Bar rengi takımı taşıyor. |
| Yeni hit stop ya da ekran sarsıntısı | Yalnız bugünkü büyük anlar kalır (C6). |
| Yumuşak hale ya da parlama | Owner yasağı (2026-11-18). Her efekt VFX briefi ve 2–3 aday ile gelir. |
| `lng=tr`, müzik | Owner. |
| Filo zekâsı (`savas-zekasi-plani-2026-12-16.md`) dosyaları | Ayrı iş, çakışmasın. |
| Kart ve ikon görselleri | Gövde tonu yalnız savaşta uygulanır. |

## 5. Sıra ve kapılar

| Faz | İş | Kapı |
|---|---|---|
| F0 | Kare betiği (iki zoom), kör test klipleri ve soruları, S22 fps tabanı | Taban kaydı §9'da |
| F1 | R1 + R6 | Testler yeşil. Karelerde bloklu atışta gövde patlaması yok. Sektirme 12 px/karo'da görünüyor. |
| F2 | R2 + R3 | En kalabalık anda onarım öğesi tehditlerden sönük. Kayıp parçası 12 px/karo'da görünüyor. |
| F3 | R7 + R9 | Owner kare incelemesi (işaret, titanyum, ton, flaş, zemin). Beğenmezse geri alınır. |
| F4 | R4 + R8 | Ekranda ≤4+3 sayı; rakam her zoomda ≥10 px. |
| F5 | R5 | Süreli durumlar süreleri boyunca görünüyor. |
| F6 | R10 + ses son geçişi + tam kapı | `pnpm verify` (uzun testler hariç) ve S22 fps. |
| F7 | Owner oyun testi ve tekrar kör test | §2'deki hedefler. |

## 6. Çalışma kuralları

- **TDD:** Önce test, FAIL, kod, PASS (CLAUDE.md §3). Tasarım sabitleri istisna.
- **Her efekt için:**
  - 3 satırlık VFX briefi.
  - fx-lab'de 2–3 adaylı karşılaştırma.
  - Önce kütüphane (`game-assets`; `usage.json` + `CREDITS.md`).
- **Ses:** En fazla 1,5 sn.
- **Doğrulama:** Her fazda ilgili testler ve 350 px kareler (12 ve 20 px/karo). Tam test paketi yalnız F6'da.
- **Commit:** master'da; yalnız adlandırılmış yollar; başkasının hunk'ına dokunulmaz.
- **Belgeler:** Kararı yöneten belgeler değişiklikle birlikte güncellenir (R2, R7, R9).

## 7. Owner'dan beklenenler

1. **Savaş zemini resmi.** Şimdilik meydan, üssün `slab-1` resmini kullanıyor.
   - **Önceki karar değişir:** Owner 2026-12-08'de işaretli levhaları savaş pisti yaptı (commit 325de03f, `tools/v2-ground.py:21`).
   - Öneri: pist kimliği kalsın ama sakin olsun. Büyük plakalar kalır; şerit, köşe oku ve menfez kalkar.
   - Kazanç: gemiler, isabetler ve telgraflar zeminden ayrışır. Bedel: pistin "iniş alanı" süsü azalır.
   - Dosya: `assets/source/ground/deck-1.png`. Boruya ben bağlarım (`tools/v2-ground.py`, `apron`).
   - Kare, 2048 px, kendi kendine döşenen: araç bu zemin için kenar karıştırmıyor (`GROUNDS` bayrağı `False`).
   - 24 × 24 karo alanı kaplar.
   - Büyük plakalar: 3×3 (8 karo) ya da 2×2 (12 karo); ince koyu derz; plakalar arası ton farkı çok az.
   - Boya çizgisi, köşe oku, menfez yok. Bilgi taşımayan süs olmaz; gerekirse çok soluk olabilir.
   - Koyu, soğuk gri-mavi metal. Ortalama parlaklık %18–22 (yaklaşık `#2b3038`–`#353b44`). Savaş tonundan sonra ekranda ~%12 olur.
   - İnce, sık desen yok: telefonda titrer. 2026-12-08'de çakıllı zemin bu yüzden çamur gibi okunup titremişti (commit 325de03f). Aşınma büyük ölçekli ve düşük kontrastlı.
   - 2–3 varyant gelirse 350 px'te yan yana karşılaştırırım.
2. **Kör test için 3 kişi.** F0 ve F7'de, kişi başı ~5 dk. Klipleri ve soruları ben hazırlarım.
3. **S22 USB'de bağlı.** F0 ve F6'da fps ölçümü için.
4. **F3 ve F4 sonunda kare incelemesi.** Beğen ya da geri al.
5. **İsteğe bağlı: ses.** Kütüphane yetmezse kaynak öneririm; şu an gerekmiyor.

## 8. El kitabı ilkeleri ve kaynaklar

**İlkeler:**
- Doğrudan uygulananlar: GF-15, UI-01, UI-15, DI-02, AC-03.
- Kısmen uygulananlar:
  - UI-02: kayıp parçası evet; can durumuna göre renk hayır.
  - UI-03: yalnız anlarda; "kritik turuncu" kullanılmaz.
  - GF-01/GF-03: olayın önemine göre ölçeklenir.
  - GF-05: yalnız sunum için, yalnız büyük anlarda.
- Uygulanmayan: GF-13 (owner kararı).
- "Elaboration" ilkeler kanıt sayılmaz. "İşe yarar" demek kör test ister.

**Kaynaklar:**
- Riot, "Clarity in League": https://www.leagueoflegends.com/en-us/news/dev/clarity-in-league/
- LoL VFX rehberi özeti: https://www.vfxapprentice.com/blog/10-league-of-legends-vfx-design-tips
- 80.lv, VFX Staples: https://80.lv/articles/vfx-staples-shape-color-and-motion/
- GSB2 temel mekanikleri: https://positech.co.uk/cliffsblog/2015/01/20/finally-realized-i-need-to-explain-the-core-mechanics
- GSB2 incelemesi: https://www.pcgamesn.com/gratuitous-space-battles-2/gratuitous-space-battles-2-you-can-fill-space-with-searing-neon-death
- World of Tanks, savaş göstergeleri: https://worldoftanks.com/news/general-news/9171-damage/
- Overwatch, can katmanları: https://overwatch.fandom.com/wiki/Hit_points
- StarCraft II, Protoss kalkanları: https://news.blizzard.com/en-us/article/5963101/game-guide-protoss-shields
- Hasar sayısı pratikleri: https://gamejuice.pages.dev/articles/damage-numbers-satisfying-feedback

## 9. Defter

- **2026-12-17:** Plan yazıldı.
  - Ölçüm: km5 açılışı ≈12 px/karo (kare `b00`, zemin hücresi 95 cihaz px = 4 karo). İncelemedeki 12 px/karo doğru.
  - Düzeltme: Zemin dikişleri her karoda değil, 4 karoda bir (≈48 CSS px). İnceleme raporundaki "her karoda" ifadesi yanlıştı.
  - Meydanda var olan veriler: `FieldShip.struck`/`shredTicks`/`down`/`drawnOff`, `FieldState.wells`/`zones`. Kapsül alanları meydanda da var.
  - Zemin kararı (2026-12-08, işaretli levhalar = savaş pisti) bu planla değişiyor; owner'a soruldu.
- **2026-12-17, owner:** "Resmi istediğin gibi en iyi şekilde nasıl olacaksa öyle çizdir. Agy kullanabilirsin." 12-08 pist kararı geçersiz. "Başla ve bana sorman gereken önemli bir konu/soru çıkmazsa durma."
- **F0 (bitti, S22 hariç):**
  - Taban: eski zemin + eski efektler; km5 savaşı, 5 sn klip `out/savas-kor-test/once.mp4`, kareler `once-kareler.png`.
  - Betik `scratchpad/cap.mjs` (Vite :5174, `?v2base=1&practice=km5`).
  - `--far` (wheel ile uzaklaştırma) çalışmadı; kareler yakınla aynı. Düzeltilmeli.
  - S22 bağlı değil (`adb devices` boş): fps ölçümü owner'a kaldı.
  - Uyarı: başka oturum kural dosyalarını düzenledikçe Vite sayfayı yeniden yükleyebilir; ilk Vite açılışında kayıt savaşı başlatamadı. Kareyi her zaman gözle kontrol et.
- **Zemin (R9, bitti):**
  - agy: `--model gemini-4-neon-medium` gerekiyor; Claude modeli yerleşik `generate_image`'ı görmüyor. İstemde `run_command` ve `call_mcp_tool` yasaklanmalı, yoksa Blender MCP'ye gidiyor.
  - Üç malzeme (a fırçalı, b dövme, c yıpranmış boya), oyunda karşılaştırıldı. Seçilen c: a ölü düz, b lekeli.
  - `tools/v2-deck.py`: 3×3 levha (8 karo), levha başına döndürme ve ±%4 ton, 0,07 karo koyu derz. Kaynak `assets/source/ground/deck-1.png` (2048), malzeme `deck-metal.jpg`.
  - `tools/v2-ground.py deck` yalnız güverteyi üretir. Tam çalıştırma `wild`/`build` webp baytlarını değiştiriyor; o dosyaları geri aldım.
  - `Ground.tsx` artık `deck.webp` kullanıyor; `apron*.webp` silindi (silme stage'lenmedi).
- **Kod gerçekleri (F1 için):**
  - Bloklanan atış: `SHOT(to=kalkan)` + `BLOCK` art arda gelir; inişte `HIT` yok.
  - Normal atış: inişte `HIT(amount=dealt)`, absorbe ≥ %40 ise hemen ardından `DEFLECT(absorbed)`.
  - Mızrak, bomba, biçme ekleri, şarapnel: her kurban kendi `HIT`'ini alır. Biçme: aynı `by`'dan art arda `HIT`'ler.
  - Kapsül hasarı (plazma, blight) olay üretmez; doğrudan `hp`. R4'te plazma sayısı bu yüzden düştü.
  - Kuşatma `BLOW`/`SHOT` anlarında `flight` yok; meydanınkilerde var.
  - İsabet kademeleri (hasar / hedefin `maxHp`'si): hafif < %6, orta < %15, ağır ≥ %15. Örnekler: Sürü→Bulwark %2, Nişancı→Bulwark %9, Mızrakçı→Bulwark %18.
- **Açık doğrulamalar:**
  - Kuşatmada silah hasarı atışla aynı tick'te mi düşüyor (R1.4)?
  - `SiegeFx` havuz tavanı en kalabalık anda aşılıyor mu (R10)?
- **F1 (R1 + R6, bitti):**
  - `fieldMoments`: meydan atışları `hurtApart` taşır; iniş kendi anıdır. `HIT` → `HIT` anı (`weight` = hasar / `maxHp`), hemen ardından gelen aynı atıcı/hedef `DEFLECT` tek `DEFLECT` anına katlanır (`share` = geçen pay). `SHOT` + `BLOCK` → `blocked`. Aynı Bulwark'tan art arda `HIT`'ler: ilki `sweep` taşır.
  - `siegeFx`: `impactOf` (HULL 0,5 / 0,8 / 1,15 + 2/3/4 kıymık), `glanceOf` (pay × HULL, en az 0,35; beyaz kıvılcım; 1,8 karo yana sekme izi, 0,22 sn), bloklanan mermi bariyerde (`BULK.SHIELD × 0,62`) biter, `sweepOf` (0,14 sn iz). Eski `deflectOf` silindi. Kuşatma değişmedi.
  - Ses: `block` = Kenney forceField_002 (0,1 sn atlanır, 0,45 sn), `ping` = Kenney laserSmall_001 (0,24 sn). Spektrogramla 5'er aday arasından seçildi. `impactMetal` adayları boğuk gümbürtü (500 Hz üstü yok), ping olamaz. Bariyer sesi uçuş kadar gecikir: `playSound(…, { delay })` eklendi. Gövde isabeti sessiz, silahın sesi yeter; bina isabeti `hitMetal` kalır.
  - Görsel kontrol: fx-lab `?view=fx-lab&show=impact&speed=0.5&top&zoom=30` (`top` = neredeyse dik kamera, `zoom` = karo başına px). Beş aile ayrı okunuyor. Gerçek savaş kareleri `scratchpad/f1/`: patlamalar vurulan gemide.
  - Gözlem: savaşta en baskın çizim onarım ipleri. R2 öncelikli.
  - Önceden kırmızı test: `v2base-siege-fx` "its engines burn behind it" `JET_FLICKER_RATE` için 15,5 bekliyor; e954341d (12-15) oranı 4 yaptı. Bu planın işi değil.
  - Typecheck: tek hata diğer oturumun `src/fieldai-lab/FieldAiLab.tsx` dosyasında (`JSX` namespace).
- **F2 (R2 + R3, bitti):**
  - R2: kalıcı onarım ipi (`tetherMotes`, `TETHER_S`, `SiegeLayer` `mends`/`linksOf`) silindi. `HEAL` = 3 küçük `STREAK` paketi, 0,35 sn'de burundan gövdeye (`mendFlowOf`). Paket sayısı `pace` ile düşer: ≥0,85 → 3, ≥0,55 → 2, altı → 1 (`mendFatigue`). Aynı karede aynı onarıcının ikinci `HEAL`'ı `splash`: yalnız "+" çıkar.
  - fx-lab `show=mend` (eski `tether` yerine): STREAK / PLUS / BOLT / DASHES. Seçilen STREAK; DASHES içi boş ve silik.
  - Savaş karesi (`scratchpad/f2/`): yeşil ipler gitti, cephe belirgin biçimde temiz.
  - R3: `barGhost` (0,4 sn bekler, 1,2 bar/sn erir; onarımda sıfırlanır) ve `refillDashes` (5 kesik, %70 dolu) `shipLook.ts`'te. Bariyer barı `#6cc4ff`. Kırık bariyerin barı geri dönene kadar görünür. `UnitSprite.back` = 1 − `down` / (3,8 sn × 30).
  - Beyaz parça barın gerçek değeri kadar iner, hayalet değer `struck` haritasında tutulur; ilk isabette de görünür. Görsel: yeşil ve kırmızı barlarda beyaz kuyruk var (`scratchpad/r3b/`).
  - **Görsel olarak doğrulanmadı:** kırık bariyerin kesikli sayacı. Üç savaş kaydında kırık bir Shield'a denk gelmedi. Owner playtest'inde bakılacak.
  - Onarım ucu parlaması (bar yeşil uçla dolar) yapılmadı. Bar yalnız isabetten sonra görünüyor; onarımı paket akışı ve "+" anlatıyor.
  - Önceden kırmızı testler (bu işten değil): `v2base-ship-look` işaret boyutu (6 < 6,5), işaret ölçeği (1 ≠ 2), bar kalınlığı (0,22 > 0,24). `shipLook.ts` cfc76375 sonrası değişmedi.
  - Kayıt betiği: `scratchpad/burst.mjs` saldırı düğmesini bekler ve tıklamayı tekrar dener. `cap.mjs` bazen savaşı başlatamıyor.
- **F3 (R7 + R9, bitti; owner beğenmezse geri alınır):**
  - R7: düşmanın işareti elmas, benimki nokta. Alanları eşit: `TEAM_SHAPE.DEFENSE.reach` = √(π/2), dörtgen o oranda büyür. Shader'a örnek başına `aReach` eklendi. Savaş karesinde (`scratchpad/r7/`) kırmızı elmaslar açıkça okunuyor.
  - R9 flaş: `LOSS` 0,34 → 0,18 sn, `FALL` 0,45/0,6 → 0,25/0,35 sn.
  - R9 gövde: `BATTLE_HULL = { white: 0.8, saturation: 0.75 }`. Yalnız savaşta (`flying`) uygulanır: beyaz gövdeler (Sürü, Muhafız) ×0,8, bütün gövdelerin doygunluğu %75. Ölçüm (`scratchpad/r9/`): parlak piksellerin doygunluğu 105 → 97. **Geri alma:** iki değeri 1 yap.
  - **2026-12-31 (owner): bu gövde kararı değişti.** Savaşta gemi titanyum değil, kendi boyasını giyer (`battlePaint`, `cornerPaint`; doygunluk ×1,35), kenarlığı kendi renginde ama koyudur (`battleOutline`), takım işareti yaklaşık %40 küçük ve burundan geridedir, gölgesi kendi şeklindedir (`ShadeSheet`, `castShade`). Park hâlindeki filo ve galaksi aynı kaldı.
  - **2026-12-31 (owner): egzoz, uçuş ve ateş.** Motor hızlanınca uzar, durunca yavaş söner; dönüşte dış motor daha uzun yanar; Saldır'da motorlar önden arkaya ateşlenir (`exhaust.ts`: `Thrust`, `ignitionDelays`). Gemi hızlanırken burnunu hafif indirir, frende kaldırır (`Surge`, en çok 0,14 rad); her silah gemisini ağırlığınca geri teper (`roleMotion`). Uçan mermi sıcak başlı ve incelen kuyrukludur (`SiegeFx`). Colossus ışını dar bir bıçaktır, uyarı alanı kesik çizgi yerine tek çizgidir. Ölen geminin yeri savaş boyunca yanık kalır (`soot`, 60 sn). Canı üçte birin altına inen gemi yanar.
  - **2026-12-31 (inceleme).** Parlak efektler üst üste gelince beyaza toplanmaz, parlak olan altındakini örter (`SiegeFx.tsx` karışımı). Yanık izi siyah değil küldür (`ASH`): siyahken üstünde gemi olmayan gölge sanılıyordu. Canı yarının altına inen binanın ışıkları söner (`powerCut`). Komutan Gemisi'nin alevi hıza uyar (`commanderBurn`).
  - **2026-12-31 (owner): ışın ve kubbe.** Işının başı, ateş eden gemi ilerledikçe burnunda kalır; ucu kuralın vurduğu yerde durur (`beamRoot`, bütün gemilerin ışınları). Tarama sırasında ölen Colossus'un kalan ışınları çıkmaz. Eskort kubbesinin tek görünüşü vardır: kabuk hep hafifçe görünür, tabandaki plaka halkası kalan gücüdür ve bittikçe söner, %30'un altında titrer; vurulan plakalar yanar ve dalga kabukta yayılır; kırılınca hiçbir şey kalmaz, açılırken halka dolar (`TauntRings`). Korsan ana gemisinin gölgesi de kendi şeklindedir (`shapeOf`). Bütün savaş ekranları aynı `SiegeLayer`'ı çizer: üs, korsan, intikam, haftalık meydan okuma, antrenman, tekrar, paylaşım klibi.
  - `BATTLE_GRADE` değişmedi; yeni zeminde ölçülmüş bir sorun yok.
- **F4 (R4 + R8, bitti):**
  - `floatNumbers.ts` toplama modeline geçti: `tally(list, { key, tone, … }, now)`. Hasar atıcı başına 0,6 sn, onarım hedef başına 1 sn toplanır. En fazla 4 hasar + 3 onarım; taşınca en küçük, eşitse en eski düşer. Doğuşta 1,25 → 1 (0,08 sn).
  - `BattleNumbers.tsx` eski `HealNumbers.tsx`'in yerini aldı (silindi). Ekran pikselinde sabit boy (`sizeAttenuation: false`, ölçek = px / (P11 · H / 2)). Hasar 18 px, onarım 17 px; ağır olan ×1,2.
  - Anlar `fieldMoments`'te: `an` = `LANCE` / `BOMB` / `WRECK` (ateş eden ölü → şarapnel). `HEAL` artık `weight` taşıyor.
  - **Playtest düzeltmesi:** İlk sürümde her mızrak, bomba ve enkaz toplamı gösterildi ve hepsi ağırdı; dört büyük altın sayı ekranı boğdu (`scratchpad/r4/`). Kural değişti: sayı yalnız toplam ≥ bir geminin yarı canı (`BIG_SHARE` 0,5) ya da ilk darbe olduğunda çıkar. Ağır (altın) eşiği bütün bir gemi (`HEAVY_SHARE` 1). Sonrası (`scratchpad/r4b/`): açılış çarpışmasında en fazla 4, sonra 0–2 sayı.
  - R8: kurallar ilk darbe için olay üretmiyor (`struck` ateşte true oluyor). İstemcide `firstStrikes(seen, armed, moments)`: Suikastçının ilk `BLOW`/`SHOT`'u silahlandırır, o gemiden inen ilk `HIT`/`DEFLECT` `first` olur. Bariyerin durdurduğu atış silahlandırmaz. Kümeler savaş değişince sıfırlanır.
  - `first` olan isabet: ağır kademe, gövdede dik `SLASH` yırtığı (0,18 sn), `strike` sesi (Vefects slash-circle generic, 0,5 sn; spektrogramla 5 aday arasından), "74!" sayısı.
  - Görsel olarak doğrulanmadı: yırtık ve "!" sayısı. Kayıtlarda Suikastçının ilk darbesi kadraja denk gelmedi.
- **F5 (R5, bitti; alay ertelendi):**
  - Zırh yırtığı: `fieldSprite` → `shredded` (`shredTicks > 0`). `statusMotes` gövdeye kızgın turuncu `CRACK` dikişi çizer (`#ff7a3a`, 1,2 sn döngü). Savaşta geçici eflatun renkle yer doğrulandı: yırtılmış gövdelerin üstünde, gövde boyunda (`scratchpad/r5c/`).
  - Girdap kuyusu: `battleWells(live)` → `wellMotes` (zemin, yarıçap × 2, yavaş dönüş, son 0,3 sn söner). fx-lab `show=well` karşılaştırması: `VORTEX` temiz sarmal; `TWIST` kare kenar, `WAVE` düz halka, `TWIRL` dağınık. İlk renk (`#7a4fd0`, parlama 0,15) aynı anda 5 kuyuyla ekranı bastırdı; koyu mora (`#4a2f8a`, parlama 0) çekildi (`r5d/`).
  - Öfke: `raged` = saldıran + RAGE bölgesinde (kuralların `inZone` ölçüsü) + susturulmamış + yırtılmamış. Egzoz `RAGE_JET` `#ff4a9a`. Öncelik: susturma > yırtık > öfke. Can dumanı ayrı kalır.
  - İlk darbe yırtığı (F4'ten): `SLASH` tek kare ve yuvarlak leke gibi okundu. fx-lab `show=tear`: `CRESCENT` kılıç yayı gibi okunuyor; `BLADE` kesik, `TEAR` kare kenar. `TEAR_ART = 'CRESCENT'`, [0,8; 1,9].
  - **Ertelendi: alay yönlendirmesi.** Kurallar, bir atışın tanka çekildiği anı ve asıl hedefi olay olarak vermiyor (`drawnOff` yalnız durumda; `AIM` zaten tankı gösteriyor). Kilidin kayması için `field.ts`'e olay eklemek gerekir; o dosya şu an öbür oturumda. Owner'a sorulacak.
- **F6 (bitti):**
  - R10 efekt bütçesi: km5 savaşı, 30 sn, 0,5 sn örnek. Canlı efekt medyan 251, p90 626, tepe 804 (açılış çarpışması). Havuz 1024; en kötü anda %21 pay. Havuz büyütülmedi.
  - Kapı: web testleri (4 worker) + typecheck + değişen dosyalarda lint. Kalan kırmızılar bu işten değil: bina modeli / bilgi kartı / type-scale / `tokens` (FxLab ve RocketLab hex'leri HEAD'de de var) / gemi görünümü 3 eski test / motor titreşimi. `v2base-battle-view.test.ts`'te HEAD'den kalma kullanılmayan `readFileSync` importu lint hatası veriyor (dokunulmadı).
  - "Sonra" klibi: `out/savas-kor-test/sonra.mp4` + `sonra-kareler.png`. Playwright video kaydı bu makinede çeyrek ölçekte ve savaştan önce kesiliyor. Klip zaman damgalı ekran görüntülerinden kuruldu (~4 kare/sn). Kör test için telefonda gerçek kayıt daha adil.
  - Belgeler: C8 ("yerini R2 aldı"), D2 kısalma notu (`savas-review-2026-12-15.md`), M4 sonrası takım biçimi + titanyum notu (`savas-kalbi-plani-2026-12-08.md`).
- **Owner ek listesi 2026-12-17 (F6'dan sonra):**
  - **Sesler:** Savaşta JS ile sentezlenmiş ses yok; bütün savaş sesleri `tools/v2-battle-audio.mjs` ile kütüphaneden kesilen mp3'ler. Onarım sesi değişti: eski `heal-burst-01` yükselen bir hışırtı ve 1,3–5,3 kHz zil tınısıydı, sürekli çalınca "tehlike" gibi okunuyordu (AU-04). Yenisi `stylized-aoe-heal-area-end-01` (0,7 sn, sıcak alçak bant, yükselen perde yok). Bekleme süresi 400 → 900 ms. Alan onarımının sıçrayan payı artık ses çalmıyor. Tonal aday olarak işaretli ama değişmeyenler: `ping`, `loot`, `block`.
  - **Savaş sonu ekranı:** Ana buton panelin ayağında sabit, gövde kendi içinde kayıyor (buton artık ekranın altında kalmıyor). Ganimet satırları çipe dönüştü. Aynı uyarı bir kez yazılıyor ("Alaşım, Kristal: Depo dolu, kaybolur"). En çok hasarı veren gemi tipinin kartında yıldız var.
  - **Gemi raporu:** Bir gemi kartına dokununca `ShipReport` açılır. İçinde verilen hasar, onarım, durdurulan atış, zırhla savuşturulan ve alınan hasar var; her biri filonun en iyisine göre bir çubuk ve filodaki payı (%). Ayrıca düşürülen gemi sayısı ve önceki/sonraki ok tuşları var. Sayılar yalnız meydan muharebesine ait; kuşatmada olay kaydı olmadığından binalara verilen hasar dahil değil, pencerede de bu yazıyor. Veri `FieldTally.deeds`, kaynağı `tallyField`.
  - **Kargo roketi:** "Alınabilecek" listesinin solunda baskının kendi kargo roketi duruyor (`tools/v2-cargo-rocket-icon.py` ile Blender'da render edildi). Keşifte boş ve karanlık. Savaşta alınan miktar, taşınabilecek en çok miktara oranla (`cargoFill`) motorlardan yukarı doğru altınla doluyor; dolunca altın kenar alıyor. Uygulandığı yer: yalnız canlı baskı (deneme savaşında ganimet listesi yok).
  - **Banking:** Geri geldi, ama 12-11'deki "salıncak" şikâyeti yeniden doğmasın diye farklı kuruldu. Dönüş hızı 0,5 sn yumuşatılıyor; 0,8 rad/sn altındaki dönüşte eğim yok; eğim en çok 0,3 rad (17°); yatış hızı en çok 0,4 rad/sn. Girdap ve EMP'nin kendi dönüşü eğime katılmıyor. Ölçüm: km5 deneme savaşı, 40 sn, 190 gemi. En çok eğim 16,7°. 1,5 sn içinde ±8°'den karşı tarafa geçiş 4 kez oldu, hepsi gerçek S-dönüşü. Eskisinde iki Sürü gemisi 73 kez sallanıyordu.
