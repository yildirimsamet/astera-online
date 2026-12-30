import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { battleResult, lessonSetup, type ChallengeSetup, type LessonId } from '@astera/rules/siege2d';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import { useSkins } from '../api/queries.js';
import { useToast } from '../ui/Toast.js';
import type { MockFight } from './baseGame.js';
import { challengeSession, mockDoor } from './battleDoor.js';
import { keepWon, lessonSession, waitingWon, wonBefore, wonFight } from './lessonModel.js';
import { BattleScreen } from './LiveRaidScreen.js';
import { beginBattle, commitPlan, confirmSide, type LiveRaid } from './liveRaid.js';
import { PracticeRaidScreen } from './PracticeRaidScreen.js';
import type { Refusal } from './useBaseCommand.js';
import { homePlanet, lessonsRead, useRefusedWin } from './useLessons.js';

/** A battle with nothing at stake, over everything (C3): fought by the raid's own screen, or practised on the phone alone. */
export function MockBattle({ fight, onRefused, onDone }: { fight: MockFight; onRefused: (r: Refusal) => void; onDone: () => void }) {
  if (fight.kind === 'LESSON') return <LessonBattle id={fight.id} onDone={onDone} />;
  return fight.kind === 'PRACTICE' ? <ChallengePractice fight={fight} onDone={onDone} /> : <Fought fight={fight} onRefused={onRefused} onDone={onDone} />;
}

type Practice = Extract<MockFight, { kind: 'PRACTICE' }>;

function Fought({ fight, onRefused, onDone }: { fight: Exclude<MockFight, Practice | { kind: 'LESSON' }>; onRefused: (r: Refusal) => void; onDone: () => void }) {
  const api = useApi();
  const client = useQueryClient();
  const door = useMemo(() => mockDoor(api, fight, () => client.fetchQuery({ queryKey: keys.v2Challenge, queryFn: () => api.v2Challenge(), staleTime: 0, retry: false })), [api, client, fight]);
  return <BattleScreen door={door} onRefused={onRefused} onDone={onDone} />;
}

/** As often as the player likes: nothing goes to the server and none of the week's attacks is touched. */
function ChallengePractice({ fight: { view: { setup }, pick }, onDone }: { fight: Practice; onDone: () => void }) {
  return <OnThePhone setup={setup} open={() => challengeSession(setup, pick)} onDone={onDone} />;
}

/** A teaching battle (v2 growth phase 11): lost, it is nobody's business; won, the server hears of it and fights it again. */
function LessonBattle({ id, onDone }: { id: LessonId; onDone: () => void }) {
  const { t } = useTranslation();
  const api = useApi();
  const client = useQueryClient();
  const say = useToast();
  const onRefused = useRefusedWin();
  const tell = (fought: LiveRaid, endTick?: number): void => {
    const fight = fought.battle && battleResult(fought.battle).stars > 0 ? wonFight(fought, endTick) : null;
    const planetId = homePlanet(client);
    if (!fight || planetId === undefined || wonBefore(client.getQueryData(keys.v2Lessons), id)) return;
    keepWon(planetId, id, fight);
    void client.fetchQuery({ ...lessonsRead(api, client, onRefused), staleTime: 0, retry: false }).catch(() => undefined)
      .then(() => { if (waitingWon(planetId).includes(id)) say(t('base2.lessons.later'), 'info'); });
  };
  return <OnThePhone setup={lessonSetup(id)} open={() => lessonSession(id)} sideAgain onFought={tell} onDone={onDone} />;
}

/** A battle of a known setup, fought here and again as often as one likes; "again" starts from the line-up just fought, `sideAgain` with the side asked for anew. */
function OnThePhone({ setup, open, sideAgain = false, onFought, onDone }: {
  setup: Pick<ChallengeSetup, 'seed' | 'layout' | 'held' | 'formation'>; open: () => LiveRaid; sideAgain?: boolean; onFought?: (fought: LiveRaid, endTick?: number) => void; onDone: () => void;
}) {
  const clanFlag = useSkins().data?.clanFlagId ?? null;
  const [run, setRun] = useState<{ n: number; last: LiveRaid | null }>({ n: 0, last: null });
  const session = () => {
    const s = open();
    if (run.last) {
      if (!sideAgain) { s.side = run.last.side; confirmSide(s); }
      s.places = [...run.last.places];
      s.chosenType = null;
    }
    return s;
  };
  /** The very battle the server fights for one that counts. */
  const start = (s: LiveRaid) => {
    if (!commitPlan(s)) return;
    beginBattle(s, { seed: setup.seed, layout: [...setup.layout], garrisons: setup.held.map((h) => ({ buildingId: h.buildingId, ships: [...h.ships] })), formation: setup.formation });
  };
  return (
    <PracticeRaidScreen key={run.n} session={session} start={start} lessons={false} clanFlag={clanFlag} {...(onFought ? { onFought } : {})}
      onAgain={(last) => { setRun(({ n }) => ({ n: n + 1, last })); }} onDone={onDone} />
  );
}
