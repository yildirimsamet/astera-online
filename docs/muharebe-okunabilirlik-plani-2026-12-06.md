# Savaş okunabilirliği planı — 2026-12-06

Owner 2026-12-06: "Savaşta cümbür cemaat tüm gemiler birbirine giriyor, ortada birikme oluyor, ne olduğu anlaşılmıyor."
"combat-v4 lab'ı (`?lab=1`) bile daha eğlenceli, ne olup bittiği daha anlaşılır; gemilerin ne işe yaradığını
görebiliyorsun; farklı taktiklerin savaşın yönünü değiştirdiğini anlayabiliyorsun." Owner: "İş sende, kararlar sende."
Bu belge analiz + karar + uygulama defteridir. Her fazın sonunda durum satırı güncellenir.

## 1. Ölçüm (2026-12-06, `feat/astera-v2` 0384a0e0)

Betik: km5 üssü, tek noktadan 15 gemi (6 Nişancı, 2 Kalkan, 3 Sürü = 15 dron, 2 Bombacı, 2 Avcı), seed 11.
"Çakışan" = iki geminin merkezleri arası < 0,8 × ortalama çizilen genişlik (kanatlar biraz binebilir, gövde binmez).

| an | canlı | çakışan gemi (bugün) | çakışan gemi (yalnız K1 boyları, motor aynı) | tek hedefteki en kalabalık | motorda en yakın iki gemi |
|---|---|---|---|---|---|
| 5 s | 20 | 19 | 17 | 14 | 0,25 karo |
| 10 s | 18 | 17 | 16 | 11 | 0,30 karo |
| 20 s | 14 | 12 | 12 | 6 | 0,52 karo |

Sonuç: boyları küçültmek tek başına yetmiyor (çakışan çift sayısı yarıya iniyor, gemi sayısı inmiyor); motorun
gemiyi gövdesi kadar yer kaplayan bir cisim sayması ve hedef çevresine dağıtması şart.

Çizilen genişlik (karo): Sürü dronu 2,25 · Avcı/Nişancı 4,25 · Suikastçı 4,6 · Mızrakçı 4,5 · Bombacı 4,75 ·
Tamirci/Muhafız/Girdap 5,0 · EMP 5,25 · Kalkan 5,5. Binalar 2–4 karo (Komuta Merkezi 4). Menziller (Sv1):
Sürü 0,4 · Suikastçı 0,6 · Girdap/EMP 0,5 · Kalkan/Avcı 1 · Muhafız 2,5 · Bombacı 3 · Nişancı 3,5 · Tamirci 4,5 · Mızrakçı 5.

Oyun ekranı (350×740, `practice=km5`): gemiler üssün üçte biri kadar bir kütle olarak bir noktada toplanıyor,
roket (9 karo) bırakma noktasının ortasında görüşü kapatıyor; 20. saniyede savunmaların çoğu düşmüş.

## 2. Kök nedenler (sırayla)

1. **Ölçek uyumsuzluğu.** Motor gemiyi 0,6–1,1 karoluk bir cisim sayıyor (`ways.ts` `ROOM` 0,3–0,55 yarı genişlik),
   ekran 2,25–5,5 karo çiziyor (`shipLook = SHIP_BODY × 2 × 1,25`). Gemi menzilinden büyük. İstemcinin ayırması
   (`crowd.ts`) en fazla 1,6 karo kaydırabiliyor; 5 karoluk gövdeyi ayıramaz, sadece gemiyi motorun yerinden koparır
   (ateş gövdeden değil boşluktan çıkar). 2026-12-05'te gemileri 2,5× büyütmek bunu katladı.
2. **Hedefte yer yok.** Menzile giren her gemi bulunduğu yerde duruyor; aynı binaya gelenler aynı yaya yığılıyor.
   CoC de böyle ama orada birlik 1 karo, bina 3–4 karo, alan cezalandırıyor (Havan, Büyücü).
3. **Taşma yok.** Herkes en yakın binayı seçiyor (5. saniyede 20'nin 14'ü tek hedefte); bina dolsa da gelen gelir.
4. **Rol görünmüyor.** Hepsi aynı hareket: en yakına uç, dur, ateş et. Lab'da 4 hareket var (CHARGE, HOLD_RANGE,
   FLANK, SUPPORT), Kalkan ateşi üstüne çekiyor (Taunt), Tamirci "+13" yazıyor, Girdap alanı görünüyor.
5. **Taktik kararı az.** Lab'da diziliş (Standart, Arka Koruma, Kanat Kıskacı, Üst Kanca) sonucu görünür biçimde
   değiştiriyor. Bizde karar: hangi gemi, nereye, ne zaman, hangi kapsül.

Fizik motoru yok, gerekmiyor. Araştırma (agy, `~/Desktop/Coding/MyProjects/astera-agy/R1-report.md`): çıkmış
RTS/üs-saldırı oyunlarının neredeyse hiçbiri RVO/ORCA kullanmıyor; kullandıkları: ızgarada basit itme + menzilde
durma + ateş edenin itilmemesi (SC2 "push priority") + hedef çevresine dağılma (CoC çevre karoları, Boom Beach menzil
halkaları) + taşma (CoC "3 en yakın" kuralı). Uçan birimin gerçek yeri gölgesidir (CoC); can barı yalnız hasarlıda.

## 3. Kararlar (owner yetki verdi 2026-12-06; teslimde raporlanır)

- **K1 Tek boy tablosu.** `SHIP_SIZE` (karo, çizilen genişlik) kurallar paketinde; motorun cismi
  `ROOM = 0,42 × SHIP_SIZE`, istemci aynı sayıyı çizer. Değerler (bina 3 karo ölçü):
  Sürü dronu 1,05 · Avcı 1,8 · Nişancı 1,9 · Suikastçı 1,9 · Mızrakçı 2,1 · Bombacı 2,2 · Tamirci 2,3 ·
  Girdap 2,4 · EMP 2,4 · Muhafız 2,5 · Kalkan 2,7. (Bugünün ~0,47×'i; 2026-12-05 öncesinin ~1,2×'i.)
  Bedel: owner "gemiler büyük olsun" demişti; büyüklük hissi gölge, kenar ışığı, motor izi ve yakınlaştırmayla korunur.
  Ölçek uyumu olmadan hiçbir ayırma yöntemi okunur savaş vermez.
- **K2 Hedef çevresinde yer (motor).** Menzile giren gemi binanın çevresinde, menzil mesafesinde bir **yer** alır:
  önce kendi geldiği yönde, doluysa iki yana en yakın boş yer. Yerler arası en az iki cismin `ROOM` toplamı. Duvara
  bağlı gemi duvarın ardında yer almaz; uçamayan gemi kapalı karoya konmaz.
- **K3 Taşma (motor).** Bina seçerken en yakın 3 ulaşılabilir binaya bakılır; çevresinde yer kalan ilkine gidilir
  (CoC "3 kuralı" + kapasite). Hiçbirinde yer yoksa en yakına (bugünkü davranış).
- **K4 Yerindeki itilmez (motor).** Yerini almış ve menzilindeki gemi, yoldan geçenlerce itilmez; ayırma yalnız
  hareket edenlere uygulanır.
- **K5 İstemci ayırması kalkar.** Çizilen konum = motorun konumu (adımlar arası yumuşatma, `drawnAt`). Yükseklik
  katmanları ve hafif salınım kalır. Ateş burnundan çıkar, çünkü burun motorun yerindedir.
- **K6 Motor sürümü v2.4.** Eski baskınlar tekrar izlenemez (mevcut `replayable: false` yolu). Denge kayması ölçülüp
  raporlanır (yıkım %, yıldız, süre, ganimet; km5 + 2 şablon üs; önce/sonra).
- **K7 Sunum (istemci).** Her geminin altında sert kenarlı zemin gölgesi; rol hareketleri (≤0,35 karo, saldırı
  ritmine bağlı): Sürü dronları yerinin çevresinde döner, Bombacı vuruşta dalıp çıkar, Avcı/Suikastçı yana kayar,
  Nişancı/Mızrakçı geri teper; Tamirci "+N" yazar. Roket savaşta 0,6× (≈5,4 karo).
- **K8 Rol davranışı (motor, ölçülerek).** Kalkan ateşi üstüne çeker: menzilinde Kalkan olan savunma onu seçer.
- **K9 Taktik: Hedef İşareti.** Savaşta 3 hak: bir binaya dokun → 12 karo içindeki saldıran gemiler (tamirci ve
  muhafız hariç) o binaya yönelir, bina düşene dek. Komut olarak kaydedilir (sunucu doğrular, tekrar izlemede oynar).
- **K10 Yoldaki gemiler ayrı katmanda (2026-12-06, F2 sonrası).** Motorda yürüyen gemiyi yerindekinin çevresinden
  dolandırmak (yan adım) ölçümde daha kötü çıktı (5 s'de 24/24, kilitlenme). Ölçüm ayrıca çakışmaların yarısının
  farklı hava katmanlarında (sıçrayan yüksek, diğerleri alçak) olduğunu, ekranda hiç binmediğini gösterdi. Karar:
  yerine yürüyen gemi +1,1 karo yüksekte uçar, yerinde iner (CoC'de birlikler yolda üst üste geçer). Ölçü: aynı
  katmanda, yerinde duran gemiler arası çakışma ≤ %10, her an.
- **Sonra:** baskınların kısa ve ölümcül olması (owner: "en sona kalsın").

## 4. Fazlar ve başarı ölçütleri

| Faz | İş | Ölçüt | Durum |
|---|---|---|---|
| F1 | K1–K6 | km5 betiğinde 5/10/20 s'de çakışan gemi ≤ %10 (tanım §1); tek hedefte ≤ yer kapasitesi; yerindeki gemi geçenlerle < 0,05 karo kayar; duvar ardına yer yok; tohum başına aynı karma; 60 gemi × 40 s adımlama süresi raporda | ✅ cd418ff7: çakışan 20. s 12/14 → 0/11; ilk 10 s hâlâ 17/23 (yola çıkan konvoy) → F2; denge ±5 puan yıkım, km5 tam filo 0,3–1,5 s daha uzun |
| F2 | K7 + açılış hücumu (yürüyen gemi yerindekinin çevresinden dolanır, aynı noktaya bırakılanlar sarmalda iner; v2.5) + gölge + rol hareketi + tamir sayıları | 5/10/20/30 s çakışan ≤ %10;: her gemi ayrı okunur, gölgesi altında, rolü hareketinden belli | ajanda (F2 + F2b: sarmal iniş, gölge, rol hareketi, +N; K10 yol katmanı) |
| F3 | P9, P10 (owner listesi 12-05 gece) | kendi brifleri | — |
| F4 | K8 | Kalkanlı baskında savunma ateşinin ≥ %60'ı Kalkana; denge raporu | — |
| F5 | K9 | işaretli binaya yönelme testi; sunucu reddi (4. hak, yok bina); tekrar izleme aynı | — |

Uygulama alt ajanla (sonnet high), her faz bir brif; ben kabaca bakar, commit'lerim; en sonda ayrıntılı inceleme.
