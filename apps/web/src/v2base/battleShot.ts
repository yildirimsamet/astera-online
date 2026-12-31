import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LAST_KILL } from './battleTime.js';
import { battleSprites, fieldFrame, liftoffFrame, lineUpFrame, siegeFrame, type Frame } from './battleView.js';
import type { Focus } from './CameraRig.js';
import type { Clear } from './cameraView.js';
import type { LiveRaid } from './liveRaid.js';
import { escortFrame, fleeFrame, motherSpot } from './motherShip.js';
import { liftoffDue } from './rocket.js';
import { FIELD } from './terrain.js';

/** The times the battle moves the camera by itself; after each it is the player's (owner 2026-12-09 R5, the liftoff 2026-12-22). `ESCORT` opens a pirate fleet's battle. */
export type Shot = 'ESCORT' | 'LINE_UP' | 'FIELD' | 'SIEGE' | 'LIFTOFF';

/** What the battle's HUD covers now, as it is laid out: its rows differ by stage, fleet, capsules and the phone's own insets. */
export function hudClear(height: number): Clear {
  // The clock's column, not the whole top row: the haul's list only takes a corner. Before the battle both are one plate.
  const clock = document.querySelector('.v2-battle__top[data-row], .v2-battle__clock')?.getBoundingClientRect();
  const foot = document.querySelector('.v2-battle__foot')?.getBoundingClientRect();
  return { top: clock?.height ? clock.bottom : 0, bottom: foot?.height ? height - foot.top : 0 };
}

/** Between the clock and the cards, the two that span the screen: the field's middle is here (owner 2026-12-31). */
export function betweenBars(height: number): Clear {
  const cards = document.querySelector('.v2-battle__foot .gk-deckband')?.getBoundingClientRect();
  const clear = hudClear(height);
  return cards?.height ? { ...clear, bottom: height - cards.top } : clear;
}

function frameOf(live: LiveRaid, shot: Shot): Frame | null {
  const size = { width: window.innerWidth, height: window.innerHeight };
  const clear = hudClear(size.height);
  if (shot === 'ESCORT') return escortFrame(live, size, clear);
  if (shot === 'LINE_UP') return lineUpFrame(live.side, size, clear, [...battleSprites(live).filter((u) => u.team === 'DEFENSE'), ...(live.fieldOnly ? [motherSpot(live)] : [])]);
  if (!live.battle) return null;
  if (shot === 'LIFTOFF') return live.fieldOnly ? fleeFrame(live, size) : liftoffFrame(live.battle, size);
  // Given up while the siege was being named: the camera is the rocket's by now.
  if (liftoffDue(live)) return null;
  return shot === 'FIELD' ? fieldFrame(live.battle, size, clear, betweenBars(size.height)) : siegeFrame(live.battle, size, clear);
}

/**
 * Calls the camera for a stage of the battle. It is aimed once the stage's own HUD is on the screen, before the frame is
 * painted, so what it frames is what that HUD leaves clear.
 */
export function useBattleShot(session: () => LiveRaid | null, aim: (focus: Focus) => void): (shot: Shot) => void {
  const [called, setCalled] = useState<{ shot: Shot } | null>(null);
  const now = useRef({ session, aim });
  now.current = { session, aim };
  useLayoutEffect(() => {
    const live = now.current.session();
    const frame = called && live && frameOf(live, called.shot);
    if (frame) now.current.aim({ x: frame.x - FIELD, z: frame.y - FIELD, zoom: frame.zoom });
  }, [called]);
  return useCallback((shot) => { setCalled({ shot }); }, []);
}

/**
 * The battle is over and the cargo rocket `leaves`: once the last blast has played slowly (`LAST_KILL`) the camera goes to
 * the rocket as it lifts off, and stops there; it does not follow it up (owner 2026-12-22).
 */
export function useLiftoffShot(leaves: boolean, shoot: (shot: Shot) => void): void {
  useEffect(() => {
    if (!leaves) return;
    const timer = window.setTimeout(() => { shoot('LIFTOFF'); }, LAST_KILL.seconds * 1000);
    return () => { window.clearTimeout(timer); };
  }, [leaves, shoot]);
}
