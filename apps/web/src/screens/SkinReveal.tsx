import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { type PlanetSkinId } from '@astera/rules';
import { useEquipCosmetic, useEquipSkin, useSkins } from '../api/queries.js';
import { Dialog, GameButton, Glyph, POD_ART } from '../game-ui/index.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { describe, useToast } from '../ui/Toast.js';
import { useBaseGame } from '../v2base/baseGame.js';
import { SkinStage } from './SkinStage.js';
import { WELCOME_SKINS, type WelcomeSkinId } from './welcomeSkins.js';
import './skinReveal.css';

/*
  VFX brief (owner 2026-12-23):
  - What happens: the seal of the commander's capsule breaks, the lid is thrown open, and the part it carried comes up out
    of it onto the bay's pad.
  - From the library: `pod-closed/open.webp`, sparks `vfx/library/impact-spark-3x3.webp`, the kit's `plinth.webp` and `stage-back.webp`.
  - Why it tells this event: the sparks come off the lid's metal, and the light that is left is the look's own flame or belt.
*/
/** The hold on the box was the wind-up, so the lid goes soon; then the look comes up. */
const OPEN_MS = 420;
const SHOW_MS = 900;
const SPARKS = Array.from({ length: 12 }, (_, i) => ({ '--a': `${String(-78 + i * 14.2)}deg`, '--far': `${String(64 + ((i * 37) % 52))}px`, animationDelay: `${String((i % 4) * 22)}ms` }) as CSSProperties);

type Phase = 'shut' | 'open' | 'shown';

/**
 * A LOOK IS WON (UI-07 build-up, release, what changed; UI-08 a rare thing gets its own moment). The box has already been
 * paid by the server when this opens. It says whether the look is on (the server puts it on when nothing else is worn), and
 * offers to when it is not.
 */
export function SkinReveal({ id, children, onClose }: {
  id: WelcomeSkinId;
  /** What came beside it. */
  children: ReactNode;
  /** `from`: where it stood, for what flies home from there. */
  onClose: (from: DOMRect | undefined) => void;
}) {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>('shut');
  const stage = useRef<HTMLDivElement>(null);
  const skins = useSkins();
  const equip = useEquipCosmetic();
  const equipPlanet = useEquipSkin();
  const say = useToast();
  const game = useBaseGame();
  const skin = WELCOME_SKINS[id];
  const world = skins.data?.planets?.[0]?.id;
  const worn = skin.category === 'PLANET'
    ? skins.data?.planets?.[0]?.skinId === id
    : skin.category === 'FLAG'
      ? skins.data?.clanFlagId === id
      : skins.data?.equipment?.[skin.category] === id;
  const known = worn || (skins.data !== undefined && !skins.isFetching);
  const canEquipFlag = skin.category !== 'FLAG' || skins.data?.canEquipFlag === true;
  const visit = worn && (skin.category === 'RING' || skin.category === 'PLANET') && world !== undefined && !game?.tutorialLocked ? game?.showWorld : undefined;

  useEffect(() => {
    if (phase === 'shown') return undefined;
    const next = window.setTimeout(() => { setPhase(phase === 'shut' ? 'open' : 'shown'); }, phase === 'shut' ? OPEN_MS : SHOW_MS - OPEN_MS);
    return () => { window.clearTimeout(next); };
  }, [phase]);
  useEffect(() => {
    if (phase === 'open') { playSound('unseal'); haptic('commit'); }
    if (phase === 'shown') { playSound('rankup'); haptic('thunk'); }
  }, [phase]);

  const close = () => { onClose(stage.current?.getBoundingClientRect()); };
  const wear = () => {
    if (skin.category === 'PLANET') {
      if (!world) return;
      equipPlanet.mutate({ planetId: world, skinId: id as PlanetSkinId }, {
        onSuccess: () => { playSound('confirm'); haptic('commit'); },
        onError: (error) => { say(describe(error), 'error'); },
      });
      return;
    }
    equip.mutate({ category: skin.category, cosmeticId: id }, {
      onSuccess: () => { playSound('confirm'); haptic('commit'); },
      onError: (error) => { say(describe(error), 'error'); },
    });
  };
  const offer = known && !worn && canEquipFlag && (skin.category !== 'PLANET' || world !== undefined);
  return createPortal(
    <div className="skin-won" data-phase={phase}>
      <Dialog ribbon={t('rewards.welcome.wonTitle')} tone="good" onBack={close} actions={(
        <div className="skin-won__actions">
          {offer && <GameButton tone="action" heavy wide pending={equip.isPending || equipPlanet.isPending} onPress={wear}>{t('skins.equip')}</GameButton>}
          {visit && world !== undefined && <GameButton tone="action" heavy wide glyph="eye" onPress={() => { close(); visit(world); }}>{t('rewards.welcome.seeGalaxy')}</GameButton>}
          <GameButton tone={offer || visit ? 'ghost' : 'action'} heavy={!offer && !visit} wide onPress={close}>{t('rewards.welcome.goOn')}</GameButton>
        </div>
      )}>
        <div ref={stage} className="skin-won__stage" onClick={() => { setPhase('shown'); }}>
          <div className="skin-won__look"><SkinStage id={id} /></div>
          <span className="skin-won__pod" aria-hidden="true">
            <img src={phase === 'shut' ? POD_ART.closed : POD_ART.open} alt="" draggable={false} />
            {phase !== 'shut' && <span className="skin-won__burst" />}
            {phase !== 'shut' && SPARKS.map((style, i) => <span key={i} className="skin-won__spark" style={style} />)}
          </span>
        </div>
        <div className="skin-won__told">
          <p className="skin-won__name gk-display gk-outlined">{t(skin.name)}</p>
          <p className="skin-won__worn" aria-live="polite" {...(worn ? { 'data-on': '' } : {})}>
            {worn && <Glyph id="check" />}<span>{t(worn ? skin.worn : skin.where)}</span>
          </p>
          {children}
        </div>
      </Dialog>
    </div>,
    document.body,
  );
}
