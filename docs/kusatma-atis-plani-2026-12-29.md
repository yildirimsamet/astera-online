# Kuşatma da Meydan gibi vursun — plan ve defter (2026-12-29)

Owner: "Dengeyi bozmayacak veya ufak tefek çok fark etmeyecek şekilde Kuşatma aşamasını Meydandaki yapıya çevir. Kaliteli
görsel işi yap. Savaş bu oyunun kalbi. Kuşatma da Meydan kadar önemli. İkisi de premium ve kaliteli görünmeli, hissettirmeli."

Dal: `feat/v2-siege-rounds`, worktree `../blindspace-siege`, taban canlı `b606a1ae`. Owner söylemeden commit/deploy yok.

## Kararlar
- **Motor gerçekten çevrilir** (yalnız çizim geciktirilmez): atış yola çıkar, hasar mermi varınca düşer; motor her vuruşu
  olay olarak söyler (Meydan'daki `FieldEvent` gibi). Can barı, sayı, patlama ve ses böylece aynı anda olur.
- Menzil, hız, hasar, atış aralığı, zırh sayıları aynı kalır. Fark yalnız uçuş gecikmesi ve havada kalan mermidir.
- Denge ölçümle kanıtlanır: aynı üs + filo + tohumla eski motor ve yeni motor yan yana.
- `SiegeState.events` hash'e girmez.

## Bitti
- F0: "Zamanlayıcılar" sheet'i ve 1–5 tuşları savaşta kapalı (`NowLine`, `GameShell`, `BaseGame.covered`).

## Defter
- **Motor tasarımı (F1).** `SiegeState.rounds: SiegeRound[]` (havadaki atışlar) + `events: SiegeEvent[]` (bu tick, hash'siz).
  - Atış anında: soğuma, `struck/stealth/run/grief` harcanır, hasar değeri hesaplanır, `rounds`'a girer. Varınca: hasar, zırh,
    EMP/Girdap alanı, Hook kilidi, Ricochet sekmesi, Mirror geri dönüşü, Colossus taraması (Meydan gibi yay boyunca sırayla).
  - **Defter (`incoming`)**: bina, duvar, gemi ve bariyer, üstüne gelen hasarı bilir. Havadaki atışların bitireceği hedefe
    yeni atış yapılmaz; gemi/top eski motordaki anda sıradaki hedefe geçer. Eski dengeyi koruyan parça budur.
  - Bariyer atış anında seçilir (Meydan R2-F8 gibi), ama defteri dolmuş bariyer "düşmüş" sayılır.
  - Alan topları (Mortar) hedefin varış anındaki yerine düşer (eski motor da ıskalamıyordu).
  - Uçuş kısa: gemi `fly` × yarım ölçek, en az 3 tick; toplar ~30 karo/sn, gülle en az 0,34 sn (bugünkü resmin süresi).
  - Nişan (AIM) yalnız haber: soğumanın son `aim` saniyesinde söylenir, atışı geciktirmez.
  - Büyüme dalı (`../blindspace-growth-a`) motoru `v5.1` diye taşıyor ve `defenses.ts`, `traps.ts`, `units.ts`, `types.ts`,
    `hash.ts`'e dokunuyor; bu dalın sürüm adı ondan farklı olmalı ve birleşirken çakışma çıkacak.

### 2026-12-30
- **Uçuş hızı kararı:** gemi mermisi Meydan'daki `fly` hızında, top 24 karo/sn, gülle 22 karo/sn; en az 0,1 sn, gülle en az 0,34 sn.
- **Suikastçı:** görünmezlik mermi varınca biter (atarken değil); yoksa dolu bekleyen her top bedava bir atış kazanıyor
  (tek tip Suikastçı filosu −12 puan düşmüştü).
- **Mermiler tick'in sonunda iner** (toplardan sonra).
- **Ölçüm** (`scratchpad/duel.*`, 16 haftalık üs × filolar × 4 yön = 788 eşli savaş): genel −0,3 ±0,4 puan, karma filolar +0,1 ±0,6.
- **Web tasarımı (F2):** `siegeMoments(s, events)` motorun söylediğini anlara çevirir (`fieldMoments`'in kuşatma eşi);
  `SiegeWatcher` yalnız durum farklarını söyler (LAND, OUT, LOSS, HEAL, SHATTER, RAISE, TRAP, FALL, BREAK, PLATE, EVADE, AVENGE).
  `HURT` kalkar. Yapıya isabetin ağırlığı vuruşun gücüdür (`amount/200`): 20 altı hafif, 60 ve üstü ağır.
- **Denge (bağımsız 768 savaş):** Suikastçı −0,5 ±2,6, Kolos −1,1 ±0,8, Nişancı −0,8 ±1,3 puan. Motor tick tabanlıdır, bilgisayar yükü bu sayıları değiştirmez.
- **Haftalık üsler, eski ve yeni motor (71 filo × 4 yön, 16 üs):** ortalama aynı: 1★ 75,1 → 74,4 %, 2★ 59,2 → 59,6 %, 3★ 10,6 → 11,1 %.
  Eski motorda 16 üs de ölçütleri geçiyordu; yeni motorda dördü sınırdan düştü: IRON_WALL (b), SHELL_STORM (a), LIGHT_FLEET (b, e),
  NIGHT_WATCH (b). v4.5 ve v5.0'da yapıldığı gibi bu dört üs yeniden ayarlanır; yayınlanacak birleşik motorda tekrar ölçülür.
- **Sürüm `v5.3`** (`v5.1` büyüme, `v5.2` Komutan Gemisi). Hash havadaki mermileri de tutar. Hafta ortasında motor değişirse sıralama iki
  motoru karıştırır: yayın haftanın değiştiği pazartesi 06:00 UTC'den sonra olmalı.
- **İşlemci:** tick başına ağır karma filo +%11, drone sürüsü +%20 (348 → 426 µs). Nedeni: gemi yıkılacak binayı yıkılmadan bırakıyor,
  yol haritası bir kez bina dururken, bir kez de yıkılınca kuruluyor.
- **Zıpkın mermisi:** 350 px'te üç aday çekildi (`BLADE` çakıl taşı, `COMET` duman gibi, `TEAR` yönü belli ateşli iğne) → `TEAR`.
- **Görsel:** nişan, uçuş ve isabet zinciri çalışıyor. Topların mermisi telefonda çok küçük; büyütülecek.
- **Bilgisayar yükü (owner):** ağır işler diğer oturumla sırayla; onun haberi beklenmeden başlatma. fps/süre ölçümü yalnız boş makinede.

### 2026-12-30 — baştan sona inceleme (owner istedi)
Bulunup düzeltilenler (ilk üçü önce kırmızı testle):
- **Çekilince son tick'in haberi ikinci kez veriliyordu** (`stepSiege`): bitiren adım artık haber bırakmıyor.
- **Patlamada isabetin sahibi yazılmıyordu** (`burstOn` → `HIT.by` null): havan ve Bomber isabetleri artık kimin olduğunu söyler.
- **Bariyerde duran gemi mermisi hedefe kadar uçuyordu:** uçuş süresi artık bariyere kadar (Meydan'daki gibi). Golden'lar değişmedi.
- Işınların iki ucu düz kesikti, geniş ışın kutu gibi duruyordu: `SiegeFx.tsx` gölgelendiricisi uçları sivriltir (Meydan ışınları da).
- Bariyerde kısalan uçuş dengeyi oynatmadı: düzeltmeden önce ve sonra 60 savaş, 60'ı aynı sonuç.
- Kullanılmayan 6 import silindi. Eklenen testler: uçarken kırılan bariyer, uçarken ölen gemi, son merminin savaş bitmeden inmesi, hash.

Mermi görselleri (350 px'te kare kare bakıldı): Bastion `BOLT` 0,6; Zıpkın `TEAR`; Havan `COMET` (Bomber'ın bombasıyla aynı dil);
Ark Kulesi `ELECTRIC` + `PLASMA` çekirdek. Beyaz çatallı biçim denendi, bırakıldı:
düşman atışları tek sıcak tondadır (owner 2026-12-06), `HOSTILE` tonunda da aynı netlikte okunuyor.

Ölçümler: efekt havuzu tepe 327 (Meydan 326, sınır 1024). Kare maliyeti (PC, geliştirme derlemesi, ana iş parçacığı, 3600 kare):
eski iki koşu p50 3,6 / 4,5 ms, p95 8,3 / 9,3 ms; yeni **tek** koşu p50 3,5 ms, p95 8,3 ms (ikincisi yarıda kesildi). **Telefonda fps ölçülmedi** (S22 bağlı değildi). Motor tick başına 8 tohum ortalamasında +%7.

Kırmızı kalan: `siege2d-challenge.test.ts` 9 üs (GUN_LINE, IRON_WALL, BUNKER, LAST_STAND, SHELL_STORM, UNDER_DOMES, TWIN_FORTS,
NIGHT_WATCH, STORM_EYE). Kayıtlı planlar yeni motorda 3★ yerine 2★ (IRON_WALL'da tek tip 3★). Ayar birleşik motorda bir kez yapılır.
`siege2d-field-v4` iki işlemci sınırı testi yük altında kalır, boş makinede geçer; ağır savaş sınıra yakın:
boş makinede eski ~625–700, yeni ~910–970 ms (sınır 1000). Bu tohumda savaş daha uzun (3437 → 4207 tick) ve tick başına +%34; pay az kaldı.

El kitabı: GF-01, GF-02 (isabet anı tek), GF-03 (ağırlığa göre), GF-05/06, UI-02, UI-03, AU-01, AU-02. Uygulanmayan: hit stop, yeni sarsıntı.
