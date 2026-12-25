# Astera Online (v2) — Güncel Game Design Brief

- **Tarih:** 2026-12-03 *(Review & Düzeltme: 2026-12-04)*
- **Referans Kod Tabanı:** `blindspace-astera-v2` (`feat/astera-v2` @ `f1db91d6` + commit'lenmemiş G7b çalışma ağacı)
- **Durum:** Owner ile etkileşimli olarak oluşturulan **güncel tasarım niyeti** belgesidir. Eski `docs/` belgelerindeki veya kodda şu an çalışan mekaniklerdeki varsayımlar değil, yalnızca bu çalışmada teyit edilen niyetler esas alınmıştır.
- **Kullanım Kuralı:** Bu belge *ne istediğimizi* tanımlar; açık bırakılan sorular, kapsam gerilimleri ve henüz konuşulmamış alanlar sessizce çözülmeden açıkça işaretlenmiştir.

---

## 1. Ürün Kimliği ve Hedef Deneyim (Özet)

Astera Online v2, **Evren → Yaşayan 3B Küresel Galaksi → Gezegen Üssü** şeklinde 3 katmanlı, **kalıcı (sıfırlanmayan)**, mobil öncelikli bir uzay strateji oyunudur:

- **Üs ve Savaş Katmanı:** Clash of Clans benzeri yerleştirilebilir ızgara üssü, akıllı savunma tasarımı ve gerçek zamanlı parmakla gemi bırakma (canlı çıkarma) kuşatması.
- **Galaksi Katmanı:** Rastgele eşleştirme yerine yaşayan küresel bir galakside komşuları gözleme, fırsat kollama (*"filosu çıktı, tam zamanı"*, *"dişe diş kapışırız ama şöyle saldırırsam kazanırım"*), dostluk/klan kurma, düşmanlık edinme ve kupa/puan ile statü sergileme — seçilmiş OGame mekaniklerinin görsel ve anlaşılır bir yoruma dönüştürülmüş hâli.
- **Hedef Oyuncu ve Seans Ritmi:** 18–35 yaş arası erkek mobil oyuncular; çoğunlukla günde birkaç kez **3–10 dakikalık**, gerektiğinde **15–30 dakikaya** uzayabilen veya 5–10 dakika sonra geri dönülen seanslar.
- **Duygusal Denge:** *Yarı rahat / yarı gergin (mid-core)* — oyuncu ne sürekli saldırı korkusu ve stres yaşamalı, ne de risksiz/anlamsız derecede yumuşak (fazla cosy) hissetmeli.

---

## 2. Kesinleşen Güncel Tasarım Kararları

### 2.1 Dünya Yapısı ve Temel Döngü
- **3 Ayrı Ekran:** Evren → Küresel Galaksi → Gezegen Üssü.
- **Tek Kalıcı Ana Gezegen (Güncel Kapsam):** Her oyuncu tek ana gezegendeki üssünü kalıcı olarak büyütür. Sezon sıfırlaması **kesinlikle yoktur** (önceki canlı deneyimde sıfırlama oyuncuları kaçırdı).
- **Uçuş Temposu:** Gerçek mesafe, hız ve yakıta bağlı uçuşlar. Yakın komşulara tek yön gidiş bacağı kabaca **2–3 dakika** hedeflenir; uzak hedefler daha uzun sürer.
- **Herkese Açık Galaksi Görüşü:** Teleskop kaldırılmıştır. Tüm oyuncular galakside uçan filoları görebilir; böylece oyun başlangıçta boş/ölü görünmez ve mekanik kolayca anlaşılır.
- **Baskın Dışındaki Galaksi Aktiviteleri:** Göktaşı kazısı, Nötr PvE üsleri, Korsanlar, Tüccar gemisi / Bilinmeyen Sinyal ve komşu gezegenleri gözlemleme. Eski **Anıtlar** sisteminin ölçeklenme sorunu nedeniyle tamamen kaldırılıp yerine *floating islands* benzeri bir yapı düşünülmesi gündemdedir (bkz. §4 #7).
- **Yarık (Komutan Gemisi Arenası):** Tekrar açıldığında sürekli açık kalmak yerine **günde 1–2 kez belirli saatlerde açılan event** olarak kurgulanır; böylece oyuncular aynı anda toplanır.

### 2.2 Savaş, Savunma, Kayıp ve Özel Silahlar
- **Tek Birleşik Filo:** Saldırı ve savunma filosu ayrımı yoktur; oyuncunun tek filosu hem saldırıya gider hem evde üssünü savunur.
- **Savunma Denge İlkesi ("Kuleler + Ev Filosu"):** Evdeki filonun savunmaya katılması istihbaratın anlamı için şarttır. Savunanın aşırı güçlenmesini önlemek için **yer savunma kulelerinin can/hasarı görece azaltılır**; böylece savunan tam savunma için filosuna ihtiyaç duyar, filosu dışarıdayken gerçekten açık verir, filosu evdeyken ise "dişe diş" yenilebilir bir mücadele oluşur. *(Mevcut 8 gemi / 5 kule / 3 tuzak kadrosu koddan devralınan temel iskelettir; denge kalibrasyonuna tabidir.)*
- **Kayıp Modeli:**
  - Üs yer yapıları (binalar, kuleler, duvarlar, tuzaklar) CoC modeline paralel biçimde savaş sonrası **ücretsiz otomatik onarılır**.
  - **Saldıranın ölen gemileri kalıcı kayıptır** (saldırı tercihi gerçek risk taşımalı; aksi hâlde istihbarat ve kupalar anlamsızlaşır).
  - **Savunanın ölen gemileri enkaz olur** ve **%50 indirimle** yeniden yapılabilir (sabah tüm filosu gitmiş uyanmanın yarattığı hayal kırıklığını yumuşatır; *not: mevcut kodda süre de %50 kısalır, kalibrasyona açıktır*).
- **Kalıcı Yaralanma ve Ayrı Tamirhane Binası:** Savaştan sağ dönen hasarlı gemiler **kalıcı yara** taşır. Üste ayrı bir **Tamirhane** binası bulunur; hem yaralı gemilerin onarımı hem savunmada ölen gemilerin %50 indirimli yeniden yapımı bu binadan yürütülür. **Tersane** yalnızca yeni gemi üretir.
- **Stratejik Silahlar (Ölüm Yıldızı EMP, Radyasyon Bombası vb.):**
  - Amaç: (1) Saldırıların tekdüze olmaması — basit anlaşılır ama kafa yorulunca farklı taktikler üreten derinlik; (2) klanlar arası füze savaşı ve sohbet üzerinden koordine edilen taktiksel saldırılar; (3) ek oyun içeriği.
  - Stratejik silahlar ortak bir klan deposunda birikmez; her oyuncu kendi silahını üretip fırlatır.
- **Savunan Karşı Hamlesi ve Koruma:**
  - Çevrimiçi savunan gelen tehdidi görünce **filosunu kaçırabilir**, **kaynak harcayabilir** ve uzun vadeli tasarımda **klandan destek alabilir** *(kapsam notu: `CLAN_HANGAR` gemi bağışı ilk sürümden sonraya ertelendiği için klan gemi desteği ilk sürümde aktif olmayacaktır)*.
  - Orta-geç oyunda inşaat dronu sayısı ve bina yükseltme süreleri doğal olarak kaynak birikmesine yol açmalıdır (savunan her saldırıda kasasını sıfırlamamalı).
  - Güncel koruma standardı şimdilik: **KM farkı ≤ 2** + **4 sa / 8 sa kalkan**.
- **Sonraki Faz Vizyonu — Komutan Gemisi Kahramanı:** Komutan Gemisi'nin ileride üs baskınlarında **Kahraman (Hero)** olarak savaşa katılması ve gemi tipi/seviyesine göre filosuna ufak, farklı buff'lar vermesi istenmektedir (ilk sürümden sonraya ertelendi).

### 2.3 Ekonomi ve İlerleme
- **Gelir Dengesi:** Oyuncunun **ana geliri pasif üs üretimi** olmalıdır; ancak çok bol keseden verilmez — oyuncu gelişimini hızlandırmak ve ihtiyacını tamamlamak için **arada PvP baskınları, PvE ve diğer galaksi fırsatları** peşinde koşmak zorunda kalır.
- **Dallanan Araştırma / Uzmanlık Ağacı:** Laboratuvar yalnızca gemi seviyelerini değil, oyuncunun oynayış tarzını şekillendirebileceği dallanan bir teknoloji ağacını da taşır — örn. **uçuş hızı, yakıt verimliliği**, *Farmer*, *Filocu*, *Agresif* (saldıranın baskın kârını artıran dallar dahil), *Defansif*, *iyi bilgi toplayan*, *iyi gizlenen*.
- **"İyi Gizlenen" Dalının Anlamı:** Galaksi haritasından kaybolmak değil; **dışarıya daha az/bulanık bilgi vermek, gelen sondaların yanılma payını artırmak, düşman radarının geç fark etmesini sağlamak** ve kendi sondalarının tutarlılığını artırmaktır.

### 2.4 Rekabet, Sosyal ve Botlar
- **Statü ve Prestij Kombinasyonu:** Bireysel puan + kupa + başarımlar **ve** klan puanı + klan kupası + seviye arttıkça üyelere ufak bonus/buff veren klan perkleri.
- **Erken Dönem Eşleşme:** İlk aşamada oyuncu havuzu görece küçük olacağı için çok parçalı ayrı lig katmanları yerine **kupa veya Komuta Merkezi yakınlığı** üzerinden denge kurulur.
- **Botlar (2 Katmanlı Strateji):**
  - **1. Katman — Yaşayan Ortam Botları (v2 ilk sürümde var):** Gerçek oyuncu gibi galakside yer alan, üs kuran/geliştiren, göktaşı kazan, filo uçuran ve sonda atan botlar (boş galaksi hissini önler, canlı hedef havuzu oluşturur).
  - **2. Katman — Gerçek Oyuncuya Canlı Çıkarma Yapan Saldırgan Botlar:** Sonraya ertelenir.

### 2.5 Monetizasyon
- **Onaylanan Gelir Kaynakları:**
  - **Elmas paketleri:** İnşaat dronları ve uygun görülen süre hızlandırmaları için *(not: mevcut koddaki 1→5 dron adedi ve fiyat kademeleri CoC başlangıç iskeletidir; kesinleşmiş final sayı değildir)*.
  - **Kozmetikler / Skinler:** Gezegen, gemi, üs görünümleri.

### 2.6 Yayın Stratejisi ve İlk Sürüm (v2) Kapsamı
- **Geçiş (Planlanan Yön):** Astera v2'nin yüksek ihtimalle mevcut canlı **v1'in tamamen yerini alması** planlanmaktadır *(v1→v2 hesap/klan/kozmetik geçiş ayrıntıları henüz netleştirilmedi; bkz. §4 #12)*.
- **İlk Sürümde Olmazsa Olmazlar:** Oturmuş çekirdek üs + galaksi + canlı kuşatma mekanikleri, dengelenmiş savaş ekonomisi, kısa/başlangıç seviyesinde de olsa dallanan araştırma ağacı, 1. Katman Yaşayan Ortam Botları, v2'ye uygun yeni onboarding. *(Nötr PvE üsleri, Korsanlar, Tüccar ve Bilinmeyen Sinyal'in ilk sürüm zorunluluğu mu yoksa hemen sonrası mı olacağı ayrıca netleştirilecek; bkz. §4 #11.)*
- **İlk Sürümden Sonraya Ertelenenler:**
  - 2. Katman saldırgan bot AI'ı
  - Klan Hangarı (`CLAN_HANGAR`) gemi bağışı
  - Resmi Klan Savaşı ilanları (temel yapı tamamen oturduktan sonra)
  - Klan ortak filo saldırısı (şimdilik rafa kaldırıldı)
  - Komutan Gemisi'nin üs baskınlarında **Kahraman (Hero)** olarak yer alması
  - Yarık zamanlı event'leri
  - Uzun vadeli açık kapılar: Koloniler / Ay (olursa değişmiş mekaniklerle) ve en düşük öncelikli olarak galaksiler arası etkileşim

---

## 3. Bilinçli Kısıtlar ve Kırmızı Çizgiler

| Kısıt | Açıklama |
| :--- | :--- |
| **Doğrudan P2W Yasağı** | Gerçek para veya Elmas ile **doğrudan kaynak (Alaşım/Kristal/Döteryum) veya gemi satışı KESİNLİKLE yoktur.** Süre hızlandırma ("beklemek istemeyen öder") genel olarak kabul edilir; ancak stratejik silahlar gibi kritik unsurlar hızlandırmaya kapatılabilir. |
| **Bot Gizliliği** | Botlar oyuncular tarafından mümkün olduğunca ayırt edilememelidir; client'a bot işareti sızdırılmaz, oyuncu metinlerinde bot ifadesi geçmez. |
| **Sıfırlamasız Kalıcılık** | Oyuncu üssü ve ilerlemesi sezon sonunda silinmez / sıfırlanmaz. |
| **Anlık Duvar Yükseltmesi (Bilinçli Ödünleşim)** | Duvarlara inşaat süresi eklemek oyuncuyu sıkacağı için **anlık kalması** bilinçli olarak kabul edilir; duvar adedi sınırlı olduğundan gelen saldırıda kaynağın duvara gömülmesi sınırlı bir ödünleşim olarak görülür. |
| **Ölçeklenmeyen Anıtların Tekrarlanmaması** | 1000 oyunculu galaksi dolduğunda yetersiz kalan eski Anıt modeli olduğu gibi korunmaz (kaldırılması ve alternatif düşünülmesi gündemde). |

---

## 4. Açık / Henüz Karara Bağlanmamış Tasarım Soruları

*(Bu başlıklar bilinçli olarak açık bırakılmıştır; tasarım/uygulama sırası geldiğinde owner ile birlikte netleştirilecektir.)*

1. **Saldırı Öncesi İstihbarat ve Sonda Kapsamı (Yüksek Öncelik):**
   - Sonda düşman gezegeni hakkında ne kadar bilgi vermeli? Tam filo/kule kompozisyonu mu, bulanık/aralıklı bilgi mi?
   - Düşman üssünün **yerleşim planı (haritası)** filo fırlatmadan önce gösterilmeli mi, yoksa yörüngeye varınca mı açılmalı; gösterilecekse nasıl sunulmalı?
   - *Tasarım bağlantısı:* "Şöyle böyle saldırırsam kazanırım" ön planlaması ve araştırma ağacındaki *"iyi bilgi toplayan / iyi gizlenen"* dalları doğrudan bu karara bağlıdır.
2. **Savunan Filonun Çıkış Kuralı — Kapı + Pathfinder vs. 10 Karo / Hangar Gecikmesi (Yüksek Öncelik):**
   - Savunan gemilerin enerji duvarlarını aşamayıp **Kapı** üzerinden pathfinding ile çıkması mı, yoksa mevcut **Filo Hangarı 10 karo tetikleme (+ olası kalkış gecikmesi)** yaklaşımı mı daha iyi çalışır? Yapım aşamasında görsel/tema uyumu, suistimal riski ve playtest ile değerlendirilip karar verilecek.
3. **Klan Arkadaşlarının Aynı Hedefe Bireysel Saldırıları vs. Anlık Kalkan (`clearTheSky`):**
   - Klan ortak filo saldırısı rafa kaldırıldı; ancak klan arkadaşlarının aynı hedefe **bireysel olarak ayrı ayrı saldırabilmesi** isteniyor. Mevcut kuralda ilk saldırıda `%25+` (4 sa) veya `%50+` (8 sa) hasarla açılan kalkan yoldaki/yörüngedeki diğer tüm filoları geri çeviriyor. Mid-core oyuncuyu toplu ezilmeden koruyarak paralel bireysel klan koordinasyonuna nasıl alan açılacağı henüz net değil.
4. **Ekonomi ve Baskın Kârlılığı Kalibrasyonu:**
   - Pasif üretim (ana gelir) + ücretli gemi üretimi + kalıcı kayıp + tamir + gidiş-dönüş yakıt karşısında, PvP baskın yağması / zafer bonusu / göktaşı kazısı / PvE ödülleri / saldırı kârı araştırmalarının **net kârlı** kalacak şekilde yeniden kalibre edilmesi (CoC'un ücretsiz-ordu rakamlarından ayrışarak).
5. **Elmasla Hızlandırılamayacak Kritik Öğeler Listesi:**
   - Ölüm Yıldızı ve Radyasyon Bombası gibi stratejik silahların hızlandırılmaması fikri var; tersane, tamirhane, araştırma gibi diğer kuyrukların hangilerinin hızlandırmaya açık/kapalı olacağı tam liste hâlinde owner onayına sunulacak.
6. **Dallanan Araştırma Ağacının Yapısı:**
   - Dalların sayısı, içeriği, dallar arası seçim kuralı (birini seçince diğerine kilit / sıfırlama var mı, yoksa öncelik/maliyet tercihi mi) ve ilk sürümde açılacak kısa çekirdek ağaç kapsamı.
7. **Anıtların Yerine "Floating Islands" ve Üssüz Hedeflerde Savaş Modeli:**
   - Anıtların tamamen kaldırılıp yerine galakside *floating islands* benzeri bir yapı getirilmesi fikri henüz tasarım aşamasında.
   - Korsanlar ve *floating islands* gibi üssüz hedeflerde ayrı 2D filo-filo savaşı (`combat2d`) mı yoksa başka bir model mi kullanılacağı açık.
8. **Yörünge Bekleme Penceresi ve Uçuş Süresi İnce Ayarı:**
   - Yakın komşular ~2–3 dk hedefi ve 10 dk yörünge penceresinin (`ORBIT_MS`; owner 2026-12-25, önce 5 dk) kısa/uzun mobil seanslarda pratik hissi playtest ile doğrulanacak.
9. **v2 İlk Giriş (Onboarding) Akışı:**
   - Çekirdek mekanikler oturduktan sonra yeni oyuncuya 3 katmanı (Evren/Galaksi/Üs) ve ilk baskını öğretecek sade akış yeniden tasarlanacak.
10. **Uzun Vadeli Genişleme (Koloni, Ay, Galaksiler Arası):**
    - İleride değişmiş mekaniklerle eklenip eklenmeyeceği belirsiz; güncel mimari kararları bağlamıyor.
11. **Galaksi Yan Aktivitelerinin İlk Sürüm vs. Sonrası Ayrımı:**
    - Nötr PvE üsleri, Korsanlar, Tüccar gemisi ve Bilinmeyen Sinyal vizyonda teyitli; ancak hangilerinin v2 ilk sürümünde zorunlu, hangilerinin hemen sonrasında açılacağı henüz kesinleştirilmedi.
12. **Bu Oturumda Ele Alınmayan / Teyit Bekleyen Konular:**
    - **Ödüllü reklamlar (AdMob) ve abonelik/pass modelleri:** Bu görüşmede onaylanmadı veya reddedilmedi (açık).
    - **v1 → v2 geçiş ve hesap aktarımı:** Mevcut v1 hesapları, klanları ve satın alınmış kozmetiklerin v2'ye nasıl taşınacağı henüz teyit edilmedi.
    - **Görsel/ses sanat yönü ve ekran/UI ayrıntıları:** Bu oturumun kapsamı dışında bırakıldı; mevcut kod/dokümanlar güncel sanat niyeti kanıtı sayılmaz.

---

## 5. Mevcut Kodda (`blindspace-astera-v2`) Değişmesi / Eklenmesi Gerekenler

Aşağıdaki maddeler, bugünkü kodun (`f1db91d6` + commit'lenmemiş G7b çalışma ağacı) yukarıdaki güncel niyetle **uyuşmadığı veya eksik kaldığı** somut yerlerdir:

| Alan | Mevcut Kod Durumu | Güncel Niyete Göre Gerekli Değişiklik |
| :--- | :--- | :--- |
| **`GARRISON_BAY`** | `packages/rules/src/base2d/{asteraBuildings,ships,defence,templates}.ts`, `siege2d/samples.ts`, `apps/web/src/v2base/{shopModel,V2Shell,ArmySheet,kitModels}.ts(x)` içinde aktif bina ve sekme olarak duruyor. | **Kaldırılmalı** (tek birleşik filo kararı). |
| **Tamirhane Binası** | Yara onarımı (`REPAIR`) ve %50 enkaz yeniden yapımı (`REBUILD`) ayrı bina değil; `FLEET_HANGAR` altından açılan `ArmySheet` sekmesinde (`V2Shell.tsx`). | Üste yerleştirilebilen **ayrı bir Tamirhane binası** olarak tanımlanıp iki akış tek çatı altında toplanmalı. |
| **Kule vs. Ev Filosu Dengesi & Savunan Hareketi** | Kuleler birebir CoC HP/DPS değerlerinde (`cocData.generated.ts`), üstüne tüm ev ordusu (`defence.ts`) savunmaya çıkıyor; `siege2d/units.ts`'te savunan gemiler duvar/bina yok sayarak düz çizgide uçuyor (`actDefender`). | Kule HP/DPS değerleri ev filosuyla birlikte dengelenecek şekilde aşağı çekilmeli; kapı + pathfinder vs. 10 karo/gecikme kararı uygulanmalı. |
| **`resourceGems` (P2W Kuralı)** | `packages/rules/src/base2d/gems.ts` içinde CoC'tan alınmış `resourceGems()` tanımlı (henüz route'a bağlı değil). | **Kaldırılmalı / kapatılmalı** (doğrudan kaynak satışı yasak). |
| **Ekonomi ve Maden Kalibrasyonu** | CoC `18.350.7` ücretsiz-ordu verileri birebir kullanılıyor; `MINING_DOCK` göktaşı kazısı hâlâ v1 ölçeğinde (~200 cevher). | Pasif ana gelir + ücretli ordu/tamir/yakıt + kârlı baskın/kazı/PvE dengesine göre Astera'ya özgü kalibrasyon yapılmalı. |
| **Dallanan Araştırma Ağacı** | `base2d/army.ts` ve `ArmySheet` Laboratuvarı yalnızca 8 geminin seviyesini yükseltiyor. | İlk sürüm için kısa/çekirdek bir **dallanan teknoloji/uzmanlık ağacı** (ve UI) eklenmeli. |
| **Sıralama, Başarımlar, Engel Çıkışı & Klan Puanı** | `/api/leaderboard` (`apps/server/src/routes/galaxy.ts`) ve klan sıralaması (`services/clan.ts`) hâlâ v1 `DOMINION / HONOR` okuyor; v2 başarımları, klan kupası/puanı ve tekrarlı engel çıkışı (şu an yalnız 8 başlangıç engeli var) yok. | v2 oyuncu puanı, kupası, başarımları, klan puanı/kupası/seviye perkleri (ve gerekiyorsa engel döngüsü) bağlanmalı. |
| **Yaşayan Ortam Botları** | v2 worker (`apps/server/src/worker/loop.ts`) botları tamamen atlıyor; `templateBase` (`base2d/templates.ts`) sunucuda kullanılmıyor. | İlk sürüm için **1. Katman Yaşayan Ortam Botları** (bot gizliliği korunarak) devreye alınmalı. |
| **Galaksi Yan Aktiviteleri** | `worker/engineMode.ts` (`V2_EVENT_KINDS`), `worker/loop.ts` ve `asteroidSpawn.ts` içinde Nötr PvE üsleri, Korsanlar, Tüccar gemisi ve Bilinmeyen Sinyal v2'de kapalı/bağsız. | Kapsam kararına göre (§4 #11) v2 ekonomisine uyarlanıp açılmalı. |
| **Onboarding** | `App.tsx` yeni web ziyaretçilerini hâlâ v1 Akademi (`TrainingDoor`) provasına sokuyor; `v2base/tutorial.ts` kapalı (`tutorialOn() === false`). | v1 Akademi bağlantısı kaldırılıp v2 çekirdeğini öğreten yeni onboarding kurulmalı. |
| **Elmas Mağazası & Hızlandırma Sınırı** | Ödeme rotaları (`paddle/polar/shopier.ts`) yalnız v1 skin satıyor; `base2d/settle.ts` `finishNow` yalnızca bina yükseltmesini hızlandırıyor; hızlandırma istisna listesi yok. | Elmas paketleri, kozmetik/skin mağazası ve kritik öğeler için hızlandırma kısıtı eklenmeli. |
| **Stratejik Silahlar & Kalkan Ayrıntıları** | `WEAPONS_WORKSHOP` (Ölüm Yıldızı + Radyasyon Bombası) ve `WeaponsSheet.tsx` commit'lenmemiş çalışma ağacında mevcut, ancak **Önleme Rampası** yok; `siege.ts` ve `strike.ts` kalkan kesintisinde `priorAttacks`'ı `0` sabitliyor; `clearTheSky` tüm gelen filoları iptal ediyor. | Önleme Rampası eklenmeli; Açık Soru #3 kararına göre kalkan/koordinasyon davranışı ve kalkan saldırı sayacı (`priorAttacks`) netleştirilmeli. |

---

## 6. Artık Geçerli Olmayan / Gözden Geçirilen Eski Tasarım Kararları

Aşağıdaki eski kararlar kodda veya eski dokümanlarda görülse dahi **güncel tasarım niyetini temsil etmez**:

- **Sezonluk sıfırlama / Dominion / Honor / Sezon Arşivi:** Oyuncular ilerleme kaybını reddettiği için terk edildi; oyun süresiz ve kalıcıdır.
- **Saldırı ve Savunma Filosunun Ayrılması (`GARRISON_BAY`):** Başlangıçta düşünüldü, ardından tek birleşik filo lehine iptal edildi.
- **Teleskop görüş sınırı ve eski harita Gizlenmesi (Veil):** Çok hardcore bulunduğu, anlatımı zor olduğu ve başlangıçta galaksiyi boş gösterdiği için kaldırıldı *(yeni "gizlenme" kavramı haritadan kaybolmak yerine araştırma ağacındaki istihbarat direnci / bulanık sonda yönüne evrildi)*.
- **Savaş Gücü (`matchupPower` / `powerRange`), Onur cezaları ve eski tekrar saldırı (bash) kuralları:** Yerine gözle/istihbaratla hedef seçimi, KM farkı ve kalkan modeli geçti.
- **Çoklu koloni, Ay, Aegis kubbesi, Koloni arızaları, Asteryum / Sentez kapsülleri, uçuş radyasyon bölgeleri:** Güncel v2 kapsamından çıkarıldı (koloni ve ay yalnızca uzun vadede değişmiş mekaniklerle olası açık kapıdır).
- **v2 8×8 Disk Galaksi ve sabit 1–3–5 dk uçuş süreleri:** Küresel galaksi ve gerçek mesafe/hız/yakıt modeline dönülmesiyle geçersizleşti.
- **Anıtların mevcut hâliyle temel galaksi hedefi olması *(kaldırılması değerlendiriliyor)*:** 1000 oyunculu galakside ölçeklenmediği için kaldırılıp yerine *floating islands* benzeri bir yapı düşünülüyor.
- **CoC sayılarının kalıcı olarak birebir kopyalanması ve Elmasla kaynak satın alma (`resourceGems`):** CoC verisi geçici bir iskelettir; güncel ekonomi Astera'ya özgü kalibre edilecek ve doğrudan kaynak satışı kesinlikle olmayacaktır.
- **İlk çıkışta tam çok katmanlı Aylık Kupa Ligleri:** Düşük başlangıç oyuncu havuzu nedeniyle ilk aşamada zorunlu tutulmayacak; KM/kupa yakınlığı esas alınacaktır.
