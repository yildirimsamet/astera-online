import { describe, expect, it } from 'vitest';
import { LESSON_IDS } from '@astera/rules/siege2d';
import { COMMAND_PAD_SPEC, SHIPS, applyCommand, ccBlockers, km1Guard, limitAt, neutralSeed, shipMaxHp, starterBase, type ArmyShip, type BaseDoc, type BaseItemType } from '@astera/rules/base2d';
import type { AsteroidView, DailyQuests, RewardsView } from '../src/api/schemas.js';
import { cardPlace, goalKey, goalMet, nearestRock, nextGoal, probesOpen, raidTarget, reasonOf, type GoalFacts, type GoalWorld } from '../src/v2base/nextGoal.js';

/** THE NEXT GOAL (owner 2026-12-26, v2 growth phase 2): one pure answer to "what now?", row by row. */
const T0 = Date.UTC(2026, 11, 26, 12);
const RICH = { ALLOY: 5_000, CRYSTAL: 5_000, DEUTERIUM: 200 };
const BASICS = ['ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR', 'SHIPYARD', 'FLEET_HANGAR'] as const;
/** What stands before the first raid. */
const RAIDING = [...BASICS, 'LAUNCH_PAD', 'ALLOY_STORAGE', 'CRYSTAL_STORAGE'] as const;
/** Everything the KM 1 Command Center waits for. */
const KM1 = [...RAIDING, 'MINING_DOCK', 'BASTION', 'REPAIR_YARD'] as const;

type Site = BaseItemType | { type: BaseItemType; endsAt: number; level?: number };
const swarm = (n: number, hpLost = 0): ArmyShip[] => Array.from({ length: n }, () => ({ ship: 'SWARM', level: 1, hpLost }));
function base(sites: readonly Site[], over: { km?: number; resources?: Partial<typeof RICH>; army?: ArmyShip[]; docks?: number } = {}): BaseDoc {
  const doc = starterBase(T0);
  const km = over.km ?? 1;
  const docks = Array.from({ length: (over.docks ?? 2) - 1 }, (_, i) => ({ id: `dock${String(i)}`, type: 'BUILDER_DOCK' as const, level: 1 }));
  const built = sites.map((s, i) => typeof s === 'string' ? { id: `s${String(i)}`, type: s, level: 1 } : { id: `s${String(i)}`, type: s.type, level: s.level ?? 0, upgradeEndsAt: s.endsAt });
  return {
    ...doc, army: over.army ?? swarm(5),
    econ: { ...doc.econ, resources: { ...RICH, ...over.resources },
      buildings: [...doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b)), ...docks, ...built] },
  };
}
const chain = (id: string, progress: number, state: 'locked' | 'claimable' | 'claimed', goal = 1) => ({
  id, metric: id, progress, tiers: [{ id: `${id}:${String(goal)}`, goal, alloy: 100, crystal: 100, deuterium: 0, gems: 3, state }],
});
type Chains = Partial<Record<'RAID' | 'MINE' | 'PROBE' | 'CORE', { progress: number; state?: 'locked' | 'claimable' | 'claimed' }>>;
const rewards = (over: Chains = {}): RewardsView => ({
  chains: (['RAID', 'MINE', 'PROBE', 'CORE'] as const).map((id) => {
    const at = over[id] ?? { progress: 0 };
    return chain(id, at.progress, at.state ?? (at.progress >= (id === 'CORE' ? 2 : 1) ? 'claimed' : 'locked'), id === 'CORE' ? 2 : 1);
  }),
  claimable: 0,
});
const world = (id: string, x: number, km: number, over: Partial<GoalWorld> = {}): GoalWorld => ({ id, position: { x, y: 0, z: 0 }, neutralBase: { km, restUntil: null }, ...over });
const facts = (doc: BaseDoc, over: Partial<GoalFacts> = {}): GoalFacts => ({
  doc, now: T0, rewards: rewards(), rulesetVersion: 40, home: { x: 0, y: 0, z: 0 }, fleetOut: false, rocketAlone: false, upset: false, quickRaids: 0,
  worlds: [world('near', 20, 1), world('far', 60, 1)], underAttack: [], rock: 'rock1', mineOut: false, looked: new Set(), hasRoom: () => true, refused: new Set(), daily: null, lessons: null, report: false, ...over,
});
const done = { RAID: { progress: 1 }, MINE: { progress: 1 }, PROBE: { progress: 1 } } as const;
const without = (type: BaseItemType) => KM1.filter((t) => t !== type);

describe('the order of the goals', () => {
  it.each([
    ['a reward that is ready, before anything else', facts(base([]), { rewards: rewards({ MINE: { progress: 1, state: 'claimable' } }) }), 'REWARD:MINE:1'],
    ['the first raid reward before the others', facts(base([]), { rewards: rewards({ MINE: { progress: 1, state: 'claimable' }, RAID: { progress: 1, state: 'claimable' } }) }), 'REWARD:RAID:1'],
    ['the refinery', facts(base([])), 'BUILD:ALLOY_REFINERY'],
    ['the extractor', facts(base(['ALLOY_REFINERY'])), 'BUILD:CRYSTAL_EXTRACTOR'],
    ['the shipyard', facts(base(['ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR'])), 'BUILD:SHIPYARD'],
    ['the hangar', facts(base(['ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR', 'SHIPYARD'])), 'BUILD:FLEET_HANGAR'],
    ['the launch pad', facts(base(BASICS)), 'BUILD:LAUNCH_PAD'],
    ['the alloy storage', facts(base([...BASICS, 'LAUNCH_PAD'])), 'BUILD:ALLOY_STORAGE'],
    ['the crystal storage: without it the first raid\'s reward leaves its loot no room', facts(base([...BASICS, 'LAUNCH_PAD', 'ALLOY_STORAGE'])), 'BUILD:CRYSTAL_STORAGE'],
    ['a fleet, with fewer than five ships', facts(base(RAIDING, { army: swarm(4) })), 'FLEET'],
    ['the first raid', facts(base(RAIDING)), 'RAID'],
    ['the mining dock', facts(base(RAIDING), { rewards: rewards({ RAID: { progress: 1 } }) }), 'BUILD:MINING_DOCK'],
    ['the first mining run', facts(base([...RAIDING, 'MINING_DOCK']), { rewards: rewards({ RAID: { progress: 1 } }) }), 'MINE'],
    ['what else the Command Center waits for, the cheapest first', facts(base([...RAIDING, 'MINING_DOCK']), { rewards: rewards(done) }), 'BUILD:BASTION'],
    ['Command Center 2', facts(base(KM1), { rewards: rewards(done) }), 'CORE:2'],
    ['at KM 2 the radar', facts(base(KM1, { km: 2 }), { rewards: rewards({ RAID: { progress: 1 }, MINE: { progress: 1 }, CORE: { progress: 2 } }) }), 'BUILD:RADAR_STATION'],
    ['at KM 2 the first probe', facts(base([...KM1, 'RADAR_STATION'], { km: 2 }), { rewards: rewards({ RAID: { progress: 1 }, MINE: { progress: 1 }, CORE: { progress: 2 } }) }), 'PROBE'],
  ])('shows %s', (_name, given, key) => {
    const goal = nextGoal(given);
    expect(goal && goalKey(goal)).toBe(key);
    expect(goal?.state.kind).toBe('READY');
  });

  it('from KM 4 asks for the Command Runway once, and lets the day\'s jobs go on while it cannot be paid', () => {
    const at = (km: number, sites: readonly Site[] = KM1, over: object = { resources: { ALLOY: COMMAND_PAD_SPEC.cost } }) => nextGoal(facts(base(sites, { km, ...over }), { rewards: rewards(done) }));
    expect(at(COMMAND_PAD_SPEC.km - 1)).toBeNull();
    expect(at(COMMAND_PAD_SPEC.km)).toMatchObject({ kind: 'BUILD', type: 'COMMAND_PAD', state: { kind: 'READY' } });
    expect(at(COMMAND_PAD_SPEC.km, KM1, { resources: { ALLOY: 10 } })).toMatchObject({ type: 'COMMAND_PAD', state: { kind: 'SHORT', need: COMMAND_PAD_SPEC.cost } });
    expect(at(COMMAND_PAD_SPEC.km, [...KM1, 'COMMAND_PAD'])).toBeNull();
    expect(reasonOf('COMMAND_PAD')).toBe('COMMAND_PAD');
  });

  it('ends with Command Center 3 at KM 2, and is silent from KM 3 on', () => {
    let doc = base([...KM1, 'RADAR_STATION'], { km: 2 });
    for (const { type, missing } of ccBlockers(doc.econ)) {
      doc = { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, ...Array.from({ length: missing }, (_, i) => ({ id: `${type}${String(i)}`, type, level: 1 }))] } };
    }
    const all = rewards({ ...done, CORE: { progress: 2 } });
    const goal = nextGoal(facts(doc, { rewards: all }));
    expect(goal && goalKey(goal)).toBe('CORE:3');
    const km3 = { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 3 } : b)) } };
    expect(nextGoal(facts(km3, { rewards: rewards({ CORE: { progress: 3, state: 'claimable' } }) }))).toBeNull();
  });

  it('asks for the second of a building once the Command Center waits for it', () => {
    const doc = base([...KM1, 'RADAR_STATION'], { km: 2 });
    expect(limitAt('ALLOY_REFINERY', 2)).toBe(2);
    const goal = nextGoal(facts(doc, { rewards: rewards({ ...done, CORE: { progress: 2 } }) }));
    expect(goal?.kind).toBe('BUILD');
    if (goal?.kind === 'BUILD') expect(ccBlockers(doc.econ).map((b) => b.type)).toContain(goal.type);
  });
});

describe('why a building', () => {
  it('has its own reason for every building that can be a goal', () => {
    for (const km of [1, 2]) {
      const all = ccBlockers(base([], { km }).econ).map((b) => b.type);
      expect(all.length).toBeGreaterThan(5);
      for (const type of all) expect(reasonOf(type), type).toBe(type);
    }
  });
  it('says the Command Center waits only for a building without one', () => {
    expect(reasonOf('MORTAR')).toBe('other');
  });
});

describe('mixed old commanders', () => {
  it('puts the launch pad first for a KM 2 base without one', () => {
    const goal = nextGoal(facts(base(without('LAUNCH_PAD'), { km: 2 }), { rewards: rewards({ CORE: { progress: 2 } }) }));
    expect(goal && goalKey(goal)).toBe('BUILD:LAUNCH_PAD');
  });
  it('leads a KM 2 base that never raided to its first raid', () => {
    const goal = nextGoal(facts(base(KM1, { km: 2 }), { rewards: rewards({ CORE: { progress: 2 } }) }));
    expect(goal?.kind).toBe('RAID');
  });
  it('leads a commander whose fleet is gone to new ships, first raid won or not', () => {
    const goal = nextGoal(facts(base(KM1, { km: 2, army: [] }), { rewards: rewards({ ...done, CORE: { progress: 2 } }) }));
    expect(goal).toMatchObject({ kind: 'FLEET', tab: 'SHIPYARD', state: { kind: 'READY' } });
  });
  it('asks for everything a ship is paid with: past KM 1 alloy too, which the first army goes without', () => {
    const short = (km: number, resources: Partial<typeof RICH>) => nextGoal(facts(base(KM1, { km, army: [], resources }), { rewards: rewards({ ...done, CORE: { progress: 2 } }), mineOut: true }))?.state;
    expect(short(2, { ALLOY: 0 })).toMatchObject({ kind: 'SHORT', resource: 'ALLOY', have: 0, need: SHIPS.SWARM.trainCost[0]!.ALLOY });
    expect(short(1, { ALLOY: 0 })).toEqual({ kind: 'READY' });
  });
  it('waits for ships in the Repair Yard instead of asking for more', () => {
    const doc = { ...base(KM1, { army: [] }), repair: { endsAt: T0 + 60_000, ships: swarm(4, 40) } };
    expect(nextGoal(facts(doc, { rewards: rewards(done) }))?.kind).toBe('CORE');
  });
  it('counts only ships that can fight, and sends a full hangar of wrecks to the Repair Yard', () => {
    const wrecked = base(KM1, { army: swarm(2, 1e9) });
    expect(nextGoal(facts(wrecked, { rewards: rewards(done) }))).toMatchObject({ kind: 'FLEET', tab: 'SHIPYARD' });
    let full = wrecked;
    for (;;) {
      const next = applyCommand(full, { kind: 'TRAIN', ship: 'SWARM', count: 1 }, T0);
      if (!next.ok) break;
      full = { ...full, army: [...full.army, ...swarm(1, 30)] };
    }
    const hurt = { ...full, army: full.army.map((s) => ({ ...s, hpLost: 1e9 })) };
    expect(nextGoal(facts(hurt, { rewards: rewards(done) }))).toMatchObject({ kind: 'FLEET', tab: 'REPAIR' });
  });
  it('raids with fewer than five when the hangar holds no more and all of them are whole', () => {
    const big: ArmyShip[] = Array.from({ length: 4 }, () => ({ ship: 'VORTEX', level: 1, hpLost: 0 }));
    const doc = base(RAIDING, { army: big });
    expect(applyCommand(doc, { kind: 'TRAIN', ship: 'SWARM', count: 1 }, T0)).toMatchObject({ ok: false, code: 'NO_ROOM' });
    expect(nextGoal(facts(doc))?.kind).toBe('RAID');
    expect(raidTarget(facts(doc))?.id).toBe('near');
    // Two of them hurt: the yard first.
    const hurt = { ...base(KM1, { army: big }), army: big.map((s, i) => (i < 2 ? { ...s, hpLost: 1e9 } : s)) };
    expect(nextGoal(facts(hurt))).toMatchObject({ kind: 'FLEET', tab: 'REPAIR' });
    expect(raidTarget(facts(hurt))).toBeNull();
  });
});

/** Owner 2026-12-31: the second raid was offered the moment the first came home, to a fleet of wounded ships. */
describe('a fleet strong enough for a raid', () => {
  const hp = shipMaxHp('SWARM', 1);
  const TUTORIAL: ArmyShip[] = [...swarm(3), { ship: 'BULWARK', level: 1, hpLost: 0 }, { ship: 'SNIPER', level: 1, hpLost: 0 }];
  const won = { rewards: rewards({ RAID: { progress: 1 }, MINE: { progress: 1 } }), quickRaids: 2 };
  const without = [...RAIDING, 'MINING_DOCK'] as const;
  it('is the tutorial\'s, and one with a scratch', () => {
    expect(nextGoal(facts(base(RAIDING, { army: TUTORIAL })))?.kind).toBe('RAID');
    expect(nextGoal(facts(base(RAIDING, { army: [...swarm(4), ...swarm(1, hp * 0.3)] })))?.kind).toBe('RAID');
  });
  it('is counted by what its ships still take, not by how many there are: five half dead go to the yard', () => {
    const doc = base([...without, 'REPAIR_YARD'], { army: swarm(5, hp / 2) });
    expect(nextGoal(facts(doc, won))).toMatchObject({ kind: 'FLEET', tab: 'REPAIR', state: { kind: 'READY' } });
    expect(raidTarget(facts(doc, won))).toBeNull();
    const poor = base([...without, 'REPAIR_YARD'], { army: swarm(5, hp / 2), resources: { ALLOY: 0, CRYSTAL: 0 } });
    expect(nextGoal(facts(poor, { ...won, mineOut: true }))).toMatchObject({ kind: 'FLEET', tab: 'REPAIR', state: { kind: 'SHORT' } });
  });
  it('asks for a Repair Yard where none stands, and waits for one going up', () => {
    const doc = base(without, { army: swarm(5, hp / 2) });
    expect(nextGoal(facts(doc, won))).toMatchObject({ kind: 'BUILD', type: 'REPAIR_YARD' });
    const rising = base([...without, { type: 'REPAIR_YARD', endsAt: T0 + 60_000 }], { army: swarm(5, hp / 2) });
    expect(raidTarget(facts(rising, won))).toBeNull();
    expect(nextGoal(facts(rising, won))).toMatchObject({ kind: 'BUILD', type: 'BASTION' });
  });
  it('trains when mending alone would not be enough, and where no yard fits', () => {
    expect(nextGoal(facts(base([...without, 'REPAIR_YARD'], { army: swarm(2, hp / 2) }), won))).toMatchObject({ kind: 'FLEET', tab: 'SHIPYARD', ships: 2 });
    expect(nextGoal(facts(base(without, { army: swarm(4, hp / 2) }), { ...won, hasRoom: () => false }))).toMatchObject({ kind: 'FLEET', tab: 'SHIPYARD' });
  });
  it('is met once the yard has them or enough stand whole', () => {
    const goal = nextGoal(facts(base([...without, 'REPAIR_YARD'], { army: swarm(5, hp / 2) }), won))!;
    expect(goalMet(goal, facts(base(without, { army: swarm(5, hp / 2) }), won))).toBe(false);
    expect(goalMet(goal, facts(base(without, { army: swarm(5) }), won))).toBe(true);
    expect(goalMet(goal, facts({ ...base(without, { army: [] }), repair: { endsAt: T0 + 1, ships: swarm(5, hp / 2) } }, won))).toBe(true);
  });
});

describe('work in hand', () => {
  it('goes past a building that is going up', () => {
    const goal = nextGoal(facts(base([...BASICS, { type: 'LAUNCH_PAD', endsAt: T0 + 60_000 }])));
    expect(goal && goalKey(goal)).toBe('BUILD:ALLOY_STORAGE');
  });
  it('goes past the fleet and the raid while the fleet is out', () => {
    const doc = base(RAIDING, { army: [] });
    expect(nextGoal(facts(doc, { fleetOut: true }))).toMatchObject({ kind: 'BUILD', type: 'MINING_DOCK' });
  });
  /** Owner 2026-12-29: every raid's rocket flies home, one that lost every ship too. */
  describe('with every ship lost and the rocket riding home alone', () => {
    const out = { fleetOut: true, rocketAlone: true };
    it('asks for a new fleet at once', () => {
      expect(nextGoal(facts(base(RAIDING, { army: [] }), out))).toMatchObject({ kind: 'FLEET', tab: 'SHIPYARD', ships: 0, state: { kind: 'READY' } });
      expect(nextGoal(facts(base(RAIDING, { army: [], resources: { ALLOY: 0, CRYSTAL: 0 } }), out)), 'short').toMatchObject({ kind: 'FLEET', state: { kind: 'SHORT' } });
    });
    it('offers no raid before it is home, new ships or not', () => {
      const ready = base(RAIDING);
      expect(raidTarget(facts(ready, out))).toBeNull();
      expect(nextGoal(facts(ready, out))).toMatchObject({ kind: 'BUILD', type: 'MINING_DOCK' });
      expect(nextGoal(facts(ready))?.kind).toBe('RAID');
    });
  });
  it('goes past the fleet while ships are being trained', () => {
    const doc = base(RAIDING, { army: [] });
    const training = applyCommand(doc, { kind: 'TRAIN', ship: 'SWARM', count: 1 }, T0);
    expect(training.ok && nextGoal(facts(training.doc))).toMatchObject({ kind: 'BUILD', type: 'MINING_DOCK' });
  });
  it('goes past the first mining run while the Prospector is out or resting', () => {
    const doc = base([...RAIDING, 'MINING_DOCK']);
    const goal = nextGoal(facts(doc, { mineOut: true, rewards: rewards({ RAID: { progress: 1 } }) }));
    expect(goal?.kind).toBe('BUILD');
  });
  it('shows the running job, the soonest first, when nothing else can be done', () => {
    const doc = base([...without('BASTION').filter((t) => t !== 'REPAIR_YARD'), { type: 'BASTION', endsAt: T0 + 90_000 }, { type: 'REPAIR_YARD', endsAt: T0 + 30_000 }], { docks: 3 });
    const goal = nextGoal(facts(doc, { rewards: rewards(done) }));
    expect(goal).toMatchObject({ kind: 'RUNNING', type: 'REPAIR_YARD', state: { kind: 'RUNNING', endsAt: T0 + 30_000, totalMs: 60_000 } });
  });
  it('shows the Command Center going up, and not the order to raise it', () => {
    const doc = base(KM1);
    const raising = { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, upgradeEndsAt: T0 + 9_000 } : b)) } };
    expect(nextGoal(facts(raising, { rewards: rewards(done) }))).toMatchObject({ kind: 'RUNNING', type: 'COMMAND_CENTER' });
  });
});

describe('what stands in the way', () => {
  it('says what is short', () => {
    const doc = base(KM1, { resources: { ALLOY: 640 } });
    expect(nextGoal(facts(doc, { rewards: rewards(done) }))).toMatchObject({ kind: 'CORE', state: { kind: 'SHORT', resource: 'ALLOY', have: 640, need: 1_000 } });
  });
  it('goes past what is short to a goal paid with something else', () => {
    const doc = base(BASICS, { resources: { ALLOY: 100 } });
    expect(nextGoal(facts(doc))).toMatchObject({ kind: 'BUILD', type: 'ALLOY_STORAGE' });
    const poor = base(BASICS, { resources: { ALLOY: 100, CRYSTAL: 0 } });
    expect(nextGoal(facts(poor))).toMatchObject({ type: 'LAUNCH_PAD', state: { kind: 'SHORT', resource: 'ALLOY', have: 100, need: 500 } });
  });
  it('never offers a later goal that would spend what an earlier one saves for', () => {
    // The dock costs 300 alloy and could be paid; the pad (500 alloy) comes first and is being saved for.
    const doc = base([...BASICS, 'ALLOY_STORAGE'], { resources: { ALLOY: 400 } });
    expect(nextGoal(facts(doc))).toMatchObject({ kind: 'BUILD', type: 'LAUNCH_PAD', state: { kind: 'SHORT' } });
  });
  it('offers what costs nothing meanwhile: the raid that fills the store', () => {
    const doc = base([...BASICS, 'LAUNCH_PAD'], { resources: { ALLOY: 40, CRYSTAL: 40 } });
    expect(nextGoal(facts(doc))).toMatchObject({ kind: 'RAID', state: { kind: 'READY' } });
  });
  it('says when the next drone is free, while all are at work', () => {
    const doc = base([...BASICS, { type: 'BASTION', endsAt: T0 + 45_000 }], { docks: 1 });
    expect(nextGoal(facts(doc))).toMatchObject({ kind: 'BUILD', type: 'LAUNCH_PAD', state: { kind: 'DRONES', endsAt: T0 + 45_000 } });
  });
  it('says what is short, not that the drones are busy, when both are true', () => {
    const doc = base([...BASICS, { type: 'BASTION', endsAt: T0 + 45_000 }], { docks: 1, resources: { ALLOY: 10 } });
    expect(nextGoal(facts(doc))?.state.kind).toBe('SHORT');
  });
  it('goes past a building the base has no room for', () => {
    expect(nextGoal(facts(base(BASICS), { hasRoom: (type) => type !== 'LAUNCH_PAD' }))).toMatchObject({ kind: 'BUILD', type: 'ALLOY_STORAGE' });
  });
  it('goes past a reward the server refused on this visit', () => {
    const given = facts(base([]), { rewards: rewards({ MINE: { progress: 1, state: 'claimable' } }), refused: new Set(['MINE:1']) });
    expect(nextGoal(given)).toMatchObject({ kind: 'BUILD', type: 'ALLOY_REFINERY' });
  });
  it('is short of crystal for ships', () => {
    const doc = base([...RAIDING, 'MINING_DOCK'], { army: [], resources: { ALLOY: 0, CRYSTAL: 0 } });
    expect(nextGoal(facts(doc, { mineOut: true }))).toMatchObject({ kind: 'FLEET', state: { kind: 'SHORT', resource: 'CRYSTAL', have: 0 } });
  });
});

describe('the raid it leads to', () => {
  const doc = base(RAIDING);
  it('is the nearest open KM 1 base, before a nearer one of a higher level', () => {
    expect(raidTarget(facts(doc, { worlds: [world('km2', 5, 2), world('far', 60, 1), world('near', 20, 1)] }))?.id).toBe('near');
  });
  it('is never one that is resting, under attack, or a commander\'s', () => {
    const worlds = [world('rests', 5, 1, { neutralBase: { km: 1, restUntil: new Date(T0 + 1) } }), world('attacked', 6, 1), world('player', 7, 1, { neutralBase: undefined }), world('open', 50, 1)];
    expect(raidTarget(facts(doc, { worlds, underAttack: ['attacked'] }))?.id).toBe('open');
    expect(raidTarget(facts(doc, { worlds: [world('rested', 5, 1, { neutralBase: { km: 1, restUntil: new Date(T0) } })] }))?.id).toBe('rested');
  });
  it('is the nearest of the lowest level when no KM 1 base is open', () => {
    expect(raidTarget(facts(doc, { worlds: [world('km3', 5, 3), world('km2far', 70, 2), world('km2', 30, 2)] }))?.id).toBe('km2');
  });
  it('is none while the fleet will not fly: upset, or short of fuel', () => {
    expect(raidTarget(facts(doc, { upset: true }))).toBeNull();
    expect(raidTarget(facts(base(RAIDING, { resources: { DEUTERIUM: 0 } })))).toBeNull();
  });
  it('skips the goal when no base is open, so the player is never led to nothing', () => {
    expect(nextGoal(facts(doc, { worlds: [] }))).toMatchObject({ kind: 'BUILD', type: 'MINING_DOCK' });
  });
  it('promises the one-minute flight only where it is one: a quick raid left, over a KM 1 base', () => {
    expect(nextGoal(facts(doc, { quickRaids: 2 }))).toMatchObject({ kind: 'RAID', planetId: 'near', quick: true });
    expect(nextGoal(facts(doc, { quickRaids: 0 }))).toMatchObject({ kind: 'RAID', quick: false });
    expect(nextGoal(facts(doc, { quickRaids: 2, worlds: [world('km2', 30, 2)] }))).toMatchObject({ kind: 'RAID', quick: false });
  });
});

/** Owner 2026-12-31: all three met the same Swarm. */
describe('the first three raids meet three different guards', () => {
  const by = (guard: string, i = 0) => Array.from({ length: 60 }, (_, n) => `w${String(n)}`).filter((id) => km1Guard(neutralSeed(id)) === guard)[i]!;
  const doc = base(RAIDING);
  const worlds = [world(by('SNIPER'), 10, 1), world(by('SWARM'), 20, 1), world(by('SHIELD'), 30, 1), world(by('SWARM', 1), 5, 2)];
  it.each([[3, 'SWARM'], [2, 'SHIELD'], [1, 'SNIPER']] as const)('with %i quick flights left the nearest kept by a %s', (quickRaids, guard) => {
    expect(raidTarget(facts(doc, { worlds, quickRaids }))?.id).toBe(by(guard));
  });
  it('takes the nearest when no such base is open, or the fuel does not reach it, and after the three', () => {
    expect(raidTarget(facts(doc, { worlds: worlds.slice(0, 2), quickRaids: 2 }))?.id).toBe(by('SNIPER'));
    expect(raidTarget(facts(doc, { worlds, quickRaids: 0 }))?.id).toBe(by('SNIPER'));
    const far = [world(by('SWARM'), 5, 1), world(by('SHIELD'), 5_000_000, 1)];
    expect(raidTarget(facts(doc, { worlds: far, quickRaids: 2 }))?.id).toBe(by('SWARM'));
  });
});

/** Owner 2026-12-31: the probe is met in its own goal, not before. */
describe('when probes open', () => {
  const radar = [...KM1, 'RADAR_STATION'] as const;
  const at = (sites: readonly Site[], km: number, over: Partial<GoalFacts> = {}) => {
    const f = facts(base(sites, { km }), { rewards: rewards({ RAID: { progress: 1 }, MINE: { progress: 1 }, CORE: { progress: 2 } }), ...over });
    return { open: probesOpen(f.doc, f.rewards, f.quickRaids), offered: nextGoal(f)?.kind === 'PROBE' };
  };
  it('at KM 2 with the radar standing and the first three raids behind, as the goal does', () => {
    expect(at(radar, 2)).toEqual({ open: true, offered: true });
    expect(at(KM1, 2)).toEqual({ open: false, offered: false });
    expect(at(radar, 2, { quickRaids: 1, worlds: [] })).toEqual({ open: false, offered: false });
    expect(at(KM1, 1)).toEqual({ open: false, offered: false });
  });
  it('stay open for whoever sent one, and for everyone from KM 3 on', () => {
    expect(at(KM1, 1, { rewards: rewards({ PROBE: { progress: 1 } }) }).open).toBe(true);
    expect(at(KM1, 3).open).toBe(true);
  });
});

/** Owner 2026-12-31: the probe came home and nobody said what it was for. */
describe('the report a probe brought home', () => {
  const doc = base([...KM1, 'RADAR_STATION'], { km: 2 });
  const sent = { ...done, CORE: { progress: 2 } } as const;
  it('is looked at before the road goes on, after a reward, and is met once it was read', () => {
    const goal = nextGoal(facts(doc, { rewards: rewards(sent), report: true }));
    expect(goal).toMatchObject({ kind: 'LOOK', state: { kind: 'READY' } });
    expect(nextGoal(facts(doc, { rewards: rewards({ ...sent, PROBE: { progress: 1, state: 'claimable' } }), report: true }))?.kind).toBe('REWARD');
    expect(goalMet(goal!, facts(doc, { report: true }))).toBe(false);
    expect(goalMet(goal!, facts(doc))).toBe(true);
  });
  it('is no goal from KM 3 on', () => {
    expect(nextGoal(facts(base([...KM1, 'RADAR_STATION'], { km: 3 }), { rewards: rewards(sent), report: true }))?.kind).not.toBe('LOOK');
  });
});

describe('the quick raids left after the first (2026-12-27)', () => {
  const again = { quickRaids: 2, rewards: rewards({ RAID: { progress: 1 }, MINE: { progress: 1 } }) };
  const doc = base([...RAIDING, 'MINING_DOCK']);
  const km2 = base([...RAIDING, 'MINING_DOCK'], { km: 2 });
  it('leads to the next KM 1 base after the first mining run and before the radar, with the count', () => {
    expect(nextGoal(facts(doc, again))).toMatchObject({ kind: 'RAID', planetId: 'near', quick: true, left: 2, won: 1, state: { kind: 'READY' } });
    expect(nextGoal(facts(km2, again))).toMatchObject({ kind: 'RAID', left: 2 });
    expect(nextGoal(facts(km2, { ...again, quickRaids: 0 }))).toMatchObject({ kind: 'BUILD', type: 'RADAR_STATION' });
    expect(nextGoal(facts(doc, { ...again, rewards: rewards({ RAID: { progress: 1 } }) }))?.kind).toBe('MINE');
    expect(nextGoal(facts(base(RAIDING), again))).toMatchObject({ kind: 'BUILD', type: 'MINING_DOCK' });
  });
  it('is no goal when only higher bases are open, or no fleet can leave', () => {
    expect(nextGoal(facts(doc, { ...again, worlds: [world('km2', 5, 2)] }))?.kind).toBe('BUILD');
    expect(nextGoal(facts(doc, { ...again, underAttack: ['near', 'far'] }))?.kind).toBe('BUILD');
    expect(nextGoal(facts(doc, { ...again, fleetOut: true }))?.kind).toBe('BUILD');
  });
  it('is met by one more win, never by the wins before it', () => {
    const goal = nextGoal(facts(doc, again))!;
    const after = (progress: number) => facts(doc, { rewards: rewards({ RAID: { progress }, MINE: { progress: 1 } }) });
    expect(goalMet(goal, after(1))).toBe(false);
    expect(goalMet(goal, after(2))).toBe(true);
    const third = nextGoal(facts(doc, { quickRaids: 1, rewards: rewards({ RAID: { progress: 2 }, MINE: { progress: 1 } }) }))!;
    expect(third).toMatchObject({ kind: 'RAID', left: 1, won: 2 });
    expect(goalMet(third, after(2))).toBe(false);
    expect(goalMet(third, after(3))).toBe(true);
  });
});

describe('the first mining run and the first probe', () => {
  it('goes past the mining run when no rock can be reached', () => {
    const doc = base([...RAIDING, 'MINING_DOCK']);
    expect(nextGoal(facts(doc, { rock: null, rewards: rewards({ RAID: { progress: 1 } }) }))?.kind).toBe('BUILD');
  });
  it('sends the probe at an abandoned base the raid could take', () => {
    const doc = base([...KM1, 'RADAR_STATION'], { km: 2 });
    const given = facts(doc, { rewards: rewards({ RAID: { progress: 1 }, MINE: { progress: 1 }, CORE: { progress: 2 } }) });
    expect(nextGoal(given)).toMatchObject({ kind: 'PROBE', planetId: 'near' });
    // A probe has a price, in two resources.
    const poor = { ...doc, econ: { ...doc.econ, resources: { ALLOY: 5_000, CRYSTAL: 20, DEUTERIUM: 50 } } };
    expect(nextGoal({ ...given, doc: poor })).toMatchObject({ kind: 'PROBE', state: { kind: 'SHORT', resource: 'CRYSTAL', have: 20, need: 100 } });
  });
  it('sends the probe where the commander has not looked yet, and to the nearest base once every one is known', () => {
    const given = facts(base([...KM1, 'RADAR_STATION'], { km: 2 }), { rewards: rewards({ RAID: { progress: 1 }, MINE: { progress: 1 }, CORE: { progress: 2 } }) });
    expect(nextGoal({ ...given, looked: new Set(['near']) })).toMatchObject({ kind: 'PROBE', planetId: 'far' });
    expect(nextGoal({ ...given, looked: new Set(['near']), worlds: [...given.worlds, world('km2', 5, 2)] })).toMatchObject({ kind: 'PROBE', planetId: 'far' });
    expect(nextGoal({ ...given, looked: new Set(['near', 'far']) })).toMatchObject({ kind: 'PROBE', planetId: 'near' });
    // A raid still goes to the nearest one, looked at or not.
    expect(nextGoal(facts(base(KM1), { looked: new Set(['near']) }))).toMatchObject({ kind: 'RAID', planetId: 'near' });
  });
  it('picks the nearest rock that can still be caught', () => {
    const rock = (id: string, radius: number, over: Partial<AsteroidView> = {}): AsteroidView => ({ id, level: 1, ore: 500, oreRemaining: 500, crystalShare: 0.3, radius, period: 1e9, phase: 0, inclination: 0, ascendingNode: 0,
      speed: 0, appearsAt: 0, expiresAt: 10_000, active: true, isotopeRich: false, deuteriumShare: null, ...over });
    const home = { x: 0, y: 0, z: 0 };
    expect(nearestRock([rock('b', 80), rock('a', 30)], home, 5, 0)).toBe('a');
    expect(nearestRock([rock('gone', 30, { expiresAt: 1 }), rock('empty', 20, { oreRemaining: 0 }), rock('asleep', 10, { active: false }), rock('b', 80)], home, 5, 0)).toBe('b');
    expect(nearestRock([], home, 5, 0)).toBeNull();
    expect(nearestRock([rock('a', 30)], null, 5, 0)).toBeNull();
  });
});

describe('a goal is met', () => {
  const before = facts(base(BASICS));
  const pad = nextGoal(before)!;
  it('when its building is set down, and not before', () => {
    expect(goalMet(pad, before)).toBe(false);
    expect(goalMet(pad, facts(base([...BASICS, { type: 'LAUNCH_PAD', endsAt: T0 + 60_000 }])))).toBe(true);
  });
  it('when its reward is taken', () => {
    const goal = nextGoal(facts(base([]), { rewards: rewards({ RAID: { progress: 1, state: 'claimable' } }) }))!;
    expect(goalMet(goal, facts(base([]), { rewards: rewards({ RAID: { progress: 1, state: 'claimed' } }) }))).toBe(true);
    expect(goalMet(goal, facts(base([]), { rewards: rewards({ RAID: { progress: 1, state: 'claimable' } }), refused: new Set(['RAID:1']) }))).toBe(false);
  });
  it('when the ships are ordered, the raid is won, the craft has left, the probe is sent, the Command Center goes up', () => {
    const ready = RAIDING;
    const fleet = nextGoal(facts(base(ready, { army: [] })))!;
    expect(goalMet(fleet, facts(base(ready, { army: swarm(5) })))).toBe(true);
    expect(goalMet(fleet, facts(base(ready, { army: swarm(4) })))).toBe(false);
    const raid = nextGoal(facts(base(ready)))!;
    expect(goalMet(raid, facts(base(ready), { fleetOut: true }))).toBe(false);
    expect(goalMet(raid, facts(base(ready), { rewards: rewards({ RAID: { progress: 1 } }) }))).toBe(true);
    const mine = nextGoal(facts(base([...ready, 'MINING_DOCK']), { rewards: rewards({ RAID: { progress: 1 } }) }))!;
    expect(goalMet(mine, facts(base([...ready, 'MINING_DOCK']), { mineOut: true }))).toBe(true);
    const core = nextGoal(facts(base(KM1), { rewards: rewards(done) }))!;
    expect(goalMet(core, facts(base(KM1), { rewards: rewards(done) }))).toBe(false);
    expect(goalMet(core, facts(base(KM1, { km: 2 }), { rewards: rewards(done) }))).toBe(true);
  });
});

/** THREE SMALL JOBS A DAY (owner 2026-12-26, v2 growth phase 8): the card's one place on the base, and who stands in it. */
describe('the one card place', () => {
  type State = 'locked' | 'claimable' | 'claimed';
  const day = (raid: State, mine: State, probe: State, over: { mined?: number; resetsAt?: number } = {}): DailyQuests => {
    const row = (id: string, goal: number, state: State, progress = state === 'locked' ? 0 : goal) => ({ id, goal, progress, state, alloy: 100, crystal: 100, deuterium: 0, honor: 0 });
    const quests = [row('RAID', 1, raid), row('MINE', 2, mine, over.mined), row('PROBE', 1, probe)];
    return { day: '2026-12-26', resetsAt: new Date(over.resetsAt ?? T0 + 60_000), quests, claimable: quests.filter((q) => q.state === 'claimable').length };
  };
  const fresh = day('locked', 'locked', 'locked');
  const waiting = day('claimable', 'locked', 'locked');
  const paid = day('claimed', 'claimed', 'claimed');
  const won = rewards({ RAID: { progress: 1, state: 'claimable' } });
  const at = (km: number, over: Partial<GoalFacts> = {}) => facts(base([...KM1, 'RADAR_STATION'], { km }), { rewards: rewards({ ...done, CORE: { progress: km } }), ...over });
  const keyOf = (raided: boolean, f: GoalFacts | null) => { const place = cardPlace(raided, f); return place === null || place === 'RAIDED' ? place : goalKey(place); };

  it.each<[string, boolean, GoalFacts | null, string | null]>([
    ['1: an unread attack stands before everything', true, at(3, { daily: waiting }), 'RAIDED'],
    ['1: below Command Center 3 too, before a milestone', true, facts(base([]), { rewards: won, daily: waiting }), 'RAIDED'],
    ['1: and while the rest is still being read', true, null, 'RAIDED'],
    ['2: a milestone reward on the road, before the day\'s', false, facts(base([]), { rewards: won, daily: waiting }), 'REWARD:RAID:1'],
    ['2: the day\'s reward, before the road', false, facts(base([]), { daily: waiting }), 'PURSE:RAID'],
    ['2: the day\'s reward, before the day\'s next job', false, at(3, { daily: day('claimed', 'claimable', 'locked') }), 'PURSE:MINE'],
    ['3: the road at Command Center 1', false, facts(base([]), { daily: fresh }), 'BUILD:ALLOY_REFINERY'],
    ['3: the road at Command Center 2, never a job', false, at(2, { daily: fresh }), nextGoal(at(2)) && goalKey(nextGoal(at(2))!)],
    ['4: the day\'s job from Command Center 3 on', false, at(3, { daily: fresh }), 'JOB:RAID'],
    ['4: at Command Center 9 as well', false, at(9, { daily: day('claimed', 'locked', 'locked') }), 'JOB:MINE'],
    ['nothing once all three are paid', false, at(3, { daily: paid }), null],
    ['nothing at Command Center 3 with no list from the server', false, at(3), null],
    ['nothing with an empty list: an API one release behind', false, at(3, { daily: { ...fresh, quests: [] } }), null],
    ['nothing from a list whose day is over, until the new one is read', false, at(3, { daily: day('claimable', 'locked', 'locked', { resetsAt: T0 }) }), null],
    ['nothing while the rest is still being read', false, null, null],
  ])('%s', (_name, raided, given, key) => { expect(keyOf(raided, given)).toBe(key); });

  it('shows the first job that can be done now, and the first left when none can', () => {
    const job = (over: Partial<GoalFacts>, daily = fresh) => { const goal = cardPlace(false, at(3, { daily, ...over })); return goal && goal !== 'RAIDED' ? goalKey(goal) : null; };
    expect(job({ fleetOut: true })).toBe('JOB:MINE');
    expect(job({ fleetOut: true, rocketAlone: true }), 'the rocket is not home').toBe('JOB:MINE');
    expect(job({ upset: true })).toBe('JOB:MINE');
    expect(job({ doc: base(KM1, { km: 3, army: [] }) })).toBe('JOB:MINE');
    expect(job({ fleetOut: true, mineOut: true })).toBe('JOB:PROBE');
    expect(job({ fleetOut: true, rock: null })).toBe('JOB:PROBE');
    expect(job({ fleetOut: true, mineOut: true }, day('locked', 'locked', 'claimed'))).toBe('JOB:RAID');
  });
  it('carries the count, the reward and the nearest rock, and no target for a raid or a probe', () => {
    const half = day('claimed', 'locked', 'locked', { mined: 1 });
    expect(cardPlace(false, at(3, { daily: half }))).toEqual({ kind: 'JOB', id: 'MINE', goal: 2, progress: 1, reward: { alloy: 100, crystal: 100, deuterium: 0 }, asteroidId: 'rock1', state: { kind: 'READY' } });
    for (const daily of [fresh, day('claimed', 'claimed', 'locked')]) expect(JSON.stringify(cardPlace(false, at(3, { daily })))).not.toMatch(/near|far|rock1/);
  });
  it('a reward the server refused steps aside', () => {
    expect(keyOf(false, at(3, { daily: waiting, refused: new Set(['RAID']) }))).toBe('JOB:MINE');
  });
  it('is met when the job is done, and when its reward is taken; never by a new day', () => {
    const job = nextGoal(at(3, { daily: fresh }))!;
    expect(goalMet(job, at(3, { daily: fresh }))).toBe(false);
    expect(goalMet(job, at(3, { daily: waiting }))).toBe(true);
    expect(goalMet(job, at(3, { daily: null }))).toBe(false);
    const purse = nextGoal(at(3, { daily: waiting }))!;
    expect(goalMet(purse, at(3, { daily: waiting }))).toBe(false);
    expect(goalMet(purse, at(3, { daily: day('claimed', 'locked', 'locked') }))).toBe(true);
    expect(goalMet(purse, at(3, { daily: fresh }))).toBe(false);
  });
});

/** THE NEXT CHAPTER (review 2026-12-28): offered only while the commander can do nothing but wait. */
describe('the next chapter', () => {
  const chapters = (won: number, paid = won) => ({ lessons: LESSON_IDS.map((id, k) => ({ id, reward: { alloy: 1, crystal: 1, gems: k + 1 },
    state: k < paid ? 'claimed' as const : k < won ? 'passed' as const : k === won ? 'open' as const : 'locked' as const })) });
  const HAIL = { kind: 'LESSON', id: 'HAIL', nth: 2, gems: 2, state: { kind: 'READY' } };
  const all = rewards(done);
  const running = facts(base([...without('REPAIR_YARD'), { type: 'REPAIR_YARD', endsAt: T0 + 60_000 }]), { rewards: all });
  const drones = facts(base([...without('REPAIR_YARD'), { type: 'BASTION', endsAt: T0 + 60_000, level: 1 }], { docks: 1 }), { rewards: all });
  const at3 = facts(base([...KM1, 'RADAR_STATION'], { km: 3 }), { rewards: rewards({ ...done, CORE: { progress: 3 } }) });
  it.each([['only its work is left', running], ['every drone is at work', drones], ['nothing is left at Command Center 3', at3]])('comes when %s', (_name, f) => {
    expect(nextGoal(f)?.state.kind ?? 'NONE').toMatch(/RUNNING|DRONES|NONE/);
    expect(nextGoal({ ...f, lessons: chapters(1) })).toEqual(HAIL);
    expect(nextGoal({ ...f, lessons: chapters(1, 0) }), 'a reward not taken yet does not stand in its way').toEqual(HAIL);
    expect(nextGoal({ ...f, lessons: chapters(6) })).toEqual(nextGoal(f));
    expect(nextGoal({ ...f, lessons: null })).toEqual(nextGoal(f));
  });
  it('never takes the place of what can be done, or of what is short', () => {
    const ready = facts(base(KM1), { rewards: all }), short = facts(base(KM1, { resources: { ALLOY: 0 } }), { rewards: all });
    expect(nextGoal(ready)?.state.kind).toBe('READY');
    expect(nextGoal(short)?.state.kind).toBe('SHORT');
    for (const f of [ready, short]) expect(nextGoal({ ...f, lessons: chapters(1) })).toEqual(nextGoal(f));
    const job = { day: '2026-12-26', resetsAt: new Date(T0 + 60_000), claimable: 0, quests: [{ id: 'RAID', goal: 1, progress: 0, state: 'locked' as const, alloy: 1, crystal: 1, deuterium: 0, honor: 0 }] };
    expect(nextGoal({ ...at3, daily: job, lessons: chapters(1) })?.kind).toBe('JOB');
  });
  it('waits for the first won raid', () => {
    expect(nextGoal({ ...at3, rewards: rewards(), lessons: chapters(0) })).toBeNull();
  });
  it('is met once that chapter is won, paid or not', () => {
    const goal = nextGoal({ ...at3, lessons: chapters(1) })!;
    expect(goalKey(goal)).toBe('LESSON:HAIL');
    expect(goalMet(goal, { ...at3, lessons: chapters(1) })).toBe(false);
    expect(goalMet(goal, { ...at3, lessons: null })).toBe(false);
    for (const lessons of [chapters(2, 1), chapters(2)]) expect(goalMet(goal, { ...at3, lessons })).toBe(true);
  });
});
