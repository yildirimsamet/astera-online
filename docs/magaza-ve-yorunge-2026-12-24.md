# Mağaza yenileme ve yörünge işaretleri — 2026-12-24

Owner isteği: gemiler vardığında gezegenin içine girmesin; yörünge ve saldırı için gemiyle birlikte ölçeklenen iki ayrı işaret; başka komutanların kargo roketleri görünsün; mağaza baştan sona, gösterişli ve premium.

## Galaksi
- **Gezegen dışında durma** (`galaxy/planetClearance.ts`): rotanın noktası filonun ortasıdır, bu yüzden öndeki gemiler küçük gezegene giriyordu. Bütün araç (gemiler, komutan gemisi, roket) yüzeyden dışarıda tutulur. Kendi filon, başkasınınki ve kamera aynı hesabı kullanır (D106). Rota üstünde duraklama veya sıçrama yoktur (D120).
- **Durum işareti** (`flightStatus.ts`, `FlightStatusBadge.tsx`): turkuaz halka yörüngede bekliyor, kırmızı çapraz kılıç savaşıyor. Gemilerle küçülür, nokta kadar kaldığında kaybolur.
- **Başkasının roketi**: sunucu yalnız kimliği görünen filolar için `capsule` ve `orbiting` gönderir. Alan her akın için aynıdır, kimin uçurduğunu belli etmez. Gemisi kalmayan roket de çizilir ve dokununca kendi adıyla açılır.
- Üç.js notu: bir `Group`'un `renderOrder` değeri çocuklarını galaksideki her şeyin üstüne taşır; `CargoRocket` yalnız parçaların sırasını değiştirir.

## Mağaza
- **Vitrin**: mağaza artık öne çıkan görünümlerle açılır; altında dörtlü set ve her türün rafı var.
- **Oda**: canlı 3B model sahnede, satın alma düğmeleri hemen altında, türün geri kalanı rafta. Gezegenler ve halkalar (owner 2026-12-25: Efsanevi, Yıldız, Element) kendi başlıkları altında durur.
- **Ray**: yedi yer tek satırda, 350 px'te altı dilde sığar; kaydırınca üstte kalır.
- **Kasa** (`shopTill.tsx`): fiyat ve ödeme kuralları değişmedi (Türkiye'de önce Shopier, uygulamada Play, yanında elmas).
- Sahte indirim, sayaç veya kıtlık yoktur (ML-05).
- Satın alınan görünüm sahnedeyken "Sende" mührü basılır (UI-08).
- Bayraklar mağazada direksizdir; Normal / Kurtarma Kalkanı seçimi yalnız ayrı kalkan görünümü olan element gezegenlerinde çıkar (`hasRecoveryLook`).
- Sahne tuvali `resize={{ offsetSize: true, scroll: false }}` kullanır. Bu olmadan sayfa kayması kamerayı yeniden kadrajlar ve oyuncunun yakınlaştırması geri alınır.

## Kurukafa ve gemi altları
- **`ship-skull`** (Bombacı): burun -Z, iki motor; alevin yeri mağaza ve galakside `shipSkinDrive.ts`, savaşta `exhaust.ts` `SKIN_NOZZLES` içindedir. Bomba gövdenin 0.42'sinden, yani çeneden çıkar. Göz ve hatların ışığı modelin kendi emissive dokusudur.
- Savaş alevi artık takılı görünümün motorundan çıkar; Ejder de kendi tek motorunu kullanır.
- **Altı düz gövdeler**: Stronghold, Corsair, Sentinel, Dart ve Kurukafa'nın altına hacim verildi. Üst görünüş ve en/boy aynıdır; orta nokta alçaldığı için `engineAnchors.ts` yükseklikleri yeniden ayarlandı.
- Satış ürünleri (2026-12-24 açıldı): Polar canlı `9965b518-1fbc-4b12-aa1b-c34072d9fbd4` ve sandbox `f74fb064-8038-4c05-af05-4396d17be22a` (3,99 € / 129 ₺), Play + RevenueCat `astera_cosmetic_ship_skull`, Shopier `SHOPIER_PRICES` 12900 kuruş ve `images/shopier/ship-skull.jpg`. Shopier'de sabit ürün yoktur, sunucu alım anında açar. Polar canlı ürününün resmi panelden yüklenmelidir.
- **Yayın sırası**: sunucu ve iki `.env` değeri birlikte, hemen ardından web/OTA; görünümü yalnız yeni istemci satar. Yayından önce açılmış, yenilenmemiş istemci tanımadığı gemi görünümünü görünce bütün trafiği okuyamaz ve akını açamaz; yeni istemci onu atlar, gemiyi kendi gövdesiyle çizer (`shipCosmeticEquipmentSchema`). `LEGACY_COSMETIC_IDS` donmuş listedir, yeni kimlik eklenmez.

## Görsel kontrol
- Galeri: `skin-shop-app`, `skin-shop-live`, `gem-shop`, `skin-inventory`, `ship-skin-inventory`, `fleet-status&at=orbit|attack|foreign|convoy|rocket`.
- `node tools/visual.mjs out/skin-shop --skin-shop`: yedi yer, altı dil, 350 px taşma kontrolü.
- `node tools/skin-cutouts.mjs <id>`: yeni bir görünümün raf resmini üretir. Resmi olmayan görünümde `shop-window.test.tsx` düşer.
