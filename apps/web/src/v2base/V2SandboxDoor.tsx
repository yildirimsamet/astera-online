import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { applyCommand, commandCenterLevel, settleDoc, starterBase, type BaseCommand, type StoredResource } from '@astera/rules/base2d';
import type { CountryCode } from '@astera/rules';
import type { V2SandboxStep } from '../api/client.js';
import type { CommunityPolicyConsent } from '../api/communityPolicySchemas.js';
import type { BaseViewWire } from '../api/v2Schemas.js';
import { DOCK_ART, artIconSrc } from '../game-ui/index.js';
import { compact } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { RESOURCE_ART, V2_ART } from '../ui/assets.js';
import type { ShopTab } from './shopModel.js';
import type { ArmyTab } from './ArmySheet.js';
import { V2Shell, type SandboxBridge } from './V2Shell.js';
import { V2AuthGateModal, type SandboxAuthMode } from './V2AuthGateModal.js';
import { nudgeV2Coach } from './V2TutorialCoach.js';
import { markResumePractice, writeFlags } from './tutorial.js';
import './v2base.css';

const MAX_RECORDED_COMMANDS = 30;
const MAX_ELAPSED_MS = 10 * 60 * 1000;

/**
 * PRE-REGISTER PLAYABLE 3D SANDBOX BASE (owner 2026-12-20).
 *
 * A fresh visitor opens straight onto their live 3D base with the Commander NPC (no login wall
 * upfront). Every building placed, gem instant-finish, and Swarm trained runs locally through
 * `@astera/rules/base2d` and is recorded as a replayable `V2SandboxStep[]` sequence. When the
 * commander taps Attack for the test battle, the mandatory Register / Sign-In modal opens:
 *  - New account: `/api/onboarding/claim` replays every command server-authoritatively onto their
 *    real galaxy planet (exact coordinates & fleet preserved) and resumes straight into the raid.
 *  - Existing account: signs into their existing commander and discards the sandbox.
 */
export function V2SandboxDoor({
  onClaim,
  onLogin,
}: {
  onClaim: (
    username: string,
    password: string,
    countryCode: CountryCode | undefined,
    policy: CommunityPolicyConsent | undefined,
    v2Commands: readonly V2SandboxStep[],
  ) => Promise<void>;
  onLogin: (username: string, password: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const startedAtRef = useRef<number>(Date.now());
  const commandsRef = useRef<V2SandboxStep[]>([]);
  const [view, setView] = useState<BaseViewWire>(() => {
    const start = startedAtRef.current;
    return {
      km: 1,
      trophies: 0,
      shieldUntil: null,
      guardUntil: null,
      empUntil: null,
      planetId: 'sandbox',
      version: 1,
      serverNow: start,
      doc: starterBase(start),
    };
  });
  const viewRef = useRef(view);
  viewRef.current = view;

  // Fresh guest sandbox always starts cleanly at INTRO.
  useEffect(() => {
    writeFlags({});
  }, []);

  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => { setTick(Date.now()); }, 1000);
    return () => { window.clearInterval(timer); };
  }, []);

  const [story, setStory] = useState<StoredResource | null>(null);
  const [shopShelf, setShopShelf] = useState<ShopTab | null>(null);
  const [armyAsk, setArmyAsk] = useState<ArmyTab | null>(null);
  const [handsOn, setHandsOn] = useState(false);
  const [authMode, setAuthMode] = useState<SandboxAuthMode | null>(null);

  const send = useCallback((cmd: BaseCommand, onRefused: (r: { code: string; params?: Record<string, string | number> }) => void): boolean => {
    const now = Date.now();
    const cur = viewRef.current;
    const settled = settleDoc(cur.doc, Math.max(now, cur.doc.econ.settledAt));
    const res = applyCommand(settled, cmd, now);
    if (!res.ok) {
      onRefused(res.params === undefined ? { code: res.code } : { code: res.code, params: res.params });
      return false;
    }
    const nextView: BaseViewWire = {
      ...cur,
      km: Math.max(1, commandCenterLevel(res.doc.econ)),
      version: cur.version + 1,
      serverNow: now,
      doc: res.doc,
    };
    viewRef.current = nextView;
    setView(nextView);
    if (commandsRef.current.length < MAX_RECORDED_COMMANDS) {
      const elapsedMs = Math.min(MAX_ELAPSED_MS, Math.max(0, Math.trunc(now - startedAtRef.current)));
      commandsRef.current.push({ elapsedMs, cmd });
    }
    return true;
  }, []);

  const sandbox = useMemo<SandboxBridge>(() => ({
    view,
    send,
    authOpen: authMode !== null,
    onRequestAuth: () => { setAuthMode('register'); },
  }), [view, send, authMode]);

  const settled = useMemo(
    () => settleDoc(view.doc, Math.max(tick, view.doc.econ.settledAt)),
    [view.doc, tick],
  );

  const rejectLockedNav = () => {
    playSound('refuse');
    haptic('warn');
    nudgeV2Coach('refuse');
  };

  return (
    <div className="v2-sandbox-root" data-testid="v2-sandbox-door">
      <header className="v2-sandbox-top" aria-label="Resources">
        <div className="v2-sandbox-res">
          <span className="v2-sandbox-pill" data-pill="alloy">
            <img src={RESOURCE_ART.alloy} alt="" draggable={false} />
            {compact(Math.floor(settled.econ.resources.ALLOY))}
          </span>
          <span className="v2-sandbox-pill" data-pill="crystal">
            <img src={RESOURCE_ART.crystal} alt="" draggable={false} />
            {compact(Math.floor(settled.econ.resources.CRYSTAL))}
          </span>
          <span className="v2-sandbox-pill" data-pill="gem">
            <img src={V2_ART.gem} alt="" draggable={false} />
            {compact(settled.econ.gems)}
          </span>
        </div>
        <button
          type="button"
          className="v2-sandbox-signin"
          data-testid="v2-sandbox-signin-btn"
          onClick={() => { setAuthMode('login'); }}
        >
          {t('landing.form.submitLogin')}
        </button>
      </header>

      <V2Shell
        shown
        story={story}
        onStory={setStory}
        shopShelf={shopShelf}
        onShopShelf={setShopShelf}
        armyAsk={armyAsk}
        onArmyAsk={setArmyAsk}
        onHands={setHandsOn}
        sandbox={sandbox}
      />

      {!handsOn && (
        <nav className="v2-sandbox-dock" data-dock="" aria-label={t('dock.label')}>
          <button type="button" className="v2-sandbox-dock__tab" data-active="true" aria-current="page">
            <img src={artIconSrc(DOCK_ART.base)} alt="" draggable={false} />
            <span>{t('dock.base')}</span>
          </button>
          <button type="button" className="v2-sandbox-dock__tab" aria-disabled="true" data-testid="v2-sandbox-galaxy-locked" onClick={rejectLockedNav}>
            <img src={artIconSrc(DOCK_ART.galaxy)} alt="" draggable={false} />
            <span>{t('dock.galaxy')}</span>
          </button>
          <button type="button" className="v2-sandbox-dock__tab" aria-disabled="true" onClick={rejectLockedNav}>
            <img src={artIconSrc(DOCK_ART.fleet)} alt="" draggable={false} />
            <span>{t('dock.fleet')}</span>
          </button>
          <button type="button" className="v2-sandbox-dock__tab" aria-disabled="true" onClick={rejectLockedNav}>
            <img src={artIconSrc(DOCK_ART.clan)} alt="" draggable={false} />
            <span>{t('dock.clan')}</span>
          </button>
        </nav>
      )}

      {authMode !== null && (
        <V2AuthGateModal
          mode={authMode}
          onMode={setAuthMode}
          onClose={() => { setAuthMode(null); }}
          onClaim={async (username, password, country, policy) => {
            markResumePractice();
            writeFlags({ introDone: true });
            await onClaim(username, password, country, policy, commandsRef.current);
          }}
          onLogin={onLogin}
        />
      )}
    </div>
  );
}
