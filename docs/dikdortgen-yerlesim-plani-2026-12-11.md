# Dikdörtgen yerleşim planı (owner 2026-12-11)

Owner: "Dikdörtgen yerleşim (2x1, 3x2, 4x2, 4x3… vs.) istiyorum. Mantıken olmalı, bunu yapmalıyız. Planla ve yapmaya
başla." Ölçü sorusuna cevap: "Önce yalnız altyapı … bu binaların illaki dikdörtgen olmasına gerek yok. Fleet hangar
mesela dikdörtgen kalabilir. Pist gibi.."

## Kararlar

- K1. Bir binanın alanı `{ w, h }` (karo). `w` doğuya (x), `h` güneye (y) uzanır. Kare bina `w = h`.
- K2. Dikdörtgen bir bina 90° döndürülebilir. Yerleşimde `turned: true` olarak saklanır (yoksa false); dönünce
  `w` ve `h` yer değiştirir. Kare binada dönme yoktur (düğme görünmez).
- K3. Eski kayıtlar bozulmaz: `turned` alanı yoksa false. Veritabanı göçü gerekmez.
- K4. Ölçüler tek yerde: `packages/rules/src/base2d/grid.ts` `SHAPES` (dikdörtgen olanlar). Tablo dışındaki her şey
  eski kare `footprint` değerini kullanır.
- K5. Kare binalarda savaş simülasyonu aynı sonucu verir (mevcut siege testleri regresyon kanıtı). Bir bina
  ölçüsü değişince `BATTLE_ENGINE` artar (v3.6 → v3.7): eski tekrarlar (replay) "yeniden oynatılamaz" olur, yanlış oynamaz.
- K6. Model: döndürülmemiş binada modelin uzun kenarı x yönündedir; döndürülünce model 90° döner.
- K7. Döndürme düğmesi: seçili ya da yerleştirilmekte olan dikdörtgen binada. Döndürülmüş hâli, merkezine en yakın
  yerde sığıyorsa döner; sığmıyorsa alan kırmızı yanar ve hiçbir şey gönderilmez.
- K8. İlk dikdörtgen bina: Filo Hangarı 4x3 ("pist gibi"). Eski 4x4'ün içine sığar: mevcut üsler geçerli kalır.
  Hangar modelinin pist hâli gelince modeli 4x3'e oturur; o güne kadar mevcut model 4x3'e sığdırılır.

## Fazlar (adım → doğrulama)

- F1 Kurallar: `shapeOf`/`spanOf`, `validateLayout`, `deployMask`, `canLeave`, şablon üsler, `placeNew`/`moveItem`/
  `moveMany` + `turned`, komutlar. → rules testleri: dikdörtgen çakışma, sınır, döndürme, eski kayıt.
- F2 Savaş: `SiegeBuilding.size` → `w`,`h`; flow/ways/units/battle/drops. → mevcut siege testleri aynen yeşil +
  dikdörtgen binaya yol bulma/menzil testi.
- F3 Sunucu: place/move/layout gövdelerinde `turned`. → route testleri, kötü girdi.
- F4 Web: sahne öğeleri `w`,`h`, taşıma, yerleştirme, seçim alanı, döndürme düğmesi, model dönüşü, savaş görünümü.
  → web testleri + `tools/visual.mjs` / lab ekran görüntüsü 350 px.
- F5 Filo Hangarı 4x3 + motor sürümü + hangar modeli 4x3'e. → tüm testler, görsel kontrol.

## Defter

- 2026-12-11: Ölçü kullanan yerler: rules 7 dosya (grid, templates, doc, ops, siege2d setup/flow/ways/units/battle/
  drops), web ~15 dosya. Çalışma ağacında başkasının commit'lenmemiş değişiklikleri var (doc, ops, siege2d
  types/setup/units/battle/defenses/traps, V2Shell, ParkedFleet, SiegeLayer, shopModel, v2Commands): yalnız kendi
  parçalarımı commit'le (HEAD + benim yamam).
- Kenar uzaklığı yardımcıları (`edgeDistSq(x, y, bx, by, bw, bh)`) zaten dikdörtgen alıyor.
- Model `half` oyunda ölçek için kullanılmıyor; intake `fit` uzun kenarı `tiles - EDGE` yapıyor.
- Hangar 4x3 olunca siege sonuçları değişti (yalnız bu yüzden; SHAPES'i kapatınca bit-bit aynı). Muhafız gevşeme
  sınırında titriyordu: `GUARD_SLACK` kenarına kadar geri çekiliyor. `BATTLE_ENGINE` v3.7, golden'lar güncellendi.
- Park çemberleri hangarın uzun kenarından ölçülür (1.35 karo): iki sıra 3 karoya sığar.
- Pipeline: `qc.SPANS` dikdörtgen karoları tutar; `intake.fit` iki kenara birden sığdırır, `check` her kenarı ayrı
  ölçer. Model listesine `deep` (arka yarı derinlik) eklendi; döndürülmüş binanın modeli `modelTurn` ile 90° döner.
- Durum: F1–F5 bitti. Hangar modeli şimdilik eski model 3.8x2.8'e sığdırılmış hâli; yeni pist modeli gelince değişir.
