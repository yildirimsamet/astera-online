# Meydan odak emri + kesintisiz kuşatma geçişi — plan (2026-12-15)

Kaynak: `docs/savas-review-2026-12-15.md` A1 ve A3. Owner kararları (2026-12-15):

- **Meydanda sınırlı odak emri.** Owner "Sınırlı odak emri (Önerilen)" seçeneğini seçti. Bu, 2026-12-06 tarihli "meydanda filolar kendi savaşır" kararını değiştirir. Belge `docs/meydan-kusatma-plani-2026-12-06.md` olduğundan değişiklik bu dosyada not edilir.
- **Sahne:** Savaş gezegende geçer; bugünkü yapıya benzer.
- **Geçiş:** Savaştan sonra filo üsse ilerler. Meydandan kuşatmaya geçiş kesintisiz olur; oyuncu bunu ikinci bir aşama olarak değil, savaşın devamı olarak hisseder.

El kitabı ilkeleri:
- DS (adil telegraf).
- GF-01/02 (girdi ve tepki).
- UI-01 (kendini açıklayan kontrol).
- AN-03 (geçişler).

## Kurallar (rules)

| # | Ölçüt (her biri bir test) |
| --- | --- |
| R1 | `FocusCommand { tick, ships, foes }`. `ships`: kendi filo indeksleri. `foes`: savunan filo indeksleri. `isFocusCommand` bunu ayırt eder (`'foes' in c`). |
| R2 | `validateBattle`: `ships` ve `foes` boş olamaz, tekrar edemez, aralık dışında olamaz. Bir savaşta en fazla `FIELD_FOCUS_MAX = 3` odak emri olur. İki emir arasında en az `FIELD_FOCUS_GAP_S = 6` sn olmalı. İhlaller şu kodlarla reddedilir: `BAD_FOCUS`, `TOO_MANY_FOCUS`, `FOCUS_TOO_SOON`. |
| R3 | Emir yalnız FIELD fazında uygulanır; sonrasında yok sayılır. Yalnız canlı, saldıran ve tamirci olmayan (`move !== 'SUPPORT'`) gemiler emri alır. |
| R4 | Odaklı gemi, `foes` grubundaki en yakın, görünen ve canlı gövdeyi hedefler. Grubun tamamı ölünce odak düşer (`focus = []`) ve gemi filo zekâsına döner. Grup canlı ama görünmüyorsa (gizlenme) normal seçime döner, odak korunur. **Değişti (owner, 2026-12-22):** gruba giderken menziline giren düşmana ateş eder; hedefi ve yönü değişmez, grup menzile girince ona ateş eder. Görünmez Suikastçı yolda ateş etmez, ilk vuruşunu gruba saklar. |
| R5 | Odak emri olmayan savaşlarda sonuç birebir aynıdır: mevcut testler ve KM turnuva kapısı değişmez. |
| R6 | Aynı komutlarla `runBattle` her seferinde aynı sonucu verir. |

## Sunucu

| # | Ölçüt |
| --- | --- |
| S1 | `routes/v2/raids.ts` Zod şeması odak emrini kabul eder. Sınırlar: `foes` en fazla 40, `ships` en fazla 400. |

## Web

| # | Ölçüt |
| --- | --- |
| W1 | FIELD fazında emir hakkı varken: kendi gemine dokunmak, onu ve yakınındaki aynı tipleri seçer. Karta dokunmak, o tipin tamamını seçer. Düşmana dokunmak, onu ve yakınındaki aynı tipleri hedef yapar ve emri gönderir. |
| W2 | Seçim halkası yalnız emir verilebilirken görünür. Hak bitince veya bekleme süresindeyken görünmez. Bu, owner'ın 3. hata kuralının devamıdır. |
| W3 | HUD'da kalan emir sayısı ve bekleme halkası görünür. Hedeflenen düşman grubunun üstünde hedef işareti ve odak çizgisi olur. |
| W4 | A3, kesintisiz geçiş: Meydanın bitişinde "Siege" yazısı ve sert kamera kesmesi kalkar. Kamera, filoyu takip ederek üsse süzülür. Kart tepsisi ve saat aynı kalır; yalnız hedef değişir. |

## Not defteri

- 2026-12-15: Meydandaki her filo indeksi tek bir gemidir (`BULWARK ×4` dört ayrı indekstir). Bu yüzden "grup" bir indeks listesidir.
- 2026-12-15: Kuşatma emri (`OrderCommand`) `building` alanını taşır, odak emri `foes` alanını. Tip ayrımı alan adına göredir.
- 2026-12-15: Motor sürümü değişmez. Eski kayıtlarda odak emri olmadığı için tekrar oynatma aynı kalır (R5).
- 2026-12-15: Commit'ler: kurallar ve sunucu `8f5d8fd7`, dokunma W1–W3 `19294211`, geçiş W4 `9bc3685e`. Tümü uygulandı ve 350 px'te ekranda doğrulandı.
- 2026-12-15: Grup, dokunulan gemiyle aynı türden olan ve ona `FOCUS_KIN = 6` karo içinde duran gemilerdir. Destek gemileri (`move === 'SUPPORT'`) odak emri almaz.
- 2026-12-15: W4'te giriş sırasında kamera her 4 tick'te bir filonun ortasından üsse doğru süzülür. Yatma hareketi tek bir dönüştür ve giriş süresi boyunca sürer (`turnSpan`).
- Açık: 3 emir ve 6 sn değerleri playtest'le ayarlanacak (owner).
