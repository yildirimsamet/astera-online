import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RewardTrack, trackReach, type TrackStop } from '../../src/game-ui/index.js';

/** A GOAL'S PRIZES ALONG ONE ROAD (owner 2026-12-31): every stop in sight, the road filled as far as the commander has come. */
describe('how far the road is filled', () => {
  it('stands at a stop when its goal is just met, and part of the way to the next after it', () => {
    // Four stops stand at the middle of four equal columns.
    expect(trackReach([1, 5, 20, 50], 0)).toBe(0);
    expect(trackReach([1, 5, 20, 50], 1)).toBeCloseTo(0.125);
    expect(trackReach([1, 5, 20, 50], 3)).toBeCloseTo(0.25);
    expect(trackReach([1, 5, 20, 50], 5)).toBeCloseTo(0.375);
  });
  it('is whole past the last stop, and never more', () => {
    expect(trackReach([1, 5], 5)).toBe(1);
    expect(trackReach([1, 5], 900)).toBe(1);
    expect(trackReach([], 3)).toBe(0);
  });
});

describe('the reward track', () => {
  const stop = (id: string, state: TrackStop['state'], over: Partial<TrackStop> = {}): TrackStop => ({ id, goal: Number(id), mark: `×${id}`, prize: `${id} gems`, state, spoken: `Take: ×${id}`, ...over });
  it('draws every stop with its goal and prize, and offers a press only on the earned ones', () => {
    const onTake = vi.fn();
    render(<RewardTrack label="Taken 1 / 3" progress={5} takeWord="Take" onTake={onTake} stops={[stop('1', 'claimed'), stop('5', 'claimable'), stop('20', 'locked')]} />);
    const stops = within(screen.getByRole('list', { name: 'Taken 1 / 3' })).getAllByRole('listitem');
    expect(stops.map((one) => one.dataset.state)).toEqual(['claimed', 'claimable', 'locked']);
    for (const [i, id] of ['1', '5', '20'].entries()) { expect(stops[i]).toHaveTextContent(`×${id}`); expect(stops[i]).toHaveTextContent(`${id} gems`); }
    expect(screen.getAllByRole('button')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Take: ×5' }));
    expect(onTake).toHaveBeenCalledWith('5');
  });
  it('spins the one being taken and rests the others', () => {
    const onTake = vi.fn();
    render(<RewardTrack label="road" progress={5} takeWord="Take" onTake={onTake} taking="1" stops={[stop('1', 'claimable'), stop('5', 'claimable')]} />);
    const [first, second] = screen.getAllByRole('button');
    expect(first).toHaveAttribute('aria-busy', 'true');
    expect(second).toBeDisabled();
    fireEvent.click(first!); fireEvent.click(second!);
    expect(onTake).not.toHaveBeenCalled();
  });
});
