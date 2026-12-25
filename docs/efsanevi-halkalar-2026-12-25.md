# Efsanevi Halkalar — 2026-12-25 (not defteri)

Owner isteği: "6 adet gezegen halkası … son derece kaliteli, premium ve para vermeyi sonuna kadar hak eden … Cesur ol." Dal `feat/v2-legend-rings` (canlı sürüm `edb8d974` üstünde), worktree `../blindspace-rings`. **Yayında değil.**

## Kararlar
- Eski halkalar ışıktır; bunlar **gövdedir** ve her biri tek cümlelik bir hayaldir: ejder, halka dünya, saat, balinalar, kılıçlar, kiraz dalı. Hiçbiri diğerinin ya da satıştaki bir halkanın rengi değiştirilmiş hâli değildir.
- **Duruş (`ringStance`):** halka her dünyada, komutanın gezegenine geldiği kameraya mağazadaki açısıyla döner; ışığı da onunla döner. Sabit eğimle çoğu gezegende yandan, çizgi gibi görünüyordu.
- Ağır detay önceden pişer: `tools/legend-worlds-bake.mjs` (resimler), `tools/legend-rings/dragon.mjs` ve `whales.mjs` (yontulmuş gövdeler). Oyunda gürültü (fbm) hesabı yok.
- Şekiller ilk çizimde bir kez üretilir, bütün dünyalar paylaşır; uzaktan sade şekil çizilir.
- Gemiler halkanın dışında durur (`planetClearance`, görünümün `reach` değeri).
- Bilinmeyen Sinyal'den düşmezler; yalnız satılırlar (efsanevi dünyalarla aynı kural). Sinyal v2'de zaten kapalı: olayları `V2_EVENT_KINDS` içinde yok, canlıda hiç oluşmadı (2026-12-25).
- Fiyat (owner 2026-12-25): **2,99 €** veya 300 elmas; Türkiye'de **99 ₺** (Polar, Shopier, Google Play).

## VFX briefleri
- **Ejder Nöbeti:** Ejder gezegenin çevresinde uçar, önündeki alevli inciyi kovalar. Asset: `models/rings/dragon.glb` (bu iş için yontuldu; kütüphanede bu biçimde ejder yok). Pullarda yürüyen köz, kovalamacanın nefesidir.
- **Arkadya:** İç yüzünde kara, deniz ve şehir olan bir halka dünya döner; gece tarafında şehirler yanar. Asset: `legend/arcadia-*.webp`. Işık yalnız şehirlerden ve güneşten gelir.
- **Büyük Saat:** Gerçek bir dişli takımı saniyede bir diş atar. Asset yok, dişler hesaplanır. Akrep ve yelkovan oyuncunun saatini gösterir.
- **Yıldız Balinaları:** Üç balina su halkasından sıçrar: ikisi önlü arkalı, üçüncüsü tam karşıda tek başına (owner 2026-12-25). Üçü aynı hızda yüzer, mesafe hiç kapanmaz; girip çıktığı yerde köpük ve serpinti olur. Asset: `models/rings/whales.glb`, `legend/whales-water.webp`. Köpük yalnız balinanın suyu yardığı yerde çıkar.
- **Kılıç Çemberi:** On iki büyük, on iki küçük kılıç nöbet tutar; selam sırayla dolaşır. Asset yok. Parlaklık, çeliğin çevresini yansıtmasıdır.
- **Sakura Çelengi:** Birbirine dolanmış üç dal çiçek açar, hafif bir esintide yavaşça salınır, rüzgâr geçince yapraklar kopar (owner 2026-12-25). Rüzgâr yalnız salınımın boyunu değiştirir, hızını değil; hızı değiştirirse titreme sayfa açık kaldıkça artar. Asset yok. Işık yalnız kâğıt fenerlerden gelir.

## Ölçümler (masaüstü; telefonda ölçülmedi)
| Halka | Üçgen (yakın / uzak) | GPU, 1050×780 |
| --- | --- | --- |
| Ejder Nöbeti | 31.533 / 4.994 | 0,17 ms |
| Arkadya | 14.016 / 3.520 | 0,14 ms |
| Büyük Saat | 24.718 / 5.584 | 0,24 ms |
| Yıldız Balinaları | 34.240 / 4.796 | 0,16 ms |
| Kılıç Çemberi | 15.264 / 3.536 | 0,07 ms |
| Sakura Çelengi | 34.478 / 4.638 | 0,11 ms |

Aynı ölçümde satıştaki Elmas Kalp 0,63 ms, Olay Ufku 0,45 ms, Altın Başkent 0,14 ms. Kurulum ilk görünüşte bir kez olur; en yavaşı Sakura, 47–111 ms.

**Telefon (Galaxy S22, Chrome 155, 2026-12-25):** altı halka da galakside 59–60 fps, GPU en düşük hızında (220 MHz, en yükseği 818) %39–43; yakın planda %41–47. Halkasız sahne %41–42, yani halkanın yükü ölçüm farkı kadar. Mağazadan galaksiye ilk geçişteki ~0,5 s takılma eski Bulutsu Peçesi'nde de var; halkadan gelmez. İşlemci 4 kat yavaşlatılınca Sakura 54, Ejder 60, Bulutsu Peçesi 52 fps. Geliştirme sürümüyle ölçüldü. Zayıf bir GPU'da denenmedi.

## Satış ürünleri
- **Google Play:** altı ürün 2026-12-25'te açıldı (`astera_cosmetic_ring_*`, Türkiye 99 ₺). Google 2,99 €'ya ülkenin vergisini ekler (Almanya 3,59 €); öbür görünümlerde de böyledir.
- **Shopier:** kalıcı ürün yok, sunucu alıcı başına açar. Fiyatlar (`SHOPIER_PRICES`, 9900) iki `.env` örneğinde, resimler `images/shopier/ring-*.jpg`.
- **Polar canlı:** altı ürün 2026-12-25'te açıldı (2,99 € / 99 ₺, metadata `astera_catalog: cosmetics-legend-rings-2026-12-25`). Kimlikler `config/polar-cosmetics.production.json` ve `.env.production.example` içinde. Ürün resimleri panelden yüklenecek.
- **Polar sandbox:** açılmadı; `polar-catalog.test.ts` halkaları yalnız sandbox için muaf tutar.
- **RevenueCat:** altı Play ürünü kayıtlı (`non_consumable`). MCP `one_time` türünü tüketilebilir açar; ürün açarken `non_consumable` yaz.

## Yayından önce
1. Canlı `.env`: `POLAR_COSMETIC_PRODUCTS` ve `SHOPIER_PRICES`, yeni imajla birlikte; eski imaj bu kimlikleri reddeder.
2. Sandbox'ta altı ürün (yayını engellemez).
