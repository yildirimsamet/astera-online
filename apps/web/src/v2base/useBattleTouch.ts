import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { gripShip, onChosenField, tapBattle, type TapAnswer } from './battleTouch.js';
import type { Hands, Point } from './CameraRig.js';
import { Hush } from './dropFeel.js';
import { moveShip, type LiveRaid } from './liveRaid.js';
import { refusalKey } from './names.js';
import { FIELD } from './terrain.js';

/** Scene units to base tiles. */
const tiles = (at: Point): { x: number; y: number } => ({ x: at.wx + FIELD, y: at.wz + FIELD });

/**
 * A FINGER ON THE BATTLE (GF-03 every input answers at once; meydan plan 2026-12-06). Scouting, a tap on another
 * field moves the attack there and a ship is dragged to another place in its strip; fighting, a tap chooses a ship,
 * sends the chosen at a building or throws the chosen capsule. What cannot be done says why once, over the field.
 */
export function useBattleTouch(session: () => LiveRaid | null, onTouched: (answer: TapAnswer) => void): {
  hands: Hands; word: { id: number; text: string } | null; say: (code: string) => void;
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
    setWord((was) => ({ id: (was?.id ?? 0) + 1, text: t(`base2.refuse.${refusalKey(code)}`, { km: '' }) }));
  }, [hush, t]);
  const hands = useMemo((): Hands => ({
    tap: (at) => {
      const s = session();
      if (!s) return;
      const { x, y } = tiles(at);
      const answer = tapBattle(s, x, y);
      if (answer.did === 'NONE') { if (answer.why) say(answer.why); return; }
      playSound(answer.did === 'CAPSULE' ? 'launch' : 'tick', { key: 'battle-touch' });
      haptic('tap');
      setWord(null);
      touched.current(answer);
    },
    grip: (at) => {
      const s = session();
      const { x, y } = tiles(at);
      gripped.current = s ? gripShip(s, x, y) : null;
      if (gripped.current !== null) haptic('tap');
      return gripped.current !== null;
    },
    drag: (at) => {
      const s = session();
      const k = gripped.current;
      if (!s || k === null) return;
      const { x, y } = tiles(at);
      const f = onChosenField(s, x, y);
      // A place that would sit on another ship or leave the strip is passed over: the ship waits at the last good one.
      if (moveShip(s, k, Math.round(f.x * 10) / 10, Math.round(f.y * 10) / 10)) touched.current({ did: 'CHOSEN' });
    },
    drop: () => {
      if (gripped.current !== null) haptic('tap');
      gripped.current = null;
    },
  }), [session, say]);
  return { hands, word, say };
}
