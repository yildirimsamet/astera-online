# Faz 3: Yavaş telefonlar

**Oyuncunun yaşayacağı an:** Yavaş telefonda ilk savaş takılmaya başlar, birkaç saniye içinde akıcılaşır. Oyuncu menüye girmez, bir şey seçmez; oyunun telefonuna uyduğunu fark etmez bile.

**Neden:** Galakside gerçekten yavaş kalan, 34 Android hesabının 7'si (yavaş karelerin ortancası 100 ms ve üstü; web'de 12 hesabın 0'ı; 2026-12-26, son 6 gün). Bugünkü sayı tek başına yanıltıyor: galaksi bilerek 24–30 kare, bir sayfa açıkken 15 kare çiziyor; 40–72 ms bu tasarımın kendisi. Üs ve savaş, en ağır iki sahne, hiç ölçülmüyor.

## 1. Ne yapılacak
1. Üs, savaş ve galaksi ayrı ayrı ve doğru ölçülür: çizilen kare, o sahnenin istediği hızla karşılaştırılır.
2. Görüntü kalitesine "Otomatik" eklenir ve varsayılan olur. Telefon yetişemiyorsa çözünürlük basamak basamak iner.
3. Hangi telefon sınıfının nerede yavaşladığı kaydedilir.

## 2. Nasıl yapılacak
**Karar veren saf modül:** `apps/web/src/lib/frameGovernor.ts`. Girdi: kare süresi, istenen hız, saat. Çıktı: basamak değişikliği veya hiçbir şey. Sahneler yalnız besler ve uygular.

**Basamaklar (yalnız piksel; maliyet piksel başına):**
| Basamak | Çözünürlük tavanı | Kenar yumuşatma |
| --- | --- | --- |
| 0 (başlangıç, bugünkü "Dengeli") | 1,75 | 4 |
| 1 | 1,5 | 4 |
| 2 | 1,25 | 4 |
| 3 (bugünkü "Düşük") | 1 | 2 |

**Kural**
- Sahne ısındıktan 3 saniye sonra ölçer, 2 saniyelik pencerelerle. 250 ms üstü tek kare takılmadır, sayılmaz; uygulama öne gelince ısınma baştan başlar.
- Üst üste iki pencere istenen hızın %75'inin altındaysa bir basamak iner. Üs ve savaşta istenen hız ekranın hızıdır, en çok 60; galakside `currentFps()`.
- **İşe yaradı mı?** İnişten sonraki iki pencere en az %10 hızlanmadıysa sorun piksel değildir (pil tasarrufu 30 kareye kilitler, işlemci dolu olabilir): önceki basamağa döner ve o oturumda bir daha denemez.
- Oturum içinde yukarı çıkmaz; sınırdaki telefonda gidip gelirdi.
- Bulunan basamak cihazda saklanır, sonraki açılış oradan başlar. 7 gün sonra bir basamak yukarıdan yeniden dener.
- Oyuncu Yüksek, Dengeli veya Düşük seçtiyse otomatik karışmaz. Bugün saklı bir seçimi olan cihazda o seçim kalır; hiç seçmemiş cihaz Otomatik olur.

**`quality.ts`:** `useRenderQuality()` etkin kaliteyi döndürmeye devam eder (basamak 0–2 `balanced`, 3 `low`), böylece var olan okuyucular değişmez. Çözünürlük ve yumuşatma okuyan sahneler etkin ön ayarı okur. Menü seçimi ayrı okur.

**Menü:** Seçenekler Otomatik, Yüksek, Dengeli, Düşük. Otomatik seçiliyken altında o anki durum yazar: "Şu an: Dengeli". 350 px'te taşmaz.

**Kayıt:** Var olan `performance_summary` olayı, dakikada bir, sahne başına: `surface` (`base`, `battle`, `galaxy`), `phase: 'frame_pace'`, `value` = istenen süreye göre %95'lik kare oranı (100 = tam zamanında), `count`, `variant` = seçim ve basamak, `code` = telefon sınıfı. Sınıf yalnız `low`, `mid`, `high`, `unknown` (tarayıcının verdiği bellek kademesinden: 3 GB'a kadar, 6 GB'a kadar, üstü). Donanım adı ve ekran kartı adı cihazdan çıkmaz; `performance.ts` bugün bunu söz veriyor. Eski `galaxy_frame_p95_ms` satırı kalır (geçmişle karşılaştırma).

## 3. Nelere dikkat edilecek
- Çözünürlük savaşın ortasında değişince ekran bir an boş veya siyah kalmamalı; kamera ve seçim yerinde kalmalı.
- Üs sahnesi arka planda (`awake` değil) çizmez; o süre ölçülmez.
- Savaş filmi (`film`) kendi çözünürlüğünde kalır; otomatik ona dokunmaz.
- Ayarlardaki arayüz ölçeği (`useScaledDprCap`) aynı tavanı kullanıyor; ikisi birlikte doğru çalışmalı.
- Arena'nın kendi ayarı (`arena/resolution.ts`) bu fazda değişmez.

## 4. Nereler etkilenecek
`lib/quality.ts`, `lib/frameGovernor.ts` (yeni), `lib/playerAnalytics/{performance,runtime}.ts`, `v2base/BaseScene.tsx` (üs ve savaş), `galaxy/GalaxyCanvas.tsx`, `shell/MenuPanel.tsx`, 6 dil, testler. Sunucu şeması var olan alanlarla yeter; doğrula.

## 5. Gözden kaçmaması gerekenler
- 90 ve 120 Hz ekran: 60 kare yavaş sayılmaz.
- Galaksi 24 kareyle dururken veya bir sayfanın arkasında 15 kare çizerken yavaş sayılmaz.
- Depolama kapalıysa (gizli pencere) otomatik oturum boyunca çalışır, hata vermez.
- Savaş başlangıcındaki ilk derleme takılmaları basamak indirmemeli.
- Ölçüm karenin kendisini yavaşlatmamalı: karede bellek ayırma, durum güncellemesi yok.

## 6. Testler (önce kırmızı)
- Yönetici: sabit 60; sabit 35 (ısınma + iki pencere sonra bir basamak); her inişte düzelen telefon; hiç düzelmeyen (30'a kilitli) telefon eski basamağa döner ve susar; tek uzun takılma; sekmenin gizlenmesi; 120 Hz; galaksi 24 ve 15 kare; en alt basamak.
- Saklama: seçim yok, eski seçim var, saklı basamak, 7 gün geçmiş, bozuk değer, depolama yok.
- Kayıt: üç sahne ayrı, izin yoksa hiçbir şey, sınıf dört değerden biri.
- Menü: dört seçenek, durum satırı.

## 7. Bitti sayılması için
- Testler, typecheck, lint temiz.
- Ekranlar: üs ve savaş 0. ve 3. basamakta yan yana (350 px); menü TR ve DE.
- Tarayıcıda kare süresi yapay uzatılarak otomatik inişin savaş ortasında görüntüyü bozmadığı gösterildi.
- **Gerçek telefonda ölçüm bu fazda yapılamaz;** sonuç yayından sonra kayıttan okunur. Raporda böyle yaz.

**İlkeler:** el kitabının performans bölümü (README yönlendirmesi); hız ve bellek için kendi ölçümün, tahmin değil.
