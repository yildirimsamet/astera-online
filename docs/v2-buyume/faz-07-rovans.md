# Faz 7: Gerçek rövanş

**Oyuncunun yaşayacağı an:** Oyunu açar, üssünün altında kırmızı bir kart durur: "ÜSSÜNE SALDIRILDI · Kerem 12.400 kaynak aldı · Rövanş için 9 sa 40 dk". Dokunur, kayıtta turuncu "Rövanş al" tuşu vardır. Galaksi Kerem'in gezegenine döner. Kerem kalkanın altındadır ama bu akın onu durdurmaz.

**Neden:** Oyuncu üslerine yapılan 41 savaşın yalnız 1'ine 24 saat içinde karşılık verildi. 41'in 35'inde saldıran bugün kurbandan yüksek seviyede; asıl engel seviye sınırı değil kalkandır.

**Owner kararı (2026-12-26):** "Gerçek rövanş hakkı: 12 saat boyunca saldıranın kalkanı ve seviye sınırı sana işlemez; gerçek üssüne uçarsın."

## 1. Ne yapılacak
1. Zarar gören oyuncu, saldıranın gerçek üssüne 12 saat içinde bir kez, kalkana ve 2 seviye sınırına takılmadan saldırır.
2. Hak, kaybın söylendiği her yerde görünür: üs, savaş kaydı, bildirim, saldıranın galaksideki kartı.
3. Saldıran bu bedeli kalkıştan önce bilir.

## 2. Nasıl yapılacak
**Hak ne zaman doğar.** `RESOLVED` bir oyuncu akını en az 1 yıldız aldıysa veya savunandan kaynak götürdüyse. Şunlar hak doğurmaz: tutan savunma (0 yıldız, kayıp yok), erken teslim (`quit`), rövanşın kendisi, dost savaşı ve meydan okuma.

**Süre.** Akının bittiği andan 12 saat (`REVENGE_MS`, `packages/rules/src/base2d/trophies.ts`). Süre **kalkışta** sorulur: havadayken dolarsa filo yoluna devam eder.

**Bir akın, bir hak.** Hak dururken saldırana gönderilen filo rövanştır (birden çok hak varsa süresi en erken bitecek olan kullanılır). Hak, rövanş savaşı bitince harcanır. Filo geri çağrılırsa veya savaşmadan dönerse hak durur.

**Kayıt.** `missions.avenges_raid_id uuid` (migration; `parent_mission_id` gibi yabancı anahtarsız). `launchAttack` kalkışta yazar; hedef kalkansız olsa da yazılır, çünkü bu dövüş yine o haktır.

**Kural fonksiyonu.** `raidRules.ts` `openRevenge(q, meAccount, themAccount, now)`: en eski açık hakkın akın kimliği veya null. Tek sorgu.

**Kalkanın sorulduğu üç yer** (`protectedAt`, `raidBlock`, `clearTheSky`):
- kalkış: `assertBaseRaid` LOW ve SHIELD'i yalnız hak varken geçer;
- varış: `openOrbit` rövanş uçuşunu kalkandan geri çevirmez;
- hedef yolda kalkana girerse: `clearTheSky` rövanş uçuşunu ne yoldan ne yörüngeden döndürür. Dinlenme (`RESTING`) yalnız terk edilmiş üslerindir, dokunma.

`strike.ts` aynı `assertBaseRaid`'i kullanır: **hak yalnız filo içindir**, EMP ve Ölüm Yıldızı atışını açmaz.

**Kaldırılmayan kurallar:** aynı oyuncuyla günde 3 savaş, klandaş ve ayrıldıktan sonraki 12 saat, dost savaşından sonraki 24 saat, erken teslim yasakları, Sessiz Uzay, aynı anda tek saldıran, roketin evde olması. Kendi kalkanın her akında olduğu gibi 3 saat kısalır. Rövanş savaşı sıradan akındır: ganimet, kupa ve sonrasında karşı tarafa kalkan aynıdır.

**Telde.** Kayıt satırına (`raidLog`) iki alan: savunma satırında hak dururken `revengeUntil`; rövanş olan her savaşta iki tarafa da `revenge: true`. Eski istemci bilinmeyen alanı atar, testle göster.

**Ekran**
- *Üs, Ordu ile İnşa Et arası:* var olan `GoalCard`, yeni `tone="hostile"`. Etiket "Üssüne saldırıldı", başlık "Kerem 12.400 kaynak aldı" (kaynak yoksa "Kerem üssünü vurdu"), satır "Rövanş için 9 sa 40 dk". Yalnız savunma **görülmemişken** ve hak dururken çıkar; dokununca savaş kaydını açar, kayıt okununca gider. KM3 altında yer "Sıradaki hedef" kartınındır.
- *Savaş kaydı ve İstihbarat, Savaşlar:* savunma satırında "Üssüne git" yerine turuncu "Rövanş al", yanında kalan süre. Aynı tuş galaksiyi o üsse çevirir (`onShowBase`). Hak yoksa bugünkü tuş kalır. Rövanş olan savaşın satırı "Rövanş" etiketi taşır.
- *Galaksideki kart (`FocusPanel`):* hak varken "Korumada" ve "Seviyesi çok düşük" engelleri kalkar, tuş "Rövanş al" olur, üstünde tek satır: "Rövanş hakkın 9 sa 40 dk: kalkanı seni durdurmaz." Öbür engeller (günde 3, saldırı altında, küskün filo) bugünkü gibi yazılır.
- *Gönderme ekranı:* rövanşta tek satır "Bu akın rövanşın sayılır". Sıradan bir oyuncu akınında tek satır "Zarar verirsen 12 saat içinde rövanş alabilir, kalkanın onu durdurmaz." Aynı anda ikisi çıkmaz.
- *Sonuç ekranı (`RaidEnd`):* oyuncuya zarar veren akında "{ad} 12 saat içinde rövanş alabilir". Amaç: filonun bir kısmını evde tutma kararı.

**Bildirim.** Sayı artmaz. "Saldırıya uğradın" bildirimine hak doğduysa bir cümle eklenir: "12 saat içinde rövanş alabilirsin." Gece özetinde "Rövanş hakkın duruyor." (gece 23:00'ten sonraki her hak sabah 08:00'de hâlâ açıktır).

## 3. Nelere dikkat edilecek
- Rövanşın rövanşı yok: iki komutan birbirine sonsuza kadar kalkansız saldıramaz. Test bunu iki tur boyunca oynar.
- Hak sahibinin kim olduğu ve süresi yalnız ona ve saldırana görünür; galaksinin ortak cevabına yazılmaz.
- Hedefin savunması, radarı ve sireni sıradan akındaki gibi çalışır.
- Faz 4 (otomatik saldırı) aynı kalkış ve varış yolunu kullanır: rövanş filosu otomatik de saldırabilir.

## 4. Nereler etkilenecek
Kurallar: `trophies.ts`. Sunucu: `raidRules.ts`, `mission.ts`, `raids.ts` (`openOrbit`, `clearTheSky`, `raidLog`), `defenderPush.ts`, şema, migration. Web: `GoalCard`, `V2Shell`, `NextGoal` çevresi, `RaidLogRow`, `battleLog`, `FocusPanel`, `BaseLaunchSheet`, `RaidEnd`, `raidModel`, `v2Schemas`, 6 dil, Wiki, `docs/game-design.md`, `docs/ui-kit.md`.

## 5. Gözden kaçmaması gerekenler
- Saldıranın üssü artık başka yerdeyse (`opponentPlanetId` null) veya hesabı silindiyse tuş çıkmaz.
- Kurban ile saldıran sonradan aynı klana girdiyse tuş çıkmaz.
- Aynı saldırandan iki akın iki haktır; iki farklı saldıran iki ayrı satır ve iki ayrı süredir. Üstteki kart en yenisini söyler.
- Süre gönderme ekranı açıkken dolarsa sunucu bugünkü kalkan metniyle reddeder; ekran takılmaz.
- Rövanş sırasında hedef başka bir filonun saldırısındaysa bugünkü ret geçerlidir ve hak durur.

## 6. Testler (önce kırmızı)
- Kurallar ve sunucu: hak doğar (yıldızla, yalnız kaynakla), doğmaz (0 yıldız kayıpsız, erken teslim, rövanş); 12 saat sınırının iki yanı; kalkan, koruma süresi ve seviye geçilir; diğer her ret aynen kalır (tablo testi); yolda dolan süre; hedef yolda kalkana girince rövanş döner mi (dönmez), yanındaki sıradan filo döner; geri çağrılan rövanş hakkı geri verir; ikinci kullanım reddedilir; iki hak sırayla; iki turluk karşılıklı saldırı; atış (EMP) hakla açılmaz; eşzamanlı iki kalkıştan biri geçer.
- Kayıt: `revengeUntil` yalnız kurbanın satırında ve hak dururken; `revenge` iki tarafta; eski şemadan geçer.
- Bildirim: hak doğduğunda ve doğmadığında metin, gece özeti, 6 dil.
- Web: üs kartı (görülmemiş, KM3 altı, süre dolunca), kayıt tuşu, galaksi kartının tablosu, gönderme notları, sonuç satırı.

## 7. Bitti sayılması için
- Testler, üç alanda typecheck, lint temiz.
- Yerelde iki hesapla bir kez uçtan uca: A saldırır, B kartı görür, kalkan altındaki A'ya rövanş alır, A ikinci kez kalkansız vurulamaz.
- Ekranlar 350 px TR: üs kartı, kayıt satırı, galaksi kartı, gönderme (rövanş ve sıradan), sonuç; DE kayıt ve galaksi kartı.

**İlkeler:** DI-01, DF-12 seçim gerçek bir ödünleşim olsun; bedel saldırmadan önce söylenir.
