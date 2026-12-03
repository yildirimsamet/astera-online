# Astera v2 — v1 mekanikleri listesi (2026-12-03)

Owner isteği: kalır / güncellenir / kapanır, kolaydan zora. Dayanak: kod (`packages/rules`, `apps/server/src/services`). Zorluk benim tahminim, ölçüm değil.

## Temel: üssü eski galaksiye bağlama (hepsinin önkoşulu) — ZOR ama tek seferlik
- Her komutanın eski kodda bir gezegeni (`planets`, küre konumu) olur; `v2_bases` o gezegene bağlanır.
- Tek gerçek kaynak: kaynaklar üssün depolarında; eski kodun ortak kapıları (`loadLocked` / `saveResources`) üsse yönlenir. Böylece yakıt, kazı, sonda ücreti, tüccar, ödül satırları aynen çalışır.
- Gemiler eski `units` tablosunda 8 yeni gövde (`PHYSICAL`) olarak durur; üssün ordusu oradan okunur. Böylece uçuş, radar, geri çağırma, görüş aynen çalışır.
- Üs binası bitince eski bina seviyesi (Çekirdek ← Komuta Merkezi, Radar, Teleskop…) yazılır.
- Düşmana varış (`onMissionArrival`): eski savaş yerine yörünge + canlı çıkarma (`v2_raids`); bitince eski dönüş uçuşu.
- Sezon: bitmeyen tek sezon (yeni ruleset).

## 1. Kolay (bağlanınca neredeyse aynen çalışır)
| Mekanik | Durum | Yapılacak |
| :-- | :-- | :-- |
| Küre galaksi, evren, gezegen kartı (focus sheet) | Kalır | Diskin ve yeni kartın yerine eskisi |
| Filo uçuşu, başkalarının görmesi, geri çağırma, hız kademeleri | Kalır | 8 gemiye hız; süre ÷4; 1.25× ve 1.5× |
| Yakıt | Kalır | 8 gemiye yakıt ağırlığı; erken döteryum sondajı |
| Radar, teleskop, gizlenme (Veil) | Kalır | Üste bina olur |
| Göktaşı, kazıcı (Prospector), göktaşı yağmuru | Kalır | Ganimet depoya (depo doluysa sınır) |
| Tüccar gemisi, Bilinmeyen Sinyal, marka sorusu | Kalır | Fiyat/ödül kalibrasyonu |
| Sohbet, DM, bildirim, topluluk, şikâyet, dil, hesap | Kalır | — |
| Mağaza ödemeleri, ödüllü reklam, gezegen görünümleri | Kalır | Elmas paketleri |
| Sessiz Uzay, tatil modu | Kalır | Eşik metinleri |
| Yarık / Komutan Gemisi arenası | Kalır (ayrı) | Galaksi kapısı eskisi gibi |

## 2. Orta (kural yeniden yazılır, altyapı hazır)
| Mekanik | Durum | Yapılacak |
| :-- | :-- | :-- |
| Canlı çıkarma baskını | Güncellenir | Uçuş eski koddan; savaş bugünkü |
| Evdeki filonun savunması + Tamirhane (yarı fiyat, 2× hız) | Yeni | Savaşa savunan filo; ölenler kurtarma listesi |
| Sonda + sonda bataryası | Güncellenir | Rapor: ganimet, silahlar, evdeki filo, garnizon; doğruluk seviyesi eskisi gibi |
| Araştırma ağacı | Güncellenir | Laboratuvar binasında ikinci sekme: itiş, kargo, kazı, döteryum, yakıt… |
| Enkaz ve toplayıcı (Garbage Collector) | Güncellenir | Üs savaşında ölen gemilerden enkaz |
| Kalkan, saldırı koruması, tekrar saldırı sınırı | Güncellenir | v2 kalkanı esas |
| Klan: üyelik, sohbet, kaynak yardımı, perkler | Güncellenir | Klan hangarına bağış |
| Günlük görevler, hoş geldin haftası | Güncellenir | Yeni eylemler (baskın, yükseltme) |
| Sıralama, kronik, raporlar | Güncellenir | Kupa; tekrar izleme |
| Ölüm Yıldızı + önleme | Güncellenir | Uçuş/önleme aynen; etkisi: üste EMP (kuleler ve bariyer susar) — süre/alan sorulacak |
| Radyasyon bombası | Güncellenir | Uçuş aynen; etkisi: evdeki gemilere doz (yaralanma) |
| Wiki | Güncellenir | En sonda |

## 3. Zor (geçici kapalı, sonra açılır)
| Mekanik | Neden zor |
| :-- | :-- |
| Korsan filoları | Uzayda filo-filo savaşı: 2D `FLEET_VS_FLEET` gerekir |
| Anıtlar | Aynı savaş + ortak filolar + radyasyon |
| Galaksiler arası konvoy | Aynı savaş |
| Klan ortak savaşı, klan savunma desteği | Canlı çıkarmada birden çok komutan |
| Radyasyon bölgeleri (uçuş dozu) | 8 gemiye yara modeli uçuşta |
| Komutan eskortu (admiral) | Savaş bonusu yeniden dengelenir |
| Ay | Ay savaşı, ay görüşü, ay filosu |
| Asteryum, Sentez kapsülleri | Kapsül etkileri yeni savaşa uymalı |
| Komutan Mirası | Yeni ölçüler gerekir |
| Yaşayan botlar | Üs kuran, savunan, çıkarma yapan bot (çekirdekten sonra; kilitli gizlilik) |
| Başlangıç galaksisi, eğitim | Owner kararıyla ertelendi |

## 4. Kapanır (yeni yapıda yeri yok)
| Mekanik | Neden |
| :-- | :-- |
| Savaş Gücü, güç bandı | Owner kararı |
| Eski savaş hesabı, savaşta kaçış, eski kara topları | Yerine canlı çıkarma, kuleler |
| Honor bandı ve cezaları | Yerine kupa + KM farkı |
| Koloni, nötr gezegen fethi, sadakat, yerleşme, dünyalar arası nakliye | Tek gezegen kararı |
| Aegis, arızalar | Owner kararı (bariyer ve tamir var) |
| Sezon sıfırlaması, sezon ödülleri, Dominion | Kalıcı üs; aylık kupa ligi |
| Eski Üs ekranı sekmeleri (binalar, tersane, araştırma) | Üste bina oldu |
| v2'de yazdığım disk galaksi, sabit 1/3/5, basit sonda | Eskileri geliyor |

## Uçuş sayıları (karar: ben; sonra kalibre)
`distanceFactor` 1,2 → **0,3**. Hız: Sürü 230, Suikastçı 215, Nişancı 170, Bombacı 160, EMP 155, Girdap 145, Tamirci 140, Kalkan 120 (filo en yavaşı kadar).
| Mesafe | Sürü (230) | Orta (150) | Kalkan (120) |
| :-- | --: | --: | --: |
| En yakın komşu (512) | 0,7 dk | 1,0 dk | 1,3 dk |
| 10. komşu (978) | 1,3 dk | 2,0 dk | 2,4 dk |
| Ortanca gezegen (5478) | 7,1 dk | 11,0 dk | 13,7 dk |
| En uzak (8950) | 11,7 dk | 17,9 dk | 22,4 dk |

Hız seçenekleri: 0,1 · 0,25 · 0,5 · 0,75 · 1 · **1,25 (yakıt ×1,6)** · **1,5 (yakıt ×2,3)**.
