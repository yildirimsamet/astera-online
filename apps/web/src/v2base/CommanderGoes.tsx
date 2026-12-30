import { useTranslation } from 'react-i18next';
import { commanderStatsAt, type CommanderState } from '@astera/rules/base2d';
import { CutPlate, Glyph, Toggle } from '../game-ui/index.js';
import { compact } from '../lib/format.js';
import { ABILITY_ART, COMMANDER_PORTRAIT } from './commanderRunway.js';

/**
 * THE COMMANDER SHIP ON THE LAUNCH SHEET (design audit 2026-12-30). There is one of it and it has no count, so it stands
 * over the ship cards on a card of its own, and what is asked is only whether it comes along. `closed`: why it cannot.
 */
export function CommanderGoes({ commander, goes, closed, onChange }: {
  commander: CommanderState; goes: boolean; closed: 'launchAway' | 'launchAlone' | null; onChange: (goes: boolean) => void;
}) {
  const { t } = useTranslation();
  const hull = `base2.commander.hulls.${commander.hull}` as const;
  const figures = commanderStatsAt(commander.hull, commander.level);
  return (
    <CutPlate {...(goes ? { tone: 'self' as const } : {})}>
      <div data-commander-goes="" className="gk-cgoes" data-on={goes || undefined}>
        <span className="gk-cgoes__berth"><img src={COMMANDER_PORTRAIT[commander.hull]} alt="" draggable={false} /></span>
        <div className="gk-cgoes__words">
          <span className="gk-label">{t('base2.commander.title')}</span>
          <p className="gk-cgoes__name"><b className="gk-display gk-outlined">{t(`${hull}.name`)}</b><span className="gk-num">{t('base2.commander.level', { level: commander.level })}</span></p>
          <p className="gk-cgoes__ability"><img src={ABILITY_ART[commander.hull]} alt="" draggable={false} /><span>{t(`${hull}.ability.name`)}</span></p>
          <p className="gk-cgoes__stats gk-num">
            <span aria-label={`${t('base2.commander.stats.dps')} ${compact(Math.round(figures.dps))}`}><Glyph id="attack" />{compact(Math.round(figures.dps))}<small aria-hidden="true">{t('base2.launch.card.dps')}</small></span>
            <span aria-label={`${t('base2.commander.stats.hp')} ${compact(Math.round(figures.hp))}`}><Glyph id="heart" />{compact(Math.round(figures.hp))}<small aria-hidden="true">{t('base2.launch.card.hp')}</small></span>
          </p>
        </div>
        <Toggle checked={goes} locked={closed !== null} label={t('base2.commander.launchTake')} onChange={onChange}
          sub={closed ? <span className="gk-cship__closed">{t(`base2.commander.${closed}`)}</span> : t(goes ? 'base2.commander.launchFree' : 'base2.commander.launchStays')} />
      </div>
    </CutPlate>
  );
}
