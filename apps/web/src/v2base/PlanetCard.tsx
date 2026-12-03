import { useTranslation } from 'react-i18next';
import { probeCost } from '@astera/rules/base2d';
import type { GalaxyWorld, ProbeView } from '../api/v2Schemas.js';
import { CostLine, GameButton, WorldCard, type WorldFact } from '../game-ui/index.js';
import { compact, full } from '../lib/format.js';
import { countdown, duration } from '../lib/time.js';
import { RESOURCE_ART, V2_ART } from '../ui/assets.js';
import { Flag } from '../v2/identity/Flag.js';
import { itemArt } from './art.js';
import { itemKey } from './names.js';

/**
 * A TAPPED PLANET (owner 2026-12-03, item 5): the way into one's own base; on another's, what a probe saw of it and
 * the two things that can be sent there. A probe's report is what it saw when it arrived; its age is beside it.
 */
interface Props {
  world: GalaxyWorld;
  own: boolean;
  probe: ProbeView | null;
  now: number;
  myKm: number;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  onEnter: () => void;
  onAttack: () => void;
  onProbe: () => void;
  onClose: () => void;
}
const LOOT = [['ALLOY', 'alloy'], ['CRYSTAL', 'crystal'], ['DEUTERIUM', 'deuterium']] as const;
const NAMES = { ALLOY: 'statusBar.alloyLabel', CRYSTAL: 'statusBar.crystalLabel', DEUTERIUM: 'statusBar.deuteriumLabel' } as const;

export function PlanetCard({ world, own, probe, now, myKm, held, onEnter, onAttack, onProbe, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const facts: WorldFact[] = [{ art: V2_ART.trophy, label: t('base2.trophies', { value: full(world.trophies) }), value: full(world.trophies) }];
  if (!own) {
    const time = duration(world.flightSec / 60);
    facts.push({ glyph: 'clock', label: t('base2.galaxy.flight', { time }), value: time });
  }
  if (world.block === 'SHIELD' || world.block === 'BESIEGED') {
    facts.push({ glyph: world.block === 'SHIELD' ? 'shield' : 'siren', label: t(`base2.galaxy.block.${world.block}`), value: t(`base2.galaxy.block.${world.block}`) });
  }
  const flying = probe?.flying === true && Date.parse(probe.arrivesAt) > now;
  const report = probe?.report ?? null;
  const loot = report ? LOOT.filter(([r]) => report.loot[r] > 0) : [];
  return (
    <WorldCard tone={own ? 'self' : 'hostile'} art={itemArt('COMMAND_CENTER', world.km)} title={world.name} sub={t('base2.galaxy.level', { km: world.km })}
      mark={world.country && <Flag code={world.country} language={i18n.language} size="small" />} facts={facts} onDismiss={onClose} dismissLabel={t('base2.galaxy.close')}
      actions={own ? <GameButton tone="self" heavy glyph="home" onPress={onEnter}>{t('base2.galaxy.enter')}</GameButton> : (
        <>
          <GameButton tone="steel" glyph="eye" disabledReason={flying ? countdown(Date.parse(probe.arrivesAt) - now) : null}
            cost={<CostLine cost={{ alloy: probeCost(myKm), crystal: 0 }} held={held} />} onPress={onProbe}>{t('base2.galaxy.probe')}</GameButton>
          <GameButton tone="danger" heavy glyph="attack" disabledReason={world.block === null || world.block === 'SELF' ? null : t(`base2.galaxy.block.${world.block}`)} onPress={onAttack}>{t('base2.raid.open')}</GameButton>
        </>
      )}>
      {own ? undefined : !report ? <p>{t(flying ? 'base2.galaxy.report.flying' : 'base2.galaxy.report.none')}</p> : (
        <>
          <div className="gk-seen">
            {loot.length === 0 && <span>{t('base2.galaxy.report.noLoot')}</span>}
            {loot.map(([r, art]) => (
              <span key={r} className="gk-seen__thing" role="img" aria-label={`${t(NAMES[r])} ${full(report.loot[r])}`}>
                <img src={RESOURCE_ART[art]} alt="" draggable={false} /><span className="gk-num">{compact(report.loot[r])}</span>
              </span>
            ))}
            <span className="gk-seen__when">{flying ? t('base2.galaxy.report.flying') : t('base2.log.ago', { time: countdown(Math.max(0, now - Date.parse(report.at))) })}</span>
          </div>
          <div className="gk-seen">
            {report.guns.length === 0 && <span>{t('base2.galaxy.report.noGuns')}</span>}
            {report.guns.map((g) => (
              <span key={g.type} className="gk-seen__thing gk-seen__thing--gun" role="img"
                aria-label={t('base2.galaxy.report.gun', { name: t(`base2.items.${itemKey(g.type)}`), level: g.level, count: g.count })}>
                <img src={itemArt(g.type, g.level)} alt="" draggable={false} /><span className="gk-num">×{g.count}</span>
              </span>
            ))}
          </div>
        </>
      )}
    </WorldCard>
  );
}
