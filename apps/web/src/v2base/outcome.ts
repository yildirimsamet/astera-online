import type { StoredResource } from '@astera/rules/base2d';

export interface Outcome {
  win: boolean;
  stars: number;
  percent: number;
  /** What was taken, in store order; a resource with nothing taken is left out. */
  loot: { resource: StoredResource; amount: number }[];
  trophies: number;
}

const ORDER: readonly StoredResource[] = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'];

/** The end of a raid as its screen shows it: a star is a win (CoC). Missing figures read as nothing. */
export function outcomeOf(result: { stars?: number | undefined; percent?: number | undefined; loot?: Partial<Record<StoredResource, number>> | undefined; trophies?: number | undefined } | null): Outcome {
  const stars = result?.stars ?? 0;
  return {
    win: stars > 0,
    stars,
    percent: result?.percent ?? 0,
    loot: ORDER.flatMap((resource) => {
      const amount = result?.loot?.[resource] ?? 0;
      return amount > 0 ? [{ resource, amount }] : [];
    }),
    trophies: result?.trophies ?? 0,
  };
}
