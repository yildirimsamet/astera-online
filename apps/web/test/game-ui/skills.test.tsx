import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../src/i18n/index.js';
import { SkillBar, SkillButton, SkillPick } from '../../src/game-ui/index.js';

/** A CAPSULE IS A POWER (owner 2026-12-18): round, in its own row in the battle, a power row in the attack sheet. */
afterEach(() => { cleanup(); });

describe('a skill button', () => {
  it('names the power and how many are left, and is pressed to choose it', () => {
    const choose = vi.fn();
    render(<SkillBar label="Kapsüller"><SkillButton name="Öfke" art="/r.webp" accent="#e0367a" left={2} selected={false} onSelect={choose} /></SkillBar>);
    const press = within(screen.getByRole('group', { name: 'Kapsüller' })).getByRole('button', { name: 'Öfke, ×2' });
    expect(press).toHaveAttribute('aria-pressed', 'false');
    expect(press).toHaveStyle({ '--skill': '#e0367a' });
    fireEvent.pointerDown(press);
    fireEvent.click(press);
    expect(choose).toHaveBeenCalledTimes(1);
  });

  it('a spent one says so; a chosen one is pressed', () => {
    render(<SkillButton name="Tamir" art="/m.webp" accent="#3ce67a" left={0} selected onSelect={() => undefined} />);
    const press = screen.getByRole('button', { name: 'Tamir, ×0' });
    expect(press).toHaveAttribute('data-spent', 'true');
    expect(press).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('a skill pick', () => {
  it('says what the power does and counts it between none and all that stand ready', () => {
    const change = vi.fn();
    const { container, rerender } = render(<SkillPick name="Öfke" effect="Daha sert vurur" art="/r.webp" accent="#e0367a" have={2} chosen={0} onChange={change} />);
    expect(screen.getByText('Daha sert vurur')).toBeInTheDocument();
    expect(screen.getByText('/2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /fewer|az/i }));
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /more|fazla/i }));
    expect(change).toHaveBeenLastCalledWith(1);
    rerender(<SkillPick name="Öfke" effect="Daha sert vurur" art="/r.webp" accent="#e0367a" have={2} chosen={2} onChange={change} />);
    const row = container.querySelector('.gk-skillpick')!;
    expect(row).toHaveAttribute('data-chosen');
    expect(row).toHaveAttribute('data-full');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '9' } });
    expect(change).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '0' } });
    expect(change).toHaveBeenLastCalledWith(0);
  });

  it('one that may not go now counts up by no hand, and still says how many stand ready', () => {
    const change = vi.fn();
    const { container } = render(<SkillPick name="Öfke" effect="Daha sert vurur" art="/r.webp" accent="#e0367a" have={2} most={0} chosen={0} onChange={change} />);
    expect(screen.getByText('/2')).toBeInTheDocument();
    expect(container.querySelector('.gk-skillpick')).toHaveAttribute('data-full');
    fireEvent.click(screen.getByRole('button', { name: /more|fazla/i }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '2' } });
    expect(change).not.toHaveBeenCalled();
  });
});
