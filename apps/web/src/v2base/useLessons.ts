import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { LessonId } from '@astera/rules/siege2d';
import type { Api } from '../api/client.js';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { BaseViewWire } from '../api/v2Schemas.js';
import { useToast } from '../ui/Toast.js';
import { sendWon, waitingWon, type Lesson } from './lessonModel.js';

export const homePlanet = (qc: QueryClient): string | undefined => qc.getQueryData<BaseViewWire>(keys.v2Base)?.planetId;

/**
 * The list, with every win still on this phone told first: what is read is what the server knows of all of them. A win it
 * does not hear waits on and never keeps the list away; one it refuses is gone, and `onRefused` says so.
 */
export const lessonsRead = (api: Pick<Api, 'v2Lessons' | 'v2PassLesson'>, qc: QueryClient, onRefused: () => void) => ({
  queryKey: keys.v2Lessons,
  queryFn: async () => {
    const planetId = homePlanet(qc);
    if (planetId !== undefined && (await sendWon(api, planetId)).length > 0) onRefused();
    return api.v2Lessons();
  },
});

/** The player saw a victory that does not count (an engine changed in between): said once, as the win is gone from the phone. */
export function useRefusedWin(): () => void {
  const { t } = useTranslation();
  const say = useToast();
  return () => { say(t('base2.lessons.refused'), 'error'); };
}

/** How often a win that waits is offered to the server again. */
const AGAIN_MS = 15_000;
/** The teaching battles (v2 growth phase 11). While a win waits the list is asked for again and again, and with it the win goes out. */
export function useLessons(enabled = true) {
  const api = useApi();
  const qc = useQueryClient();
  const onRefused = useRefusedWin();
  const waits = (): boolean => waitingWon(homePlanet(qc)).length > 0;
  return useQuery({ ...lessonsRead(api, qc, onRefused), enabled, staleTime: () => (waits() ? 0 : 60_000), refetchInterval: () => (waits() ? AGAIN_MS : false) });
}

/**
 * Take a won lesson's reward. A lost answer may have paid: the balance and the list are read again either way. What the answer
 * does is given here, not with the press: the row that asked may be drawn anew before it comes.
 */
export function useClaimLesson(on: { paid: (id: LessonId, reward: Lesson['reward']) => void; refused: (error: Error) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: LessonId) => api.v2ClaimLesson(id),
    networkMode: 'always',
    onSuccess: ({ granted }, id) => { on.paid(id, granted); },
    onError: on.refused,
    onSettled: () => { for (const queryKey of [keys.v2Base, keys.v2Lessons]) void qc.invalidateQueries({ queryKey }); },
  });
}
