import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { nextWordId } from '../game-ui/index.js';
import { canStream, gripShip, lineUpHeight, offLimits, onChosenField, streamAt, tapBattle, type TapAnswer } from './battleTouch.js';
import type { Hands, Point } from './CameraRig.js';
import { Hush } from './dropFeel.js';
import { moveChosen, type LiveRaid } from './liveRaid.js';
import { refusalKey } from './names.js';
import { atHeight } from './cameraView.js';
import { FIELD } from './terrain.js';

/** Scene units to base tiles. */
const tiles = (at: Point): { x: number; y: number } => ({ x: at.wx + FIELD, y: at.wz + FIELD });
/** The finger's line of sight: the ground point under it at a given flying height. */
const sightOf = (at: Point) => (height: number): { x: number; y: number } => tiles({ ...at, ...atHeight(at, height, at.eye) });

/**
 * A FINGER ON THE BATTLE (GF-03 every input answers at once; meydan plan 2026-12-06, owner 2026-12-07). Choosing, a
 * tap on a field asks about it; lining up, a tap or a held (and moving) finger puts ships of the card on the strip,
 * a tap chooses a placed ship (again: its type) and a drag moves it with the others chosen; fighting, a tap chooses
 * a ship, sends the chosen at a building or throws the chosen capsule. What cannot be done says why once.
 */
export function useBattleTouch(session: () => LiveRaid | null, onTouched: (answer: TapAnswer) => void): {
  hands: Hands; word: { id: number; text: string } | null; say: (code: string) => void; barred: () => void;
} {
  const { t } = useTranslation();
  const hush = useMemo(() => new Hush(), []);
  const [word, setWord] = useState<{ id: number; text: string } | null>(null);
  const touched = useRef(onTouched);
  touched.current = onTouched;
  const gripped = useRef<number | null>(null);
  const say = useCallback((code: string) => {
    if (!hush.heard(code, performance.now())) return;
    playSound('refuse');
    haptic('warn');
    setWord({ id: nextWordId(), text: t(`base2.refuse.${refusalKey(code)}`, { km: '' }) });
  }, [hush, t]);
  /** A ship was put where none may stand: why, and my strip shows where it may (design audit A8). */
  const barred = useCallback(() => {
    const s = session();
    if (s) s.stripAsked = (s.stripAsked ?? 0) + 1;
    say('NOT_HERE');
  }, [session, say]);
  const hands = useMemo((): Hands => ({
    tap: (at) => {
      const s = session();
      if (!s) return;
      const { x, y } = tiles(at);
      const off = offLimits(s, x, y, sightOf(at));
      const answer = tapBattle(s, x, y, sightOf(at));
      if (off) { barred(); touched.current(answer); return; }
      if (answer.did === 'NONE') { if (answer.why) say(answer.why); return; }
      playSound(answer.did === 'CAPSULE' ? 'launch' : 'tick');
      haptic('tap');
      setWord(null);
      touched.current(answer);
    },
    grip: (at) => {
      const s = session();
      gripped.current = s ? gripShip(s, sightOf(at)) : null;
      if (gripped.current !== null) haptic('tap');
      return gripped.current !== null;
    },
    drag: (at) => {
      const s = session();
      const k = gripped.current;
      if (!s || k === null) return;
      // The grabbed hull stays under the finger, so its place is the hull-height point.
      const { x, y } = sightOf(at)(lineUpHeight(s, k));
      const f = onChosenField(s, x, y);
      // Over another ship or off the strip they are held in red (`dragged`), and the last good place waits for them.
      if (moveChosen(s, k, Math.round(f.x * 10) / 10, Math.round(f.y * 10) / 10)) touched.current({ did: 'CHOSEN' });
    },
    drop: () => {
      const s = session();
      if (s?.dragged) { s.dragged = null; playSound('tap'); }
      if (gripped.current !== null) haptic('tap');
      gripped.current = null;
    },
    canStream: (at) => {
      const s = session();
      const { x, y } = tiles(at);
      return s !== null && canStream(s, x, y, sightOf(at));
    },
    stream: (at) => {
      const s = session();
      const { x, y } = tiles(at);
      if (!s || !streamAt(s, x, y)) return;
      playSound('tick');
      haptic('tap');
      touched.current({ did: 'PLACED' });
    },
  }), [session, say, barred]);
  return { hands, word, say, barred };
}
