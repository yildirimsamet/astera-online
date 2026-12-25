import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import { useClanBadge } from '../api/queries.js';
import type { MockFight } from './baseGame.js';
import { challengeSession, mockDoor } from './battleDoor.js';
import { BattleScreen } from './LiveRaidScreen.js';
import { beginBattle, commitPlan, confirmSide, type LiveRaid } from './liveRaid.js';
import { PracticeRaidScreen } from './PracticeRaidScreen.js';
import type { Refusal } from './useBaseCommand.js';

/** A battle with nothing at stake, over everything (C3): fought by the raid's own screen, or practised on the phone alone. */
export function MockBattle({ fight, onRefused, onDone }: { fight: MockFight; onRefused: (r: Refusal) => void; onDone: () => void }) {
  return fight.kind === 'PRACTICE' ? <ChallengePractice fight={fight} onDone={onDone} /> : <Fought fight={fight} onRefused={onRefused} onDone={onDone} />;
}

type Practice = Extract<MockFight, { kind: 'PRACTICE' }>;

function Fought({ fight, onRefused, onDone }: { fight: Exclude<MockFight, Practice>; onRefused: (r: Refusal) => void; onDone: () => void }) {
  const api = useApi();
  const client = useQueryClient();
  const door = useMemo(() => mockDoor(api, fight, () => client.fetchQuery({ queryKey: keys.v2Challenge, queryFn: () => api.v2Challenge(), staleTime: 0, retry: false })), [api, client, fight]);
  return <BattleScreen door={door} onRefused={onRefused} onDone={onDone} />;
}

/** As often as the player likes: nothing goes to the server and none of the week's attacks is touched. */
function ChallengePractice({ fight: { view: { setup }, pick }, onDone }: { fight: Practice; onDone: () => void }) {
  const membership = useClanBadge().data?.membership ?? null;
  const [run, setRun] = useState<{ n: number; last: LiveRaid | null }>({ n: 0, last: null });
  const session = () => {
    const s = challengeSession(setup, pick);
    if (run.last) {
      s.side = run.last.side;
      confirmSide(s);
      s.places = [...run.last.places];
      s.chosenType = null;
    }
    return s;
  };
  /** The very battle the server fights for an attack that counts. */
  const start = (s: LiveRaid) => {
    if (!commitPlan(s)) return;
    beginBattle(s, { seed: setup.seed, layout: [...setup.layout], garrisons: setup.held.map((h) => ({ buildingId: h.buildingId, ships: [...h.ships] })), formation: setup.formation });
  };
  return (
    <PracticeRaidScreen key={run.n} session={session} start={start} lessons={false} clan={membership ? { tag: membership.tag } : null}
      onAgain={(last) => { setRun(({ n }) => ({ n: n + 1, last })); }} onDone={onDone} />
  );
}
