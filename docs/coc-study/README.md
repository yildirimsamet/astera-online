# Clash of Clans incelemesi: Astera v2 için (2026-12-02)

Kaynak: owner'ın gerçek hesabı (Belediye Binası 9, oyuncu seviyesi 66). Samsung S22'de yatay ekran (2340×1080) kullanıldı. Ekran görüntüleri en fazla 1170 px genişliğinde JPEG. Yakın çekimler kırpılmış, büyütülmemiş.
Not: Savunma/saldırı günlüğü boş olduğu için tekrar (replay) izlenemedi. Saldırı bölümü, ücretsiz **Alıştırma → "Cadı Tokadı"** savaşından alındı (hazır ordu verilir, adım adım öğretici var).

---

## 1. Ana köy: zemin, harita sınırı, kamera

- **Katmanlı sınır, boşluk yok.** İçten dışa: oynanabilir alan (açık yeşil, çok hafif kareli çim) → biraz daha koyu, yön yön biçilmiş çim şeridi (savaşta birlik bırakılan bant) → toprak patika ve çit → **sık, kümelenmiş ağaç duvarı** (sağ ve üst kenar). Sol alt kenarda kumsal, iri gri kayalar ve **deniz** var. `01-home-genel-gorunum.jpg`, `03-kenar-ust.jpg`, `04-kenar-sag-ust.jpg`, `06-kenar-sol-alt-su.jpg`
- Kamera kenara sertçe kaydırıldığında **durur**. Ekranda yalnız ağaç, kaya veya su kalır; boş bir boşluk ya da siyah kenar hiç görünmez. Kamera sınırı, sınır dekorunun ortasında bitiyor. `02-kenar-sol.jpg`, `05-kenar-alt.jpg`
- Köşelerde küçük sahne detayları var: üstte çitli patika ve yol kenarında bir taş, sol üstte "Yeni" etiketli başka bir köye geçiş yapısı. Sınır yalnızca duvar değil, **dünyanın devam ettiğini** hissettiriyor.
- Engeller (ağaç kütüğü, çalı, çam, çiçek, kaya) oynanabilir alanın içine serpiştirilmiş. Boş çim hiç "boş" görünmüyor. `01`
- Yakınlaştırma (pinch) adb ile denenemedi. Varsayılan bakış ¾ izometrik ve köyün yaklaşık ⅔'ü ekrana sığıyor.
- Işık sabit ve yumuşak. Gölgeler sağ alta düşüyor, binaların altında koyu "zemin lekesi" (kontakt gölge) var.

## 2. Izgara

- **Normal bakışta ızgara yok.** Yalnız bina tabanlarının altında hafif koyu kareli çim lekesi var, bina "toprağa basıyor" gibi görünüyor. `01`
- **Seçimde:** ızgara yine yok. Binanın üstünde **ad ve seviye etiketi** ("Top / 11. Seviye", beyaz yazı, yeşil seviye) ve etiketin iki yanında **yeşil ok** çıkıyor (taşınabilir olduğunu gösteriyor). Savunmalarda **menzil dairesi** çiziliyor: beyaz, yarı saydam, kenarı belirgin büyük bir elips. `08-secim-savunma-menzil.jpg`, `09-secim-savunma-yakin.jpg`
- **Taşırken (basılı tutup sürükleyince):** binanın altında ayak izi karesi görünüyor. Boş alandaysa **yeşil karolar**, çakışıyorsa **kırmızı karolar**. Ayak izinin 4 köşesinde dışa bakan yeşil ok var. Binanın eski yerinde koyu toprak renginde bir "çukur" ayak izi kalıyor. Menzil dairesi sürükleme sırasında da binayla birlikte geziyor. Bırakınca konum otomatik kaydediliyor. Top tam eski yerine geri bırakıldı ve doğrulandı. `15-tasima-kirmizi.jpg`, `16-tasima-yesil.jpg`, `17-tasima-yesil-yakin.jpg`
- **Düzenleme modunda ("Köy Düzenleme Modu"):** bina bölgelerinin çevresinde ince **beyaz çizgiler** var (çim üzerinde açık kareli bölge sınırları). Altta kesikli çerçeveli boş "depo" yuvaları sıralı duruyor (kaldırılan binalar buraya gidiyor). Sağda yeşil buton sütunu var: Silme Kapalı / Hepsini Kaldır / Her Şeyi Taşı / Duvarları görüntüle / Gözcülük Görünümü / Fotoğraf Modu / **Kaydet**, kırmızı **İptal**. İptal ile çıkıldı, hiçbir şey kaydedilmedi. `25-duzenleme-modu.jpg`, `26-duzenleme-izgara-yakin.jpg`, `24-tasarim-listesi.jpg`

## 3. Binaya dokununca açılan arayüz

- **Alt buton satırı:** ekranın alt ortasında, bina adı + seviye büyük beyaz başlıkta ("Altın Madeni (12. seviye)"). Altında 90×90 px civarı kare, krem renkli, kalın kenarlı butonlar var. Her butonda üstte ikon, altta tek kelime. Maliyet butonun üst kenarına yazılıyor (ör. "200 000" + iksir damlası, "10" + elmas). Önerilen buton **mavi** ile vurgulanıyor. `48-maden-buton-satiri.jpg`
  - Maden: Bilgi · Hızlandır (elmas) · Hepsini arttır · Yükselt · **Topla**
  - Belediye: Bilgi · Yükselt · Envanter · Arka Planı Değiştir · Şefin Yolculuğu `07-secim-belediye.jpg`
  - Top: Bilgi · Yükselt (+ menzil dairesi) `08`
- **Bilgi paneli:** solda büyük bina görseli, sağda istatistik satırları var. Her satırda ikon + ad + değer ve ince yatay dolum çubuğu bulunuyor. Seviye geçmişi ayrı bir sekmede, liste hâlinde. `10-bilgi-panel.jpg`, `11-bilgi-liste.jpg`
- **Yükseltme onayı:** aynı panel düzeninde, mevcut değerin yanında **yeşil "+fark"** var (sonraki seviyenin artışı). Altta süre ve büyük yeşil maliyet butonu var. Onaylanmadı, X ile kapatıldı. `12-yukselt-onay.jpg`
- **Toplayıcı balonları:** toplanacak kaynak olduğunda binanın üstünde renkli kare **baloncuk** beliriyor (altın sarısı, iksir pembe, kara iksir siyah). Balon hafifçe sallanıyor, dokununca kaynak toplanıyor. `14-toplayici-balonlari.jpg`, `46-hud-ana-ekran.jpg`
- **Dolu etiketleri:** dolu depoların üstünde küçük, kesik çerçeveli **"Dolu!"** etiketi var. `13-depo-dolu-etiketleri.jpg`
- **Depo dolu uyarısı:** depo doluyken toplayıcıya dokununca ekranın ortasında **kırmızı, gölgeli, büyük yazı** çıkıyor: "Daha çok Altın Deposu inşa et ya da olanları yükselt!" Yaklaşık 1,5 sn kalıp kayboluyor. Hata toast'u bir panel değil, dünyanın üstünde yüzen bir yazı. `47-depo-dolu-uyarisi.jpg`
- Diğer bina üstü işaretler: kırmızı "!" balonu (yeni bir şey var), turuncu büyük **aşağı oklar** (öğreticinin işaret ettiği yer), "Yeni" yeşil etiketi, uyuyan birlik/bina için "z z". Kışla gibi binalarda üstte isim şeridi ("Ordu Yükseltmeleri") var.
- İnşaatçı animasyonu ve yükseltme sayacı **görülemedi**: hesapta 4/4 inşaatçı boştaydı ve yükseltme başlatmak yasaktı.

## 4. HUD

- **Sol üst:** profil karosu (Belediye görseli + mavi rozet içinde seviye "66"), yanında oyuncu adı ve klan adı. Altında küçük kare butonlar (klan başkenti, sohbet ve klan "!"/"Yeni" rozetleri, "Katıl"). `46-hud-ana-ekran.jpg`
- **Sağ üst:** sağa yaslanmış kaynak çubukları: Altın (sarı dolum), İksir (pembe), Kara iksir (siyah). Sayı çubuğun içinde beyaz ve kalın, ikon sağ uçta büyük ve çubuğu taşıyor. Dolum oranı = depo doluluğu. Altında Elmas (yeşil "+" butonlu) ve Kalkan ("Yok"). `46`
- **Sağ:** "Dükkan" butonu (bildirim sayılı), altında inşaatçı sayacı **"4/4 1/1"** (inşaatçı + yardımcı yüzleri).
- **Sağ alt:** büyük sarı **"İnşa Et"** (çekiç). Solunda envanter (sırt çantası).
- **Sol alt:** büyük sarı **"Savaş"** (kılıç), üstünde 5 yıldızlı bonus göstergesi. Yanında takviye ve etkinlik kısayolları var.
- Butonların tamamı kalın çerçeveli, hafif kabartmalı ve tek kelimelik. HUD köşelere yapışık, ortası tamamen dünyaya bırakılmış.

## 5. Dükkân / inşa

- **İnşa Et** paneli sağdan kayan dikey bir liste: her satırda bina görseli + ad + maliyet + "inşa edilen x/y". Kilitli olanlar gri ve kilit ikonlu. Listenin altında "Tasarım Düzenleyici" girişi var. `18-insa-paneli.jpg`
- **Yerleştirme:** satıra dokununca bina köyde boş bir yere **hayalet olarak** konuyor. Altında yeşil veya kırmızı ayak izi, 4 köşe oku, üstte iki büyük buton var: kırmızı **X** ve onay **✓** (yer geçersizken ✓ gri ve pasif). Sürükleyerek taşınıyor. X ile iptal edildi. `19-yerlestirme-hayalet.jpg`, `20-yerlestirme-hayalet-yakin.jpg`
- **Dükkân (Dükkan butonu):** üstte ikon sekmeleri var (dekor, kaynak, kalkan, kostüm, sezon, teklifler). Sekmelerde kırmızı sayı rozetleri var. İçerik yatay kaydırılan büyük kartlardan oluşuyor: kart başlığı, ortada izometrik çim karo üstünde ürün, "İnşa edilen 0/4", altta fiyat şeridi. En altta tüm kaynak bakiyeleri gösteriliyor. `22-magaza-teklifler.jpg`, `23-magaza-dekor.jpg`
- **Envanter (Büyülü Öğeler):** ahşap raflarda kırmızı kadife kaideler üstünde iksir ve kitaplar duruyor. Altında "1/5" sayacı var, sahip olunmayanlar gri. `21-envanter.jpg`

## 6. Ordu ve büyü ekranı (yalnız yerleşim)

- Tek ekran, ahşap çerçeve. Sekmeler: Ordum / Kaydedilen Setler / Ordu Tarifleri. Solda büyük kahraman kartları, sağda kategori kutuları: **Birlikler 220/220**, **Büyüler 9/9**, Kuşatma, Takviye **0/30**. Her birim kare kartta "x22" adet ve sol altta seviye rozetiyle gösteriliyor. NPC (Şef) konuşma balonuyla ipucu veriyor. `29-ordu-ekrani.jpg`
- Savaş menüsü sol yarıyı kaplayan bir panel: Çok oyunculu / Tek Oyuncu / Alıştırma sekmeleri, büyük resimli "Savaş: Eşleşme Bul 750 altın" kartı ve kilitli "Kupalı Savaş" kartı. `28-saldiri-menusu.jpg`
- **Tek oyuncu haritası:** çizim tarzı bir haritada noktalı patika ve turuncu düğümler var. Düğümlerde 3 yıldız, kilitli düğümlerde asma kilit ikonu bulunuyor. Altta "Mevcut ganimet" gösteriliyor. `30-tek-oyuncu-harita.jpg`
- **Alıştırma:** her senaryo bir kart: ad, 3 boş yıldız, ödül (altın/iksir/kara iksir), hazır ordu ikonları, büyük turuncu "Saldır!" butonu. `31-alistirma-listesi.jpg`

## 7. Saldırı

- **Geçiş:** savaşa girerken ekranı beyaz **bulutlar** kaplıyor, ortada küçük turuncu bir yükleme çarkı dönüyor. Bulutlar açılınca düşman köyü görünüyor. Yaklaşık 2 sn sürüyor. `32-bulut-gecisi.jpg`
- **Savaş HUD'u:** sol üstte üs adı ve "Mevcut Ganimet" (3 kaynak, büyük rakam). Sağ üstte kendi kaynakların. Sol altta "Savaşı Bitir" (kırmızı) var. Sağ altta "Toplam Hasar %" kutusu ve kazanılan yıldızlar bu kutunun içinde. Altta tam genişlikte **birim kartı şeridi** var: her kartta "x8" adet ve seviye. Seçili kart mavi ve kalkık, biten kart gri "x0". `33-savas-baslangic.jpg`
- **Bırakma:** kart seç, sonra çime dokun. Birim düştüğü yerde kısa bir toz efekti çıkıyor. Kartın kalanı anında azalıyor. Kahraman bırakılınca kartı **yeşil can çubuğuna** dönüşüyor. Bir daha basılırsa yeteneği tetikleniyor ve kart parlıyor. `35-savas-kahraman-sifaci.jpg`, `38-deprem-toz-ve-yetenek.jpg`
- **Konuşlanma sınırı:** ilk birim bırakılınca üssün çevresinde **ince turuncu-kırmızı bir çizgi** beliriyor, içi hafifçe açık tonlu. Sınırın dışı serbest. Yasak bölgeye dokununca kısaca sınır vurgulanıyor. Yanlış kart seçiliyken kırmızı **"Doğru birimi seç!"** uyarısı çıkıyor (öğretici). `34-konuslanma-siniri-yakin.jpg`, `36-yanlis-birim-uyarisi.jpg`
- **Hasar durumları:** vurulan binanın üstünde küçük **mor/yeşil can çubuğu** çıkıyor. Çubuk yalnız hasar alınca görünüyor. Bina vurulduğu an kısa bir **beyaz flaş** alıyor. Yıkılınca bina gidiyor ve yerinde gri taş, tahta ve dağınık **enkaz** kalıyor. Enkaz savaş sonuna kadar duruyor, yıkılan alanın haritası okunabiliyor. `39-vurus-beyaz-flas.jpg`, `43-enkaz-yakin.jpg`
- **Duvar:** deprem büyüsü düşünce etkilenen her duvar parçasının üstünde ayrı, minik **mor can çubukları** çıkıyor. Sonra duvarlar yıkılıyor, toz bulutu ve kırık taş kalıyor, yere çatlak deseni işleniyor. `37-deprem-duvar-cubuklari.jpg`, `38`
- **Savunma efektleri:** tesla mavi **zikzak şimşek** atıyor, top güllesi ve okçu oku görünüyor. Öfke (rage) büyüsünde mor halka ve mor parçacıklar, zehirde turuncu-pembe bulut var. `42-tesla-simsek.jpg`
- **Ganimet sayacı canlı:** sol üstteki "Mevcut Ganimet" depolar yıkıldıkça **düşüyor** (300 000 → 271 544 → … → 0). Kazancın anlık geri bildirimi bu. `37`, `44`
- **Yıldızlar:** %50'de 1. yıldız, Belediye yıkılınca 2. yıldız, %100'de 3. yıldız. Yıldızlar sağ alttaki hasar kutusunda doluyor. `41-yildiz-1.jpg`, `44-yildiz-2-belediye.jpg`
- **Öğretici kamera:** öğretici bir sonraki adım için kamerayı **kendisi kaydırıyor**. Bırakma noktası yarı saydam beyaz bir daire, üstünde birim kartı küçük resmi ve turuncu "dokun" eli var. Alt-ortada iki satırlık açıklama gösteriliyor ve birim adları renkli. `40-ogretici-kamera-kaydirma.jpg`
- **Bitiş ekranı:** arka plan kararıyor, iki yanda siyah silüet karakterler duruyor. Ortada altın kurdele üstünde **üç büyük gümüş yıldız** ve "Zafer", ortadaki yıldızda "Toplam hasar %100" yazıyor. Altında "Birlik sarfiyatı" ikon satırı ve iki buton var: mor "Tekrar Oyna", yeşil "Eve Dön". `45-zafer-ekrani.jpg`
- Eve dönerken yine bulut geçişi var. Ardından hemen bir **satış popup'ı** geliyor (Altın Bilet), X ile kapatıldı.

## 8. Küçük "juice" (oyun hissi) notları

- Dokununca etiket ve buton satırı hemen açılıyor (gecikme hissi yok). Binanın kısa "ezilip esneme" (squash) animasyonu ve balonun sallanması CoC'de bilinen davranışlardır, ancak tek kare ekran görüntüsüyle doğrulanamadı.
- Hata ve uyarılar panel değil, **dünyanın ortasında kırmızı yüzen yazı** (`47`, `36`).
- Tüm sayılar kalın, beyaz ve koyu dış çizgili. Rakam binlik boşlukla yazılıyor ("6 390 329").
- Ses ve titreşim cihazda duyulamadı ya da ölçülemedi (adb). CoC'de her dokunuşun bir "tık", her toplamanın bir para sesi olduğu bilinir, ama burada ölçülmedi.
- Kilitli içerik hiçbir zaman gizlenmiyor: gri + asma kilit + "x. seviye Belediye'de" açıklaması gösteriliyor (`29` kuşatma kutusu, `30`).
- NPC rehber (Şef kadın), ekran köşesinden konuşma balonuyla her yeni ekranı bir cümleyle açıklıyor (`27`, `28`).

---

## Astera için çıkarımlar (öncelik sırasıyla)

1. **Harita kenarı = dünya, boşluk asla yok.** Oynanabilir alanın etrafında 3 katman: koyu "konuşlanma bandı" (savaşta birlik bırakılan şerit) → geçiş (patika, toz, asteroit kuşağı) → yoğun ve dolu bir sınır (bulutsu, asteroit yığını, istasyon iskeleti). Kamera sınırı, sınır dekorunun ortasında durmalı. (`02–06`)
2. **Izgara normalde görünmez.** Yalnız taşırken ayak izi karoları (yeşil = olur, kırmızı = olmaz) ve düzenleme modunda ince bölge çizgileri gösterilmeli. Bina altına koyu bir "basma lekesi" konmalı. (`15–17`, `26`)
3. **Seçim = etiket + oklar + menzil.** Ad + seviye etiketi, iki yanda "taşınabilir" okları, savunmada beyaz yarı saydam menzil elipsi. Parlama veya hale kullanılmamalı. Bu, Astera'nın parlama yasağıyla da uyumlu. (`08`, `09`)
4. **Alt buton satırı kalıbı:** başlık "Ad (N. seviye)" + 4–6 kare buton, ikon üstte, tek kelime altta, maliyet butonun üst kenarında, önerilen buton farklı renkte. Her binada aynı yerde açılmalı. (`48`, `07`)
5. **Yükseltme = önce/sonra farkı.** Bilgi panelindeki statların yanına yeşil "+fark", altta süre ve büyük maliyet butonu. (`12`)
6. **Toplanacak kaynak için bina üstü baloncuk**, dolu depo için "Dolu!" etiketi, depo doluyken dünyanın ortasında kırmızı uyarı yazısı. (`14`, `13`, `47`)
7. **Hayalet yerleştirme:** dükkândan seçilen yapı boş bir yere hayalet olarak konmalı. Üstünde ✗ ve ✓ olmalı, geçersiz yerde ✓ pasif kalmalı. Sürükleyerek taşınmalı. (`19`, `20`)
8. **HUD köşelere yapışık, orta boş:** sağ üstte kapasite dolumlu kaynak çubukları (ikon çubuktan taşar), sağ altta büyük "İnşa Et", sol altta büyük "Savaş", sağda inşaatçı sayacı "x/y". (`46`)
9. **Savaşta alt kart şeridi:** adet "xN" + seviye; seçili kart kalkık ve renkli, biten kart gri. Kahraman bırakıldıktan sonra kart can çubuğuna ve yetenek butonuna dönüşmeli. (`33`, `38`)
10. **Hasar dili:** can çubuğu yalnız hasar alınca çıkmalı, vuruşta kısa beyaz flaş, yıkılınca **kalıcı enkaz** kalmalı (savaş boyunca). Duvar ve parça başına minik çubuk olmalı. (`39`, `43`, `37`)
11. **Canlı ganimet sayacı:** "Mevcut ganimet" her yıkımda geri sayarak düşmeli. Yıldız ve % sağ altta tek kutuda olmalı (%50, çekirdek bina, %100 kuralı). (`37`, `41`, `44`)
12. **Konuşlanma sınırı ince bir çizgi**, büyük kırmızı bir alan değil. İlk bırakmada ve yasak dokunuşta görünmeli. (`34`)
13. **Sahne geçişi:** savaşa giriş ve çıkış örtülü olmalı (CoC'de bulut, Astera'da örneğin hiperuzay ya da toz bulutu). Yükleme bu örtünün arkasında saklanmalı. (`32`)
14. **Bitiş ekranı:** kurdele üstünde 3 büyük yıldız, ortada %, altta "harcanan birlikler" satırı, iki buton (Tekrar / Eve dön). (`45`)
15. **Öğretici kamerayı kendisi taşımalı.** Hedefte beyaz daire + birim küçük resmi + "dokun" eli, altta iki satır renkli birim adı. Kilitli içerik gizlenmemeli, gri ve kilitli gösterilmeli. (`40`, `30`)

## Kontrol edilemeyenler

- Gerçek bir saldırı/savunma tekrarı izlenemedi (günlükler boş). Saldırı gözlemleri ücretsiz Alıştırma savaşından alındı.
- İnşaatçı yürüme/çalışma animasyonu, bina üstü yükseltme sayacı ve "yükseltme bitti" anı görülemedi: inşaatçılar boştu ve başlatmak yasaktı.
- Pinch zoom (adb ile yapılamıyor), ses ve titreşim ölçülemedi.
- Savaş öncesi "keşif" ekranı (Eşleşme Bul altın harcar) açılmadı.
