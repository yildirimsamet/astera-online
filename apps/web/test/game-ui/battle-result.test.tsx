import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BattleResult } from '../../src/game-ui/index.js';

/**
 * The end of a battle (UI-07, UI-08): the field darkens, the outcome is named, the earned stars pop
 * one by one, then what was won counts up; one press goes home.
 */
afterEach(cleanup);
const rows = [
  { art: '/alloy.webp', label: 'Alaşım', value: 12_000, format: (n: number) => n.toLocaleString('tr-TR') },
  { glyph: 'star' as const, label: 'Kupa', value: 14, format: (n: number) => `+${String(n)}`, tone: 'good' as const },
];

describe('BattleResult', () => {
  it('names the outcome, reads its stars aloud and lights only the earned ones', () => {
    render(<BattleResult tone="win" title="Zafer" stars={2} starsLabel="3 yıldızdan 2" detail="%66 yıkım" rows={rows} action={{ label: 'Üsse dön', onPress: () => undefined }} />);
    expect(screen.getByRole('heading', { name: 'Zafer' })).toBeTruthy();
    expect(screen.getByRole('img', { name: '3 yıldızdan 2' })).toBeTruthy();
    expect(document.querySelectorAll('[data-earned="true"]')).toHaveLength(2);
    expect(screen.getByText('%66 yıkım')).toBeTruthy();
  });

  it('gives each win its full figure for the reader, and one press goes home', () => {
    const home = vi.fn();
    render(<BattleResult tone="win" title="Zafer" stars={1} starsLabel="3 yıldızdan 1" rows={rows} action={{ label: 'Üsse dön', onPress: home }} />);
    expect(screen.getByLabelText('Alaşım 12.000')).toBeTruthy();
    expect(screen.getByLabelText('Kupa +14')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Üsse dön' }));
    expect(home).toHaveBeenCalledTimes(1);
  });

  it('says in a few lines what happened, under its own heading (savaş kalbi §5.3)', () => {
    render(<BattleResult tone="loss" title="Yenilgi" stars={0} starsLabel="3 yıldızdan 0" rows={[]} story={{ title: 'Neler oldu?', lines: ['En çok hasarı Sürü verdi: 1.240', '0:14 · Kalkanın çöktü, 3 Nişancı kaybettin'] }} action={{ label: 'Üsse dön', onPress: () => undefined }} />);
    const list = screen.getByRole('list', { name: 'Neler oldu?' });
    expect(list.querySelectorAll('li')).toHaveLength(2);
    expect(screen.getByText('0:14 · Kalkanın çöktü, 3 Nişancı kaybettin')).toBeTruthy();
  });

  it('a loss wears the hostile tone and lights no star', () => {
    render(<BattleResult tone="loss" title="Yenilgi" stars={0} starsLabel="3 yıldızdan 0" rows={[]} action={{ label: 'Üsse dön', onPress: () => undefined }} />);
    expect(screen.getByRole('dialog').getAttribute('data-tone')).toBe('loss');
    expect(document.querySelectorAll('[data-earned="true"]')).toHaveLength(0);
  });

  /** Owner 2026-12-04 (K1): the crest was cut by the plate, and what a full store loses was not said. */
  it('keeps the crest off the plate that clips, and says what a row loses and where the rest is', () => {
    const { container } = render(<BattleResult tone="win" title="Zafer" stars={3} starsLabel="x" note="Filo 2 dk sonra üste"
      rows={[{ label: 'Alaşım', value: 520, format: String, tone: 'good', warn: 'Depo dolu, kaybolur' }]} action={{ label: 'Üsse dön', onPress: () => undefined }} />);
    expect(container.querySelector('.gk-cut .gk-result__crest')).toBeNull();
    expect(container.querySelector('.gk-result__crest')).not.toBeNull();
    expect(screen.getByRole('listitem')).toHaveAccessibleName('Alaşım 520. Depo dolu, kaybolur');
    expect(screen.getByText('Filo 2 dk sonra üste')).toBeInTheDocument();
  });
});
