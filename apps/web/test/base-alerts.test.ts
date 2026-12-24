import { starterBase, type BaseDoc } from '@astera/rules/base2d';
import { afterEach, describe, expect, it } from 'vitest';
import i18n from '../src/i18n/index.js';
import { baseAlertWorld } from '../src/lib/baseAlerts.js';
import { planLocalAlerts, type LocalAlert } from '../src/lib/localAlerts.js';
import { localAlertText } from '../src/lib/localAlertText.js';

/** THE v2 BASE'S QUEUES ON THE PHONE (owner 2026-12-21): a finished building, the whole training line, a research. */
const NOW = Date.UTC(2026, 11, 21, 12);
const min = (n: number): number => NOW + n * 60_000;
const HOME = '7d1f2f0e-6f43-4c39-9b52-0a3a3f1d2c11';
const all = { build: true, research: true, ships: true, fleet: true, remind: true };
const plan = (over: Partial<BaseDoc>, now = NOW): LocalAlert[] =>
  planLocalAlerts({ now, prefs: all, worlds: [baseAlertWorld({ planetId: HOME, doc: { ...starterBase(NOW), ...over } }, 'Vega')], pending: [] });
const training = (ships: BaseDoc['training'][number]['ship'][]): BaseDoc['training'] =>
  ships.map((ship, i) => ({ ship, paid: 1, seconds: 600, readyAt: min(10 * (i + 1)) }));

afterEach(async () => { await i18n.changeLanguage('en'); });

describe('the base’s alerts', () => {
  it('has nothing to say while nothing is under way', () => {
    expect(plan({})).toEqual([]);
  });

  it('sets one for each building under way, named as the base names it', () => {
    const { econ } = starterBase(NOW);
    const [a, b, ...rest] = econ.buildings;
    const alerts = plan({ econ: { ...econ, buildings: [{ ...a!, type: 'SHIPYARD', upgradeEndsAt: min(30) }, { ...b!, type: 'ALLOY_REFINERY', upgradeEndsAt: min(20) }, ...rest] } });
    expect(alerts.map((x) => [x.key, x.at])).toEqual([[`build:${HOME}:${b!.id}`, min(20)], [`build:${HOME}:${a!.id}`, min(30)]]);
    expect(localAlertText(alerts[0]!).body).toBe(`${i18n.t('base2.items.ALLOY_REFINERY')} on Vega is ready.`);
    expect(localAlertText(alerts[1]!).body).toBe(`${i18n.t('base2.items.SHIPYARD')} on Vega is ready.`);
  });

  it('rings once for the whole training line, when its last ship is ready', () => {
    const alerts = plan({ training: training(['SWARM', 'SWARM', 'SWARM']) });
    expect(alerts.map((x) => [x.key, x.at, x.count])).toEqual([[`ships:${HOME}`, min(30), 3]]);
    expect(localAlertText(alerts[0]!).body).toBe(`3 × ${i18n.t('base2.ships.SWARM')} ready on Vega.`);
  });

  it('counts a mixed line without naming one type for all', async () => {
    const [alert] = plan({ training: training(['SWARM', 'SNIPER']) });
    expect(localAlertText(alert!)).toEqual({ title: 'Ships ready', body: '2 ships ready on Vega.' });
    await i18n.changeLanguage('tr');
    expect(localAlertText(alert!).body).toBe('Vega: 2 gemi hazır.');
  });

  it('counts only the ships still in training', () => {
    expect(plan({ training: training(['SWARM', 'SNIPER', 'SNIPER']) }, min(15))[0]).toMatchObject({ count: 2, subject: 'SNIPER' });
  });

  it('names a research, whether a tree node or a ship’s level', () => {
    const node = plan({ researching: { node: 'ORE_YIELD', toLevel: 2, endsAt: min(45) } });
    expect(node.map((x) => [x.key, x.category, x.at])).toEqual([[`research:${HOME}`, 'research', min(45)]]);
    expect(localAlertText(node[0]!).body).toBe(`${i18n.t('base2.tree.items.ORE_YIELD.name')} is complete.`);
    const ship = plan({ researching: { ship: 'SNIPER', toLevel: 2, endsAt: min(45) } });
    expect(localAlertText(ship[0]!).body).toBe(`${i18n.t('base2.ships.SNIPER')} is complete.`);
  });
});
