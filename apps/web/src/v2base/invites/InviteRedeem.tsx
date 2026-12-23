import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../api/context.js';
import { keys } from '../../api/keys.js';
import { onInvite, redeemInvite } from '../../lib/invite.js';
import { useToast } from '../../ui/Toast.js';

/** A commander is in the game: the friend's code this device kept goes to the server, whichever door they came through. */
export function InviteRedeem() {
  const { t } = useTranslation();
  const api = useApi();
  const queries = useQueryClient();
  const toast = useToast();
  useEffect(() => {
    const redeem = (): void => {
      void redeemInvite(api).then((answer) => {
        if (answer === 'refused') toast(t('errors.INVITE_REFUSED'), 'warn');
        else if (answer) queries.setQueryData(keys.referrals, answer);
      });
    };
    redeem();
    return onInvite(redeem);
  }, [api, queries, t, toast]);
  return null;
}
