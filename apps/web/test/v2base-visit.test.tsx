import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

const scenes = vi.hoisted(() => [] as { items: readonly { id: string }[] }[]);
vi.mock('../src/v2base/BaseScene.js', () => ({ BaseScene: (props: { items: readonly { id: string }[] }) => { scenes.push(props); return null; } }));
import { starterBase, type BaseDoc } from '@astera/rules/base2d';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { baseViewSchema } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { VisitScreen } from '../src/v2base/VisitScreen.js';

/**
 * A CLAN MATE'S BASE (owner 2026-12-26): "Klan dostlarımın gezegenini inceleyebilmeliyim. Sonda yollamama gerek yok. Üssünü
 * görebilmeliyim, filosunu, kaynaklarını, araştırmalarını vs görebilmeliyim." The base walked round as it stands now, its
 * stores on the bar, its fleet and its research a press away; nothing on it takes an order.
 */
const NOW = Date.now();
const start = starterBase(NOW);
const doc = (over: Partial<BaseDoc> = {}): BaseDoc => ({
  ...start,
  econ: { ...start.econ, gems: 0, resources: { ALLOY: 1234, CRYSTAL: 567, DEUTERIUM: 89 },
    buildings: [...start.econ.buildings, { id: 'yard', type: 'SHIPYARD', level: 3 }, { id: 'lab', type: 'RESEARCH_LAB', level: 3 }, { id: 'fh', type: 'FLEET_HANGAR', level: 2 }] },
  placed: { ...start.placed, yard: { x: 4, y: 4 }, lab: { x: 10, y: 4 }, fh: { x: 4, y: 12 } },
  army: [{ ship: 'SWARM', level: 2, hpLost: 0 }, { ship: 'SWARM', level: 2, hpLost: 3 }], research: { SWARM: 2 }, tree: { ORE_YIELD: 2 },
  ...over,
});
const wire = (over: Partial<BaseDoc> = {}) => ({ km: 1, trophies: 40, shieldUntil: null, guardUntil: null, empUntil: null, planetId: 'mate', version: 3, serverNow: NOW, doc: doc(over) });

const open = (answer: { status: number; body: unknown }) => {
  const onClose = vi.fn();
  const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response(JSON.stringify(answer.body), { status: answer.status })));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider api={new Api({ fetch })}><VisitScreen target={{ planetId: 'mate', title: 'Sable · Orrery-8' }} onClose={onClose} /></ApiProvider>
    </QueryClientProvider>,
  );
  return { onClose, fetch };
};
const key = (name: string) => screen.getByRole('button', { name: new RegExp(name) });

afterEach(() => { cleanup(); scenes.length = 0; });

describe('a clan mate’s base', () => {
  it('stands as it is now under their name, with their stores on the bar', async () => {
    const { fetch } = open({ status: 200, body: wire() });
    expect(await screen.findByText('Sable · Orrery-8')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/v2/clan-base/mate'), expect.anything());
    expect(scenes.at(-1)!.items.map((i) => i.id)).toEqual(expect.arrayContaining(['cc', 'yard', 'lab', 'fh']));
    for (const [id, amount] of [['alloy', '1,234'], ['crystal', '567'], ['deuterium', '89']] as const) {
      expect(document.querySelector(`[data-pill="${id}"]`)?.textContent).toContain(amount);
    }
    // Their gems are not a visitor's to know, and no store of theirs is a press.
    expect(document.querySelector('[data-pill="gem"]')).toBeNull();
    expect(document.querySelectorAll('button[data-pill]')).toHaveLength(0);
  });

  it('opens the fleet: ships at home by type, those out flying and in repair, and every trainable ship’s level', async () => {
    open({ status: 200, body: wire({ away: { SHIELD: 3 }, repair: { endsAt: NOW + 600_000, ships: [{ ship: 'SNIPER', level: 1, hpLost: 5 }] } }) });
    await screen.findByText('Sable · Orrery-8');
    fireEvent.click(key(i18n.t('base2.visit.fleet')));
    const sheet = screen.getByRole('dialog', { name: new RegExp(i18n.t('base2.visit.fleet')) });
    expect(sheet.querySelector('[data-ship="SWARM"]')?.textContent).toContain('×2');
    const away = within(sheet).getByRole('list', { name: i18n.t('base2.visit.away') });
    expect(within(away).getByRole('listitem', { name: `${i18n.t('base2.ships.SHIELD')} ×3` })).toBeInTheDocument();
    const mending = within(sheet).getByRole('list', { name: i18n.t('base2.visit.repair') });
    expect(within(mending).getAllByRole('listitem')).toHaveLength(1);
    const levels = within(sheet).getByRole('list', { name: i18n.t('base2.visit.levels') });
    expect(within(levels).getAllByRole('listitem').length).toBeGreaterThan(1);
  });

  it('says so when no ship is at home, without telling the visitor to train any', async () => {
    open({ status: 200, body: wire({ army: [] }) });
    await screen.findByText('Sable · Orrery-8');
    fireEvent.click(key(i18n.t('base2.visit.fleet')));
    expect(screen.getByText(i18n.t('dossier.base.noFleet'))).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(i18n.t('base2.info.fleetEmptyBody'));
  });

  it('opens the research tree to read: levels and what each node does, and no order on it', async () => {
    open({ status: 200, body: wire({ researching: { node: 'ORE_YIELD', toLevel: 3, endsAt: NOW + 3_600_000 } }) });
    await screen.findByText('Sable · Orrery-8');
    fireEvent.click(key(i18n.t('base2.visit.research')));
    const node = document.querySelector<HTMLElement>('[data-tree-screen] [data-node="ORE_YIELD"]')!;
    expect(node.querySelectorAll('[data-pip="on"]')).toHaveLength(2);
    fireEvent.click(node);
    expect(screen.getByText(i18n.t('base2.tree.items.ORE_YIELD.what'))).toBeInTheDocument();
    expect(document.querySelector('[data-research]')).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(i18n.t('base2.card.finish')) })).toBeNull();
  });

  it('goes back', async () => {
    const { onClose } = open({ status: 200, body: wire() });
    await screen.findByText('Sable · Orrery-8');
    fireEvent.click(key(i18n.t('base2.scout.close')));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('tells a commander who is no longer in the clan why it stays shut, with a way back', async () => {
    const { onClose } = open({ status: 409, body: { error: 'NOT_CLANMATE', message: 'no' } });
    expect(await screen.findByText(i18n.t('base2.refuse.NOT_CLANMATE'))).toBeInTheDocument();
    fireEvent.click(key(i18n.t('base2.scout.close')));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('speaks of the base, never of "your base", while it loads and when it cannot be reached', async () => {
    open({ status: 500, body: { error: 'BOOM', message: 'no' } });
    expect(document.querySelector('[data-loading-screen]')?.textContent).toContain('Loading the base');
    expect(await screen.findByText('Could not reach the base')).toBeInTheDocument();
    for (const code of LANGUAGES) {
      const say = i18n.getFixedT(code);
      expect(`${say('base2.scout.loading')} ${say('base2.scout.unreachable')}`, code).not.toMatch(/\b(your|deine?|tu|ta)\b|base2\./i);
    }
  });

  it('Android’s Back leaves a visit that stayed shut', async () => {
    const { onClose } = open({ status: 409, body: { error: 'NOT_CLANMATE', message: 'no' } });
    await screen.findByText(i18n.t('base2.refuse.NOT_CLANMATE'));
    const back = new Event('astera:native-back', { bubbles: true, cancelable: true });
    [...document.querySelectorAll('[role="dialog"]')].at(-1)?.dispatchEvent(back);
    expect(back.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a lost connection offers another try', async () => {
    const { fetch } = open({ status: 500, body: { error: 'BOOM', message: 'no' } });
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(i18n.t('base2.retry')) }));
    await waitFor(() => { expect(fetch).toHaveBeenCalledTimes(2); });
    expect(baseViewSchema.safeParse(wire()).success).toBe(true);
  });
});
