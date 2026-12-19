import { describe, expect, it } from 'vitest';
import { DOME, MIND_SCENARIOS } from '@astera/rules/siege2d';
import { frameAt, notesFor, recordScenario, shipCounters } from '../src/fieldai-lab/fieldAiRecord.js';

/**
 * THE FIELD AI LAB'S RECORDER (docs/savas-zekasi-plani-2026-12-16.md F0b): a scenario plays once and every tick is kept,
 * so the lab scrubs back and forth instantly and shows, for any ship, what it chose and why.
 */
const scenario = MIND_SCENARIOS.find((s) => s.id === 'heal-share')!;

describe('field AI lab recorder', () => {
  it('keeps a Guardian\'s dome reach, so the lab draws the dome it holds (G3); other ships hold none', () => {
    const rec = recordScenario(MIND_SCENARIOS.find((x) => x.id === 'guard-cover')!, 1);
    expect(rec.ships.filter((u) => u.ship === 'GUARDIAN').map((u) => u.dome)).toEqual([DOME.radius]);
    expect(rec.ships.filter((u) => u.ship !== 'GUARDIAN').every((u) => u.dome === 0)).toBe(true);
  });
  it('keeps every tick from the line-up to the end, and the same seed records the same battle', () => {
    const a = recordScenario(scenario, 1);
    const b = recordScenario(scenario, 1);
    expect(a.frames.length).toBe(a.ticks + 1);
    expect(a.ticks).toBeGreaterThan(30);
    expect(a.frames[a.ticks]).toEqual(b.frames[b.ticks]);
    expect(a.notes).toEqual(b.notes);
  });

  it('a frame holds each ship\'s place, nose, hit points and choices at that tick', () => {
    const r = recordScenario(scenario, 1);
    const first = frameAt(r, 0);
    expect(first.ships.length).toBe(r.ships.length);
    const s0 = first.ships[0]!;
    expect(Number.isFinite(s0.x) && Number.isFinite(s0.y) && Number.isFinite(s0.face)).toBe(true);
    expect(s0.hp).toBeGreaterThan(0);
    // out of range asks clamp to the ends
    expect(frameAt(r, -5)).toEqual(first);
    expect(frameAt(r, r.ticks + 99)).toEqual(frameAt(r, r.ticks));
  });

  it('a ship\'s notes are its own, in time order, up to the tick asked', () => {
    const r = recordScenario(scenario, 1);
    const healer = r.ships.findIndex((s) => s.ship === 'REPAIR');
    const notes = notesFor(r, healer, r.ticks);
    expect(notes.length).toBeGreaterThan(0);
    for (const n of notes) expect(n.ship).toBe(healer);
    for (let i = 1; i < notes.length; i++) expect(notes[i]!.tick).toBeGreaterThanOrEqual(notes[i - 1]!.tick);
    expect(notesFor(r, healer, 0).every((n) => n.tick <= 0)).toBe(true);
  });

  it('counts a ship\'s nose reversals and choice changes up to a tick (the lab\'s jitter readout)', () => {
    const r = recordScenario(scenario, 1);
    const c = shipCounters(r, 0, r.ticks);
    expect(c.noseFlips).toBeGreaterThanOrEqual(0);
    expect(c.choices).toBe(notesFor(r, 0, r.ticks).length);
    expect(shipCounters(r, 0, 0)).toEqual({ noseFlips: 0, choices: notesFor(r, 0, 0).length });
  });
});
