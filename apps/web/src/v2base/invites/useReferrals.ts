import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../../api/context.js';
import { keys } from '../../api/keys.js';
import { REFERRAL } from '@astera/rules';
import type { Referrals } from '../../api/referralSchemas.js';
import { inviteSeal } from '../../lib/invite.js';

const READ_AGAIN_MS = 5 * 60_000;
/** A friend's steps move without a word to this device: while some are open the list is read now and then, for the gift key's count. */
export function readInvitesEvery(view: Referrals | undefined): number | false {
  if (!view) return false;
  const awaited = view.code !== null && view.taken < REFERRAL.tiers.length;
  return awaited || view.invite?.state === 'STEPS' || view.invite?.state === 'REVIEW' ? READ_AGAIN_MS : false;
}

/** This server has invites open. */
export function useInvitesOpen(): boolean {
  const api = useApi();
  return useQuery({ queryKey: keys.authCapabilities, queryFn: () => api.authCapabilities(), staleTime: Infinity }).data?.referrals === true;
}

/** The commander's invites. Where the server has invites closed nothing is asked and `data` stays undefined. */
export function useReferrals() {
  const api = useApi();
  return useQuery({
    queryKey: keys.referrals, queryFn: () => api.referrals(inviteSeal()), enabled: useInvitesOpen(), staleTime: 30_000,
    refetchInterval: (query) => readInvitesEvery(query.state.data),
  });
}

export function useInviteActions() {
  const api = useApi();
  const queries = useQueryClient();
  const settle = (view: Referrals): void => { queries.setQueryData(keys.referrals, view); };
  return {
    openCode: useMutation({ mutationFn: () => api.openInviteCode(), onSuccess: settle }),
    accept: useMutation({ mutationFn: (code: string) => api.acceptInvite(code, inviteSeal()), onSuccess: settle }),
    claim: useMutation({
      mutationFn: (id: string) => api.claimInvite(id),
      onSuccess: (result) => {
        settle(result.referrals);
        void queries.invalidateQueries({ queryKey: keys.v2Base });
        if (result.granted.cosmeticId !== undefined) {
          void queries.invalidateQueries({ queryKey: keys.skins });
          void queries.invalidateQueries({ queryKey: keys.galaxy });
        }
      },
      // Taken on another device, or judged since: the list shows what is true now.
      onError: () => { void queries.invalidateQueries({ queryKey: keys.referrals }); },
    }),
  };
}
