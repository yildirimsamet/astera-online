# Meydan + Kuşatma: iki aşamalı savaş (owner 2026-12-06)

Durum: **uygulanıyor** (Claude bizzat yapıyor; owner: "Subagent beceremiyorsa bizzat sen yap", "Tüm kararları vermekte serbestsin").
Önceki plan `docs/muharebe-okunabilirlik-plani-2026-12-06.md` (F1–F2) gemileri ayırdı ama savaşı düzeltmedi: owner'ın
ekranında gemiler hâlâ ortada birbirinin içinde savaşıyor (resim 85). Bu belge onun yerini alır; F4 (Kalkan taunt) ve
F5 (Hedef İşareti) buraya katıldı.

**İlham kaynakları (owner 2026-12-08, kalıcı kural):** "Savaş simülasyonumuzda mekaniklerimizde örnek/ilham alacağımız oyunlar
-> "Starsector, Gratuitous Space Battles, Starsector" geliştirme yaptıkca, bazı konularda takıldıkça veya var olan yapının
üstüne koymaya devam ettikçe bu oyunlarıda incelemeyi ne yapmışlar, nasıl yapmışlar örnek ve ilham almayı unutmamalıyız.
(kendi oyunumuza uyacak, uydurabilecegimiz şeyleri tabiki)". Her K/X adımında ve her takılmada önce bu iki oyuna bakılır,
bulunan fikir §11.5'e not edilir, uyan alınır.

## 1. Neden lab eğlenceli, bizimki değil (ölçüm + kod okuma)

Lab: `blindspace-combat-v4/apps/web/src/combat-lab` (engine.ts 2.866 satır, types.ts). Bizim: `packages/rules/src/siege2d`.

| | Lab | Bizim savaş (v2.5) |
|---|---|---|
| Karşılaşma | İki filo iki uçtan dizilir, hatlar ortada buluşur; buluşma anı okunur | Gemiler bırakıldıkları yerden en yakın binaya akar; savunan gemiler hangardan saniyede bir çıkar, kovalar: dağınık arbede |
| Menzil / gövde | Menzil gövdenin 4–26 katı (Kalkan 0,45 yarıçap / 2,0 menzil; Nişancı 0,3 / 7,8) | Menzil gövdeden kısa: Kalkan 2,7 karo gövde / 1 karo menzil, Sürü 0,4, Girdap/EMP 0,5. Ateş etmek için gövdeler birbirine girmek zorunda: yığılmanın kökü bu |
| Roller | Her gemi tek, görünür bir iş: Kalkan ateşi üstüne çeker, Nişancı en ağırı uzaktan vurur, Suikastçı gizlenip kanattan arka hatta dalar, Bombacı yavaş havan mermisini kümeye atar, Girdap kuyusu çeker, EMP zırh kırar, Tamir yeşil +13 yazar | CoC birlik arketipleri (Barbar/Okçu/Dev…): farkları küçük, ekranda görünmez |
| Taktik | Diziliş (Standart/Kıskaç/Kanca/Kale/Arka Muhafız) sonucu değiştirir. Ölçüm (`$SP/labsim/run.ts`, ayna filo, 3 tohum): Merkez Kale 15 eşleşmenin 12'sini kaybediyor, Kıskaç/Kanca kazanıyor; aynı filo, farklı diziliş, farklı sonuç | Karar yalnız "nereye, ne zaman bırak"; sonucu çoğunlukla ham güç belirliyor, hedefi otomatik "en yakın bina" seçiyor |
| Süre | 12–25 sn, hemen tekrar | 3 dk yavaş aşınma |
| Ekrandaki yük | Yalnız gemiler | Kuleler, surlar, tuzaklar, binalar, hangardan çıkan gemiler aynı anda |

Sonuç: sorun fizik motoru ya da alan değil; **savaşın yapısı**. Lab'ı eğlenceli yapan: (1) iki hattın karşılaşması,
(2) menzilin gövdeye göre uzun olması, (3) her rolün tek görünür işi, (4) savaş öncesi dizilişin sonucu değiştirmesi,
(5) kısa ve net bir çarpışma. El kitabı: DF-12 (anlamlı seçim), DF-09 (lab ucuz prototip: eğlence orada kanıtlandı),
DI-02 (neden kaybettiğini görmek), GF-15 (okunabilirlik süsten önce), UI-03 (hasar sayıları), GF-13 (kamera takibi),
MP-05 (determinizm). ORCA/fizik motoru gerekmez: ayrışma + menzilde durma + yer tutma yeter (agy araştırması R1).

## 2. Yeni savaş: iki aşama

**Aşama 0 — Keşif ve diziliş (savaştan önce, 60 sn).**
- Saldıran üssü görür (tuzaklar, gizli kuleler ve savunan filo görünmez) ve **dört yandan birini** seçer. Her yanın
  dışında açık bir **meydan** vardır (30 × 24 karo, üs kenarından 2 karo ötede). Dört yan seçilebildiği için savunan
  dört yanı da korumak zorundadır.
- Seçilen meydanın uzak ucundaki **konuş alanına** (derinlik 8 karo) filonun tamamı dizilir: dört hazır diziliş
  (**Standart, Kıskaç, Kanca, Kale**) + tek tek gemiyi sürükleyip yerini değiştirme. Savunan filonun yeri ve dizilişi
  savaş başlayana kadar **gizli** (owner madde 4).
- "Saldır" → savaş başlar (sunucuya ilk komut: yan + diziliş).

**Aşama 1 — Meydan muharebesi (filo × filo).**
- Savunanın evdeki filosu (ev + klan hangarı) kendi kayıtlı dizilişiyle (yoksa Standart) meydanın üse yakın ucunda
  belirir. Kuleler, binalar, tuzaklar karışmaz (owner madde 3).
- Otomatik çarpışma; her rol kendi davranışıyla (§3). Kapsüller kullanılabilir. **Değişti (owner, 2026-12-22):** meydan sürerken kapsül yalnız meydana atılır. Üsse dokununca kapsül harcanmaz, "Üsse kapsülü meydanı kazanınca atabilirsin" uyarısı çıkar.
- **Değişti (owner, 2026-12-15):** Meydanda sınırlı odak emri verilebilir: en fazla 3 emir, aralarında en az 6 sn. Seçilen gemiler adı verilen düşman grubuna saldırır, grup ölünce kendi seçimlerine döner. Ayrıntı: `docs/meydan-odak-emri-plani-2026-12-15.md`.
- 40 sn sonra herkes saldırıya geçer (oyalanma olmasın). Biri yok olunca biter.
- Saldıran filo yok olursa savaş biter: %0, 0 yıldız. Savunanın evde filosu yoksa bu aşama atlanır.

**Aşama 2 — Kuşatma (filo × üs).**
- Meydanı kazanan filo, kalan canlarıyla, seçtiği yandan üsse girer. **Sur yok** (owner madde 5); bütün gemiler
  uçar, binaların üstünden düz geçer.
- Gemiler kendiliğinden hedef seçer (rolüne göre). Oyuncu **emir verebilir** (owner madde 6): gemiye dokun (ya da
  kartına dokun = o tipin hepsi) → binaya dokun: seçilenler o binaya saldırır; bina düşünce kendi seçimlerine döner.
- Kuleler ve tuzaklar çalışır. Kalkan kuleleri de üstüne çeker.
- Yıkım %, yıldız, ganimet, kupa: değişmedi.

**Süre:** toplam 3 dk (aşama 0 hariç). **Savunanın taktiği (owner madde 7):** üs belgesinde `defence.formation`
(dört dizilişten biri), Ordu ekranından seçilir; varsayılan Standart.

## 3. Roller (meydan ve kuşatmada aynı)

Can ve hasar: bugünkü seviye değerleri (`shipLevelStats`, araştırma geçerli). Değişen: menzil, hız, davranış,
hedef seçimi, özel güç. Gövde boyu F1'deki `SHIP_SIZE`; çarpışma yarıçapı `0,42 × boy`. Menzil **gövdeden gövdeye**
(iki yarıçap arası boşluk).

| Gemi | Menzil | Hız | Davranış | Hedef | Özel |
|---|---|---|---|---|---|
| Sürü (5 dron) | 1,6 | 4,0 | Hücum | En yakın | — |
| Nişancı | 6,0 (yakın 3,0) | 2,2 | Mesafe korur | En ağır | — |
| Kalkan | 2,2 | 1,8 | Hücum, önde | En yakın | Kalkan alanı 3,4: çevresindeki dostlara gelen ateşi üstüne çeker; kuleler de onu seçer |
| Bombacı | 5,0 (yakın 2,8) | 1,9 | Mesafe korur | En kalabalık | Yavaş havan mermisi (1 sn), 1,8 alan hasarı |
| Avcı | 2,4 | 4,2 | Hücum | Hafif gemi önce | Hafife ×2,5 |
| Tamir | 4,0 | 2,2 | Destek | En yaralı dost | Alan onarımı, "+N" |
| Muhafız | 2,6 | 2,4 | Refakat | Korunanı vuran | Çevresine −%25 hasar |
| Suikastçı | 1,8 | 4,4 | Kanat | Arka hat | Vurana kadar görünmez, ilk vuruş ×2 |
| Mızrakçı | 5,5 (yakın 2,6) | 1,9 | Mesafe korur | En ağır | Ağıra ve kuleye ×2,5 |
| Girdap | 5,5 (yakın 2,6) | 2,0 | Mesafe korur | En kalabalık | Çekim kuyusu: 3,0 alan, 2,5 sn, %45 yavaşlatır, merkeze çeker; kulede atış hızını düşürür |
| EMP | 6,0 (yakın 2,6) | 2,0 | Mesafe korur | En kalabalık | Darbe 2,8: 3 sn hasar −%40, Tamir ve Kalkan alanı susar; kuleyi 2 sn kilitler |

Davranışlar (lab'dan): **Hücum** menzile girip durur; **Mesafe korur** düşman "yakın" sınırına girerse geri çekilir;
**Kanat** önce açıktan (diziliş kanadı) dolaşır, sonra arka hatta dalar; **Destek** yaralı dostun arkasında durur;
**Refakat** en yakın dostun düşmana bakan yanında durur. Hareket: hız yumuşatma (zikzak yok, owner 12-05), varışta
yavaşlama, gövdeler çakışmaz (ayrışma; yerinde ateş eden gemi az itilir). Kuşatmada binanın çevresinde yer tutma
(F1 halkası) ve 3 kuralı korunur.

## 4. Veri ve komutlar

- `SiegeCommand`: `PLAN` (tick 0: yan + her filo gemisi için yer; sıra = filo sırası, Sürü tek yer) · `ORDER` (tick,
  filo sıraları, bina) · `CapsuleDrop` (artık her iki aşamada). Eski `DropCommand` (bırakma) kalkar.
- Sunucu: `scout` yanları döner; `commit` PLAN alır (doğrulama: her gemi tam bir kez, konuş alanı içinde); `checkpoint`
  ve `finish` ORDER + kapsül; `resolve` aynı motoru koşar. Motor sürümü **v3.0** (eski tekrarlar izlenemez).
- `result.ships[k]` = filo gemisi k (bırakma sırası yok). Savunan: `garrisons` sırası.
- Üs belgesi: `defence.formation`. Surlar: savaşta yok sayılır; dükkândan kalkar; var olanlar üs görüntüsünden ve
  belgeden düşer (v2 canlı değil).

## 5. Fazlar (her biri testli; kriterler test olur)

| Faz | İş | Ölçüt |
|---|---|---|
| M1 | Kurallar: roller tablosu, meydan geometrisi, dizilişler, hareket + ayrışma, aşama 1 davranışları ve özel güçler, aşama 2 düz uçuş + emir + yer tutma, aşama geçişi, sursuz kurulum | Ayrışma: her an çakışan gövde ≤ %3; meydan 10–40 sn'de biter; aynı filoda diziliş eşleşme tablosu tek renk değil; Kalkan alanında dost ateşinin ≥ %60'ı Kalkan'a; emirli gemiler emir binasına gider; aynı tohum aynı karma; 3 dk savaş sunucuda < 1 sn |
| M2 | Sunucu: scout/commit/checkpoint/finish/resolve, şemalar, v3.0, `defence.formation` | API testleri; kötü PLAN reddi (eksik/fazla gemi, alan dışı) |
| M3 | İstemci: alıştırma baskını önce (sunucusuz), sonra canlı baskın ve tekrar: yan seçimi, diziliş ekranı, meydan kamerası (filoları kadrajlar), emir dokunuşları, aşama geçiş sözü, havan/kuyu/darbe/taunt/görünmezlik efektleri, hasar sayıları | 350 px'te kayıt: hatlar buluşuyor, kimse iç içe değil; S22'de 50+ fps |
| M4 | Ordu ekranında savunma dizilişi; surların kaldırılması; meydanlardan kayaların temizlenmesi | Görsel kontrol |
| M5 | Bench + oyun: süre, denge sapması, owner playtest | Rapor |

## 6. Defter (her adımda güncellenir)

- 2026-12-06: lab ölçümü (§1). Bizim gemi değerleri (L1): Sürü 225 can/45 hasar (5 dron), Nişancı 22/8, Kalkan
  400/12, Bombacı 75/50, Avcı 120/24, Tamir 500/36 onarım, Muhafız 680/12, Suikastçı 270/60, Mızrakçı 175/78,
  Girdap 750/94, EMP 750/94.
- 2026-12-06 owner cevapları: (1) Kamera savaş başında iki filoyu kadrajlar, savaş başlayınca serbest (zoom, kaydırma
  oyuncuda); (2) konuşlandırma = 4 hazır diziliş + gemiyi tek tek sürükleme; (3) kapsüller iki aşamada da atılır (2026-12-22: meydan sürerken yalnız meydana);
  (4) 40 sn'den sonra herkes hücuma geçer, meydanın süre sınırı yok (yalnız toplam 3 dk saati).
- Motor durumu: field.ts (adf5bff0), battle.ts (b1b95fcb), sunucu v3.0 (830938b2). Ölçüm: 23 gemi 10–21 sn,
  37 gemi 14–46 sn; meydan başına ~50 ms (23 gemi) / ~210 ms (37 gemi) sunucu süresi.
- Kuşatmada hangar gemi salmaz: ev filosu yalnız meydanda savaşır. Meydandaki yara kuşatmaya taşınır.
- Kimlik eşleşmesi: saldıran meydan gemisi idx = kuşatma birimi idx (ikisi de filo sırası, gövdeler ardışık).
- M3 (2ff315f7): telefonda iki aşamalı savaş. Kenar seçimi (başka meydana dokun), 4 diziliş çipi, gemiyi sürükleme,
  Saldır; meydanda iki filo, girişte kamera üsse geçer; kuşatmada gemiye/karta dokun → binaya dokun = emir.
  Kapsül meydana, kuşatmada üsse (2026-12-22). Alıştırma, tekrar ve KM5 lab yeni akışta.
- Gövde = çizilen gövde: `bodyRadius` 0.5 × SHIP_SIZE (0.4 iken gemiler görselde iç içe görünüyordu). Bu yüzden
  meydan 48×34 (konuş 12), meydanlar üsten 4 karo uzakta (köşede çakışmasın).
- AÇIK: kuşatmada `roomOf` hâlâ 0.42 × SHIP_SIZE; 0.5 yapınca ayarlı üç hareket testi bozuldu, geri alındı.
  Kuşatmada binanın çevresinde gemiler yine sıkışık görünebiliyor (M5 ölçümünde ele alınacak).
- Sıradaki: M4 (Ordu ekranında savunma dizilişi, surların dükkândan kalkması), sonra M5 ölçüm + playtest.

## 7. Okunabilirlik incelemesi (owner 2026-12-06, akşam)

Owner: "Neler oluyor, taktiğim işe yarıyor mu, bir dahakine şunu denerim" izlerken okunmalı; lab'ın yapıp bizim
yapamadığımız ne? Renk cümbüşü değil, gerekli yerde gerekli renk. Akış: 1 dk üssü incele + yön seç → süreli diziliş →
meydan → filo kaldığı yerden üsse ilerler, oyuncu isterse yapılara yönlendirir, yoksa kendileri saldırır.
El kitabı: GF-15 (okunabilirlik hiyerarşisi: tehdit > kendi birimlerim > hedefler > geri bildirim > süs; alt
katmanlar daha az doygun), UI-13 (tek sinyal rengi), UI-15 (bilgi yerde: halka, çerçeve).

Lab ölçümü (`$SP/labsim/labpace.ts`, 8 gemilik ayna/vitrin, 5×5 diziliş × 2 tohum): ilk atış ~1 sn, filoların yarısı
4–8 sn'de, savaş 12–20 sn. Silah menzili arena derinliğinin ~%60'ı (7,8 / 13), gövdenin ~25 katı.

| Lab'da var | Bizde (önce) | Karar |
|---|---|---|
| Uzun menzil: arka hat çarpışmanın çok gerisinde, ateş açık alanı kesen çizgi | Menzil 5–6 karo, gövde 2–2,7: herkes ortada yığın | Arka hat menzili 9–11 (gövdenin 4–5 katı, meydanın 1/4'ü+); ölçüm: arka hat medyan 6 karo geride, ön hat 1,4 |
| Takım rengi gövde (mavi/kırmızı), tür şekilden | Her tür ayrı boya + tür başına ayrı rim/egzoz/atış rengi (11 renk) | Bizim: buz mavisi, onların: turuncu-kırmızı. Gövde boyası savaşta soluk; rim takım renginde, ince ve sönük |
| Kalkanın çektiği alan halka olarak görünür | Görünmez | Yerde kesikli halka (TauntRings) |
| Arena çerçevesi | Meydan görünmez | Yerde kesikli meydan + konuş şeridi (FieldFrames) |
| Küçük vuruş efektleri | Her vuruşta halka, ateş topu, duman | Vuruş = küçük kıvılcım; büyük ateş yalnız gemi düşünce ve bombada |
| — | Egzoz gövdeden uzun, tür renginde | Kısa, takım renginde |
| Yarısı ~6 sn'de ölür | Yarısı ~6 sn'de (ayarla aynı: meydan hasarı ×0,75) | Kalır |

Akış farkları ve kararlar:
- Keşif tek adımdı (30 sn: yön + diziliş + sürükleme birlikte). → İki adım: **Yön** 60 sn (kamera üste, üssü
  incele; meydana ya da yön çipine dokun, "Bu yönden"), **Diziliş** 30 sn (çipler + sürükleme, "Saldır"). Süre
  biterse kendiliğinden geçer: yön süresi → dizilişe, diziliş süresi → saldırı başlar (baskın boşa gitmez).
  Sunucu keşif penceresi 45 sn → 105 sn (60 + 30 + 15 tolerans).
- Meydandan kuşatmaya geçiş: tüm filo 2 sn'de üs kenarında 1,6 karoluk şeride sıkışıyordu (ışınlanma hissi + kuşatma
  yığınının bir kaynağı). → Filo durduğu yerden, dizilişini koruyarak görünür hızla üsse ilerler; kenarın içinde
  derinliğini korur. İlerlerken verilen emir kuşatma başlayınca uygulanır.

Uygulandı (2026-12-07):
- Keşif iki adım: `LiveRaid.step` 'SIDE' | 'FORM', `confirmSide`, `scoutLeft` (60 + 30 sn, sıfırda kendiliğinden geçer).
  Yön adımında kamera üssün üstünde, yön çipleri + "Bu yönden"; diziliş adımında yön kilitli, çerçevede yalnız seçili
  meydan + şerit. Sunucu `SCOUT_MS` 105 sn. Antrenman aynı iki adım, süresiz.
- İlerleyiş: `ENTRY = { speed: 8 karo/sn, 1–5 sn }`, `entryAt`; filo dizilişini ve derinliğini koruyarak (sıra bozulmaz,
  yana kaymaz) kenarın 1–2,6 karo içine girer. İlerlerken bir yapıya dokunmak emir verir (kuşatma başlayınca uygulanır).
  Kamera ilerleyişte üssün yakın yarısına bakar (`LOOK_DEEP.advance`): filo ve üs aynı kadrajda.
- Renk (GF-15, UI-13): atışlar bizde tek buz mavisi, onlarda tek turuncu-kırmızı; yalnız onarım yeşil, kontrol (Vortex,
  EMP) mor. Tür atışın şeklinden okunur (Lancer artık ince plazma mızrağı, Sniper kıl inceliğinde ray). Savaşta gövde
  boyası %55 doygunluk; rim 1,0 px, %42 parlaklık (galaksi roketi ve park filosu da aynı ince rimi alır). Kalkan halkası
  %40, meydan çerçeveleri sönük.
- Açık: kuşatmada kalabalık (`roomOf`), M4 (savunma diziliş seçici), M5 (ölçüm + playtest).

## 8. Dokunarak kur (owner 2026-12-07)

Owner: yön düğmeyle değil meydana dokunarak; meydan ortasında yerde "seç / savaş" işareti; filo önceden dizili değil;
dokun → "emin misin" → diziliş; hazır dizilişler gizli, oyuncu kendisi dizer, süre uzun; onayda kamera sabit yakınlıkla
meydana süzülür; alttaki karttan tür seç, şeride dokun / basılı tut / basılı sürükle; seçili gemiler belli olmalı
(altta ince halka); seçiliye tekrar dokun = tüm tür, tekrar = tekli; hedef verince 2–3 sn kırmızı hedef işareti.
El kitabı: GF-03 (her dokunuş anında cevap), UI-15 (bilgi dünyada), GF-15, UI-13.

Kararlar:
- Yön adımı (60 sn): filo çizilmez; dört meydan sönük çerçeve, ortalarında yerde düz çapraz kılıç + dokunan el (el
  basıp kalkar; büyüyen hale yok). Dokunulan meydan parlar, kit `Dialog` sorar. Evet → diziliş; Vazgeç → seçim kalkar.
- Diziliş adımı 45 sn (sunucu keşif penceresi 60 + 45 + 15 = 120 sn). Kamera şeridin ortasına sabit yakınlıkla
  süzülür. Kartlar yerleştirilmemiş sayıyı gösterir; ilk kart seçili gelir, bir tür bitince sıradaki seçilir. Şeride
  dokun = bir gemi; basılı tut = her 130 ms bir gemi; şeritte basıp sürükle = parmağın yolu boyunca, yer açıldıkça.
  Yer dolu ise en yakın boş yer (≤1,5 karo). Yerleşmiş gemiye dokun = seç (döngü), sürükle = taşı (seçili grup
  birlikte). "Saldır" ya da süre bitince yerleştirilmemiş gemiler STANDART dizilişteki yerlerine en yakın boş yere
  iner (baskın boşa gitmez).
- Seçim: gemi(ler)in altında yerde ince sert halka (bizim buz mavisi), dizilişte ve savaşta. Döngü: seçili değil → tek;
  tek seçiliye tekrar → o türün hepsi; tür seçiliyken o türden birine → tek.
- Hedef emri: binanın üstünde 2,5 sn kırmızı hedef işareti (`military-combat-hud` "targeted", Synty) + seçili
  gemilerden binaya 0,8 sn ince kırmızı emir çizgileri. Komutlardan türetilir (yeni durum yok).
- Meydan boyu (ölçüm `$SP/labsim/walls.ts`, `strip.ts`): 23'e 23 ve 46'ya 46 filoda gemilerin %0,2–0,6'sı bir
  duvara dayanıyor, y aralığı 0,9–33 / 34; 46 gemi şeridin %34'ünü kaplıyor (69 gemi %51). Uzatma gerekmiyor; daha
  derin meydan kamerayı uzaklaştırır, iki filo telefonda küçülür. Yeniden bakılacak: 70+ gemilik filolar.
- Uygulandı (2026-12-07): `placeAt`, `moveChosen`, `tapShip`, `cancelSide`, `scoutTray`, `landAll` (liveRaid);
  `canStream`/`streamAt` (battleTouch, basılı tutma CameraRig `canStream` ile yalnız şeritte); `fieldMarks`
  (`MARK_DEEP` 8: meydan ortası geniş görüşte ekrana sığmıyordu), `chosenRings`, `targetMarks` (battleView);
  `BattleMarks.tsx`; seçim adımında kamera `ACROSS.battle` 58 karoya kadar açılır (yalnız savaş zemininde);
  dizilişte `lineUpZoom` (28 karo). Hazır dizilişler kodda duruyor, ekranda yok.

### 2026-12-07 — kuşatma kalabalığı ölçümü

- Ölçüm (`labsim/crowd*.ts`, 15–18 gemi, 3 tohum, Sürü hariç): kuşatmada saldıran gemilerin %50–70'i bir gövdeye değiyor, %22–35'i derin (>%30) iç içe.
- Kök neden 1 — giriş: hattın derinliği 1,6 karelik banda sıkışıyordu; arka sıralar `inside = 1` hattında üst üste iniyordu. Düzeltildi: giriş şeridi 3,4 kare (iki sıra); her gemi önden arkaya en yakın boş noktaya yana ya da geriye kayar, önündekini geçmez (`spreadEntries`). Test: 28 gemi, 4 taraf, hiç üst üste iniş yok.
- Kök neden 2 — `spreadOut` yalnız 3×3 kareye bakıyor (aralık 2,3 kareye çıkıyor). ±3 kare denendi: derin çakışma yalnız 3–5 puan düştü, ama "yolda savrulma" 0,006 sınırından 0,017'ye çıktı (12-05 "kaotik itişme" geri gelir). Geri alındı.
- Kalan çakışmanın çoğu aynı hedefe aynı koridordan uçan gemiler (moving+moving / moving+ring). CoC'de de birlikler yolda üst üste biner. Playtest'te göze batarsa: hedefi seçerken halka yeri baştan alınsın, gemi oraya kendi yolundan uçsun.

## 9. Owner 2026-12-07 (öğleden sonra): dar şerit, kılıç-el işareti, "savaş hâlâ anlaşılmıyor"

İstek: (1) diziliş şeridi dikeyde çok dar; (2) kılıç+el işareti kötü, alanda ortalanmalı; (3) savaş hızlı bitiyor, anlaşılmıyor:
mekanik, hareket, menzil bantları (yakın/orta/uzak), gemi başına zekâ derinlemesine incelensin; lab gibi "kim ne yapıyor"
görünsün. agy (gemini-4-neon-xhigh) fikir ortağı: `astera-agy/R1-battle-feel.md` → `R1-report.md`.

Yapıldı (commit bekliyor):
- MEYDAN 48×34/şerit 12 → 48×46/şerit 18; iki filo arası yine 10 kare. Arazi TERRAIN_HALF 110 → 140, zemin haritası 1280 px yeniden pişirildi, savaş geniş görünümü 58 → 82 kare (dört işaret telefonda görünür; test).
- Alan işareti: kılıç+el kaldırıldı (`$SP/stray`), alanın tam ortasında üsse bakan 3 chevron, uçtan içe yanıp sönen ışık (Synty Military HUD arrow-01).
- ENTRY.maxTicks 150 → 210 (derin şeritten uçuş).
- Kırmızı kalan 2 test (yeniden tasarımda çözülecek): BOMBER menzili 9 < açık alan 10; PINCER hiçbir eşleşmede kaybetmiyor.

Ölçüm — neden okunmuyor (`$SP/labsim/compare.ts`, `ourtable.ts`, `labtable.ts`):
- Meydan, rolleri lab'dan aldı ama SAYILAR CoC'den: Nişancı hp 29 / dps 7 (en zayıf silah); Girdap ve EMP hp 950 / dps 67 (en sert vuran
  ve en dayanıklı); Tamir hp 900 (Kalkan 600'den sağlam); Muhafız 1020. Lab: Nişancı 86 / 30 (atış 46), Girdap 74 / 2,6, EMP 74 / 3,7,
  Kalkan 320 + 170 kalkan + zırh 7 / 27. Görünen rol ile yapılan iş çelişiyor: "kim ne yapıyor" okunamaz.
- Ayna filo (2 Kalkan, 3 Nişancı, 1 Sürü, 2 Bombacı, 2 Suikastçı, 1 Tamir): lab 25 sn, bizim 18 sn. İlk ölümler lab 1,5 sn Sürü, 4,6 sn
  Suikastçı; bizde 6 sn'de Kalkan düşüyor (tank önce ölüyor).
- Telgraf yok: Nişancı/Mızrakçı atışı anlık; Bombacı mermisinin düşeceği yer görünmüyor.

agy R1 raporu (`astera-agy/R1-report.md`, 432 satır) aynı teşhis + ek: Kalkan'ın alay halkası hızlı gemileri tutamıyor (Sürü/Avcı
Kalkan'dan 2,2× hızlı, ilk saniyede önüne geçiyor); Muhafız aurası merkez-merkez ölçüldüğü için Kalkan'a hiç değmiyor (1,25+1,35 > 2,5);
Bombacı mermisi motorda 1 sn, ekranda 0,26 sn'de patlıyor; 11 gemiden 10'u ateş ettiği anda vuruyor (yolculuk yok).

### 9.1 Kararlar (owner 12-06: savaş kararları bende; denge sonra)

- K1 Meydan kendi sayılarıyla (`FIELD_STATS`, L1; seviye ×(1+0,08·(sv−1)) can ve hasara). Kuşatma CoC sayıları değişmez. Can iki aşama
  arasında ORAN olarak geçer (meydanda yarı can = kuşatmada yarı can). Başlangıç sayıları agy tablosu, ölçerek ayarlanır.
- K2 Tempo: ayna MIXED (23 gemi) 25–50 sn; Sürü dışında ilk ölüm ≥ 4 sn. Owner'ın sorusu: ateşi tek başına yavaşlatmak savaşı uyuşuk
  yapar; doğru kol: tanka bol can, uzun menzile seyrek-ağır-telgraflı atış, merminin yolculuğu. Sonuç aynı (daha uzun TTK) ama okunur.
- K3 Atış = nişan (telgraf, gemi tipine göre 0,1–0,6 sn) → mermi (uçuş süresi, hedefi izler; Bombacı mermisi noktaya düşer, kaçılabilir)
  → isabet. Olaylar: AIM, SHOT (uçuş tik), HIT/BURST iniş anında.
- K4 Beyinler: yürüyüş (temastan önce saf birlikte ilerler, ön safın hızıyla; Suikastçı hariç), Kalkan alayı boşluk ölçüsüyle 3,8,
  Nişancı yakına gelen Suikastçı/Sürü'ye döner ve kaçar, Muhafız aurası boşlukla ölçülür.
- K5 Sunum: Nişancı/Mızrakçı nişan çizgisi (ince, takım rengi), Bombacı düşüş halkası (uçuş boyunca), büyük vuruş/şifa sayısı, meydan
  güç çubuğu yalnız filolar. Kenar çizgisi KALIN YAPILMAZ (owner 12-06 ince/sönük istedi; agy kalınlaştırmayı önerdi, reddedildi).

## 10. Owner listesi 2026-12-07 akşam — kuyruk (küçükten büyüğe)

Agent (A1, sonnet; brief `scratchpad/brief-A1.md`): kartlarda "seçilebilir" rozeti · gemiye dokununca seçim (gölgeye değil;
gövde yüksekliğinde dokunma noktası) · kapsül yanında dalgalanan klan bayrağı (klanı varsa; owner 2026-12-27: klanın galakside uçurduğu bayrak skini, elle boyanan etiket değil; roket köprünün saldırana göre solunda, bayrak onun dış yanında) · kapsüle akan kaynak görünür olsun.

Ben (sırayla):
1. C Gemi boyları birbirine yakın (hafif büyük / hafif küçük).
2. D En yakın menzil bile dip dibe değil: tüm gemiler için alt sınır boşluk (MIN_GAP).
3. E Ateş (owner: "geminin ucundan çıkan ve hedefe kadar uzayan uzun bir ışın gibi değil. Çıkıp giden ışınlar gibi olmalı. (Mermi gibi
   düşün)"; düzeltme 12-07: "ışın istemiyorum demedim… kalitesiz ucuz ışın ise evet istemem"). Işın serbest; namludan hedefe
   uzanan ucuz çizgi değil, çıkıp giden kaliteli atım.
4. I Seçim belli olsun: hangi gemi seçili + seçme mekaniği keşfedilsin.
5. H Hedef bina: kare/nişangah/oklar yerine binanın silüet kenarı + zemini kırmızı, tepesinde küçük saldırı ikonu.
6. A Kopma/yenileme sonrası savaşa geri bağlanamama; iptal sonrası filo eve dönene dek galakside/üste görünmüyor.
7. K EN BÜYÜK: filo-filo yetenekleri. Her gemiye gözle görülür bir görev ve somut karşılık (alay, keskin nişancı, kanat,
   toplu vuruş, şifa, toplama/savurma); "X'e çok vurur" tipi görünmez çarpanlar yerine görünen mekanikler. Lab yeniden incelenir,
   iyi çözmüş oyunlar araştırılır (owner: CoC şart değil).

## 11. K — Filo-filo rolleri (owner 2026-12-07: "oyunun can damarı"; süre sınırı yok, kalite önce)

### 11.1 Teşhis
- Lab (`blindspace-combat-v4/apps/web/src/combat-lab`) sayı olarak bizimkinden zengin değil; farkı: her geminin GÖRÜNEN bir işi var
  (Kalkan 200° ön kalkanı + alay + gizliyi açığa çıkarma, Suikastçı gizli kanat izi, Bozucu zırh kırma ikonu, Tamir yeşil ip,
  Girdap çekim halkası, Bombacı halkası, hedef kilit çizgileri takım renginde, gemi başına harf/ikon, kalkan+can çubuğu).
- Bizde: rollerin çoğu görünmez çarpan (`FIELD_VS` ×2) ya da çizilmeyen durum. Oyuncu "X'e çok vurur"u göremez (owner).
- Araştırma: Clash Royale — karşılık FİZİKSEL (alan hasarı kümeyi siler, gözle görülür); her seviye +%10 can/hasar, etkileşim
  değişmez. TFT — suikastçı en uzak arka safa atlar; karşılığı tankı kenara koymak, kümelemek (yerleşim kararı). Mechabellum —
  birimler yerleştiği yerde kalır, karşılık yerleşimle kurulur; tek birim değil karışım kazanır. Game Developer "In defense of
  hard counters" — sert, okunur karşılıklar strateji yaratır. Prototip (Auto_battlier PR#1): kanat birimleri ön kalkan açısının
  ARKASINA yol bulur; tank cephesi yönü korur.

### 11.2 İlke
Her geminin (1) tek cümlelik görünür işi, (2) görünür bir karşılığı, (3) o işi anlatan tek efekti olur. Görünmez çarpan yalnız ince
ayar için kalır. Karşılıklar yerleşim ve formasyonla kurulabilir olmalı (akıl oyunu kararda, izlemede okunur).

### 11.3 Roller (ilk taslak; ölçerek ayarlanır)
| Gemi | Görünür işi | Görünür karşılığı |
|---|---|---|
| Kalkan | Ön kalkanı (açı) ÖNÜNDEN geçen mermiyi FİZİKSEL olarak durdurur; yakındaki düşman ateşini üstüne çeker | Arkadan/yandan gelen (Suikastçı), Mızrakçı delici atışı, Bozucu kalkanı söndürür |
| Muhafız | Yanındakilere kubbe: kubbe içindekine gelen hasar azalır (kubbe çizilir, vurulunca parlar) | Bozucu kubbeyi patlatır; kubbe dışına çeken Girdap |
| Sürü | 5 küçük gövde, hedefe yapışır, yolunu keser (gövde engeli) | Bombacı/Bozucu alan atışı kümeyi siler (gözle) |
| Avcı | Koruma: kendi arka safına dalan düşmana (Suikastçı/Sürü) koşar ve onu keser | Kalkan alayı onu çeker; Nişancı uzaktan |
| Suikastçı | Gizli, geniş kanattan arkaya dolanır, arka safa atlar, ilk vuruş ağır | Kalkan/Muhafız yakınında açığa çıkar; Avcı keser; Nişancı döner kaçar |
| Tamir | Yeşil ip: en yaralıyı onarır, ipin ucunda can dolar | Bozucu ipi keser; Suikastçı/Nişancı odaklar |
| Girdap | Kümeyi bir noktaya çeker ve yavaşlatır (Bombacı ile kombo) | Dağınık formasyon; düşük can |
| Bozucu | Darbe: alandaki kalkan, kubbe, ip, gizlilik söner (ikonlu) | Düşük can, orta menzil: Suikastçı/Nişancı |
| Bombacı | Yere düşüş halkası, alan hasarı, kaçılabilir | Dağınık hat; Suikastçı |
| Mızrakçı | Düz çizgide DELEN atış: yol üstündeki her gemiyi deler, kalkanı geçer | Sürü (çok küçük gövde, ucuz); Suikastçı |
| Nişancı | En uzun menzil, nişan çizgisi, öncelik: Tamir/Bozucu/Girdap (destek avcısı) | Kalkan önü durdurur; Suikastçı |

### 11.4 Sıra (her adım: test → motor → görünüm + VFX brifi → 350px çekim → ölçüm)
K1 Kalkan mermi durdurur (ön açı) · K2 Mızrakçı delici çizgi · K3 Bozucu söndürme (kalkan/kubbe/ip/gizlilik) · K4 Avcı koruma
(peel) · K5 Suikastçı kanat + arka safa atlama + açığa çıkma görünür · K6 Muhafız kubbesi çizilir · K7 Nişancı destek avı ·
K8 Sürü gövde engeli · K9 Formasyon karşılık tablosu (kırmızı test) yeşil · K10 rol ikonları/çubuklar/kilit çizgileri sunumu.

### 11.5 Başka oyunlardan alınacak mekanikler (araştırma 2026-12-07)
- **Starsector** (fractalsoftworks.com, starsector.wiki.gg): kalkan YÖNLÜ ve yayı ekranda görünür; kalkanın kendi dayanımı (flux) var,
  çok yüklenince AŞIRI YÜK ile kalkan düşer ve gemi birkaç saniye savunmasız kalır (görünür kırılma) → odak ateş ödülü. Faz/gizlilik
  gemisi saydam titreşimle çizilir; çıkarken kısa bir an savunmasızdır. EMP arkları gövdede gezinir ve silahları susturur.
  Nokta savunma (PD) gelen füzeyi havada vurur: görünür karşılık. → Bizde: Kalkan bariyerinin dayanımı + aşırı yük kırılması (K1b),
  Avcı'nın Bombacı mermisini havada vurması (K4b), Bozucu arkları susturulan gemide gezinsin (K3).
- **Gratuitous Space Battles** (positech.co.uk): gemiye savaş öncesi "emir" (menzilde kal, şu tipi önceliklendir, eşlik et) verilir;
  savaşı oyuncu izler ama sonucu emirler belirler. → Bizde ileride: kart başına basit emir (öncelik hedef). Şimdilik değil, not.
- **TABS / Landfall** (gamedeveloper.com): birim silüeti abartılı ve tek bakışta okunur; vuruşun ağırlığı (savrulma, geri tepme)
  izlemeyi eğlenceli yapar. → Bizde: ağır vuruş hedefi kısa iter (Mızrakçı, Bombacı patlaması), gemi yan yatar.
- **Clash Royale** (GDC, Engblom): karşılık fiziksel ve görünür; seviye her şeyi aynı oranda büyütür, etkileşim değişmez.
- **TFT**: suikastçı en uzak arka safa atlar; karşılığı yerleşim (kenar, kümelenme). **Mechabellum**: yerleşim kalıcı, karşılık
  yerleşimle kurulur; karışım tek birimden üstün.

## 12. Efektler ve oyuncuya sunuş (owner 2026-12-07: "Efektlerin kalitesi, oranı ve güzel anlaşılır yapılmış olması da tabiki çok
önemli… bunu çok iyi bir şekilde sunmalıyız"; "Vuruş effectleri, hasar yeme, invis, kapsül bufflarının effectleri vs. gibi tüm var
olan ve eklenmesi iyi olacak effectler… Oyuncuya sunuşun en kritik konusu.")

Bu bölüm §11'deki her mekaniğin GÖRÜNEN yüzüdür; bir mekanik efekti ve sunumu bitmeden bitmiş sayılmaz. Her efekt: 3 satırlık VFX
briefi (dünyada ne oluyor · kütüphaneden hangi asset · neden bu olayı anlatıyor), önce kütüphane, 350 px'te kare kare çekim, S22'de
kare hızı. Yumuşak yuvarlak parlama ve büyüyen hale yok.

### 12.1 Envanter: bugün ne var, sorun ne, hedef ne
| Olay | Bugün | Sorun | Hedef |
|---|---|---|---|
| Atış (11 gemi) | Gemi başına namlu ağzı + uçan atım + isabet (`siegeFx.ts` strikeMotes); meydanda uçuş motorla eş (`flown`) | Atımlar birbirine benziyor, ucuz duruyor; hangi geminin vurduğu tipinden okunmuyor | Her geminin TEK imzası: Nişancı ince hızlı ray izi, Mızrakçı kalın şarjlı delici mızrak (ışın olabilir, ama çıkıp giden), Bombacı kavisli havan, Sürü küçük hızlı darbeler, Avcı ikiz mermi, Kalkan ağır plazma, Bozucu ark topu, Girdap çekim küresi. Hız ve iz uzunluğu rolü anlatır |
| Nişan (telgraf) | Nişancı/Mızrakçı köşeli kilit, Bombacı düşüş halkası | Mızrakçı'nın şarjı görünmüyor | Mızrakçı namlusunda dolan şarj (çizgi değil), kilit kırmızılaşarak kapanır; Bombacı halkası düşüş anına sayar |
| İsabet / hasar yeme | Gövdede beyaz parlama (`Hulls.tsx` flash), isabette kıvılcım; HIT/HURT için ayrı efekt yok | Ağır ve hafif vuruş aynı görünüyor | Vuruş ağırlığı: hafif = küçük kıvılcım; ağır = parça saçılması + kısa itme + gövde sarsıntısı; büyük vuruşta hasar sayısı (Sürü vuruşları sayısız) |
| Yaralı gemi | Yok (binalarda duman/ateş var) | Kim ölmek üzere okunmuyor | Yarı canda gövdeden ince duman, çeyrekte kıvılcım ve alev; can çubuğu vurulunca görünür (var) |
| Ölüm | `LOSS`: patlama, parçalar, düşen enkaz, yanık iz | İyi; boyuta göre ölçeklenmeli | Gövde boyuna göre; Kalkan ölümü büyük olay (sarsıntı + ses) |
| Kalkan bariyeri | K1 altıgen yay (durdurulan atışta) | Bariyerin dayanımı yok, kırılması yok | Dayanım + aşırı yük: yay çatlar, parçalanır, 3 sn kapalı; geri gelişte yay yeniden örülür |
| Alay (taunt) | Yer halkası (`tauntRings`) | Kimin çekildiği görünmüyor | Çekilen düşmanın kilidi Kalkan'a döner (kısa çizgi değil, hedef işareti Kalkan'ın üstünde) |
| Gizlilik | Gizli gemide yalnız kenar atıyor; DÜŞMANIN gizli Suikastçısı da çiziliyor | Bilgi sızıyor; gizlilik "görünmez" hissettirmiyor | Kendi gizlimiz: kırılma/titreşen saydam gövde; düşmanınki: görünmez, yalnız Kalkan/Muhafız yakınında ince bozulma; açığa çıkış: ani dekloak kesiği + ilk ağır vuruş |
| Muhafız kubbesi | Çizilmiyor | Etkisi görünmez | Kubbe zemini + vurulunca altıgen parıltı (bariyerle aynı aile, farklı renk) |
| Tamir ipi | `HEAL`: kısa plazma + artı işaretleri | İp anlık; kim onarılıyor okunmuyor | Sürekli yeşil ip (çıkıp giden darbelerle), ucunda can dolarken artılar; ip kesilince kopma efekti |
| Girdap | Vuruşta çekim efekti; kalıcı kuyu çizilmiyor | 2,5 sn'lik alan görünmez | Yerde dönen çekim alanı, içindeki gemiler merkeze kayar (hareket zaten motorda) |
| Bozucu darbesi | Vuruş anında elektrik | Susturma süresi görünmez | Susturulan gemide gezinen ark + kalkan/ip/kubbe söner (K3) |
| Kapsüller | `CapsuleZones.tsx`: Öfke kıvılcımı, Onarım artıları, Plazma yıldırımı, Bozucu bulut, Kırıcı çatlak (kuşatma + meydan alanı) | Alan görünüyor ama ETKİLENEN gemi işaretlenmiyor; atış anı (kapsülün düşüşü) zayıf | Atış: kapsülün yörüngeden düşüşü + iniş halkası; etkilenen gemide buff izi (Öfke: kırmızı-mor motor izi; Onarım: yükselen artılar; Bozucu: düşman gövdesinde paslanma) |
| Hedef bina | Kırmızı kare + oklar | Owner: "bok gibi" | H: bina silüetinin kenarı + zemini kırmızı, tepede küçük saldırı ikonu |
| Seçim | Gemi altında zayıf halka | Ne seçili okunmuyor | I: seçili gemi kenarı + zemin işareti belirgin, kartla eşleşen renk; ilk savaşta seçme ipucu |
| Ganimet | Kapsüle akan parçalar (A2, agent) | İnce çubuklar ucuz | Kavisli uçan parçalar + kısa iz + iniş kıvılcımı + sayı |
| Faz geçişi | "Kuşatma" yazısı, giriş uçuşu | Sade | Meydan bitişinde kısa kamera vuruşu, kazanan hattın uçuşu |
| Ses | `battleSound.ts` vuruş/patlama | Nişan, blok, gizlilik, kapsül sesleri yok | Kalkan bloğu "tınk", kilit bip, dekloak fısıltısı, kapsül iniş gümbürtüsü |

### 12.2 Oran (yoğunluk) kuralı
- Aynı anda ekrandaki efekt bütçesi; öncelik: ölüm > blok/aşırı yük > ağır vuruş > kapsül > hafif vuruş. Sürü vuruşları sönük.
- Renk disiplini: bizim ateşimiz tek soğuk ton, onlarınki tek sıcak ton; rol renkleri yalnız rol olaylarında (Tamir yeşil, Bozucu
  mavi-beyaz ark, Girdap mor).
- Ölçüm: her adımda 350 px kare dizisi + kısa video; "hangi gemi ne yaptı" sorusu tek bakışta cevaplanmıyorsa geçmez.

### 12.3 Sıra (§11 K adımlarıyla birlikte, her mekanik efektiyle teslim edilir)
X1 Atış imzaları + isabet ağırlığı · X2 Yaralı gemi dumanı/kıvılcımı · X3 Gizlilik (kendi/düşman/açığa çıkış) · X4 Kalkan dayanımı +
aşırı yük kırılması (K1b) · X5 Muhafız kubbesi, Tamir ipi, Girdap kuyusu, Bozucu ark/söndürme · X6 Kapsül düşüşü + buff izleri ·
X7 Hedef bina (H) + seçim (I) · X8 Ses · X9 Yoğunluk bütçesi ve son geçiş.

## 13. Motor incelemesi R2 (agy gemini-4-neon-xhigh, 2026-12-08) ve değerlendirmesi

Owner 2026-12-07: "Motorların logic'ini ve savaş logic'ini bütün olarak -> agy neon xhigh agent'ına review ettir. Agenttan
gelen sonuçları, değerlendir." Rapor: `~/Desktop/Coding/MyProjects/astera-agy/R2-report.md`; kanıt testleri (19 hata + 7 denge
probu) `astera-agy/R2-probes/` altında (worktree'den çıkarıldı). Her bulgu kodda yeniden okundu; 19 hata probu burada yeşil.

### 13.1 Kabul: önce düzeltilecek (R2-F, K3'ten önce)
- F1 Mızrakçı plana ters (bizim hatamız, K2): §11.3 "kalkanı geçer" diyor; kod `release()` içinde kalkan kontrolünü `lance()`tan
  önce yapıyor, yani kalkan önündeki gemiler de vurulmuyor (P10). Görünümde `LANCE` anına `to: mark` verildiği için ışın hedefte
  kesiliyor (`battleView.ts:98`, `motesOf` `dst`). Düzeltme: mızrak bariyeri geçer (bariyeri de aşındırır), ışın sonuna kadar gider.
- F2 Meydan olayları kuşatma boyunca her tick yeniden oynuyor (P13): `liveRaid.ts:409` meydan bittikten sonra da `field.events`i
  ekliyor; son meydan tick'inin patlama/ses olayları 30 Hz tekrar eder.
- F3 Yenilen saldırgan kuşatmaya giriyor (P1): yalnız Tamir sağ kalınca `winner = 'DEFENSE'` ama `leaveField` yalnız `null`a bakıyor.
- F4 Gizli Ark Direği kilidi (P7): yalnız gizli bina kalınca gemiler 180 sn boş bekliyor, 3★ alınamıyor; `applyOrders` gizli binaya
  emir kabul ediyor.
- F5 Nişan süresi döngüye ekleniyor (P17): gerçek atış aralığı `attackTicks + aimTicks` (Mızrakçı 3,6 sn). Nişan döngünün içinde olmalı.
- F6 Yapışkan hedef (P8): menzil+2,5 içindeki eski hedef, KITE tehdit kontrolünden önce tutuluyor; Nişancı dibindeki Suikastçıdan
  kaçmıyor.
- F7 Kör yürüyüş + kaymış şekiller (E1/E2): `SHAPES` merkezi 20 (alan 48), `march()` yalnız düz ilerliyor; sağ kanattan konuşlanma
  savunma yakın dövüşçülerini 40 sn duvara yürütüyor (0/10 kayıp 5/10 galibiyete dönüyor). Merkez düzeltilir, yürüyüş en yakın
  düşmanın x'ine döner.
- F8 Blok kararı uçuşta değişiyor (P11): `BLOCK` atışta yayınlanıyor, isabet anında yeniden hesaplanıyor; karar atışta verilip
  mermide taşınır. Modül düzeyindeki `marchSpeed` (2.3) `FieldState`e taşınır.
- F9 Ayna maçlarda savunma kazanıyor (M3 Nişancı-Nişancı): sıra yanlılığı; aynı tick hasarı eşzamanlı uygulanır.
- F10 Kuşatma girişinde gemi bina içinde doğuyor (P5/P6), ölü meydan gemileri `spiralDrop`a giriyor.

### 13.2 Kabul: sunucu güveni ve determinizm (R2-S, R2-D)
- S1 Toplam komut sınırı yok, emirde tekrarlı gemi ve var olmayan bina kabul ediliyor, sıralama her eklemede (2.4).
- S2 Geç komut: `finish` ile tick 1'e kadar geri komut eklenebiliyor (2.5/1); onaylanan tick'ten eski komut reddedilir.
- S3 `validatePlan` üst üste 20 gemiye izin veriyor (P14); arayüzün kuralı sunucuya taşınır.
- S4 `V2_ENGINE_VERSION` K1/K1b/K2'den beri `v3.1`: eski tekrarlar yeni motorla yanlış oynar. Her motor değişikliğinde artırılır;
  `endTick` saklanır.
- S5 İstemci kutusu (`takeOutbox`) onay gelmeden `sent` artırıyor; 409 sonrası 3★ galibiyet "yenilgi" görünüyor. Owner'ın A hatasıyla
  (kopma/yenileme sonrası savaşa dönememe) birlikte yapılır.
- D1 `siege2d` içinde `Math.hypot/atan2/cos/sin` ve `localeCompare` var; çapraz motor (Chromium/WebKit/Firefox) testi yalnız eski
  `combat2d`yi koşuyor. `createBattle` için çapraz motor hash testi eklenir, sıcak yollar `sqrt` tabanlı yazılır.

### 13.3 Kabul: K/X adımlarına eklenenler
- K3: bariyer yenilenmesi ve Muhafız auraları susturulunca durur; susturma ≥ Bozucu döngüsü (şimdi 3,0 < 3,67 sn).
- K4: `FieldShell`e kimlik ve anlık konum (vurulabilsin); Bombacı iniş halkası uçuş boyunca görünür.
- K5: gizlilik 10 sn kanatta bitiyor (E4); düşman gizlisi çiziliyor.
- K6: Muhafız `lead 1,6` yarıçaplardan küçük, korunanın gövdesine çarpıp titriyor; kuşatmada emri yok sayıyor (P15).
- K7: Nişancı hâlâ `HEAVIEST`; destek avcısı olacak.
- K9: Kalkan tek tip filoda 8G-1M; Nişancı/Mızrakçı/Girdap/Bozucu 1v1 sıfır gövde hasarı (M2/M3); Kalkan+Muhafız+Tamir 180 sn
  kilit (E3). F1 ve F5 sonrası yeniden ölçülür. F9 sonrası (motor adil sıralı): adil formasyon matrisinde FORTRESS > STANDARD >
  PINCER > HOOK, "her formasyonun bir karşılığı var" testi `it.skip` (gerekçeli); denge geçişinde yeniden kurulur.
- X1: isabet efekti atış anında sabitlenen hedef yerinde değil, iniş olayında çıkar (hedef ölürse boşluğa patlama yok); silah
  imzaları (`flown()` dört silahı tek `BOLT`a indiriyor).
- X5: `WELL`/`PULSE` çizilmiyor; Tamir `MEND_SPLASH` yalnız Sürü'de çalışıyor (P9).
- X9: ortalama ayna 33,9 sn, tick'lerin %54'ü boş, 1 sn'de 9 ölüm kümesi; Bombacı hasarın %30'u.
- Küçük görünüm: alay halkası kuşatmada açık, alan kimliği dizi sırası, FORM sırasında 60 Hz `createField`, Yanık'ta sürekli beyaz
  parlama.
- Küçük kural: meydan kapsülü 241 tick (P12), meydanda Plazma Muhafızı yok sayıyor, Kırıcı meydanda boşa harcanıyor, ENTRY'de atılan
  meydan kapsülü harita dışına düşüyor; ENTRY 5400'ü aşıyor (P4); kuşatma `actHealer`/`claimPlace` (P16); 60 Sürü dizilişi alan
  dışına taşıyor (P14).

### 13.4 Başka işin içinde (araştırma ağacı, commit edilmemiş hunk'lar; dokunulmaz, owner'a bildirildi)
- P2 kritik: `HULL_PLATE` saldırgan canını yükseltince `hpLost ≥ shipMaxHp` çıkıyor; `normalizeHpDamage` hata atıyor, baskın
  çözülemiyor, iki üs `underAttack` kilidinde kalıyor.
- P3: `FORTRESS_SHIELD` 30 sn'si meydan+giriş sırasında bitiyor, kuşatmaya hiç ulaşmıyor. `barrierMax` `shipHp`i yok sayıyor.

### 13.5 Ret / ertelenen
- P18 "tick 0 teslimiyle bedava keşif" kritik değil: arayüz gizli tuzakları göstermiyor; veri istemci simülasyonu gereği istemcide.
  Teslimiyete bedel koymak risk/ödül kararıdır, owner'a sorulacak.
- P19 "meydanda tohum etkisiz": deterministik savaş istenen şey; rastgelelik eklenmez (yanlılık F9'da çözülür).
- Seviye ölçeği (meydan +%8/seviye, kuşatma CoC tabloları) dengedir; owner "dengeyi şimdilik boşver" dedi, denge geçişine bırakıldı.

## 14. Yol haritası 2026-12-08: teslim cezası (Q), rakip formasyonu (V) ve eldeki işler

Owner 2026-12-08: "Oyuncular gerçekten savaşı kaçırdığında değil ama savaşı başlatıp hemen teslim olursa, evet ceza verelim:
Geri dönüş yakıtını zaten hiç bir şekilde iade etmemeliyiz. Hemen teslim olanlarada: 1 saat savaşamama cooldown'ı verelim
(filo komutana kızdı gibi bir şey uyduralım), eksi kupa verelim ve o saldırdıgı kişeye ise 4 saat saldıramasın. Şimdi elinde
olan tasklarla birlikte bu yeni düzenlemeleri: düzgün, temiz, detaylı ve dikkatlice planla ve başla. Ek istegim: rakibin
formasyonunun görülmesini istiyorum. İlk aşamada bir alan seçince rakibin formasyonu görünsün. Böylece saldıran oyuncu taktik
yapabilme keyfini, zevkini, ayrıcalıgını yaşasın."

### 14.1 Q: erken teslim cezası
Bugün: "Savaşı bitir" `finish(endTick)` gönderir; 0 yıldız → saldıran `trophyOffer.loss` kaybeder, savunan kazanır. Yakıt
fırlatmada gidiş-dönüş alınır; dönüş görevi `fuelPaid: 0`, iade yolu yok (abort/expire/teslim dahil).
- Q1 "Hemen" = oyuncunun kendisi bitirdi (`endTick` var) ve savaş saati 30 sn'den az (`EARLY_QUIT_TICKS = 900`). Savaş kendiliğinden
  bitti (filo öldü, süre doldu), bağlantı koptu (SILENCE/TTL, `endTick` yok), yörünge süresi doldu ya da keşifte geri çekildi →
  ceza yok ("gerçekten kaçırdığında değil").
- Q2 Ceza: (a) saldıran normal yenilgi kupasını kaybeder (`offer.loss`), **savunan kupa kazanmaz** (arkadaşla kupa besleme
  yolu kapanır; karar Claude, gerekçe bu); (b) 1 saat hiçbir yere saldırı yok: "Filon kırgın"; (c) aynı oyuncuya 4 saat saldırı
  yok. Tarafsız üste (korsan) yalnız (b) işler, kişi yok. Yakıt iadesi zaten yok; testle kilitlenir.
- Q3 Kayıt: `result.quit = true` + `resolvedAt`. Engeller sorgudan okunur (yeni sütun, migration yok): saldıranın son 1 saatteki
  `quit` baskını → `FLEET_UPSET {until}`; bu savunana son 4 saatteki → `TARGET_QUIT {until}`. `assertBaseRaid` içinde.
- Q4 Arayüz: "Savaşı bitir" onayı ilk 30 sn'de bedeli yazar (kupa, 1 sa, 4 sa); sonra eski onay. Galakside saldırı düğmesi kapalı
  ve kalan süreyi söyler (`BaseView.quitUntil`, `quitBans[{planetId, until}]`). Sonuç kartında ceza satırı. 6 dil.
- Q5 Yanlış teslim olmaz: ara kayıt (checkpoint) hatası bugün `finish()` → teslim gönderiyor. Ağ hatasında savaş sürer, kutu
  onaylanınca boşalır (R2 S5a); 409'da sonuç okunur, `endTick` gönderilmez. Sonuç okuma tek baskın uç noktasından (S5b).
- Testler (önce yazılır): rules `isEarlyQuit` sınırları (899/900/null); server: erken teslim → quit, kupalar (saldıran −loss,
  savunan 0), 1 sa içinde başka hedefe ret + 1 sa sonra kabul, aynı hedefe 4 sa ret + sonra kabul, 30 sn sonrası teslim cezasız,
  SILENCE çözümü cezasız, tarafsız üste yalnız 1 sa, yakıt iadesi yok; web: onay metni 30 sn öncesi/sonrası, galaksi düğmesi,
  checkpoint hatası teslim göndermez.

### 14.2 V: alan seçince rakip formasyonu görünür
Bugün savunan filo ve formasyonu yalnız `commit` cevabında (`beginBattle`) gelir; keşifte görünmez. Snapshot keşifte zaten
alınıyor (`scoutRaid`: garnizon + formasyon).
- V1 `ScoutView.base.defence = { ships: {ship, level}[], formation }` (snapshot'tan; oyuncu ve tarafsız üs).
- V2 Alan seçilince (SIDE adımı, `chooseSide`) ve dizilişte (FORM) savunan gemiler savaşın başlayacağı yerlerde durur: önizleme
  alanı `createField` ile **gerçek başlangıç** konumlarından kurulur (savaşla birebir), bir kez kurulur, her karede değil (R2 küçük).
- V3 Okunurluk: düşman rengi, sınıf simgesi kartlardaki gibi; dokunulan düşman gemisinin adı/rolü (K10 ile aynı dil).
- Testler: server keşif cevabında savunma filosu ve formasyonu; web: SIDE seçimiyle düşman sprite'ları formasyon yerlerinde,
  savaş başlayınca aynı yerlerden başlar.

### 14.3 Sıra (bağımlılık + önem; owner: küçük/az önemli → agent, önemli → Claude)
1. Q + Q5 + R2 S1/S2/S5 (aynı dosyalar: `siege.ts`, `raids.ts`, `liveRaid.ts`, `LiveRaidScreen.tsx`). Claude.
2. V. Claude.
3. A: kopma/yenileme sonrası savaşa dönüş (SCOUTING/ACTIVE devam ucu, istemci hızlı ileri sarma) + iptalden sonra filonun
   galakside/üste görünmemesi. Claude.
4. R2-F1…F10 motor düzeltmeleri + S3 + S4 sürüm. Claude.
5. K3…K10 + X1…X9 (Starsector/GSB'ye her adımda bakılır). Claude.
6. D1 çapraz motor determinizm testi. Claude.
- Paralel: sonnet agent A2 kapsül ganimeti + klan bayrağı (ayrı dosyalar). R2 küçük görünüm/kural kusurları (§13.3 "küçük") V ve
  X dosyalarıyla çakışmadığında agent'a.
- Araştırma ağacı kodundaki P2 (`HULL_PLATE` çökmesi) ve P3 o işin sahibine; birleşmeden önce kapanmalı.

### 14.4 Durum (defter)
- 2026-12-08 adım 1 bitti: Q `26b5b3fa` + `fe5dfb04` (erken teslim: kupa, 1 sa/4 sa yasak, yakıt iadesi yok; onay metni, galaksi
  düğmesi, sonuç kartı; ara kayıt hatası teslim değil), S1/S2/F2 + duvar saati `ebf3bb07` (600 komut, tekrarlı gemi yok, son
  duyulandan 5 sn eski komut `LATE`; canlı savaş duvar saatiyle adımlar, gizli sekme sessizce yetişir; meydan olayları bir kez).
  Not: istemcinin duvar saati A'nın (yeniden bağlanma) temeli: yenilemede `startedAt = şimdi − sunucu geçen süre`.
- Peer'ın commit edilmemiş `TARGET_UNDER_ATTACK` kuralı 3 sunucu testini kırmızı yapıyor (benim değil).
- 2026-12-08 adım 2 bitti: V `372a680b`. Keşif cevabı ev filosunu ve dizilişini taşır (hangi binada kim olduğu gizli). Meydana
  dokununca ev filosu savaşın onu başlatacağı yerde, savaşın numarasıyla görünür (başlangıçta sıçrama yok); kalkanları saldırana
  bakar. Yön sorusu pencereden alta indi, kamera ev filosunun ortasına bakar. Görsel: 350 px ekran görüntüsüyle doğrulandı.
  Starsector/GSB notu: ikisinde de savaş öncesi düşman dizilişi görülür (GSB'de tamamen); bizde yalnız meydan seçilince.
- 2026-12-08 adım 3 bitti: A `5243057e`. `POST /raids/:id/resume`: keşifte aynı görünüm + geçen süre (saat baştan başlamaz),
  savaşta tüm üs + bütün emirler + geçen süre; dönüş "duyulan söz" sayılır (SILENCE çözmez). Üs ekranı yarım kalan baskını
  kendisi açar; savaş emirlerden yeniden kurulup sunucu saatine yetişir, hiçbir şey iki kez gönderilmez. Kök neden (iptal sonrası
  görünmeyen filo): savaş ekranı `pending`'i tazelemiyordu; galaksideki kendi filolar oradan çiziliyor (`RAID_READS`).
  Görsel: yeni arayüz yok (mevcut ekranlar); canlı yenileme senaryosu yerel DB'de elle denenmedi.
- 2026-12-08 adım 4 + 6 bitti (R2 motor düzeltmeleri): F1 `2d9371a4` (mızrak bariyerden geçer), F3 `db17fdd2` (yalnız meydanı
  kazanan kuşatmaya), F4 `a6eabf05` (yalnız kalan gizli pilon görünür; görülmemiş binaya emir yok), F5 `9c0d1f8d` (nişan vuruş
  aralığının içinde), F6 `749e435c` (arkadaki silah kendine ulaşana döner), F10 `093844c6` (giriş bina dışı, yan yana; ölü gemi
  yer tutmaz), F7 `76b97a02` (dizilişler ortada; hat yandaki düşmana döner), F8 `dea9f2a1` (engellenen atış engelli kalır), F9
  `3b62ea92` (iki taraf aynı adımda; ayna aynadır), S3 `401d397c` (sunucu dizilim kuralını uygular: oda şeritte, üst üste yok;
  tam filo her zaman sığar), S4 + D1 `9577788e` (motor `v3.2`; altın iki aşamalı savaşlar; çapraz motor koşusu meydanın
  `Math.hypot/atan2/sin/cos` yüzünden motorlar arasında ayrıştığını buldu, `detSin/detCos/detAtan2` + `sqrt` ile dört motor aynı).
  Formasyon karşılığı bulgusu §13.3 K9'da.
- Sıradaki: owner'ın 2026-12-08 "savaş oyunun kalbi" raporu ve planı (K/X adımları bu planın içinde yeniden sıralanacak).

