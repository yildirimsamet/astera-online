# Araştırma ağacı (dallanan, seviyeli) — plan, 2026-12-06

Owner isteği (2026-12-06): araştırmalar Path of Exile gibi dallanan, bize özgü, premium bir ağaç olsun. Node'lar seviyeli (ör. filo hızı %5 → %20). İlk iki dal Saldırı ve Savunma.

## Owner kararları (2026-12-06)

- Yeni ağaç, eski 16 adımlık uzmanlık ağacının (G2, `packages/rules/src/base2d/tech.ts`) **yerine** gelir. Gemi seviye araştırması (`researchStep`) ayrı kalır.
- Zamanla her şey açılabilir ama kolay değil. Oyuncu tek dala **yöneltilir, zorlanmaz**. Yöneltme yalnız **dal ucu ödülüyle** yapılır; fiyatlar herkese aynı, karşı dal cezası yok.
- Taslak onaylandı ("Uygun, başla").
- Ekonominin yeri ve seviye artışları bana bırakıldı. Kararım: ekonomi ortak gövdede; ilk seviye en büyük artışı verir (el kitabı PE-01); üst sınır etkinin gücüne göre.

## Ağaç

Gövde (herkes). Gövdede toplam 4 seviye olunca iki dal açılır. Dal içinde her zincirde sonraki node, önceki node en az 2. seviyedeyken açılır.

| Dal | Zincir | Node (id) | Etki | Sv 1 / 2 / 3 / 4 | Eski tech |
|---|---|---|---|---|---|
| Gövde | – | Maden verimi `ORE_YIELD` | toplayıcı üretimi | +6 / +10 / +13 / +15 % | RICH_HEARTHS |
| Gövde | – | Geniş depo `WIDE_STORES` | depo kapasitesi | +8 / +14 / +18 / +20 % | DEEP_VAULTS |
| Gövde | – | İnşaat dronları `BUILD_DRONES` | inşa süresi | −6 / −10 / −13 / −15 % | MASTER_DRONES |
| Saldırı | Motor | Filo itici `THRUSTERS` | baskın uçuş süresi | −8 / −14 / −18 / −20 % | TUNED_ENGINES |
| Saldırı | Motor | Yakıt dönüşümü `FUEL_CYCLE` | baskın yakıtı | −8 / −14 / −18 / −20 % | FUEL_RECOVERY |
| Saldırı | Motor | Hızlı sonda `FAST_PROBE` | sonda hızı | +15 / +25 / +35 % | FAST_PROBE |
| Saldırı | Silah | Gemi topları `SHIP_GUNS` | gemi hasarı | +4 / +7 / +9 / +10 % | yeni |
| Saldırı | Silah | Gövde zırhı `HULL_PLATE` | gemi dayanıklılığı | +4 / +7 / +9 / +10 % | yeni |
| Saldırı | Ganimet | Geniş ambar `WIDE_HOLD` | yağma | +5 / +8 / +10 % | WIDE_HOLD |
| Saldırı | Ganimet | Saha Onarımı `FIELD_REPAIR` | ücretsiz kapsülün saniyede onardığı (araştırmasız %2) | %3 / %4 / %5 | FIELD_REPAIR |
| Saldırı | UÇ | Kuşatma Ustası `SIEGE_MASTER` | +1 kapsül yuvası | tek seviye, Saldırı'da ≥15 sv | yeni |
| Savunma | Zırh | Sağlam binalar `HARD_BUILDINGS` | bina dayanıklılığı (duvar hariç) | +4 / +7 / +9 / +10 % | ARMOURED_GUNS |
| Savunma | Zırh | Bariyer gücü `BARRIER_POWER` | enerji duvarı dayanıklılığı | +8 / +14 / +18 / +20 % | HARD_WALLS |
| Savunma | Taret | Taret ateşi `TURRET_FIRE` | taret hasarı | +4 / +7 / +9 / +10 % | yeni |
| Savunma | Taret | Tuzak yükü `TRAP_CHARGE` | tuzak hasarı | +8 / +14 / +18 / +20 % | yeni |
| Savunma | Radar | Erken uyarı `EARLY_WARNING` | saldırı uyarısı (Radar İstasyonu gerekir) | +1 / +2 / +3 dk | EARLY_WARNING |
| Savunma | Radar | Gömülü depo `BURIED_VAULTS` | yağmalanabilir pay | −5 / −10 / −15 % | BURIED_VAULTS |
| Savunma | UÇ | Kale Kalkanı `FORTRESS_SHIELD` | bir binaya ilk vuruştan sonraki 30 sn binalar %20 az hasar alır (2026-12-24) | tek seviye, Savunma'da ≥15 sv | yeni |

Zincir sırası: Motor `THRUSTERS → FUEL_CYCLE → FAST_PROBE`; Silah `SHIP_GUNS → HULL_PLATE`; Ganimet `WIDE_HOLD → FIELD_REPAIR`; Zırh `HARD_BUILDINGS → BARRIER_POWER`; Taret `TURRET_FIRE → TRAP_CHARGE`; Radar `EARLY_WARNING → BURIED_VAULTS`.

Seviye toplamı: Gövde 12, Saldırı 25, Savunma 22, iki uç. Uç, o dalın seviyelerinden 15'ini ister.

**2026-12-16 (owner):** Acil kalkış `SCRAMBLE` kaldırıldı: "Düğümü kaldır. Oyun daha çıkmadı." Yalnız kuşatmadaki garnizonu hızlandırıyordu; savunma filosu 2026-12-13'ten beri sahada savaşıyor, o yüzden etkisi kalmamıştı.

**2026-12-24 (owner):** Gemi topları `SHIP_GUNS` ve gövde zırhı `HULL_PLATE`, sahibinin gemilerini her savaşta güçlendirir: saldırıya gönderdiği filoyu ve üssünü savunan filoyu, aynı hesapla. Önceden yalnız saldıran filo güçleniyordu. Bir filo karşı tarafın araştırmasından hiçbir şey almaz; tarafsız üslerin araştırması yoktur.

**2026-12-24 (owner):** `FIELD_REPAIR` artık kaybedilen gemiyi geri getirmez; her akında bedava gelen Saha Onarımı kapsülünü güçlendirir ve onun adını taşır. Kapsülün süresi (6 sn) ve yarıçapı (2,5) aynıdır. Lab'da yapılan Onarım Alanı değişmez (%5/sn, 8 sn, yarıçap 3). Kaybedilen gemi artık hiçbir araştırmayla dönmez.

**2026-12-24:** Kale Kalkanı'nın 30 saniyesi savaşın başından değil, bir binaya ilk vuruştan sayılır. Eski sayımla yavaş filolar üsse vardığında kalkan bitmiş oluyordu.

Eski ağaçtan düşenler: `SERIAL_YARD` (eğitim −%15), `FOG`, `KEEN_EYE`. Gözcü dalı ileride üçüncü dal olarak dönebilir.

## Fiyat, süre, Lab kapısı

Satır: Gövde 0; zincirin 1. node'u 1; 2. node'u 2; 3. node'u 3.

- Süre (saat), seviye 1–4: 2 / 6 / 14 / 30, satır çarpanı 1 / 1 / 1.4 / 1.8.
- Bedel (bin), seviye 1–4: 25 / 90 / 260 / 650, aynı satır çarpanıyla. Gövde ve Savunma ALLOY, Saldırı CRYSTAL öder.
- Lab kapısı: satır kapısı 1 / 3 / 5 / 7, seviye başına +1 (`lab ≥ satırKapısı + seviye − 1`).
- Uç: 1.500.000 (dalın kaynağı), 72 saat, Lab 8.
- Bir Lab, bir iş: ağaç araştırması gemi araştırmasıyla aynı Lab kuyruğunu kullanır (CoC'deki gibi).

Toplam Lab süresi: Gövde 156 s (6,5 gün), bir dal 342 s (14 gün) + uç 72 s. Gövde ve tek dal yaklaşık 24 gün, hepsi yaklaşık 41 gün. Bu bir varsayımdır; playtest ile ayarlanır.

## Veri

- `BaseDoc.tree?: Partial<Record<TreeNodeId, number>>` (node → seviye), `BaseDoc.techs` yerine.
- v2 yayında değil: oyuncu verisi taşıması yok. Eski yerel belgelerdeki `techs` okunurken yok sayılır.
- Komut `RESEARCH_TECH { tech }` yerine `RESEARCH_NODE { node }`: bir sonraki seviyeyi başlatır. Ret kodları: kilitli dal, zincir şartı, Lab kapısı, son seviye, Lab meşgul, kaynak yetersiz.
- Etkiler kurallarda tek yerden okunur: `nodeLevel(doc, id)` ve `nodeEffect(id, level)`. Settle, loot, siege boosts, probe, uçuş ve uyarı süresi buradan okur. İstemci tahmini aynı fonksiyonları kullanır.

## Ekran

- Lab'daki uzmanlık sekmesi yerine tam ekran **ağaç tuvali** gelir. Tuval parmakla kaydırılır ve iki parmakla yakınlaştırılır.
- Gövde altta ortadadır. Saldırı sol yukarı, Savunma sağ yukarı dallanır; uçlar en üsttedir.
- Node'lar:
  - kit çerçeveli boyalı ikonlardır;
  - altlarında seviye noktaları durur (●●○○);
  - bağlantı çizgileri, şart sağlanınca dalın renginde yanar;
  - kilitli node gri görünür ve kilit nedenini gösterir.
- Node'a dokununca detay kartı açılır:
  - şu anki ve bir sonraki etki;
  - bütün seviyelerin tablosu;
  - bedel, süre ve Lab kapısı;
  - Araştır düğmesi;
  - süren araştırmanın sayacı.
- Çizimler: 21 node ikonu, 2 uç ikonu ve ağaç arka planı. Promptlar `astera-art/v2base/PROMPTS_TREE_2026-12-06.md` dosyasında. Çizimler gelene kadar ekran yapılmaz (sessiz yer tutucu yasak).

## Fazlar

1. Kurallar ve sunucu: ağaç verisi, `RESEARCH_NODE`, etkilerin eski tech kullanımlarının yerine bağlanması, testler (TDD).
2. İstemci: tahmin, ağaç tuvali, detay kartı, eski uzmanlık ekranının kaldırılması (çizimler gelince).

## Not defteri

- 2026-12-06: plan yazıldı, Faz 1 agent'a verildi.
- 2026-12-06 akşam: Faz 1 agent'ı haftalık kota bitince yarıda kaldı (kurallar/sunucu dosyalarında yarım değişiklikler var, commit yok). Kota 9 Aralık 03:00'te açılınca aynı agent kaldığı yerden devam ettirilecek.
- 2026-12-06: ağaç çizimleri kesildi: `tools/v2-tree-art.py` → `apps/web/public/assets/v2base/tree/` (21 ikon + backdrop). Kaynaklar `astera-art/v2base/raw/TREE_*.png` (owner'ın `buradan-al` seçkisinden).
