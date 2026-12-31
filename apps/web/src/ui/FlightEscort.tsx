import { useTranslation } from 'react-i18next';
import type { CommanderHull } from '@astera/rules/base2d';
import { admiralBonuses, type AdmiralSnapshot, type ShipClass } from '@astera/rules/arena';
import { arenaCopy } from '../arena/copy.js';
import { SHIP_TONE } from '../arena/shipTone.js';
import { ABILITY_ART, COMMANDER_PORTRAIT } from '../v2base/commanderRunway.js';
import { useBaseGame } from '../v2base/baseGame.js';

const V2_HULL_KEY: Readonly<Record<ShipClass, CommanderHull>> = {
  akinci: 'AKINCI',
  muhafiz: 'HISAR',
  kilavuz: 'KILAVUZ',
};

/** The ship that flies with the fleet and its level at departure, the same for its owner and an identified observer. */
export function FlightEscort({ admiral }: { admiral: AdmiralSnapshot }) {
  return useBaseGame() === null ? <ArenaEscort admiral={admiral} /> : <CommanderAboard hull={V2_HULL_KEY[admiral.ship]} level={admiral.level} />;
}

/** The launch sheet's own card of it (`CommanderGoes`), smaller and with nothing to choose. */
function CommanderAboard({ hull, level }: { hull: CommanderHull; level: number }) {
  const { t } = useTranslation();
  return (
    <div data-flight-escort className="gk-cgoes gk-cgoes--aboard" data-on>
      <span className="gk-cgoes__berth"><img src={COMMANDER_PORTRAIT[hull]} alt="" draggable={false} /></span>
      <div className="gk-cgoes__words">
        <span className="gk-label">{t('launch.escortLabel')}</span>
        <p className="gk-cgoes__name"><b className="gk-display gk-outlined">{t(`base2.commander.hulls.${hull}.name`)}</b><span className="gk-num">{t('base2.commander.level', { level })}</span></p>
        <p className="gk-cgoes__ability"><img src={ABILITY_ART[hull]} alt="" draggable={false} /><span>{t(`base2.commander.hulls.${hull}.ability.name`)}</span></p>
      </div>
    </div>
  );
}

function ArenaEscort({ admiral }: { admiral: AdmiralSnapshot }) {
  const { t } = useTranslation();
  const c = arenaCopy();
  const bonus = admiralBonuses(admiral.ship, admiral.level);
  const pct = (factor: number) => Math.round(Math.abs(factor - 1) * 100);
  const gives = admiral.ship === 'akinci'
    ? t('launch.escortBonusAkinci', { pct: pct(bonus.damage) })
    : admiral.ship === 'muhafiz'
      ? t('launch.escortBonusMuhafiz', { pct: pct(bonus.hull) })
      : t('launch.escortBonusKilavuz', { time: pct(bonus.time), fuel: pct(bonus.fuel) });
  return <div data-flight-escort className="mt-3 grid gap-1 border-l-2 bg-v2-panel/60 px-3 py-2" style={{ borderColor: SHIP_TONE[admiral.ship] }}>
    <span className="text-micro uppercase tracking-label text-v2-ink-3">{t('launch.escortLabel')}</span>
    <span className="flex items-baseline gap-2 text-caption text-v2-ink">
      <span className="font-semibold">{c.classes[admiral.ship].name}</span>
      <span className="font-v2-mono text-micro text-v2-ink-3">{c.level(admiral.level)}</span>
    </span>
    <span className="font-v2-mono text-caption tabular-nums" style={{ color: SHIP_TONE[admiral.ship] }}>{gives}</span>
  </div>;
}
