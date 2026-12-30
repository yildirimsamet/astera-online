/**
 * THE TEACHING BATTLES, MEASURED (v2 growth phase 11). Every lesson fought by the two players of
 * `packages/rules/test/lessonPlays.ts`: the thoughtless one (standard line-up, first side, no order, no capsule) and the
 * learner (the same but for the lesson's one thing), with the ships shifted a little between runs.
 *
 *   node tools/heavy.mjs node_modules/.bin/tsx tools/lesson-difficulty.ts [--runs=100] [--sides] [id...]
 *
 * The second line is the same careless player with the ships set down by hand, all in one row and a row a card, as a phone
 * has no standard line-up. The third is what the lost battle's result would name as its moment: it has to point at the
 * lesson's own thing. `--sides` adds the thoughtless player on each of the four sides. One process, no database, a few minutes.
 */
import { BASE_SIDES, BATTLE_ENGINE, LESSON_IDS, battleResult, stepBattle, type LessonId } from '../packages/rules/src/siege2d/index.js';
import { HANDS, LEARNER, THOUGHTLESS, begin, played, type Play } from '../packages/rules/test/lessonPlays.js';
import { newTally, siegeBefore, storyTold, tallyField, tallySiege } from '../apps/web/src/v2base/fieldStory.js';

const args = process.argv.slice(2);
const runs = Number(args.find((a) => a.startsWith('--runs='))?.slice(7) ?? 100);
const named = args.filter((a) => !a.startsWith('--'));
const ids = LESSON_IDS.filter((id) => named.length === 0 || named.includes(id));
if (!(runs > 0) || named.some((n) => !LESSON_IDS.some((id) => id === n))) throw new Error(`--runs above 0 and any of: ${LESSON_IDS.join(', ')}`);

function measure(id: LessonId, play: Play): { passed: number; seconds: number } {
  const all = Array.from({ length: runs }, (_, run) => played(id, play, run));
  return { passed: (100 * all.filter((r) => r.stars > 0).length) / runs, seconds: all.map((r) => r.ticks / 30).sort((a, b) => a - b)[Math.floor(runs / 2)]! };
}

/** What the result of this one battle names, as the screen reads it. */
function moment(id: LessonId, run: number): string {
  const { battle: b } = begin(id, THOUGHTLESS, run), tally = newTally();
  while (!b.finished) {
    const was = b.phase === 'SIEGE' ? siegeBefore(b.siege) : null;
    stepBattle(b);
    if (was) tallySiege(tally, b.tick, was, b.siege); else tallyField(tally, b.tick, b.field.events, b.field.ships);
  }
  const { stars } = battleResult(b), told = storyTold({ tally, fleet: b.fleet }, 'ATTACK', stars).moment;
  return stars > 0 ? 'passed' : told ? `${told.team} lost ${String(told.lost)} ${told.ship ?? 'ships'} to ${told.by ?? 'several'}` : 'none';
}

const pct = (n: number): string => `${n.toFixed(0)} %`.padStart(6);
console.log(`engine ${BATTLE_ENGINE}, ${String(runs)} runs each`);
for (const id of ids) {
  const plain = measure(id, THOUGHTLESS), learnt = measure(id, LEARNER[id]);
  console.log(`${plain.passed <= 30 && learnt.passed >= 85 ? 'PASS' : 'FAIL'}  ${id.padEnd(14)} thoughtless ${pct(plain.passed)} ${plain.seconds.toFixed(0)} s   learner ${pct(learnt.passed)} ${learnt.seconds.toFixed(0)} s`);
  console.log(`      thoughtless by hand: ${Object.entries(HANDS).map(([hand, play]) => `${hand} ${pct(measure(id, play).passed).trim()}`).join(', ')}`);
  const seen = new Map<string, number>();
  for (let run = 0; run < Math.min(runs, 10); run++) { const m = moment(id, run); seen.set(m, (seen.get(m) ?? 0) + 1); }
  console.log(`      lost: ${[...seen].map(([m, n]) => `${String(n)}× ${m}`).join(', ')}`);
  if (args.includes('--sides')) console.log(`      thoughtless by side: ${BASE_SIDES.map((side) => `${side} ${pct(measure(id, { side }).passed).trim()}`).join(', ')}`);
}
