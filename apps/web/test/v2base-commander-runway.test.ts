import { describe, expect, it } from 'vitest';
import { formationPlaces, sampleKm5Base, sampleKm5Garrisons, stepBattle } from '@astera/rules/siege2d';
import {
  LANDING_TOTAL_S,
  PARK_LOCAL_X,
  TAKEOFF_TOTAL_S,
  landingAt,
  parkedPose,
  runwayShadowAt,
  runwayWorldPose,
  takeoffAt,
} from '../src/v2base/commanderRunway.js';
import { ABILITY_REACH, beginBattle, heroAbilityStatus, scoutSession, showReach, triggerHeroAbility } from '../src/v2base/liveRaid.js';
import { abilityReach, battleSprites } from '../src/v2base/battleView.js';
import { CommanderFxWatcher, heroActiveMotes, heroShockMotes } from '../src/v2base/commanderBattleFx.js';
import { battleCues } from '../src/v2base/battleSound.js';
import { battleHaptic } from '../src/v2base/battleHaptics.js';
import { jetsOf } from '../src/v2base/exhaust.js';
import { COMMANDER_LOOK, unitLook } from '../src/v2base/shipLook.js';
import { shakeOf } from '../src/v2base/siegeFx.js';

describe('Commander 3x6 Runway Kinematics (Faz 1.4)', () => {
  it('accelerates smoothly down the 6-tile runway, rotates nose up, and climbs out on takeoff', () => {
    const parked = parkedPose();
    expect(parked.localX).toBe(PARK_LOCAL_X);
    expect(parked.y).toBe(0);
    expect(parked.pitch).toBe(0);
    expect(parked.gear).toBe(1);
    expect(parked.gone).toBe(false);

    // Ignition spools throttle without premature lift
    const ign = takeoffAt(0.25);
    expect(ign.phase).toBe('IGNITION');
    expect(ign.localX).toBeCloseTo(PARK_LOCAL_X, 4);
    expect(ign.y).toBe(0);
    expect(ign.throttle).toBeGreaterThan(0);

    // Runway roll accelerates strictly forward along +X while staying grounded
    const roll1 = takeoffAt(0.9);
    const roll2 = takeoffAt(1.5);
    expect(roll1.phase).toBe('ROLL');
    expect(roll2.phase).toBe('ROLL');
    expect(roll2.localX).toBeGreaterThan(roll1.localX);
    expect(roll1.y).toBe(0);
    expect(roll2.y).toBe(0);

    // Climb lifts off with nose locked to exact flight-path tangent atan2(dy, dx) and retracts gear
    const climb = takeoffAt(2.6);
    const climbNext = takeoffAt(2.62);
    expect(climb.phase).toBe('CLIMB');
    expect(climb.y).toBeGreaterThan(2);
    const tangentTakeoff = Math.atan2(climbNext.y - climb.y, climbNext.localX - climb.localX);
    expect(Math.abs(climb.pitch - tangentTakeoff)).toBeLessThan(0.03);
    expect(climb.gear).toBeLessThan(1);
    expect(climb.gone).toBe(false);

    const done = takeoffAt(TAKEOFF_TOTAL_S + 0.1);
    expect(done.gone).toBe(true);
  });

  it('reverses on return: glides down, flares, touches down, decelerates along the strip, and aligns to park', () => {
    const appr = landingAt(0.35);
    const apprNext = landingAt(0.37);
    expect(appr.phase).toBe('APPROACH');
    expect(appr.y).toBeGreaterThan(4);
    expect(appr.touched).toBe(false);
    // Nose pitch on glide approach tracks exact descent tangent atan2(dy, -dx)
    const tangentGlide = Math.atan2(apprNext.y - appr.y, -(apprNext.localX - appr.localX));
    expect(Math.abs(appr.pitch - tangentGlide)).toBeLessThan(0.03);

    const touch = landingAt(1.85);
    expect(touch.phase).toBe('TOUCHDOWN');
    expect(touch.y).toBeLessThan(0.5);
    expect(touch.touched).toBe(true);

    const decelEarly = landingAt(2.15);
    const decelLate = landingAt(2.65);
    expect(decelEarly.phase).toBe('DECEL');
    expect(decelLate.phase).toBe('DECEL');
    // Decelerates backward along the strip toward PARK_LOCAL_X
    expect(decelLate.localX).toBeLessThan(decelEarly.localX);
    expect(decelLate.y).toBe(0);

    const settled = landingAt(LANDING_TOTAL_S + 0.1);
    expect(settled.landed).toBe(true);
    expect(settled.localX).toBeCloseTo(PARK_LOCAL_X, 3);
    expect(settled.y).toBe(0);
    expect(settled.yaw).toBeCloseTo(0, 3);
    expect(settled.gear).toBe(1);
  });

  it('maps local runway coordinates cleanly into world space for both horizontal and quarter-turned pads', () => {
    const p = { ...parkedPose(), localX: 2.0, y: 1.5 };
    const horiz = runwayWorldPose({ wx: 10, wz: 20, turned: false }, p);
    expect(horiz.x).toBeCloseTo(12.0, 4);
    expect(horiz.z).toBeCloseTo(20.0, 4);
    expect(horiz.y).toBeGreaterThan(1.5);

    const vert = runwayWorldPose({ wx: 10, wz: 20, turned: true }, p);
    expect(vert.x).toBeCloseTo(10.0, 4);
    expect(vert.z).toBeCloseTo(18.0, 4);
    expect(vert.rotY).toBeCloseTo(Math.PI / 2, 4);

    expect(runwayShadowAt(0).alpha).toBeGreaterThan(runwayShadowAt(15).alpha);
    expect(runwayShadowAt(40).alpha).toBe(0);
  });
});

describe('LiveRaid Hero Ability Controls (Faz 1.4)', () => {
  it('tracks cooldown, triggers HeroAbilityCommand deterministically, and queues it into commands outbox', () => {
    const fleet = [
      { ship: 'BULWARK' as const, level: 2, hpLost: 0 },
      { ship: 'SNIPER' as const, level: 2, hpLost: 0 },
    ];
    const s = scoutSession({ raidId: 'r1', layout: sampleKm5Base(), fleet });
    s.places = formationPlaces(fleet, 'STANDARD', 'ATTACK');
    beginBattle(s, {
      seed: 12,
      layout: sampleKm5Base(),
      garrisons: sampleKm5Garrisons(),
      formation: 'STANDARD',
      attackerCommander: { hull: 'AKINCI', level: 4 },
      defenderCommander: { hull: 'HISAR', level: 4 },
    });

    const initial = heroAbilityStatus(s);
    expect(initial).not.toBeNull();
    expect(initial!.hull).toBe('AKINCI');
    expect(initial).toMatchObject({ ready: false, blocked: 'COOLDOWN' });
    expect(initial!.cdSeconds).toBeGreaterThan(5);
    // Cannot fire before 6s initial cooldown
    expect(triggerHeroAbility(s)).toBeNull();

    // Advance 190 ticks (> 6s)
    for (let i = 0; i < 190 && !s.battle!.finished; i++) stepBattle(s.battle!);
    const ready = heroAbilityStatus(s);
    expect(ready).toMatchObject({ ready: true, blocked: null });

    // Nothing in reach: the button shuts, says so, and no tap is stored (phase 14, B3).
    const foes = s.battle!.field.ships.filter((u) => u.team === 'DEFENSE'), stood = foes.map((u) => u.sy);
    for (const u of foes) u.sy = -500;
    expect(heroAbilityStatus(s)).toMatchObject({ ready: false, blocked: 'NO_TARGET', cdSeconds: 0 });
    expect(triggerHeroAbility(s)).toBeNull();
    foes.forEach((u, i) => { u.sy = stood[i]!; });

    const cmd = triggerHeroAbility(s);
    expect(cmd).toEqual({ tick: 190, hero: true });
    expect(s.commands.at(-1)).toEqual(cmd);

    // Step 1 tick so ability fires and enters 24s cooldown
    stepBattle(s.battle!);
    const after = heroAbilityStatus(s);
    expect(after?.ready).toBe(false);
    expect(after?.cdSeconds).toBeGreaterThan(20);
    expect(triggerHeroAbility(s)).toBeNull();
  });

  const fight = (hull: 'AKINCI' | 'HISAR' | 'KILAVUZ', garrisons: ReturnType<typeof sampleKm5Garrisons> = []) => {
    const fleet = [{ ship: 'BULWARK' as const, level: 2, hpLost: 0 }];
    const s = scoutSession({ raidId: `reach-${hull}`, layout: sampleKm5Base(), fleet });
    s.places = formationPlaces(fleet, 'STANDARD', 'ATTACK');
    beginBattle(s, { seed: 12, layout: sampleKm5Base(), garrisons, formation: 'STANDARD', attackerCommander: { hull, level: 4 } });
    return s;
  };

  /** Design audit A7: a shut key says why, and the ring it shows is the engine's own reach. */
  it.each(['AKINCI', 'KILAVUZ'] as const)('%s on the field: out of reach is told apart from nothing it works on', (hull) => {
    const s = fight(hull, sampleKm5Garrisons()), field = s.battle!.field, rt = field.commanderRuntime!.ATTACK!;
    rt.activeCd = 0;
    const own = field.ships[rt.shipIdx]!, foes = field.ships.filter((u) => u.team === 'DEFENSE'), reach = ABILITY_REACH[hull].field;
    for (const u of foes) { u.x = own.x; u.sy = own.sy - reach - 0.2; u.stealth = 0; u.barrier = u.barrierMax = 10; }
    expect(heroAbilityStatus(s)).toMatchObject({ blocked: 'NO_TARGET', far: true });
    foes[0]!.sy = own.sy - reach + 0.2;
    // A hidden ship is not told by the word on the key.
    foes[0]!.stealth = 30;
    expect(heroAbilityStatus(s)).toMatchObject({ blocked: 'NO_TARGET', far: true });
    foes[0]!.stealth = 0;
    expect(heroAbilityStatus(s)).toMatchObject({ ready: true, far: false });
  });
  it('a light foe in Kılavuz\'s reach is no target, but not a far one', () => {
    const s = fight('KILAVUZ', sampleKm5Garrisons()), field = s.battle!.field, rt = field.commanderRuntime!.ATTACK!;
    rt.activeCd = 0;
    const own = field.ships[rt.shipIdx]!;
    for (const u of field.ships) if (u.team === 'DEFENSE') { u.x = own.x; u.sy = own.sy - 3; u.barrier = u.barrierMax = 0; u.armor = 0; u.speed = 5; }
    expect(heroAbilityStatus(s)).toMatchObject({ blocked: 'NO_TARGET', far: false });
  });
  it.each(['AKINCI', 'HISAR', 'KILAVUZ'] as const)('%s over the base: the same reach the engine casts by', (hull) => {
    const s = fight(hull);
    for (let i = 0; i < 400 && s.battle!.phase === 'FIELD'; i++) stepBattle(s.battle!);
    const siege = s.battle!.siege, rt = siege.commanderRuntime!, u = siege.units[rt.unitIdx]!, reach = ABILITY_REACH[hull].siege;
    rt.activeCd = 0;
    const gun = siege.buildings.find((b) => b.isDefense)!;
    for (const b of siege.buildings) if (b !== gun) b.alive = false;
    gun.revealed = true;
    Object.assign(u, { x: gun.cx + reach + 0.1, y: gun.cy });
    expect(heroAbilityStatus(s)).toMatchObject({ blocked: 'NO_TARGET', far: true });
    u.x = gun.cx + reach - 0.1;
    expect(heroAbilityStatus(s)).toMatchObject({ ready: true, far: false });
  });

  it('the shut key shows its reach round the ship for two seconds, and gives no order', () => {
    const s = fight('AKINCI', sampleKm5Garrisons());
    expect(abilityReach(s)).toBeNull();
    const given = [...s.commands];
    showReach(s);
    expect(s.commands).toEqual(given);
    expect(abilityReach(s)).toMatchObject({ hull: 'AKINCI', radius: 15 });
    for (let i = 0; i < 61; i++) stepBattle(s.battle!);
    expect(abilityReach(s)).toBeNull();
  });

  it('exposes Commander hull on battle sprites and drives 3D hero exhausts, VFX motes, flashes, sound, and haptics', () => {
    for (const hull of ['AKINCI', 'HISAR', 'KILAVUZ'] as const) {
      const fleet = [
        { ship: 'BULWARK' as const, level: 2, hpLost: 0 },
        { ship: 'SNIPER' as const, level: 2, hpLost: 0 },
      ];
      const s = scoutSession({ raidId: `fx-${hull}`, layout: sampleKm5Base(), fleet });
      s.places = formationPlaces(fleet, 'STANDARD', 'ATTACK');
      beginBattle(s, {
        seed: 19,
        layout: sampleKm5Base(),
        garrisons: sampleKm5Garrisons(),
        formation: 'STANDARD',
        attackerCommander: { hull, level: 4 },
        defenderCommander: { hull: 'HISAR', level: 4 },
      });

      const sprites = battleSprites(s);
      const heroSprite = sprites.find((u) => u.team === 'ATTACK' && u.commander === hull);
      expect(heroSprite).toBeDefined();
      expect(unitLook(heroSprite!)).toBe(COMMANDER_LOOK[hull]);
      expect(jetsOf(heroSprite!, 0, 2, 1).length).toBeGreaterThanOrEqual(2);

      const watcher = new CommanderFxWatcher();
      watcher.observe(s.battle!);
      for (let i = 0; i < 190 && !s.battle!.finished; i++) {
        stepBattle(s.battle!);
        watcher.observe(s.battle!);
      }
      expect(triggerHeroAbility(s)).not.toBeNull();
      stepBattle(s.battle!);
      const moments = watcher.observe(s.battle!);
      const active = moments.find((m) => m.kind === 'HERO_ACTIVE' && m.by === hull);
      expect(active).toBeDefined();

      const motes = heroActiveMotes(active!, [active!.x0, active!.y0, 2.3], [active!.x1, active!.y1, 2.3], 0.5);
      expect(motes.length).toBeGreaterThan(3);
      expect(shakeOf(active!)).toBeGreaterThan(0.3);
      expect(battleCues([active!], () => 0).length).toBe(1);
      expect(battleHaptic([active!], 1)).toBe('tap');
    }

    const shock = { kind: 'HERO_SHOCK' as const, by: 'HISAR', commander: true, reach: 6.2, x0: 10, y0: 10, x1: 10, y1: 10 };
    expect(heroShockMotes(shock, [10, 10, 2.3], 0.2).length).toBeGreaterThan(5);
    expect(battleCues([shock], () => 0)[0]?.cue).toBe('crunch');
    expect(shakeOf(shock)).toBeGreaterThan(0.2);
  });
});
