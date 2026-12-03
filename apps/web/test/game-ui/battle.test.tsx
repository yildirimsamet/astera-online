import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BattleResult, BattleScore, FLOAT_WORD_MS, FloatWord, HaulList, TroopCard } from '../../src/game-ui/index.js';

/** THE BATTLE'S READOUTS (owner 2026-12-03, 7): what is left to drop, how far the battle is, what is taken, why not. */
describe('a troop card', () => {
  it('says what it is, how many are left and whether it is the one the finger drops', () => {
    const press = vi.fn();
    render(<TroopCard name="Kalkan" art="/s.webp" left={3} level={4} levelLabel="4. seviye" selected={false} onSelect={press} />);
    const card = screen.getByRole('button', { name: 'Kalkan, 4. seviye, ×3' });
    expect(card).toHaveAttribute('aria-pressed', 'false');
    fireEvent.pointerDown(card);
    fireEvent.click(card);
    expect(press).toHaveBeenCalledTimes(1);
  });

  it('a spent one reads as spent, and can still be chosen to say so', () => {
    render(<TroopCard name="Kalkan" art="/s.webp" left={0} level={1} levelLabel="1. seviye" selected onSelect={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Kalkan, 1. seviye, ×0' })).toHaveAttribute('data-spent', 'true');
  });
});

describe('the battle score', () => {
  it('reads destruction and stars in one label', () => {
    render(<BattleScore percent={43} stars={1} label="%43 yıkım, 3 yıldızdan 1" caption="Yıkım" />);
    const box = screen.getByRole('img', { name: '%43 yıkım, 3 yıldızdan 1' });
    expect(box.querySelectorAll('[data-earned="true"]')).toHaveLength(1);
    expect(box).toHaveTextContent('43%');
  });
});

describe('the haul', () => {
  it('lists what can be taken, a line for each', () => {
    render(<HaulList title="Alınabilecek" rows={[{ art: '/a.webp', label: 'Alaşım', value: '1.200' }, { art: '/c.webp', label: 'Kristal', value: '300' }]} />);
    const list = screen.getByRole('list', { name: 'Alınabilecek' });
    expect(within(list).getAllByRole('listitem').map((li) => li.getAttribute('aria-label'))).toEqual(['Alaşım 1.200', 'Kristal 300']);
  });
});

describe('a floating word', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('is spoken, stays a moment and goes', () => {
    render(<FloatWord word={{ id: 1, text: 'Buraya indiremezsin' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Buraya indiremezsin');
    act(() => { vi.advanceTimersByTime(FLOAT_WORD_MS + 50); });
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('comes again for a new refusal', () => {
    const { rerender } = render(<FloatWord word={{ id: 1, text: 'Bir' }} />);
    act(() => { vi.advanceTimersByTime(FLOAT_WORD_MS + 50); });
    rerender(<FloatWord word={{ id: 2, text: 'Bir' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Bir');
  });
});

describe('the battle result with its ships', () => {
  it('shows each ship used, how many were lost, read aloud in full', () => {
    render(<BattleResult tone="win" title="Zafer" stars={1} starsLabel="3 yıldızdan 1" rows={[]} ships={{ title: 'Filo', list: [
      { art: '/s.webp', label: 'Sürü: 5 gönderildi, 2 kayıp', used: 5, lost: 2 }, { art: '/k.webp', label: 'Kalkan: 1 gönderildi, 0 kayıp', used: 1, lost: 0 },
    ] }} action={{ label: 'Üsse dön', onPress: () => undefined }} />);
    const list = screen.getByRole('list', { name: 'Filo' });
    expect(within(list).getAllByRole('listitem').map((li) => li.getAttribute('aria-label'))).toEqual(['Sürü: 5 gönderildi, 2 kayıp', 'Kalkan: 1 gönderildi, 0 kayıp']);
    expect(list).toHaveTextContent('−2');
    expect(list).not.toHaveTextContent('−0');
  });
});
