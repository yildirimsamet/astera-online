# Faz 4: Otomatik saldırı

**Oyuncunun yaşayacağı an:** Filosunu yollar ve telefonu cebine koyar. 10 dakika içinde dönemezse filo kendisi saldırır. Bildirim gelir: "Filon savaştı: 2 yıldız". Oyunu açar, savaşı izler, ganimet eve doğru yoldadır. Savaş sürerken dönerse komutayı alır.

**Neden:** Filo hedefte 10 dakika bekler, sonra boş döner. Kaçırılan her pencere boşa giden bir akındır.

**Ölçülen bedel (124 canlı savaş, hazır diziliş, emirsiz, kapsülsüz):** terk edilmiş üste yıldız 2,45 → 2,40, kayıp 4,0 → 5,4 gemi; oyuncu üssünde yıldız 2,83 → 2,73, kayıp 4,5 → 7,2 gemi.

## 1. Ne yapılacak
1. Aç/kapa anahtarı. Açık: 10 dakika bitince filo kendisi saldırır. Kapalı: eve döner. Ganimet kesintisi yok.
2. Savaş gerçek süresince sürer; oyuncu istediği anda katılıp emir verebilir.
3. Hazır dizilişte dayanıklı gemiler öne geçer.
4. Oyuncu dönünce sonucu görür ve savaşı izleyebilir.

## 2. Nasıl yapılacak
**Anahtar.** Üs belgesinde `autoAttack?: boolean`; yoksa **açık** sayılır. `FORMATION` komutunun yolu izlenir (`ops.ts`, `routes/v2/army.ts`, `v2Commands.ts`): `{ kind: 'AUTO_ATTACK', on: boolean }`. Aynı anda tek filo dışarıda olduğu için komutan ayarı o akının ayarıdır; filo yoldayken veya hedefteyken de değiştirilebilir ve süre bittiği andaki değer geçerlidir.

**Başlangıç.** `raids.ts` `advance`: `ORBIT_READY`, süre bitmiş, hedefte kimse savaşmıyor. Ayar açıksa eve dönüş yerine keşif ve saldırı tek işlemde yapılır.
- `scoutRaid` ve `commitRaid` içindeki işin gövdesi ortak fonksiyona çıkar; elle ve otomatik başlangıç aynı kodu kullanır. Oyuncunun kendi kalkanının kısalması da oradadır.
- Yön: `BASE_SIDES[seed % 4]`. Diziliş: `formationPlaces(fleet, 'STANDARD', 'ATTACK')`. Emir ve kapsül yok; kapsüller eve döner.
- `v2_raids.auto` (boolean, varsayılan false; migration). Görünümde `auto: true`.
- **Süre:** başlarken savaş bir kez hesaplanır (0,2–0,6 sn işlemci) ve `ttlAt` gerçek bitiş anına konur. `lastHeartbeatAt` boş kalır, böylece 30 saniyelik sessizlik kuralı işlemez.
- Başlayamazsa filo bugünkü gibi eve döner; nedeni kaydedilir (dinleniyor, kalkan, klan arkadaşı, diğer).

**Katılma.** `resumeRaid` aynen kullanılır. Katılınca `ttlAt = committedAt + TTL_MS` ve sessizlik kuralı başlar: oyuncu katılıp giderse savaş 30 saniye sonra kalan kısmıyla sonuçlanır.

**Diziliş.** Ön sıra bugün gemi boyuna göre diziliyor: 62 canlık Sürü, 475 canlık Siperin önünde duruyor. Yalnız saldıran tarafta ön sıra cana göre dizilir (`shipLevelStats(ship, 1).hp`, çoktan aza). Yeni motorda (v4.5) 124 canlı savaşla ölçtüm: karışık filolarda kayıp 6,14 → 5,15 gemi, yıldız 2,52 → 2,57; oyuncu üslerinde kayıp 7,10 → 5,44, yıldız 2,71 → 2,90. Savunan filo aynı kalır: onu değiştirmek motor sürümü ister ve Faz 6 ile gelir.

**Ekran**
- *Gönderme ekranı:* kitin `Toggle` parçası. Başlık "Otomatik saldırı". Açıkken alt satır: "10 dakika içinde komutayı almazsan filon kendisi saldırır. Emir ve kapsül kullanmaz." Kapalıyken: "10 dakika içinde saldırmazsan filon eve döner."
- *Bekleyen filo (`OrbitCall`, `RaidSheet`):* geri sayımın yanında ne olacağı yazar: "Süre bitince saldırır" veya "Süre bitince eve döner". `RaidSheet` içinde anahtar da var.
- *Savaş sürerken:* aynı kart "Filon savaşıyor" olur, düğmesi "Katıl". **Ekran kendiliğinden açılmaz:** `unfinishedRaid` bugün aktif akını hemen açıyor; `auto` olan ve bu cihazda katılınmamış akını atlamalı. Oyuncu üssünde bina kurarken savaşa çekilmez.
- *Bittiğinde:* oyuncu görene kadar üs ve galakside tek kart: "Filon kendisi saldırdı · 2 yıldız", düğmesi "Sonuca bak". Açılan sonuç ekranı var olan `RaidEnd`; oradan savaş izlenir. Savaş kaydında satır "otomatik" işareti taşır ve görülmemiş sayılır.

**Bildirim.** Sayı artmaz.
| An | Açık | Kapalı |
| --- | --- | --- |
| Filo hedefte | "Filon hedefte. 10 dakika içinde komutayı almazsan kendisi saldırır." | bugünkü metin |
| Son 1 dakika | gönderilmez | bugünkü metin |
| Savaş bitti, oyuncu katılmadı | "Filon savaştı: 2 yıldız. Ganimet yolda." / 0 yıldızda "Filon savaştı, üs dayandı." | yok |

## 3. Nelere dikkat edilecek
- Motor sürümü değişmez; saldıranın dizilişi emirlerle birlikte saklandığı için eski tekrarlar aynı kalır. Bunu test korur.
- İki filo aynı üstte bekliyorsa: ilki savaşırken ikincinin saati durur, sonra üs kalkana girerse ikincisi döner. Var olan kural; otomatikle de aynı.
- `advance` hem okumada hem işçide çalışır: iki süreç aynı anda gelirse savaş bir kez başlar (satır kilidi).
- İşçi durmuşsa savaş, işçi dönünce başlar; geçmiş zamana yazılmaz.
- Eski istemci `auto` alanını bilmez ve savaşa doğrudan girer; kabul.
- Belgeye eklenen alan eski istemcinin üs okumasını bozmamalı (şema bilinmeyen alanı atıyor mu, testle göster).

## 4. Nereler etkilenecek
Kurallar: `siege2d/field.ts` (saldıran ön sırası), `base2d/ops.ts` ve belge. Sunucu: `services/v2/{raids,siege,raidPush}.ts`, `routes/v2/army.ts`, şema, migration. Web: `BaseLaunchSheet`, `RaidSheet`, `OrbitCall`, `raidModel`, `BaseGame`, `battleLog`, `RaidLogRow`, `nowLine`, `airborne`, `FocusPanel`, `v2Schemas`, `v2Commands`, 6 dil, Wiki, `docs/game-design.md`.

## 5. Gözden kaçmaması gerekenler
- Savunan taraf farkı görmez: sirenini alır, savaşı canlı izler, raporu aynıdır. "Otomatik" bilgisi ona gönderilmez.
- Günlük sınırlar, kupa, ödül zinciri ve hızlı uçuş hakkı elle savaşla aynı sayılır.
- Geri çağırma savaş başlayana kadar çalışır.
- Savaş alanında yer bulamayan büyük filo: `formationPlaces` her zaman geçerli yer verir mi, en büyük filoyla test et.
- Oyuncu sonuç ekranındayken veya katılmışken ikinci bir sonuç kartı çıkmaz.

## 6. Testler (önce kırmızı)
- Kurallar: ön sıra cana göre; savunan dizilişi aynen; saklı bir savaşın sonucu değişmiyor; en büyük filoya geçerli yer; anahtarın belgesi ve varsayılanı.
- Sunucu: açıkken başlar, kapalıyken döner; anahtar yoldayken değişince; `ttlAt` savaşın gerçek süresi; o ana kadar sonuç yazılmaz, sonra yazılır; katılma emir ekler ve sonuç değişir; katılıp gitme; hedef dinleniyor, kalkanlı, meşgul; iki süreç aynı anda; kendi kalkanı oyuncu hedefinde kısalır, terk edilmiş üste kısalmaz; bildirim tablosunun her satırı; savunana `auto` gitmez.
- Web: anahtar iki yerde; savaş kendiliğinden açılmaz; katıl; sonuç kartı bir kez; eski sunucu yanıtı (`auto` yok).

## 7. Bitti sayılması için
- Testler, üç alanda typecheck, lint temiz.
- Yerelde bir kez uçtan uca: gönder, bekle, kendisi saldırsın, ortasında katıl; bir kez de hiç dokunmadan sonuç kartına kadar.
- Ekranlar 350 px TR: gönderme (açık, kapalı), bekleyen filo, savaşırken kart, sonuç kartı, kayıt satırı; DE gönderme.

**İlkeler:** DI-01 sürtünmeyi zorluktan ayır, DF-03 iç içe hedefler; ceza yerine bedel (hazır diziliş, emirsiz).
