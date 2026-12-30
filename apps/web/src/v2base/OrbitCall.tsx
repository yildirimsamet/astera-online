import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { RaidLogEntry, RaidView } from '../api/v2Schemas.js';
import { MOTHER_SHIP_ART } from '../galaxy/pirateArt.js';
import { ContextCard, ContextStrip, GameButton, Glyph, LevelStars, RoundButton, StatusChip } from '../game-ui/index.js';
import { percent as percentText } from '../lib/format.js';
import { countdown } from '../lib/time.js';
import { planetArt } from '../ui/assets.js';
import { fightsAlone, knownAutoRaids } from './autoRaid.js';
import { attackWon } from './outcome.js';
import { myRaids, raidDisplayTitle, raidStatus } from './raidModel.js';

/**
 * THE FLEET OVER ITS TARGET, CALLED ON THE GALAXY (owner 2026-12-03: the battle starts here too, without going to the
 * base). One press starts it; folded it stays a strip, and behind a selection a chip, until the orbit ends. Red and short
 * (owner 2026-12-18: "dikkat çekmeli, gözden kaçmamalı", it stood too big): the press beside the title. A fleet that fights
 * on its own (owner 2026-12-26) keeps this card, to be joined; its battle is the shortest wait, so it comes first.
 */
export const orbitCall = (raids: readonly RaidView[]): RaidView | null => {
  const mine = myRaids(raids);
  const known = knownAutoRaids();
  return mine.find((r) => fightsAlone(r, known)) ?? mine.find((r) => r.status === 'ORBIT_READY') ?? null;
};

export function OrbitCall({ raid, world, auto, now, onAttack, onLook }: {
  raid: RaidView;
  /** The target's name, when its flight is known. */
  world?: string | undefined;
  /** The fleet attacks on its own once its wait is up. */
  auto: boolean;
  now: number;
  /** Start the battle, or join the one the fleet has started. */
  onAttack: () => void;
  /** Frame the fleet; its card holds the recall. */
  onLook: () => void;
}) {
  const { t } = useTranslation();
  const [folded, setFolded] = useState(false);
  const status = raidStatus(raid, now);
  const left = status.endsAt === null ? null : Math.max(0, status.endsAt - now);
  const eyebrow = t(status.canJoin ? 'base2.auto.fighting' : 'base2.raid.called');
  const title = raidDisplayTitle(raid, world);
  if (folded) {
    return (
      <ContextStrip tone="hostile" glyph="attack" eyebrow={eyebrow} title={left === null ? title : `${title} · ${countdown(left)}`}
        label={t('directives.show')} onPress={() => { setFolded(false); }} />
    );
  }
  return (
    <ContextCard tone="hostile" inline glyph="attack" eyebrow={eyebrow} title={title}
      {...(left === null ? {} : { timer: { remaining: left, total: status.totalMs, text: countdown(left) } })}
      tools={<RoundButton small glyph="eye" label={t('slot.look')} onPress={onLook} />}
      dismissLabel={t('slot.dismiss')} onDismiss={() => { setFolded(true); }}
      {...(status.canAttack || status.canJoin ? { actions: <GameButton tone="action" size="sm" heavy glyph="attack" onPress={onAttack}>{t(status.canJoin ? 'base2.auto.join' : 'base2.live.attack')}</GameButton> } : {})}
    >
      {status.waiting ? t('base2.raid.waiting') : status.canAttack ? t(auto ? 'base2.auto.willAttack' : 'base2.auto.willReturn') : undefined}
    </ContextCard>
  );
}

/** The same call behind something the player selected. */
export function OrbitPill({ raid, now, onPress }: { raid: RaidView; now: number; onPress: () => void }) {
  const { t } = useTranslation();
  const { endsAt, canJoin } = raidStatus(raid, now);
  return <StatusChip glyph="attack" tone="self" label={t(canJoin ? 'base2.auto.join' : 'base2.live.attack')} value={endsAt === null ? raid.opponent : countdown(Math.max(0, endsAt - now))} onPress={onPress} />;
}

/** The fleet fought on its own and its commander has not seen how it went: one card, in the same place, until they open it or put it away. */
export function FoughtCall({ entry, onOpen, onClose }: { entry: RaidLogEntry; onOpen: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const won = attackWon(entry.result), pirate = entry.pirate === true;
  const stars = entry.result?.stars ?? 0, percent = entry.result?.percent ?? 0;
  return (
    <ContextCard tone="self" inline glyph="attack" art={pirate ? MOTHER_SHIP_ART : planetArt(entry.planetId)} eyebrow={t('base2.auto.fought')} title={entry.opponent}
      dismissLabel={t('slot.dismiss')} onDismiss={onClose}
      actions={<GameButton tone="action" size="sm" heavy onPress={onOpen}>{t('base2.auto.result')}</GameButton>}
    >
      <span className="gk-ccard__outcome" data-won={won}>
        {pirate ? <><Glyph id={won ? 'check' : 'close'} />{t(won ? 'base2.pirate.logWon' : 'base2.pirate.logLost')}</>
          : <><LevelStars level={stars} max={3} /><b className="gk-num" aria-hidden="true">{percentText(percent / 100)}</b><span className="sr-only">{t('base2.raid.stars', { stars, percent })}</span></>}
      </span>
    </ContextCard>
  );
}
