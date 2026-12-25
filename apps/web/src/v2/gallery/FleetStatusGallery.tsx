import { useMemo, useState } from 'react';
import { orbitStandoff, visualLeg, worldRadius } from '@astera/rules';
import type { Contact, GalaxyPlanet, PendingThread } from '../../api/schemas.js';
import type { Focus } from '../../galaxy/FocusPanel.js';
import { GalaxyCanvas } from '../../galaxy/GalaxyCanvas.js';
import { serverNow } from '../../lib/clock.js';

const HOME = { x: -200, y: 0, z: 0 };
const SHOTS: Readonly<Record<string, Focus>> = {
  orbit: { kind: 'thread', key: 'status-orbit' },
  attack: { kind: 'thread', key: 'status-attack' },
  foreign: { kind: 'contact', id: 'status-foreign' },
  convoy: { kind: 'contact', id: 'status-convoy' },
  rocket: { kind: 'contact', id: 'status-rocket' },
};
const FIGHTING: ReadonlySet<string> = new Set(['status-attack']);

/** Fleets that wait, fight and fly home over real worlds, yours and other commanders', in the live galaxy (owner 2026-12-24). `&at=` picks the one in view. */
export function FleetStatusGallery() {
  const [focus, setFocus] = useState<Focus | null>(SHOTS[new URLSearchParams(window.location.search).get('at') ?? 'orbit'] ?? null);
  const [seasonStart] = useState(() => new Date(serverNow()));
  const { planets, pending, contacts } = useMemo(() => {
    const now = serverNow();
    const at = (minutes: number) => new Date(now + minutes * 60_000);
    const world = (id: string, position: { x: number; y: number; z: number }, coreLevel: number, mine = false): GalaxyPlanet => ({
      id, name: id, owner: mine ? 'Astera' : 'Sable', isSelf: mine, ...(mine ? { isOwned: true } : {}), position, coreTier: 2, coreLevel,
      satellites: [], shielded: false, intel: 'RESOLVED', state: { kind: 'NORMAL' },
    });
    const planets = [world('Kestrel', HOME, 8, true), world('Tharsis', { x: 700, y: 0, z: 0 }, 1), world('Vega', { x: 0, y: 0, z: 900 }, 6), world('Orion', { x: -900, y: 0, z: 700 }, 1), world('Lyra', { x: -700, y: 0, z: -800 }, 4)];
    const spot = (i: number) => planets[i]?.position ?? HOME;
    const over = (id: string, i: number): PendingThread => ({
      id, kind: 'fleet', targetName: planets[i]?.name ?? '', minutesRemaining: 0, leg: 'outbound', overBase: true, arriveAt: at(-1),
      fleet: { DART: 24, VIPER: 12, CITADEL: 6 }, path: { from: HOME, to: spot(i), departAt: at(-30), arriveAt: at(-1) },
    });
    const hold = (i: number) => orbitStandoff(worldRadius(planets[i]?.coreLevel ?? 1));
    // The leg as the server publishes it: from orbit to orbit.
    const flown = (id: string, from: number, to: number, patch: Partial<Contact>): Contact => ({ id, kind: 'fleet', capsule: true, landing: true, ...visualLeg(spot(from), spot(to), hold(from), hold(to)), startAt: at(-10), endAt: at(10), ...patch });
    return {
      planets,
      pending: [over('status-orbit', 1), over('status-attack', 2)],
      contacts: [
        flown('status-foreign', 4, 3, { fleet: { DART: 30, SNIPER: 10 }, orbiting: true, startAt: at(-30), endAt: at(-1) }),
        flown('status-convoy', 4, 2, { fleet: { VIPER: 20, CITADEL: 4 } }),
        flown('status-rocket', 3, 4, { fleet: {} }),
      ],
    };
  }, []);
  return <main className="h-dvh bg-v2-void" data-fleet-status>
    <GalaxyCanvas cargoRocket fighting={FIGHTING} planets={planets} pending={pending} contacts={contacts} asteroids={[]} runs={[]} wrecks={[]} monuments={[]}
      homePosition={HOME} activePlanetId="Kestrel" aegisLevel={0} seasonStart={seasonStart} focus={focus} onFocus={setFocus} homeSignal={0} centerSignal={0} />
  </main>;
}
