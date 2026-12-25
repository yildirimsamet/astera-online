import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GemPrize, Podium, type PodiumSpot } from '../../src/game-ui/index.js';

afterEach(cleanup);

const spot = (name: string, over: Partial<PodiumSpot> = {}): PodiumSpot => ({ id: name, spoken: `${name}, all of it`, art: (size) => <i data-size={size} />, name, score: '100%', gems: 60, ...over });
const free = { word: 'Free', gems: [60, 40, 30] as const };

describe('the podium', () => {
  it('stands the first three in their order, each with who, how well and what the place pays', () => {
    render(<Podium label="Top three" free={free} spots={[spot('Ada'), spot('Bora', { gems: 40, self: true }), spot('Cem', { gems: 30 })]} />);
    const places = within(screen.getByRole('list', { name: 'Top three' })).getAllByRole('listitem');
    expect(places.map((p) => p.getAttribute('data-place'))).toEqual(['1', '2', '3']);
    expect(places.map((p) => p.querySelector('[data-gems]')?.getAttribute('data-gems'))).toEqual(['60', '40', '30']);
    expect(places[0]).toHaveTextContent('Ada, all of it');
    expect(places[1]).toHaveAttribute('aria-current', 'true');
    expect(places[0]!.querySelector('[data-size]')!.getAttribute('data-size'), 'the first one stands the largest').toBe('66');
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('a place nobody holds says so and shows what it pays', () => {
    render(<Podium label="Top three" free={free} spots={[spot('Ada')]} />);
    const places = screen.getAllByRole('listitem');
    expect(places).toHaveLength(3);
    expect(places[1]).toHaveTextContent('Free');
    expect(places[1]!.querySelector('[data-gems]')).toHaveAttribute('data-gems', '40');
  });
  it('a place that opens something is one press, told by its own name', () => {
    const onPress = vi.fn();
    render(<Podium label="Top three" free={free} spots={[spot('Ada', { press: { label: 'Watch Ada', onPress } })]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Watch Ada' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('a place that pays nothing wears no gem', () => {
    const { container } = render(<GemPrize gems={0} />);
    expect(container).toBeEmptyDOMElement();
  });
});
