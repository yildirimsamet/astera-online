import { describe, expect, it } from 'vitest';
import {
  ASTERA_BUILDINGS, COC_BUILDINGS, COC_TRAPS, SHIPS, SHIP_TYPES, TREE_NODE_IDS, V2_HIDDEN_BUILDINGS, V2_HIDDEN_TREE_NODES,
  levelsOf, limitAt, nodeCost, researchStep, starterBase, topLevelAt, treeNodeMaxLevel, type BaseItemType,
} from '../src/base2d/index.js';

/**
 * THE TWO METALS (owner 2026-12-22: "Bazı kuleleri alaşıma al"). Refineries and extractors make as much of each, so
 * everything a base can buy must ask about as much of each too, or one store stands full while the other holds it up.
 */
const TYPES = [...Object.keys(COC_BUILDINGS), ...Object.keys(ASTERA_BUILDINGS), ...Object.keys(COC_TRAPS)] as BaseItemType[];

/** Every price a base meets up to its Command Center at `km`: buildings, ship levels, the tree. */
function priceUpTo(km: number): { ALLOY: number; CRYSTAL: number } {
  const sum = { ALLOY: 0, CRYSTAL: 0 };
  const add = (resource: string, cost: number): void => { if (resource === 'ALLOY' || resource === 'CRYSTAL') sum[resource] += cost; };
  for (const type of TYPES) {
    if (V2_HIDDEN_BUILDINGS.has(type)) continue;
    const at = type === 'COMMAND_CENTER' ? 1 : limitAt(type, km);
    for (const l of levelsOf(type)) if (type === 'COMMAND_CENTER' ? l.level <= km : l.km <= km) add(l.resource, l.cost * at);
  }
  const lab = topLevelAt('RESEARCH_LAB', km);
  for (const ship of SHIP_TYPES) {
    if (SHIPS[ship].unlockKm > km) continue;
    for (let level = 1, step = researchStep(ship, level); step && step.lab <= lab; level += 1, step = researchStep(ship, level)) add(step.resource, step.cost);
  }
  for (const node of TREE_NODE_IDS) {
    if (V2_HIDDEN_TREE_NODES.has(node)) continue;
    for (let level = 1; level <= treeNodeMaxLevel(node); level++) {
      const c = nodeCost(node, level);
      if (c.lab <= lab) add(c.resource, c.cost);
    }
  }
  return sum;
}

describe('what a base spends its metals on', () => {
  it('asks between 0.8 and 1.2 crystal for each alloy from KM 3 on', () => {
    for (let km = 3; km <= 10; km++) {
      const { ALLOY, CRYSTAL } = priceUpTo(km);
      expect(CRYSTAL / ALLOY, `KM ${String(km)}`).toBeGreaterThanOrEqual(0.8);
      expect(CRYSTAL / ALLOY, `KM ${String(km)}`).toBeLessThanOrEqual(1.2);
    }
  });

  it('leaves a new commander the alloy for the onboarding: the Extractor and the first Bastion', () => {
    const price = (type: BaseItemType) => levelsOf(type)[0]!;
    const alloy = (['CRYSTAL_EXTRACTOR', 'BASTION'] as const).map(price).filter((l) => l.resource === 'ALLOY').reduce((n, l) => n + l.cost, 0);
    expect(alloy).toBeGreaterThan(0);
    expect(starterBase(0).econ.resources.ALLOY).toBeGreaterThanOrEqual(alloy);
  });
});
