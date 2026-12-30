import { describe, expect, it } from 'vitest';
import { SHIPS, levelsOf, researchStep, type ShipType } from '../src/base2d/index.js';
import {
  CABLE, FIELD_ROLE, MEYDAN, MIRROR, PULSE, SIEGE, SWEEP, createField, createSiege, deployShip, landRounds, shootShip, stepField, stepSiege,
  type FieldEvent, type FieldShip, type FieldState, type SiegeLayoutItem,
} from '../src/siege2d/index.js';

/**
 * THE END GAME SHIPS (docs/orta-son-oyun-savas-plani-2026-12-24.md §4): the Hook drags a ship out of its line, the Mirror
 * sends a shot back at its gun, the Colossus sweeps an arc. Each is answered by where the foe stands or what it brings.
 */
interface Put { ship: ShipType; x: number; y: number }
function lab(attack: readonly Put[], defence: readonly Put[], seed = 1): FieldState {
  const fleet = (p: readonly Put[]) => p.map(({ ship }) => ({ ship, level: 1, hpLost: 0 }));
  return createField({ seed, attack: { fleet: fleet(attack), places: attack }, defence: { fleet: fleet(defence), formation: 'STANDARD', places: defence } });
}
const side = (s: FieldState, team: 'ATTACK' | 'DEFENSE'): FieldShip[] => s.ships.filter((u) => u.team === team);
const still = (u: FieldShip): void => { u.speed = 0; u.hitDamage = 1e-9; };
function run(s: FieldState, seconds: number, each: (events: readonly FieldEvent[]) => void = () => undefined): void {
  for (let i = 0; i < seconds * MEYDAN.tickRate && !s.finished; i++) { stepField(s); each(s.events); }
}
const seen = <K extends FieldEvent['kind']>(s: FieldState, seconds: number, kind: K): Extract<FieldEvent, { kind: K }>[] => {
  const out: Extract<FieldEvent, { kind: K }>[] = [];
  run(s, seconds, (events) => { for (const e of events) if (e.kind === kind) out.push(e as Extract<FieldEvent, { kind: K }>); });
  return out;
};

describe('what opens them', () => {
  it('a Shipyard level at each of KM 7, 9 and 10 opens one, and the Lab can raise it', () => {
    expect([SHIPS.HOOK.unlockKm, SHIPS.MIRROR.unlockKm, SHIPS.COLOSSUS.unlockKm]).toEqual([7, 9, 10]);
    for (const t of ['HOOK', 'MIRROR', 'COLOSSUS'] as const) {
      expect(levelsOf('SHIPYARD').find((l) => l.level === SHIPS[t].shipyardLevel)?.km, t).toBe(SHIPS[t].unlockKm);
      expect(researchStep(t, 1), t).not.toBeNull();
    }
  });
});

describe('Hook: a cable drags a ship out of its line', () => {
  it('goes for the back line, hauls it to itself, and the ship on the cable still fires', () => {
    const s = lab([{ ship: 'HOOK', x: 24, y: 38 }], [{ ship: 'SNIPER', x: 24, y: 20 }]);
    const [hook] = side(s, 'ATTACK'), [prey] = side(s, 'DEFENSE');
    hook!.speed = 0; hook!.maxHp = hook!.hp = 1e6; prey!.speed = 0; prey!.maxHp = prey!.hp = 1e6;
    const from = prey!.sy;
    let shots = 0, caught = 0;
    run(s, 8, (events) => {
      for (const e of events) {
        if (e.kind === 'HOOKED') { caught++; expect(e).toMatchObject({ by: hook!.idx, to: prey!.idx }); }
        if (e.kind === 'SHOT' && e.by === prey!.idx) shots++;
      }
    });
    expect(caught).toBeGreaterThan(0);
    expect(prey!.sy - from).toBeGreaterThan(6);
    expect(shots).toBeGreaterThan(0);
  });

  it('a ship in front answers it: the cable takes the first hull on its way', () => {
    const s = lab([{ ship: 'HOOK', x: 24, y: 38 }], [{ ship: 'SNIPER', x: 24, y: 20 }, { ship: 'HUNTER', x: 24, y: 26 }]);
    const [prey, picket] = side(s, 'DEFENSE');
    [prey!, picket!].forEach(still);
    side(s, 'ATTACK')[0]!.speed = 0;
    expect(seen(s, 6, 'HOOKED')[0]).toMatchObject({ to: picket!.idx });
  });

  it('a dome does not stop it, and a heavy hull comes slower than a light one', () => {
    const hauled = (ship: ShipType): number => {
      const s = lab([{ ship: 'HOOK', x: 24, y: 38 }], [{ ship, x: 24, y: 22 }, { ship: 'GUARDIAN', x: 21, y: 21 }]);
      const [prey, guard] = side(s, 'DEFENSE');
      [prey!, guard!].forEach(still);
      side(s, 'ATTACK')[0]!.speed = 0;
      let from = Number.NaN, at = 0;
      for (let i = 0; i < 8 * MEYDAN.tickRate; i++) {
        stepField(s);
        if (Number.isNaN(from) && s.events.some((e) => e.kind === 'HOOKED' && e.to === prey!.idx)) { from = prey!.sy; at = i; }
        if (!Number.isNaN(from) && i === at + 15) return prey!.sy - from;
      }
      return 0;
    };
    const light = hauled('SNIPER'), heavy = hauled('VORTEX');
    expect(heavy).toBeGreaterThan(0.5);
    expect(light).toBeGreaterThan(heavy * 1.5);
  });

  it('its side turns on the ship on the cable: every gun in reach of it', () => {
    const s = lab([{ ship: 'HOOK', x: 24, y: 40 }, { ship: 'HUNTER', x: 20, y: 38 }, { ship: 'BULWARK', x: 28, y: 38 }],
      [{ ship: 'LANCER', x: 24, y: 23 }, { ship: 'BULWARK', x: 20, y: 31 }, { ship: 'BULWARK', x: 28, y: 31 }]);
    s.ships.forEach((u) => { u.speed = 1e-6; });
    const [prey] = side(s, 'DEFENSE'), [, hunter, bulwark] = side(s, 'ATTACK');
    side(s, 'DEFENSE').forEach((u) => { u.maxHp = u.hp = 1e6; });
    let onIt = 0;
    run(s, 6, () => { if (s.cables.length > 0 && [hunter, bulwark].every((u) => u!.target === prey!.idx)) onIt++; });
    expect(onIt).toBeGreaterThan(5);
  });

  it('bringing the Hook down cuts the cable', () => {
    const s = lab([{ ship: 'HOOK', x: 24, y: 38 }, { ship: 'BOMBER', x: 6, y: 60 }], [{ ship: 'SNIPER', x: 24, y: 20 }]);
    const [hook] = side(s, 'ATTACK'), [prey] = side(s, 'DEFENSE');
    s.ships.forEach((u) => { u.speed = 0; });
    still(prey!);
    while (!s.events.some((e) => e.kind === 'HOOKED') && s.tick < 400) stepField(s);
    expect(s.cables).toHaveLength(1);
    hook!.hp = 0; hook!.alive = false;
    stepField(s);
    expect(s.cables).toHaveLength(0);
  });
});

describe('Mirror: a shot on its face goes back to the gun', () => {
  const facing = (gun: ShipType, mirrorAt: Put = { ship: 'MIRROR', x: 24, y: 22 }): { s: FieldState; gun: FieldShip; mirror: FieldShip } => {
    const s = lab([{ ship: gun, x: 24, y: 44 }], [mirrorAt]);
    const g = side(s, 'ATTACK')[0]!, mirror = side(s, 'DEFENSE')[0]!;
    g.maxHp = g.hp = 1e6; g.speed = 0;
    still(mirror);
    return { s, gun: g, mirror };
  };

  it('returns a share of a Sniper’s shot, once, and its own hull is untouched while the mirror holds', () => {
    const { s, gun, mirror } = facing('SNIPER');
    let back = 0, hurt = 0;
    run(s, 6, (events) => {
      for (const e of events) {
        if (e.kind === 'REFLECT') { back++; expect(e).toMatchObject({ by: mirror.idx, to: gun.idx }); }
        if (e.kind === 'HIT' && e.to === gun.idx) hurt = e.amount;
      }
    });
    expect(back).toBeGreaterThan(0);
    expect(hurt).toBeCloseTo(gun.hitDamage * MIRROR.share, 6);
    expect(mirror.hp).toBe(mirror.maxHp);
  });

  it('stops a lance where a Shield lets it through: a ship behind the mirror is not struck', () => {
    const behind = (front: ShipType): { hits: number; back: number } => {
      const s = lab([{ ship: 'LANCER', x: 24, y: 46 }], [{ ship: front, x: 24, y: 24 }, { ship: 'BOMBER', x: 24, y: 20 }]);
      const [first, back] = side(s, 'DEFENSE');
      [first!, back!].forEach(still);
      first!.barrier = first!.barrierMax = 1e6;
      const g = side(s, 'ATTACK')[0]!;
      g.speed = 0; g.maxHp = g.hp = 1e6;
      let hits = 0, returned = 0;
      run(s, 8, (events) => { for (const e of events) { if (e.kind === 'HIT' && e.to === back!.idx) hits++; if (e.kind === 'REFLECT') returned++; } });
      return { hits, back: returned };
    };
    expect(behind('SHIELD').hits).toBeGreaterThan(0);
    const mirrored = behind('MIRROR');
    expect(mirrored.hits).toBe(0);
    expect(mirrored.back).toBeGreaterThan(0);
  });

  it('a lobbed shell answers it: it falls from above and nothing goes back', () => {
    const { s, mirror } = facing('BOMBER', { ship: 'MIRROR', x: 24, y: 28 });
    expect(seen(s, 10, 'REFLECT')).toHaveLength(0);
    expect(mirror.hp).toBeLessThan(mirror.maxHp);
  });

  it('its back is bare: a shot from behind strikes the hull', () => {
    const { s, gun, mirror } = facing('SNIPER');
    mirror.face = -Math.PI / 2; mirror.turnRate = 0;
    expect(seen(s, 6, 'REFLECT')).toHaveLength(0);
    expect(mirror.hp).toBeLessThan(mirror.maxHp);
    expect(gun.hp).toBe(gun.maxHp);
  });

  it('a pulse answers it: an EMP blinds the mirror at once', () => {
    const { s, mirror } = facing('EMP', { ship: 'MIRROR', x: 24, y: 30 });
    run(s, 6);
    expect(mirror.barrier).toBeLessThan(mirror.barrierMax);
    expect(mirror.down > 0 || mirror.jammed > 0).toBe(true);
    expect(PULSE.radius).toBeGreaterThan(0);
  });
});

describe('Colossus: it charges in sight, then sweeps an arc', () => {
  const line = (xs: readonly number[], y = 24): { s: FieldState; foes: FieldShip[] } => {
    const s = lab([{ ship: 'COLOSSUS', x: 24, y: 40 }], xs.map((x) => ({ ship: 'BULWARK' as const, x, y })));
    const foes = side(s, 'DEFENSE');
    foes.forEach((u) => { still(u); u.maxHp = u.hp = 1e6; });
    side(s, 'ATTACK')[0]!.speed = 0;
    return { s, foes };
  };

  it('warns first, then strikes every foe in its arc once a sweep', () => {
    const { s, foes } = line([19, 24, 29]);
    let aimed = -1, swept = -1;
    const hits = new Map<number, number>();
    while (swept < 0 || s.tick < swept + SWEEP.seconds * MEYDAN.tickRate + 5) {
      stepField(s);
      for (const e of s.events) {
        if (e.kind === 'AIM' && aimed < 0) aimed = s.tick;
        if (e.kind === 'SWEEP' && swept < 0) swept = s.tick;
        if (e.kind === 'HIT') hits.set(e.to, (hits.get(e.to) ?? 0) + 1);
      }
      if (s.tick > 1000) break;
    }
    expect((swept - aimed) / MEYDAN.tickRate).toBeGreaterThanOrEqual(1.5);
    expect(foes.map((f) => hits.get(f.idx))).toEqual([1, 1, 1]);
  });

  it('its mark all but dead to shots on their way, it sweeps for the others in its arc', () => {
    const { s, foes } = line([24, 28]);
    const big = side(s, 'ATTACK')[0]!;
    let mark: FieldShip | undefined, charged = 0, swept = 0;
    run(s, 5, (events) => {
      if (swept === 0) charged += events.filter((e) => e.kind === 'AIM').length;
      if (charged > 0) mark ??= s.ships[big.aimAt];
      // from the charge's first tick on, more is on its way to the mark than it has left
      if (mark) mark.incomingDmg = 2e6;
      swept += events.filter((e) => e.kind === 'SWEEP').length;
    });
    const other = foes.find((f) => f !== mark)!;
    expect([charged, swept]).toEqual([1, 1]);
    expect(other.hp).toBeLessThan(other.maxHp);
  });

  it('with nobody else in its arc it lets the charge go, its gun ready', () => {
    const { s, foes } = line([24]);
    let charged = 0, swept = 0;
    run(s, 4, (events) => {
      charged += events.filter((e) => e.kind === 'AIM').length;
      if (charged > 0) foes[0]!.incomingDmg = 2e6;
      swept += events.filter((e) => e.kind === 'SWEEP').length;
    });
    expect([charged, swept]).toEqual([1, 0]);
  });

  it('spreading wide answers it: a foe outside the arc is not touched', () => {
    const { s, foes } = line([24, 44]);
    const out = foes[1]!;
    run(s, 9);
    expect(foes[0]!.hp).toBeLessThan(foes[0]!.maxHp);
    expect(out.hp).toBe(out.maxHp);
  });

  it('a mirror answers it too: the beam ends on it and goes back', () => {
    const s = lab([{ ship: 'COLOSSUS', x: 24, y: 40 }], [{ ship: 'MIRROR', x: 24, y: 26 }]);
    const [big] = side(s, 'ATTACK'), [mirror] = side(s, 'DEFENSE');
    big!.speed = 0; still(mirror!);
    run(s, 9);
    expect(big!.hp).toBeLessThan(big!.maxHp);
    expect(mirror!.hp).toBe(mirror!.maxHp);
  });
});

describe('Vortex: its well draws ships in, then crushes them', () => {
  const well = (escapes: boolean): { crushed: number; moved: number; drop: number } => {
    const s = lab([{ ship: 'VORTEX', x: 24, y: 40 }], [{ ship: 'EMP', x: 24, y: 27 }, { ship: 'EMP', x: 26.4, y: 27 }]);
    const [vortex] = side(s, 'ATTACK'), foes = side(s, 'DEFENSE');
    vortex!.speed = 0; vortex!.hp = vortex!.maxHp = 1e6;
    foes.forEach((u) => { still(u); u.hp = u.maxHp = 1e6; });
    const gap = foes[1]!.x - foes[0]!.x;
    let crushed = 0, moved = 0, drop = 0;
    run(s, 5, (events) => {
      if (escapes && events.some((e) => e.kind === 'WELL')) { foes[1]!.x = 44; }
      if (events.some((e) => e.kind === 'CRUSH')) {
        crushed++;
        moved = gap - (foes[1]!.x - foes[0]!.x);
        drop = foes[1]!.maxHp - foes[1]!.hp;
      }
    });
    return { crushed, moved, drop };
  };

  it('both ships are drawn together, and the collapse strikes every ship still inside', () => {
    const { crushed, moved, drop } = well(false);
    expect(crushed).toBe(1);
    expect(moved).toBeGreaterThan(0);
    expect(drop).toBeGreaterThan(20);
  });

  it('leaving it answers it: a ship out of the well takes nothing', () => {
    expect(well(true)).toMatchObject({ crushed: 1, drop: 0 });
  });
});

describe('the field stays fair with them', () => {
  it('the same fleet on both sides draws, bit for bit', () => {
    const kinds: ShipType[] = ['HOOK', 'MIRROR', 'COLOSSUS', 'SNIPER', 'LANCER', 'BULWARK', 'HOOK', 'MIRROR'];
    const f = kinds.map((ship) => ({ ship, level: 1, hpLost: 0 }));
    const places = kinds.map((_, i) => ({ x: 9 + (i % 4) * 10, y: 44 + Math.floor(i / 4) * 7 }));
    const s = createField({ seed: 5, attack: { fleet: f, places }, defence: { fleet: f, formation: 'STANDARD', places: places.map((p) => ({ x: p.x, y: MEYDAN.depth - p.y })) } });
    const kindsSeen = new Set<string>();
    run(s, MEYDAN.maxSeconds, (events) => { for (const e of events) kindsSeen.add(e.kind); });
    const left = (team: 'ATTACK' | 'DEFENSE'): number => side(s, team).reduce((n, u) => n + u.hp, 0);
    expect(left('ATTACK')).toBe(left('DEFENSE'));
    for (const k of ['HOOKED', 'REFLECT', 'SWEEP']) expect(kindsSeen, k).toContain(k);
  });
});

describe('over the base', () => {
  const at = (id: string, type: SiegeLayoutItem['type'], x: number, y: number, level = 3): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, x, y, level } as SiegeLayoutItem);

  it('a Hook holds a gun: it can fire at nothing but the Hook', () => {
    const s = createSiege({ layout: [at('cc', 'COMMAND_CENTER', 30, 30), at('gun', 'BASTION', 14, 14)], seed: 1 });
    deployShip(s, { ship: 'HOOK', level: 1, x: 15, y: 22 });
    deployShip(s, { ship: 'BOMBER', level: 1, x: 15, y: 19 });
    s.firstDropTick = 0;
    const gun = s.buildings.find((b) => b.id === 'gun')!, hook = s.units[0]!;
    let held = 0;
    for (let i = 0; i < 12 * SIEGE.tickRate && hook.alive && gun.alive; i++) {
      const caught = gun.held?.by === hook.idx && gun.held.until > s.tick;
      stepSiege(s);
      if (caught) { held++; expect([hook.idx, -1]).toContain(gun.targetIdx); }
    }
    expect(held).toBeGreaterThan(CABLE.holdSeconds * SIEGE.tickRate * 0.5);
  });

  it('a Mirror sends a gun’s shot back into the gun', () => {
    const s = createSiege({ layout: [at('cc', 'COMMAND_CENTER', 30, 30), at('gun', 'BASTION', 14, 14)], seed: 1 });
    deployShip(s, { ship: 'MIRROR', level: 1, x: 15.5, y: 22 });
    const gun = s.buildings.find((b) => b.id === 'gun')!, u = s.units[0]!;
    u.face = -Math.PI / 2;
    shootShip(s, u, 40, gun.cx, gun.cy, gun);
    // a flight like any other: it lands on the gun with its share
    expect(gun.hp).toBe(gun.maxHp);
    s.tick = s.rounds[0]!.land;
    landRounds(s);
    expect(gun.maxHp - gun.hp).toBeCloseTo(40 * MIRROR.share, 6);
    expect(u.hp).toBe(u.maxHp);
  });

  it('a Colossus sweeps every building in its arc at once', () => {
    const s = createSiege({ layout: [at('cc', 'COMMAND_CENTER', 34, 34), at('a', 'ALLOY_STORAGE', 11, 12), at('b', 'CRYSTAL_STORAGE', 15, 12)], seed: 1 });
    deployShip(s, { ship: 'COLOSSUS', level: 1, x: 14.5, y: 20 });
    s.firstDropTick = 0;
    const [a, b] = ['a', 'b'].map((id) => s.buildings.find((x) => x.id === id)!);
    for (let i = 0; i < 20 * SIEGE.tickRate && (a!.hp === a!.maxHp || b!.hp === b!.maxHp); i++) stepSiege(s);
    expect(a!.maxHp - a!.hp).toBeCloseTo(b!.maxHp - b!.hp, 6);
    // it burns through a building: more than its blow on a hull, as its card says
    const sweeps = Math.round((a!.maxHp - a!.hp) / (FIELD_ROLE.COLOSSUS.blow * SWEEP.buildings));
    expect(sweeps).toBeGreaterThan(0);
    expect(a!.maxHp - a!.hp).toBeCloseTo(sweeps * FIELD_ROLE.COLOSSUS.blow * SWEEP.buildings, 6);
    expect(FIELD_ROLE.COLOSSUS.turnRate).toBeLessThan(FIELD_ROLE.SHIELD.turnRate);
  });
});
