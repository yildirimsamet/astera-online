import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { HELP } from '@astera/rules/base2d';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { ClanBadge } from '../api/schemas.js';
import type { ClanHelpView } from '../api/v2Schemas.js';
import { GameButton, SectionTag } from '../game-ui/index.js';
import type { CssVars } from '../game-ui/style.js';
import { describeError } from '../i18n/errors.js';
import { playSound } from '../lib/sound.js';
import { chipTime, countdown, useNow } from '../lib/time.js';
import { useToast } from '../ui/Toast.js';
import { Unreachable, Waiting } from '../ui/kit/index.js';
import { itemArt } from '../v2base/art.js';
import { timeLeft } from '../v2base/hudModel.js';
import { itemKey } from '../v2base/names.js';

/** One row starts to leave this long after the one before it (`.gk-help__row`), and its own way takes `LEAVE_MS`. */
const TURN_MS = 80;
const LEAVE_MS = 260;

type Row = ClanHelpView['rows'][number];
const rowKey = (row: Row): string => `${row.name}:${row.building}:${String(row.level)}:${String(row.endsAt)}`;

/**
 * CLAN HELP (owner 2026-12-26, v2 growth phase 12). Every mate's upgrade over ten minutes stands here by itself, and one
 * press takes a little off each. The press is answered before the server is: the rows go one after another, and come back
 * if it did not arrive.
 */
export function ClanHelp() {
  const { t } = useTranslation();
  const api = useApi();
  const client = useQueryClient();
  const say = useToast();
  const now = useNow();
  const list = useQuery({ queryKey: keys.v2ClanHelp, queryFn: api.v2ClanHelp, staleTime: 15_000 });
  /** What stood here at the press, while its rows leave: a list read meanwhile waits for them. */
  const [sent, setSent] = useState<{ rows: readonly Row[]; reached: number; gone: boolean } | null>(null);
  const help = useMutation({
    mutationFn: api.v2HelpClan,
    networkMode: 'always',
    onMutate: () => {
      void client.cancelQueries({ queryKey: keys.clanBadge });
      const before = client.getQueryData<ClanBadge>(keys.clanBadge);
      if (before) client.setQueryData<ClanBadge>(keys.clanBadge, { ...before, help: 0 });
      return before;
    },
    onSuccess: ({ helped: _helped, ...view }) => { client.setQueryData<ClanHelpView>(keys.v2ClanHelp, view); },
    onError: (error, _press, before) => { setSent(null); client.setQueryData(keys.clanBadge, before); say(describeError(error), 'error'); },
    onSettled: () => { for (const queryKey of [keys.clanBadge, keys.v2ClanHelp]) void client.invalidateQueries({ queryKey }); },
  });
  const reached = sent?.reached ?? 0;
  useEffect(() => {
    if (reached === 0) return undefined;
    const turns = Array.from({ length: reached }, (_, k) => window.setTimeout(() => { playSound('tick', { rate: 1 + k * 0.05 }); }, k * TURN_MS));
    const end = window.setTimeout(() => { setSent((was) => was && { ...was, gone: true }); }, reached * TURN_MS + LEAVE_MS);
    return () => { for (const id of [...turns, end]) window.clearTimeout(id); };
  }, [reached]);
  useEffect(() => { if (sent?.gone === true && !help.isPending) setSent(null); }, [sent, help.isPending]);

  if (list.isError && !list.data) return <Unreachable what={t('clan.help.title')} onRetry={() => { void list.refetch(); }} />;
  if (!list.data) return <Waiting>{t('clan.waiting')}</Waiting>;
  const { left, max, resetsAt, opensAt } = list.data;
  const rows = sent?.rows ?? list.data.rows.filter((row) => row.endsAt > now);
  const count = Math.min(left, rows.length);
  const said = help.data && sent === null ? (help.data.helped > 0 ? t('clan.help.done', { count: help.data.helped }) : t('clan.help.none')) : '';
  const settling = opensAt !== null && opensAt > now;
  return (
    <section className="gk-clan__part gk-help">
      <SectionTag as="h3" aside={settling ? undefined : t('clan.help.left', { left, max })}>{t('clan.help.title')}</SectionTag>
      {settling ? <p className="gk-well gk-help__note">{t('clan.help.opens', { time: chipTime(opensAt - now) })}</p> : rows.length === 0 ? (
        <div className="gk-well gk-help__note">
          <p className="gk-help__name">{t('clan.help.empty')}</p>
          <p className="gk-sub">{t('clan.help.emptyBody', { minutes: HELP.longerThanMs / 60_000 })}</p>
        </div>
      ) : (
        <>
          {/* Ahead of the rows: five busy mates fill more than a phone's height. */}
          <GameButton tone="action" wide heavy disabledReason={left === 0 ? t('clan.help.spent') : null}
            onPress={() => {
              if (sent !== null || help.isPending) return;
              setSent({ rows, reached: count, gone: false });
              help.mutate();
            }}>{t('clan.help.all', { count: sent?.reached ?? count })}</GameButton>
          <p className="gk-sub">{left === 0 ? t('clan.help.renew', { max, time: chipTime(resetsAt - now) })
            : t('clan.help.what', { share: HELP.share * 100, min: HELP.minMs / 60_000, max: HELP.maxMs / 60_000 })}</p>
          <ul className="gk-help__list" aria-label={t('clan.help.title')}>
            {rows.map((row, turn) => {
              const going = sent !== null && turn < sent.reached;
              const style: CssVars = { '--turn': String(turn) };
              return (
                <li key={rowKey(row)} className="gk-help__row" style={style} {...(going ? { 'data-going': '' } : {})}>
                  <div className="gk-well gk-help__plate">
                    <img src={itemArt(row.building)} alt="" draggable={false} />
                    <span className="gk-help__words">
                      <span className="gk-help__name">{row.name}</span>
                      <span className="gk-sub">{t(`base2.items.${itemKey(row.building)}`)} · <span className="gk-num">{t('base2.builder.to', { from: row.level - 1, to: row.level })}</span></span>
                    </span>
                    <span className="gk-num gk-help__time">{countdown(timeLeft(row.endsAt - now))}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p role="status" className="gk-sub gk-tone-good">{said}</p>
    </section>
  );
}
