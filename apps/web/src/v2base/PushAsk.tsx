import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ORBIT_MS } from '@astera/rules/base2d';
import { useApi } from '../api/context.js';
import { useWelcome } from '../api/queries.js';
import { Dialog, GameButton } from '../game-ui/index.js';
import { serverNow } from '../lib/clock.js';
import { observe } from '../lib/playerAnalytics/runtime.js';
import { askDue, markAsked, newVisit, VISIT_GAP_MS, type AskMoment } from '../lib/pushAsk.js';
import { isAppActive, watchAppActivity } from '../platform/activity.js';
import { usePhonePermission } from '../platform/localNotifications.js';
import { connectPush, pushAvailable } from '../platform/push.js';

const HOUR_MS = 3_600_000;

/**
 * THE GAME ASKS BEFORE THE PHONE DOES (owner 2026-12-24, `lib/pushAsk.ts`). The officer of the lessons names what the player
 * would miss at this very moment. Only a yes opens Android's own question, which it shows twice at most; "Not now" costs
 * nothing. Shown only where the phone has not answered yet; later the Notification Center holds the switch.
 */
export function PushAsk({ moment, onClose }: { moment: AskMoment | null; onClose?: () => void }) {
  const { t, i18n } = useTranslation();
  const api = useApi();
  const { display } = usePhonePermission();
  /** The moment being asked: it stays while the dialog is open, whatever passes behind it. */
  const [asking, setAsking] = useState<AskMoment | null>(null);
  const [busy, setBusy] = useState(false);
  const [, setVisit] = useState(0);
  useEffect(() => {
    let leftAt: number | null = null;
    return watchAppActivity(() => {
      if (!isAppActive()) { leftAt ??= Date.now(); return; }
      if (leftAt !== null && Date.now() - leftAt >= VISIT_GAP_MS) { newVisit(); setVisit((n) => n + 1); }
      leftAt = null;
    });
  }, []);
  const due = asking === null && moment !== null && pushAvailable() && display === 'prompt' && askDue(moment);
  useEffect(() => {
    if (!due) return;
    markAsked(moment);
    setAsking(moment);
  }, [due, moment]);
  const gift = useWelcome(asking === 'welcome').data?.welcome;
  if (asking === null) return null;

  const close = (): void => { setAsking(null); setBusy(false); onClose?.(); };
  const allow = (): void => {
    if (busy) return;
    setBusy(true);
    void connectPush(api, { ask: true, locale: i18n.resolvedLanguage ?? 'en', channelName: t('notificationCenter.pushChannel'), moment: asking }).finally(close);
  };
  const refuse = (): void => {
    observe('alert_permission', { code: 'dismissed', variant: 'push', subject: asking }, 'live');
    close();
  };
  const hours = gift?.box != null && gift.readyAt ? Math.ceil((gift.readyAt.getTime() - serverNow()) / HOUR_MS) : 0;
  return createPortal(
    <Dialog ribbon={t(`base2.ask.${asking}.title`)} onBack={refuse} actions={<>
      <GameButton tone="action" glyph="bell" wide pending={busy} onPress={allow}>{t('base2.ask.yes')}</GameButton>
      <GameButton tone="ghost" wide onPress={refuse}>{t('base2.ask.no')}</GameButton>
    </>}>
      <div className="v2-ask" data-push-ask={asking}>
        <span className="v2-ask__officer" aria-hidden="true"><img src="/assets/images/general/tutorial-npc.png" alt="" draggable={false} /></span>
        <p className="m-0">
          {asking === 'welcome' && <>{t('base2.ask.lead')} </>}
          {asking === 'welcome' && hours > 1 && <>{t('base2.ask.gift', { hours })} </>}
          {t(`base2.ask.${asking}.body`, { minutes: ORBIT_MS / 60_000 })}
        </p>
      </div>
      <p className="gk-sub m-0 mt-2 text-center">{t('base2.ask.quiet')}</p>
    </Dialog>,
    document.body,
  );
}
