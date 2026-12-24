# Orta ve son oyun: yeni gemiler, parçalar ve savaş mekanikleri (2026-12-24)

Branch `feat/v2-midgame`, worktree `blindspace-midgame`, taban `61ca475f` (canlı, motor v4.4).
Bu dosya planın ve uygulamanın defteridir. Her adımdan önce ve her bağlam özetinden sonra yeniden oku.

## 1. Owner'ın isteği ve kararları (2026-12-24, gece)

- İstek: "mid-game ve end-game için yeni gemiler, yeni gemi parçaları ve yeni mekanikler". "Şu anda var olan şeylerin sayısal olarak daha iyilerini yap bitir" istenmiyor. Yeni taktik, taş/kağıt/makas dengesi, gözle görülen etki isteniyor. Örneği: atışı yandaki gemilere sektiren parça.
- Plan onayı beklenmeden geliştirilir, ayrı worktree'de. Canlıya deploy edilmez.
- Canlıdaki gemi ve parçalar: öncelik değiştirmemek. Yalnız "değiştirirsek çok daha iyi olacak, en iyi çözüm bu" denebiliyorsa değişir; eski ve yeni değer yazılır.
- Uzun savaş simülasyonlarına bu iş için izin var. Ekonomi ve sezon simülasyonları kapalı.
- Kapsam yalnız savaş içeriği. Yeni mod ve hedef fikirleri öneri olarak yazılır, yapılmaz.

## 2. Bugünkü durum (koddan ve ölçümden)

- Gemiler: KM1 Swarm, Bulwark; KM2 Sniper, Shield, Repair; KM3 Shredder; KM4 Bomber, Hunter; KM5 Guardian; KM6 Assassin, Lancer; KM7 Vortex; KM8 EMP; KM9 ve KM10 boş.
- Modül Atölyesi yalnız Lv 1 (KM3). `moduleSlots` seviye başına bir yuva verir, yani 2. ve 3. yuva canlıda hiç açılmıyor.
- Denge matrisi (180 alan, Lv 3, filo = %70 tür + %20 Shield + %10 Repair, her çift iki yönden, tek tohum): Lancer 11 rakibin 11'ini yeniyor, ortalama +0,90. İkinci Bomber (+0,55, 9 galibiyet). Destek gemileri (Shredder, EMP, Vortex) tek başına yığılınca kaybediyor; bu beklenen.
- Sınır: matris tek türün yığıldığı filoları ölçer, oyuncu filolarını değil. Playtest yerine geçmez.

## 3. İlkeler

1. Gizli çarpan yok: her üstünlük menzil, biçim, yön, zaman, yer veya hedef sayısından doğar.
2. Gemi fiil, parça sıfat ya da tetikleyicidir.
3. Her yeniliğin görünür bir bedeli ve en az iki mevcut cevabı vardır.
4. Eksen: sıkı durmak (kubbe, bağ) ile açılmak (sekme, süpürme) arasında gerçek seçim.
5. Uzun sersemletme yok, dokunulmaz gemi yok, sınırsız çağırma yok, sekmenin sekmesi yok.

## 4. Gemiler

| Gemi | KM | Fiil | Yendiği | Onu yenen |
| --- | --- | --- | --- | --- |
| Kanca (`HOOK`) | 7 | Arka hattan bir gemiyi kabloyla kendi hattına çeker. Kablo yoldaki ilk gövdeye takılır. | Lancer, Sniper, Guardian kubbesi | Öndeki ucuz gemi (kabloyu yer), ağır gövde (yavaş gelir), kancayı düşürmek |
| Ayna (`MIRROR`) | 9 | Burnunun önünden gelen düz atışı ve ışını atana bir kez geri yollar. | Lancer, Sniper, Shredder | Bomber (üstten aşar), yakın dövüş, yandan gelen |
| Kolos (`COLOSSUS`) | 10 | Görünür biçimde şarj olur, geniş bir yayı ışınla süpürür. | Swarm, sıkı dizilen hat | Assassin, Kanca, geniş dizilim |

## 5. Parçalar

| Parça | Atölye | Ne yapar | Bedeli veya cevabı |
| --- | --- | --- | --- |
| Sektirici (`RICOCHET`) | Lv 2 | Atış, vurduğu geminin yanındaki gemiye seker | Açık dizilim |
| Tepkili Zırh (`REACTIVE_PLATES`) | Lv 2 | İlk birkaç isabeti plakalar yutar | Hızlı, zayıf atış plakaları söker |
| Hız Koçu (`RUN_UP`) | Lv 2 | Uçtuğu yol ilk vuruşunu güçlendirir | Erken durdurmak |
| Hasar Bağı (`TETHER`) | Lv 3 | Yakındaki bağlı gemiler gelen hasarı bölüşür | Alan hasarı, sekme, gemileri ayırmak |
| Kaçış İticisi (`EVADE`) | Lv 3 | Gövde azalınca savaşta bir kez, vurandan geriye sıçrar | Tek vuruşta düşürmek, arkadan gelen Assassin |
| İntikam (`AVENGER`) | Lv 3 | Yakında düşen dostlar güçlü bir atış doldurur | Önce onu vurmak |

## 6. Sıra ve doğrulama

1. Motor, parçalar: her parça için önce test (FAIL), sonra kod (PASS), sonra matris.
2. Motor, gemiler: aynı sıra; hem meydan hem kuşatma.
3. Gemi zekâsı ve rakibin cevabı.
4. Model, VFX, ses, ikon; ekran görüntüsüyle kontrol.
5. Atölye Lv 2 (KM5) ve Lv 3 (KM7), fiyat, altı dil, Wiki, sunucu testleri.
6. Son denge matrisi, `pnpm verify`.

## 7. Defter

- Ortak ağır iş kilidini başka oturumun testleri uzun süre tutabiliyor. Kısa ölçüm tek süreçle doğrudan çalışır.
- Ölçüm: `matrix.mts` üç parçaya bölünür, `join.py` tabloyu basar (scratchpad `sim/`). Kalıcı hâli `tools/` altına taşınacak.
- Swarm dört gövdedir; puanlamada hangar alanı gövde sayısına bölünür.
- Çapa (`ANCHOR`, durunca menzil) çıkarıldı: menzil en çok zaten baskın olan Lancer ve Sniper'a yarardı. Yerine Kaçış İticisi.
- Sekme yalnız gövdeye değen atıştan doğar: bariyer ya da kubbe durdurursa sekmez. Sekmenin sekmesi yok.
- Swarm sektirme, plaka, bağ, kaçış ve intikam takamaz (dört gövde, telefonda okunmaz).

### Adım 1 — altı parça, motor (2026-12-24 sabaha karşı)

- Meydan ve kuşatmada çalışıyor. Testler: `siege2d-parts-midgame.test.ts`, `siege2d-parts-midgame-siege.test.ts`. Golden savaşlar değişmedi: parçasız filolar v4.4 ile birebir aynı dövüşüyor.
- İlk ölçümde Sektirici (+0,34) ve Tepkili Zırh (+0,27) fazla güçlü; Hız Koçu, Hasar Bağı, Kaçış İticisi (≈ +0,04) zayıftı.
- Değişen: Sektirici 35/45/55 → 25/32/40; plaka 2/3/4 → 1/2/3; Hız Koçu %40/55/70 ve 14 birim → %80/110/140 ve 9 birim. Hasar Bağı: payı alan geminin bariyeri ayaktaysa pay bariyere gider. Kaçış: sıçrama anında havadaki atışlar boşa gider.
- Son ölçüm (130 alan, 3 filo × 6 rakip, parça Lv 2, çıplak filoya göre kazanç): eskiler 0,11–0,25; yeniler 0,09–0,24. Yeni parçaların her biri en az bir eşleşmede en iyi seçim.
- Lancer'a karşı hiçbir parça fark etmiyor (kazanç ≈ 0). Bu iş gemilere kaldı.
- Atölye Lv 2 ve Lv 3 henüz açık değil (adım 5); parça fiyatları geçici.
