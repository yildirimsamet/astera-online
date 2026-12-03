# v2 üs ekranı: bir bakışta durum — CoC, Whiteout Survival, Boom Beach karşılaştırması (2026-12-03)

Kaynak: kendi CoC incelememiz (`docs/coc-study/`, commit edilmez), Supercell'in 2026-10 arayüz yazısı, Game Developer CoC–Rival Kingdoms yazısı, Boom Beach ve Whiteout Survival rehber sayfaları, tür bilgim. Whiteout/Boom Beach ayrıntılarının bir kısmı yazılı kaynakta yok; "tür bilgisi" diye işaretli, kanıt değil. Yalnız işlev dersi alınır; görünüm ve düzen Astera'nındır.

Durum: ✅ var · ◐ eksik · ✗ yok → Yapılacak: ne ve nasıl.

## 1. Bir bakışta üs durumu
| # | Soru (oyuncu) | CoC | Whiteout | Boom Beach | Astera v2 (şimdi) | Yapılacak |
|---|---|---|---|---|---|---|
| 1 | Toplayıcım çalışıyor mu? | Model hareketli | Duman/ışık (tür bilgisi) | Model hareketli | ◐ nabız + duman | Boyalı binanın parlayan yeri nabız atar, durunca söner (5.8a) ✅ |
| 2 | Toplanacak var mı? | Üstünde balon, doldukça belirgin | Balon; dokununca aynı türün hepsi | Balon | ✅ halka + tek basış o kaynağın hepsini toplar (5.8b) | Balon doluluk halkası taşır; dokununca **aynı kaynağın hepsi** toplanır |
| 3 | Dolu mu, durdu mu? | Balon rengi değişir | Ünlem | Sandal dolunca durur | ✅ tıkalı işaret, dolu depo (5.8b) | Balon kırmızı + dolu halka, bina ışığı sönük |
| 4 | Depom ne kadar dolu? | Deponun modeli dolar | Üst çubuk | Üst sayaç, dokununca ayrıntı | ✅ depo resmi boş/yarım/dolu (5.8m; deuteryum deposu resmi kuyrukta), HUD %90 amber + dolu uyarı rengi (5.8i) | Depo resmi boş/yarım/dolu; HUD çubuğu %90'da amber, doluda kırmızı "DOLU" |
| 5 | Toplama tıkalı mı? | "Depo dolu" uyarısı | Kırmızı üst çubuk | Üst sayaç | ✅ toplayıcıda tıkalı işareti (5.8b) | Toplayıcı balonu gri-kırmızı "tıkalı" simgesi; deponun üstünde kırmızı DOLU |
| 6 | Kaç işçim boş, kim ne yapıyor? | Üstte işçi sayacı → liste: sürenler (kısa süre üstte), önerilenler; karta dokununca kamera binaya gider | Solda inşaat kuyruğu + süre | Tek işçi | ✅ İnşaat paneli: çalışanlar + Bitir, önerilenler, kamera kayar (5.8b) | Rozete dokununca **İnşaat paneli**: sürenler (resim, seviye, süre, çubuk, bitir), boş dronlar, önerilen yükseltmeler; satıra dokununca kamera gider ve seçilir |
| 7 | Hangi bina gelişiyor, ne kadar kaldı? | Bina üstünde süre + çubuk, iskele, işçi çekiç vurur | Çubuk + süre | Çubuk + süre | ✅ boyalı iskele + dron + süre + son 10 sn (5.8b, 5.8q) | Boyalı iskele + uçan dron + kaynak kıvılcımı; süre etiketi; son 10 sn vurgulu |
| 8 | Neyi yükseltebilirim? | Panelde önerilenler | Bina üstünde yukarı ok | "Upgrade" işareti | ✅ en iyi 3 binada yeşil ok (5.8b) | Boş dron varken en iyi 3 öneride küçük yeşil ok; panelde hepsi |
| 9 | Tersane/Laboratuvar boş mu? | Üstünde "zzz" | Boş kuyruk simgesi | – | ✅ "Boşta" işareti (5.8b) | "Boşta" etiketi; çalışırken süre çubuğu + gemi/araştırma resmi |
| 10 | Ordum hazır mı? | Kamplarda asker görünür | Yürüyüş kuyruğu | Çıkarma gemileri dolu/boş | ✅ hangarın iniş çemberlerinde ordu doluluğu kadar gemi (5.8j); SALDIR'da "Ordu 67/135" (5.8c) | Hangar pistinde gemi resmi; SALDIR düğmesinde ordu doluluğu (40/80) |
| 11 | Kalkan/saldırı altında mıyım? | Kalkan sayacı | – | – | ✅ rozet + alarm | – |
| 12 | Mağazada alabileceğim var mı? | Sayılı rozet | Kırmızı nokta | Kırmızı nokta | ✅ kurulabilir sayısı (5.8b) | MAĞAZA düğmesinde kurulabilir bina sayısı |
| 13 | Ben yokken ne oldu? | Savunma günlüğü rozeti | Posta | Harita | ✅ okunmamış savunma sayısı (5.8c) | Günlük düğmesinde okunmamış savunma sayısı |

## 2. Binaya dokunma
| # | Konu | Üç oyun | Astera v2 | Yapılacak |
|---|---|---|---|---|
| 14 | Seçim tepkisi | Zıplar, çerçeve, ses | ✅ zıplama + kontur + ses (5.8c) | Zıplama + beyaz kontur + ayak izi + oklar |
| 15 | Ad ve seviye | Binanın üstünde | ✅ seçilenin üstünde ad + seviye (5.8b) | Seçili binanın üstünde ad + seviye |
| 16 | Ne açılır | Alt eylem çubuğu: bilgi, yükselt, özel iş | ✅ kart + sonraki seviye farkı (5.8c) | Kartta resim + **sonraki seviyenin farkı** (üretim 200 → 250) tek satır |
| 17 | Yükseltme onayı | Ayrı panel, fark listesi | ◐ tek basış | Fark kartta görünür; büyük harcamalar (KM) bilgi sayfasından |
| 18 | Menzil | Dokununca; tümü için ayrı ayrı (eleştirilen nokta) | ✅ | Savunma seçiliyken tek menzil; yerleştirirken de |
| 19 | Taşıma | Basılı tut, sürükle, ✓/✗ | ◐ kart → taşı | Seçiliyi parmakla sürükle (5.8a) ✅, bırakınca ✓/✗ **binanın yanında** |
| 20 | Düzen modu | Toplu düzenleme, kaydet | ✅ (5.8f) | Taslakta taşı, çakışan kırmızı, tek istekte kaydet; iki yapı yer değiştirebilir |
| 21 | Duvar sırası | Sıra seç, toplu yükselt | ✅ (5.8d) | Sırayı seç → toplu fiyat → tek istekte yükselt; ikinci basış diğer yön |
| 22 | Kaynak sayacına dokunma | Boom Beach: saatlik, kapasite, korunan | ✅ kaynak sayfası: saatlik, dolmasına, bekleyen, duran, Hepsini topla (5.8b) | Kaynak sayfası: saatlik üretim, kapasite, dolma süresi, bekleyen stok, "Tümünü topla" |

## 3. Sunum
| # | Konu | Üç oyun | Astera v2 | Yapılacak |
|---|---|---|---|---|
| 23 | Zoom'da simgeler | Dünyayla ölçeklenir, alt sınır var | ✅ zoom ile 0,72–1,15 (5.8b) | Etiketler zoom'la 0,68–1,1 arası ölçeklenir |
| 24 | Bina tanıma | Siluet + renk | ✅ boyalı, metalik bitirme + neon (5.8q) | Boyalı binalar (5.8) |
| 25 | Zemin | Desenli, net sınır | ✅ boyalı sıcak plakalı saha zemini, kare kenarla toza karışır (5.8l), soğuk arduvaz + boyalı kaya/krater/kristal/dağ (5.8q); sandık resimleri kuyrukta | Koyu sıcak plakalı zemin (owner örneği), kenarda kaya + kristal + sandık |
| 26 | Yükseltme bitti | Patlama + seviye + ses | ✅ toz + kıvılcım + zıplama + seviye + ses (5.8c) | Kıvılcım halkası + toz (VFX briefi) + açılanlar |
| 27 | Toplama | Kaynak HUD'a uçar, sayaç artar | ✅ | Çoklu toplamada sıralı uçuş |
| 28 | Kamera odak | Listeden binaya gider | ✅ İnşaat panelinden binaya kayar (5.8b) | `focus(x,z)` yumuşak kayma |
| 29 | Hasarlı bina (savaş) | Alev + kırık | ✅ duman (½) + alev (¼) + boyalı enkaz (5.8d) | Kararma + alev (Realistic Fire flipbook), yıkıkta boyalı enkaz |
