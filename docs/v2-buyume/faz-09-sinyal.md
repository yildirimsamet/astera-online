# Faz 9: Radarla netleşen sinyal

**Oyuncunun yaşayacağı an:** Galaksiye bakar, üssünün yakınında bir işaret atıyor: "Bilinmeyen sinyal · 1 sa 40 dk". Kazıcısını yollar mı, asteroide mi gönderir? Radarı 2. seviyeye çıkınca aynı işaretin yüzü değişir: "Yakıt tankı". 4. seviyede sayı da yazar: "28 döteryum".

**Neden:** Radar bugün yalnız uyarır; yükseltmenin görünen bir karşılığı yok. Galakside ise baskın ve asteroit dışında gidilecek yer yok. **Oyuncuyu daha sık döndüreceği varsayımdır;** yayından sonra sinyale gidiş sayısıyla ölçülür.

**Owner kararı (2026-12-26):** Radar seviyesi sinyali netleştirir: "önce 'bilinmeyen', sonra türü, sonra miktarı".

## 1. Ne yapılacak
1. Radar İstasyonu olan her üssün yakınında ara sıra bir sinyal belirir. Yalnız sahibi görür.
2. Radar seviyesi ne bildiğini belirler: 1 bilinmeyen, 2–3 türü, 4 ve üstü miktarı da.
3. Kazıcı gider, bulduğunu getirir. Kazıcı sinyaldeyken madende değildir: seçim budur.

## 2. Nasıl yapılacak
**Eski parçalar.** Tablo (`unknown_signals`, `unknown_signal_state`), dört kuyruk olayı, galaksideki işaret ve uçuş çizimi v1'den durur ve v1 kipinde aynen çalışır. v2'nin kendi kuralı ve servisi olur: `packages/rules/src/base2d/signal.ts`, `services/v2/signal.ts`. v1 ödül tablosu, gemi şartı (savaş gemisi + kurye), radyasyon ve enerji ödülü v2'ye taşınmaz.

**Belirme.** Radar 1. seviye bitince ilk sinyal 2–10 dakikada; sonra 2–4 saatte bir. Ömrü 2 saat. Aynı anda bir açık sinyal. Yer: ana üsten en az 400 birim, uçuşu tek yön 4–12 dakika olacak uzaklıkta (Kazıcının hızıyla ölç ve sayıyı seç). Sessiz Uzay'daki üste belirmez.

**İçindekiler** (sinyal doğarken sunucu tohumundan bellidir; miktar kalkıştaki iskelenin bir ambarına oranla hesaplanır):
| Tür | Pay | Getirdiği |
| --- | --- | --- |
| Kargo | %45 | alaşım + kristal, bir ambarın %80–160'ı |
| Yakıt tankı | %25 | roketin taşıdığı döteryumun %40–100'ü |
| Terk edilmiş gemi | %15 | üssün üretebildiği türlerden 1 hasarlı gemi; hangarda yer yoksa üretim bedelinin %30'u kadar kaynak |
| Boş yankı | %15 | hiçbir şey; Kazıcı boş döner, zarar görmez |

Ortalama getiri bir maden uçuşuna yakın olmalı: test KM2–KM7 için ortalamayı bir ambarın %70–110'u arasında tutar. Türü bilen oyuncu boş yankıya gitmez; radarın karşılığı budur.

**Bilgi sunucudadır.** Cevapta yalnız radarın gösterdiği alanlar bulunur: `kind` 2. seviyeden, `amount` 4. seviyeden önce hiç gönderilmez. Radar yükselince açık sinyal hemen netleşir (seviye okurken bakılır, sinyale yazılmaz).

**Uçuş.** `POST /api/v2/signals/:id/launch` ve `/recall`. Kazıcı `unknown-signal:<id>` konumuna alınır; asteroit uçuşunun dinlenme ve "Kazıcı evde mi" kuralları iki yolda da aynı sayılır. Dönüşte `landOnBase`. Uçuş yuvası ve yakıt maden uçuşundaki gibidir. Uçuş, öbür uçuşlar gibi galakside görünür; ne taşıdığı başkasına söylenmez.

**Ekran**
- *İşaret:* var olan `UnknownSignals`; yanındaki yazı bilinen kadar: "Bilinmeyen sinyal", "Yakıt tankı", "Yakıt tankı · 28". Türün simgesi var olan kaynak, gemi ve sinyal simgeleridir.
- *Kart (`FocusPanel` yüzü):* ne bilindiği, kalan süre, uçuş süresi, "Kazıcıyı gönder". Radar yetmiyorsa tek satır: "Radar 2: türünü gösterir" veya "Radar 4: miktarını gösterir". Kazıcı dışarıdaysa ne zaman döneceği yazar.
- *Üs:* Radar İstasyonunun kartı seviyenin ne gösterdiğini söyler; yükseltme satırında sonraki seviyenin kazancı yazar.
- *Sonuç:* Kazıcı varınca kısa haber: "Sinyal: yakıt tankı, 28 döteryum yolda" veya "Sinyal boş çıktı". Haberler listesine yazılır, bildirim gitmez.
- *İlk sinyal:* işaretin yanında bir kez tek cümle: "Radarın bir sinyal buldu. Kazıcını gönder, içinde ne olduğunu gör."

## 3. Nelere dikkat edilecek
- v2 işçisi v1'in dört sinyal olayını ve onarım taramasını bugün çalıştırmıyor (`V2_EVENT_KINDS`, `loop.ts`). v2 için açılırken v1 tarafı değişmez.
- Şu an Radar'ı olan üsler yayından sonra kendiliğinden başlar: sınırlı ve tekrar edilebilir bir doldurma, ilk sinyaller 0–2 saate yayılır.
- `baseMiningDockLevel` ve üs kaydı (`base.ts`, eksik Kazıcıyı tamamlayan satır) sinyaldeki Kazıcıyı yok sanıp ikincisini vermemeli.
- Kural sürümü: yanıt eski istemcide işaret çizdirmemeli veya bozmamalı. Eski istemci bugün v2'de bu yolu soruyor mu, ne çiziyor, önce bak.

## 4. Nereler etkilenecek
Kurallar: `base2d/signal.ts`. Sunucu: `services/v2/{signal,base}.ts`, `services/mining.ts` (Kazıcı evde mi), `routes/v2/`, `worker/{engineMode,handlers,loop}.ts`, `traffic.ts`, şema ve migration gerekiyorsa. Web: `UnknownSignals`, `FocusPanel` veya sinyal kartı, `GalaxyView`, Radar kartı, `v2Schemas`, 6 dil, Wiki, `docs/game-design.md`.

## 5. Gözden kaçmaması gerekenler
- Geri çağrılan Kazıcı eli boş döner ve sinyal kapanır; süresi yolda dolan sinyal kaçmaz.
- Radar yıkılamaz ve seviyesi düşmez; yükseltilirken eski seviyesi geçerlidir.
- Depo doluysa sığmayan kaynak kaybolur ve kart kalkıştan önce ne kadar yer olduğunu söyler (asteroitte olduğu gibi).
- Terk edilmiş gemi indiğinde hangar dolmuşsa kaynağa döner; oyuncu nedenini görür.
- Faz 8'in "2 maden uçuşu" işi sinyal uçuşunu saymaz.
- Faz 2'nin kartı ve otomatik saldırı Kazıcıyla ilgilenmez; öyle kalsın.

## 6. Testler (önce kırmızı)
- Kurallar: paylar, sınırlar, KM2–KM7 ortalaması, aynı tohum aynı içerik, radar seviyesine göre görünen alanlar (tablo).
- Sunucu: 1. seviyede cevapta tür ve miktarın hiç olmaması; yükseltince görünmesi; ilk ve sonraki belirme; ömür; tek açık sinyal; kalkış, varış, dönüş; geri çağırma; Kazıcı aynı anda iki yerde olamaz (eşzamanlı iki istek: biri maden, biri sinyal); hangar dolu; Sessiz Uzay; işçinin geç kalması; başkasının trafiğinde içerik yok; v1 kipi değişmedi.
- Web: işaretin üç yüzü, kartın satırları, Kazıcı dışarıdayken, eski sunucu yanıtı.

## 7. Bitti sayılması için
- Testler, üç alanda typecheck, lint temiz; yerelde bir sinyal baştan sona (1., 2. ve 4. seviye radarla).
- Ekranlar 350 px TR: işaretin üç yüzü, kart (1., 2., 4. seviye), Kazıcı dışarıda, sonuç, Radar kartı; DE kart.

**İlkeler:** DF-12 seçim gerçek bir ödünleşim olsun (maden mi, sinyal mi); IN bilgi satın alınan bir şeydir. Hüküm yok: kart "gitmeye değer" demez.
