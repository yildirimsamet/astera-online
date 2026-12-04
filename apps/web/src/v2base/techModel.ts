import {
  TECHS, TECH_BRANCHES, applyCommand, hasTech,
  type BaseDoc, type StoredResource, type TechBranch, type TechId,
} from '@astera/rules/base2d';

/**
 * THE LAB'S SPECIALISATION TREE (G2). Four branches × four steps, grouped in branch then step
 * order. Each tile's state and refusal come straight from the rules (`applyCommand`).
 */
export type TechState = 'done' | 'running' | 'next' | 'locked';

export type TechLock =
  | { kind: 'prereq'; tech: TechId }
  | { kind: 'lab'; level: number };

export interface TechRow {
  id: TechId;
  branch: TechBranch;
  step: 1 | 2 | 3 | 4;
  cost: number;
  resource: StoredResource;
  seconds: number;
  lab: number;
  requires: TechId | null;
  state: TechState;
  endsAt: number | null;
  refusal: string | null;
  lockReason: TechLock | null;
}

export interface TechBranchGroup {
  branch: TechBranch;
  steps: TechRow[];
}

const labLevel = (doc: BaseDoc): number =>
  Math.max(0, ...doc.econ.buildings.filter((b) => b.type === 'RESEARCH_LAB').map((b) => b.level));

const WJ = '\u2060';
const NBSP = '\u00A0';

/** Keeps a signed or spaced percentage (e.g. "−%20", "+10%", "−20 %") on one line in every locale. */
export function keepSignedPercent(text: string): string {
  return text
    .replace(/([+\-−])(?=%?\d)/g, `$1${WJ}`)
    .replace(/%(?=\d)/g, `%${WJ}`)
    .replace(/(\d) (?=%)/g, `$1${NBSP}`)
    .replace(/(\d)(?=%)/g, `$1${WJ}`);
}

/** `doc` must be settled to `now`. */
export function techBranches(doc: BaseDoc, now: number): TechBranchGroup[] {
  const lab = labLevel(doc);
  const running = doc.researching && 'tech' in doc.researching ? doc.researching : null;
  return TECH_BRANCHES.map((branch) => ({
    branch,
    steps: TECHS.filter((spec) => spec.branch === branch).map((spec): TechRow => {
      const answer = applyCommand(doc, { kind: 'RESEARCH_TECH', tech: spec.id }, now);
      const refusal = answer.ok ? null : answer.code;
      if (hasTech(doc, spec.id)) {
        return { ...spec, state: 'done', endsAt: null, refusal, lockReason: null };
      }
      if (running?.tech === spec.id) {
        return { ...spec, state: 'running', endsAt: running.endsAt, refusal, lockReason: null };
      }
      if (spec.requires !== null && !hasTech(doc, spec.requires)) {
        return { ...spec, state: 'locked', endsAt: null, refusal, lockReason: { kind: 'prereq', tech: spec.requires } };
      }
      if (lab < spec.lab) {
        return { ...spec, state: 'locked', endsAt: null, refusal, lockReason: { kind: 'lab', level: spec.lab } };
      }
      return { ...spec, state: 'next', endsAt: null, refusal, lockReason: null };
    }),
  }));
}
