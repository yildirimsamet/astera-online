import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { applyCommand, commandCenterLevel, settleDoc, starterBase, type BaseCommand, type StoredResource } from '@astera/rules/base2d';
import type { CountryCode } from '@astera/rules';
import type { V2SandboxStep } from '../api/client.js';
import type { CommunityPolicyConsent } from '../api/communityPolicySchemas.js';
import type { BaseViewWire } from '../api/v2Schemas.js';
import { GameButton } from '../game-ui/index.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { Dock } from '../v2/hud/Dock.js';
import { TopBar } from '../v2/hud/TopBar.js';
import type { ShopTab } from './shopModel.js';
import type { ArmyTab } from './ArmySheet.js';
import { baseStock, hudOf } from './hudModel.js';
import { V2Shell, type SandboxBridge } from './V2Shell.js';
import { V2AuthGateModal, type SandboxAuthMode } from './V2AuthGateModal.js';
import { nudgeV2Coach } from './V2TutorialCoach.js';
import { markResumePractice, writeFlags } from './tutorial.js';
import './v2base.css';

const MAX_RECORDED_COMMANDS = 40;
const MAX_ELAPSED_MS = 15 * 60 * 1000;

/**
 * PRE-REGISTER PLAYABLE 3D SANDBOX BASE (owner 2026-12-20).
 *
 * Uses the exact same framed `TopBar` and `Dock` (`gk-skin`) as the live game so the first
 * frame is visually indistinguishable from an active commander's base. Every building placed,
 * resource collected, and ship trained runs locally through `@astera/rules/base2d` and is
 * recorded as `V2SandboxStep[]` for server-authoritative replay on registration.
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
  const rootRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    writeFlags({});
  }, []);

  // Measure real TopBar and Dock heights into --v2-top-h / --v2-dock-h just like GameShell.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const sync = () => {
      const th = topRef.current?.getBoundingClientRect().height ?? 56;
      const dh = dockRef.current?.getBoundingClientRect().height ?? 64;
      root.style.setProperty('--v2-top-h', `${String(Math.round(th))}px`);
      root.style.setProperty('--v2-dock-h', `${String(Math.round(dh))}px`);
    };
    sync();
    const ro = new ResizeObserver(sync);
    if (topRef.current) ro.observe(topRef.current);
    if (dockRef.current) ro.observe(dockRef.current);
    return () => { ro.disconnect(); };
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

  const hud = useMemo(() => hudOf(view, Math.max(tick, view.doc.econ.settledAt)), [view, tick]);
  const stock = useMemo(() => baseStock(hud), [hud]);

  const rejectLockedNav = () => {
    playSound('refuse');
    haptic('warn');
    nudgeV2Coach('refuse');
  };

  return (
    <div
      ref={rootRef}
      className="v2-sandbox-root v2-shell"
      data-testid="v2-sandbox-door"
      data-tutorial-locked="true"
    >
      <div ref={topRef} className="v2-sandbox-top-wrap gk-skin">
        <TopBar
          stock={stock}
          gems={hud.gems}
          commander={{ initials: 'KM', name: 'Astera' }}
          onResource={() => undefined}
          onCommander={() => { setAuthMode('login'); }}
          rightSlot={(
            <div className="v2-sandbox-signin shrink-0 pl-0.5" data-testid="v2-sandbox-signin-btn">
              <GameButton tone="steel" size="sm" onPress={() => { setAuthMode('login'); }}>
                {t('landing.form.submitLogin')}
              </GameButton>
            </div>
          )}
        />
      </div>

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
        <div ref={dockRef} className="v2-sandbox-dock-wrap">
          <Dock
            active="base"
            onBase
            badges={{ base: false, raided: 0, signals: 0, fleet: { airborne: 0, progress: null }, intel: 0, clan: 0 }}
            onSelect={rejectLockedNav}
          />
        </div>
      )}

      {authMode !== null && (
        <V2AuthGateModal
          mode={authMode}
          onMode={setAuthMode}
          onClose={() => { setAuthMode(null); }}
          onClaim={async (username, password, country, policy) => {
            markResumePractice();
            writeFlags({ introDone: true, collected: true });
            await onClaim(username, password, country, policy, commandsRef.current);
          }}
          onLogin={onLogin}
        />
      )}
    </div>
  );
}
