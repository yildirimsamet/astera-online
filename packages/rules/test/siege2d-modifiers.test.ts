import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { raisedBy, raisedHp } from '../src/base2d/tech.js';
import { MODULES } from '../src/base2d/modules.js';
import { shipLevelStats } from '../src/base2d/ships.js';
import type { ShipType } from '../src/base2d/ships.js';
import {
  ARMOR_FLOOR, DEATH_BLAST, FIELD_ROLE, FORMATIONS, MEYDAN, createField, createSiege, deployShip, hurtUnit,
  bodiesOf, deathBlastOf, moduleEffects, stepField, stepSiege, type FieldState, type FleetShip, type Formation, type SiegeLayoutItem,
} from '../src/siege2d/index.js';
import type { ModuleId } from '../src/base2d/modules.js';
import { homeLine } from './homeLine.js';

/**
 * FAZ 3 — ONE PIPELINE FOR EVERY PART (docs/filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md §4.3; SB-04 apply once).
 * Parts only add into named buckets; the engine reads buckets, never part names. Percent buckets add to research
 * (never multiply with it). Parts work on the field and in the siege (owner 2026-12-14: siege kept minimal).
 */
type Mods = { id: ModuleId; level: number }[];
const ships = (comp: Partial<Record<ShipType, number>>, modules?: Mods): FleetShip[] =>
  Object.entries(comp).flatMap(([ship, n]) =>
    Array.from({ length: n }, () => ({ ship: ship as ShipType, level: 1, hpLost: 0, ...(modules ? { modules } : {}) })));

function field(attack: FleetShip[], defence: FleetShip[], seed = 1, aForm: Formation = 'STANDARD', dForm: Formation = 'STANDARD', boosts = {}): FieldState {
  return createField({ seed, attack: { fleet: attack, places: homeLine(attack, aForm) }, defence: { fleet: defence, formation: dForm }, boosts });
}
const play = (s: FieldState): FieldState => {
  for (let i = 0; i < MEYDAN.maxSeconds * MEYDAN.tickRate && !s.finished; i++) stepField(s);
  return s;
};

describe('one ship, many bodies: a per-ship effect is split across them (owner 2026-12-14)', () => {
  it('Death Shrapnel works from the whole ship and splits over its bodies', () => {
    expect(bodiesOf('SWARM')).toBe(3);
    // A Swarm ship (3 × 78 hp) at 16 %: max(22, 37.44) for the ship, 12.48 per drone; a 22 floor would be 7.33 per drone.
    expect(deathBlastOf(78, 16, 3)).toBeCloseTo(37.44 / 3, 9);
    expect(deathBlastOf(20, 16, 3)).toBeCloseTo(22 / 3, 9);
    expect(deathBlastOf(475, 24, 1)).toBeCloseTo(114, 9);
    expect(deathBlastOf(78, 0, 3)).toBe(0);
  });

  it('the engine asks how many bodies a ship has, never whether it is the Swarm', () => {
    const dir = join(__dirname, '../src/siege2d');
    const named = readdirSync(dir).filter((f) => f.endsWith('.ts')).flatMap((f) =>
      readFileSync(join(dir, f), 'utf8').split('\n').map((line, i) => ({ f, i: i + 1, line }))
        .filter(({ line }) => /ship\s*===\s*'SWARM'/.test(line)).map(({ f, i }) => `${f}:${String(i)}`));
    expect(named).toEqual([]);
  });
});

describe('moduleEffects: parts sum into buckets', () => {
  it('bursts out to the close band (owner 2026-12-14: 2.4 tiles never reached a foe; ships die 3.8–6.8 tiles apart)', () => {
    expect(DEATH_BLAST).toEqual({ radius: 6, siegeRadius: 1.2, min: 22, armorIgnore: 0.5 });
  });
  it('reads each part’s level from the table and adds same buckets together', () => {
    const none = moduleEffects(undefined);
    expect(Object.values(none).every((v) => v === 0)).toBe(true);
    expect(moduleEffects([{ id: 'POWER_CORE', level: 2 }, { id: 'REINFORCED_HULL', level: 3 }])).toEqual({ ...none, dmgPct: 11, hpPct: 18 });
    expect(moduleEffects([{ id: 'FRACTURE_AMP', level: 1 }, { id: 'DEATH_SHRAPNEL', level: 3 }])).toEqual({ ...none, vsBrokenPct: 18, deathBlastPct: 18 });
    expect(moduleEffects([{ id: 'RICOCHET', level: 1 }, { id: 'REACTIVE_PLATES', level: 3 }])).toEqual({ ...none, ricochetPct: 25, plates: 3 });
  });
});

describe('stat parts on the field', () => {
  it('adds hull and gun percents to research in one bucket, never multiplied', () => {
    const s = field(ships({ SNIPER: 1 }, [{ id: 'REINFORCED_HULL', level: 1 }]), ships({ SWARM: 1 }), 1, 'STANDARD', 'STANDARD', { shipHp: 10, shipDmg: 5 });
    const u = s.ships.find((x) => x.team === 'ATTACK')!;
    expect(u.maxHp).toBe(raisedHp(FIELD_ROLE.SNIPER.hp, 20));
    expect(u.hitDamage).toBe(raisedBy(FIELD_ROLE.SNIPER.blow, 5));
    const c = field(ships({ SNIPER: 1 }, [{ id: 'POWER_CORE', level: 3 }]), ships({ SWARM: 1 }), 1, 'STANDARD', 'STANDARD', { shipDmg: 5 });
    expect(c.ships.find((x) => x.team === 'ATTACK')!.hitDamage).toBe(raisedBy(FIELD_ROLE.SNIPER.blow, 19));
  });

  it('works for the home fleet too, and Power Core strengthens a Repair ship’s mend', () => {
    const s = field(ships({ SWARM: 1 }), ships({ REPAIR: 1 }, [{ id: 'POWER_CORE', level: 1 }, { id: 'REINFORCED_HULL', level: 2 }]));
    const r = s.ships.find((x) => x.team === 'DEFENSE')!;
    expect(r.heal).toBe(raisedBy(-FIELD_ROLE.REPAIR.blow, 8));
    expect(r.maxHp).toBe(raisedHp(FIELD_ROLE.REPAIR.hp, 14));
  });
});

describe('Fracture Amp: more damage to a broken target', () => {
  const firstHit = (mods: Mods | undefined, shredded: number): number => {
    const s = field(ships({ SNIPER: 1 }, mods), ships({ BULWARK: 1 }));
    const sniper = s.ships.find((x) => x.team === 'ATTACK')!;
    const tank = s.ships.find((x) => x.team === 'DEFENSE')!;
    for (let i = 0; i < 60 * MEYDAN.tickRate; i++) {
      tank.shredded = shredded; tank.shredTicks = 1_000_000;
      stepField(s);
      const hit = s.events.find((e) => e.kind === 'HIT' && e.by === sniper.idx && e.to === tank.idx);
      if (hit?.kind === 'HIT') return hit.amount;
    }
    throw new Error('the sniper never hit');
  };

  it('adds its percent before armor when the armor is broken, and nothing to a whole target', () => {
    const armor = FIELD_ROLE.BULWARK.armor;
    const plain = firstHit(undefined, 4);
    const raw = plain + (armor - 4);
    expect(firstHit([{ id: 'FRACTURE_AMP', level: 1 }], 4)).toBeCloseTo(raw * 1.18 - (armor - 4), 6);
    expect(firstHit([{ id: 'FRACTURE_AMP', level: 3 }], 0)).toBeCloseTo(firstHit(undefined, 0), 9);
  });
});

describe('Death Shrapnel: a thermal shock where the ship dies', () => {
  it('each dead ship wearing it bursts exactly once, the tick after it dies, hitting only foes in reach with half their armor', () => {
    const s = field(ships({ SWARM: 6 }, [{ id: 'DEATH_SHRAPNEL', level: 1 }]), ships({ BULWARK: 2 }), 3);
    const burst = new Map<number, number>();
    const diedAt = new Map<number, number>();
    let checked = 0;
    for (let i = 0; i < MEYDAN.maxSeconds * MEYDAN.tickRate && !s.finished; i++) {
      stepField(s);
      for (const e of s.events) {
        if (e.kind === 'DOWN') diedAt.set(e.to, s.tick);
        if (e.kind !== 'SHRAPNEL') continue;
        const by = s.ships[e.by]!;
        expect(by.team).toBe('ATTACK');
        expect(e.radius).toBe(DEATH_BLAST.radius);
        expect(burst.has(e.by)).toBe(false);
        burst.set(e.by, s.tick);
        expect(diedAt.get(e.by)).toBe(s.tick - 1);
        const damage = deathBlastOf(by.maxHp, MODULES.DEATH_SHRAPNEL.effect.deathBlastPct![0], bodiesOf(by.ship));
        for (const h of s.events) {
          if (h.kind !== 'HIT' || h.by !== e.by) continue;
          const to = s.ships[h.to]!;
          expect(to.team).toBe('DEFENSE');
          // Its last shot, in flight as it died, may land on the tick it bursts: a blow of its gun, not of the blast.
          if (h.amount === Math.max(by.hitDamage * ARMOR_FLOOR, by.hitDamage - to.armor)) continue;
          const eff = Math.max(0, to.armor - to.shredded) * 0.5;
          expect(h.amount).toBeCloseTo(Math.max(damage * ARMOR_FLOOR, damage - eff), 9);
          checked++;
        }
      }
    }
    const deadSwarm = s.ships.filter((u) => u.team === 'ATTACK' && !u.alive).length;
    expect(deadSwarm).toBeGreaterThan(0);
    // A ship that dies on the last tick has no tick left to burst in.
    expect(burst.size).toBeGreaterThanOrEqual(deadSwarm - 1);
    expect(checked).toBeGreaterThan(0);
  });

  it('never bursts for a ship without it', () => {
    const s = play(field(ships({ SWARM: 6 }), ships({ BULWARK: 2 }), 3));
    expect(s.ships.some((u) => !u.alive)).toBe(true);
    const again = field(ships({ SWARM: 6 }), ships({ BULWARK: 2 }), 3);
    let seen = 0;
    for (let i = 0; i < MEYDAN.maxSeconds * MEYDAN.tickRate && !again.finished; i++) { stepField(again); seen += again.events.filter((e) => e.kind === 'SHRAPNEL').length; }
    expect(seen).toBe(0);
  });
});

describe('the field stays fair with parts on both sides', () => {
  it('an identical fleet with identical parts still ends in a bit-exact mirror draw in every formation', () => {
    const mods: Mods = [{ id: 'DEATH_SHRAPNEL', level: 2 }];
    for (const form of FORMATIONS) {
      const fleet = [...ships({ SHIELD: 2, SNIPER: 3 }, [{ id: 'FRACTURE_AMP', level: 2 }]), ...ships({ SWARM: 4, SHREDDER: 1 }, mods), ...ships({ REPAIR: 1 }, [{ id: 'POWER_CORE', level: 3 }])];
      const s = play(field(fleet, fleet, 7, form, form));
      const left = (team: 'ATTACK' | 'DEFENSE') => s.ships.filter((u) => u.team === team).reduce((n, u) => n + u.hp, 0);
      expect(left('ATTACK')).toBe(left('DEFENSE'));
    }
  });
});

describe('parts in the siege (minimal: stats and the death burst)', () => {
  const LAYOUT: SiegeLayoutItem[] = [
    { id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', x: 18, y: 18, level: 3 },
    { id: 'fh', kind: 'BUILDING', type: 'FLEET_HANGAR', x: 24, y: 18, level: 1 },
  ];

  it('raises a raider’s hull and gun with research in one bucket', () => {
    const plain = createSiege({ layout: LAYOUT, seed: 1, boosts: { shipHp: 10, shipDmg: 10 } });
    const fitted = createSiege({ layout: LAYOUT, seed: 1, boosts: { shipHp: 10, shipDmg: 10 } });
    deployShip(plain, { ship: 'SNIPER', level: 1, x: 5, y: 5 });
    deployShip(fitted, { ship: 'SNIPER', level: 1, x: 5, y: 5, modules: [{ id: 'REINFORCED_HULL', level: 1 }, { id: 'POWER_CORE', level: 1 }] });
    const p = plain.units[0]!, f = fitted.units[0]!;
    expect(p.maxHp).toBe(raisedHp(shipLevelStats('SNIPER', 1).hp, 10));
    expect(f.maxHp).toBe(raisedHp(shipLevelStats('SNIPER', 1).hp, 20));
    expect(f.hitDamage).toBeCloseTo((p.hitDamage * 118) / 110, 9);
  });

  it('a raider wearing Death Shrapnel bursts once where it dies, hurting the buildings in reach', () => {
    const s = createSiege({ layout: LAYOUT, seed: 1 });
    const cc = s.buildings.find((b) => b.id === 'cc')!;
    deployShip(s, { ship: 'SWARM', level: 1, x: 5, y: 5, modules: [{ id: 'DEATH_SHRAPNEL', level: 3 }] });
    const u = s.units[0]!;
    u.x = cc.x - 1; u.y = cc.cy;
    const before = cc.hp;
    const far = createSiege({ layout: LAYOUT, seed: 1 });
    const fcc = far.buildings.find((b) => b.id === 'cc')!;
    deployShip(far, { ship: 'SWARM', level: 1, x: 5, y: 5, modules: [{ id: 'DEATH_SHRAPNEL', level: 3 }] });
    const v = far.units[0]!;
    v.x = fcc.x - DEATH_BLAST.siegeRadius - 0.1; v.y = fcc.cy;
    hurtUnit(far, v, v.hp + 1);
    stepSiege(far);
    expect(fcc.hp).toBe(fcc.maxHp);
    hurtUnit(s, u, u.hp + 1);
    stepSiege(s);
    const blast = deathBlastOf(u.maxHp, MODULES.DEATH_SHRAPNEL.effect.deathBlastPct![2], bodiesOf(u.ship));
    expect(before - cc.hp).toBeCloseTo(blast, 9);
    const after = cc.hp;
    stepSiege(s);
    expect(cc.hp).toBe(after);
  });
});

/**
 * The parts' balance gate (plan §4.3: pairwise + RPS guard; SB-10: no part a must-have, none dead). Every Tier-1 part at
 * level 1 on one side of mirrored KM 3 line-ups, against the same line-up bare and against each other part.
 */
describe('the parts’ balance gate (Tier 1, level 1)', () => {
  const LINEUPS: Partial<Record<ShipType, number>>[] = [
    { SWARM: 6 }, { BULWARK: 2, SNIPER: 2 }, { SHIELD: 2, SNIPER: 2 }, { SWARM: 3, SHREDDER: 2 }, { BULWARK: 1, REPAIR: 1, SNIPER: 2 },
  ];
  const PARTS = ['POWER_CORE', 'REINFORCED_HULL', 'FRACTURE_AMP', 'DEATH_SHRAPNEL'] as const;
  const fitted = (id: ModuleId | null) => (comp: Partial<Record<ShipType, number>>): FleetShip[] =>
    Object.entries(comp).flatMap(([ship, n]) => ships({ [ship]: n }, id && (id !== 'FRACTURE_AMP' || ship !== 'REPAIR') ? [{ id, level: 1 }] : undefined));
  /** Share of fights `a` ends ahead (more of its hull left, as a fraction), both ends of the field, two seeds. */
  const ahead = (a: ModuleId | null, b: ModuleId | null): number => {
    let won = 0, n = 0;
    for (const comp of LINEUPS) for (const seed of [1, 2]) {
      for (const [atk, def, mine] of [[a, b, 'ATTACK'], [b, a, 'DEFENSE']] as const) {
        const s = play(field(fitted(atk)(comp), fitted(def)(comp), seed));
        const left = (team: 'ATTACK' | 'DEFENSE') => s.ships.filter((u) => u.team === team).reduce((x, u) => x + u.hp / u.maxHp, 0);
        const other = mine === 'ATTACK' ? 'DEFENSE' : 'ATTACK';
        if (left(mine) > left(other) + 0.05) won++;
        n++;
      }
    }
    return won / n;
  };

  it('every part helps: the same line-up wearing it comes out ahead of itself bare more often than behind', () => {
    // Fracture Amp waits for a broken target, so it only tells where a Shredder or a downed barrier is: ties elsewhere.
    for (const id of PARTS) expect(ahead(id, null), id).toBeGreaterThan(ahead(null, id) + 0.25);
  }, 120_000);

  it('no part breaks rock–paper–scissors: the counter wins bare against its prey wearing any part at its top level', () => {
    const EDGES: [Partial<Record<ShipType, number>>, Partial<Record<ShipType, number>>][] = [
      // 60 room a side.
      [{ BULWARK: 12 }, { SWARM: 15 }], [{ SNIPER: 20 }, { BULWARK: 12 }], [{ SHIELD: 12 }, { SNIPER: 20 }], [{ SWARM: 15 }, { SHIELD: 12 }],
    ];
    for (const [counter, prey] of EDGES) for (const id of PARTS) for (const seed of [1, 2]) {
      // Owner 2026-12-22: Shields wearing Death Shrapnel beat Swarms (at 90 room they always did; since ships take one room
      // less, at 60 too). Their bursts are what light drones in a crowd are weak to.
      if (counter.SWARM && prey.SHIELD && id === 'DEATH_SHRAPNEL') continue;
      const worn = Object.entries(prey).flatMap(([ship, n]) => ships({ [ship]: n }, [{ id, level: 3 }]));
      const name = `${Object.keys(counter)[0]!} > ${Object.keys(prey)[0]!} wearing ${id}`;
      expect(play(field(ships(counter), worn, seed)).winner, name).toBe('ATTACK');
      expect(play(field(worn, ships(counter), seed)).winner, name).toBe('DEFENSE');
    }
  }, 240_000);

  it('no part beats every other part', () => {
    for (const id of PARTS) {
      const beats = PARTS.filter((o) => o !== id && ahead(id, o) > 0.5).length;
      expect(beats, id).toBeLessThan(PARTS.length - 1);
    }
  }, 240_000);
});
