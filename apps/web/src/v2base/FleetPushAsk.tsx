import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ORBIT_MS } from '@astera/rules/base2d';
import { useApi } from '../api/context.js';
import { Dialog, GameButton } from '../game-ui/index.js';
import { usePhonePermission } from '../platform/localNotifications.js';
import { connectPush, pushAvailable } from '../platform/push.js';

const STORE = 'astera:fleet-push-asked';
const wasAsked = (): boolean => { try { return localStorage.getItem(STORE) !== null; } catch { return false; } };

/**
 * THE FIRST FLEET ASKS TO BE HEARD (owner 2026-12-21). v2 never asked for the phone's permission, so "your fleet is ready"
 * reached nobody. Right after a fleet leaves the reason is plain: it waits `ORBIT_MS` over the target and then flies home.
 * Once per phone, and only where the phone has not answered yet; later the Notification Center holds the switch.
 */
export function FleetPushAsk({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const api = useApi();
  const { display } = usePhonePermission();
  const [asked] = useState(wasAsked);
  const [busy, setBusy] = useState(false);
  const due = !asked && pushAvailable() && display === 'prompt';
  useEffect(() => {
    if (!due) return;
    try { localStorage.setItem(STORE, '1'); } catch { /* This visit still remembers. */ }
  }, [due]);
  if (!due) return null;
  const allow = (): void => {
    if (busy) return;
    setBusy(true);
    void connectPush(api, { ask: true, locale: i18n.resolvedLanguage ?? 'en', channelName: t('notificationCenter.pushChannel') }).finally(onClose);
  };
  return createPortal(
    <Dialog ribbon={t('base2.launch.ask.title')} onBack={onClose} actions={<>
      <GameButton tone="action" glyph="bell" wide pending={busy} onPress={allow}>{t('base2.launch.ask.yes')}</GameButton>
      <GameButton tone="ghost" wide onPress={onClose}>{t('base2.launch.ask.no')}</GameButton>
    </>}>
      <div className="grid gap-2 text-center">
        <p className="m-0">{t('base2.launch.ask.body', { minutes: ORBIT_MS / 60_000 })}</p>
        <p className="gk-sub m-0">{t('base2.launch.ask.also')}</p>
      </div>
    </Dialog>,
    document.body,
  );
}
