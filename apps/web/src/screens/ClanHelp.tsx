import { useEffect, useRef, useState } from 'react';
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
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { chipTime, countdown, useNow } from '../lib/time.js';
import { useToast } from '../ui/Toast.js';
import { Unreachable, Waiting } from '../ui/kit/index.js';
import { itemArt } from '../v2base/art.js';
import { timeLeft } from '../v2base/hudModel.js';
import { itemKey } from '../v2base/names.js';

/*
  VFX brief (what a press took off, design audit 2026-12-30):
  - What happens: the commander's drones join each mate's site, its clock runs down by what they took off it, and a steel
    seal with that figure is struck onto the row; the job is theirs now, so the row leaves.
  - From the library: `impact-spark-3x3.webp` at the blow, as the clan week's seal has it.
  - Why it tells this event: the seal is this commander's mark on a mate's work, and the figure on it is the help itself.
*/
/** A row's clock runs down for this long, then the seal is struck; it is read for `HOLD_MS` and the row goes in `LEAVE_MS`. */
export const HELP_ROLL_MS = 380;
const HOLD_MS = 520;
const LEAVE_MS = 280;
/** Between one row's start and the next: many rows go closer together, so the whole never takes long. */
const TURN_MS = 190, TURNS_MS = 900;
const turnMs = (rows: number): number => Math.min(TURN_MS, TURNS_MS / Math.max(1, rows - 1));

type Row = ClanHelpView['rows'][number];
const rowKey = (row: Row): string => `${row.name}:${row.building}:${String(row.level)}:${String(row.endsAt)}`;

/**
 * CLAN HELP (owner 2026-12-26, v2 growth phase 12). Every mate's upgrade over ten minutes stands here by itself, and one
 * press takes a little off each. The press is answered before the server is: the rows go one after another, and come back
 * if it did not arrive. `matesReadyAt`: with every mate still settling in, when the first of them is done.
 */
export function ClanHelp({ matesReadyAt = null }: { matesReadyAt?: number | null }) {
  const { t } = useTranslation();
  const api = useApi();
  const client = useQueryClient();
  const say = useToast();
  const now = useNow();
  const list = useQuery({ queryKey: keys.v2ClanHelp, queryFn: api.v2ClanHelp, staleTime: 15_000 });
  /** What stood here at the press, while its rows leave: a list read meanwhile waits for them. */
  const [sent, setSent] = useState<{ rows: readonly Row[]; reached: number; gone: boolean } | null>(null);
  /** How many of them wear their seal. */
  const [struck, setStruck] = useState(0);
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
  const card = useRef<HTMLUListElement>(null);
  const reached = sent?.reached ?? 0;
  useEffect(() => {
    setStruck(0);
    if (reached === 0) return undefined;
    const turns = Array.from({ length: reached }, (_, k) => window.setTimeout(() => {
      setStruck(k + 1);
      playSound('landLight', { rate: 1 + k * 0.05 });
      haptic(k === reached - 1 ? 'thunk' : 'tap');
    }, k * turnMs(reached) + HELP_ROLL_MS));
    const end = window.setTimeout(() => { setSent((was) => was && { ...was, gone: true }); }, (reached - 1) * turnMs(reached) + HELP_ROLL_MS + HOLD_MS + LEAVE_MS);
    return () => { for (const id of [...turns, end]) window.clearTimeout(id); };
  }, [reached]);
  useEffect(() => { if (sent?.gone === true && !help.isPending) setSent(null); }, [sent, help.isPending]);

  if (list.isError && !list.data) return <Unreachable what={t('clan.help.title')} onRetry={() => { void list.refetch(); }} />;
  if (!list.data) return <Waiting>{t('clan.waiting')}</Waiting>;
  const { left, max, resetsAt, opensAt } = list.data;
  const rows = sent?.rows ?? list.data.rows.filter((row) => row.endsAt > now);
  const count = Math.min(left, rows.length);
  const said = help.data && sent === null ? (help.data.helped > 0 ? t('clan.help.done', { count: help.data.helped }) : t('clan.help.none')) : '';
  /** What the press did take off a row, once it is answered; until then what the list expects. */
  const cutOf = (row: Row): number => (help.data?.touched ? help.data.touched.find((it) => rowKey(it) === rowKey(row))?.cutMs : row.cutMs) ?? 0;
  const settling = opensAt !== null && opensAt > now;
  return (
    <section className="gk-clan__part gk-help">
      <SectionTag as="h3" aside={settling ? undefined : t('clan.help.left', { left: help.isSuccess ? left : left - (sent ? struck : 0), max })}>{t('clan.help.title')}</SectionTag>
      {settling ? <p className="gk-well gk-help__note">{t('clan.help.opens', { time: chipTime(opensAt - now) })}</p> : rows.length === 0 && matesReadyAt !== null && matesReadyAt > now ? (
        <p className="gk-well gk-help__note">{t('clan.help.matesSettle', { time: chipTime(matesReadyAt - now) })}</p>
      ) : rows.length === 0 ? (
        <div className="gk-well gk-help__note">
          <p className="gk-help__name">{t('clan.help.empty')}</p>
          <p className="gk-sub">{t('clan.help.emptyBody', { minutes: HELP.longerThanMs / 60_000 })}</p>
        </div>
      ) : (
        <>
          {/* Ahead of the rows: five busy mates fill more than a phone's height. */}
          <GameButton tone={sent ? 'self' : 'action'} wide heavy {...(sent ? { glyph: 'check' as const } : {})} disabledReason={left === 0 ? t('clan.help.spent') : null}
            onPress={() => {
              if (sent !== null || help.isPending) return;
              setSent({ rows, reached: count, gone: false });
              // The key may stand at the screen's foot: what it does is on the rows under it.
              const under = card.current;
              if (under && 'scrollIntoView' in under) under.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
              help.mutate();
            }}>{sent ? t('clan.help.going', { done: struck, count: sent.reached }) : t('clan.help.all', { count })}</GameButton>
          <p className="gk-sub">{left === 0 ? t('clan.help.renew', { max, time: chipTime(resetsAt - now) })
            : t('clan.help.what', { share: HELP.share * 100, min: HELP.minMs / 60_000, max: HELP.maxMs / 60_000 })}</p>
          <ul ref={card} className="gk-help__list" aria-label={t('clan.help.title')}>
            {rows.map((row, turn) => {
              const going = sent !== null && turn < sent.reached;
              const start = going ? turn * turnMs(sent.reached) : null;
              const style: CssVars = { '--turn': String(turn), '--leave': `${String((start ?? 0) + HELP_ROLL_MS + HOLD_MS)}ms` };
              return (
                <li key={rowKey(row)} className="gk-help__row" style={style} {...(going ? { 'data-going': '' } : {})}>
                  <div className="gk-well gk-help__plate">
                    <img src={itemArt(row.building)} alt="" draggable={false} />
                    <span className="gk-help__words">
                      <span className="gk-help__name">{row.name}</span>
                      <span className="gk-sub">{t(`base2.items.${itemKey(row.building)}`)} · <span className="gk-num">{t('base2.builder.to', { from: row.level - 1, to: row.level })}</span></span>
                    </span>
                    <RowTime left={row.endsAt - now} cut={cutOf(row)} start={start} struck={going && turn < struck} />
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

/** The time a row has left. From `start` it runs down by the cut, and once `struck` the cut stands stamped under it. */
function RowTime({ left, cut, start, struck }: { left: number; cut: number; start: number | null; struck: boolean }) {
  const [taken, setTaken] = useState(0);
  const from = useRef(start);
  from.current = start;
  const going = start !== null;
  useEffect(() => {
    setTaken(0);
    if (!going) return undefined;
    const began = performance.now() + (from.current ?? 0);
    let frame = 0;
    const step = (at: number): void => {
      const k = Math.min(1, Math.max(0, (at - began) / HELP_ROLL_MS));
      setTaken(k);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); };
  }, [going]);
  return (
    <span className="gk-help__clock">
      <span className="gk-num gk-help__time">{countdown(timeLeft(left - cut * (struck ? 1 : taken)))}</span>
      {struck && cut > 0 && <b className="gk-num gk-help__cut">{`−${countdown(cut)}`}</b>}
    </span>
  );
}
