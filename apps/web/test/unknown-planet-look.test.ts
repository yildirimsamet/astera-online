import { describe, expect, it } from 'vitest';
import { leaderboardSchema, planetSchema } from '../src/api/schemas.js';

/** A newer server may sell a planet this client has never heard of: the world falls back to its plain look, the answer still reads. */
describe('a planet look this client does not know', () => {
  const row = { rank: 1, playerId: 'p1', username: 'Ace', country: 'TR', score: 10 };

  it('keeps every row of the ladder', () => {
    const shape = leaderboardSchema.pick({ ladder: true, you: true });
    const read = shape.parse({ ladder: [{ ...row, skinId: 'planet-from-the-future' }, { ...row, rank: 2, skinId: 'planet-lava' }], you: { ...row, skinId: 'planet-from-the-future' } });
    expect(read.ladder.map(each => each.skinId)).toEqual([null, 'planet-lava']);
    expect(read.you?.skinId).toBeNull();
  });

  it('leaves the own world readable', () => {
    const { skinId } = planetSchema.shape.planet.shape;
    expect(skinId.parse('planet-from-the-future')).toBeNull();
    expect(skinId.parse('planet-horizon')).toBe('planet-horizon');
    expect(skinId.parse(undefined)).toBeUndefined();
  });
});
