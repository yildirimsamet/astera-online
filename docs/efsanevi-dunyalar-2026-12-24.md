# Efsanevi Dünyalar — 2026-12-24 (not defteri)

Owner isteği: "çok güzel, kaliteli, premium, göz alıcı ve para vermeye sonuna kadar değer skinler". Dal `feat/v2-legend-worlds` (origin/master 64d81dd2 üstünde), worktree `../blindspace-skins`. Canlıda: `dd6cb57e` (2026-12-24 22:22 UTC).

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
- Altı görünüm yapıldı; kural, sunucu, katalog, altı dil, galaksi çizicisi ve mağaza önizlemesine bağlandı. Yeni mağazada vitrinin başında ve gezegen rafında dururlar.
- Galakside gerçek `PlanetField` ile bakıldı: renk, saldırı çatlakları ve görünmeyen dünyanın grisi doğru. Hava halkası yalnız Fırtına Devi ve Altın Başkent'te var; diğerleri küre olmadığı için halka boşlukta kalıyordu.
- Saldırı çatlağı altı dünyada da görünür: Bakan Göz kabuğundan, Olay Ufku karanlık küresinden çatlar (paralı görünüm oyun bilgisini saklamaz).
- Halka ve kalkanla birlikte bakıldı; sorunsuz. Tek pürüz: Satürn halkası kara deliğin diskiyle çapraz kesişiyor.
- Mağaza sahnesi 350×184'te taşmıyor; boynuzlu, kuleli ve ışınlı dünyalarda kamera daha geride durur (`START_DISTANCES`).
- Şekil üretimi masaüstünde ölçüldü, ilk görünüşte bir kez: şehir 44 ms, kafes 39 ms, ışık tablosu 26 ms, kabuk 11 ms. **Telefonda ölçülmedi.**
- Galaksi denemesinde bir kez "error during concurrent rendering, recovered" görüldü; iki tekrar denemede çıkmadı, nedeni bulunmadı.

## Açık işler
- S22'de fps ve ilk açılış takılması.
- Fiyat (owner 2026-12-25): **3,49 €** veya 350 elmas. Google Play'de Türkiye **119 ₺** (owner 2026-12-25, element gezegenlerin 99 ₺'siyle aynı oran; Google'ın çevirisi 229,99 ₺ idi). Web'de Türkiye'de de 3,49 €; Shopier satışı yok. Polar canlı ürünlerinin resmi panelden yüklenmeli.
- Eski açık istemci yeni gezegen kimliğini okuyamaz; yenilenince düzelir. `node tools/n1-contract.mjs` canlı istemcide 0 bozuk alan verdi.

## Olay Ufku yenilendi (2026-12-25)

- Owner: yön değişince çirkin. Sebep: disk yana yatıyor, kenardan geçerken ters dönüyordu. Üç adaydan **A · Altın Ufuk** seçildi (B Kuasar, C Yutulan Dünya; C "hasarlı gezegen gibi" okunduğu için elendi). Adayların kaynağı `~/Desktop/olay-ufku-adaylari/kaynak`.
- Disk artık hep iyi yüzünü gösterir: çevirince gaz akar, yukarıdan bakınca biraz açılır; devrilmez, ters dönmez. Yakın yanı üç katmandır. Yeni gaz resmi `horizon-disc.webp` (yeni ad: eski resmi önbellekte tutan telefon yanlış kanal okumasın).
- Çizim maliyeti (masaüstü GPU, dünya başına): eskisinin ~2,6 katı, canlıdaki Elmas Kalp'in altında (0,19 / 0,22 ms). **Telefonda ölçülmedi.**
- "Gezegenimde dene" etiketli düğme; gemiler görünümün `reach` değerine göre durur (kara deliğin diskine giriyordu).
- Kesme kartı (`tools/skin-cutouts.mjs`) rengi siyah zeminde okur: ışığı örtüsünden parlak görünümler şeffaf zeminde sararıyordu.
- Polar resimleri: `~/Desktop/polar-resimleri` (1200×1200). Polar bağlantısında dosya yükleme yok; owner panelden yükler.
