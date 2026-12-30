import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { galaxySchema } from '../src/api/schemas.js';
import { GalaxyCommanderName, GalaxyPlanetName, WorldTags } from '../src/galaxy/GalaxyCanvas.js';
import { planetNodes } from '../src/galaxy/scene.js';

const input = { id: 'world', name: 'Kestrel', owner: 'Mira', country: 'JP',
  kind: 'CAPITAL', position: { x: 0, y: 0, z: 0 }, isSelf: false,
  intel: 'RESOLVED', state: { kind: 'NORMAL' } };
const node = (over: Record<string, unknown> = {}) =>
  planetNodes([galaxySchema.shape.planets.element.parse({ ...input, ...over })])[0]!;

describe('the known commander beside a planet name', () => {
  it('shows both independent podiums, with Honor first, during an active Honor season', () => {
    const { rerender } = render(<GalaxyCommanderName node={node({ honorRanking: true, honorRank: 2, dominionRank: 1 })} />);
    expect(screen.getByLabelText('Honor · Rank 2')).toBeInTheDocument();
    expect(screen.getByLabelText('Dominion · Rank 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Honor · Rank 2').compareDocumentPosition(screen.getByLabelText('Dominion · Rank 1')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    rerender(<GalaxyCommanderName node={node({ honorRanking: true, dominionRank: 1 })} />);
    expect(screen.getByLabelText('Dominion · Rank 1')).toBeInTheDocument();
    expect(screen.queryByLabelText('Honor · Rank 2')).not.toBeInTheDocument();
  });
  it.each([1, 2, 3] as const)('shows Dominion place %s without requiring Honor metadata', rank => {
    render(<GalaxyCommanderName node={node({ dominionRank: rank })} />);
    expect(screen.getByLabelText(`Dominion · Rank ${String(rank)}`)).toHaveTextContent(String(rank));
  });
  it('does not crown an unranked commander', () => {
    const view = render(<GalaxyCommanderName node={node({ honorRanking: true })} />);
    expect(view.container.querySelector('.rank-badge')).toBeNull();
  });
  it('carries the server country through the schema and scene to a flag beside the name', () => {
    const known = node();
    expect(known.country).toBe('JP');
    render(<GalaxyCommanderName node={known} />);
    expect(screen.getByText('Mira')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Japan' })).toBeInTheDocument();
  });
  it('does not invent a flag on an older response without country', () => {
    render(<GalaxyCommanderName node={node({ country: undefined })} />);
    expect(screen.getByText('Mira')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });
  it('does not draw a forged unknown identity or flag', () => {
    const view = render(<GalaxyCommanderName node={node({ intel: 'UNKNOWN', honorRanking: true, honorRank: 1, dominionRank: 1 })} />);
    expect(view.container).toBeEmptyDOMElement();
  });
  it('does not attach a country to a neutral world', () => {
    render(<GalaxyCommanderName node={node({ kind: 'NEUTRAL', owner: 'Neutral T1', country: undefined })} />);
    expect(screen.queryByRole('img')).toBeNull();
  });
});

/** G-25 (visual audit 2026-12-22): Turkish capitals made "THİSTLE-263" of an English world's name. */
describe('a world\'s own name', () => {
  it('is marked English, so its capitals are', () => {
    render(<GalaxyPlanetName node={node({ name: 'Thistle-263' })} />);
    expect(screen.getByText('Thistle-263')).toHaveAttribute('lang', 'en');
  });
  it('is not when the base is abandoned: that name is in the reader\'s own language', () => {
    render(<GalaxyPlanetName node={node({ kind: 'NEUTRAL', name: 'Terk edilmiş üs 313' })} />);
    expect(screen.getByText('Terk edilmiş üs 313')).not.toHaveAttribute('lang');
  });
});

/** Owner 2026-12-22, D1-3: the base game has no capitals, colonies or neutral tiers; the name under it says what it is. */
describe('the line above a selected world', () => {
  const tags = (over: Record<string, unknown>, base: boolean) => render(<WorldTags node={node(over)} base={base} />).container.textContent;
  it('says only whose base it is in the base game', () => {
    expect(tags({ isSelf: true, isOwned: true }, true)).toBe('Yours');
    expect(tags({}, true)).toBe('');
    expect(tags({ kind: 'NEUTRAL', owner: 'Neutral T1', neutralTier: 1 }, true)).toBe('');
  });
  it('still names the kind of world in the season game', () => {
    expect(tags({ isSelf: true, isOwned: true }, false)).toBe('Capital· Yours');
    expect(tags({ kind: 'NEUTRAL', owner: 'Neutral T1', neutralTier: 1 }, false)).toBe('Neutral T1');
  });
  it('calls a podium place by what the base game ranks: trophies', () => {
    const { rerender } = render(<GalaxyCommanderName node={node({ dominionRank: 1 })} base />);
    expect(screen.getByLabelText(/^Trophies · /)).toBeInTheDocument();
    rerender(<GalaxyCommanderName node={node({ dominionRank: 1 })} />);
    expect(screen.queryByLabelText(/^Trophies · /)).toBeNull();
  });
});
