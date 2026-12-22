import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { RaidView } from '../api/v2Schemas.js';
import { ContextCard, ContextStrip, GameButton, RoundButton, StatusChip } from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import { myRaids, raidDisplayTitle, raidStatus } from './raidModel.js';

/**
 * THE FLEET OVER ITS TARGET, CALLED ON THE GALAXY (owner 2026-12-03: the battle starts here too, without going to the
 * base). One press starts it; folded it stays a strip, and behind a selection a chip, until the orbit ends. Red and short
 * (owner 2026-12-18: "dikkat çekmeli, gözden kaçmamalı", it stood too big): the press beside the title.
 */
export const orbitCall = (raids: readonly RaidView[]): RaidView | null => myRaids(raids).find((r) => r.status === 'ORBIT_READY') ?? null;

export function OrbitCall({ raid, world, now, onAttack, onLook }: {
  raid: RaidView;
  /** The target's name, when its flight is known. */
  world?: string | undefined;
  now: number;
  onAttack: () => void;
  /** Frame the fleet; its card holds the recall. */
  onLook: () => void;
}) {
  const { t } = useTranslation();
  const [folded, setFolded] = useState(false);
  const status = raidStatus(raid, now);
  const left = status.endsAt === null ? null : Math.max(0, status.endsAt - now);
  const eyebrow = t('base2.raid.called');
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
      {...(status.canAttack ? { actions: <GameButton tone="action" size="sm" heavy glyph="attack" onPress={onAttack}>{t('base2.live.attack')}</GameButton> } : {})}
    >
      {status.waiting ? t('base2.raid.waiting') : undefined}
    </ContextCard>
  );
}

/** The same call behind something the player selected. */
export function OrbitPill({ raid, now, onPress }: { raid: RaidView; now: number; onPress: () => void }) {
  const { t } = useTranslation();
  const { endsAt } = raidStatus(raid, now);
  return <StatusChip glyph="attack" tone="self" label={t('base2.live.attack')} value={endsAt === null ? raid.opponent : countdown(Math.max(0, endsAt - now))} onPress={onPress} />;
}
