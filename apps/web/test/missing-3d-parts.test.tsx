import { readFileSync } from 'node:fs';
import { Suspense, useEffect, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { settleDoc, starterBase } from '@astera/rules/base2d';
import type { PirateFleet } from '../src/api/schemas.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import type { LiveRaid } from '../src/v2base/liveRaid.js';

/**
 * A 3D PART THAT DOES NOT COME DOWN TAKES ONLY ITSELF AWAY (2026-12-30). A model, a texture or a code part a phone could not
 * fetch closed the whole game with "the game interface stopped". Each part added since stands in its own boundary.
 */
const missing = vi.hoisted((): { part: string | null } => ({ part: null }));
const part = vi.hoisted(() => (name: string) => () => {
  if (missing.part === name) throw new Error(`Could not load ${name}`);
  return null;
});
const T0 = Date.UTC(2026, 11, 30, 12);
const api = vi.hoisted(() => ({ v2Base: vi.fn(), v2RaidLog: vi.fn(), v2Command: vi.fn(), welcome: vi.fn(), openWelcome: vi.fn() }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/api/queries.js', async () => ({ ...await vi.importActual<Record<string, unknown>>('../src/api/queries.js'), usePending: () => ({ data: { pending: [] } }) }));
vi.mock('@react-three/drei', () => ({ useGLTF: Object.assign(() => ({}), { preload: () => undefined }), useTexture: () => null, Html: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('@react-three/fiber', async (actual) => ({ ...await actual<object>(), useFrame: () => undefined, useThree: () => null, useLoader: () => [] }));
vi.mock('../src/galaxy/tap.js', () => ({ wasTap: () => true, markHit: () => undefined }));
vi.mock('../src/galaxy/visualFrame.js', () => ({ useVisualFrame: () => undefined }));
vi.mock('../src/galaxy/Fleets.js', () => ({
  HullBatchLayer: ({ children }: { children: ReactNode }) => <>{children}</>, FormationLightField: () => null,
  FormationHulls: ({ onPointerUp }: { onPointerUp: () => void }) => <i data-testid="escort" onPointerUp={onPointerUp} />,
}));
vi.mock('../src/v2base/motherShipLook.js', () => ({ raiseMother: () => undefined, useMotherShipLook: () => part('mother-ship.glb')() }));
vi.mock('../src/arena/hangar/shipModels.js', () => ({ useGalaxyShipModels: () => null, radial: vi.fn(), shipDecoders: vi.fn() }));
vi.mock('../src/galaxy/HurtSmoke.js', () => ({ HurtSmoke: part('smoke') }));
vi.mock('../src/v2base/BaseScene.js', () => ({
  BaseScene: ({ onWarm, children }: { onWarm?: () => void; children?: ReactNode }) => { useEffect(() => { onWarm?.(); }, [onWarm]); return <div data-testid="base-scene">{children}</div>; },
}));
vi.mock('../src/v2base/sceneReady.js', () => ({ ArrivalCurtain: () => null, ScenePending: () => null }));
vi.mock('../src/v2base/MachineLayer.js', () => ({ MachineLayer: () => null }));
vi.mock('../src/v2base/PadRocket.js', () => ({ PadRocket: part('rocket') }));
vi.mock('../src/v2base/PlaceMarks.js', () => ({ PlaceMarks: () => null }));
vi.mock('../src/v2base/ParkedFleet.js', () => ({ ParkedFleet: () => null }));
vi.mock('../src/v2base/Rocket.js', () => ({ Rocket: part('rocket') }));
vi.mock('../src/v2base/MotherShip.js', () => ({ MotherShip: part('mother-ship.glb') }));
vi.mock('../src/v2base/BattleMarks.js', () => ({ BattleMarks: part('marks') }));
vi.mock('../src/v2base/Hulls.js', () => ({ Hulls: () => <i data-testid="hulls" /> }));
for (const [file, name] of [['Exhaust', 'Exhaust'], ['GroundShadows', 'GroundShadows'], ['TeamBases', 'TeamBases'], ['BattleNumbers', 'BattleNumbers'], ['CommanderPlates', 'CommanderPlates'], ['CommanderHulls', 'CommanderHulls'],
  ['SiegeFx', 'SiegeFx'], ['CapsuleZones', 'CapsuleZones'], ['FieldFrames', 'FieldFrames'], ['TauntRings', 'TauntRings'], ['AbilityReach', 'AbilityReach']] as const) vi.doMock(`../src/v2base/${file}.js`, () => ({ [name]: () => null }));
vi.mock('../src/v2base/useKitMesh.js', () => ({ FX_KIT: '', useKitMesh: () => undefined, meshopt: () => undefined, isMesh: () => false }));
const { PirateFleets } = await import('../src/galaxy/PirateFleets.js');
const { default: EscortShip } = await import('../src/galaxy/EscortShip.js');
const { V2Shell } = await import('../src/v2base/V2Shell.js');
const { SiegeLayer } = await import('../src/v2base/SiegeLayer.js');

// A `<group>` is a plain element here.
Object.defineProperty(HTMLUnknownElement.prototype, 'quaternion', { value: { copy: () => undefined } });

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  api.v2Base.mockResolvedValue({ km: 1, planetId: 'p1', version: 1, serverNow: T0, trophies: 0, shieldUntil: null, guardUntil: null, empUntil: null, doc: settleDoc(starterBase(T0), T0) });
  api.v2RaidLog.mockResolvedValue([]);
  api.welcome.mockResolvedValue({ welcome: null });
});
afterEach(() => { cleanup(); missing.part = null; vi.restoreAllMocks(); });

it('pirates without their mother ship keep their escort, their tag and the tap', () => {
  missing.part = 'mother-ship.glb';
  const select = vi.fn();
  const fleet: PirateFleet = { id: 'w-1', name: 'Pirates', position: { x: 900, y: 0, z: 0 }, km: 3, ships: [{ ship: 'SWARM', level: 1, hpLost: 0 }], formation: 'PINCER', leavesAt: new Date(Date.now() + 3_600_000) };
  const { container } = render(<PirateFleets fleets={[fleet]} focusedId={null} pending={[]} contacts={[]} onSelect={select} />);
  expect(screen.getByTestId('escort')).toBeInTheDocument();
  fireEvent.pointerUp(container.querySelector('[name="pirate-tag"]')!);
  expect(select).toHaveBeenCalledWith('w-1');
});

it('a hurt commander ship without its smoke keeps its tag and the tap', () => {
  missing.part = 'smoke';
  const select = vi.fn();
  const { container } = render(<EscortShip escort={{ ship: 'akinci', level: 4, hurt: true }} at={[0, 0, -1]} length={1} onPointerUp={select} />);
  expect(container.querySelector('[data-part="escort-ship-tag"]')).not.toBeNull();
  fireEvent.pointerUp(container.querySelector('[name="flight-escort"]')!);
  expect(select).toHaveBeenCalledOnce();
});

it('a base without its rocket still opens', async () => {
  missing.part = 'rocket';
  const game: BaseGame = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: true, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ToastProvider><BaseGameContext.Provider value={game}>
    <V2Shell shown story={null} onStory={() => undefined} shopShelf={null} onShopShelf={() => undefined} onHands={() => undefined} />
  </BaseGameContext.Provider></ToastProvider></QueryClientProvider>);
  await act(async () => { await new Promise((r) => { setTimeout(r, 30); }); });
  expect(screen.getByTestId('base-scene')).toBeInTheDocument();
});

it.each(['mother-ship.glb', 'rocket', 'marks'])('a battle without its %s goes on', (name) => {
  missing.part = name;
  const live = { fieldOnly: true, side: 'S', battle: null, plan: { fleet: [] } } as unknown as LiveRaid;
  render(<Suspense><SiegeLayer onFrame={() => undefined} live={live} motion={{ current: null } as never} /></Suspense>);
  expect(screen.getByTestId('hulls')).toBeInTheDocument();
});

it('every craft whose code comes down on its own stands in its own boundary', () => {
  for (const [file, names] of [['GalaxyCanvas', ['PirateFleets', 'ParkedShipModel']], ['Fleets', ['EscortShipModel', 'CargoRocketModel']]] as const) {
    const source = readFileSync(`src/galaxy/${file}.tsx`, 'utf8').replace(/\s+/g, '');
    for (const name of names) {
      const mounts = source.split(`<${name}`).slice(0, -1);
      expect(mounts.length, name).toBeGreaterThan(0);
      for (const before of mounts) expect(before, `${file}: ${name}`).toMatch(/<SkinAssetBoundary(key=\{[\w.]+\})?fallback=\{null\}><Suspensefallback=\{null\}>$/);
    }
  }
});
