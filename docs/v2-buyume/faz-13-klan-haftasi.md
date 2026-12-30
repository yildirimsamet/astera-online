# Faz 13: Haftalık ortak hedef ve klan seviyesi

**Oyuncunun yaşayacağı an:** Klan sekmesinde bir çubuk: "Bu hafta 34 / 60". Bir baskın daha, bir basamak dolar; beş kişinin hepsi ödülü alır. Pazar akşamı son basamak dolunca klan 3. seviyeye çıkar, etiketi bronz olur.

**Neden:** Klanın birlikte bitirdiği bir şey yok. Küçük klanda herkesin işi görünür. **İşe yaradığı varsayımdır;** basamağa ulaşan klan ve katkı veren üye oranıyla ölçülür.

**Owner kararı (2026-12-26):** Haftalık ortak hedef; baskın, maden ve keşif tek havuzda sayılır, dolan basamaklar herkese öder ve klan seviyesini yükseltir.

## 1. Ne yapılacak
1. Pazartesi 09:00 TSİ'de (haftalık meydan okumayla aynı an) başlayan tek havuz.
2. Dört basamak; her dolan basamak bütün üyelere ödül açar.
3. Dördü de dolan hafta klanı bir seviye yükseltir. Seviye 1–10, düşmez.

## 2. Nasıl yapılacak
**Puan.** Baskın 3, maden uçuşu 1, sonda 1. Sayım Faz 8'in kaynaklarından ve aynı koşullarla (`services/v2/daily.ts` sorguları ortak yere alınır). Kişi başına günlük üst sınır 12 puan: tek kişi haftayı tek başına doldurmasın.
**Hedef.** Hafta başındaki üye sayısına göre: üye başına 24 puan (bir üyenin günlük üç işinin, 6 puanın, haftada 4 günü). Basamaklar %25, %50, %75, %100. En az 2 üyeye göre hesaplanır. Hafta içinde giren üye hedefi büyütmez, katkısı sayılır.
**Ödül** (basamak başına, alan kişinin üssüne göre): 1.–3. basamak roketin taşıdığı iki metalin %10'u, 4. basamak %15 ve 5 elmas. Almak için o hafta en az 1 puan katkı şarttır: "herkese öder" yalnız hiç oynamayanı dışarıda bırakır. **Bu şart benim önerimdir, teslimde owner'a söylenecek.**
**Seviye.** Var olan `clans.level` kullanılır. v1 merdiveni (`CLAN_PERK_LADDER`: koridor, alarm, rafineri) v2'de çalışmaz ve gösterilmez. v2 merdiveni `base2d/clanWeek.ts`: 3 bronz, 6 gümüş, 10 altın etiket (var olan `clanTagTier`) ve her iki seviyede bir günlük yardım dokunuşu +1 (Faz 12: 10'dan 15'e). Güç veya savaş üstünlüğü verilmez.
**Kayıt.** `v2_clan_weeks` (klan + hafta: hedef, üye sayısı, dolan basamaklar, seviye verildi mi) ve `v2_clan_week_claims` (hesap + hafta + basamak, bir kez). Puan kayıttan sayılır; yazılan sayaç yok. Üye katkısı klanda olduğu süredeki işlerdir.
**Ekran.** Klan sekmesinin ilk bölümü: çubuk, dört basamak, kalan gün, hazır ödül; altında üyelerin katkısı (isim, puan, çoktan aza). Seviye ve bir sonraki seviyenin verdiği tek satırda. Rozet hazır ödülü sayar.

## 3. Nelere dikkat edilecek
- Az katkı verene dair uyarı veya sıralama cezası yok; liste yalnız yapılanı gösterir.
- Geçen haftanın alınmamış ödülü bir hafta daha alınabilir.
- Klan değiştiren kişi aynı hafta iki klandan aynı basamağı alamaz (anahtar hesaptadır).

## 4. Nereler etkilenecek
Kurallar: `base2d/clanWeek.ts`. Sunucu: `services/v2/{clanWeek,daily}.ts`, rota, şema, migration, işçi (hafta dönümü yoksa okurken açılır). Web: `ClanScreen`, rozet, etiket rengi, 6 dil, Wiki, `docs/game-design.md`.

## 5. Gözden kaçmaması gerekenler
- Hafta ortasında kurulan klan: hedef kalan güne oranlanır.
- Dağılan klan: o haftanın hazır ödülleri alınabilir kalır.
- Seviye bir hafta için bir kez verilir; eşzamanlı iki okuma iki seviye vermez.
- Bugünkü klanların seviyesi 1; boş (`null`) olan varsa 1 sayılır.
- Günün ve haftanın sınırındaki iş, bittiği ana göre sayılır.

## 6. Testler (önce kırmızı)
- Kurallar: hedef (1–5 üye), basamaklar, günlük sınır, merdiven, ödül sınırı (%30 kuralı).
- Sunucu: üç kaynağın sayımı, günlük sınır, giren ve ayrılan üye, basamak ve seviye bir kez, eşzamanlı alma, hafta dönümü, dağılma.
- Web: çubuk, basamak halleri, katkı listesi, rozet, klansız oyuncu.

## 7. Bitti sayılması için
- Testler, üç alanda typecheck, lint temiz; yerelde üç hesapla bir hafta (sunucu saati ileri alınarak).
- Ekranlar 350 px TR: boş hafta, 2. basamak, dolu hafta ve yeni seviye; DE bölüm.
