import { useFrame, useLoader } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRID, lootTaken, type ResourceAmounts, type StoredResource } from '@astera/rules/base2d';
import { siegeResult, splitCommands } from '@astera/rules/siege2d';
import { playSound } from '../lib/sound.js';
import { RESOURCE_ART } from '../ui/assets.js';
import type { LiveRaid } from './liveRaid.js';
import { PLATE, ROCKET_H, SCALE, descentAt, iconAt, liftoffAt, liftoffDue, lootGrowth, rocketSpot } from './rocket.js';
import { hideRocket, poseRocket, useRocketLook } from './rocketLook.js';
import { holdReached, liveLoot } from './siegeView.js';
import { rocketMotes, type Mote } from './siegeFx.js';

/**
 * THE CARGO ROCKET IN THE RAID (owner 2026-12-04 L10 / C4; the model and numbers are `rocket.ts`). It drops in when the
 * first ship does, burns to brake, opens its legs and stands in the outer strip; each hit that takes loot sends an icon from
 * the building into it; when the battle is over it lights up and climbs out. It takes no damage and the battle never reads it.
 */
const HALF = GRID.size / 2;
const ICONS = 40;
const FLIGHT_S = 0.8;
const SAME_SOURCE_S = 0.12;
const RESOURCES: readonly StoredResource[] = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'];

const NONE: Record<string, ResourceAmounts> = {};
interface Flight { from: { x: number; y: number; h: number }; to: { x: number; y: number; h: number }; start: number }

export function Rocket({ live, speed = 1, spawn }: { live: LiveRaid; speed?: number; spawn: (motes: Mote[]) => void }) {
  const textures = useLoader(THREE.TextureLoader, [RESOURCE_ART.alloy, RESOURCE_ART.crystal, RESOURCE_ART.deuterium]);

  const look = useRocketLook(SCALE);
  const built = useMemo(() => {
    // Icons: each is a small sprite over a dark plate of the same shape, so it reads on the pale ground.
    const owned: { dispose: () => void }[] = [];
    const make = (order: number, plate: boolean): THREE.Sprite => {
      const material = new THREE.SpriteMaterial({ depthTest: false, transparent: true, ...(plate ? { color: PLATE.color, opacity: PLATE.opacity } : {}) });
      const sprite = new THREE.Sprite(material);
      sprite.renderOrder = order;
      sprite.visible = false;
      owned.push(material);
      return sprite;
    };
    const sprites = Array.from({ length: ICONS }, () => make(8, false));
    const plates = Array.from({ length: ICONS }, () => make(7.9, true));
    look.group.add(...plates, ...sprites);
    return { sprites, plates, owned };
  }, [look]);
  useLayoutEffect(() => () => { for (const o of built.owned) o.dispose(); }, [built]);

  const state = useRef({
    clock: 0, started: null as number | null, liftStart: null as number | null, touched: false, burned: false, spot: { x: 0, y: 0 },
    tick: -1, last: NONE, sent: new Map<string, number>(), flights: new Map<number, Flight & { resource: StoredResource }>(),
  });

  useFrame(({ clock }, delta) => {
    const st = state.current;
    const { sprites, plates } = built;
    st.clock += Math.min(delta, 0.1) * speed;
    const siege = live.siege;
    const first = splitCommands(live.drops).ships[0];
    if (!siege || !first) {
      Object.assign(st, { started: null, liftStart: null, touched: false, burned: false, tick: -1, last: NONE });
      st.flights.clear();
      hideRocket(look);
      for (const s of [...sprites, ...plates]) s.visible = false;
      return;
    }
    if (st.started === null && siege.tick >= first.tick) {
      st.started = st.clock;
      st.spot = rocketSpot(first);
    }
    if (st.started === null) { hideRocket(look); return; }

    const sinceDrop = st.clock - st.started;
    const down = descentAt(sinceDrop);
    if (down.burn && !st.burned) { st.burned = true; playSound('rocketBurn', { seconds: 2.4 }); }
    if (down.landed && !st.touched) {
      st.touched = true;
      playSound('crunch', { gain: 0.8 });
      spawn(rocketMotes('TOUCHDOWN', st.spot.x, st.spot.y));
    }
    if (liftoffDue(live) && down.landed && st.liftStart === null) {
      st.liftStart = st.clock;
      playSound('rocketBurn', { seconds: 3.2 });
      spawn(rocketMotes('LIFTOFF', st.spot.x, st.spot.y));
    }
    const up = st.liftStart === null ? null : liftoffAt(st.clock - st.liftStart);
    const pose = up ?? down;
    const gone = up?.gone === true;
    if (gone) hideRocket(look);
    else poseRocket(look, SCALE, { x: st.spot.x - HALF, z: st.spot.y - HALF }, 0, pose, up ? 3.4 : 2.6, clock.elapsedTime);

    // Icons: what the loot has grown by since the last step flies from its building into the rocket.
    if (live.loot && siege.tick !== st.tick) {
      st.tick = siege.tick;
      const next = lootTaken(live.loot, siegeResult(siege).destroyed).perBuilding;
      const full = live.hold !== null && holdReached(liveLoot(siege, live.loot), live.hold);
      if (down.landed && !full && st.liftStart === null) {
        for (const g of lootGrowth(st.last, next)) {
          const key = `${g.id}:${g.resource}`;
          if (st.clock - (st.sent.get(key) ?? -1) < SAME_SOURCE_S) continue;
          const b = siege.buildings.find((x) => x.id === g.id);
          const slot = sprites.findIndex((_, i) => !st.flights.has(i));
          if (!b || slot < 0) continue;
          st.sent.set(key, st.clock);
          st.flights.set(slot, { resource: g.resource, start: st.clock, from: { x: b.cx, y: b.cy, h: 1.2 }, to: { x: st.spot.x, y: st.spot.y, h: ROCKET_H * SCALE * 0.62 } });
        }
      }
      st.last = next;
    }
    for (const [slot, f] of st.flights) {
      const t = (st.clock - f.start) / FLIGHT_S;
      const sprite = sprites[slot]!, plate = plates[slot]!;
      if (t >= 1) { sprite.visible = false; plate.visible = false; st.flights.delete(slot); continue; }
      const at = iconAt(f.from, f.to, t);
      const map = textures[RESOURCES.indexOf(f.resource)];
      if (map && sprite.material.map !== map) { sprite.material.map = map; sprite.material.needsUpdate = true; }
      sprite.position.set(at.x - HALF, at.h, at.y - HALF);
      const big = 1.7 - 0.7 * t;
      sprite.scale.setScalar(big);
      sprite.visible = true;
      if (map && plate.material.map !== map) { plate.material.map = map; plate.material.needsUpdate = true; }
      plate.position.copy(sprite.position);
      plate.scale.setScalar(big * PLATE.scale);
      plate.visible = true;
    }
  });

  return <primitive object={look.group} />;
}
