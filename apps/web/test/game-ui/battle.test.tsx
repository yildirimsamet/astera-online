import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../src/i18n/index.js';
import { BattleResult, BattleScore, DeployBand, FLOAT_WORD_MS, FloatWord, nextWordId, HaulList, PickLine, TroopCard } from '../../src/game-ui/index.js';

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

/** THE TRAY, PREMIUM (owner 2026-12-06, 75.png): one dark band, same-shaped cards, no names on them, a pick line over them. */
describe('the deploy band and its cards', () => {
  it('a shut card is greyed and cannot be pressed (owner 2026-12-09 M8)', () => {
    const press = vi.fn();
    render(<TroopCard name="Kalkan" art="/s.webp" left={3} level={2} selected={false} locked onSelect={press} />);
    const card = screen.getByRole('button', { name: /Kalkan/ });
    expect(card).toBeDisabled();
    expect(card).toHaveAttribute('data-locked', 'true');
    fireEvent.click(card);
    expect(press).not.toHaveBeenCalled();
  });
  it('a card shows its count and level, carries its stripe colour, and has no name written on it', () => {
    const { container } = render(<TroopCard name="Kalkan" art="/s.webp" left={3} level={4} levelLabel="4. seviye" accent="#ff8a2a" selected={false} onSelect={() => undefined} />);
    const card = screen.getByRole('button');
    expect(card).toHaveTextContent('×3');
    // Owner 2026-12-09 M5: "Lv: 1 gibi değil yıldızlar ile gösterilmeli": its level is that many stars, no number.
    const stars = card.querySelectorAll('.gk-troop__level .gk-stars__star');
    expect(stars).toHaveLength(4);
    expect(card.querySelector('.gk-troop__level')).not.toHaveTextContent('4');
    expect(card).toHaveAccessibleName('Kalkan, 4. seviye, ×3');
    expect(card.style.getPropertyValue('--stripe')).toBe('#ff8a2a');
    expect(container.querySelector('.gk-troop__name')).toBeNull();
    expect(card).not.toHaveTextContent('Kalkan');
  });

  it('a card with no accent takes the side colour for its stripe', () => {
    render(<TroopCard name="Kalkan" art="/s.webp" left={1} selected={false} onSelect={() => undefined} />);
    expect(screen.getByRole('button').style.getPropertyValue('--stripe')).toBe('');
  });

  it('puts its groups in one row with a divider between each pair, none for an empty group, none at the ends', () => {
    const { container } = render(<DeployBand groups={[<b key="a">a</b>, null, <b key="b">b</b>, <b key="c">c</b>]} />);
    const band = container.querySelector('.gk-deckband')!;
    expect(band.querySelectorAll('.gk-deckband__divider')).toHaveLength(2);
    expect(Array.from(band.children).map((n) => (n.classList.contains('gk-deckband__divider') ? '|' : n.textContent)).join('')).toBe('a|b|c');
    expect(band.firstElementChild).not.toHaveClass('gk-deckband__divider');
    expect(band.lastElementChild).not.toHaveClass('gk-deckband__divider');
  });

  it('a lone group has no divider', () => {
    const { container } = render(<DeployBand groups={[<b key="a">a</b>]} />);
    expect(container.querySelectorAll('.gk-deckband__divider')).toHaveLength(0);
  });

  it('the pick line says what is chosen, and is not there when nothing is', () => {
    const { container, rerender } = render(<PickLine text="Sürü · Seviye 1 · ×3" />);
    expect(container.querySelector('.gk-pickline')).toHaveTextContent('Sürü · Seviye 1 · ×3');
    rerender(<PickLine text={null} />);
    expect(container.querySelector('.gk-pickline')).toBeNull();
  });
});

describe('the battle score', () => {
  it('reads destruction and stars in one label', () => {
    render(<BattleScore percent={43} stars={1} label="%43 yıkım, 3 yıldızdan 1" caption="Yıkım" />);
    const box = screen.getByRole('img', { name: '%43 yıkım, 3 yıldızdan 1' });
    expect(box.querySelectorAll('[data-earned="true"]')).toHaveLength(1);
    expect(box).toHaveTextContent('43%');
  });

  // T-18 (review 2026-12-11, UI-14): Turkish puts the percent sign before the number ("%43", not "43%").
  it('formats the percentage according to the active language', async () => {
    await i18n.changeLanguage('tr');
    try {
      render(<BattleScore percent={43} stars={1} label="%43 yıkım, 3 yıldızdan 1" caption="Yıkım" />);
      expect(screen.getByRole('img', { name: '%43 yıkım, 3 yıldızdan 1' })).toHaveTextContent('%43');
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});

describe('the haul', () => {
  it('stands the cargo rocket beside the lines, filled as far as it is, and says how full (owner 2026-12-17)', () => {
    const { container, rerender } = render(<HaulList title="Kargo" cargo={{ fill: 0.4, label: 'Kargo roketi %40 dolu' }} rows={[{ art: '/a.webp', label: 'Alaşım', value: '400' }]} />);
    const rocket = screen.getByRole('img', { name: 'Kargo roketi %40 dolu' });
    expect(rocket.style.getPropertyValue('--fill')).toBe('40%');
    expect(rocket.hasAttribute('data-full')).toBe(false);
    rerender(<HaulList title="Kargo" cargo={{ fill: 1.3, label: 'Kargo roketi dolu' }} rows={[{ art: '/a.webp', label: 'Alaşım', value: '1.000' }]} />);
    expect(screen.getByRole('img', { name: 'Kargo roketi dolu' }).style.getPropertyValue('--fill')).toBe('100%');
    expect(container.querySelector('[data-full]')).not.toBeNull();
  });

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

  it('never comes back once it has gone or been replaced (owner 2026-12-17: the siege word came again on every tap)', () => {
    const stage = { id: 1, text: 'Kuşatma' };
    const { rerender } = render(<FloatWord word={stage} />);
    act(() => { vi.advanceTimersByTime(FLOAT_WORD_MS + 50); });
    rerender(<FloatWord word={{ id: 2, text: 'Buraya indiremezsin' }} />);
    rerender(<FloatWord word={stage} />);
    expect(screen.getByRole('status')).toHaveTextContent('');
    rerender(<FloatWord word={{ id: 3, text: 'Kargo' }} />);
    rerender(<FloatWord word={null} />);
    rerender(<FloatWord word={{ id: 3, text: 'Kargo' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('gives every word its own id, whoever says it', () => {
    expect(nextWordId()).not.toBe(nextWordId());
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

/** Owner 2026-12-15: in battle too, a ship card shows the parts its type wears; a tap on one says what it is. */
describe('a troop card\'s parts', () => {
  it('shows each worn part under the card and opens it on its own press, even while the card is shut', () => {
    const pick = vi.fn();
    const open = vi.fn();
    const { container } = render(<TroopCard name="Kalkan" art="/s.webp" left={3} selected={false} locked onSelect={pick}
      parts={[{ kind: 'part', art: '/core.png', level: 2, label: 'Güç Çekirdeği, 2. seviye', onPress: open }]} />);
    expect(container.querySelectorAll('.gk-parts__slot')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Güç Çekirdeği, 2. seviye' }));
    expect(open).toHaveBeenCalledOnce();
    expect(pick).not.toHaveBeenCalled();
  });
});
