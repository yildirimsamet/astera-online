import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import { EmptyState, NewsList } from '../game-ui/index.js';
import { V2_ART } from '../ui/assets.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { itemArt } from './art.js';
import { markLogRead, mergeLog } from './battleLog.js';
import { FriendlyLogRow, RaidLogRow } from './RaidLogRow.js';

/**
 * THE BATTLE LOG (notebook §10.7, step 4.8; CoC's attack and defence log). Every fought raid both
 * ways, and the attacker's raids that turned home unfought, newest first: who, how it went (stars, destruction, trophies) and a press to watch it again. Under a
 * defence, what it gave and cost the defender (`DefenceReport`, Faz 5 G8), and the way to the raider's base; under an
 * attack, the loot it brought and the ships it cost (owner 2026-12-22, D12-5). Friendly battles stand among them, named so (C3).
 */
export function BattleLogSheet({ now, onWatch, onWatchMock, onShowBase, onClose }: { now: number; onWatch: (id: string) => void; onWatchMock?: ((id: string) => void) | undefined; onShowBase?: ((planetId: string) => void) | undefined; onClose: () => void }) {
  const { t } = useTranslation();
  const api = useApi();
  const log = useQuery({ queryKey: keys.v2RaidLog, queryFn: () => api.v2RaidLog() });
  // Unread or refused, the raids stand without them.
  const friendly = useQuery({ queryKey: keys.v2FriendlyLog, queryFn: () => api.v2FriendlyLog() }).data;
  const rows = mergeLog(log.data ?? [], friendly ?? []);
  useEffect(() => { if (log.data !== undefined) markLogRead(log.data); }, [log.data]);
  return (
    <Sheet kit={{ tone: 'self', art: V2_ART.log }} title={t('base2.log.title')} detents={['fit']} placement="page" onClose={onClose}>
      {log.isPending ? <p className="gk-label">{t('base2.loading')}</p> : rows.length === 0 ? <EmptyState art={itemArt('BASTION')} title={t('base2.log.empty')} body={t('base2.log.emptyHint')} /> : (
        <NewsList label={t('base2.log.title')}>
          {rows.map((l) => (
            <li key={l.entry.id}>
              {l.kind === 'RAID' ? <RaidLogRow entry={l.entry} now={now} onWatch={onWatch} onShowBase={onShowBase} /> : <FriendlyLogRow entry={l.entry} now={now} onWatch={onWatchMock} />}
            </li>
          ))}
        </NewsList>
      )}
    </Sheet>
  );
}
