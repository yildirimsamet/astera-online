import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FitCard, PartCard, PartRow } from '../../src/game-ui/index.js';

/**
 * THE WORKSHOP'S PARTS (owner 2026-12-27). A part owned and one not made yet are told apart by their picture, their words and
 * their key, never by colour alone; a ship to fit is one card; a part to fit is a row with one key.
 */
afterEach(cleanup);

type Props = Parameters<typeof PartCard>[0];
const part = (over: Partial<Props> = {}): Props => ({
  part: 'POWER_CORE', art: '/core.png', name: 'Power Core', level: 1, maxLevel: 3, levelLabel: 'Lv 1', effect: '+8% damage', gain: '11%',
  missing: 'Not made', footer: { kind: 'price', verb: 'Upgrade', art: '/c.png', amount: '12K', short: false }, time: '30m',
  info: { label: 'Information: Power Core', onPress: vi.fn() }, onPress: vi.fn(), ...over,
});

describe('PartCard', () => {
  it('an owned part shows its level as stars, what it does and what the next level gives', () => {
    const { container } = render(<PartCard {...part()} />);
    const card = container.querySelector('.gk-part')!;
    expect(card).toHaveAttribute('data-owned');
    expect(card.querySelectorAll('.gk-stars__star[data-on="true"]')).toHaveLength(1);
    expect(card.querySelectorAll('.gk-stars__star')).toHaveLength(3);
    expect(card.querySelector('[data-gain]')).toHaveTextContent('11%');
    expect(screen.getByRole('button', { name: 'Power Core. Lv 1. +8% damage. 11%. Upgrade 12K. 30m' })).toBeInTheDocument();
  });

  it('a part not made yet says so in place of its stars', () => {
    const { container } = render(<PartCard {...part({ level: 0, footer: { kind: 'price', verb: 'Make', art: '/c.png', amount: '8K', short: true } })} />);
    const card = container.querySelector('.gk-part')!;
    expect(card).not.toHaveAttribute('data-owned');
    expect(card.querySelector('.gk-stars')).toBeNull();
    expect(card.querySelector('.gk-part__bay')).toHaveTextContent('Not made');
    expect(card.querySelector('[data-price]')).toHaveAttribute('data-short');
  });

  it('in work it shows its clock and no price; its ? is a key of its own', () => {
    const props = part({ footer: { kind: 'running', text: '9:00' } });
    const { container } = render(<PartCard {...props} />);
    expect(container.querySelector('[data-price]')).toBeNull();
    expect(container.querySelector('.gk-part__time')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Information: Power Core' }));
    expect(props.info.onPress).toHaveBeenCalledOnce();
    expect(props.onPress).not.toHaveBeenCalled();
  });
});

describe('FitCard', () => {
  it('the ship and its slot both open the fitting, and the only slot names what is in it', () => {
    const onPress = vi.fn();
    const onSlot = vi.fn();
    const { container } = render(<FitCard ship="SWARM" art="/s.png" name="Swarm" count={2} label="Fit Swarm" onPress={onPress}
      slots={[{ kind: 'part', art: '/core.png', level: 1, label: 'Power Core, level 1', text: 'Power Core', onPress: onSlot }]} />);
    expect(container.querySelector('[data-fit="SWARM"]')).toHaveTextContent('Power Core');
    expect(screen.getByText('×2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fit Swarm' }));
    expect(onPress).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Power Core, level 1' }));
    expect(onSlot).toHaveBeenCalledOnce();
  });
});

describe('PartRow', () => {
  it('carries its one key, and says when it is the one worn', () => {
    const { container } = render(<PartRow part="POWER_CORE" art="/core.png" name="Power Core" level={1} maxLevel={3} levelLabel="Lv 1" effect="+8% damage" worn="Fitted" action={<button type="button">Take off</button>} />);
    expect(container.querySelector('[data-part="POWER_CORE"]')).toHaveAttribute('data-worn');
    expect(screen.getByText('Fitted')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Take off' })).toBeInTheDocument();
  });

  it('its picture is the way to its information, where there is one', () => {
    const onPress = vi.fn();
    render(<PartRow part="POWER_CORE" art="/core.png" name="Power Core" level={1} maxLevel={3} levelLabel="Lv 1" effect="+8% damage" info={{ label: 'About Power Core', onPress }} />);
    fireEvent.click(screen.getByRole('button', { name: 'About Power Core' }));
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('a part not made yet stands dark, with where it comes from', () => {
    const { container } = render(<PartRow part="FRACTURE_AMP" art="/amp.png" name="Fracture Amp" level={0} maxLevel={3} levelLabel="" effect="+18% damage" missing="Made in the workshop" />);
    expect(container.querySelector('[data-part="FRACTURE_AMP"]')).toHaveAttribute('data-missing');
    expect(screen.getByText('Made in the workshop')).toBeInTheDocument();
  });
});
