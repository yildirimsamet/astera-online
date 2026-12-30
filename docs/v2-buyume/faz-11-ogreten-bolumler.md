# Faz 11: Öğreten 6 bölüm

**Oyuncunun yaşayacağı an:** "Bölüm 2 · Kalın duvar". Ona ödünç bir filo verilir, karşısında küçük bir üs durur. İlk denemede filosu kapıda erir. İkinci denemede başka bir şey dener ve üs düşer. Kimse ona ne yapacağını söylememiştir.

**Neden:** Savaşın derinliği (yön, diziliş, odak, hedef, kapsül) bugün ancak kendi gemisini kaybederek öğreniliyor. Ödünç filoyla kaybetmek bedavadır. **Baskına çıkanı artırdığı varsayımdır;** yayından sonra bölüm başına deneme, bitirme ve sonraki 24 saatte baskınla ölçülür.

**Owner kararı (2026-12-26):** "Öğreten 6 bölüm yapalım ve ödül olarak birazcık kaynak ve ufak tefek elmaslar da verelim. (Çok değil)" Ödünç filo, uçuş yok, kayıp yok, çözüm söylenmez.

## 1. Ne yapılacak
Altı sabit bölüm, sırayla açılır. Her biri tek bir şeyi öğretir; o şeyi yapmadan geçmek zordur. En az 1 yıldız geçirir. Bölüm istendiği kadar oynanır; ödül bölüm başına bir kez.

| # | Öğrettiği | Üs böyle kurulur |
| --- | --- | --- |
| 1 | Yön seçimi | Toplar iki yana yığılı, iki yan açık |
| 2 | Diziliş: dayanıklı önde | Karşı filo ilk çarpana ağır vurur |
| 3 | Meydanda odak | Arkada onaran gemi varken karşı filo erimez |
| 4 | Binaya saldırı emri | Tek bir top filoyu eritir, gemiler kendiliğinden başkasına gider |
| 5 | Kapsül ve zamanı | Dar bir anda iyileştirme veya öfke gerekir |
| 6 | Hepsi birden | Küçük ama tam bir üs |

Kesin üsler ve filolar kodda ölçülerek seçilir; tablo niyettir.

## 2. Nasıl yapılacak
**Kural.** `siege2d/lessons.ts`: haftalık meydan okumanın kurulumuyla aynı biçim (`ChallengeSetup`), sabit filo. Savaş yerelde oynanır; "bitti" demek için istemci planı ve emirleri yollar, sunucu savaşı yeniden oynatır (var olan `mockBattles` yolu, yeni tür `LESSON`). İstemcinin "kazandım" sözüne ödül verilmez.

**Ölçüm (bölüm başına, zorunlu).** İki oyun betiği: *düşünmeyen* (standart diziliş, ilk yön, emir ve kapsül yok) ve *öğrenen* (yalnız bölümün konusu doğru). Küçük yer oynatmalarıyla 100'er savaş: düşünmeyen en çok %30 geçer, öğrenen en az %85. Tutmayan bölüm yeniden kurulur. Test bu iki sınırı tutar.
- Motor değişince bölümler bozulabilir: ölçüm testi motor sürümüne bağlı durur ve v4.5/v5.0'a geçerken yeniden koşar.

**Metin.** Bölümün adı ve tek cümlelik durum: "Karşı filo ilk yaklaşana ağır vuruyor." Çözüm cümlesi yok. Yenilgide Faz 5'in "kırılma anı" düğmesi görünür; öğreten odur.

**Ödül.** Bölüm başına kaynak: alma anındaki roketin taşıdığının %15'i (iki metal). Elmas: 2, 2, 3, 3, 5, 5 (toplam 20). `v2_lesson_claims` (hesap + bölüm, bir kez), elmas var olan `creditAccountGems` yoluyla.

**Yer.** Üsteki kılıçlı tuşun açtığı ekran iki sekme olur: "Bölümler", "Haftalık". Bölümler bitmediyse o sekme önce açılır; bitince Haftalık. Öğretici bitince açıktır, KM şartı yoktur. Rozet yalnız alınmamış ödül için.

## 3. Nelere dikkat edilecek
- Faz 2'nin kartına ve ilk baskının önüne geçmez: yeni oyuncunun ilk işi hâlâ gerçek baskındır.
- Oyuncunun gemilerine, kaynağına, kupasına, yörüngedeki filosuna dokunmaz.
- Henüz açmadığı gemileri ödünç alabilir; adları kartta yazar.

## 4. Nereler etkilenecek
Kurallar: `siege2d/{lessons,index}.ts`. Sunucu: `services/v2/{lessons,mockBattles}.ts`, rota, şema, migration. Web: `ChallengeSheet`, `battleDoor`, `RaidEnd`, 6 dil, Wiki, `docs/game-design.md`.

## 5. Gözden kaçmaması gerekenler
- Haftalık meydan okumanın sıralaması, üç hakkı ve ödülü değişmez.
- Açık bir gerçek baskın varken bölüm açılırsa bugünkü alıştırma kuralı geçerlidir.
- Bağlantı koparsa: savaş yerelde biter, sonuç bağlantı gelince yollanır; bölüm kaybolmaz.
- Aynı bölümü iki cihazda bitirmek tek ödül verir.
- Faz 8'in baskın işi ve `RAID` kademesi bölüm saymaz.

## 6. Testler (önce kırmızı)
- Kurallar: her bölüm geçerli (yerleşim, filo sığar), iki ölçüm sınırı, aynı girdi aynı sonuç.
- Sunucu: sıra (2, 1 bitmeden açılmaz), sahte sonuç reddi, tek ödül, eşzamanlı alma, meydan okuma sıralaması değişmedi.
- Web: kilitli/açık/bitti satırları, sekme seçimi, rozet, yenilgi ve zafer ekranı.

## 7. Bitti sayılması için
- Testler, üç alanda typecheck, lint temiz; altı bölüm elle bir kez kaybedilip bir kez kazanıldı; ölçüm tablosu raporda.
- Ekranlar 350 px TR: liste, her bölümün açılışı, zafer; DE liste.

**İlkeler:** DI: yenilgi bilgi verir, ucuzdur; onboarding: göster, sonra yaptır. Çözüm söylenmez (owner).
