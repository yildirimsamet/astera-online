import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/v2base/BaseScene.js', () => ({ BaseScene: () => null }));
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import type { ReplayView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { BattleHud } from '../src/v2base/BattleHud.js';
import { ReplayScreen, nextSpeed } from '../src/v2base/ReplayScreen.js';

/**
 * THE REPLAY IN THE BATTLE'S LOOK (owner 2026-12-04, P3): the way out and the speed sit on the battle screen's own row
 * (no loose ✕, no plain speed strip), and the end is the kit's battle result with one way home.
 */
describe('watching a raid again', () => {
  it('the speed key steps 1× → 2× → 4× and round again', () => {
    expect(nextSpeed('1')).toBe('2');
    expect(nextSpeed('2')).toBe('4');
    expect(nextSpeed('4')).toBe('1');
  });

  it('the battle row carries an extra key beside the way out', () => {
    const press = vi.fn();
    render(<BattleHud clock={null} score={{ percent: 0, stars: 0 }} haul={null} tray={[]} selected={null} onSelect={() => undefined}
      word={null} hint={null} out={{ label: 'Leave', ask: false, onOut: () => undefined }}
      extra={<button type="button" onClick={press}>2×</button>} />);
    fireEvent.click(screen.getByRole('button', { name: '2×' }));
    expect(press).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Leave' })).toBeInTheDocument();
  });

  it('the end is the kit’s battle result: stars, the share destroyed, one way home, no ✕', () => {
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const replay: ReplayView = { formation: 'STANDARD', engineVersion: 'v1', replayable: false, status: 'RESOLVED', targetName: 'Kestrel-4', silenced: false, result: { stars: 1, percent: 52, trophies: 12 } };
    queries.setQueryData(['v2', 'replay', 'r1'], replay);
    const onClose = vi.fn();
    render(
      <QueryClientProvider client={queries}>
        <ApiProvider api={new Api({ fetch: vi.fn(() => Promise.resolve(new Response('{}'))) })}>
          <ReplayScreen raidId="r1" onClose={onClose} />
        </ApiProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('dialog')).toHaveClass('gk-result');
    expect(screen.getByText(`Kestrel-4 · ${i18n.t('base2.live.destroyed', { percent: 52 })}`)).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: i18n.t('base2.live.home') }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
