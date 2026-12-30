import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GRID } from '@astera/rules/base2d';
import { BASE_SIDES, MEYDAN, createSiege, sampleKm5Base, worldToField } from '@astera/rules/siege2d';
import { scoutSession } from '../src/v2base/liveRaid.js';
import {
  DESCENT_S, DROP_H, FLAME_TOP, HATCH_H, IGNITION_S, ROCKET_H, SCALE,
  LANDING_WAIT_S, arrivalAt, descentAt, liftoffAt, liftoffDue, rocketFrom, rocketSpot, rocketSpotOf, setLegs, shadowAt, shadowRadius, ROCKET_FLAME, rocketFlame,
} from '../src/v2base/rocket.js';
import { LAND } from '../src/v2base/moonLand.js';
import { ENGINE_FLAME_VARIANTS } from '../src/vfx/engineFlames.js';
import { rocketMotes } from '../src/v2base/siegeFx.js';

/**
 * THE CARGO ROCKET IN THE RAID (owner 2026-12-04 L10 / C4, 2026-12-05): where it lands, how it falls and climbs, which
 * hit sends an icon into it, what it is built of. Client visuals only.
 */
const HALF = GRID.size / 2;
/** How far out from the base's middle a spot lies, along the side it is on. */
const outOf = (s: { x: number; y: number }): number => Math.max(Math.abs(s.x - HALF), Math.abs(s.y - HALF));

describe('where the rocket lands', () => {
  it('stands in the strip of the nearest edge', () => {
    expect(rocketSpot({ x: 2, y: 20 })).toEqual({ x: 2.4, y: 20 });
    expect(rocketSpot({ x: 41, y: 10 })).toEqual({ x: 39.6, y: 10 });
    expect(rocketSpot({ x: 20, y: 0.5 })).toEqual({ x: 20, y: 2.4 });
    expect(rocketSpot({ x: 12, y: 41.5 })).toEqual({ x: 12, y: 39.6 });
  });

  it('a corner drop keeps the other axis inside 4..38, and a far one is clamped', () => {
    const c = rocketSpot({ x: 1, y: 1 });
    expect(c.x === 2.4 || c.y === 2.4).toBe(true);
    for (const v of [c.x === 2.4 ? c.y : c.x]) { expect(v).toBeGreaterThanOrEqual(4); expect(v).toBeLessThanOrEqual(38); }
    expect(rocketSpot({ x: 0.5, y: 40 })).toEqual({ x: 2.4, y: 38 });
  });

  it('its body stands on the deck, clear of the sunken road and of the build box', () => {
    const body = shadowRadius(SCALE) / 1.25, box = HALF - 3;
    for (let x = 0.5; x < 42; x += 1.7) {
      for (let y = 0.5; y < 42; y += 1.9) {
        const out = outOf(rocketSpot({ x, y }));
        expect(out + body, `${String(x)},${String(y)} over the road`).toBeLessThan(LAND.deck - 0.3);
        expect(out - body, `${String(x)},${String(y)} in the box`).toBeGreaterThanOrEqual(box);
      }
    }
    for (const side of BASE_SIDES) expect(outOf(rocketSpotOf(side))).toBeCloseTo(18.6, 6);
  });
});

describe('the bridge the fleet comes over', () => {
  /** Owner 2026-12-27: "kaynak kapsülü köprünün tam önüne iniş yapmasın, birazcık daha sola kaysın; hangi yönden saldırıyorsak ona göre". */
  it('stays open: the rocket and its legs stand clear of it, to the attacker\'s left, whichever side they come from', () => {
    for (const side of BASE_SIDES) {
      const f = worldToField(side, rocketSpotOf(side).x, rocketSpotOf(side).y);
      const left = MEYDAN.width / 2 - f.x;
      expect(left - shadowRadius(SCALE), side).toBeGreaterThan(LAND.bridge);
      expect(left, side).toBeLessThanOrEqual(6);
    }
  });
});

describe('the descent', () => {
  it('falls from DROP_H to the ground and never rises', () => {
    expect(descentAt(0).h).toBe(DROP_H);
    expect(descentAt(DESCENT_S).h).toBe(0);
    let last = Infinity;
    for (let t = 0; t <= DESCENT_S + 1; t += 0.05) { const h = descentAt(t).h; expect(h).toBeLessThanOrEqual(last + 1e-12); last = h; }
  });

  /** Owner 2026-12-31: it had landed before the camera was back over the base. */
  it('waits a second after the field is won, out of sight, then comes down as it always did', () => {
    expect(LANDING_WAIT_S).toBe(1);
    expect(arrivalAt(0)).toBeNull();
    expect(arrivalAt(LANDING_WAIT_S - 0.01)).toBeNull();
    for (const t of [0, 1, DESCENT_S]) expect(arrivalAt(LANDING_WAIT_S + t)).toEqual(descentAt(t));
  });
  it('burns for the last second and a bit, opens its legs before touchdown, lands at DESCENT_S', () => {
    expect(descentAt(0.5).burn).toBe(false);
    expect(descentAt(DESCENT_S - 0.3).burn).toBe(true);
    expect(descentAt(DESCENT_S - 0.8).legs).toBe(0);
    expect(descentAt(DESCENT_S - 0.15).legs).toBeCloseTo(1, 0);
    expect(descentAt(DESCENT_S - 0.001).landed).toBe(false);
    expect(descentAt(DESCENT_S).landed).toBe(true);
  });

  it('past the landing everything holds', () => {
    const a = descentAt(DESCENT_S + 5);
    expect(a).toMatchObject({ h: 0, legs: 1, burn: false, landed: true });
  });
});

describe('the liftoff', () => {
  it('lights the engine on the ground, then climbs faster and faster', () => {
    expect(liftoffAt(0.3)).toMatchObject({ h: 0, burn: true, legs: 1 });
    expect(liftoffAt(1).h).toBeGreaterThan(0);
    let last = 0;
    for (let t = IGNITION_S + 0.05; t < IGNITION_S + 3; t += 0.05) { const h = liftoffAt(t).h; expect(h).toBeGreaterThan(last); last = h; }
  });

  it('folds its legs after ignition and is gone once high enough', () => {
    expect(liftoffAt(IGNITION_S + 0.6).legs).toBe(0);
    expect(liftoffAt(1).gone).toBe(false);
    expect(liftoffAt(IGNITION_S + 4).gone).toBe(true);
  });
});

/**
 * agy's cargo rocket as its contract has it (`astera-agy/B2f.md` part 2, checked again by `tools/v2-rocket.mjs`): a hull
 * 6 tall from its tail at y = 0, the `flame` and `hatch` empties, four `leg_pivot_N` at y = 0.9 round the body, each
 * holding its `leg_N` hanging 1.1 down, stowed by the glTF rotations it ships with.
 */
function contractModel(): THREE.Group {
  const scene = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, ROCKET_H, 12).translate(0, ROCKET_H / 2, 0));
  hull.name = 'cargo_rocket';
  const flame = new THREE.Object3D(); flame.name = 'flame';
  const hatch = new THREE.Object3D(); hatch.name = 'hatch'; hatch.position.set(0.6, 2.94, 0);
  scene.add(hull, flame, hatch);
  const stowed = [[0, 0, 1, 0], [-0.7071068, 0, 0.7071068, 0], [1, 0, 0, 0], [0.7071068, 0, 0.7071068, 0]] as const;
  stowed.forEach(([x, y, z, w], i) => {
    const pivot = new THREE.Object3D();
    pivot.name = `leg_pivot_${String(i)}`;
    const rad = (i * Math.PI) / 2;
    pivot.position.set(Math.cos(rad) * 0.62, 0.9, Math.sin(rad) * 0.62);
    pivot.quaternion.set(x, y, z, w);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.1, 0.05).translate(0, -0.55, 0));
    leg.name = `leg_${String(i)}`;
    pivot.add(leg);
    scene.add(pivot);
  });
  return scene;
}

describe('agy\'s model, as the game moves it (owner 2026-12-08: "çok basit ve çirkin", B2f)', () => {
  const lowest = (o: THREE.Object3D): number => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o).min.y; };

  it('stands ROCKET_H tall on its tail, the hull the model\'s own, the flame lit at the engine exit and kept apart', () => {
    const r = rocketFrom(contractModel());
    setLegs(r, 0);
    r.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(r.hull);
    expect(box.min.y).toBeCloseTo(0, 6);
    expect(box.max.y).toBeCloseTo(ROCKET_H, 6);
    expect(r.hull.name).toBe('cargo_rocket');
    expect(FLAME_TOP).toBe(0);
    expect(HATCH_H).toBeCloseTo(2.94, 9);
    expect(r.root.getObjectById(r.flame.id)).toBeUndefined();
  });

  it('burns the studio\'s volume flame (owner 2026-12-16: the cone was amateur), out of the tail and down, full on', () => {
    expect(ENGINE_FLAME_VARIANTS).toContain(ROCKET_FLAME.variant);
    const slot = rocketFlame(2.6, 7);
    expect(slot.variant).toBe(ROCKET_FLAME.variant);
    expect(slot.length).toBe(2.6);
    expect(slot.nozzleRadius).toBe(ROCKET_FLAME.radius);
    expect(slot.throttle).toBe(1);
    // The flame's own exhaust axis is −Z: in the rocket (nose +Y) it must point straight down, out of the engine exit.
    const out = new THREE.Vector3(0, 0, -1).transformDirection(slot.matrix);
    expect(out.x).toBeCloseTo(0, 9);
    expect(out.y).toBeCloseTo(-1, 9);
    expect(out.z).toBeCloseTo(0, 9);
    expect(new THREE.Vector3().setFromMatrixPosition(slot.matrix).length()).toBe(0);
    const r = rocketFrom(contractModel());
    expect(r.flame).toBeInstanceOf(THREE.Group);
  });

  it('stows its four legs up along the body as the model ships them, and unfolds them 35° out, feet on the ground', () => {
    const r = rocketFrom(contractModel());
    expect(r.legs).toHaveLength(4);
    setLegs(r, 0);
    for (const leg of r.legs) expect(lowest(leg)).toBeGreaterThan(0.85);
    // The same pose the model ships with: stowed in the game is stowed in Blender.
    const shipped = contractModel();
    r.legs.forEach((leg, i) => { expect(leg.quaternion.angleTo(shipped.getObjectByName(`leg_pivot_${String(i)}`)!.quaternion)).toBeLessThan(1e-6); });
    setLegs(r, 1);
    for (const leg of r.legs) {
      expect(Math.abs(lowest(leg))).toBeLessThan(0.05);
      // The foot is further out from the body's axis than the leg's root.
      const foot = new THREE.Box3().setFromObject(leg).getCenter(new THREE.Vector3());
      expect(Math.hypot(foot.x, foot.z)).toBeGreaterThan(Math.hypot(leg.position.x, leg.position.z));
    }
  });

  it('is a copy: two rockets move their legs apart and leave the loaded model as it was', () => {
    const model = contractModel();
    const a = rocketFrom(model), b = rocketFrom(model);
    setLegs(a, 1);
    setLegs(b, 0);
    expect(a.legs[0]!.quaternion.angleTo(b.legs[0]!.quaternion)).toBeGreaterThan(1);
    expect(model.getObjectByName('leg_pivot_0')!.quaternion.angleTo(contractModel().getObjectByName('leg_pivot_0')!.quaternion)).toBeLessThan(1e-6);
  });
});

describe('the dust and smoke', () => {
  it('a touchdown blasts dust along the ground and smoke outward, with no twinkle', () => {
    const motes = rocketMotes('TOUCHDOWN', 5, 7);
    expect(motes.some((m) => m.art === 'DUST')).toBe(false);
    const smoke = motes.filter((m) => m.art === 'SMOKE' && m.glow === 0);
    expect(smoke.length).toBeGreaterThanOrEqual(3);
    for (const m of smoke) expect(Math.hypot(m.to[0] - 5, m.to[1] - 7)).toBeGreaterThan(Math.hypot(m.from[0] - 5, m.from[1] - 7));
    expect(motes.some((m) => ['STAR', 'PETALS', 'GLINT'].includes(m.art))).toBe(false);
  });

  it('a liftoff flashes hard and throws more smoke', () => {
    const motes = rocketMotes('LIFTOFF', 5, 7);
    expect(motes.some((m) => m.art === 'SPIKES')).toBe(true);
    expect(motes.filter((m) => m.art === 'SMOKE').length).toBeGreaterThanOrEqual(4);
    expect(motes.some((m) => ['STAR', 'PETALS', 'GLINT'].includes(m.art))).toBe(false);
  });

  it('is sized to the rocket as it stands (SCALE)', () => {
    const smoke = rocketMotes('TOUCHDOWN', 5, 7).filter((m) => m.art === 'SMOKE');
    const reach = smoke.map((m) => Math.hypot(m.to[0] - 5, m.to[1] - 7));
    expect(Math.max(...reach)).toBeLessThanOrEqual(5 * SCALE * 0.6);
    expect(Math.max(...reach)).toBeGreaterThanOrEqual(1.8 * SCALE * 0.9);
  });
});

describe('P6: the contact shadow', () => {
  it('has a contact shadow that darkens and grows as it comes down', () => {
    expect(shadowAt(DROP_H)).toMatchObject({ alpha: 0 });
    expect(shadowAt(0)).toEqual({ alpha: 0.38, scale: 1 });
    expect(shadowAt(DROP_H / 2).alpha).toBeCloseTo(0.19, 9);
    expect(shadowAt(DROP_H / 2).scale).toBeCloseTo(0.8, 9);
  });

  it('a touchdown scorches the ground for the whole battle', () => {
    const scorch = rocketMotes('TOUCHDOWN', 5, 7).find((m) => m.art === 'SCORCH')!;
    expect(scorch.ground).toBe(true);
    expect(scorch.life).toBeGreaterThanOrEqual(900);
    expect(scorch.size[1]).toBeCloseTo(2.4 * SCALE, 6);
  });
});

describe('P6: when it lifts off', () => {
  it('when the siege is finished, or the raid is over (the way out button ends the raid)', () => {
    const live = scoutSession({ raidId: 'r', layout: sampleKm5Base(), fleet: [] });
    live.siege = createSiege({ layout: sampleKm5Base(), seed: 3 });
    expect(liftoffDue(live)).toBe(false);
    live.phase = 'OVER';
    expect(liftoffDue(live)).toBe(true);
    live.phase = 'LIVE';
    live.siege.finished = true;
    expect(liftoffDue(live)).toBe(true);
  });
});

describe('P6: the lab loot is keyed like the siege', () => {
  it('every storage that has loot is a building of the siege under the same id', () => {
    const layout = sampleKm5Base();
    const ids = new Set(createSiege({ layout, seed: 7 }).buildings.map((b) => b.id));
    const storages = layout.filter((i) => /^(ALLOY_|CRYSTAL_|DEUTERIUM_)/.test(i.type));
    expect(storages.length).toBeGreaterThan(0);
    for (const i of storages) expect(ids.has(i.id), i.id).toBe(true);
  });
});

describe('P7 follow-ups: the shadow and the icon plates', () => {
  it('the shadow\'s radius is 1.25 body radii of the rocket as drawn (the model\'s body is 0.6 across its middle)', () => {
    expect(shadowRadius(1.5)).toBeCloseTo(1.25 * 0.6 * 1.5, 9);
    expect(shadowRadius(1)).toBeCloseTo(0.75, 9);
  });

});
