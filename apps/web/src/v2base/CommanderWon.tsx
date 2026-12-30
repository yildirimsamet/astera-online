import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { CommanderHull } from '@astera/rules/base2d';
import { Dialog, GameButton, UnitStage } from '../game-ui/index.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { CommanderFigure } from './CommanderFigure.js';
import { ABILITY_ART, COMMANDER_PORTRAIT } from './commanderRunway.js';

/*
  VFX brief (the Commander Ship is chosen, owner 2026-12-30):
  - What happens: the ship comes in from the dark behind the bay, turns its nose to the player, flares and sets its weight
    down on the pad. Its landing jets throw the pad's dust out to both sides.
  - From the library: the ship's own model on the sheet's stage (`stage-back.webp`, `plinth.webp`), dust `sck-smoke-8x8`
    as the clan's new level uses it (`.gk-rankup__dust`).
  - Why it tells this event: the ship picked from a list is now here, heavy and the player's own; the dust is its jets'.
*/
/** Should the model be slow to load, the words do not wait for it. */
const LATEST_MS = 2000;
const TELL_MS = 260;

/** THE CHOICE IS MADE: a permanent one, so it gets its moment (UI-07, UI-08). A press on the stage skips to its end. */
export function CommanderWon({ hull, onDone }: { hull: CommanderHull; onDone: () => void }) {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<'coming' | 'down' | 'told'>('coming');
  const land = useCallback(() => { setPhase((p) => (p === 'coming' ? 'down' : p)); }, []);
  useEffect(() => {
    if (phase === 'told') return undefined;
    const next = window.setTimeout(() => { setPhase(phase === 'coming' ? 'down' : 'told'); }, phase === 'coming' ? LATEST_MS : TELL_MS);
    return () => { window.clearTimeout(next); };
  }, [phase]);
  useEffect(() => {
    if (phase === 'coming') playSound('rocketBurn', { seconds: 1 });
    if (phase === 'down') { playSound('landHeavy'); haptic('thunk'); }
    if (phase === 'told') playSound('rankup');
  }, [phase]);

  return createPortal(
    <Dialog ribbon={t('base2.commander.won.title')} tone="good" onBack={onDone}
      actions={<GameButton tone="action" heavy wide glyph="home" onPress={onDone}>{t('base2.commander.won.home')}</GameButton>}>
      <div className="gk-cwon" data-phase={phase} onClick={() => { setPhase('told'); }}>
        <UnitStage art={COMMANDER_PORTRAIT[hull]} label={t(`base2.commander.hulls.${hull}.name`)} figure={<CommanderFigure hull={hull} arriving={phase !== 'told'} onLanded={land} />} />
        {phase !== 'coming' && <><span className="gk-rankup__dust" /><span className="gk-rankup__dust" data-side="right" /></>}
      </div>
      <div className="gk-rankup__told gk-cwon__told" data-told={phase === 'told' || undefined}>
        <p className="gk-cwon__name gk-display gk-outlined">{t(`base2.commander.hulls.${hull}.name`)}</p>
        <div className="gk-cship__ability">
          <img src={ABILITY_ART[hull]} alt="" draggable={false} />
          <div>
            <p className="gk-cship__name"><b>{t(`base2.commander.hulls.${hull}.ability.name`)}</b></p>
            <p className="gk-sub m-0">{t(`base2.commander.hulls.${hull}.ability.text`)}</p>
          </div>
        </div>
      </div>
    </Dialog>,
    document.body,
  );
}
