import {
  MEYDAN, mindScenarioField, stepField,
  type FieldEvent, type FieldNote, type FieldState, type MindScenario,
} from '@astera/rules/siege2d';

/**
 * THE FIELD AI LAB'S RECORDER (docs/savas-zekasi-plani-2026-12-16.md F0b). The real field engine plays a scenario once
 * with its trace on; every tick is kept so the lab can scrub, step and replay without simulating again.
 */
export interface LabShipInfo {
  ship: FieldState['ships'][number]['ship'];
  team: FieldState['ships'][number]['team'];
  radius: number; range: number; near: number; taunts: boolean; barrierMax: number;
  /** A Guardian's dome reach (G3); 0 for a ship with a front barrier or none. */
  dome: number;
  move: string; pick: string; fleetIdx: number;
}
export interface LabShipFrame {
  x: number; y: number; face: number; vx: number; vy: number;
  hp: number; maxHp: number; barrier: number; alive: boolean;
  target: number; ward: number; jammed: number; stealth: number; shredded: number;
}
export interface LabFrame { tick: number; ships: LabShipFrame[]; events: FieldEvent[] }
export interface LabRecord {
  scenario: MindScenario; seed: number; ticks: number; winner: FieldState['winner'];
  ships: LabShipInfo[]; frames: LabFrame[]; notes: FieldNote[];
}

const snap = (s: FieldState, events: FieldEvent[]): LabFrame => ({
  tick: s.tick,
  events,
  ships: s.ships.map((u) => ({
    x: u.x, y: u.y, face: u.face, vx: u.vx, vy: u.vy, hp: u.hp, maxHp: u.maxHp, barrier: u.barrier, alive: u.alive,
    target: u.target, ward: u.ward, jammed: u.jammed, stealth: u.stealth, shredded: u.shredded,
  })),
});

export function recordScenario(scenario: MindScenario, seed: number): LabRecord {
  const s = mindScenarioField(scenario, seed, { trace: true });
  const frames: LabFrame[] = [snap(s, [])];
  while (!s.finished && s.tick < MEYDAN.maxSeconds * MEYDAN.tickRate) {
    stepField(s);
    frames.push(snap(s, s.events));
  }
  return {
    scenario, seed, ticks: frames.length - 1, winner: s.winner, frames, notes: s.trace ?? [],
    ships: s.ships.map((u) => ({
      ship: u.ship, team: u.team, radius: u.radius, range: u.range, near: u.near, taunts: u.taunts, barrierMax: u.barrierMax, dome: u.dome,
      move: u.move, pick: u.pick, fleetIdx: u.fleetIdx,
    })),
  };
}

/** The frame at `tick`, clamped to the battle. */
export function frameAt(r: LabRecord, tick: number): LabFrame {
  return r.frames[Math.max(0, Math.min(r.ticks, Math.round(tick)))]!;
}

/** One ship's choices up to `tick`, oldest first. */
export function notesFor(r: LabRecord, ship: number, tick: number): FieldNote[] {
  return r.notes.filter((n) => n.ship === ship && n.tick <= tick);
}

const wrap = (d: number): number => { let x = d; while (x > Math.PI) x -= 2 * Math.PI; while (x < -Math.PI) x += 2 * Math.PI; return x; };

/** A ship's nose reversals and choice changes up to `tick`: the lab's jitter readout. */
export function shipCounters(r: LabRecord, ship: number, tick: number): { noseFlips: number; choices: number } {
  const end = Math.max(0, Math.min(r.ticks, tick));
  let flips = 0, last = 0;
  for (let t = 1; t <= end; t++) {
    const a = r.frames[t - 1]!.ships[ship]!, b = r.frames[t]!.ships[ship]!;
    if (!b.alive) break;
    const d = wrap(b.face - a.face);
    const turn = Math.abs(d) > 1e-4 ? Math.sign(d) : 0;
    if (turn !== 0 && last !== 0 && turn !== last) flips++;
    if (turn !== 0) last = turn;
  }
  return { noseFlips: flips, choices: notesFor(r, ship, end).length };
}
