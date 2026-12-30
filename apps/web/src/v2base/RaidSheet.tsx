import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { RaidView } from '../api/v2Schemas.js';
import { GameButton, GameHold, SectionTag } from '../game-ui/index.js';
import { playSound } from '../lib/sound.js';
import { countdown } from '../lib/time.js';
import { useShipArt } from './shipSkin.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { AutoAttackSwitch } from './AutoAttackSwitch.js';
import { attackWon } from './outcome.js';
import { raidStatus, turnedWhy } from './raidModel.js';
import type { Refusal } from './useBaseCommand.js';

const refusalOf = (error: unknown): Refusal => ({ code: error instanceof ApiError ? error.code : 'NETWORK' });

/** A raid under way: its leg, its clock and, while the fleet has not fought, the recall (notebook §10.7, 4.6; plan §4.3). */
export function RaidSheet({ raid, now, onRefused, onAttack, onClose }: {
  raid: RaidView;
  now: number;
  onRefused: (r: Refusal) => void;
  /** The fleet waits in orbit, or fights alone: open the live raid. */
  onAttack: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet kit={{ tone: 'hostile' }} title={raid.opponent} eyebrow={t('base2.raid.title')} detents={['fit']} placement="page" onClose={onClose}>
      <Under raid={raid} now={now} onRefused={onRefused} onAttack={onAttack} />
    </Sheet>
  );
}

function Under({ raid, now, onRefused, onAttack }: { raid: RaidView; now: number; onRefused: (r: Refusal) => void; onAttack: () => void }) {
  const shipArt = useShipArt();
  const { t } = useTranslation();
  const api = useApi();
  const client = useQueryClient();
  const status = raidStatus(raid, now);
  const abort = useMutation({
    mutationFn: () => api.v2AbortRaid(raid.id),
    onSuccess: (view) => {
      playSound('warp');
      client.setQueryData<RaidView[]>(keys.v2Raids, (list) => (list ?? []).map((r) => (r.id === view.id ? view : r)));
    },
    onError: (error) => { onRefused(refusalOf(error)); void client.invalidateQueries({ queryKey: keys.v2Raids }); },
  });
  const outcome = raid.aborted ? t(turnedWhy(raid, raid.aborted))
    : raid.pirate === true && raid.result ? t(attackWon(raid.result) ? 'base2.pirate.logWon' : 'base2.pirate.logLost')
    : raid.result?.stars !== undefined ? t('base2.raid.stars', { stars: raid.result.stars, percent: raid.result.percent ?? 0 }) : null;
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <SectionTag>{t(status.waiting ? 'base2.raid.waiting' : status.canJoin ? 'base2.auto.fighting' : `base2.raid.phase.${status.phase}`)}</SectionTag>
        {status.endsAt !== null && <span className="gk-num">{countdown(Math.max(0, status.endsAt - now))}</span>}
      </div>
      {outcome && <p>{outcome}</p>}
      <div className="flex flex-wrap gap-2">
        {SHIP_TYPES.map((s) => {
          const n = (raid.result?.survivors ?? raid.fleet ?? []).filter((x) => x.ship === s).length;
          return n > 0 && (
            <span key={s} className="flex items-center gap-1">
              <img src={shipArt(s)} alt="" className="size-8 object-contain" />
              <span className="gk-num">{`${t(`base2.ships.${s}`)} ×${String(n)}`}</span>
            </span>
          );
        })}
      </div>
      {status.phase === 'ORBIT' && raid.role === 'ATTACKER' && <AutoAttackSwitch out />}
      {(status.canAttack || status.canJoin) && (
        <GameButton tone="action" heavy glyph="attack" onPress={onAttack}>{t(status.canJoin ? 'base2.auto.join' : 'base2.live.attack')}</GameButton>
      )}
      {status.canAbort && (
        // A flight thrown away on one stray tap (G-08): held, and quiet beside the attack, as on the Fleet page.
        <GameHold weight="reversible" size="md" tone="steel" glyph="recall" label={t('base2.raid.abort')} onCommit={() => { if (!abort.isPending) abort.mutate(); }} />
      )}
    </div>
  );
}
