import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SHIP_TYPES, type BaseDoc, type ShipType } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { GalaxyWorld, RaidView } from '../api/v2Schemas.js';
import { EmptyState, GameButton, SectionTag, UnitCard } from '../game-ui/index.js';
import { playSound } from '../lib/sound.js';
import { countdown, duration } from '../lib/time.js';
import { itemArt } from './art.js';
import { shipArt } from './kitModels.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { raidStatus, readyShips } from './raidModel.js';
import type { Refusal } from './useBaseCommand.js';

const refusalOf = (error: unknown): Refusal => ({ code: error instanceof ApiError ? error.code : 'NETWORK' });

/** A raid under way: its leg, its clock and, while the fleet has not fought, the recall (notebook §10.7, 4.6; plan §4.3). */
export function RaidSheet({ raid, now, onRefused, onAttack, onClose }: {
  raid: RaidView;
  now: number;
  onRefused: (r: Refusal) => void;
  /** The fleet waits in orbit: open the live raid. */
  onAttack: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet kit={{ tone: 'hostile' }} title={t('base2.raid.title')} detents={['fit']} placement="page" onClose={onClose}>
      <Under raid={raid} now={now} onRefused={onRefused} onAttack={onAttack} />
    </Sheet>
  );
}

/** The fleet to send at a planet (from its card in the galaxy): ships that can still fight, then the order. */
export function FleetSheet({ doc, target, onRefused, onLaunched, onClose }: {
  doc: BaseDoc;
  target: GalaxyWorld;
  onRefused: (r: Refusal) => void;
  onLaunched: (raidId: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const api = useApi();
  const client = useQueryClient();
  const ready = readyShips(doc);
  // The whole army goes, as in CoC; a ship kept home is taken off its card.
  const [chosen, setChosen] = useState<Partial<Record<ShipType, number>>>(ready);
  const types = SHIP_TYPES.filter((s) => (ready[s] ?? 0) > 0);
  const picked = types.reduce((n, s) => n + (chosen[s] ?? 0), 0);
  const launch = useMutation({
    mutationFn: () => api.v2LaunchRaid(target.id, chosen),
    onSuccess: (view) => {
      playSound('launch');
      client.setQueryData<RaidView[]>(keys.v2Raids, (list) => [...(list ?? []), view]);
      void client.invalidateQueries({ queryKey: keys.v2Base });
      onLaunched(view.id);
    },
    onError: (error) => {
      onRefused(refusalOf(error));
      void client.invalidateQueries({ queryKey: keys.v2Galaxy });
    },
  });
  return (
    <Sheet kit={{ tone: 'hostile' }} title={target.name} detents={['fit']} placement="page" onClose={onClose}>
      <div className="grid gap-2">
        <SectionTag>{t('base2.raid.pickFleet')}</SectionTag>
        {types.length === 0 ? <EmptyState art={itemArt('SHIPYARD', 1)} title={t('base2.raid.noShips')} body="" /> : (
          <div className="gk-unitgrid">
            {types.map((s) => (
              <UnitCard key={s} name={t(`base2.ships.${s}`)} art={shipArt(s)} home={ready[s] ?? 0}
                chosen={chosen[s] ?? 0} onChange={(n) => { setChosen({ ...chosen, [s]: n }); }} />
            ))}
          </div>
        )}
        <GameButton tone="action" heavy glyph="attack" disabledReason={picked === 0 ? t('base2.raid.pickFleet') : null}
          onPress={() => { if (!launch.isPending) launch.mutate(); }}>
          {t('base2.raid.launchIn', { time: duration(target.flightSec / 60) })}
        </GameButton>
      </div>
    </Sheet>
  );
}

function Under({ raid, now, onRefused, onAttack }: { raid: RaidView; now: number; onRefused: (r: Refusal) => void; onAttack: () => void }) {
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
  const outcome = raid.aborted ? t(`base2.raid.aborted.${raid.aborted}`)
    : raid.result?.stars !== undefined ? t('base2.raid.stars', { stars: raid.result.stars, percent: raid.result.percent ?? 0 }) : null;
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <SectionTag>{t(`base2.raid.phase.${status.phase}`)}</SectionTag>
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
      {status.canAttack && (
        <GameButton tone="action" heavy glyph="attack" onPress={onAttack}>{t('base2.live.attack')}</GameButton>
      )}
      {status.canAbort && (
        <GameButton tone="danger" glyph="back" onPress={() => { if (!abort.isPending) abort.mutate(); }}>{t('base2.raid.abort')}</GameButton>
      )}
    </div>
  );
}
