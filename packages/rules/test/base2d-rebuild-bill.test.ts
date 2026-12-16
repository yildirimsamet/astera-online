import { describe, expect, it } from 'vitest';
import { rebuildBill, rebuildShips, starterBase, type BaseBuilding, type BaseDoc, type ShipType } from '../src/base2d/index.js';

/**
 * Faz 5 G8 (docs/kusatma-tek-olcek-faz5-plani-2026-12-16.md §3.5): the defence report says what the ships shot down
 * cost to rebuild and how long the Repair Yard takes. The bill is exactly what `rebuildShips` would charge and the
 * time its line would run, so the report never promises a price the yard does not ask.
 */
const T0 = 1_000_000_000_000;

function base(yard: number, research: BaseDoc['research'] = {}): BaseDoc {
  const doc = starterBase(T0);
  const extra: BaseBuilding[] = [{ id: 'fh', type: 'FLEET_HANGAR', level: 6 }, ...(yard > 0 ? [{ id: 'ry', type: 'REPAIR_YARD' as const, level: yard }] : [])];
  return {
    ...doc,
    research,
    econ: {
      ...doc.econ,
      buildings: [...doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 5 } : b)), ...extra],
      resources: { ALLOY: 1e6, CRYSTAL: 1e6, DEUTERIUM: 1e6 },
    },
  };
}

/** Rebuild every wreck one type after another, as a player would, and read what was paid and when the line ends. */
function rebuildAll(doc: BaseDoc, wrecks: Partial<Record<ShipType, number>>): { paid: Record<'ALLOY' | 'CRYSTAL' | 'DEUTERIUM', number>; seconds: number } {
  let d: BaseDoc = { ...doc, wrecks };
  for (const [ship, n] of Object.entries(wrecks) as [ShipType, number][]) {
    const r = rebuildShips(d, ship, n, T0);
    if (!r.ok) throw new Error(r.code);
    d = r.doc;
  }
  const was = doc.econ.resources, is = d.econ.resources;
  return {
    paid: { ALLOY: was.ALLOY - is.ALLOY, CRYSTAL: was.CRYSTAL - is.CRYSTAL, DEUTERIUM: was.DEUTERIUM - is.DEUTERIUM },
    seconds: ((d.rebuild ?? []).at(-1)!.readyAt - T0) / 1000,
  };
}

describe('the bill for the ships a defence lost (G8)', () => {
  it('costs and takes exactly what the Repair Yard asks for them', () => {
    const wrecks = { SNIPER: 3, SHIELD: 1, BOMBER: 2 };
    for (const yard of [1, 3]) {
      const doc = base(yard, { SNIPER: 2 });
      const bill = rebuildBill(doc, wrecks);
      const real = rebuildAll(doc, wrecks);
      expect(bill.cost, `yard ${String(yard)}`).toEqual(real.paid);
      expect(bill.seconds, `yard ${String(yard)}`).toBeCloseTo(real.seconds, 6);
    }
  });

  it('a better yard rebuilds the same wrecks sooner, for the same price', () => {
    const wrecks = { SNIPER: 4 };
    const slow = rebuildBill(base(1), wrecks), fast = rebuildBill(base(3), wrecks);
    expect(fast.seconds).toBeLessThan(slow.seconds);
    expect(fast.cost).toEqual(slow.cost);
  });

  it('no wrecks, no bill', () => {
    expect(rebuildBill(base(1), {})).toEqual({ cost: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, seconds: 0 });
  });
});
