import type { ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { REVENGE_MS, type ShipType, type StoredResource } from '@astera/rules/base2d';
import { BattleResult, GameButton, type BattleResultRow } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { countdown } from '../lib/time.js';
import { RESOURCE_ART, V2_ART } from '../ui/assets.js';
import { tickClock } from './challengeModel.js';
import { COMMANDER_PORTRAIT } from './commanderRunway.js';
import type { CommanderEnd } from './commanderView.js';
import { useShipArt } from './shipSkin.js';
import type { Deeds, FieldStory } from './fieldStory.js';
import { fighterName, mostWords } from './momentWords.js';
import { ShipReport } from './ShipReport.js';
import { lootFit, starFillsOf, type Outcome, type fleetReport } from './outcome.js';

const ART = { ALLOY: RESOURCE_ART.alloy, CRYSTAL: RESOURCE_ART.crystal, DEUTERIUM: RESOURCE_ART.deuterium } as const;
const TONE = { ALLOY: 'alloy', CRYSTAL: 'crystal', DEUTERIUM: 'deut' } as const;
const CARRIED = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const;
const LABEL = { ALLOY: 'statusBar.alloyLabel', CRYSTAL: 'statusBar.crystalLabel', DEUTERIUM: 'statusBar.deuteriumLabel' } as const;

/** The end of a raid (live or practice): the kit's battle result with this raid's stars, loot and trophies. */
export function RaidEnd({ outcome, trophies = true, mock = false, fleet, hold, room, homeMs, full: filled = false, avenger, story, onWatchMoment, deeds, commander, victoryChest, more, offer, prize, onAgain, onDone }: {
  outcome: Outcome; trophies?: boolean; fleet: ReturnType<typeof fleetReport>;
  /** Nothing was at stake (C3): the ships were a copy, and the way out leads back to where the battle was chosen. */
  mock?: boolean;
  /** The field's report card, from the attacker's side (savaş kalbi §5.3). */
  story?: FieldStory | undefined;
  /** Plays the battle again from its breaking moment (v2 growth phase 5): the moment's own line opens it. */
  onWatchMoment?: (() => void) | undefined;
  /** Each ship type's part on the field (owner 2026-12-17): its card opens its report. */
  deeds?: Partial<Record<ShipType, Deeds>> | undefined;
  /** All the cargo rocket could bring home, Wide Hold included: each resource is a bar against it (owner 2026-12-29). */
  hold?: Readonly<Record<StoredResource, number>> | undefined;
  /** The cargo rocket filled: what it could not hold stayed with the defender (owner 2026-12-04, L10). */
  full?: boolean;
  /** Who may take revenge for this raid (`avengerOf`, owner 2026-12-26). */
  avenger?: string | undefined;
  /** What the commander's stores have room for; what does not fit is lost when the fleet lands (owner 2026-12-04). */
  room?: Readonly<Record<StoredResource, number>> | undefined;
  /** How long until the fleet lands with it. */
  homeMs?: number | undefined;
  /** Under the loot, where there is any: the ad that adds to it. */
  more?: ReactNode;
  /** Over the way home. */
  offer?: ReactNode;
  /** What this win paid, still to be taken: told over the keys, and taking it is the key the player most likely wants. */
  prize?: { told: ReactNode; label: string; onTake: () => void } | undefined;
  /** Fights the same battle again: the key a lost one leads with, the second one after a win. */
  onAgain?: (() => void) | undefined;
  /** The Commander Ship that flew with the fleet (owner 2026-12-29). */
  commander?: CommanderEnd | null;
  /** Daily PvP Victory Chest progress on real-player battles (Phase 1 — 2.2b). */
  victoryChest?: { stars: number; goal: number; state: 'locked' | 'claimable' | 'claimed' } | undefined;
  onDone: () => void;
}) {
  const shipArt = useShipArt();
  const { t } = useTranslation();
  const [open, setOpen] = useState<number | null>(null);
  const fit = room ? lootFit(outcome.loot, room) : {};
  // The type that did the fleet the most harm wears the mark.
  const top = deeds ? fleet.reduce<ShipType | null>((a, f) => ((deeds[f.ship]?.dealt ?? 0) > (a === null ? 0 : deeds[a]?.dealt ?? 0) ? f.ship : a), null) : null;
  const warn = (r: StoredResource) => {
    const n = fit[r];
    const words = [...(filled ? [t('base2.live.cargoLeft')] : []), ...(n === undefined ? [] : [n === 0 ? t('base2.live.noRoom') : t('base2.live.fits', { amount: full(n) })])];
    return words.length > 0 ? { warn: words.join(' ') } : {};
  };
  // Against the rocket's room all three stand, one it brought none of too: what it could still have carried is part of the reading.
  const loot = hold && outcome.loot.length > 0 ? CARRIED.map((resource) => ({ resource, amount: outcome.loot.find((l) => l.resource === resource)?.amount ?? 0 })) : outcome.loot;
  const sent = fleet.reduce((n, f) => n + f.used, 0), lost = fleet.reduce((n, f) => n + f.lost, 0);
  // The moment, the last line told, comes first as a key: a long result scrolls. It stands out in a defeat and where half the fleet was lost.
  const lines = story ? storyLines(story, 'ATTACK', t) : [];
  const told = story?.moment && onWatchMoment && lines.length > 0
    ? [{ text: lines[lines.length - 1] ?? '', label: t('base2.log.watch'), strong: !outcome.win || lost * 2 >= sent, onPress: onWatchMoment }, ...lines.slice(0, -1)] : lines;
  const aside = [
    ...(outcome.quit ? [t(trophies ? 'base2.live.quitRow' : 'base2.live.quitRowNeutral')] : []),
    ...(avenger === undefined ? [] : [t('base2.revenge.end', { name: avenger, hours: REVENGE_MS / 3_600_000 })]),
  ].join(' ');
  const rows: BattleResultRow[] = [
    ...loot.map((l): BattleResultRow => ({ art: ART[l.resource], label: t(LABEL[l.resource]), value: l.amount, format: (n) => `${n > 0 ? '+' : ''}${full(n)}`, tone: 'good', ...warn(l.resource),
      ...(hold ? { of: { value: hold[l.resource], text: full(hold[l.resource]), tone: TONE[l.resource] } } : {}) })),
    ...(trophies ? [{ art: V2_ART.trophy, label: t('base2.live.trophyRow'), value: Math.abs(outcome.trophies),
      format: (n: number) => `${outcome.trophies < 0 ? '−' : '+'}${full(n)}`, tone: outcome.trophies < 0 ? 'bad' as const : 'good' as const }] : []),
  ];
  const taken = outcome.loot.some((l) => l.amount > 0);
  const back = { label: t(mock ? 'base2.mock.back' : 'base2.live.home'), glyph: 'home' as const, onPress: onDone };
  const again = onAgain && { label: t('base2.mock.again'), glyph: 'refresh' as const, onPress: onAgain };
  const claim = prize && outcome.win ? { label: prize.label, glyph: 'crate' as const, onPress: prize.onTake } : null;
  const [main, second] = again && !outcome.win ? [again, back] : [claim ?? back, again];
  const nearMiss = !outcome.win && !outcome.fieldOnly && !outcome.quit
    ? (!outcome.commandCenterDestroyed && outcome.ccDamagePct >= 80
      ? t('base2.live.nearCc', { left: Math.max(1, 100 - outcome.ccDamagePct) })
      : outcome.percent >= 40 && outcome.percent < 50
        ? t('base2.live.nearStar', { left: 50 - outcome.percent })
        : null)
    : null;
  const detailLine = nearMiss ? `${t('base2.live.destroyed', { percent: outcome.percent })} · ${nearMiss}` : t('base2.live.destroyed', { percent: outcome.percent });
  const chestChip = trophies && !mock && victoryChest && victoryChest.state !== 'claimed'
    && (victoryChest.state === 'claimable' || (outcome.stars > 0 && !outcome.quit))
    ? (
      <p className="gk-result__chest gk-num" data-ready={victoryChest.state === 'claimable' || undefined}>
        <img src={V2_ART.trophy} alt="" draggable={false} />
        <span>
          {victoryChest.state === 'claimable'
            ? t('rewards.victoryChest.raidReady')
            : t('rewards.victoryChest.raidChip', { have: victoryChest.stars, goal: victoryChest.goal })}
        </span>
      </p>
    )
    : null;
  return (<>
    <BattleResult tone={outcome.win ? 'win' : 'loss'} title={t(outcome.win ? (outcome.fieldOnly ? 'base2.pirate.won' : 'base2.live.victory') : 'base2.live.defeat')}
      {...(outcome.fieldOnly ? { detail: t(outcome.win ? 'base2.pirate.wonHow' : 'base2.pirate.lostHow') }
        : { stars: outcome.stars, starFills: starFillsOf(outcome), starsLabel: t('base2.live.starsOf', { stars: outcome.stars }), detail: detailLine })} rows={rows} cargo={t('base2.live.cargo')} {...(taken ? { more } : {})}
      {...(aside === '' ? {} : { aside })}
      {...(homeMs === undefined ? {} : { note: t(sent > lost ? (homeMs > 0 ? (taken ? 'base2.live.homeIn' : 'base2.live.homeInEmpty') : taken ? 'base2.live.homeNow' : 'base2.live.homeNowEmpty') : commander ? (homeMs > 0 ? 'base2.commander.result.landsIn' : 'base2.commander.result.landed') : homeMs > 0 ? 'base2.live.rocketIn' : 'base2.live.rocketNow', { time: countdown(homeMs) }) })}
      {...(commander ? { hero: {
        art: COMMANDER_PORTRAIT[commander.hull], name: t(`base2.commander.hulls.${commander.hull}.name`), level: t('base2.commander.level', { level: commander.level }),
        state: t((homeMs ?? 0) > 0 ? (commander.hurt ? 'base2.commander.result.homewardHurt' : 'base2.commander.result.homeward') : commander.hurt ? 'base2.commander.result.hurt' : 'base2.commander.result.home'), hurt: commander.hurt,
        ...(commander.xp ? { xp: { value: commander.xp.now, max: commander.xp.need, text: t('base2.commander.xp', { now: full(commander.xp.now), need: full(commander.xp.need) }) } } : {}),
        ...(commander.gained > 0 ? { gained: t('base2.commander.result.gained', { xp: full(commander.gained) }) } : {}),
        ...(trophies && commander.gained > 0 ? { boost: t('base2.commander.result.pvpBoost'), boostHint: t('base2.commander.result.pvpBoostHint') } : {}),
        ...(commander.promotable ? { ready: t('base2.commander.result.promotable') } : {}),
      } } : {})}
      ships={{ title: t('base2.live.fleet'), back: t(mock ? 'base2.mock.left' : 'base2.live.fleetBack', { back: sent - lost, sent }), ...(deeds ? { hint: t('base2.live.report.hint') } : {}),
        list: fleet.map((f, i) => ({ art: shipArt(f.ship), used: f.used, lost: f.lost, label: t('base2.live.shipUsed', { name: t(`base2.ships.${f.ship}`), used: f.used, lost: f.lost }),
          ...(f.ship === top ? { best: true } : {}), ...(deeds ? { onOpen: () => { setOpen(i); } } : {}) })) }}
      {...(story ? { story: { title: t('base2.live.storyTitle'), lines: told } } : {})}
      offer={<>{chestChip}{offer}{claim && prize?.told}{second && <GameButton tone="steel" glyph={second.glyph} wide onPress={second.onPress}>{second.label}</GameButton>}</>} action={main} />
    {deeds && open !== null && <ShipReport list={fleet} at={open} deeds={deeds} art={shipArt} onAt={setOpen} onClose={() => { setOpen(null); }} />}
  </>);
}

/** The card's lines for `team`: who hurt most, what its Shields stopped, the moment that decided it. */
export function storyLines(story: FieldStory, team: 'ATTACK' | 'DEFENSE', t: TFunction): string[] {
  const out: string[] = [];
  if (story.top) out.push(t('base2.live.storyTop', { ship: fighterName(story.top.ship, t), amount: full(story.top.amount) }));
  if (story.blocked > 0) out.push(t('base2.live.storyBlocked', { count: story.blocked }));
  if (story.deflected > 0) out.push(t('base2.live.storyDeflected', { amount: full(story.deflected) }));
  if (story.shrapnel > 0) out.push(t('base2.live.storyShrapnel', { amount: full(story.shrapnel) }));
  const m = story.moment;
  if (m) {
    const solo = m.lost === 1;
    const key = m.team === team
      ? (m.overload ? (solo ? 'storyLostShieldOne' : 'storyLostShield') : (solo ? 'storyLostOne' : 'storyLost'))
      : (m.overload ? (solo ? 'storyKilledShieldOne' : 'storyKilledShield') : (solo ? 'storyKilledOne' : 'storyKilled'));
    out.push(t(`base2.live.${key}`, { time: tickClock(m.tick), count: m.lost, ship: m.ship ? fighterName(m.ship, t) : t('base2.live.storyShips') }) + mostWords(m, t));
  }
  return out;
}
