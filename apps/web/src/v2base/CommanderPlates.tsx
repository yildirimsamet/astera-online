import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import * as THREE from 'three';
import type { CommanderHull } from '@astera/rules/base2d';
import { commanderTags } from './battleView.js';
import type { LiveRaid } from './liveRaid.js';
import { TEAM_MARK } from './shipLook.js';
import { SHIP_H } from './siegeFx.js';
import { FIELD } from './terrain.js';

/**
 * The name and level on the two Commander Ships while the base is scouted and the fleet lined up (phase 14 D2): whose it
 * is reads from the plate's edge, blue mine and red theirs. In the fight the hulls carry their side alone.
 */
const TEAMS = ['ATTACK', 'DEFENSE'] as const;
const EDGE_PX = 4;
const AT = new THREE.Vector3();
const UNTOUCHED = { pointerEvents: 'none' } as const;

function moveIn(plate: HTMLElement, wx: number, wz: number, camera: THREE.Camera, width: number): void {
  const x = ((AT.set(wx, SHIP_H, wz).project(camera).x + 1) / 2) * width, half = plate.offsetWidth / 2 + EDGE_PX;
  // A ship scrolled off the picture takes its plate along.
  const inside = x >= 0 && x <= width;
  plate.style.translate = `${String(inside ? Math.round(Math.min(width - half, Math.max(half, x)) - x) : 0)}px 0`;
}

function PlateWords({ hull, level }: { hull: CommanderHull; level: number }) {
  const { t } = useTranslation();
  return <><b className="gk-display">{t(`base2.commander.hulls.${hull}.name`)}</b><span className="gk-num">{t('base2.card.level', { level })}</span></>;
}

export function CommanderPlates({ live }: { live: LiveRaid }) {
  const spots = useRef<Partial<Record<(typeof TEAMS)[number], THREE.Group | null>>>({});
  const plates = useRef<Partial<Record<(typeof TEAMS)[number], HTMLSpanElement | null>>>({});
  useFrame(({ camera, size }) => {
    const tags = commanderTags(live);
    for (const team of TEAMS) {
      const tag = tags.find((x) => x.team === team), plate = plates.current[team];
      if (tag) spots.current[team]?.position.set(tag.x - FIELD, SHIP_H, tag.y - FIELD);
      if (!plate) continue;
      plate.hidden = tag === undefined;
      if (!tag) continue;
      // Beside the picture's edge it is moved in to be read whole.
      moveIn(plate, tag.x - FIELD, tag.y - FIELD, camera, size.width);
    }
  });
  if (live.battle) return null;
  return TEAMS.map((team) => {
    const ship = team === 'ATTACK' ? live.commander : live.defence?.commander;
    return ship && (
      <group key={team} ref={(g) => { spots.current[team] = g; }}>
        <Html center pointerEvents="none" style={UNTOUCHED} zIndexRange={[2, 1]}>
          <span ref={(el) => { plates.current[team] = el; }} hidden className="v2-cplate" style={{ borderColor: TEAM_MARK[team] }}>
            <PlateWords {...ship} />
          </span>
        </Html>
      </group>
    );
  });
}
