import type { BaseDoc } from '../../src/base2d/index.js';

/**
 * The starter base before b8f261ea: Command Center, the first dock, a refinery and a crystal extractor.
 * The onboarding builds the two collectors now; the tests written against them keep them here.
 */
export const withStarterCollectors = (doc: BaseDoc): BaseDoc => ({ ...doc,
  econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'ref1', type: 'ALLOY_REFINERY', level: 1 }, { id: 'ext1', type: 'CRYSTAL_EXTRACTOR', level: 1 }] },
  placed: { ...doc.placed, ref1: { x: 24, y: 16 }, ext1: { x: 24, y: 22 } } });
