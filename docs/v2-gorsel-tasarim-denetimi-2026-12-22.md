# v2 görsel tasarım denetimi (2026-12-22)

**Sürüm:** `feat/astera-v2` `d5092285` (canlıdaki `4fc46120` ile aynı kod).
**Yöntem:** Yerel sunucu, 350×812 px, DPR 2, dokunmatik Chromium. Yeni oyuncu eğitiminin ilk 3 adımı ve KM 8 bir hesapla bütün paneller gezildi; bir baskın uçuştan sonuç ekranına kadar oynandı. Yazı boyutu, dokunma alanı ve kontrast ekrandan ölçüldü. Kod değiştirilmedi.
**Kanıt görselleri:** `out/v2-gorsel-denetim-2026-12-22/` (git dışı).

**Etiketler:** *Ölçüldü* = ekrandan veya koddan sayıyla doğrulandı. *Tasarım yargısı* = gerekçesi yazılı uzman görüşü; playtest kanıtı yoktur.

**Bakılmayanlar:** gerçek telefon (S22), kalabalık canlı galaksi, klan içi, savunma ve tekrar izleme, eğitimin 4–9. adımları, iOS, Japonca, satın alma akışı (yerelde satış kapalı).

## Kısa hüküm

Görsel kimlik güçlü ve tutarlı bir temel üstünde: boyalı metal çerçeve, lacivert zemin, amber ana düğme, 3D üs. Sorun "çirkin" olması değil. En önemli karar anlarında (dizilim, savaş, hedef seçimi, filo gönderme) ekran ya bilgiyi örtüyor ya da kendi kendisiyle çelişiyor.

| Alan | Not (10 üzerinden, tasarım yargısı) | Neden |
| --- | --- | --- |
| Görsel kimlik | 8 | Tek malzeme dili, tanınır ikonlar |
| Görsel cila | 7 | Bilgi/Yükselt ve sonuç ekranı iyi; üç yazı tipi ve hizalar bozuyor |
| Tutarlılık | 5,5 | Aynı eylem ve aynı değer farklı ekranda farklı |
| Hiyerarşi | 6 | Üs iyi; hedef kartı, yörünge ve ödüllerde yanlış şey öne çıkıyor |
| Okunabilirlik | 6 | Paneller iyi; ağaç 5,5–6 px, galaksi adları 7,7 px |
| Mobil kullanım | 6 | Dokunma alanları çoğunlukla 44 px; zıplayan sekme ve uzun kaydırma var |
| Savaş okunurluğu | 5 | HUD düşmanı örtüyor, taraf ayrımı küçük bir noktaya kalıyor |
| **Genel** | **6,5** | Yayında durabilecek kalitede, "premium" için ilk 8 madde şart |

## Kritik

### G-01 Dizilimde HUD düşman filosunu örtüyor · Ölçüldü
- **Nerede:** Savaş, dizilim aşaması. Görsel `01`, soldaki ekran.
- **Sorun:** Ganimet listesi, roket ve saat düşman sırasının üstünde duruyor. En az 7 düşman gemisi kısmen kapalı. "144.000" ile "1 dk 17 sn" birbirine değiyor. Kuşatmada da roket ikonu "12.387" sayısının üstüne biniyor.
- **Neden sorun:** Oyuncu gemilerini düşmanın dizilişine göre koyuyor. Kararın tek girdisi okunmuyor (UI-14).
- **Çözüm:** Dizilimde ganimeti tek satıra indir (`144K · 144K · 400`), roketi gizle, saati sağa al. Bu satırı koyu bir plakaya koy. `lineUpFrame` (`v2base/battleView.ts:372`) yerini oyuncunun arka sınırından hesaplıyor; düşmanın ön ve arka sırasını da `clear.top` altında tutacak şekilde uzaklaştır. Kuşatmada ganimet sütununa sabit genişlik ver.

## Yüksek

### G-02 Savaşta kimin gemisi olduğu zor seçiliyor · Tasarım yargısı
- **Nerede:** Meydan ve kuşatma. Görsel `02`.
- **Sorun:** Gövde rengi gemi türünü anlatıyor; iki tarafta da aynı kırmızı, beyaz ve turuncu gemiler var. Taraf bilgisi birkaç piksellik mavi veya kırmızı noktada ve ince can çubuğunda.
- **Neden sorun:** Savaş karışınca göz önce büyük rengi okur. Kırmızı Avcı "düşman" gibi görünür. Kırmızı ve maviye dayanan küçük işaret, renk körü oyuncuya şekil farkı da vermez (UI-01, XAG 102).
- **Çözüm:** Türün gövde rengini koru, tarafı zemine yaz: düşmanın altına kırmızı kesik köşeli taban, seninkine camgöbeği yay. Motor izini de taraf rengine al. Noktayı düşmanda baklava, sende daire olarak bir kademe büyüt. Yumuşak hale kullanma.

### G-03 Kuşatma kamerası üssü kenardan kesiyor · Ölçüldü
- **Nerede:** Kuşatma açılışı. Görsel `01`, ortadaki ekran.
- **Sorun:** Üssün sağ köşesi ekran dışında kalıyor, ekranın alt yaklaşık %37'si boş zemin.
- **Neden sorun:** Kamera boşluğu gösterirken savaşın bir kısmı görünmüyor. Oyuncu ilk saniyeyi kamerayı düzeltmeye harcıyor.
- **Çözüm:** `siegeFrame` (`battleView.ts:391`) filo ile Komuta Merkezi'ni çerçeveliyor. Üssün dört köşesini de sınıra kat ve merkezi HUD ile şerit arasındaki boş alana al.

### G-04 Ordu'da sekmeler yer değiştiriyor · Ölçüldü
- **Nerede:** Ordu paneli. Görsel `03`.
- **Sorun:** Panel boyu içeriğe göre değişiyor. Sekme satırının yeri: Tersane ve Atölye 130 px, Kapsül 256 px, Ağaç 467 px, Tamirhane yaklaşık 588 px.
- **Neden sorun:** Aynı yere ikinci dokunuş panelin dışına düşüyor ve paneli kapatıyor. Denetim sırasında tam olarak bu oldu. Kas hafızası oluşamıyor (UI-12, Fitts).
- **Çözüm:** Sekmeli panellerde boyu sabitle. `Sheet` bunu zaten destekliyor (`fixedHeight` / `fill`); Ordu'da kullan. Kısa sekmede boşluğu içerik doldursun, sekmeler oynamasın.

### G-05 Hedef kartı kendisiyle çelişiyor · Ölçüldü
- **Nerede:** Galakside bir dünyaya dokununca. Görsel `04`, soldaki ekran.
- **Sorun:** İlk hâlde amber "Saldırı planla" açık, hemen altında tam genişlikte gri "Önce sonda gönder" var. Baskından sonra aynı kartta "Hiçbir bilgi yok", "Bilinen 2/3", "Buraya henüz sonda gitmedi", "Bilinmiyor" ve "Önce sonda gönder" birlikte duruyor. "Yağmalandı. 11 sa 48 dk sonra toparlanır." üç satır hâlinde düğmeye sıkışıyor.
- **Neden sorun:** Gri düğme aslında "Üssü incele"nin kilit nedeni (`ScoutScreen.tsx:39`), ama "saldıramazsın" gibi okunuyor. Tek bilgi beş kez söyleniyor ve biri yanlış görünüyor. Oyuncu az önce orada savaştı.
- **Çözüm:** Kilitli "Üssü incele"yi sonda düğmesinin yanında küçük, kendi adıyla göster. "Bilgi yok" durumunu tek satırda söyle. Yağma bekleme süresini düğmeden çıkarıp durum satırına koy; düğmede "11 sa 48 dk" kalsın.

### G-06 "+" gemi eğitmiyor, modül takıyor · Ölçüldü
- **Nerede:** Ordu, Tersane. Görsel `03`, soldaki ekran.
- **Sorun:** Her gemi kartının altında ortalanmış bir "+" var. Dokununca parça seçme penceresi açılıyor. Eğitim ise kartın kendisine dokunmakla başlıyor ve bunu söyleyen bir işaret yok. Üstteki 100 px'lik kesikli kutu (eğitim sırası) boşken adsız.
- **Neden sorun:** Türün alışkanlığında üretim kartındaki "+" adet artırır (Jakob yasası). Ekranın ana işi gizli, ikincil işi belirgin.
- **Çözüm:** Parça yuvasına modül (dişli/çip) silueti koy ve kartın köşesine al. Fiyat satırını basılabilir düğme gibi çiz. Boş sıraya Kapsül sekmesindeki cümlenin eşini yaz: "Sıra boş: bir gemiye dokun". Kutuyu boşken 44 px'e indir.

### G-07 Ekranlar birbiriyle çelişen durum gösteriyor · Ölçüldü
- **Nerede:** Görsel `05`.
- **Sorun:** (a) Üst çubukta kalkan "23 sa 31 dk", Komutan Profili'nde "Kalkan: Yok". (b) Alaşım panelinde "Toplayıcılarda bekleyen 11.497", altındaki düğmede "Toplanacak bir şey yok".
- **Neden sorun:** Kalkan, saldırıya açık olup olmadığını söyler. Yanlış bilgi oyuncunun bütün sayılara güvenini düşürür.
- **Çözüm:** (a) Profil hâlâ v1 sezon kalkanını okuyor (`v2/shell/CommanderHost.tsx:35`, `HudTop.tsx:240`); v2 üs kalkanına bağla. (b) Toplama, toplayıcı onda bir dolunca açılıyor (`machines.ts:26`). Metni "Henüz toplanacak kadar birikmedi" yap veya eşiği bu panelde kaldır.

### G-08 Yörüngede en önemli an sönük, iki zıt eylem eşit · Ölçüldü
- **Nerede:** Filo hedefe varınca. Görsel `04`, orta ve sağ.
- **Sorun:** Oyuncunun saldırmak için yaklaşık 4,5 dakikası var. Üst şerit bunu gri "Yörüngede, emrini bekliyor" yazısıyla ve uçuş sırasındakiyle aynı renkte veriyor. Açılan panelde "Saldır" ve kırmızı "Geri çağır" aynı boyda, 8 px arayla duruyor. Geri çağırma burada tek dokunuş (`RaidSheet.tsx:73`), Filo panelinde ise mavi ve basılı tutmalı.
- **Neden sorun:** Süreli tek fırsat, bekleme mesajı gibi görünüyor. Yanlış dokunuş bütün uçuşu çöpe atar. Aynı eylem iki ekranda farklı davranıyor.
- **Çözüm:** Varışta şeridi amber yap, sağına "SALDIR" düğmesi koy. Panelde "Geri çağır"ı ikincil çelik renge al, `GameHold` kullan.

### G-09 Filo gönderme ekranında karar bilgisi en altta · Ölçüldü
- **Nerede:** Saldırı planı. Görsel `07`.
- **Sorun:** 13 gemi kartı 7 satır ve yaklaşık 1.100 px; görünen alan yaklaşık 520 px. Kapsüller, uçuş hızı, varış saati, taşıma ve "Evde gemi kalmıyor" uyarısı bunların altında. Bütün gemiler baştan seçili. Kapsül açıklamaları kesik: "3 yıldırım: her biri bina ve savunan…".
- **Neden sorun:** Oyuncu uyarıyı ve varış süresini görmeden gönderebilir. Her kartta dört sayı tekrar ediyor, ama burada karar "kaç tane" (UI-12, Hick).
- **Çözüm:** Varış, taşıma ve "ev savunmasız" uyarısını sabit alt bölüme, Gönder düğmesinin üstüne al. Kartı 3 sütuna ve resim + ad + adede indir; sayılar "?" arkasına gitsin. Kapsül açıklamasını iki satıra sığacak şekilde kısalt.

### G-10 Araştırma ağacı ilk açılışta okunmuyor · Ölçüldü
- **Nerede:** Ordu, Araştırma, Ağaç. Görsel `06`, soldaki ekran.
- **Sorun:** Düğüm adları 6 px, koşullar 5,5 px. Kitin kendi tabanı 11 px. Sağ sütun kesik ve yakınlaştırılabileceğini söyleyen bir işaret yok. Ağaca ayrı bir ara panelin "Ağacı aç" düğmesinden sonra ulaşılıyor.
- **Neden sorun:** Oyuncu ne araştıracağını okuyamadan geziniyor. Koşul rozeti her kilitli düğümde "Gövde 0/4" diye tekrar ediyor.
- **Çözüm:** Ağacı açılabilir düğümlere (Gövde) yakın, adlar en az 11 px olacak yakınlıkta aç. Genel görünümde yalnız ikon ve ilerleme göster, ad yakınlaşınca gelsin. Ortak koşulu dal başına bir kez yaz. Ara paneli kaldır, "Ağaç" sekmesi doğrudan açsın.

### G-11 Aynı ekranda üç yazı tipi · Ölçüldü
- **Nerede:** Her yer. Paneller Saira; danışman, filo şeridi, sonuç ekranı ve ağaç IBM Plex Sans; galaksi adları, hoş geldin kutusu ve giriş penceresi Archivo.
- **Neden sorun:** Kitin kuralı tek aile (Saira). Fark, ekranların farklı oyunlardan geldiği izlenimini veriyor. Danışman balonunun yuvarlak köşesi de kesik köşe diline uymuyor.
- **Çözüm:** Kök neden iki değişken: `styles.css:459` (`--font-sans`) ve `v2/tokens.css:97` (`--font-v2-ui`). İkisini Saira'ya bağla, sonra altı dilde taşma kontrolü yap. Danışman balonunu kit plakasına geçir.

### G-12 Mağazada içerikten önce dört seçim satırı · Ölçüldü
- **Nerede:** Mağaza. Görsel `06`, ortadaki ekran.
- **Sorun:** Mağaza/Envanter, Görünümler/Elmas, kategori çipleri ve Element/Ülke satırları toplam yaklaşık 190 px. Ürün ekranın %40'ından sonra başlıyor. Üst üste iki mavi "seçili" düğme var; fiyat ve satın alma ilk ekranda yok.
- **Neden sorun:** Oyuncu hangi satırın hangisini değiştirdiğini çözmek zorunda. Gelir ekranında ürün ve fiyat ilk bakışta görünmeli.
- **Çözüm:** İki seviyeye indir: üstte Görünümler, Elmas, Envanter sekmeleri; altta tek çip satırı. Element/Ülke ayrımını liste içi başlık yap. İlk ekranda ürün, ad ve fiyat birlikte dursun.

## Orta

| No | Nerede ve sorun | Neden sorun | Çözüm |
| --- | --- | --- | --- |
| G-13 | **HUD ikonları adsız ve üç farklı düğme dili.** Mağaza, Ödül, Zil, Kayıtlar, Ordu, Görünüm ve Dünyana uç plakasız ve yazısız; İnşa Et plakalı ve yazılı; alt menü yazılı. Galakside sağ üst küme filo uçarken 250 px'e iniyor ve dünya adlarını örtüyor (görsel `08`). | Ordu oyunun ana ekranı, ama köşede adsız küçük bir gemi. Teleskop ve gezegen ikonlarının farkı denenmeden anlaşılmıyor. | Ordu'ya İnşa Et ile aynı plakayı ve adını ver. Sağ üst kümeyi tek sütuna indir; "Görünüm"ü galaksi içi bir denetime taşı. |
| G-14 | **Can ve hasar her ekranda başka.** Can: Ordu'da kırmızı kalkan, Filo gönder'de turkuaz kalkan, İnşa Et ve Bilgi'de kalp. Adı "can", "Dayanıklılık" ve parçada "gövde". Hasar kılıcı bir yerde turuncu, bir yerde kırmızı. | Kalkan ikonu ayrıca koruma süresini ve Kalkan gemisini anlatıyor. Oyuncu ekranlar arası kıyas yapamıyor. | Tek kaynak: can = kalp, hasar = turuncu kılıç. `STAT_ART` zaten var; `STAT_GLYPH.hp: 'shield'` (`infoModel.ts:151`) kalksın. Metinde tek sözcük seç. |
| G-15 | **Danışman, alışveriş sırasında cüzdanı ve başlığı örtüyor** (görsel `08`, sağ). | İlk kez para harcayan oyuncu bedeli kaynağıyla karşılaştıramıyor. | Panel açıkken balonu alt menünün üstüne al. |
| G-16 | **Ödül rozeti 6 diyor, "Tümünü al" düğmesi ilk ekranda yok.** Üstte 7 kutuluk hoş geldin kartı var; asıl alma düğmesi yaklaşık 840 px'te, görünen alan ise 735 px'te bitiyor. | Rozet söz verip hedefi gizliyor. | Bekleyen ödül varsa "Tümünü al · 5" düğmesini başlığın altına sabitle. |
| G-17 | **Kapat düğmesi her panelin en parlak nesnesi.** Kırmızı, kitte düşman ve zarar rengi. | Göz önce çıkışa gidiyor; "Geri çağır", "Geri çekil" ve "Savaşı bitir" ile aynı renk. | Kırmızı X türün alışkanlığı, kaldırma. Doygunluğunu ve boyunu düşür; dokunma alanı 44 px kalsın. |
| G-18 | **Galaksi adları 7,7 px** (ölçüldü). | Kitin 11 px tabanının altında. Savaş hedefi seçilen tek yer. | Yalnız seçili, işaretli ve en yakın birkaç dünyaya 11 px ad ver; diğerlerini gizle. Böylece kalabalık artmaz. |
| G-19 | **Üste binalar zor ayrılıyor.** Aynı plaka, aynı boy, gri-beyaz-kırmızı palet. Seviye ve "boşta" durumu dokunmadan görünmüyor. | 76 binalı üste neyin yükseltileceği taranamıyor. | Koyu metal görünümü koru. Aile rengini plakanın kenarına taşı; boştaki tersane ve laboratuvara küçük işaret koy. |
| G-20 | **Panel başlıkları beş farklı düzende.** İkonlu, ikonsuz, üst yazılı, üst yazısız, geri düğmeli. "Nasıl çalışır?" paneli durum rozetlerini yarıdan kesiyor. | Başlık yeri oynadıkça kit hissi kayboluyor. | Tek kural: isteğe bağlı geri, 32 px ikon, tek satır üst yazı, başlık. Tam boy panel 58 px'ten başlasın. |
| G-21 | **Sekme ile düğme aynı görünüyor.** Mavi dolu yüz hem seçili sekme hem ikincil düğme (Sonda, Çıkış yap, Kopyala). | Neyin durum, neyin eylem olduğu renkten anlaşılmıyor (UI-13). | Seçili sekmeyi turkuaz alt çizgi ve koyu yüzle çiz; mavi dolu yüz yalnız düğmede kalsın. |
| G-22 | **Zafer ekranı kaybı saklıyor.** 42 geminin 35'i kayıp, ama toplam yok; yalnız kart köşelerinde küçük eksi sayılar var. Savaş kaydı ise "Kaybedilen gemi: 35" diyor. | Oyuncu pahalı zaferi ucuz sanıyor. | "Filo" başlığının yanına "42 gemiden 7'si dönüyor" yaz; ikincil düğme olarak "Filoyu yenile" ekle. |
| G-23 | **Yön seçiminde yönerge ve oklar zayıf** (görsel `01`, sağ). Dört ok ekran kenarında, alttakiler kesik. Yönerge kayaların üstünde plakasız. "Geri çekil" ekranın en altına değiyor. | 60 saniyelik karar ekranında nereye dokunulacağı geç anlaşılıyor. Alt kenar Android gezinme bölgesi. | Okları meydanların ortasına al, meydan kenarını camgöbeği yap. Yönergeyi üst ortaya, plakaya koy. Alt düğmelere en az 12 px pay bırak; telefonda doğrula. |

## Düşük

| No | Sorun | Çözüm |
| --- | --- | --- |
| G-24 | Liderlikte "Kupa" ile "0" farklı satır yüksekliğinde, üstlerinde anlamsız boş çubuk var (görsel `08`, sol). | Tek satır: kupa ikonu ve sayı. Çubuğu ve tekrar eden "Kupa" sözcüğünü kaldır. |
| G-25 | İngilizce dünya adları Türkçe büyük harfle bozuluyor: "THİSTLE-263". | Özel adlara `lang="en"` ver veya büyük harf dönüşümünü kaldır. |
| G-26 | Boş durumlar beş farklı biçimde. Tamirhane ve Kayıtlar sonraki adımı söylemiyor. | Hepsini kitin `EmptyState` parçasına geçir: resim, bir cümle, adım. |
| G-27 | Kapsül yeri doluyken altı kartın altısı da "Kapsül yeri dolu" yazıp resmi örtüyor. | Uyarıyı bir kez, dolu çubuğun yanında ver; kartları soluk ama okunur bırak. |
| G-28 | Üst çubukta "3M" yanında daha küçük puntoyla "50.000". | `compact` biçimini 10.000'den sonra her kaynakta uygula. |
| G-29 | Atölye kartlarının turkuaz zemini kitte "sen/seçimin" rengi. | Laboratuvar aile zeminlerinden birini kullan. |
| G-30 | Satış kapalıyken Elmas paketlerinin resmi neredeyse siyah (1,1:1) ve "Satışa çok yakında" kesik. Canlıda satış açık olduğundan oyuncu bunu görmeyebilir; doğrulanmadı. | Kilitli resmi %45 parlaklıkta tut, metni "Yakında" yap. |

## Uygulama sırası

1. **Bir oturumluk düzeltmeler:** G-04, G-07, G-08, G-11, G-24, G-25. Çoğu tek dosya.
2. **Savaş paketi:** G-01, G-03, G-02, G-23. Oyunun kalbi burada.
3. **Karar ekranları:** G-05, G-06, G-09, G-14.
4. **Gelir ve ilerleme:** G-12, G-16, G-10.
5. **Cila:** kalanlar.

## Dokunulmaması gerekenler

Boyalı çerçeve ve kesik köşe; amberin tek ana hamle rengi olması; bina Bilgi/Yükselt ekranı (artış çubuğun içinde görünüyor); bina yerleştirme ve onay; sonuç ekranındaki yıldız ve ganimet sırası; kaynakların hep ikonlu verilmesi.

## Owner kararı gerektirenler

- **G-18:** Kitin 11 px tabanı galaksi adlarına da uygulansın mı? Bedeli: aynı anda daha az ad görünür.
- **G-17:** Kapat düğmesi kırmızı kalsın, yalnız sönsün mü?
- **G-02:** Gövde rengi türü anlatmaya devam etsin mi? Öneri evet; taraf rengi zemine ve motor izine gelsin.

## Uygulama durumu (2026-12-22, `feat/v2-visual-audit`)

**Yapıldı:** G-01, G-02, G-04, G-05, G-06, G-07, G-08, G-10, G-11, G-12, G-14, G-15, G-16, G-17, G-20, G-21, G-22, G-23, G-24, G-25, G-26, G-27, G-28, G-29, G-30. G-13'ün yalnız Ordu düğmesi yapıldı.

**Yapılmadı:**

- **G-09, G-18:** owner istemedi.
- **G-03:** owner 2026-12-22: kuşatma kamerası şimdiki gibi kalır (filo ve Komuta Merkezi).
- **G-13, galaksi kümesi:** owner 2026-12-22: tek sütun olmasın, iki sütun kalır.
- **G-19:** bulgu yanlıştı. Boştaki tersane ve laboratuvarın işareti, plaka kenarında da aile rengi zaten var.

**G-02'nin son hâli (owner 2026-12-22):** keskin çizgi yerine geminin hemen altında kenarı eriyen, %10 güçte (önce %20) bir taraf rengi. İlgi çekmez, savaşın üstüne çıkmaz.

**Binaları ayırt etme (oyuncu geri bildirimi, owner 2026-12-22):** "Modeller benzer ve beyaz, binaları ayırt etmede zorlanıyoruz." Dokular değişmedi. Binaların renkli parçaları çizimde %50 daha doygun ve %20 daha parlak; beyaz ve gri yüzeyler, enkaz ve tuzaklar aynı. Kenarlık 0,5 pikselden 1,5 piksele çıktı; uzaklaştıkça binayla birlikte incelir, en az 0,5 piksel kalır. Kenarlığın rengi modelin kendi boyası ile grubunun renginin ortasıdır (merkez lacivert, alaşım turuncu, kristal buz mavisi, döteryum yeşil, savunma kırmızı, teknoloji mor, ordu turkuaz). Bu, binanın grubunu söyler; aynı gruptaki binaları birbirinden ayırmaz. Ayarlar: `buildingOutline.ts`. Mağazadaki 27 bina resmi yeniden çekildi.

**Owner'ın telefon incelemesi (2026-12-22 gece), dokuz madde:**

1. Mavi ve mor zeminde kayboluyor, kırmızı ile turuncu ayrışmıyordu. Kök neden: bina kenarının shader'ı renk dönüşümünü atlıyordu, her kenar koyu çıkıyordu. Düzeltildi; her kenar zemine karşı en az 3:1 (testte).
2. "Birazcık daha B'ye doğru": kenar %70 modelin kendi boyası, %30 grup rengi (yarı yarıyaydı). Turuncu halkalı Ark Pilonu savunmanın kırmızısını takar; Kapsül Laboratuvarı'nın kenarı modelinin boyası gibi kırmızıdır.
3. Kapatma düğmesi parlatıldı (G-17'nin sönüklüğü azaldı, boyu aynı).
4. Savaşta kargo sol köşede, saat ve güç çubuğu sağ köşede; savaştan önceki yerleriyle aynı.
5. Savaştan önce kargo roketi, içine sığan miktarların yanında durur: roket bu üssün doldurabileceği kadar yanar, her miktarın altında üssün toplamı ve sığan payı gösteren çubuk vardır.
6. Bulanıklık: G-02'nin yumuşak taraf izi gemi kenarlarını sisliyordu, gücü %20'den %10'a indi. Varsayılan çizim çözünürlüğü de (Dengeli) owner kararıyla 1,5×'ten 1,75×'e çıktı: %36 daha çok piksel; telefonda ısınma ve akıcılık ölçülmedi.
7. Diziliş ve meydan savaşı 90° yerine 85° (2026-12-09 kararını owner değiştirdi).
8. Saldır'dan sonra donma ve gemilerin sıçraması: gemiler doğru yere konuyordu, ama saat donarken de işliyor ve fark tek karede kapanıyordu. İlk adım gemiler dururken hesaplanır, saat 0,7 sn sonra işler (`openBattle`).
9. Küçük geminin yere konma sesi değişti: 900 Hz'de tek notada çınlayan kayıt yerine tok levha ve gövde vuruşu.

**Rapordan sapmalar:** G-23'te oklar yerinde kaldı, zaten meydanların ortasındalar (owner 2026-12-07). G-15'te balon, eğitimde kilitli olan alt menünün üstüne biniyor.

**Denetimde olmayan üç düzeltme:** üste kalkan rozeti iki kez çıkıp kupayı örtüyordu; mağazada sekme değişince panel zıplıyordu; araştırma ağacının sağ sütunu telefonda kesiliyordu.

## Kaynaklar

- El kitabı: UI-01, UI-12, UI-13, UI-14, AC-02. Reduced motion ve hale önerileri owner kuralları gereği uygulanmadı.
- [Supercell: Clash of Clans arayüz yenilemesi](https://supercell.com/en/games/clashofclans/blog/news/weve-revamped-the-clash-of-clans-user-interface/): amaç daha az düğme değil, doğru düğmeyi doğru yere koymak; savaş ve inşa düğmelerine eşit ağırlık; durum bilgisini giriş düğmesinin üstünde göstermek.
- [Epic: Designing for Mobile in Fortnite](https://dev.epicgames.com/documentation/en-us/fortnite/designing-for-mobile-in-fortnite): ekran başına bir ana odak, aynı anda en çok 5–6 etkin denetim, en az 44×44 punto.
- [Xbox XAG 101](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101) ve [XAG 102](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102): yazıda 4,5:1, büyük yazıda ve etkin olmayan öğede 3:1, bilgiyi yalnız renkle vermemek. XAG'ın mobil yazı alt sınırı Astera'nın 11 px tabanından büyüktür; yazı tabanı owner kararı olduğu için burada yalnız kendi tabanımız ölçüt alındı.
- [Android dokunma hedefi](https://support.google.com/accessibility/android/answer/7101858): 48 dp ve hedefler arası 8 dp.
