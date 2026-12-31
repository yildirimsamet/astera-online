// @vitest-environment jsdom
import { useEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { sampleKm5Base, sampleShips } from '@astera/rules/siege2d';

/** What the screen handed the scene, draw by draw. */
interface Scene { speed: number; onFrame: (moments: readonly never[]) => void }
const scene: Scene[] = [];
let late = false;
vi.mock('../src/v2base/BaseScene.js', () => ({ BaseScene: ({ children }: { children?: ReactNode }) => <>{children}</> }));
vi.mock('../src/v2base/SiegeLayer.js', () => ({ SiegeLayer: (p: Scene) => { scene.push(p); return null; } }));
vi.mock('../src/v2base/PracticeBattleCoach.js', () => ({ BattleTargetProjector: () => null, PracticeBattleCoach: () => null }));
vi.mock('../src/v2base/formationDrag.js', async (original) => ({ ...(await original<object>()), BattleDropProjector: () => null, FormationDragGhost: () => null }));
// The scene is a React root of its own: a frame of it may still call the last draw's `onFrame` once the lesson's effect
// has run and before the screen draws again. This hook's effect runs right there.
vi.mock('../src/lib/battleMusic.js', () => ({
  useBattleMusic: () => { useEffect(() => { if (late && scene.at(-1)?.speed === 0) { late = false; scene[0]!.onFrame([]); } }); },
}));

import '../src/i18n/index.js';
import { PracticeRaidScreen } from '../src/v2base/PracticeRaidScreen.js';
import { advanceLive, beginBattle, chooseType, focusAt, scoutSession, selectCapsule, throwAt, type LiveRaid } from '../src/v2base/liveRaid.js';
import { commitWhole } from './wholeFleet.js';

const layout = sampleKm5Base();
const settle = () => new Promise((done) => { setTimeout(done, 60); });
const STEP = 1000 / 30;

function begun(garrison: boolean): LiveRaid {
  const s = scoutSession({ raidId: 'practice', layout, fleet: [...sampleShips('SWARM', 3, 4), ...sampleShips('SHIELD', 3, 6)], capsules: { RAGE: 1, MEND: 1 } });
  commitWhole(s);
  beginBattle(s, { seed: 1, layout, garrisons: garrison ? [{ buildingId: 'fh1', ships: [...sampleShips('BULWARK', 3, 4), ...sampleShips('SNIPER', 3, 2)] }] : [], formation: 'STANDARD' });
  return s;
}

/** On the field, just as its lesson is due; `ordered`: the player sent ships at a foe before it. */
function atFieldLesson(ordered: boolean): LiveRaid {
  const s = begun(true);
  advanceLive(s, STEP);
  if (ordered) {
    chooseType(s, 'SWARM');
    expect(focusAt(s, s.battle!.field.ships.find((u) => u.team === 'DEFENSE' && u.ship === 'SNIPER')!.idx)).not.toBeNull();
  }
  while (s.battle!.tick < 101) advanceLive(s, STEP);
  expect(s.battle!.phase).toBe('FIELD');
  return s;
}

/** In the siege, just as its lesson is due; `thrown`: the player threw a capsule before it. */
function atSiegeLesson(thrown: boolean): LiveRaid {
  const s = begun(false);
  while (s.battle!.phase === 'FIELD') advanceLive(s, STEP);
  if (thrown) {
    selectCapsule(s, 'RAGE');
    expect(throwAt(s, 20, 20)).toMatchObject({ ok: true });
  }
  while (s.battle!.tick - s.battle!.siegeAt < 365) advanceLive(s, STEP);
  return s;
}

/** The speeds the scene was given once a frame came in, the last one the battle's now. */
async function speeds(session: LiveRaid, lateFrame: boolean): Promise<number[]> {
  scene.length = 0;
  late = lateFrame;
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  root.render(<PracticeRaidScreen session={() => session} onDone={() => undefined} />);
  await settle();
  scene[0]!.onFrame([]);
  await settle();
  root.unmount();
  return scene.map((p) => p.speed);
}

describe('the first battle\'s lessons stop the battle only for what the player has not done yet (docs/gemi-zekasi-incelemesi-2026-12-22.md)', () => {
  it.each([false, true])('a focus order already given: the field lesson never stops it, a late frame or not (%s)', async (lateFrame) => {
    expect(await speeds(atFieldLesson(true), lateFrame)).not.toContain(0);
  });
  it.each([false, true])('a capsule already thrown: the siege lesson never stops it, a late frame or not (%s)', async (lateFrame) => {
    expect(await speeds(atSiegeLesson(true), lateFrame)).not.toContain(0);
  });
  it('nothing done yet: each lesson stops the battle and waits', async () => {
    expect((await speeds(atFieldLesson(false), false)).at(-1)).toBe(0);
    expect((await speeds(atSiegeLesson(false), false)).at(-1)).toBe(0);
  });
});
