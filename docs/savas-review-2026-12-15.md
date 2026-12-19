# Savaş — Game Design Review (2026-12-15)

Owner isteği (2026-12-15): savaş akışı, görsel tasarım, UI/UX, VFX, atmosfer, oynanış ve anlaşılırlık için profesyonel
bir game design review. Review tek seferde değil, ayrı turlarda ve her tur kendi merceğiyle yapıldı. Modeller artık
premium (11 yeni gövde, `e954341d`). Atmosfer, prop'lar ve efektler de aynı çıtaya çıkmalı.

**Kanıt:**
- Gerçek oyun, `?v2base=1&practice=km5`, 350×812 ekran, DPR 2.
- 26 kare, 70 saniye: açılış → alan seçimi → dizilim → meydan → kuşatma.
- Fotoğraflar: `docs/savas-review-2026-12-15/` (`acilis`, `meydan`, `meydan-yakin`, `kusatma`, `kusatma-yakin`).
- Kod envanteri: `siegeFx.ts` `motesOf`, `battleSound.ts`, `BaseScene.tsx` ışıkları.

**El kitabı ilkeleri:**
- Game feel: GF-01, GF-02, GF-03, GF-05, GF-06, GF-14, GF-15.
- UI: UI-01, UI-02, UI-03, UI-15.
- Animasyon ve tasarım: AN-03, DF-03, DF-12.
- Ses: AU-01, AU-03, AU-05, AU-06, AU-07.

"Basis: Elaboration" olan ilkeler ilke olarak kullanıldı; kanıt yerine konmadı. "İşe yarar" dediğim her öneri playtest
ister.

**Öncelik etiketleri:**
- **P0:** Oyuncuyu yanıltıyor ya da kırık.
- **P1:** Premium çıtanın altında, savaşın kalbinde.
- **P2:** Cila.

---

## Tur 1 — Savaş akışı ve oynanış (DF-03, DF-12, GF-02)

| # | Bulgu | Kanıt | Öneri | Öncelik |
|---|---|---|---|---|
| A1 | **Meydan fazında oyuncunun hiçbir kararı yok.** Dizilimden sonra yaklaşık 35 sn izleniyor: emir yok, seçim yok (2026-12-15'ten beri bilerek kapalı), kapsül yok. DF-12: anlamlı seçim yoksa izlemek sıkar. | `meydan.webp` kare 0–15 | Meydanda 1–2 karar anı ver. Seçenekler: (a) tek bir "geri çekil / bas" komutu; (b) kapsül (EMP, kalkan) atma; (c) hızlandırma butonu. En ucuzu (c), en derini (b). Owner'a sorulacak: temel döngüye dokunuyor. | P1 |
| A2 | **Meydanda saat, skor ve güç dengesi yok.** HUD yalnız "END BATTLE" gösteriyor. Kuşatmada "Battle ends in" ve "Destroyed %" çıkıyor. Oyuncu meydanda kimin kazandığını yalnız gözle tahmin ediyor. | `meydan.webp` HUD | Meydanda ince bir güç barı (`ForceBalance` var, yalnız kuşatmada gösteriliyor) ve sağ kalan sayısı. | P1 |
| A3 | **Meydan → kuşatma geçişi kesik.** Kamera ve sahne birden değişiyor; "kazandık, üsse iniyoruz" anı yok (GF-02 "resolution"). | kare 15 → 16 | 1,2 sn'lik geçiş: meydan kazanıldı vurgusu (kalan filo toplanır), kamera üsse süzülür, "KUŞATMA" sözcüğü. | P1 |
| A4 | **Kuşatmada filo tek bir topak hâlinde yürüyor.** Gemiler binaların arasında üst üste biniyor ve rolleri okunmuyor. | `kusatma-yakin.webp` | Filo zekâsındaki grup mantığının kuşatmaya da taşınması (A6 sonrası). Playtest konusu. | P2 |
| A5 | **Savaş sonu belirsiz.** Yüzde artıyor ama yıldız anları (%50, merkez binanın düşmesi) kutlanmıyor (UI-08). | `kusatma.webp` | Yıldız kazanılınca rozet ve ses ("slam"). | P1 |

## Tur 2 — Okunabilirlik ve UI/UX (GF-15, UI-01, UI-15, AN-03)

| # | Bulgu | Kanıt | Öneri | Öncelik |
|---|---|---|---|---|
| B1 | **Kart ikonları eski modelleri gösteriyor.** Alttaki asker kartları ve bilgi kartları hâlâ eski gövde render'ları: yeni gemiyle kart eşleşmiyor. | tepsideki kartlar | `card` ve `icon` webp'lerini 11 yeni gövdeden yeniden render et (`tools/fleet-v2-assets.mjs`). Entegrasyonun eksik kalan parçası. | **P0** |
| B2 | **Meydan bir "ikon çorbası".** 40'tan fazla gemi, her birinin üstünde takım noktası, onlarca can barı. Çarpışma hattında kimin kimi vurduğu okunmuyor. GF-15'in okunabilirlik hiyerarşisi bozuk: süs (bar, nokta) tehditten daha baskın. | `meydan-yakin.webp` | Can barı yalnız hasar almış gemide ve kısa süre görünsün (UI-02). Takım noktası, gövdenin altında ince bir takım halkasına dönsün. Hasar almamış gemi yalnız siluetiyle okunsun (AN-03). | P1 |
| B3 | **Meydan kamerası çok uzak.** Premium modeller ekranda yaklaşık 12 px; detay hiç görünmüyor. | `meydan.webp` | Çarpışma hattına yaklaşan dinamik kamera (GF-13): açılışta tüm alan, temas anında hatta zoom, sonra geri. | P1 |
| B4 | **"Field" yazısı İngilizce ve ufacık.** Faz adı görünmüyor; dil TR olsa da lab İngilizce açılıyor. | kare 0 | Faz başlığı büyük ve kısa ömürlü: "MEYDAN" / "KUŞATMA". Lab'ın dil parametresi kontrol edilecek. | P2 |
| B5 | **Takımlar yalnız renkle ayrılıyor** (mavi/kırmızı nokta). UI-01: renk tek kanal olmamalı. | — | Düşmanın işaretine şekil farkı ver (nokta / elmas). | P2 |
| B6 | **Seçim halkası** artık yalnız emir verilebilen fazda görünüyor (2026-12-15). Ama kuşatmada "seç → binaya dokun" yolu öğretilmiyor. | — | İlk kuşatmada tek satırlık ipucu (kural: "show, then do"). | P2 |

## Tur 3 — VFX ve oyun hissi (GF-01, GF-03, GF-05, GF-06; VFX briefi kuralı)

Var olan efektler (`motesOf`):
- Ateş: SHOT/BLOW (namlu + mermi + iz), LANCE.
- Kalkan: GUARD/SHATTER/RAISE.
- Modüller: DEFLECT/SHRED/SHRAPNEL.
- Diğer: AIM, HEAL, LAND/OUT, LOSS, FALL, BREAK, TRAP.

| # | Bulgu | Kanıt | Öneri | Öncelik |
|---|---|---|---|---|
| C1 | **Gemi vuruluyor ama gövdesi tepki vermiyor.** `HIT` ve `HURT` boş dönüyor. Vuruş yalnız merminin sonunda bir kıvılcım. GF-03'ün ilk üç adımı eksik: flash, squash, knockback. | `siegeFx.ts` `case 'HIT': case 'HURT': return []` | Gövdeye 2 karelik beyaz flash (`hullTint` flash var, bağla), vuruş yönünde 0,05 karelik itme, temas noktasından yönlü kıvılcım. Ucuz, büyük etki. | P1 |
| C2 | **Patlamalar yumuşak turuncu toplar.** Owner kuralı (2026-11-18): "yumuşak yuvarlak parlama yasak". Gemi ölümü (LOSS) ve bina düşüşü (FALL) uzakta portakal lekesi gibi duruyor. | `meydan-yakin.webp` ortadaki iki turuncu daire | Katmanlı patlama (araştırma, 80.lv): (1) 1 karelik sert beyaz çekirdek; (2) flipbook ateş (`vfx-graph-hits-impacts-v2` `fire4-3x2`); (3) dışa uçan gövde parçaları (`shards` var ama küçük); (4) yere ince şok halkası (`unique-stylized-explosions-v1` mesh halkalar); (5) kalan duman ve kıvılcım. | P1 |
| C3 | **Kalkanın vuruş anı zayıf.** GUARD bir yay çiziyor ama mermi kalkana çarptığında vuruş noktasında halkalanan dalga yok. | — | Altıgen duvarda temas noktasından yayılan ripple (shader: rim + desen + yayılan halka, araştırma). `TauntRings` shader'ına "son vuruş noktası" uniform'u eklenir. | P1 |
| C4 | **Ölen gemi iz bırakmıyor.** Meydanda enkaz yok; 30 sn sonra alan boş. | `meydan.webp` kare 8+ | Ölen gövdenin kararmış parçası 6–10 sn yerde dursun, sönmekte olan kıvılcımla. Savaşın bedelini gösterir ve ölçek hissi verir. | P1 |
| C5 | **Yıkılan bina sadece kararıyor.** Üstünde yangın, duman ya da çatlak yok. | `kusatma-yakin.webp` (kararmış kareler) | Yıkık binada sürekli ince duman sütunu, köz ışığı ve devrilmiş parça. Kalıcı. | P1 |
| C6 | **Hit stop ve sarsıntı yok** (yalnız FALL/TRAP sarsıyor). Büyük anlar (Lancer'ın delici atışı, CC'nin düşüşü, Kalkan'ın kırılması) ağırlık hissi vermiyor. | `shakeOf` | Yalnız 3 büyük anda 40–60 ms yavaşlama ve yönlü küçük sarsıntı (GF-05/06). Kalabalık vuruşlarda asla. | P2 |
| C7 | **Namlu ateşi gemiyi aydınlatmıyor.** Ateşler gövdede ve zeminde ışık yapmıyor; sahne düz kalıyor. | — | Tur 4, D2. | P1 |
| C8 | **Heal ışını ince ve kısa**, tamir okunmuyor. | — | ~~Tamir eden ile edilen arasında sürekli bir bağ (soluk dalgalanan ip) ve hedef gövdede yukarı süzülen yeşil parçacık.~~ **Yerini R2 aldı (2026-12-17):** sürekli ip cepheyi yeşil çizgilerle boğuyordu; artık 0,35 sn'lik kısa akış (`STREAK` paketleri, sayısı tamirin gücünü söyler) ve gövdede `PLUS`. Bkz. `savas-okunabilirlik-plani-2026-12-17.md` R2. | P2 |
| C9 | **Egzozlar** yeni gövdelerde doğru noktada ve gövde renginde (`e954341d`). Eksik: hızlanırken alev uzayıp parlaklaşıyor ama ısı titreşimi yok. | — | İsteğe bağlı; düşük öncelik. | P2 |

**Her yeni efekt için VFX briefi zorunlu** (3 satır: fiziksel olarak ne oluyor, hangi asset, neden). Uygulama planında her
C-maddesi kendi briefiyle gelecek.

## Tur 4 — Atmosfer, ışık ve sahne

| # | Bulgu | Kanıt | Öneri | Öncelik |
|---|---|---|---|---|
| D1 | **Post-process yok.** v2 sahnesinde bloom, renk derecelendirme ve vinyet hiç yok (galaksi `EffectComposer` kullanıyor, v2 kullanmıyor). Parlayan şeyler (egzoz, mermi, kalkan) "parlamıyor", yalnız açık renk. | `BaseScene.tsx` | Seçici, düşük maliyetli bloom: yalnız emissive katman, yarım çözünürlük. Bir de hafif ton eğrisi. Owner'ın "glow yasağı" yumuşak hale içindir; bu ise ışık kaynağının doğal taşması. **Owner'a sorulacak** (ödünleşim: S22'de ~1–2 ms). | P1 |
| D2 | **Işık tek güneş + hemisfer.** Ateş, patlama ve kalkan sahneyi aydınlatmıyor. | `BaseScene.tsx:118,306` | Gerçek ışık yerine ucuz hile (memory: "perf tricks over lights"): zemine eklenen ışık kartları (additive, yüze bakan quad). Patlamada 0,3 sn turuncu, kalkanda mavi. | P1 |
| D3 | **Meydan zemini üsle aynı karo deck.** Uzayda bir savaş alanı gibi değil, bir otopark gibi okunuyor; "yaşayan NASA fotoğrafı" hissi yok. | `meydan.webp` | Meydanın kendi kimliği: daha karanlık, uzayı gösteren açıklıkları olan bir platform; kenarda işaret ışıkları; uzak arka planda gezegen veya nebula. | P1 |
| D4 | **Kuşatma çevresindeki kayalar "hamur" gibi** yuvarlak ve oyuncak gibi duruyor. Memory'deki "aggressive premium sci-fi, never cute" kuralıyla çelişiyor. | `acilis.webp` | Sert kırıklı asteroit kayaları ve kristal damarlar; renkleri soğuk tut. | P2 |
| D5 | **Ortamda hareket yok.** Sahne savaş dışında donuk: duman, toz, uzak trafik, yanıp sönen işaret ışığı yok (AN-04). | — | Ucuz ortam hareketi: kaydırılan gürültüyle zemin sisi, ağır dönen radar, yanıp sönen pist ışıkları. | P2 |
| D6 | **Gölgeler** gemilerin altında var ve yüksekliğe bağlı; iyi. Binalar da gölge düşürüyor. Değişiklik gerekmiyor. | — | — | — |

## Tur 5 — Ses ve haptik (AU-01, AU-03, AU-05, AU-06, AU-07, GF-14)

| # | Bulgu | Kanıt | Öneri | Öncelik |
|---|---|---|---|---|
| E1 | **Müzik ve ortam sesi yok.** Savaş sessiz bir tabanda geçiyor. | `battleSound.ts` | Uyarlanır müzik: meydan gerilimi, temas anında yükselen katman, kuşatma ritmi, zafer ve yenilgi stinger'ı (AU-07). Hazır pack kullanılabilir. | P1 |
| E2 | **HEAL, LAND ve OUT sessiz.** | `battleSound.ts:47` | Tamir: yumuşak yükselen ton. İniş: ağır "thump". | P2 |
| E3 | **Haptik yalnız bina düşüşünde.** | `SiegeLayer.tsx:182` | Kendi gemin ölünce kısa bir tap; yıldız kazanınca "success". | P2 |
| E4 | **Ses önceliği ve voice limit** kalabalık çarpışmada belirsiz (AU-05). | — | Aynı ipucunun aynı anda en fazla 4 sesi; yakın ve büyük olay önde. | P2 |

---

## İlerleme (2026-12-15)

- **Yapıldı:**
  - A1: sınırlı odak emri, `docs/meydan-odak-emri-plani-2026-12-15.md`.
  - A3: kesintisiz geçiş, `9bc3685e`.
  - B1: kart ve ikonlar, `5d4c0086`.
  - C2: patlamalar soğuyor ve dağılıyor (`34ccb653`), toz topakları (`a3c2a28c`), zemin dalgası (`75b1228b`).
  - C4: enkaz, `39591b7a`.
  - C5: yıkık bina yanıyor, `265e8a9a`.
  - D1: seçici bloom, `908fd469`. S22'de kare süresi ölçümü açık.
- **Kısmen vardı:** C1. Beyaz flash zaten bağlıydı; eksik olan itme `95842b6b` ile eklendi.
- **Sonradan yapıldı:** A2 (`2009d52e`), B2 (`947a423c`), C6 (`320900d3`), C8 (`10e8091d`), E3 (`2db6b354`), E2 tamir sesi + tüm savaş sesleri ≤1,5 sn (`602d3d8c`). C3 zaten vardı.
- **Owner kararları (2026-12-15 akşam):** B3 hayır, kamera kendi kendine hareket etmez. D2 evet: hafif, cihazı yormayan, çirkin olmayan. Savaş sesleri en fazla 1–1,5 sn.
- **D2 + C7 yapıldı** (`be20cafb`): patlama, düşen bina, tuzak, bomba ve kırılan bariyer zemini 0,3 sn aydınlatıyor; meydanda ve üste aynı zemin. E2 iniş sesi artık gereksiz: filo meydandan uçarak giriyor, iniş anı yok.
- **D2 kısaldı (2026-12-17, okunabilirlik):** kayıp kartı 0,34 → 0,18 sn, düşen bina 0,45 → 0,25 sn (KO 0,6 → 0,35); zemin her vuruşta yanıp sönmesin.
- **Açık:** bloom + ışığın S22 kare süresi ölçümü.

## Owner listesi 2026-12-15 gece (savaş güzelleştirmesi bitince, sırayla)

Owner'ın sözleri kısaltılmadan maddelendi; her madde bitince yanına commit yazılır.

1. [drone `25e59ae7`; inşaat modelleri owner'da, referanslar `astera-art/v2base/model-refs-2026-12-15/`] "bina yapımı animasyonları resim olarak kalmış. Bu iş için 2 model mi lazım? Neler lazım. Örnek resimler nerede? Onlardan model yaptırayım." Ayrıca "drone simsiyah gözüküyor. Bunada bir çözüm bul."
2. [`e84d25ce`] "Bir filo hangarının bilgi sheetini açtığımda en alt kısımda o anda elimdeki filoyu gösteren section yapılmalı. Gemi kartlarından falan oluşmalı."
3. [`f8828583`] "Beyaz gemilerin outline rengi siyah olmalı."
4. [`5167be4f`] "Bombardıman uçağının menzil mesafesi fazla, orta mesafeye çek."
5. [`74582743`] "Bombardıman ateş effecti ile düşeceği yeri gösteren alan effecti: turuncu/kırmızı gibi olmalı. Bombardıman yani alev, ateş."
6. [`5167be4f`] "Savaş: havadaki son kurşun düşünce bitmeli. Yani yarım kalmamalı."
7. [`81c1bcd9`] "Yeterli kaynağım varsa sürekli komuta merkezi seviyesi atlatabiliyorum. Komuta merkezi seviye atlatabilmek için: komuta merkezi seviye atlamasıyla kilidi açılan binaların tamamlanması, en azından seviye 1 bile olsa hepsinin yapılmış olması gerek. Oyuncuya neye ihtiyacı olduğu güzelce gösterilmeli."
8. [ölçüldü: CORSAIR, STRONGHOLD, DART, PALADIN, VIPER düz; owner kararı bekliyor] "bazı gemilerin altı dümdüz, kağıt gibi. Bu altı dümdüz olan gemileri bir claude agent'a versen blender mcp ile alt kısımlarını birazcık da olsa bir şeyler yapabilir mi? Dümdüz olmasın yeter."
9. [`5211ceb4`] "gemi kartlarındaki statlar iç içe girmiş." (Ordu ekranı, kilitli kartlar: SUİKASTÇI, MIZRAKÇI, EMP satırları.)

## Özet ve önerilen sıra

1. **P0 — B1:** Kart ve ikon görsellerini yeni gövdelerden yeniden render et. Bu, devam eden model entegrasyonunun parçası; sıradaki iş bu.
2. **P1 game feel paketi (kod, sanat gerekmez):**
   - C1: vuruş tepkisi.
   - C2: katmanlı patlama, kütüphaneden.
   - C3: kalkan ripple'ı.
   - C4 ve C5: enkaz, yanan binalar.
   - D2: ışık kartları.
3. **P1 okunabilirlik:**
   - B2: bar ve nokta azaltma.
   - B3: dinamik kamera.
   - A2: meydan güç barı.
   - A3: faz geçişi.
4. **Owner kararı gereken maddeler:**
   - A1: meydanda karar (temel döngü).
   - D1: post-process ve bloom (performans ve parlama ödünleşimi).
   - D3: meydan sahnesinin kimliği (sanat yönü).
   - E1: müzik kaynağı.
5. **P2 cila:** geri kalanlar.

Kütüphanede hazır olanlar (`~/Desktop/Coding/MyProjects/game-assets`):
- `unique-stylized-explosions-v1`: flare dokuları, şok mesh'leri.
- `vfx-graph-hits-impacts-v2`: ateş flipbook'u, flash'lar.
- `unique-aoe-magic-v1`: `circlewave` flipbook, kırılma halkaları.
- `space-combat-kit`: egzoz glow ve distortion.
- `unique-projectiles-v1/v3`: beam ve trail.

Kütüphanede eksik olan: yüksek kaliteli **gemi enkazı / gövde parçası mesh'leri** ve **savaş müziği**.

**Kaynaklar (araştırma):**
- 80.lv, katmanlı patlama döküm yazıları: impact explosion study, anime-style flipbook explosions.
- gamedev.net shaderlab, "energy shield": rim + desen + ripple.
- 80.lv, "dynamic hexagon shield".
- realtimevfx.com sketch'leri.
- Unity Asset Store, "Sci-Fi Tech VFX" (EMP halka filamenti).

## Owner listesi 2026-12-15 gece 2 (sırayla; 5. en son)

1. [`8224d00f`] "Savaş ekranında gezegenin üstüne sis/pus çöküyor gibi oluyor, bir beyazlık ekleniyor. O neyse beğenmedim kaldır onu."
2. [`83e160d5`] "atölyedeki parçalara falan tıklayınca açılan modalların altındaki bu çerçeve ters. Düzeltilmesi gerekli."
3. [`c7a4da4c`] "Parçaların bir icon olarak gözükmesini tasarlanmasını istiyorum. Gemi kartlarının altında slotlar olmalı. Hangi gemiye hangi parçayı taktığım iconlarla gözükmeli. Yani UI/UX diğer oyunlardaki attachment sistemi gibi tasarlanmalı! Savaşta, hangar ekranında vs. gemi kartlarında hangi türde ne takılı görebilmeliyim. Gemi kartının üstündeki parça icon'larına tıklayınca da modal ile ne olduğu gösterilmeli."
4. [`03caecbc`] "Savaşta, meydan savaşından üs savaşına geçiş kötü olmuş beğenmedim. Eski hali yeterliydi (kamera daha hızlı açı değiştiriyordu ve filoya bir kez odak yapılıyordu sonra kamera serbest bırakılıyordu). Şu anda kamera hem çok çok yavaş açı değiştiriyor, hem de bu açı değiştirme süresince kamerayı hareket ettiremiyorum, odak zorla filoyu takip ediyor."
5. [plan owner'a sunuldu 2026-12-15; ölçüm: üs boşta 60 fps × 43 çizim, savaş 110–200 çizim, CPU 4× yavaşta savaş 30 fps, owner dev sunucuda oynuyor] "optimizasyon sorunları var. Cihaz baya zorlanıyor. İnternetten benzer problemler ve çözümleri için araştırma yap. Sonra bana optimizasyon planını sun: her madde için ne yapacaksın, ne işe yarayacak, görünüşte bir değişiklik/kalite düşüşü olacak mı."

## Owner listesi 2026-12-15 gece 3 (iki büyük iş)

1. [`6f214828`] "Hasar alan surların can'ı gözükmüyor. Hatta gemiler surlara ateş ediyor mu o bile belli değil. Bir suru kırmaya çalışırken hepsi bir noktaya toplanmaya çalışıyor, hepsi iç içe girmeye çalışıyor ve hafif dışarıda kalan gemiler o an ne yapacağını bilmiyormuş gibi deli gibi titriyor (bir sağ bir sol hızlı hızlı titriyor). Gemilerin üs'e saldırı aklını ve üs saldırı mekanikleri baştan sona incelenmeli."
2. "Üs'de hiç animasyon hareket vs yok. Ölü gibi. Çalışan rafinerilerde bir duman vs yok, kristal rafinerilerin matkapları dönebilir ve kristal kazıyormuş gibi efektler eklenebilir. Gemi üretilirken veya tamirhane aktifken, robotik kollar hafif hareket edebilir, kolların ucundan inceden kaynak yapıyormuş gibi kıvılcımlar çıkabilir, yer toplarının hiçbirinde dönme animasyonu yok... hepsini ben tek tek söylemeyeyim, incele not al ve yap. Biraz akıl et ve üs görünümünü canlandır. Bir bakışta neler aktif çalışıyor neler durmuş neler çalışmıyor anlaşılmalı. Modellerde düzenleme gerekli ise bir claude agent çalıştır blender mcp ile yapsın."

Sıra: gece 2 listesi 3 (parça yuvaları) bitince 5 (optimizasyon planı, owner'a rapor), sonra gece 3 / 1 (kuşatma aklı, savaş kalbi), sonra gece 3 / 2 (üs canlılığı).

### Gece 3 / 1: kuşatma aklının incelemesi (2026-12-16, motor v4.0.3)

Bulgular, ölçümle (`packages/rules/test/siege2d-steady.test.ts`, 16 tohumlu karşılaştırma):

- **Titreme kök nedeni.** Yürüyen bir gemiyi, yerini almış bir müttefik her tick tam geri itiyordu. Gemi bir sonraki tick yine içeri yürüyordu. Kare sınırında yolu her tick yön değiştirdi. Ölçüm: KM 3 güney saldırısında 410 yön dönüşü (HEAD), şimdi 23.
- **Sura yığılma.** Sura vuran her gemi kare merkezine gidiyordu; yer ayırma (place) yalnız binalar içindi. Şimdi gemi, vurduğu sur parçasının etrafında ya da ±2 komşu ayakta parçanın etrafında yer alıyor; gedik genişliyor. Boş yer yoksa biraz geride bekliyor, içeri dalmıyor.
- **Onarım gemisi.** Menzilin tam kenarında git-gel yapıyordu. Şimdi menzilin %75'ine kadar yaklaşıp orada duruyor (histerezis).
- **İtme kuralı.** Yerinde duran gemi yürüyeni geri itmiyor, yalnız yana; yürüyen gemi yürüyeni yarı güçle geri itiyor. Kalabalık yine açılıyor.
- **Denge.** 16 tohum ortalamasında yıkım yüzdesi ve süre aynı kaldı: capsulesRaid %47,3 → %47,6, 138 → 132 s; diğerleri %100. Sur kırılması 10,9 → 7,9 s.
- **Görünürlük (web).** Hasarlı sur parçasının üstünde bina gibi can barı var. Her vuruşta parçanın alanı titreşiyor, çerçevesinden kıymık sıçrıyor (küçük ELECTRIC + SPARK + toz, BREAK'ten küçük).
- **Yol bulma (değişmedi).** `flow.ts` her bina için bir mesafe alanı kurar; bir sur karesinin bedeli canına bağlıdır (`wallCost = 10 + hp/25`). Gemi açık yolu, yol yoksa sur halkasının en ucuz (zayıf, hasarlı) yerini seçer; önündeki ilk sur parçası hedefi olur. Bu kurala dokunmadım: titremeyle ilgisi yoktu.


## Owner listesi 2026-12-16 (sırayla)

> "1.Üsdeki binaların savaş dengesini ayarla. Binaların canlarını vs ayarlayalım. Üs çok kuvvetli gibi biraz zayıflatılması gerek diye düşünüyorum. Mesela sur cok guclu, canı fazla. 2. [Image #22] gemilerim sur'a ateş ederken iç içe yığılıyor, sapıtıyorlar. Gemilerin üs savaşındaki akılları, yaptıkları hareketleri vs hepsini düzgünce incele. || Sonra mid-game savaş gemileri ve gemi parçalarına geçelim."

> "İki önemli task daha: 1.Build menüsündeki tüm tablardaki kartların tasarımı güncellenmeli. Şuanda tasarımları hem eski, hem basit, hem çirkin. Hem de resimleri de yanlış. 2. Sonda yolladigim bir gezegenin üs'sünü yolladigim andaki snapshot'ına göre görebilmeliyim. Filo gözükmemeli. Filo bilgisi sonda raporunda oldugu gibi kalmalı. Yani tahmini çalışmalı. Galaksi ekraninda bir gezegene tikladigimda acılan focus sheetinde ve sonda raporunda -> o gezegenin üssünü inceleme ekranını açacagımız bir buton olmalı. Daha once hic sonda yollamamışsam incelenmemeli. Inceledigim üs'ün hangi tarih ve saatte sonda yolladigim halinin snapshot'ı oldugu oyuncuya gösterilmeli."

- [x] 1 + 2: engine v4.0.4 (below).
- [ ] Mid-game warships and ship parts.
- [ ] Build menu cards: new design and the right pictures, every tab.
- [ ] Probe snapshot: view a planet's base as the probe saw it (no fleet; fleet stays the report's estimate); a button in the galaxy focus sheet and the probe report; nothing without a probe; the snapshot's date and time shown.

### 2026-12-16: base balance and siege mind (engine v4.0.4)

Measured with full battles, KM 3–8, a realistic fleet (85 % of hangar room, ships one level under the Lab's top), 12 seeds; SB-19 (balance from targets), SB-16 (breakpoints).

- **Walls:** CoC's wall hp grows ×1.5 a level while ships gain little, and Astera bases hold a third more pieces (L9). At KM 8 ships spent 57 % of the siege at walls. New `WALL_HP` (100, 200, 400, 500, 600, 1000, 1300, 1600, 1800, 2000, 2400): three average ships of the level's KM break a piece in about ten seconds; each level still adds.
- **Buildings:** every CoC building but defences and walls ×0.85 (`BUILDING_HP_TUNE`); defences keep `GUN_TUNE`, Astera's own buildings keep theirs.

| KM | before (destroyed / stars / at walls) | after |
| --- | --- | --- |
| 4 | 74 % / 1.8 / 16 % | 80 % / 2.0 / 13 % |
| 5 | 82 % / 2.2 / 20 % | 91 % / 2.4 / 18 % |
| 6 | 73 % / 2.0 / 34 % | 79 % / 2.1 / 25 % |
| 7 | 69 % / 2.0 / 39 % | 65 % / 1.8 / 30 % |
| 8 | 51 % / 1.2 / 57 % | 52 % / 1.4 / 45 % |

Battles end on time, not on a dead fleet. KM 7–8 stay hard whatever the wall hp (half hp moved KM 8 by a few points): 230 and 300 pieces make layered pens. Open options for the owner: fewer pieces at KM 7–8 (changes L9), or mid-game ships that break or pass walls (next task).

**Siege mind (Image #22), root causes and fixes:**

1. An order to a building behind walls put the target back on the building every tick, so the ship never struck the wall in its way and shook in front of it (hundreds of shakes per Sniper). Now it strikes the piece in its way and goes back to the ordered building when the piece falls.
2. Ships that found no place round their building stood where they were with no place: immune to pushes and unseen by others choosing places, so they piled up. Now they take the nearest free point in reach (`placeNear`), and with none they strike a wall piece in reach, which widens the way.
3. A broken wall piece could be taken as a place, so a ship stood in the breach and blocked it. A breach is no longer a place.
4. At a corner the straight line to a far point came and went with each step, and a ship turned back and forth between two aims. A new straight way now needs 0.2 tiles clear either side. The last aim is kept while some line of the body (±0.1) still passes to it, it is not reached, and it lies the way the far end of the path does.

With the owner's fleet (12 Snipers ordered at the Command Center, 8 runs), shakes went from hundreds to 0 and ships overlapping inside each other from 2.1 to 0.3 a tick. The shake test counts moves of 0.02 tile a tick or more; a mender's 0.01 tremble is under a pixel. Golden raids over 16 seeds: 100 / 100 / 47.6 / 100 %, and they end sooner.
