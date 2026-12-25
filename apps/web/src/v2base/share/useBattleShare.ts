import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { BattleShare } from '../../api/battleShareSchemas.js';
import { useApi } from '../../api/context.js';
import { keys } from '../../api/keys.js';
import { serverNow } from '../../lib/clock.js';

/** A post is looked at within a minute or so of its day being over; before that, nothing changes on its own. */
const SOON_MS = 60_000, LATER_MS = 10 * 60_000;
function readEvery(share: BattleShare | undefined): number | false {
  if (!share?.waiting) return false;
  return Math.min(LATER_MS, Math.max(SOON_MS, share.waiting.dueAt.getTime() - serverNow()));
}

/** The commander's weekly share. Where the server has it closed nothing is asked and `data` stays undefined. */
export function useBattleShare() {
  const api = useApi();
  const queries = useQueryClient();
  const open = useQuery({ queryKey: keys.authCapabilities, queryFn: () => api.authCapabilities(), staleTime: Infinity }).data?.battleShare === true;
  return useQuery({
    queryKey: keys.battleShare,
    queryFn: async () => {
      const share = await api.battleShare();
      // The gems are in already: the counter under their delivery has to hold them too.
      if (share.unseen) await queries.refetchQueries({ queryKey: keys.v2Base });
      return share;
    },
    enabled: open, staleTime: 30_000, refetchInterval: (query) => readEvery(query.state.data),
  });
}
