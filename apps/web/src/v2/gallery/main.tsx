import { StrictMode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import i18n from '../../i18n/index.js';
import { syncDocumentLanguage } from '../../i18n/document.js';
import { Api } from '../../api/client.js';
import { ApiProvider } from '../../api/context.js';
import { AdWatchProvider } from '../../ui/AdWatch.js';
import { ToastProvider } from '../../ui/Toast.js';
import { nativeAds } from '../../platform/ads.js';
import type { AdStatus } from '../../api/adSchemas.js';
import { Gallery } from './Gallery.js';
import { PlanetCardRender } from './PlanetModelsGallery.js';
import '../../styles.css';

// As the game does: `<html lang>` follows the language, which is what hyphenation reads.
syncDocumentLanguage();

/** `?lng=tr` draws the gallery in another language; `?view=` draws one sheet open. */
const params = new URLSearchParams(window.location.search);
const language = params.get('lng');
// The document's `lang` follows too, so uppercase Turkish keeps its dotted İ.
if (language) void i18n.changeLanguage(language).then(syncDocumentLanguage);

/*
  THE SHEETS THAT READ QUERIES DRAW HERE TOO. The fetch never answers, so every query stays
  pending and every mutation waits: the camera sees the sheet a player sees before the
  network has said anything, and nothing here can reach a server.
*/
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

/*
  `?view=planet-card&n=3` draws one world's card alone on a transparent page, for
  `tools/planet-cards.mjs` to capture (F9): no chrome, no ground colour behind it.
*/
const card = params.get('view') === 'planet-card' ? Number(params.get('n') ?? '1') : null;
if (card !== null) {
  document.documentElement.style.background = 'transparent';
  document.body.style.background = 'transparent';
}
const api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
/* `&ads=1` plays a device with rewarded ads and a server offering every reward (the watch-to-earn presses, owner 2026-12-19); `&ads=wait` in the gap after one, `&ads=spent` with the day's used up. */
if (params.has('ads')) {
  nativeAds.available = () => true;
  const at = params.get('ads');
  const shut: Partial<AdStatus['placements'][number]> = at === 'wait' ? { available: false, reason: 'MIN_GAP', retryAt: new Date(Date.now() + 28_000).toISOString() }
    : at === 'spent' ? { available: false, reason: 'PLACEMENT_DAILY_CAP', remainingToday: 0, retryAt: new Date(Date.now() + 5 * 3_600_000).toISOString() } : {};
  const place = (id: string, remainingToday: number) => ({ id, available: true, reason: null, retryAt: null, remainingToday, lastWatchedAt: null, ...shut });
  api.ads = () => Promise.resolve({
    enabled: true, adUnitId: 'ca-app-pub-3940256099942544/5224354917', limits: { perHour: 3, perDay: 10, minGapSeconds: 30 },
    account: { available: true, reason: null, retryAt: null, hourLeft: 3, dayLeft: 10, lastWatchedAt: null },
    placements: [place('v2.shop_gems', 3), place('v2.queue_speedup', 5), place('v2.collector_boost', 2), place('v2.comeback_bonus', 5), place('v2.victory_chest', 1)],
  });
  api.v2RaidComeback = () => Promise.resolve({ bonus: { ALLOY: 18_675, CRYSTAL: 12_930, DEUTERIUM: 22 }, netLoss: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, comeback: false });
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={client}>
          <ApiProvider api={api}>
            <ToastProvider>
              <AdWatchProvider>
                {card === null
                  ? <Gallery view={params.get('view')} />
                  : <PlanetCardRender index={card} size={Number(params.get('size') ?? '350')} />}
              </AdWatchProvider>
            </ToastProvider>
          </ApiProvider>
        </QueryClientProvider>
      </I18nextProvider>
    </StrictMode>,
  );
}
