import { commandCenterLevel, layoutOf, validateLayout, type BaseDoc } from '@astera/rules/base2d';

/**
 * THE LAYOUT EDITOR (comparison row 20; CoC's "edit layout"). Moves stay on the phone as a draft,
 * may overlap for a while so two things can trade places, and are saved together in one LAYOUT
 * command once nothing is in trouble.
 */
export type Draft = Readonly<Record<string, { x: number; y: number }>>;

/** The base as the draft has it. */
export function editedDoc(doc: BaseDoc, draft: Draft): BaseDoc {
  return { ...doc, placed: { ...doc.placed, ...draft } };
}

/** Everything the draft leaves overlapping (both sides), outside the field or over its limit. */
export function layoutTrouble(doc: BaseDoc, draft: Draft): Set<string> {
  const legal = validateLayout(layoutOf(editedDoc(doc, draft)), commandCenterLevel(doc.econ));
  if (legal.ok) return new Set();
  return new Set(legal.errors.flatMap((e) => (e.code === 'OVERLAP' ? [e.id, e.with] : 'id' in e ? [e.id] : [])));
}

/** The moves to save: only what stands somewhere new. */
export function draftMoves(doc: BaseDoc, draft: Draft): { id: string; x: number; y: number }[] {
  return Object.entries(draft).flatMap(([id, at]) => {
    const was = doc.placed[id];
    return was && (was.x !== at.x || was.y !== at.y) ? [{ id, x: at.x, y: at.y }] : [];
  });
}
