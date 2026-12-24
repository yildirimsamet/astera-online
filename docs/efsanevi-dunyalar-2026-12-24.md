# Efsanevi Dünyalar — 2026-12-24 (not defteri)

Owner isteği: "çok güzel, kaliteli, premium, göz alıcı ve para vermeye sonuna kadar değer skinler". Dal `feat/v2-legend-worlds` (origin/master 64d81dd2 üstünde), worktree `../blindspace-skins`. Canlıya çıkmadı.

## Kararlar
- Altı gezegen, her biri satıştaki bir takımın tacı: `planet-horizon` (Olay Ufku ↔ Tekillik halkası, Ufuk bayrağı), `planet-helios` (Güneş Kafesi ↔ Helios), `planet-voideye` (Bakan Göz ↔ Boşluk Gözü bayrağı, Pulsar), `planet-prism` (Elmas Kalp ↔ Prizma), `planet-tempest` (Fırtına Devi ↔ Fırtına motoru), `planet-sovereign` (Altın Başkent ↔ Hükümdar bayrağı).
- Ağır detay önceden pişer (doku/model), telefonda ucuz shader çalışır. Gürültü (fbm) hesabı oyunda yapılmaz.
- Görünüm yeni bir `LIVING` finish türüdür; seçim, dokunma, uzaklık ve görünmeyen dünya (gri) kuralları mevcut gezegen kodundan gelir.
- `toneMapped: false`: mağaza (ACES) ve galaksi (eşlemesiz + bloom) aynı rengi gösterir.

## VFX briefleri
- **Olay Ufku:** Kızgın gaz ufka düşerken dönüyor; yerçekimi diskin arkasını deliğin üstüne büküyor. Hazır asset yok: ışık yolu bir kez fizikten hesaplanıp tabloya yazılır. Bükülen disk yalnız kara deliği anlatır.
- **Güneş Kafesi:** Hapsedilmiş yıldız kaynıyor, enerjisini toplayan paneller önünden geçiyor.
- **Bakan Göz:** Obsidyen kabuğun içindeki göz kamerayı izler, ışıkta bebeği daralır, kırpar.
- **Elmas Kalp:** Işık taşın içinde kırılıp renklerine ayrılıyor.
- **Fırtına Devi:** Rüzgâr kuşakları birbirini büküyor, gece yüzünde şimşek bulutun içinden çakıyor.
- **Altın Başkent:** Gezegeni kaplayan şehirde trafik akıyor.

## Durum
- Altı görünüm yapıldı; kural, sunucu, katalog, altı dil, galaksi çizicisi ve mağaza önizlemesine bağlandı. Commit yok, canlıya çıkmadı.
- Galakside gerçek `PlanetField` ile bakıldı: renk, saldırı çatlakları ve görünmeyen dünyanın grisi doğru. Hava halkası yalnız Fırtına Devi ve Altın Başkent'te var; diğerleri küre olmadığı için halka boşlukta kalıyordu.
- Saldırı çatlağı altı dünyada da görünür: Bakan Göz kabuğundan, Olay Ufku karanlık küresinden çatlar (paralı görünüm oyun bilgisini saklamaz).
- Halka ve kalkanla birlikte bakıldı; sorunsuz. Tek pürüz: Satürn halkası kara deliğin diskiyle çapraz kesişiyor.
- Mağaza sahnesi 350×184'te taşmıyor; boynuzlu, kuleli ve ışınlı dünyalarda kamera daha geride durur (`START_DISTANCES`).
- Şekil üretimi masaüstünde ölçüldü, ilk görünüşte bir kez: şehir 44 ms, kafes 39 ms, ışık tablosu 26 ms, kabuk 11 ms. **Telefonda ölçülmedi.**
- Galaksi denemesinde bir kez "error during concurrent rendering, recovered" görüldü; iki tekrar denemede çıkmadı, nedeni bulunmadı.

## Açık işler
- S22'de fps ve ilk açılış takılması.
- Play / Shopier / Polar ürünleri. Fiyat owner kararı (2026-12-24): **3,49 €**; elmas karşılığı formülden 350. Türkiye fiyatı 119 ₺ olarak yazıldı (99 ₺ × 3,49/2,99 ≈ 116), owner onayı bekliyor.
- `feat/v2-shop` ile birleşince her görünüm için `assets/images/shop/looks/<id>.webp`.
- Yayın sırası: **önce web + OTA, sonra server.** Bugün canlıdaki istemci, liderlik tablosu (`ladder[].skinId`) ve kendi gezegen görünümünde (`planet.skinId`) yeni kimliği okuyamaz; bu daldan sonraki istemciler okur (`test/unknown-planet-look.test.ts`). Yayından önce `node tools/n1-contract.mjs`. Envanter (`/api/skins`) istemcinin bildirdiği kimliklerle zaten süzülüyor.
