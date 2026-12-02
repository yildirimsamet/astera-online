/** A price in one resource as the kit's cost line reads it. */
export function costOf(resource: string, amount: number): { alloy: number; crystal: number; deuterium?: number; gem?: number } {
  switch (resource) {
    case 'ALLOY': return { alloy: amount, crystal: 0 };
    case 'CRYSTAL': return { alloy: 0, crystal: amount };
    case 'DEUTERIUM': return { alloy: 0, crystal: 0, deuterium: amount };
    case 'GEMS': return { alloy: 0, crystal: 0, gem: amount };
    default: return { alloy: 0, crystal: 0 };
  }
}
