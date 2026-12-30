# Faz 1: İlk akın

**Oyuncunun yaşayacağı an:** Öğretici biter, oyuncu yakındaki terk edilmiş küçük bir üsse filosunu yollar. Filo 1 dakikada varır, savaşı kendisi yönetir, roketi dolu döner. Bütün döngüyü ilk oturumunda yaşar.

**Neden:** Canlıda öğreticiyi bitiren 37 kişiden 3'ü yıldız aldı. En yakın üs KM2 seviyesinde ve yaklaşık 6 dakika uzakta; oyuncu ilk oturumda ortanca 9 dakika kalıyor.

## 1. Ne yapılacak
1. KM1 seviyesinde yeni terk edilmiş üsler. Yalnız KM1 ve KM2 komutan saldırabilir.
2. Bir komutanın ilk 3 savaşı bitene kadar, terk edilmiş üslere tam hızla giden filosu 1 dakikada varır ve 1 dakikada döner.
3. Ekran bu süreyi ve kalan hakkı doğru söyler; saldıramayan nedenini görür.

## 2. Nasıl yapılacak
**Kademe (yalnız v2).** `packages/rules/src/base2d/neutral.ts` içinde `BaseNeutralTier = 0 | NeutralTier`; 0 = KM1. v1'in `NeutralTier` tipi ve v1 kodu değişmez.
- Depo: 2.500 alaşım, 2.500 kristal, 40 deuteryum. Öğretici filosu (3 `SWARM`, 1 `BULWARK`, 1 `SNIPER`) 32 denemenin 32'sinde üç yıldız ve %100 yıkım aldı; 1. seviye rampanın taşıdığı 1.000 + 1.000 + 20 her seferinde doldu. Savunanı `neutralFleet(1, …)` verir; 2026-12-29'dan beri 2 Sürü değil 1 Sürü (Faz 6'nın topları yüzünden).
- Sayı: en az 15, oyuncu başına 0,15, en çok 40.
- Dinlenme: 2 saat (diğerleri 12 saat kalır). 15 üs 12 saatle günde 30 akın kaldırır, bu da günlük yeni oyuncuya ancak yeter.
- Yer: v2'de boş duran 100 bot adresi (`capitalSlots` … `capitalSlots + botSlots`). Canlıda hiçbiri dolu değil ve bu kabuk oyunculara T1'den yakın. Dengeli yayılsın (en uzak nokta sırası). T1–T3'ün yerleri ve sırası değişmez.
- Ad: `Neutral T1-101`, `T1-102` … Böylece `neutralNumber` değişmeden benzersiz numara verir (301, 304, …) ve eski istemci de adı çevirir. T1'in kendi sırası 76'yı geçmez.
- Veritabanı: `neutral_planet_tier_check` 0–3 olur (migration; journal `when` değeri son kayıttan büyük olmalı).

**Kim saldırabilir.** Kurallarda tek fonksiyon: KM1 üssü `attackerKm <= 2` için açık, diğer kademeler herkese açık. Sunucuda `assertBaseRaid` nötr dalında `TARGET_LOW` (metni var). Kontrol yalnız kalkışta: yoldayken KM3 olanın akını sürer.

**Hızlı uçuş.** Kural sabitleri (3 savaş, 1 dakika) ve hesap kurallarda. `mission.ts` kalkışta uygular: hedef terk edilmiş üs, hız kademesi tam, oyuncunun `RESOLVED` akını 3'ten az. Oyuncu üslerine uygulanmaz (savunanın uyarısı 1 dakikaya düşmesin). Savaşılmadan dönen akın sayılmaz. Yakıt mesafeye göre aynı kalır. Dönüş `flyHome` içinde gidiş kadar sürdüğü için kendiliğinden 1 dakikadır.

**Sözleşme (Faz 2 de okur).** Üs görünümüne `quickRaids: number` (3 … 0) eklenir. Web şemasında `quickRaids: z.number().int().min(0).max(3).optional()`; yoksa 0 sayılır. Dünya listesinde `neutralBase: { km, restUntil }` aynen kalır; KM1 üssünde `km: 1`.

**Ekran.**
- `BaseLaunchSheet`: hak varsa ve hedef terk edilmiş üsse Varış 1 dk, Dönüş 2 dk sonrası; hız satırı (`PaceRow`) gizlenir; altında tek satır not: "Hızlı uçuş: ilk 3 akının 1 dakikada varır · 2 hak kaldı". Süreyi kullanan her satır (kalkan bedeli, günlük pay, "yola çıktı" bildirimi) aynı dakikayı okur.
- Hedef kartında uçuş süresi yazan başka yer varsa o da aynı kaynaktan okur.
- KM3+ için KM1 üssünde Saldır kapalıdır ve nedeni yazar (`TARGET_LOW` metni).

## 3. Nelere dikkat edilecek
- **Eski istemci:** `controller.tier` ve `neutral.tier` yalnız 1–3 kabul ediyor; 0 giderse galaksi hiç açılmaz. Sunucu dışarıya 1 gönderir, gerçek seviye `neutralBase.km` alanındadır. `routes/galaxy.ts` bu alanı bugün dışarıya giden kademeden hesaplıyor: gerçek kademeden hesaplamalı.
- **Sessiz tuzak:** `raids.ts` içindeki `toTier` tanımadığı her değeri 1 yapıyor. Düzelmezse KM1 üssü KM2 gibi savaşır.
- `neutralPlanetState.tier` okuyan her yer (v2 `base.ts`, `siege.ts`, `raidPush.ts`, `movement.ts`, `accountDeletion.ts`, sonda yolu) 0'ı doğru okumalı.
- Hızlı uçuş hakkı sunucuda sayılır; istemcinin söylediğine bakılmaz.

## 4. Nereler etkilenecek
- Kurallar: `base2d/neutral.ts` ve testleri. Sunucu: `services/v2/{neutral,raids,raidRules,resolve,base,siege,raidPush}.ts`, `services/mission.ts`, `services/publicGalaxy.ts`, `routes/galaxy.ts`, şema ve migration.
- Web: `BaseLaunchSheet.tsx`, `launchPlan.ts`, `raidModel.ts`, `FocusPanel.tsx`, `v2Schemas.ts`, Wiki (`wiki/site.ts`: kademe tablosu, dinlenme süresi, hızlı uçuş), 6 dil.
- Belge: `docs/game-design.md` içindeki terk edilmiş üs bölümü.

## 5. Gözden kaçmaması gerekenler
- `ensureV2Neutrals` yalnız yeni komutan otururken çalışıyor. Yayında üslerin hemen açılması için var olan sezon CLI'ına küçük, tekrar çalıştırılabilir bir komut ekle; yayın notuna yaz.
- Var olan 36 üs yerinden, adından ve numarasından oynamaz.
- Geri çağırma, bakım penceresi, "filon hedefte" bildirimi ve 3B filo uçuşu 1 dakikalık uçuşta da doğru.
- Yeni oyuncu kalkanı: terk edilmiş üsse akın kalkanı kısaltmıyor; test bunu korusun.
- Ganimet depoya sığmazsa yanıyor (KM1 sınırı 1.000; Alaşım Deposu ile 2.500). Bu fazda değişmez; Faz 2 kartı depoyu gösterir.
- En yakın KM1 üssünün uzaklığı: 81 komutanlık örnek bir galakside ortanca ve en kötü %10 ölçülsün; öğretici filosunun gidiş-dönüş yakıtı 20 deuteryumu geçiyorsa en az sayı 20'ye çıkar. Sonucu rapora yaz.

## 6. Testler (önce kırmızı)
- Kurallar: kademe tablosu, talep sayıları (0/100/300/1000 oyuncu), kim saldırabilir, hızlı uçuş hesabı (hedef türü, hız kademesi, savaş sayısı), numaraların benzersizliği.
- Sunucu: boş galaksi 15+15+8+3 açar; 36 üslü galaksiye yalnız 15 eklenir; ikinci çağrı bir şey eklemez; galaksi cevabı eski şemadan geçer ve `km: 1` taşır; KM3 kalkışı reddedilir ve hiçbir şey harcanmaz; 3 savaştan sonra süre normale döner; geri dönen akın hak yemez; oyuncu hedefinde süre normal; dönüş 1 dakika; KM1 üssü KM1 düzeniyle savaşır; dinlenme 2 saat, diğerlerinde 12.
- Web: gönderme ekranı (hak var/yok), hız satırı, KM3+ nedeni, Wiki tablosu.

## 7. Bitti sayılması için
- İlgili testler yeşil; üç çalışma alanında typecheck temiz; değişen dosyalarda lint temiz.
- Yerelde yeni bir hesapla: KM1 üssüne gönder, 1 dakikada var, savaş, 1 dakikada dön, ganimet depoda. Ekranlar: hedef kartı, gönderme ekranı (hak varken ve bitince), KM3 reddi; 350 px TR, gönderme ekranı ayrıca DE.

**İlkeler:** DF-04 ilk beş dakika, DI-01 sürtünmeyi zorluktan ayır, PE-01 erken ödül büyük, PE-09 kaynak dengesi.
