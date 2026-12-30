import { describe, expect, it } from 'vitest';
import { FrameGovernor, LOWEST_STEP, WARM_MS, WINDOW_MS } from '../src/lib/frameGovernor.js';

/**
 * THE PHONE THAT CANNOT KEEP UP GETS A LIGHTER PICTURE (owner 2026-12-26, v2 growth phase 3): when it steps down, when it
 * takes the step back, and everything that looks slow and is not.
 */
interface Phone { at: number; steps: number[] }
const phone = (): Phone => ({ at: 1_000, steps: [] });
/** Draws for `ms`, each frame taking what `took` says for the step in force; keeps every step the governor moved to. */
function draw(g: FrameGovernor, p: Phone, ms: number, took: (step: number, n: number) => number, wanted: number | ((n: number) => number) = 60): void {
  const until = p.at + ms;
  for (let n = 0; p.at < until; n += 1) {
    const was = g.step;
    g.frame(p.at, typeof wanted === 'number' ? wanted : wanted(n));
    if (g.step !== was) p.steps.push(g.step);
    p.at += took(g.step, n);
  }
}
const fps = (n: number) => () => 1_000 / n;
const MINUTE = 60_000;

describe('a phone that keeps up', () => {
  it.each([
    ['60 frames', 60, 60], ['50 frames of 60', 50, 60], ['120 frames', 120, 60], ['90 frames', 90, 60],
    ['a galaxy resting at 30', 30, 24], ['a galaxy resting at 24', 24, 24], ['a galaxy behind a sheet', 15, 15],
  ])('%s: stays where it is', (_name, drawn, wanted) => {
    const g = new FrameGovernor(0), p = phone();
    draw(g, p, MINUTE, fps(drawn), wanted);
    expect(p.steps).toEqual([]);
  });
  it('a galaxy that goes between 24 and 15 as sheets open and close', () => {
    const g = new FrameGovernor(0), p = phone();
    // The frame after a change still comes at the old rate.
    const wanted = (n: number) => (Math.floor(n / 40) % 2 === 0 ? 24 : 15);
    draw(g, p, MINUTE, (_step, n) => 1_000 / wanted(n), wanted);
    expect(p.steps).toEqual([]);
  });
  it('one long hitch, and a hitch every second', () => {
    const g = new FrameGovernor(0), p = phone();
    draw(g, p, 10_000, (_step, n) => (n === 300 ? 2_000 : 1_000 / 60));
    draw(g, p, MINUTE, (_step, n) => (n % 60 === 59 ? 400 : 1_000 / 60));
    expect(p.steps).toEqual([]);
  });
  it('the first compile of a battle: slow for three seconds, then well', () => {
    const g = new FrameGovernor(0), p = phone();
    draw(g, p, WARM_MS, fps(12));
    draw(g, p, MINUTE, fps(60));
    expect(p.steps).toEqual([]);
  });
  it('one slow window between good ones', () => {
    const g = new FrameGovernor(0), p = phone();
    draw(g, p, WARM_MS + WINDOW_MS, fps(60));
    draw(g, p, WINDOW_MS, fps(30));
    draw(g, p, MINUTE, fps(60));
    expect(p.steps).toEqual([]);
  });
  it('a tab woken once a second in the background', () => {
    const g = new FrameGovernor(0), p = phone();
    draw(g, p, 3 * MINUTE, fps(1));
    expect(p.steps).toEqual([]);
  });
});

describe('a phone that cannot', () => {
  it('steps down after the warm-up and two slow windows, not before', () => {
    const g = new FrameGovernor(0), p = phone();
    draw(g, p, WARM_MS + 2 * WINDOW_MS - 100, fps(35));
    expect(p.steps).toEqual([]);
    draw(g, p, 300, fps(35));
    expect(p.steps).toEqual([1]);
    expect(g.proven).toBe(0);
  });
  it('goes on down while each step helps, and stops where it keeps up', () => {
    const g = new FrameGovernor(0), p = phone();
    const rate = [25, 35, 58, 60];
    draw(g, p, MINUTE, (step) => 1_000 / (rate[step] ?? 60));
    expect(p.steps).toEqual([1, 2]);
    expect(g.proven).toBe(2);
  });
  it('reaches the last step in about 20 seconds and stays there, however slow', () => {
    const g = new FrameGovernor(0), p = phone();
    const rate = [12, 16, 22, 30];
    draw(g, p, 20_000, (step) => 1_000 / (rate[step] ?? 30));
    expect(p.steps).toEqual([1, 2, LOWEST_STEP]);
    draw(g, p, 5 * MINUTE, (step) => 1_000 / (rate[step] ?? 30));
    expect(p.steps).toEqual([1, 2, LOWEST_STEP]);
    expect(g.proven).toBe(LOWEST_STEP);
  });
  it('never climbs again in the session', () => {
    const g = new FrameGovernor(0), p = phone();
    draw(g, p, 20_000, (step) => (step === 0 ? 1_000 / 30 : 1_000 / 60));
    draw(g, p, 5 * MINUTE, fps(120));
    expect(p.steps).toEqual([1]);
  });
  it('a galaxy asked for 24 that draws 12', () => {
    const g = new FrameGovernor(0), p = phone();
    draw(g, p, 20_000, (step) => (step === 0 ? 1_000 / 12 : 1_000 / 24), 24);
    expect(p.steps).toEqual([1]);
  });
  it('drawing three frames a second: long frames in a row are its pace', () => {
    const g = new FrameGovernor(0), p = phone();
    draw(g, p, 12_000, fps(3));
    expect(p.steps[0]).toBe(1);
  });
});

describe('a step that does not help', () => {
  it('is taken back, and none is tried again: a battery saver holds the screen at 30', () => {
    const g = new FrameGovernor(0), p = phone();
    draw(g, p, 5 * MINUTE, fps(30));
    expect(p.steps).toEqual([1, 0]);
    g.restart();
    draw(g, p, 5 * MINUTE, fps(30));
    expect(p.steps).toEqual([1, 0]);
    expect(g.proven).toBe(0);
  });
  it('keeps the step before it, which did', () => {
    const g = new FrameGovernor(0), p = phone();
    draw(g, p, 5 * MINUTE, (step) => (step === 0 ? 1_000 / 20 : 1_000 / 30));
    expect(p.steps).toEqual([1, 2, 1]);
    expect(g.proven).toBe(1);
  });
});

describe('a scene that goes away', () => {
  it('warms up again when it comes back', () => {
    const g = new FrameGovernor(0), p = phone();
    draw(g, p, WARM_MS + WINDOW_MS + 1_000, fps(30));
    g.restart();
    p.at += 60_000;
    draw(g, p, WARM_MS + 2 * WINDOW_MS - 100, fps(30));
    expect(p.steps).toEqual([]);
  });
  it('takes back a step still on trial, and tries it again', () => {
    const g = new FrameGovernor(0), p = phone();
    const slow = (step: number) => (step === 0 ? 1_000 / 30 : 1_000 / 60);
    draw(g, p, WARM_MS + 2 * WINDOW_MS + 500, slow);
    expect(g.step).toBe(1);
    g.restart();
    expect(g.step).toBe(0);
    draw(g, p, MINUTE, slow);
    expect(p.steps).toEqual([1, 1]);
    expect(g.proven).toBe(1);
  });
});
