# Sentry düzeltmeleri — 2026-12-02 (çalışma defteri)

Worktree `../blindspace-sentry-fixes`, dal `fix/sentry-1202`, taban = canlı `5b340d25`. Owner: "Ayrı bir worktree'de fixle".
Bir sıkıştırmadan sonra önce bunu oku.

## Doğrulanmış bulgular

- **API-4/5 (API süreci çöküyor):** `/api/admin/analytics` 30,0 sn sürdü (nginx logu 30.093/30.044). Placement gate
  isteğin tamamında kendi havuzunda (API başına 2 bağlantı) transaction açık tutuyor; Postgres `idle_in_transaction_session_timeout`
  (30 sn) bağlantıyı kesiyor; sonra COMMIT/ROLLBACK rezerve bağlantıda `execute` ediliyor, `socket = null` →
  `null.write` promise dışında → süreç ölüyor. Reddedilmiş sorgu ayrıca ölü bağlantıyı havuzun `full` kuyruğuna taşıyıp havuzu tıkıyordu.
  Yerelde birebir üretildi (`test/db-idle-timeout.test.ts`).
- **API lock timeout'ları:** Postgres'te son 1 saatte 1 sn'yi aşan 1129 sorgunun 1114'ü `recoverAnalyticsCommands` (her başarılı POST'ta,
  3 API'de, 1,5–3,5 sn). Ayrıca `GET /api/monuments` → `reconcileMonumentTargets` → `lockWorlds` dünyaları FOR UPDATE kilitliyor (okuma yolu).
- **API-3:** ham `sql` içinde `Date` → postgres-js TypeError. Aynısı `clan.ts` klan geçmişi cursor'ında (test 500 verdi).
- Web: chunk/model hataları geçici ağ (dosyalar sunucuda 200). WEB-3/8: `PremiumShipInspector`, `HangarStage` composer'ları korumasız.
  APP-1: WebGL hiç açılmıyor, yedek ekran yok.

## İlerleme

| # | İş | Durum |
|---|----|-------|
| 3 | DM + klan cursor `lt()` | bitti, test yeşil |
| 2a | AnalyticsRecorder en çok dakikada bir | bitti, test yeşil |
| 1 | postgres.js yaması (`patches/postgres@3.4.9.patch`) + admin analytics gate dışında | bitti, test yeşil |
| 4 | `ComposerGuard` (galaksi, inceleme, hangar, simülatör) | bitti, test yeşil |
| 5 | WebGL yok → yedek ekran | ertelendi: hangi Canvas belli değil (app source map yok), oyuncuya ne gösterileceği ürün kararı |
| 6 | `vite:preloadError` → dakikada en çok bir yenileme (`lib/chunkReload.ts`) | bitti, test yeşil |
| 2b | Anıt okumasından kilidi kaldırma | ayrı plan (owner'a sorulacak) |

## Komutlar

- Sunucu testi: scratchpad `srvtest.sh <ad> <dosyalar>` (kendi `_test` DB'si, 1 worker).
- Askıda kalan admin analytics sorgusunun kendisi (30 sn) ölçülmedi: canlı DB kopyasında EXPLAIN gerekir.

## Ertelenenler

- WEB-F: `Asteroids.tsx` taş modelinin yedeği (`fallbackUrl = ASTEROID_MODELS[index % 3]`) üretim listesinde kendisiyle aynı URL; yedek de düşer. 1 olay, geçici ağ.
- WEB-G/H gürültü; WEB-4/5 kapalı (Sentry'de resolve edilebilir).

## Doğrulama (2026-12-02)

- typecheck temiz; değişen dosyalarda lint temiz.
- Sunucu tam paket (4 parça): yeşil. İlk koşuda `player-analytics-auth` kırıldı; `AnalyticsRecorder` sunucu olay kuyruğunu da boşaltıyor, aralık yalnız 30 günlük tarama için parametre yapıldı (`app.ts` 60 sn).
- Web tam paket: 12 781 geçti; kalan 3 kırmızı tabandan (`type-scale` `.gk.wiki-room`, v2 `i-clan` ikonu), bu işe ait değil.
- Görsel: galeri `premium-space` gemi + gezegen, GPU Chromium 350×812: bloom/vignette yerinde, konsol hatası yok.
