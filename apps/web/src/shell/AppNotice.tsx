import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, GameButton } from '../game-ui/index.js';
import { appNoticeAccepted, recordAppNotice } from '../lib/appNotice.js';
import { haptic } from '../lib/haptics.js';
import { publisherUrl } from '../lib/publisherPages.js';
import { playSound } from '../lib/sound.js';
import { nativeAds } from '../platform/ads.js';
import { nativeMeta } from '../platform/meta.js';

/** What the notice needs from the platform; tests hand in their own. */
export interface AppNoticeDeps {
  available: () => boolean;
  consent: () => Promise<{ canRequestAds: boolean }>;
  start: (canRequestAds: boolean) => Promise<void>;
}

const NATIVE: AppNoticeDeps = {
  available: () => nativeMeta.available(),
  consent: () => nativeAds.consent(),
  start: (canRequestAds) => nativeMeta.start(canRequestAds),
};

/** Google's consent check (its form only where the law needs one), then Meta with that answer. */
const startAttribution = async (deps: AppNoticeDeps): Promise<void> => {
  const answer = await deps.consent().catch(() => ({ canRequestAds: false }));
  await deps.start(answer.canRequestAds);
};

/**
 * THE ANDROID APP'S IMPORTANT NOTICE (owner 2026-12-18, K-7 revised; Clash of Clans' notice).
 *
 * Meta Ads learns which installs its campaigns brought from the app's first launch event, and
 * that event only carries the Advertising ID if the SDK starts with it. So the first launch
 * opens on one window — the terms, the privacy policy and one Agree — and Agree is what starts
 * the Meta SDK. It says plainly that the ad ID is used and where it is turned off (Settings),
 * because the notice is the informed part; Google's consent form still asks on top of it in
 * the EEA and the UK. Later launches start the SDK at once; a new `APP_NOTICE_VERSION` asks again.
 *
 * One tap and nothing else (DF-04): no decline path, because the game cannot run without its
 * terms; the ad ID itself is one switch in Settings for anyone who wants it off.
 */
export function AppNotice({ deps = NATIVE }: { deps?: AppNoticeDeps }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(() => deps.available() && !appNoticeAccepted());
  const started = useRef(false);

  useEffect(() => {
    if (open || started.current || !deps.available()) return;
    started.current = true;
    void startAttribution(deps);
  }, [open, deps]);

  if (!open) return null;

  const agree = (): void => {
    recordAppNotice();
    playSound('confirm');
    haptic('commit');
    setOpen(false);
  };
  const link = (page: 'terms' | 'privacy', label: string) => (
    <a className="gk-linkchip" href={publisherUrl(page, i18n.resolvedLanguage)} target="_blank" rel="noopener noreferrer">{label}</a>
  );

  return (
    <Dialog
      ribbon={t('ads.notice.title')}
      actions={<GameButton wide tone="action" onPress={agree}>{t('ads.notice.agree')}</GameButton>}
    >
      <p className="text-caption leading-relaxed text-v2-ink">{t('ads.notice.body')}</p>
      <p className="mt-1.5 text-micro leading-relaxed text-v2-ink-2">{t('ads.notice.adId')}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {link('terms', t('ads.notice.terms'))}
        {link('privacy', t('ads.notice.privacy'))}
      </div>
    </Dialog>
  );
}
