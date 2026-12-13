import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { GRID, lootTaken, type ResourceAmounts } from '@astera/rules/base2d';
import { MEYDAN, fieldToWorld, siegeResult } from '@astera/rules/siege2d';
import { playSound } from '../lib/sound.js';
import type { LiveRaid } from './liveRaid.js';
import { HATCH_H, SCALE, descentAt, liftoffAt, liftoffDue, lootGrowth, rocketSpot } from './rocket.js';
import { useLootChunks } from './LootChunks.js';
import { landingSpark } from './lootCargo.js';
import { useLootNumbers } from './LootNumbers.js';
import { Tally } from './lootNumbers.js';
import { useClanFlag } from './ClanFlag.js';
import { flagFor, hoistAt } from './flagLook.js';
import { hideRocket, poseRocket, useRocketLook } from './rocketLook.js';
import { holdReached, liveLoot } from './siegeView.js';
import { rocketMotes, type Mote } from './siegeFx.js';
import type { ClanTagTier } from '../api/schemas.js';

/**
 * THE CARGO ROCKET IN THE RAID (owner 2026-12-04 L10 / C4; the model and numbers are `rocket.ts`). It drops in when the
 * first ship does, burns to brake, opens its legs and stands in the outer strip; each hit that takes loot bursts chunks of ore
 * out of the building and the rocket's pull draws them home as small resource icons (`lootCargo.ts`); when the battle is over it lights up and climbs out. It takes no damage and the battle never reads it.
 * `clan` is the raider's clan (owner 2026-12-07): with one, its flag is planted beside the rocket at touchdown (`flagLook.ts`); null, no flag.
 */
const HALF = GRID.size / 2;
const SAME_SOURCE_S = 0.12;

const NONE: Record<string, ResourceAmounts> = {};

export function Rocket({ live, speed = 1, spawn, clan = null }: {
  live: LiveRaid; speed?: number; spawn: (motes: Mote[]) => void; clan?: { tag: string; tier?: ClanTagTier | null | undefined } | null;
}) {
  const look = useRocketLook(SCALE);
  const loot = useLootChunks(look);
  const flag = useClanFlag(flagFor(clan), look.sky);
  const numbers = useLootNumbers();

  const state = useRef({
    clock: 0, started: null as number | null, liftStart: null as number | null, landedAt: 0, touched: false, burned: false, spot: { x: 0, y: 0 },
    tick: -1, last: NONE, sent: new Map<string, number>(), tally: new Tally(),
  });

  useFrame(({ clock }, delta) => {
    const st = state.current;
    st.clock += Math.min(delta, 0.1) * speed;
    const siege = live.siege;
    // It drops in when the fleet enters the base, at the middle of the side it came from (meydan plan 2026-12-06).
    const b = live.battle;
    const first = b && b.siegeAt >= 0 ? { tick: b.siegeAt, ...fieldToWorld(b.side, MEYDAN.width / 2, 0) } : undefined;
    if (!siege || !first) {
      Object.assign(st, { started: null, liftStart: null, touched: false, burned: false, tick: -1, last: NONE });
      loot.cargo.clear();
      st.tally.clear();
      numbers.clear();
      loot.update(st.clock, () => undefined);
      hideRocket(look);
      flag.hide();
      return;
    }
    if (st.started === null && siege.tick >= first.tick) {
      st.started = st.clock;
      st.spot = rocketSpot(first);
    }
    if (st.started === null) { hideRocket(look); flag.hide(); return; }

    const sinceDrop = st.clock - st.started;
    const down = descentAt(sinceDrop);
    if (down.burn && !st.burned) { st.burned = true; playSound('rocketBurn', { seconds: 2.4 }); }
    if (down.landed && !st.touched) {
      st.touched = true;
      st.landedAt = st.clock;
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
    // The flag goes up at the touchdown and comes down when the rocket lights its engine to leave.
    if (down.landed && st.liftStart === null) flag.pose(st.spot, hoistAt(st.clock - st.landedAt), clock.elapsedTime);
    else flag.hide();

    // Chunks: what the loot has grown by since the last step bursts out of its building and is pulled into the hatch.
    if (live.loot && siege.tick !== st.tick) {
      st.tick = siege.tick;
      const next = lootTaken(live.loot, siegeResult(siege).destroyed).perBuilding;
      const full = live.hold !== null && holdReached(liveLoot(siege, live.loot), live.hold);
      if (down.landed && !full && st.liftStart === null) {
        const hatch = { x: st.spot.x - HALF, h: HATCH_H * SCALE, z: st.spot.y - HALF };
        for (const g of lootGrowth(st.last, next)) {
          const key = `${g.id}:${g.resource}`;
          if (st.clock - (st.sent.get(key) ?? -1) < SAME_SOURCE_S) continue;
          const b = siege.buildings.find((x) => x.id === g.id);
          if (!b) continue;
          st.sent.set(key, st.clock);
          loot.cargo.send(g.resource, { x: b.cx - HALF, z: b.cy - HALF }, hatch, g.amount, st.clock);
        }
      }
      st.last = next;
    }
    loot.update(st.clock, (l) => { playSound('loot'); st.tally.add(l.kind, l.amount, l.hatch, st.clock); spawn(landingSpark(l, HALF)); });
    for (const n of st.tally.drain(st.clock)) numbers.add(n);
    numbers.frame(st.clock);
  });

  return <><primitive object={look.group} /><primitive object={flag.group} /><primitive object={numbers.group} /></>;
}
