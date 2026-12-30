# Faz 2: "Sıradaki hedef" kartı

**Oyuncunun yaşayacağı an:** Öğretici biter, hoş geldin hediyesi kapanır ve iki başparmağın arasında tek bir satır belirir: "Fırlatma Rampası kur". Dokunur, bina elindedir. Rampa bitince satır değişir: "İlk akınını yap". Dokunur, galakside hedefin önündedir. Oyuncu hiçbir an "şimdi ne yapacağım?" demez.

**Neden:** Öğreticiyi bitirmiş 41 KM1 komutanının 28'inde Fırlatma Rampası yok, yani hiç akın yapamıyorlar; hepsinin gemisi var, 19'unun alaşımı rampaya yetiyor. Kimse onlara rampayı söylemiyor.

## 1. Ne yapılacak
Üs ekranında, Ordu ile İnşa Et arasında tek kart. O anki hedefi, nedenini ve durumunu gösterir; dokununca oyuncuyu işin başına götürür. KM3 olunca kart bir daha gelmez.

## 2. Nasıl yapılacak
**Hedefi bulan saf fonksiyon:** `apps/web/src/v2base/nextGoal.ts`. Girdi: yerleşmiş üs belgesi, ödül ilerlemesi (`useRewards`), hazır gemiler, dışarıdaki filo, dünyalar, saat. Çıktı: tek hedef veya `null`. Sunucuya yeni bir şey eklenmez.

**Sıra** (ilk karşılanmayan ve şu an yapılabilen gösterilir):
1. **Ödül hazır:** `RAID:1`, `MINE:1`, `PROBE:1` veya `CORE:2` alınabilir durumdaysa kart ödülü karttan verir (`useClaimReward`, kaynaklar üst bara uçar). Yeni ödül yoktur; hepsi bugünkü zincirlerin ödülüdür.
2. Eksik temel bina: Rafineri, Kristal Çıkarıcı, Tersane, Filo Hangarı (öğreticiyi atlayanlar için).
3. **Fırlatma Rampası.**
4. **Alaşım Deposu**, sonra **Kristal Deposu** (ganimet depoya sığmazsa yanıyor; ilk baskının ödülü de kristal deposunu doldurur).
5. **Filo:** evde savaşabilir gemi 5'ten azsa ve eğitimde gemi yoksa Ordu açılır (3 gemiyle ilk baskın kaybedildi, 5 ve 6 gemiyle kazanıldı; oynanış denemesi, 2026-12-26). Hangar sağlam gemilerle doluysa ve yenisi üretilemiyorsa 5'ten az gemiyle de sıradaki hedefe, ilk baskına geçer.
6. **İlk akın:** `RAID` ilerlemesi 0 ise. Dokununca galakside en yakın açık KM1 terk edilmiş üs (`neutralBase.km === 1`, dinlenmiyor); yoksa en düşük seviyeli açık olanların en yakını. `game.showWorld(id)`. Kart ilk yıldıza kadar kalır; yenilgiden sonra öneri yazmaz.
7. **Kazı Rıhtımı**, sonra **ilk maden:** `MINE` 0 ise galakside en yakın asteroide gider (`GalaxyView` içindeki var olan odak isteği).
8. **Radar İstasyonu**, sonra **ilk sonda:** KM2'de, `PROBE` 0 ise en yakın terk edilmiş üsse gider.
9. Komuta Merkezi'nin beklediği diğer binalar (`ccBlockers`), ucuzdan pahalıya.
10. **Komuta Merkezi 2**, KM2'de **Komuta Merkezi 3**: binayı seçer.

**Süren iş sırayı tıkamaz:** kurulmakta olan bina atlanır ve sonraki yapılabilir hedef gösterilir. Yapılabilecek hiçbir şey kalmadıysa süren iş geri sayımıyla görünür. Filo dışarıdayken 5 ve 6 atlanır.

**Durumlar**
- *Hazır:* başlık ve tek satır neden.
- *Kaynak eksik:* neden yerine `640 / 1.000` ve kaynak ikonu, kartın alt kenarında ince dolum çizgisi. Rampa ve gemi hazırsa dokunmak akın hedefine götürür, değilse binanın yerini gösterir. Kart "akın yap" diye öğüt vermez, yalnız eksiği söyler.
- *Dronlar meşgul:* en erken boşalacak dronun geri sayımı; dokununca dron listesi.
- *Sürüyor:* geri sayım; dokununca bina seçilir.
- *Ödül hazır:* başlık "Ödülün hazır", altında miktarlar; dokunmak alır.

**Metin (TR, diğer dillerde aynı anlam):** üst etiket "SIRADAKİ HEDEF".
| Hedef | Başlık | Neden |
| --- | --- | --- |
| Rampa | Fırlatma Rampası kur | Filon ganimeti onun roketiyle taşır |
| Alaşım Deposu | Alaşım Deposu kur | Ganimete yer açılır |
| Filo | Filonu kur | Akına çıkacak gemi kalmadı |
| İlk akın | İlk akınını yap | Terk edilmiş bir üs, uçuş 1 dakika |
| Kazı Rıhtımı | Kazı Rıhtımı kur | Asteroitlerden alaşım ve kristal gelir |
| İlk maden | İlk kazını başlat | En yakın asteroit seni bekliyor |
| Radar | Radar İstasyonu kur | Saldırmadan önce üssün içini gösterir |
| İlk sonda | İlk sondanı gönder | Üste ne olduğunu gör, kararını öyle ver |
| Diğer binalar | {{bina}} kur | Komuta Merkezi bunu bekliyor |
| KM | Komuta Merkezi'ni yükselt | Yeni binalar ve gemiler açılır |

Uçuş süresi yalnız `quickRaids` 0'dan büyükse yazılır (Faz 1 bu alanı üs görünümüne ekliyor: `quickRaids: z.number().int().min(0).max(3).optional()`, yoksa 0 say). Bina adları `base2.items` anahtarlarından gelir. Radarın ne gösterdiğini koddan doğrula; yanlışsa cümleyi düzelt.

**Görünüm**
- Yer: `.v2-base__start` hizası; alt kenarı Ordu ve İnşa Et ile aynı. 350 px'te iki karonun arasına sığar (yaklaşık 215 px geniş, en çok 56 px yüksek); 1440'ta en çok 320 px.
- Yapı: solda hedefin kendi resmi (bina resmi, ordu, ödül kutusu) 38 px; ortada 10 px etiket, 13 px başlık (en çok 2 satır), 11 px neden; sağda ok. Malzeme kitin koyu, kesik köşeli levhası, `self` tonu. Kehribar İnşa Et'in rengidir; yalnız ödül hazırken kart `action` tonuna geçer.
- Kitte karşılığı yoksa `GoalCard` olarak `game-ui`'ye eklenir, galeride bütün durumlarıyla gösterilir.
- Hareket: üs ısındıktan sonra alttan 280 ms'de yerine oturur. Hedef tamamlanınca kartın üstüne bir onay damgası basılır (yaklaşık 0,9 sn, ses ve titreşimle), sonra yeni hedef gelir. Sayfa ilk açıldığında damga basılmaz. Ödül hazırken resim arada bir sarsılır; ışık, hale ve nabız yok.

## 3. Nelere dikkat edilecek
- Kart yalnız üs sakinken (`calm`) görünür. Öğretici, saldırı alarmı, "Üretimi başlat" düğmesi (aynı yerdedir), yerleştirme, düzenleme ve açık sayfa varken görünmez. Kayıt öncesi deneme üssünde hiç yoktur.
- Ödüller veya üs henüz yüklenmediyse kart beklemede kalır; yanlış hedef gösterip değişmez.
- Aynı hedefi iki yer aynı anda söylemesin: filon hedefin üstündeyken yukarıdaki emir şeridi konuşur, kart akını tekrar etmez.
- Ödül alma sunucuda sayılır; reddedilirse kart sessizce doğru hedefe döner.
- Hiçbir cümle zorluk, kazanma şansı veya taktik söylemez.

## 4. Nereler etkilenecek
`nextGoal.ts` (yeni), `V2Shell.tsx`, `BaseGame.tsx`/`baseGame.ts` (asteroide götüren küçük kapı), `GalaxyView.tsx` (yalnız odak isteği), `game-ui` (kart, galeri, stil), `v2base.css`, 6 dilde `base2.goal.*` anahtarları, `docs/ui-kit.md` (yeni parça satırı), testler. Sunucu ve kurallar değişmez.

## 5. Gözden kaçmaması gerekenler
- Bugün KM1–2 olan eski oyuncular: karışık durumda gelirler (rampasız KM2, hiç akın yapmamış KM2, filosu bitmiş). Sıra hepsinde anlamlı olmalı.
- Yer kalmadıysa `choose` "yer yok" der; kart takılı kalmasın.
- Galaksi açılınca hedef kartı Saldır düğmesi görünür hâlde açılmalı; oyuncu bir kez daha aramamalı.
- Öğreticinin son adımı hoş geldin hediyesidir; bildirim izni penceresi de o sırada sorulur. Kart pencerenin altında kalır, onunla yarışmaz.
- Almanca ve Fransızca başlıklar iki satıra sığmalı; Japonca satır kırılması bozulmamalı.
- Ekran okuyucu için kart tek düğmedir: etiket, başlık, neden ve durum birlikte okunur.

## 6. Testler (önce kırmızı)
- `nextGoal`: her satır için bir durum; süren işin atlanması; kaynak eksik; dronlar meşgul; filo dışarıda; ödül önceliği; KM3'te `null`; rampasız KM2; filosu bitmiş oyuncu; en yakın hedef seçimi (dinlenen ve KM2 üsler).
- Üs ekranı: kart ne zaman var, ne zaman yok (yukarıdaki liste); her hedefe dokunmanın sonucu; ödül alma ve reddi; damga yalnız geçişte.

## 7. Bitti sayılması için
- İlgili testler yeşil; web typecheck temiz; değişen dosyalarda lint temiz.
- Yerelde yeni hesapla öğreticiden KM2'ye kadar yalnız karta dokunarak ilerlenebildi. (KM1 üsleri Faz 1'de; bu dalda en düşük seviyeli üsse götürür.)
- Ekranlar 350 px TR: rampa, süren iş, kaynak eksik, ilk akın, ödül hazır, damga anı, KM2; ayrıca DE en uzun başlık ve 1440 bir ekran.

**İlkeler:** DF-04 ilk beş dakika, DF-10 her seferinde tek fikir, DF-03 iç içe hedefler, DI-01 sürtünmeyi zorluktan ayır.
