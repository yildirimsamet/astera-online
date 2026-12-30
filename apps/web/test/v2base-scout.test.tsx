import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/v2base/BaseScene.js', () => ({ BaseScene: () => null }));
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import type { ProbeReport } from '../src/api/schemas.js';
import { scoutedBaseSchema } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { staleness } from '../src/lib/time.js';
import { ScoutDoor, ScoutScreen, scoutKey } from '../src/v2base/ScoutScreen.js';

/**
 * THE BASE AS THE PROBE SAW IT (owner 2026-12-16): from the galaxy's focus sheet and from a probe report, a door to the
 * base as the probe saw it, closed until a probe has been there; the view says how long ago that look was (owner
 * 2026-12-16: how long ago is enough, no date), shows no fleet and, behind its "?", that traps and hidden guns are not in it.
 */
const NOW = new Date('2026-12-16T12:00:00.000Z').getTime();
const AT = new Date('2026-12-16T09:40:00.000Z');
const report = (over: Partial<ProbeReport> = {}): ProbeReport => ({
  missionId: 'm1', targetPlanetId: 'p1', targetName: 'Orrery-8', targetUsername: 'Sable', at: AT, accuracy: 0.6, detected: false,
  stock: { low: 100, high: 200 }, deuteriumStock: null, defence: { low: 20, high: 50 }, fleetSize: { low: 2, high: 5 }, fleetHome: true,
  base: { km: 4, loot: { ALLOY: 1, CRYSTAL: 1, DEUTERIUM: 0 }, guns: [], fleet: { SWARM: { low: 3, high: 6 } }, scouted: true },
  ...over,
});

describe('the door to the base as the probe saw it', () => {
  it('opens the newest probe’s view and says how long ago it was taken, without the date', () => {
    const onOpen = vi.fn();
    render(<ScoutDoor report={report()} now={NOW} onOpen={onOpen} />);
    const door = screen.getByRole('button', { name: new RegExp(i18n.t('base2.scout.open')) });
    expect(door).toBeEnabled();
    expect(door.textContent).toContain(staleness((NOW - AT.getTime()) / 60_000));
    expect(door.textContent).not.toMatch(/2026|\d{1,2}:\d{2}/);
    fireEvent.click(door);
    expect(onOpen).toHaveBeenCalledWith({ planetId: 'p1', missionId: 'm1' });
  });

  it('stays shut, saying why, before any probe has been there', () => {
    render(<ScoutDoor report={undefined} now={NOW} onOpen={vi.fn()} />);
    expect(screen.getByRole('button')).toBeDisabled();
    expect(screen.getByRole('button').textContent).toContain(i18n.t('base2.scout.needProbe'));
  });

  it('stays shut for a report written before views were kept, asking for a new probe', () => {
    render(<ScoutDoor report={report({ base: { km: 4, loot: { ALLOY: 1, CRYSTAL: 1, DEUTERIUM: 0 }, guns: [], fleet: { SWARM: 3 } } })} now={NOW} onOpen={vi.fn()} />);
    expect(screen.getByRole('button')).toBeDisabled();
    expect(screen.getByRole('button').textContent).toContain(i18n.t('base2.scout.needNewProbe'));
  });
});

describe('the scout view', () => {
  const host = (data: unknown, children: ReactNode) => {
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    if (data !== undefined) queries.setQueryData(scoutKey('p1', 'm1'), data);
    const fetch = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ error: 'NO_SCOUT', message: 'none' }), { status: 404 })));
    return <QueryClientProvider client={queries}><ApiProvider api={new Api({ fetch })}>{children}</ApiProvider></QueryClientProvider>;
  };

  it('names whose base it is and how long ago the probe looked, keeps what it cannot show behind its "?", and shows no fleet', () => {
    const view = scoutedBaseSchema.parse({ planetId: 'p1', at: AT.toISOString(), km: 4, layout: [{ id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', x: 19, y: 19, level: 4 }] });
    const onClose = vi.fn();
    render(host(view, <ScoutScreen target={{ planetId: 'p1', missionId: 'm1' }} title="Sable · Orrery-8" onClose={onClose} />));
    expect(screen.getByText('Sable · Orrery-8')).toBeInTheDocument();
    const ago = staleness((Date.now() - AT.getTime()) / 60_000);
    expect(screen.getByText(new RegExp(ago))).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/2026|\d{1,2}:\d{2}/);
    expect(screen.queryByText(i18n.t('dossier.base.gunsNote'))).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: i18n.t('counter.compareRuleToggle') }));
    expect(screen.getByText(i18n.t('dossier.base.gunsNote'))).toBeInTheDocument();
    expect(screen.getByText(i18n.t('base2.scout.noFleet'))).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(i18n.t('dossier.base.fleetLabel'));
    fireEvent.click(screen.getByRole('button', { name: i18n.t('base2.scout.close') }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('names the Commander Ship it saw, its level and which of the two beats the other (phase 14 D2)', () => {
    const look = { planetId: 'p1', at: AT.toISOString(), km: 4, layout: [{ id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', x: 19, y: 19, level: 4 }] };
    const { unmount } = render(host(scoutedBaseSchema.parse({ ...look, commander: { hull: 'HISAR', level: 4 } }), <ScoutScreen target={{ planetId: 'p1', missionId: 'm1' }} title="Sable" onClose={vi.fn()} />));
    expect(document.querySelector('[data-foe-ship]')).toHaveTextContent(`${i18n.t('base2.commander.hulls.HISAR.name')}${i18n.t('base2.commander.level', { level: 4 })}`);
    unmount();
    render(host(scoutedBaseSchema.parse(look), <ScoutScreen target={{ planetId: 'p1', missionId: 'm1' }} title="Sable" onClose={vi.fn()} />));
    expect(document.querySelector('[data-foe-ship]')).toBeNull();
  });

  it('says a raid took the look, not a probe (owner 2026-12-26)', () => {
    const view = scoutedBaseSchema.parse({ planetId: 'p1', at: AT.toISOString(), km: 4, raid: true, layout: [{ id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', x: 19, y: 19, level: 4 }] });
    render(host(view, <ScoutScreen target={{ planetId: 'p1', missionId: 'm1' }} title="Sable · Orrery-8" onClose={vi.fn()} />));
    const when = staleness((Date.now() - AT.getTime()) / 60_000);
    expect(screen.getByText(i18n.t('base2.scout.takenRaid', { when }))).toBeInTheDocument();
    expect(screen.queryByText(i18n.t('base2.scout.taken', { when }))).not.toBeInTheDocument();
  });

  it('a view the server does not have says so, with a way back', async () => {
    const onClose = vi.fn();
    render(host(undefined, <ScoutScreen target={{ planetId: 'p1', missionId: 'm1' }} title="Sable" onClose={onClose} />));
    expect(await screen.findByText(i18n.t('base2.scout.none'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: i18n.t('base2.scout.close') }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
