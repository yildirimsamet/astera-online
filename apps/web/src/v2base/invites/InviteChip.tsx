import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { REFERRAL } from '@astera/rules';
import { keys } from '../../api/keys.js';
import { StatusChip, artIconSrc } from '../../game-ui/index.js';
import { useReferrals } from './useReferrals.js';

/** The invite this commander came by, among the base's own states: how many of its two steps are done, until its gems are taken. */
export function InviteChip({ km, onOpen }: { /** The Command Center's level as the base shows it. */ km: number; onOpen: () => void }) {
  const { t } = useTranslation();
  const queries = useQueryClient();
  const invite = useReferrals().data?.invite;
  const open = invite?.state === 'STEPS';
  const levelled = km >= REFERRAL.friendLevel;
  // The step was taken here, a moment ago: the server's word on it is asked for at once.
  const unheard = open && levelled && invite.level < REFERRAL.friendLevel;
  useEffect(() => { if (unheard) void queries.invalidateQueries({ queryKey: keys.referrals }); }, [unheard, queries]);
  if (!open && invite?.state !== 'READY') return null;
  const ready = !open;
  const done = ready ? 2 : Number(invite.mail) + Number(levelled);
  return <StatusChip glyph="crate" art={artIconSrc('gift')} tone={ready ? 'good' : 'info'} value={`${String(done)}/2`} onPress={onOpen}
    label={invite.name === null ? t('invite.mineGone') : t('invite.from', { name: invite.name })} />;
}
