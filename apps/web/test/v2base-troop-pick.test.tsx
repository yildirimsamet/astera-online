import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BattleHud, type BattleHudProps } from '../src/v2base/BattleHud.js';
import { troopPick } from '../src/v2base/troopPick.js';

/**
 * THE "YOU CAN CHOOSE THESE" BADGE (owner 2026-12-07): a card whose ships can be chosen now wears a small reticle in its
 * corner; it is lit when that type is the chosen one. Cards with no ship on the field, and every card while lining up, wear none.
 */
describe('which card wears the reticle', () => {
  it('is ready when the battle is on and a ship of the type still flies', () => {
    expect(troopPick(true, 3, false)).toBe('ready');
    expect(troopPick(true, 1, false)).toBe('ready');
  });
  it('is lit on the chosen type', () => {
    expect(troopPick(true, 2, true)).toBe('chosen');
  });
  it('is none when every ship of the type is gone, chosen or not', () => {
    expect(troopPick(true, 0, false)).toBeNull();
    expect(troopPick(true, 0, true)).toBeNull();
  });
  it('is none while lining up, where a card places ships and does not choose them', () => {
    expect(troopPick(false, 2, false)).toBeNull();
    expect(troopPick(false, 2, true)).toBeNull();
  });
});

const hud: BattleHudProps = {
  clock: { label: 'Savaş bitişi', value: '2 dk 57 sn' }, score: null, haul: null,
  tray: [{ ship: 'SWARM', left: 2, level: 1 }, { ship: 'SHIELD', left: 0, level: 3 }, { ship: 'SNIPER', left: 4, level: 2 }],
  selected: 'SWARM', onSelect: () => undefined, word: null, hint: null, out: null,
};
const badge = (name: RegExp) => screen.getByRole('button', { name }).querySelector('.gk-troop__pick');

describe('the reticle on the cards of a battle', () => {
  it('is on the cards with ships left: lit on the chosen one, none on the spent one', () => {
    render(<BattleHud {...hud} force={{ ours: 0.5, theirs: 0.5 }} />);
    expect(badge(/Swarm/)).toHaveAttribute('data-pick', 'chosen');
    expect(badge(/Sniper/)).toHaveAttribute('data-pick', 'ready');
    expect(badge(/Shield/)).toBeNull();
  });
  it('is on the cards once a siege score runs, too', () => {
    render(<BattleHud {...hud} score={{ percent: 4, stars: 0 }} />);
    expect(badge(/Sniper/)).toHaveAttribute('data-pick', 'ready');
  });
  it('is not there lining up (no force, no score yet)', () => {
    render(<BattleHud {...hud} />);
    expect(document.querySelector('.gk-troop__pick')).toBeNull();
  });
  it('is on no card, and every ship card is shut, while the field is fought (owner 2026-12-09 M8); capsules stay open', () => {
    render(<BattleHud {...hud} force={{ ours: 0.5, theirs: 0.5 }} locked capsules={[{ capsule: 'RAGE', left: 1 }]} onSelectCapsule={() => undefined} />);
    expect(document.querySelector('.gk-troop__pick')).toBeNull();
    for (const name of [/Swarm/, /Sniper/, /Shield/]) expect(screen.getByRole('button', { name })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Rage|Öfke/ })).toBeEnabled();
  });
  it('is not on a capsule card', () => {
    render(<BattleHud {...hud} tray={[]} force={{ ours: 0.5, theirs: 0.5 }} capsules={[{ capsule: 'RAGE', left: 1 }]} onSelectCapsule={() => undefined} />);
    expect(document.querySelector('.gk-troop__pick')).toBeNull();
  });
});
