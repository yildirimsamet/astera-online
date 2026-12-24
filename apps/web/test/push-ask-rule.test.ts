import { afterEach, beforeEach, expect, it } from 'vitest';
import { LONG_JOB_MS, askDue, baseMoment, markAsked, newVisit } from '../src/lib/pushAsk.js';

/** WHEN THE GAME MAY ASK (owner 2026-12-24): three moments, each once per phone, never two in one visit. */
beforeEach(() => { localStorage.clear(); newVisit(); });
afterEach(() => { localStorage.clear(); });

it('asks at each of the three moments once, one a visit', () => {
  expect(askDue('welcome')).toBe(true);
  markAsked('welcome');
  expect(askDue('raided')).toBe(false);
  newVisit();
  expect(askDue('welcome')).toBe(false);
  expect(askDue('raided')).toBe(true);
  markAsked('raided');
  newVisit();
  expect(askDue('fleet')).toBe(true);
  markAsked('fleet');
  newVisit();
  for (const moment of ['welcome', 'job', 'fleet', 'raided'] as const) expect(askDue(moment), moment).toBe(false);
});

it('a long build and a first fleet are one moment: whichever comes first', () => {
  markAsked('job');
  newVisit();
  expect(askDue('fleet')).toBe(false);
});

it('a phone asked by the old question has used its fleet moment, and only that one', () => {
  localStorage.setItem('astera:fleet-push-asked', '1');
  expect(askDue('fleet')).toBe(false);
  expect(askDue('job')).toBe(false);
  expect(askDue('welcome')).toBe(true);
});

it('the base asks for its gift first, then a raid, then a long build, skipping what it has asked', () => {
  const all = { gifted: true, unseenRaids: 1, jobLeftMs: LONG_JOB_MS };
  expect(baseMoment(all)).toBe('welcome');
  expect(baseMoment({ ...all, gifted: false })).toBe('raided');
  expect(baseMoment({ gifted: false, unseenRaids: 0, jobLeftMs: LONG_JOB_MS })).toBe('job');
  expect(baseMoment({ gifted: false, unseenRaids: 0, jobLeftMs: LONG_JOB_MS - 1 })).toBeNull();
  markAsked('raided');
  newVisit();
  expect(baseMoment({ ...all, gifted: false })).toBe('job');
});

it('a broken store does not stop the question', () => {
  localStorage.setItem('astera:push-asked:v2', '{not json');
  expect(askDue('welcome')).toBe(true);
});
