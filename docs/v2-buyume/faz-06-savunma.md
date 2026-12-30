# Faz 6: Savunma: hasar +%10, can +%10

**Oyuncunun yaşayacağı an:** Akın yediği sabah üssüne bakar: üs düşmüştür ama kayıtta "2 yıldız" yazar, saldıran üç gemi daha kaybetmiştir. Kurduğu kuleler işe yaramıştır.

**Owner kararı (2026-12-26):** "Bu dengeyi çok fazla didikleme, sadece üs üzerindeki savunmaları yani topları falan birazcık saldırı gücünü birazcık can miktarlarını arttır yeter. Kabaca %15-25 arası."

**Owner kararı (2026-12-29):** **hasar +%10, can +%10.** İkisi çarpılınca top +%21 güçlenir, istenen aralığın içinde. İlk taslaktaki +%20 ve +%20 birlikte +%44 ederdi; ölçümde KM1 üssünde iki kez 0 yıldız çıktı ve beş meydan okuma üssünde denenen filoların hiçbiri 3 yıldız alamadı.

## 1. Ne yapılacak
Yalnız beş top (`BASTION`, `HARPOON`, `MORTAR`, `THORN`, `ARC_PYLON`): saniyedeki hasar ×1,10 ve can ×1,10. Başka hiçbir denge sayısı değişmez.

## 2. Nasıl yapılacak
`packages/rules/src/base2d/settle.ts`:
- `GUN_BASE` eski sayılarında durur: BASTION 40, HARPOON 39,4, MORTAR 8,4, THORN 24,5, ARC_PYLON 57,6. Hasar çarpanı ayrıdır: `GUN_DAMAGE_TUNE = 1.1`.
- Topların can çarpanı ayrılır: `GUN_HP_TUNE = 0.935` (0,85 × 1,10). `BUILDING_HP_TUNE = 0.85` öbür binalarda kalır.
- `BATTLE_ENGINE` yükselir. **v5.0 ile aynı pazartesi yayınlanır** (öneri 2027-01-04), böylece tek sürüm değişikliği olur. v5.0 dalı topların sayılarına dokunmuyor (`GUN_BASE` ve can çarpanı aynı); birleştirme çakışmasız olmalı.
- **Ölçülen öbür ayarlar (2026-12-29):** yalnız can +%20 (`GUN_DAMAGE_TUNE = 1`, `GUN_HP_TUNE = 1.02`) ve ikisi de +%20 (1.2 ve 1.02). Owner ikisini de seçmedi. Çarpanlardan biri değişirse v5.1 altın değerleri, Kazan dersi ve meydan okuma filoları yeniden ölçülür.
- **KM1 terk edilmiş üssünü 1 Sürü bekler (2026-12-29):** +10/+10'da 2 Sürüyle öğretici filosu 64 savaşta 3 kez yıldızsız döndü (2,38★, kayıp %52). 1 Sürüyle hiç 0★ yok: standart dizilişte 2,72★ ve kayıp %34, elle 2,63★ ve %38. Test: `base2d-neutral.test.ts`.
- **Kazan dersi yeniden kuruldu (2026-12-29):** +10/+10'da yolu bilen bile 100'de 0 geçiyordu (v5.0'da 90). Dört Zıpkın Kulesinden biri seviye 4 yerine 3, ödünç yedi Zırhlı seviye 3 yerine 4: düşünmeden 5, bilen 90. Öbür beş ders değişmedi.
- **Denendi ve çıkarıldı (2026-12-29):** Faz 4'ün "savunan filonun ön sırası da cana göre dizilsin" işi bu sürüme girmez. Yıldızda ve kayıpta ölçülebilir bir kazancı olmadı; eski motorda geçen yedi filo testini bozdu: `siege2d-fleet-mind` (boşta kalan Sürüler; duvara takılan Kalkanlar), `siege2d-fleet-craft` (hedef değiştirme; Aşındırıcının atışları; yalnız ölen gemi payı), `siege2d-balance-late` (Aynanın Mızrakçı ve Kolos karşısındaki payı 0,30 yerine 0,12; Girdabın payı sınırın altında).

## 3. Nelere dikkat edilecek
- Eski sürümle oynanmış savaşların tekrarı motor değişince izlenemez (`replayable: false`). Bu bugün de her motor sürümünde olan davranıştır; sonuç satırı kalır.
- Yayın anında süren savaş kalmamalı: savaş bekleme adımı var olan yayın betiğindedir.
- Haftalık meydan okuma pazartesi 09:05'te döner; değişiklik haftanın ortasına düşmez.

## 4. Nereler etkilenecek
Yalnız kurallar ve testleri; web'de bina bilgisi (`infoModel`) sayıları kurallardan okur ve kendiliğinden değişir. Wiki ve `docs/game-design.md` top sayısı yazıyorsa güncellenir. Sunucu, şema, metin değişmez.

## 5. Gözden kaçmaması gerekenler
- KM1 terk edilmiş üssü yeni oyuncunun ilk akınıdır: öğretici filosu (3 Sürü, 1 Siper, 1 Nişancı) hâlâ en az 1 yıldız almalı.
- 16 meydan okuma üssünün hepsi çözülebilir kalmalı.
- Terk edilmiş KM2, KM5 ve KM7 üsleri de sertleşir: akıncının ganimeti buradan gelir.

## 6. Testler ve ölçüm
- Test: beş topun her seviyede hasarı ve canı eskisinin %10 fazlası (yuvarlama payıyla); top olmayan her binanın her sayısı aynı.
- Ölçüm (bir kez, uzun simülasyon değil): `tools/challenge-difficulty.ts` 16 üs, yaklaşık 5 dakika, önce ve sonra; KM1 üssü 32 savaş; canlıdan son 2 haftanın saklı savaşları aynı emirlerle yeni sayılarla.
- Rapora tek tablo: yıldız ortalaması ve kayıp, önce ve sonra; oyuncu üssü ile terk edilmiş üs ayrı.

## 7. Bitti sayılması için
- Kurallar testleri, typecheck, lint temiz; ölçüm tablosu yazıldı.
- KM1 üssü ve 16 üs yukarıdaki iki şartı sağlıyor. Sağlamıyorsa sayıya dokunmadan bana rapor edilir; ben owner'a sorarım.

**İlkeler:** SB-19 dengeyi hedeften kur; tek seferde tek değişken.
