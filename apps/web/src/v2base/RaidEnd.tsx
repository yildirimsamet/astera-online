import type { ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ShipType, StoredResource } from '@astera/rules/base2d';
import { BattleResult, type BattleResultRow } from '../game-ui/index.js';
import { compact, full } from '../lib/format.js';
import { countdown } from '../lib/time.js';
import { RESOURCE_ART, V2_ART } from '../ui/assets.js';
import { tickClock } from './challengeModel.js';
import { useShipArt } from './shipSkin.js';
import type { Deeds, FieldStory } from './fieldStory.js';
import { ShipReport } from './ShipReport.js';
import { lootFit, type Outcome, type fleetReport } from './outcome.js';

const ART = { ALLOY: RESOURCE_ART.alloy, CRYSTAL: RESOURCE_ART.crystal, DEUTERIUM: RESOURCE_ART.deuterium } as const;
const LABEL = { ALLOY: 'statusBar.alloyLabel', CRYSTAL: 'statusBar.crystalLabel', DEUTERIUM: 'statusBar.deuteriumLabel' } as const;

/** The end of a raid (live or practice): the kit's battle result with this raid's stars, loot and trophies. */
export function RaidEnd({ outcome, trophies = true, mock = false, fleet, room, homeMs, full: filled = false, story, deeds, offer, onRefit, onDone }: {
  outcome: Outcome; trophies?: boolean; fleet: ReturnType<typeof fleetReport>;
  /** Nothing was at stake (C3): the ships were a copy, and the way out leads back to where the battle was chosen. */
  mock?: boolean;
  /** The field's report card, from the attacker's side (savaş kalbi §5.3). */
  story?: FieldStory | undefined;
  /** Each ship type's part on the field (owner 2026-12-17): its card opens its report. */
  deeds?: Partial<Record<ShipType, Deeds>> | undefined;
  /** The cargo rocket filled: what it could not hold stayed with the defender (owner 2026-12-04, L10). */
  full?: boolean;
  /** What the commander's stores have room for; what does not fit is lost when the fleet lands (owner 2026-12-04). */
  room?: Readonly<Record<StoredResource, number>> | undefined;
  /** How long until the fleet lands with it. */
  homeMs?: number | undefined;
  /** Over the way home: the comeback bonus ad of a won raid. */
  offer?: ReactNode;
  /** Opens the Shipyard: offered when the raid cost ships (G-22). */
  onRefit?: (() => void) | undefined;
  onDone: () => void;
}) {
  const shipArt = useShipArt();
  const { t } = useTranslation();
  const [open, setOpen] = useState<number | null>(null);
  const fit = room ? lootFit(outcome.loot, room) : {};
  // The type that did the fleet the most harm wears the mark.
  const top = deeds ? fleet.reduce<ShipType | null>((a, f) => ((deeds[f.ship]?.dealt ?? 0) > (a === null ? 0 : deeds[a]?.dealt ?? 0) ? f.ship : a), null) : null;
  const warn = (r: StoredResource) => { const n = fit[r]; return n === undefined ? {} : { warn: n === 0 ? t('base2.live.noRoom') : t('base2.live.fits', { amount: full(n) }) }; };
  const sent = fleet.reduce((n, f) => n + f.used, 0), lost = fleet.reduce((n, f) => n + f.lost, 0);
  const denseRows = outcome.commanderXp !== undefined && outcome.loot.length + (trophies ? 1 : 0) >= 4;
  const formatLoot = (n: number) => `+${denseRows && n >= 1000 ? compact(n) : full(n)}`;
  const rows: BattleResultRow[] = [
    ...outcome.loot.map((l): BattleResultRow => ({ art: ART[l.resource], label: t(LABEL[l.resource]), value: l.amount, format: formatLoot, tone: 'good', ...warn(l.resource) })),
    ...(trophies ? [{ art: V2_ART.trophy, label: t('base2.live.trophyRow'), value: Math.abs(outcome.trophies),
      format: (n: number) => `${outcome.trophies < 0 ? '−' : '+'}${full(n)}`, tone: outcome.trophies < 0 ? 'bad' as const : 'good' as const }] : []),
    ...(outcome.commanderXp !== undefined ? [{
      art: V2_ART.army,
      label: outcome.commanderSurvived && outcome.commanderXp > 0
        ? `${t('base2.commander.xpGained')} (${t('base2.commander.survivedBonus')})`
        : t('base2.commander.xpGained'),
      value: outcome.commanderXp,
      format: (n: number) => `+${full(n)} XP`,
      ...(outcome.commanderXp > 0 ? { tone: 'good' as const } : {}),
    }] : []),
  ];
  return (<>
    <BattleResult tone={outcome.win ? 'win' : 'loss'} title={t(outcome.win ? 'base2.live.victory' : 'base2.live.defeat')}
      stars={outcome.stars} starsLabel={t('base2.live.starsOf', { stars: outcome.stars })}
      detail={t('base2.live.destroyed', { percent: outcome.percent })} rows={rows}
      {...(filled || outcome.quit ? { aside: [filled ? t('base2.live.cargoLeft') : '', outcome.quit ? t(trophies ? 'base2.live.quitRow' : 'base2.live.quitRowNeutral') : ''].filter(Boolean).join(' ') } : {})}
      {...(homeMs === undefined ? {} : { note: t(homeMs > 0 ? 'base2.live.homeIn' : 'base2.live.homeNow', { time: countdown(homeMs) }) })}
      ships={{ title: t('base2.live.fleet'), back: t(mock ? 'base2.mock.left' : 'base2.live.fleetBack', { back: sent - lost, sent }), ...(onRefit && lost > 0 ? { refit: { label: t('base2.live.refit'), onPress: onRefit } } : {}), ...(deeds ? { hint: t('base2.live.report.hint') } : {}),
        list: fleet.map((f, i) => ({ art: shipArt(f.ship), used: f.used, lost: f.lost, label: t('base2.live.shipUsed', { name: t(`base2.ships.${f.ship}`), used: f.used, lost: f.lost }),
          ...(f.ship === top ? { best: true } : {}), ...(deeds ? { onOpen: () => { setOpen(i); } } : {}) })) }}
      {...(story ? { story: { title: t('base2.live.storyTitle'), lines: storyLines(story, 'ATTACK', t) } } : {})}
      offer={offer} action={{ label: t(mock ? 'base2.mock.back' : 'base2.live.home'), onPress: onDone }} />
    {deeds && open !== null && <ShipReport list={fleet} at={open} deeds={deeds} art={shipArt} onAt={setOpen} onClose={() => { setOpen(null); }} />}
  </>);
}

/** The card's lines for `team`: who hurt most, what its Shields stopped, the moment that decided it. */
export function storyLines(story: FieldStory, team: 'ATTACK' | 'DEFENSE', t: TFunction): string[] {
  const out: string[] = [];
  if (story.top) out.push(t('base2.live.storyTop', { ship: t(`base2.ships.${story.top.ship}`), amount: full(story.top.amount) }));
  if (story.blocked > 0) out.push(t('base2.live.storyBlocked', { count: story.blocked }));
  if (story.deflected > 0) out.push(t('base2.live.storyDeflected', { amount: full(story.deflected) }));
  if (story.shrapnel > 0) out.push(t('base2.live.storyShrapnel', { amount: full(story.shrapnel) }));
  const m = story.moment;
  if (m) {
    const key = m.team === team ? (m.overload ? 'storyLostShield' : 'storyLost') : (m.overload ? 'storyKilledShield' : 'storyKilled');
    out.push(t(`base2.live.${key}`, { time: tickClock(m.tick), count: m.lost, ship: m.ship ? t(`base2.ships.${m.ship}`) : t('base2.live.storyShips') }));
  }
  return out;
}
