/** Ships that go on under another number: the old one to the new. What is remembered of a ship by its number moves along. */
export type Renumbering = ReadonlyMap<number, number>;

/** What was kept under the old numbers, kept under the new. */
export function moveNumbers<T>(kept: Map<number, T>, moved: Renumbering): void {
  const was = [...moved].map(([from, to]) => ({ to, had: kept.has(from), value: kept.get(from) as T }));
  for (const [from, to] of moved) { kept.delete(from); kept.delete(to); }
  for (const { to, had, value } of was) if (had) kept.set(to, value);
}
