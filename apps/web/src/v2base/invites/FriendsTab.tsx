import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { REFERRAL, inviteCodeOf } from '@astera/rules';
import type { InviteClaim, InviteLine } from '../../api/referralSchemas.js';
import { Banner, EmptyState, GameButton, Glyph, InfoPeek, SectionTag, TextField, artIconSrc } from '../../game-ui/index.js';
import { copyText } from '../../lib/clipboard.js';
import { haptic } from '../../lib/haptics.js';
import { inviteLink } from '../../lib/invite.js';
import { shareInvite } from '../../platform/invites.js';
import { AccountSecurityEntry } from '../../screens/AccountSecuritySheet.js';
import { SkinStage } from '../../screens/SkinStage.js';
import { WELCOME_SKINS } from '../../screens/welcomeSkins.js';
import '../../screens/welcome.css';
import { V2_ART } from '../../ui/assets.js';
import { describe, useToast } from '../../ui/Toast.js';
import { InviteGift } from './InviteGift.js';
import { useInviteActions, useReferrals } from './useReferrals.js';
import './invites.css';

const RING = WELCOME_SKINS['ring-envoy'];
/** Each friend's prize: the gems as a heap, the third as the ring itself. */
const TIER_ART = ['/assets/v2base/invites/gems-100.webp', '/assets/v2base/invites/gems-150.webp', RING.art] as const;
const HOUR_MS = 3_600_000;

/**
 * INVITE A FRIEND (owner 2026-12-23): the ring the third friend brings, live on its stage; the three rewards, each taken
 * from its own bay; the one press that calls friends, and how far each has come. A held or refused invite says its state
 * and never a reason. It wears the welcome week's board, so the two read as one game. `live` off: the ring stands still.
 */
export function FriendsTab({ live, onClaimed }: { live: boolean; onClaimed: (granted: InviteClaim['granted']) => void }) {
  const { t } = useTranslation();
  const say = useToast();
  const { data, isError, refetch } = useReferrals();
  const { openCode, accept, claim } = useInviteActions();
  /** A second press can land before the first has drawn anything. */
  const taking = useRef(false);
  // The share sheet must open inside the press, so the code is made before anyone presses.
  const { mutate: makeCode, isIdle } = openCode;
  const needsCode = data?.code === null && isIdle;
  useEffect(() => { if (needsCode) makeCode(); }, [needsCode, makeCode]);

  if (isError && data === undefined) return <div role="alert" className="gk-rewards gk-rewards--state">
    <Banner tone="hostile" title={t('surface.unreachable', { what: t('invite.what') })}
      action={<GameButton size="sm" glyph="refresh" onPress={() => { void refetch(); }}>{t('surface.retry')}</GameButton>} />
  </div>;
  if (data === undefined) return <div aria-busy="true" className="gk-rewards gk-rewards--state">
    {[0, 1, 2].map((index) => <div key={index} className="gk-well gk-rewards__ghost" />)}
  </div>;

  const { code, taken, invite } = data;
  // A reward to take stands first; the rest keep the server's order.
  const friends = [...data.friends].sort((a, b) => Number(b.state === 'READY') - Number(a.state === 'READY'));
  const ready = friends.filter((friend) => friend.state === 'READY');
  const left = Math.max(0, REFERRAL.tiers.length - taken - ready.length);
  const onTake = (id: string): void => {
    if (taking.current) return;
    taking.current = true;
    haptic('commit');
    claim.mutate(id, {
      onSuccess: (result) => { onClaimed(result.granted); },
      onError: (error) => { say(describe(error), 'error'); },
      onSettled: () => { taking.current = false; },
    });
  };
  const copied = (done: boolean): void => {
    if (done) say(t('invite.copied'));
    else say(t('invite.copyFailed', { code }), 'warn');
  };
  const onSend = (link: string): void => {
    void shareInvite(t('invite.share', { gems: REFERRAL.friendGems }), link).then((how) => { if (how !== 'shared') copied(how === 'copied'); });
  };

  return <div className="gk-rewards">
    {invite && invite.state !== 'CLAIMED' && <InviteCard invite={invite} pending={claim.isPending} onTake={onTake} />}
    <div data-testid="invite-stage" className="ww-show gk-invite__show">
      <SkinStage id="ring-envoy" live={live} />
      <p className="ww-show__tag gk-label">{t('rewards.welcome.prize')}</p>
      <div className="ww-show__told">
        <div className="ww-show__words">
          <h3 className="ww-show__name gk-display gk-outlined">{t(RING.name)}</h3>
          <p className="ww-show__where">{t(RING.where)}</p>
        </div>
        <span className="ww-show__far" data-state={taken >= REFERRAL.tiers.length ? 'owned' : left === 0 ? 'ready' : 'later'}>
          {taken >= REFERRAL.tiers.length ? t('rewards.welcome.owned') : left === 0 ? t('invite.ready') : t('invite.left', { count: left })}
        </span>
      </div>
    </div>
    <ol className="ww-grid gk-invite__ladder" aria-label={t('invite.ladder')}>
      {REFERRAL.tiers.map((tier, index) => (
        <Bay key={tier.gems} index={index} waiting={index === taken ? ready[0]?.id : undefined} taken={index < taken} next={index === taken}
          pending={claim.isPending} onTake={onTake} />
      ))}
    </ol>
    <InfoPeek fact={<span className="gk-copy">{t('invite.goal', { level: REFERRAL.friendLevel })}</span>}
      rule={t('invite.rule', { hours: REFERRAL.acceptWithinMs / HOUR_MS, gems: REFERRAL.friendGems })} />
    {/* One lit press at a time: a reward waiting below is the one to take. */}
    <div className="gk-invite__send">
      <GameButton tone={data.claimable > 0 ? 'steel' : 'action'} size="lg" wide heavy glyph="share" pending={code === null && !openCode.isError}
        onPress={() => { if (code === null) openCode.mutate(); else onSend(inviteLink(code)); }}>{t('invite.send')}</GameButton>
    </div>
    {code !== null && <div className="gk-well gk-invite__code">
      <span><span className="gk-label">{t('invite.code')}</span><b className="gk-display gk-num">{code}</b></span>
      <GameButton size="sm" tone="steel" onPress={() => { void copyText(inviteLink(code)).then(copied); }}>{t('invite.copy')}</GameButton>
    </div>}
    {data.canAccept && <CodeEntry pending={accept.isPending}
      onUse={(typed) => { accept.mutate(typed, { onError: (error) => { say(describe(error), 'error'); } }); }} />}
    {friends.length === 0
      ? <EmptyState art={artIconSrc('gift')} title={t('invite.empty')} body={t('invite.emptyHint')} />
      : <ul className="gk-rewards__list">
        {friends.map((friend) => <li key={friend.id} className="gk-cut gk-reward">
          <h3 className="gk-reward__name gk-display">{friend.name ?? t('invite.gone')}</h3>
          <Standing line={friend} refused={`${t('invite.refused')} ${t('invite.another')}`} />
        </li>)}
      </ul>}
  </div>;
}

/** One friend's reward in its bay: what it is, and once a friend has earned it, the press that takes it. */
function Bay({ index, waiting, taken, next, pending, onTake }: {
  index: number;
  /** The friend whose steps are done and whose reward stands here to be taken. */
  waiting: string | undefined;
  taken: boolean;
  next: boolean;
  pending: boolean;
  onTake: (id: string) => void;
}) {
  const { t } = useTranslation();
  const tier = REFERRAL.tiers[index];
  if (!tier) return null;
  const { gems } = tier;
  const ring = tier.cosmeticId !== undefined;
  const face = <>
    <span className="ww-num">{t('invite.nth', { n: index + 1 })}</span>
    {taken && <span className="ww-check" role="img" aria-label={t('invite.taken')}><Glyph id="check" className="gk-glyph" /></span>}
    <span className="ww-crate" aria-hidden="true"><img className="ww-pod" src={TIER_ART[index]} alt="" draggable={false} /></span>
    <span className="ww-foot">
      {ring && <span className="ww-skin">{t(RING.name)}</span>}
      <span className="ww-hold ww-hold--gems gk-invite__gems" role="img" aria-label={`${String(gems)} ${t('skins.gemsTab')}`}><img src={V2_ART.gem} alt="" draggable={false} />{gems}</span>
      {waiting !== undefined && <span className="ww-plate">{t('rewards.claim')}</span>}
    </span>
  </>;
  return <li className="ww-cell" data-state={taken ? 'opened' : waiting !== undefined ? 'ready' : next ? 'next' : 'locked'} {...(ring ? { 'data-look': '' } : {})}>
    {waiting === undefined ? face
      : <button type="button" className="ww-hit" disabled={pending} aria-busy={pending} aria-label={t(ring ? 'invite.takeRing' : 'invite.take', { gems })}
        onClick={() => { onTake(waiting); }}>{face}</button>}
  </li>;
}

/** The invite this commander came by: the two steps, and the 100 gems at the end of them. */
function InviteCard({ invite, pending, onTake }: { invite: InviteLine; pending: boolean; onTake: (id: string) => void }) {
  const { t } = useTranslation();
  const title = invite.name === null ? t('invite.mineGone') : t('invite.from', { name: invite.name });
  const gems = REFERRAL.friendGems;
  return <section className="gk-cut gk-cut--self gk-reward" aria-label={title}>
    <SectionTag as="h3">{title}</SectionTag>
    <div className="gk-invite__mine">
      <div>
        {invite.state === 'STEPS' && <p className="gk-reward__tag">{t('invite.steps', { level: REFERRAL.friendLevel, gems })}</p>}
        {invite.state !== 'READY' && <Standing line={invite} refused={t('invite.refused')} />}
        {invite.state === 'READY' && <GameButton tone="action" wide heavy glyph="crate" pending={pending} onPress={() => { onTake(invite.id); }}>{t('invite.take', { gems })}</GameButton>}
      </div>
      {invite.state !== 'REFUSED' && <InviteGift />}
    </div>
    {invite.state === 'STEPS' && !invite.mail && <AccountSecurityEntry />}
  </section>;
}

/** Where one invite stands: its two steps, or a word. */
function Standing({ line, refused }: { line: InviteLine; refused: string }) {
  const { t } = useTranslation();
  if (line.state === 'STEPS') return <div className="gk-invite__steps">
    <Step done={line.mail} label={t('invite.stepMail')} />
    <Step done={line.level >= REFERRAL.friendLevel} label={t('invite.stepLevel', { level: line.level, need: REFERRAL.friendLevel })} />
  </div>;
  const good = line.state === 'READY' || line.state === 'CLAIMED' || line.state === 'FULL';
  return <p className="gk-reward__after" {...(good ? { 'data-on': '' } : {})}>
    <Glyph id={good ? 'check' : line.state === 'REVIEW' ? 'clock' : 'close'} />
    <span>{line.state === 'READY' ? t('invite.ready') : line.state === 'CLAIMED' ? t('invite.taken')
      : line.state === 'FULL' ? t('invite.full', { total: REFERRAL.tiers.length }) : line.state === 'REVIEW' ? t('invite.review') : refused}</span>
  </p>;
}

function Step({ done, label }: { done: boolean; label: string }) {
  return <span className="gk-invite__step" {...(done ? { 'data-done': '' } : {})}><Glyph id={done ? 'check' : 'clock'} />{label}</span>;
}

/** For a new commander whose code came by word of mouth, or got lost on the way from the store. */
function CodeEntry({ pending, onUse }: { pending: boolean; onUse: (code: string) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) box.current?.querySelector('input')?.focus(); }, [open]);
  const code = inviteCodeOf(typed);
  if (!open) return <GameButton tone="ghost" wide onPress={() => { setOpen(true); }}>{t('invite.ask')}</GameButton>;
  return <div ref={box} className="gk-well gk-invite__entry">
    <TextField label={t('invite.code')} value={typed} onChange={setTyped} />
    <GameButton tone="self" pending={pending} disabledReason={code === null ? t('invite.use') : null}
      onPress={() => { if (code !== null) onUse(code); }}>{t('invite.use')}</GameButton>
  </div>;
}
