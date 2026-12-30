import { readFileSync } from 'node:fs';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GOAL_STAMP_HIT_MS, GoalCard } from '../../src/game-ui/index.js';
import { haptic } from '../../src/lib/haptics.js';
import type * as Haptics from '../../src/lib/haptics.js';
import { playSound } from '../../src/lib/sound.js';
import type * as Sound from '../../src/lib/sound.js';

vi.mock('../../src/lib/sound.js', async (original) => ({ ...await original<typeof Sound>(), playSound: vi.fn() }));
vi.mock('../../src/lib/haptics.js', async (original) => ({ ...await original<typeof Haptics>(), haptic: vi.fn() }));

/** THE NEXT GOAL'S CARD (owner 2026-12-26): one press between Army and Build that says what comes next, and is stamped when it is done. */
const card = { tag: 'Sıradaki hedef', title: 'Fırlatma Rampası kur', art: '/a.webp', line: 'Filon ganimeti onun roketiyle taşır', spoken: 'Sıradaki hedef: Fırlatma Rampası kur' };
const css = readFileSync('src/game-ui/game-ui.css', 'utf8');
const press = (element: HTMLElement): void => { fireEvent.pointerDown(element, { button: 0 }); fireEvent.click(element, { detail: 1 }); };

beforeEach(() => { vi.mocked(playSound).mockClear(); vi.mocked(haptic).mockClear(); });
afterEach(() => { vi.useRealTimers(); });

describe('the goal card', () => {
  it('is one button, read whole, and answers a press with sound and touch', () => {
    const onPress = vi.fn();
    render(<GoalCard {...card} onPress={onPress} />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    press(screen.getByRole('button', { name: card.spoken }));
    expect(onPress).toHaveBeenCalledOnce();
    expect(playSound).toHaveBeenCalledWith('tap');
    expect(haptic).toHaveBeenCalledWith('tap');
  });

  it('wears the enemy\'s colour for an attack on the base (owner 2026-12-26), as the gallery shows it', () => {
    render(<GoalCard {...card} tone="hostile" onPress={vi.fn()} />);
    expect(screen.getByRole('button')).toHaveAttribute('data-tone', 'hostile');
    expect(css).toMatch(/\.gk-goal\[data-tone='hostile'\]/);
  });

  it('draws how far it is only when it is given', () => {
    const { container, rerender } = render(<GoalCard {...card} onPress={vi.fn()} />);
    expect(container.querySelector('.gk-goal__fill')).toBeNull();
    rerender(<GoalCard {...card} fill={0.64} onPress={vi.fn()} />);
    expect(container.querySelector<HTMLElement>('.gk-goal__fill')?.style.getPropertyValue('--done')).toBe('64%');
  });

  it('is stamped with a knock as the seal lands, and takes no press meanwhile', () => {
    vi.useFakeTimers();
    const onPress = vi.fn();
    const { container, rerender } = render(<GoalCard {...card} onPress={onPress} />);
    expect(container.querySelector('.gk-goal__stamp')).toBeNull();
    rerender(<GoalCard {...card} stamped onPress={onPress} />);
    expect(container.querySelector('.gk-goal__stamp')).not.toBeNull();
    expect(playSound).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(GOAL_STAMP_HIT_MS); });
    expect(playSound).toHaveBeenCalledWith('lever');
    expect(haptic).toHaveBeenCalledWith('thunk');
    press(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });
});
