import { FleetTowingGallery } from './FleetTowingGallery.js';
import { GalleryMoon } from './GalleryMoon.js';
import { GameKitGallery, isKitView } from './GameKitGallery.js';
import { D1DraftGallery } from './D1DraftGallery.js';
import { AssetLab } from './AssetLab.js';
import { RocketLab } from './RocketLab.js';
import { ShipLab } from './ShipLab.js';
import { FxLab } from './FxLab.js';
import { CommanderPresenceGallery } from './CommanderPresenceGallery.js';
import { CosmeticFleetGallery } from './CosmeticFleetGallery.jsx';
import { UfoProbeGallery } from './UfoProbeGallery.js';
import { CosmeticTrialGallery } from './CosmeticTrialGallery.jsx';
import { StoreDiscoveryGallery } from './StoreDiscoveryGallery.js';
import { PlanetSelectionGallery } from './PlanetSelectionGallery.jsx';
import { CosmeticPreview } from '../../screens/CosmeticPreview.jsx';
import { cosmeticById, GALAXY, groundSlots, hangarCapacity, hullBulk, INTERGALACTIC_CONVOY, RESEARCH_PROJECTS, type HullId } from '@astera/rules';
import { TROPHY_RANKS, TROPHY_ROAD_STOPS, VICTORY_CHEST, VICTORY_CHEST_ODDS } from '@astera/rules/base2d';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import type { BuildOrderView, PendingThread } from '../../api/schemas.js';
import { nowEntries } from '../../lib/nowLine.js';
import { roomOf } from '../../lib/fleetPage.js';
import type { ClanWar, FaultView, GalaxyPlanet, IntelView, PlanetView, UnknownSignalView } from '../../api/schemas.js';
import { UnknownSignalSheet } from '../../screens/UnknownSignalSheet.js';
import { FaultSheet } from '../../screens/FaultSheet.js';
import { LaunchSheet } from '../../screens/LaunchSheet.js';
import { HangarPanel } from '../../arena/hangar/HangarPanel.js';
import TeamPanel from '../../arena/TeamPanel.js';
import { BaseSwitch } from '../hud/BaseSwitch.js';
import { SettlementSheet } from '../../screens/SettlementSheet.js';
import { IntergalacticConvoySheet } from '../../screens/IntergalacticConvoySheet.js';
import type { IntergalacticConvoyEvent } from '../../lib/intergalacticConvoy.js';
import type { TradeShipEvent } from '../../lib/trade.js';
import { TransferSheet } from '../../screens/TransferSheet.js';
import { GALLERY_CAPSULES, GallerySynthesis, SynthesisSeed } from './GallerySynthesis.js';
import { IntelScreen } from '../../screens/IntelScreen.js';
import { BuildSheet, PlanetScreen } from '../../screens/PlanetScreen.js';
import { ClanScreen } from '../../screens/ClanScreen.js';
import { keys } from '../../api/keys.js';
import { TradeSheet } from '../../screens/TradeSheet.js';
import { LateAlerts, NotificationCenterSheet } from '../../screens/NotificationCenterSheet.js';
import { ClanWarPanel } from '../../screens/ClanWarPanel.js';
import { ClanDonateSheet } from '../../screens/ClanDonateSheet.js';
import { AsteroidFocus, ContactFocus, DebrisFocus, IntergalacticConvoyFocus, MonumentFocus, PirateFocus, PlanetFocus, RunFocus, StrikeSheet, ThreadFocus, TradeFocus } from '../../galaxy/FocusPanel.js';
import { BattleReportDoor, StrategicReportSheet } from '../../screens/BattleReports.js';
import i18n from '../../i18n/index.js';
import { ReportScene } from '../hud/ReportScene.js';
import { AwaySheet } from '../hud/AwaySheet.js';
import { PlanetModelsGallery } from './PlanetModelsGallery.js';
import { MonumentModelsGallery } from './MonumentModelsGallery.js';
import { LegacyAwardGallery, LegacyPeekGallery, LegacyRevealGallery, LegacyShelfGallery } from './LegacyGallery.js';
import { GallerySupport } from './GallerySupport.js';
import { GalleryMonument } from './GalleryMonument.js';
import { GalleryAbandon } from './GalleryAbandon.js';
import { GalleryReports } from './GalleryReports.js';
import { GalleryBattleLog } from './GalleryBattleLog.js';
import { GalleryChallenge, GalleryFriendly } from './GalleryChallenge.js';
import { GalleryChat } from './GalleryChat.js';
import { GalleryCommunity } from './GalleryCommunity.js';
import { GalleryInvites } from './GalleryInvites.js';
import { GalleryReplay } from './GalleryReplay.js';
import { ProfileGallery, isProfileView } from './ProfileGallery.js';
import { WorldProvider } from '../../api/world.js';
import { clanWarSchema, reportsSchema } from '../../api/schemas.js';
import { COMMUNITY_POLICY_VERSION, HONOR_BENEFIT_THRESHOLDS_V1, PIRATE, TRADE, honorBenefits } from '@astera/rules';
// Development only: the same world the tests draw, so the gallery needs no server.
import { planetView } from '../../../test/fixtures.js';
import type { AirborneItem } from '../../lib/airborne.js';
import type { DockBadges } from '../../lib/dock.js';
import { BellSheet } from '../hud/BellSheet.js';
import { ChatChip, EventChips, GalaxyReadout, GiftChip, HomeChip, HudTools, ShopChip, SignalBell } from '../hud/GalaxyCorners.js';
import { useToast } from '../../ui/Toast.js';
import { SignalsFeed } from '../../shell/Signals.js';
import type { GalaxyEvent, NotificationView } from '../../api/schemas.js';
import { ChronicleScreen } from '../../screens/ChronicleScreen.js';
import { GalaxyEventsGuide } from '../../screens/GalaxyEventsGuide.js';
import { ContextSlot, type ContextSlotProps } from '../hud/ContextSlot.js';
import { FleetPage, type FleetTab } from '../hud/FleetPage.js';
import { Dock } from '../hud/Dock.js';
import { NowLine, type NowLineProps } from '../hud/NowLine.js';
import { StatusLine, type StatusLineProps } from '../hud/StatusLine.js';
import { TopBar, type TopBarProps } from '../hud/TopBar.js';
import { ViewChip, ViewSheet } from '../hud/ViewSheet.js';
import { ClassEmblem } from '../kit/ClassEmblem.js';
import { ForceRuler } from '../kit/ForceRuler.js';
import { AgeStamp, AgedThumb, ClarityMark } from '../kit/Freshness.js';
import { HoldButton } from '../kit/HoldButton.js';
import { MatchupLine } from '../kit/MatchupLine.js';
import { QueueLane } from '../kit/QueueLane.js';
import { QueueSheet } from '../kit/QueueSheet.js';
import { Segmented } from '../kit/Segmented.js';
import { Sheet } from '../kit/Sheet.js';
import { ATMOSPHERE } from '../../ui/atmosphere.js';
import { artIconSrc } from '../../game-ui/index.js';
import { CosmeticTrialBar } from '../../screens/CosmeticTrialBar.js';
import { ShopierPayButton, ShopierProgress } from '../../screens/ShopierCheckout.js';
import { Api } from '../../api/client.js';
import { ApiProvider, useApi } from '../../api/context.js';
import { settleDoc, starterBase } from '@astera/rules/base2d';
import { AdWatchProvider } from '../../ui/AdWatch.js';
import { WatchChip } from '../../ui/WatchChip.js';
import { MenuPanel } from '../../shell/MenuPanel.js';
import { LeaderboardScreen } from '../../screens/LeaderboardScreen.js';
import { SeasonArchiveScreen } from '../../screens/SeasonArchiveScreen.js';
import { SeasonRecap } from '../../screens/SeasonRecap.js';
import { CountryPicker } from '../identity/CountryPicker.js';
import { SkinShopContent } from '../../screens/SkinsScreen.js';
import { useTranslation } from 'react-i18next';
import { useSoundEffects } from '../../lib/sound.js';
import { PremiumSpaceGallery } from './PremiumSpaceGallery.js';
import { FleetStatusGallery } from './FleetStatusGallery.js';
import { ResearchPanel } from '../../screens/ResearchPanel.js';
import { WorldsPanel } from '../../screens/WorldsPanel.js';
import { WikiScreen } from '../../screens/WikiScreen.js';
import { SkinPreview } from '../../screens/SkinPreview.js';
import { DonateScreen } from '../../screens/DonateScreen.js';
import { BaseGameContext, type BaseGame } from '../../v2base/baseGame.js';
import { PushAsk } from '../../v2base/PushAsk.js';
import { RateDialog } from '../../v2base/RateAsk.js';
import { RewardsScreen } from '../../screens/RewardsScreen.js';
import { WelcomeWeek } from '../../screens/WelcomeWeek.js';
import { V2_ART } from '../../ui/assets.js';
import { LandingRewards } from '../../starter/LandingRewards.js';
import { SkinInventoryContent } from '../../screens/SkinInventoryScreen.js';
import AdminPanel from '../../screens/AdminPanel.js';
import { PLANET_SKIN_CATALOG, SKIN_COLLECTIONS } from '../../ui/skinCatalog.js';
import { BUNDLE_TRY_KURUS, EXTRA_COSMETIC_IDS, GEM_PACKS, PLANET_SKIN_IDS, REWARD_CHAINS, V2_REWARD_CHAINS, WELCOME_WEEK, cosmeticTryKurus, v2WelcomeBox, welcomeBox, type CosmeticId, type PlanetSkinId, type WelcomeBoxReward } from '@astera/rules';
import { AD_PLACE_VIEWS, AdPlacesGallery } from './AdPlacesGallery.js';
import { AppNotice } from '../../shell/AppNotice.js';

/**
 * THE v2 GALLERY — every kit and HUD piece with fixture data, for the camera.
 * Development only (`v2-gallery.html`); nothing here is imported by the game.
 */

const NOW = Date.now();
const MIN = 60_000;
const at = (minutes: number): Date => new Date(NOW + minutes * MIN);
const PLANET = '/assets/images/planets/planet_9.png';
const noop = (): void => undefined;

const thread = (kind: PendingThread['kind'], minutes: number, extra: Partial<PendingThread> = {}): PendingThread => ({
  kind,
  targetName: 'Kestrel',
  targetPlanetId: 'p-1',
  minutesRemaining: minutes,
  arriveAt: at(minutes),
  ...extra,
});

const cost = { alloy: 2_400, crystal: 600, deuterium: 0 };
const building = (id: string, subject: string, from: number, to: number): BuildOrderView => ({
  id, queue: 'CONSTRUCTION', slot: 0, kind: 'BUILDING', subject, count: 1, startedAt: at(from), finishesAt: at(to), cost,
});
const hull = (id: string, subject: string, from: number, to: number, count: number): BuildOrderView => ({
  id, queue: 'YARD', slot: 0, kind: 'HULL', subject, count, startedAt: at(from), finishesAt: at(to), cost,
});

const construction = [building('c1', 'REFINERY', -30, 12), building('c2', 'VAULT', 12, 95)];
const yard = [hull('y1', 'DART', -4, 5, 12)];

/** The works as the top bar reads them (owner, 2026-09-25): a gallery shape of `collectState`. */
const works = (
  each: { alloy: number; crystal: number; deuterium: number },
  over: { stopped?: ('alloy' | 'crystal' | 'deuterium')[]; noRoom?: ('alloy' | 'crystal' | 'deuterium')[]; ripe?: boolean; blocked?: boolean } = {},
): NonNullable<TopBarProps['works']> => {
  const waiting = each.alloy + each.crystal + each.deuterium;
  const noRoom = over.noRoom ?? [];
  const stopped = over.stopped ?? [];
  return {
    state: {
      waiting,
      ripe: over.ripe ?? waiting > 500,
      full: stopped.length > 0,
      movable: over.blocked ? 0 : waiting,
      blocked: over.blocked ?? false,
      each,
      noRoom,
      stopped,
    },
    pending: false,
    onCollect: noop,
  };
};

const topBar: TopBarProps = {
  stock: {
    alloy: { value: 12_400, cap: 20_000, safe: 6_000 },
    crystal: { value: 3_105, cap: 8_000, safe: 2_400 },
    deuterium: { value: 860, cap: 4_000, safe: 1_200 },
  },
  works: works({ alloy: 2_200, crystal: 862, deuterium: 40 }),
  commander: { initials: 'YI', name: 'Yildirim' },
  onResource: noop,
  onCommander: noop,
};

const statusLine: StatusLineProps = {
  now: NOW,
  world: null,
  shield: null,
  recoveryUntil: null,
  signalUntil: null,
  newcomerUntil: null,
  vacationUntil: null,
  onWorld: noop,
  onHint: noop,
};

const slotBase: ContextSlotProps = {
  now: NOW,
  selected: false,
  threats: [],
  contacts: [],
  events: [],
  suggestion: null,
  onPrepare: noop,
  onLook: noop,
  onShowEvent: noop,
  onAct: noop,
  onClearSelection: noop,
  dismissed: new Set(),
  onDismiss: noop,
};

const quiet: DockBadges = { base: false, raided: 0, signals: 0, fleet: { airborne: 0, progress: null }, intel: 0, clan: 0 };

/** The Now line with its sheet held here, as the shell holds it in the game. */
function GalleryNow(props: Pick<NowLineProps, 'entries' | 'now'>) {
  const [open, setOpen] = useState(false);
  return <NowLine {...props} open={open} onOpen={() => { setOpen(true); }} onClose={() => { setOpen(false); }} />;
}

const airborne: AirborneItem[] = [
  {
    key: 'in', title: 'Attack → Thistle', detail: 'Heavy mass · 90 craft', arrival: NOW + 6 * MIN,
    incoming: true, engages: false, mark: 'incoming', span: null,
  },
  {
    key: 'raid', title: 'Your fleet → Kestrel', detail: '24 craft', arrival: NOW + 8 * MIN, leg: 'outbound', pace: 0.75,
    incoming: false, engages: true, mark: 'fleet', span: { from: NOW - 5 * MIN, to: NOW + 8 * MIN },
    focus: { kind: 'thread', key: 'raid' }, recallMission: { missionId: 'm-1' },
  },
  {
    key: 'home', title: 'Your fleet home from Hollow', detail: '12 craft', arrival: NOW + 14 * MIN, leg: 'return',
    incoming: false, engages: false, mark: 'fleet', span: { from: NOW - 6 * MIN, to: NOW + 14 * MIN },
    focus: { kind: 'thread', key: 'home' },
  },
  {
    key: 'run', title: 'Prospector → Rock 7', detail: '1 drill', arrival: NOW + 3 * MIN, leg: 'outbound',
    incoming: false, engages: false, mark: 'mining', span: { from: NOW - 2 * MIN, to: NOW + 3 * MIN },
    focus: { kind: 'run', id: 'run-1' }, recall: { runId: 'run-1', originPlanetId: 'p-1' },
  },
];

const rival: GalaxyPlanet = {
  id: 'p2', name: 'Tharsis', owner: 'Sable', position: { x: 120, y: 0, z: 80 }, coreTier: 2, coreLevel: 6,
  intel: 'RESOLVED', state: { kind: 'NORMAL' }, satellites: [], shielded: false, isSelf: false,
};
/** The raid's Honor reading, seeded (owner 2026-11-25: folded under the Power ruler). */
function HonorSeed({ weak, children }: { weak: boolean; children: ReactNode }) {
  const client = useQueryClient();
  useState(() => {
    client.setQueryData(keys.honorTarget(rival.id), weak
      ? { enabled: true, eligible: true, kind: 'WEAK', militaryReturn: 'NONE', related: false, repeated: false, retaliation: false }
      : { enabled: true, eligible: true, kind: 'PEER', militaryReturn: 'HALF', related: false, repeated: false, retaliation: false, topTierPeer: true });
    return null;
  });
  return <>{children}</>;
}
const launchWorld = planetView(
  { fleet: { DART: 40, TALON: 12, RAMPART: 4, COURIER: 6 }, fleetAway: { DART: 8 } },
  { alloy: 40_000, crystal: 20_000, deuterium: 12_000 },
);
/** The probe the mock's launch is drawn against: the band, the shape and the haul. */
const launchIntel: IntelView = {
  watching: [], radarLog: [], probeCooldowns: [], probeCost: { alloy: 25, crystal: 25, deuterium: 0 },
  probeReports: [{
    targetPlanetId: 'p2', targetName: 'Tharsis', targetUsername: 'Sable', at: new Date(NOW - 2 * 60 * MIN),
    accuracy: 0.8, detected: false, stock: { low: 13_000, high: 17_000 }, deuteriumStock: { low: 1_000, high: 2_000 },
    defence: { low: 2_700, high: 5_300 }, fleetSize: { low: 20, high: 40 }, fleetHome: true,
    classReading: { kind: 'DOMINANT', cls: 'LANCE' },
  }],
};

/**
 * THE BASE'S FLEET TAB WITH A BUSY REPAIR STATION (Kalıcı gemi hasarı). The camera's
 * commander has no damaged ship, so the card and its sheet are photographed here.
 * `empty` draws the station with nothing in it; `open` names the row the sheet opens on.
 */
/**
 * THE BASE (G2): `open` raises the Repair Station on it. G2-f: `hangar` puts wounded ships at
 * home (the station opens on the Hangar), `working` leaves only jobs already on the cradle (it
 * opens on the Queue), `radiation` closes the workshop.
 */
function GalleryBase({ empty = false, open = false, production = false, faults = false, hangar = false, working = false, radiation = false }: {
  empty?: boolean; open?: boolean; production?: boolean; faults?: boolean; hangar?: boolean; working?: boolean; radiation?: boolean;
}) {
  const client = useQueryClient();
  useState(() => {
    const order = (id: string, slot: number, subject: string, count: number, from: number, to: number) => ({
      id, queue: 'REPAIR' as const, slot, kind: 'REPAIR' as const, subject, count,
      startedAt: new Date(NOW + from * MIN), finishesAt: new Date(NOW + to * MIN),
      cost: { alloy: 1_273, crystal: 488, deuterium: 4 },
    });
    client.setQueryData(['planet'], planetView({
      buildings: { CORE: 6, REFINERY: 5, EXTRACTOR: 5, VAULT: 2, SHIPYARD: 4, HANGAR: 3 },
      fleet: { DART: 40, TALON: 10, WARDEN: 2 },
      rulesetVersion: 14,
      // G2-c: one crew at work, two faults no crew is on yet — one the store can pay, one it cannot.
      ...(faults ? {
        faults: [
          { id: 'f-1', kind: 'REFINERY_OUTAGE' as const, startedAt: new Date(NOW - 40 * MIN), cost: { alloy: 600, crystal: 200, deuterium: 0 }, repair: { slot: 0, readyAt: new Date(NOW + 7 * MIN) } },
          { id: 'f-2', kind: 'VAULT_LEAK' as const, startedAt: new Date(NOW - 20 * MIN), cost: { alloy: 300, crystal: 0, deuterium: 0 }, repair: null },
          { id: 'f-3', kind: 'TELESCOPE_FAULT' as const, startedAt: new Date(NOW - 10 * MIN), cost: { alloy: 900, crystal: 1_200, deuterium: 0 }, repair: null },
        ],
      } : {}),
      ...(hangar ? { fleetDamage: [
        { hull: 'DART' as const, count: 6, damageBp: 4200, remainderBp: 0 },
        { hull: 'TALON' as const, count: 2, damageBp: 9600, remainderBp: 0 },
      ] } : {}),
      ...(radiation ? { workshopRadiation: true } : {}),
      ...(empty ? {} : {
        fleetDocked: { BALLISTA: 1, TALON: 2, WARDEN: 1, DART: 3 },
        dock: {
          lots: [
            { id: 'lot-1', hull: 'BALLISTA', count: 1, damageBp: 6400, repairing: true, orderId: 'r-1', cost: { alloy: 1_273, crystal: 488, deuterium: 4 }, minutes: 5.1 },
            { id: 'lot-4', hull: 'DART', count: 3, damageBp: 2600, repairing: true, orderId: 'r-2', cost: { alloy: 94, crystal: 31, deuterium: 0 }, minutes: 0.9 },
            ...(working ? [] : [
              { id: 'lot-2', hull: 'TALON' as const, count: 2, damageBp: 3500, repairing: false, orderId: null, cost: { alloy: 551, crystal: 230, deuterium: 2 }, minutes: 2.3 },
              { id: 'lot-3', hull: 'WARDEN' as const, count: 1, damageBp: 8800, repairing: false, orderId: null, cost: { alloy: 335, crystal: 134, deuterium: 0 }, minutes: 1.5 },
            ]),
          ],
          waiting: { cost: { alloy: 886, crystal: 364, deuterium: 2 }, minutes: 3.8 },
          pct: 75,
        },
        queues: { CONSTRUCTION: [], YARD: [], REPAIR: [order('r-1', 0, 'BALLISTA', 1, -2, 3.1), order('r-2', 1, 'DART', 3, 3.1, 4)] },
      }),
    }, { id: 'p-1', alloy: 40_000, crystal: 300, deuterium: 900, alloyPerHour: 900, crystalPerHour: 300 }));
    return null;
  });
  return (
    <Sheet title="Thistle" titleLang="en" eyebrow="Samet" headerArt={ATMOSPHERE.baseWorld} onClose={noop} detents={['full']} bleed kit={{ tone: 'self' }}>
      {/* As the galaxy hosts the world page: the Base switch above it. */}
      <BaseSwitch value="world" onChange={noop} arenaAvailable />
      <PlanetScreen focusGroup={production ? 'grow' : 'reach'} {...(open ? { focusItem: 'REPAIR_STATION' } : {})} />
    </Sheet>
  );
}

/**
 * THE FAULT SHEET (G2-d): a colony's refinery dark and no crew on it yet, with a leak a crew is
 * already mending. `running` opens the one a crew is on; `short` leaves the store below the price.
 */
function GalleryFault({ running = false, short = false }: { running?: boolean; short?: boolean }) {
  const blackout: FaultView = {
    id: 'f-1', kind: 'REFINERY_OUTAGE', startedAt: new Date(NOW - 40 * MIN), cost: { alloy: 1_200, crystal: 400, deuterium: 0 },
    repair: running ? { slot: 1, readyAt: new Date(NOW + 7 * MIN) } : null,
  };
  const leak: FaultView = {
    id: 'f-2', kind: 'VAULT_LEAK', startedAt: new Date(NOW - 25 * MIN), cost: { alloy: 300, crystal: 0, deuterium: 0 },
    repair: { slot: 0, readyAt: new Date(NOW + 3 * MIN) },
  };
  const world = planetView(
    { buildings: { CORE: 6, REFINERY: 7, EXTRACTOR: 5, VAULT: 3 }, faults: [blackout, leak], loyalty: { value: 62, minutesLeft: 14 * 60 } },
    { id: 'p-1', name: 'Thistle', kind: 'COLONY', alloy: short ? 900 : 4_000, crystal: 2_000, deuterium: 600, alloyPerHour: 0, nominalAlloyPerHour: 1_770 },
  );
  return <FaultSheet fault={blackout} planet={world} onClose={noop} />;
}

type BuildVariant = 'ready' | 'short' | 'locked' | 'full';

/**
 * THE SHIPYARD'S ORDER SHEET (G2-e): a hull you can order, one you cannot pay for yet, one the
 * yard cannot build, a full Hangar, a special role and a ground gun.
 */
function GalleryBuild({ hull, variant = 'ready' }: { hull: HullId; variant?: BuildVariant }) {
  const hangar = hangarCapacity(4);
  const researched = new Set(['STARSHIP_ENGINEERING', 'GRAVITIC_CHARGES', 'SHIP_POWER']);
  const base = planetView({}, {});
  const world = planetView({
    buildings: { CORE: 8, REFINERY: 8, EXTRACTOR: 7, VAULT: 4, SHIPYARD: variant === 'locked' ? 2 : 4, HANGAR: 4 },
    fleet: variant === 'full' ? { RAMPART: Math.floor(hangar / hullBulk('RAMPART')) } : { TALON: 8, DART: 12 },
    fleetAway: variant === 'full' ? {} : { TALON: 3 },
    ground: { THORN: 4 },
    capacity: { hangar, hangarUsed: 0, ground: groundSlots(8), groundUsed: 0 },
    research: variant === 'locked' ? base.research
      : base.research.map((project) => researched.has(project.id) ? { ...project, level: 2, completed: true, discovered: true } : project),
  }, {
    id: 'p-1', name: 'Thistle',
    alloy: variant === 'short' ? 900 : 48_000, crystal: variant === 'short' ? 200 : 16_000, deuterium: variant === 'short' ? 20 : 2_400,
    alloyPerHour: 1_800, crystalPerHour: 600,
  });
  return (
    <div data-build-sheet>
      <BuildSheet hull={hull} planet={world} held={{ alloy: world.planet.alloy, crystal: world.planet.crystal, deuterium: world.planet.deuterium }}
        onNeed={noop} onClose={noop} />
    </div>
  );
}

/**
 * THE STRATEGIC PAIR WITH FULL PADS AND NO RESEARCH (owner, 2026-10-01): one Death Star and
 * two charges, each panel naming the research that raises it. `tab` picks the panel.
 */
/** The strategic bays (G2-g): armed, with the radiation forge open and a weapon building, or locked on a young world. */
function GalleryStrategic({ tab, variant = 'armed' }: { tab: 'tactical' | 'defend'; variant?: 'armed' | 'radiation' | 'locked' | 'probe-new' | 'probe-upgrade' }) {
  const client = useQueryClient();
  useState(() => {
    const ready = (id: string) => ({ id, status: 'READY' as const, readyAt: null, remainingSeconds: 0 });
    const building = (id: string, hours: number) => ({ id, status: 'BUILDING' as const, readyAt: new Date(Date.now() + hours * 3_600_000), remainingSeconds: hours * 3600 });
    if (variant === 'locked') {
      client.setQueryData(['planet'], planetView({
        buildings: { CORE: 5, REFINERY: 5, EXTRACTOR: 4, VAULT: 2, SHIPYARD: 2, HANGAR: 2 },
        instruments: { RADAR: 1, TELESCOPE: 1 },
      }, { id: 'p-1', alloy: 4_200, crystal: 1_800, deuterium: 300, alloyPerHour: 600, crystalPerHour: 200 }));
      return null;
    }
    if (variant === 'radiation') {
      const world = planetView({}, {});
      client.setQueryData(['planet'], planetView({
        buildings: { CORE: 13, REFINERY: 12, EXTRACTOR: 12, VAULT: 8, SHIPYARD: 6, HANGAR: 4 },
        instruments: { RADAR: 3, TELESCOPE: 3 },
        orbit: ['UPLINK'],
        strategic: ready('ds-1'),
        deathStars: [ready('ds-1'), building('ds-2', 5)],
        research: world.research.map((project) => project.id === 'STRATEGIC_STOCKPILE'
          ? { ...project, level: 1, discovered: true, completed: true, available: false } : project),
        radiationBombsAvailable: true,
        radiationBombs: [
          { id: 'rb-1', level: 1, status: 'READY', readyAt: null, remainingSeconds: 0 },
          { id: 'rb-2', level: 2, status: 'BUILDING', readyAt: new Date(Date.now() + 40 * 60_000), remainingSeconds: 2400 },
        ],
      }, { id: 'p-1', alloy: 420_000, crystal: 260_000, deuterium: 40_000, alloyPerHour: 2_400, crystalPerHour: 900 }));
      return null;
    }
    client.setQueryData(['planet'], planetView({
      buildings: { CORE: 12, REFINERY: 10, EXTRACTOR: 10, VAULT: 6, SHIPYARD: 5, HANGAR: 3 },
      instruments: { RADAR: variant === 'probe-upgrade' ? 4 : 3, TELESCOPE: 2 },
      orbit: ['UPLINK'],
      strategic: ready('ds-1'),
      deathStars: [ready('ds-1')],
      interceptor: ready('ic-1'),
      interceptors: [ready('ic-1'), ready('ic-2')],
      // The probe battery: none; a full level 1 the Radar can raise; or a busy level 2 raising itself to 3 (2026-11-24).
      probeBattery: variant === 'probe-new' ? null : variant === 'probe-upgrade' ? {
        startedAt: new Date(Date.now() - 3 * 3_600_000), readyAt: new Date(Date.now() - 2.5 * 3_600_000),
        level: 1, charges: 5, chargedAt: new Date(Date.now() - 60 * 60_000), recentShots: 0,
        upgradeLevel: null, upgradeStartedAt: null, upgradeReadyAt: null,
      } : {
        startedAt: new Date(Date.now() - 3 * 3_600_000), readyAt: new Date(Date.now() - 2.5 * 3_600_000),
        level: 2, charges: 3, chargedAt: new Date(Date.now() - 4 * 60_000), recentShots: 2,
        upgradeLevel: 3, upgradeStartedAt: new Date(Date.now() - 20 * 60_000), upgradeReadyAt: new Date(Date.now() + 40 * 60_000),
      },
      // A colony, so the battery's loyalty line and the hero's loss line are drawn too.
      loyalty: { value: 64, minutesLeft: null },
    }, { id: 'p-1', kind: 'COLONY', alloy: 120_000, crystal: 60_000, deuterium: 9_000, alloyPerHour: 900, crystalPerHour: 300 }));
    return null;
  });
  return (
    <Sheet title="Thistle" titleLang="en" eyebrow="Samet" headerArt={ATMOSPHERE.baseWorld} onClose={noop} detents={['full']} bleed kit={{ tone: 'self' }}>
      <PlanetScreen focusGroup={tab} />
    </Sheet>
  );
}

/** The Fleet page with its tab held here, as the host holds it in the game. */
function GalleryFleet({ first }: { first: FleetTab }) {
  const [tab, setTab] = useState<FleetTab>(first);
  return (
    <FleetPage
      tab={tab}
      onTab={setTab}
      now={NOW}
      bays={{ used: 2, total: 3 }}
      hangar={{ used: 612, total: 810 }}
      flights={airborne}
      worlds={[
        {
          id: 'p-1', name: 'Thistle', capital: true, active: true,
          fleet: { DART: 40, TALON: 12, COURIER: 6, WARDEN: 2 }, away: 36,
          room: roomOf({ hangar: 810, hangarUsed: 612, hangarCeiling: 1550, ground: 60, groundUsed: 48 }),
          // Held in the Repair Station, which the Base draws (`base-fleet`, `repair-station`).
          docked: 4,
        },
        {
          id: 'p-2', name: 'Hollow', capital: false, active: false,
          fleet: {}, away: 12,
          room: roomOf({ hangar: 180, hangarUsed: 180, hangarCeiling: 470, ground: 20, groundUsed: 4 }),
          docked: 0,
        },
      ]}
      recalling={null}
      onFocus={noop}
      onRecall={noop}
      onOpenRepairStation={noop}
      onFocusWorld={noop}
      onClose={noop}
    />
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-v2-mono text-micro uppercase tracking-wide text-v2-ink-3">{title}</h2>
      {children}
    </section>
  );
}

const reading = { source: 'Probe', ageMinutes: 132 };
const powerOf = (mine: [number, number], theirs: [number, number]) => ({
  mine: { low: mine[0], high: mine[1] },
  theirs: { low: theirs[0], high: theirs[1] },
  ratio: { low: mine[0] / theirs[1], high: mine[1] / theirs[0] },
});

/**
 * THE INTEL SHEET WITH SOMETHING IN IT. D4. The live commander the camera signs in as
 * has no Telescope and no Radar, so this is where the full shelves are photographed.
 * `blind` is the first evening (C7): no instrument, no mark, nothing known yet; `shelf` opens
 * another shelf than Watch (C8: the probe reports; C9: the radar, and each missing instrument).
 */
/**
 * THE BATTLES SHELF'S WEEK (G5, C14): a raid half won with Honor, a defence that held
 * against a clan, a pirate crew that broke you, a Death Star that took a colony, and a
 * monument fight — every kind of row the list draws.
 */
function galleryBattles(): unknown[] {
  const ago = (minutes: number) => new Date(NOW - minutes * MIN);
  const ordinary = {
    neutral: false, rounds: [
      { round: 1, attackerDamage: 800, defenderDamage: 300, shieldAbsorbed: 0, shieldBreakerDamage: 0, attackerLosses: { DART: 6 }, defenderLosses: { PIKE: 10 } },
      { round: 2, attackerDamage: 640, defenderDamage: 120, shieldAbsorbed: 0, shieldBreakerDamage: 0, attackerLosses: { DART: 3 }, defenderLosses: { PIKE: 8 } },
      { round: 3, attackerDamage: 90, defenderDamage: 40, shieldAbsorbed: 0, shieldBreakerDamage: 0, attackerLosses: {}, defenderLosses: { BASTION: 2 } },
    ],
    yourLosses: { DART: 9 }, theirLosses: { PIKE: 18, BASTION: 2 }, yourFleet: { DART: 23, TALON: 19 }, theirFleet: {},
    lootAlloy: 0, lootCrystal: 0, lootDeuterium: 0, dominion: 0, shieldAbsorbed: 0, cargoLimited: false,
    defenceSalvage: {}, yourDamage: [], disruptedMinutes: 0, wreckValue: 0,
  };
  return [
    { ...ordinary, id: 'b-raid', missionId: 'm-raid', at: ago(20), grade: 'PARTIAL', attacking: true,
      opponentName: 'VEX', opponentPlanet: 'Kestrel', opponentPlanetId: 'p-kestrel', yourPlanet: 'Bellwether', yourPlanetId: 'p-1',
      defenderClan: { id: 'c-1', tag: 'NOVA', name: 'Nova Drift' },
      lootAlloy: 3_100, lootCrystal: 1_000, lootDeuterium: 240, dominion: 120, honor: { delta: 38_400_000, reason: 'COMBAT' } },
    { ...ordinary, id: 'b-held', missionId: 'm-held', at: ago(3 * 60), grade: 'REPELLED', attacking: false,
      opponentName: 'Rook', opponentPlanet: 'Hollow-88', opponentPlanetId: 'p-hollow', yourPlanet: 'Bellwether', yourPlanetId: 'p-1',
      attackerClan: { id: 'c-2', tag: 'IRON', name: 'Iron Veil' }, dominion: 64, honor: { delta: 21_000_000, reason: 'COMBAT' },
      yourFleet: { RAMPART: 10, PIKE: 12 }, theirFleet: { DART: 30 }, yourLosses: { PIKE: 2 }, theirLosses: { DART: 30 } },
    { ...ordinary, id: 'b-pirate', missionId: null, pirateRaidId: 'pr-1', at: ago(9 * 60), grade: 'REPELLED', attacking: true,
      opponentName: 'Pirates', opponentPlanet: '', opponentPlanetId: null, yourPlanet: 'Thistle-131', yourPlanetId: 'p-131',
      pirate: { level: 3, callsign: 'Red Maw', damageMult: 1.4, capturedHull: null }, yourLosses: { DART: 23 }, rounds: ordinary.rounds.slice(0, 2) },
    { kind: 'STRATEGIC', id: 's-colony', missionId: 'm-colony', at: ago(26 * 60), attacking: true,
      opponentName: 'Sable', opponentPlanet: 'Tharsis', opponentPlanetId: 'p2', yourPlanet: 'Thistle', yourPlanetId: 'p-1',
      outcome: 'FIRST_STRIKE', damage: 18_400, destroyedFleet: {}, destroyedResources: { alloy: 0, crystal: 0, deuterium: 0 },
      levelChanges: [], destroyedOrders: [], shieldDestroyed: 1_800, trigger: null, loyalty: { before: 18, after: 0 }, honor: { delta: 12_000_000, reason: 'TACTICAL' } },
    { kind: 'MONUMENT', id: 'battle-3', at: ago(2 * 24 * 60), attacking: true, grade: 'PARTIAL', control: 'DEFENDER', roundCount: 5,
      monument: { id: '00000000-0000-4000-8000-000000000003', ordinal: 3, position: { x: 6000, y: 410, z: -500 } },
      yourFleet: { CITADEL: 3, ARGOSY: 2 }, yourSurvivors: { CITADEL: 2, ARGOSY: 1 }, yourLosses: { CITADEL: 1, ARGOSY: 1 },
      yourDamage: [], theirLosses: { DART: 12 }, lootDeuterium: 17, dominion: -123 },
  ];
}

function GalleryIntel({ blind = false, shelf, named = false }: { blind?: boolean; shelf?: 'probes' | 'battles' | 'radar'; named?: boolean }) {
  const client = useQueryClient();
  useState(() => {
    const watch = (slot: number, target: string, owner: string, reading: Record<string, unknown>) => ({
      observerPlanetId: 'p-1', slot, targetPlanetId: target, targetName: target === 'p-orin' ? 'Orin' : 'Kestrel',
      ownerName: owner, cooldownUntil: null,
      reading: { status: 'HOME', staleMinutes: 0, etaMinutes: null, state: 'FULL', clarity: 1, ...reading },
    });
    const probe = (target: string, name: string, owner: string, hours: number, over: Record<string, unknown> = {}) => ({
      targetPlanetId: target, targetName: name, targetUsername: owner, at: new Date(NOW - hours * 60 * MIN),
      accuracy: 0.82, stock: { low: 18_000, high: 26_000 }, deuteriumStock: null,
      defence: { low: 4_000, high: 7_000 }, fleetSize: { low: 12, high: 20 }, fleetHome: true, detected: false, ...over,
    });
    client.setQueryData(['planet'], planetView({ instruments: blind ? { TELESCOPE: 0, RADAR: 0 } : { TELESCOPE: 4, RADAR: named ? 5 : 4 } }, { id: 'p-1' }));
    client.setQueryData(['galaxy'], { you: { planetId: 'p-1', playerId: 'me' }, planets: [], sensors: [] });
    client.setQueryData(['reports'], { reports: shelf === 'battles' ? galleryBattles() : [], rivals: [] });
    if (blind) {
      client.setQueryData(['intel'], { watching: [], probeReports: [], probeCooldowns: [], radarLog: [], probeCost: { alloy: 50, crystal: 50 } });
      return null;
    }
    client.setQueryData(['intel'], {
      watching: [
        watch(0, 'p-kestrel', 'VEX', {}),
        watch(1, 'p-orin', 'NOVA', { status: 'AWAY', etaMinutes: 72 }),
      ],
      probeReports: [
        probe('p-t206', 'T2-06', 'Neutral', 4),
        probe('p-hollow', 'Hollow-88', 'Rook', 19, { fleetHome: false, accuracy: 0.55, detected: true, stock: { low: 3_000, high: 14_000 } }),
      ],
      probeCooldowns: [],
      radarLog: [
        // Radar 5 names the scanner: the row splits into two doors (owner 2026-11-14)
        { at: new Date(NOW - 50 * MIN), planetId: 'p-1', planetName: 'Thistle-131', bearing: 'NW', originPlanetName: 'Kestrel', ...(named ? { originPlanetId: 'p-kestrel' } : {}) },
        { at: new Date(NOW - 7 * 60 * MIN), planetId: 'p-1', planetName: 'Hollow', bearing: 'S', originPlanetName: null },
        { at: new Date(NOW - 26 * 60 * MIN), planetId: 'p-1', planetName: 'Thistle-131', bearing: null, originPlanetName: null },
      ],
      probeCost: { alloy: 50, crystal: 50 },
    });
    return null;
  });
  return (
    <Sheet title="Intel" headerArt={ATMOSPHERE.intel} eyebrow="What you know" onClose={noop} detents={['full']} bleed kit={{ tone: 'self' }}>
      <IntelScreen
        {...(shelf ? { open: { stop: shelf, request: 1 } } : {})}
        rivals={blind ? [] : [
          { planetId: 'p-kestrel', slot: 0, owner: 'VEX', name: 'Kestrel', lost: false },
          { planetId: 'p-vega', slot: 1, owner: 'Vega', name: 'Mira', lost: false },
        ]}
        onFocusRival={noop}
        onOpenDossier={noop}
        onOpenOrbit={noop}
        {...(shelf === 'battles' ? { onFocusPlanet: noop } : {})}
      />
    </Sheet>
  );
}

/**
 * A CLAN FROM THE INSIDE. D5. The camera's commander is clanless, so the member room —
 * the identity card, the seats, the treasury, forces, the crew, aid and the war room —
 * is photographed here.
 */
function GalleryClan({ tab, quote = false, outside = false, donate = false, pact = false, arena = false }: { tab: 'overview' | 'strength' | 'members' | 'aid' | 'war'; quote?: boolean; outside?: boolean; donate?: boolean; pact?: boolean; arena?: boolean }) {
  const client = useQueryClient();
  useState(() => {
    const ago = (minutes: number) => new Date(NOW - minutes * MIN);
    if (outside) {
      // G7-f: a clanless commander — an invitation, an application waiting, loot left from a former clan, a directory of four.
      const later = (minutes: number) => new Date(NOW + minutes * MIN);
      // G8 close: `pact` — the room's rules not yet agreed, so founding waits behind the gate.
      client.setQueryData(keys.communityPolicy, { version: COMMUNITY_POLICY_VERSION, acceptedAt: pact ? null : ago(9000) });
      client.setQueryData(keys.clanHome, {
        state: 'OUTSIDE',
        requests: [
          { id: 'r-1', clanId: 'c-orb', clanName: 'Orbital Guild', clanTag: 'ORB', kind: 'INVITATION', status: 'PENDING', expiresAt: later(20 * 60), resolvedAt: null },
          { id: 'r-2', clanId: 'c-ash', clanName: 'Ashen Wake', clanTag: 'ASH', kind: 'APPLICATION', status: 'PENDING', expiresAt: later(9 * 60), resolvedAt: null },
        ],
        depot: { alloy: 1_840, crystal: 620, deuterium: 0 },
        creation: { capitalPlanetId: 'p-1', coreLevel: 6, intel: 'RESOLVED', requiredCoreLevel: 7,
          cost: { alloy: 20_000, crystal: 10_000, deuterium: 0 }, affordable: false, unlockedAt: null },
      });
      client.setQueryData(keys.clanDepot, { resources: { alloy: 1_840, crystal: 620, deuterium: 0 }, purseRemaining: { alloy: 0, crystal: 0, deuterium: 0 } });
      const listed = [
        { id: 'c-orb', name: 'Orbital Guild', tag: 'ORB', description: 'Watch the rim. Bring everyone home.', recruiting: true, leaderName: 'Ada', memberCount: 4, score: 2_900, level: 6, members: [] },
        { id: 'c-ash', name: 'Ashen Wake', tag: 'ASH', description: 'Night raids, clean returns.', recruiting: true, leaderName: 'Korr', memberCount: 3, score: 1_420, level: 3, members: [] },
        { id: 'c-tide', name: 'Tidebreakers of the Long Dark', tag: 'TIDE', description: '', recruiting: false, leaderName: 'Mira', memberCount: 5, score: 880, level: null, members: [] },
        { id: 'c-lum', name: 'Lumen', tag: 'LUM', description: 'Miners first. We share the haul.', recruiting: true, leaderName: 'Orin', memberCount: 1, score: 0, level: null, members: [] },
      ];
      client.setQueryData(keys.clanDirectory(''), { pages: [{ clans: listed, total: listed.length }], pageParams: [0] });
      client.setQueryData(keys.clanProfile('c-orb'), { ...listed[0], members: [
        { playerId: 'ada', username: 'Ada', role: 'LEADER', dominion: 14_200 }, { playerId: 'mira', username: 'Mira', role: 'MEMBER', dominion: 9_800 },
        { playerId: 'tarn', username: 'Tarn', role: 'MEMBER', dominion: 2_100 }, { playerId: 'orin', username: 'Orin', role: 'MEMBER', dominion: 0 },
      ] });
      return null;
    }
    const person = (playerId: string, username: string, slot: number, active: number, role: 'LEADER' | 'MEMBER' = 'MEMBER') => ({
      playerId, username, role, slot, joinedAt: ago(9000), matureAt: ago(8000), mature: true, aidEnabled: true,
      lastActiveAt: ago(active), activeRecently: active < 30,
    });
    const clan = { id: 'c-nova', name: 'Nova Collective', tag: 'NOVA' };
    client.setQueryData(keys.clanHome, {
      state: 'MEMBER',
      clan: { ...clan, description: 'We send together, we come home together.', recruiting: true, score: 1_240,
        role: 'LEADER', matureAt: ago(8000), mature: true, aidEnabled: true },
      members: [
        person('me', 'Vantage', 0, 0, 'LEADER'), person('mira', 'Mira', 1, 4), person('orin', 'Orin', 2, 12), person('tarn', 'Tarn', 3, 180),
      ],
      requests: [],
    });
    client.setQueryData(keys.clanDepot, {
      resources: { alloy: 12_400, crystal: 3_100, deuterium: 860 },
      purseRemaining: { alloy: 3_100, crystal: 800, deuterium: 200 },
    });
    client.setQueryData(keys.clanLeaderboard, {
      clans: [
        { id: 'c-orb', name: 'Orbital Guild', tag: 'ORB', rank: 1, self: false, score: 2_900, memberCount: 5, level: null, recruiting: false, leaderName: 'Ada', description: '', members: [] },
        { id: 'c-nova', name: 'Nova Collective', tag: 'NOVA', rank: 2, self: true, score: 1_240, memberCount: 4, level: null, recruiting: true, leaderName: 'Vantage', description: '', members: [] },
      ],
    });
    client.setQueryData(keys.clanStrength, {
      clan,
      totals: { clanDominion: 1_240, memberDominion: 41_500, ships: 252, fleetValue: 128_000, groundDefences: 46, worlds: 7, activeFlights: 3 },
      composition: [{ hull: 'DART', count: 142 }, { hull: 'PIKE', count: 60 }, { hull: 'RAMPART', count: 38 }, { hull: 'COURIER', count: 12 }],
      members: [
        { playerId: 'me', username: 'Vantage', role: 'LEADER', dominion: 14_200, ships: 90, worlds: 2 },
        { playerId: 'mira', username: 'Mira', role: 'MEMBER', dominion: 11_800, ships: 70, worlds: 2 },
        { playerId: 'orin', username: 'Orin', role: 'MEMBER', dominion: 9_100, ships: 52, worlds: 2 },
        { playerId: 'tarn', username: 'Tarn', role: 'MEMBER', dominion: 6_400, ships: 40, worlds: 1 },
      ],
    });
    client.setQueryData(keys.leaderboard, { ladder: [], you: null });
    client.setQueryData(keys.clanEvents, { pages: [{ events: [], nextBefore: null }], pageParams: [null] });
    client.setQueryData(keys.clanAid, { transfers: [] });
    // Two worlds of the commander's own, so the wave page has a world to send from and a choice.
    client.setQueryData(keys.planets, {
      playerId: 'me', seasonId: 's-gallery', capitalPlanetId: launchWorld.planet.id,
      planets: [launchWorld, planetView({ fleet: { DART: 12, PIKE: 4 } }, { id: 'p-hollow', name: 'Hollow', alloy: 3_400, crystal: 1_200, deuterium: 600 })],
    });
    // The war room (E9): an operation assembling on a rival, three waves in, one staged.
    const wave = (id: string, playerId: string, username: string, status: 'OUTBOUND' | 'STAGED', hulls: Record<string, number>, minutes: number, mine = false) => ({
      id, playerId, username, originPlanetId: `o-${id}`, originPlanetName: `${username}'s world`, sourceKind: 'PHYSICAL',
      status, fleet: hulls, bulk: Object.values(hulls).reduce((a, b) => a + b, 0), fuelPaid: 40,
      sentAt: ago(minutes).toISOString(), arrivesAt: status === 'OUTBOUND' ? new Date(NOW + 40 * MIN).toISOString() : null,
      mine, canRecall: mine,
    });
    client.setQueryData(keys.clanWar, clanWarSchema.parse({
      available: true, level: 3, maxLevel: false,
      treasury: { alloy: 18_000, crystal: 6_000, deuterium: 900 },
      nextCost: { alloy: 30_000, crystal: 10_000, deuterium: 1_500 },
      room: { alloy: 40_000, crystal: 12_000, deuterium: 2_000 }, canUpgrade: false,
      hangar: { used: 184, reserved: 12, total: 360 },
      serverNow: new Date(NOW).toISOString(),
      operation: {
        id: 'op', status: 'ASSEMBLING', closeReason: null, leaderPlayerId: 'me',
        target: { playerId: 'vex', username: 'VEX', planetId: 'p-kestrel', planetName: 'Kestrel', position: { x: 40, y: 0, z: 30 } },
        staging: { planetId: 'p-mira', name: 'Mira', position: { x: 0, y: 0, z: 0 } },
        createdAt: ago(60).toISOString(), expiresAt: new Date(NOW + 23 * 60 * MIN + 48 * MIN).toISOString(),
        startedAt: null, resolvedAt: null, completedAt: null,
        contributions: [
          wave('w1', 'mira', 'Mira', 'STAGED', { RAMPART: 38 }, 50),
          wave('w2', 'orin', 'Orin', 'OUTBOUND', { DART: 22 }, 10),
          wave('w3', 'me', 'Vantage', 'OUTBOUND', { DART: 30, PIKE: 8 }, 5, true),
        ],
        pool: { combatHulls: 98, waves: 3, participants: 3 },
      },
    }));
    client.setQueryData(keys.galaxy, { you: { planetId: 'p-1', playerId: 'me' }, planets: [], sensors: [],
      // G7-a: where each clanmate can be sent aid, so the route's third picker names a world.
      clanPresence: { clan, members: [
        { playerId: 'mira', username: 'Mira', worlds: [{ planetId: 'p-mira', name: 'Lantern', position: { x: 900, y: 0, z: 300 } }, { planetId: 'p-mira-2', name: 'Halcyon', position: { x: 1400, y: 0, z: -200 } }] },
        { playerId: 'orin', username: 'Orin', worlds: [{ planetId: 'p-orin', name: 'Brask', position: { x: -700, y: 0, z: 500 } }] },
      ] } });
    return null;
  });
  // G7-a: a server that prices any aid flight, so the quote can be photographed after "Check flight".
  const [api] = useState(() => new Api({ fetch: () => Promise.resolve(new Response(JSON.stringify({
    clanId: 'c-nova', canLand: true, withinAllowance: true, bay: { used: 1, total: 3, available: true }, cargoCapacity: 4_000,
    value: { alloy: 600, crystal: 0, deuterium: 0 }, remaining: { alloy: 9_000, crystal: 4_000, deuterium: 900 },
    nextReleaseAt: new Date(NOW + 140 * MIN).toISOString(), arriveAt: new Date(NOW + 22 * MIN).toISOString(),
    possibleReturnAt: new Date(NOW + 44 * MIN).toISOString(), canFinishBeforeSeasonEnd: true, travelMinutes: 22,
  }), { status: 200, headers: { 'content-type': 'application/json' } })) }));
  const screen = (
    <Sheet title="Klan" headerArt={ATMOSPHERE.clan} kit={{ art: artIconSrc('menu-clan'), tone: 'self' }} eyebrow="Sezonluk klanlar" onClose={noop} detents={['full']} bleed>
      <WorldProvider>
        <ClanScreen initialTab={tab} onOpenClanChat={noop} {...(arena ? { arena: { credential: () => Promise.resolve('dev'), onEnter: noop } } : {})} />
      </WorldProvider>
    </Sheet>
  );
  // G7-h: the treasury's gift page, opened over the war room.
  const war = client.getQueryData<ClanWar>(keys.clanWar);
  const worlds = client.getQueryData<{ planets: PlanetView[] }>(keys.planets)?.planets ?? [];
  if (donate && war) return <>{screen}<ClanDonateSheet war={war} worlds={worlds} onClose={noop} /></>;
  return quote ? <ApiProvider api={api}>{screen}</ApiProvider> : screen;
}

/** The commander surface and live ladder, staged together so their v2 density can be inspected. */
const ARCHIVE_ID = '11111111-1111-4111-8111-111111111111';

type GalleryMenu = 'menu' | 'menu-settings' | 'menu-academy' | 'menu-community' | 'menu-ended';

type GalleryArchive = 'leaderboard-archive' | 'leaderboard-archive-profile' | 'leaderboard-archive-career';

/** G9-a: Honor's terms for a score, as the server quotes them. */
const galleryHonor = (score: number) => ({ version: 1 as const, score, thresholds: HONOR_BENEFIT_THRESHOLDS_V1, ...honorBenefits(score, HONOR_BENEFIT_THRESHOLDS_V1) });

function GalleryCommander({ page }: { page: GalleryMenu | 'leaderboard' | 'leaderboard-honor' | GalleryArchive }) {
  const [client] = useState(() => {
    const next = new QueryClient();
    next.setQueryData(keys.rewards, { chains: [], claimable: 2 });
    next.setQueryData(keys.announcements, { announcements: [] });
    next.setQueryData(keys.leaderboard, {
      ladder: Array.from({ length: 8 }, (_, index) => ({
        rank: index + 1, playerId: `gallery-${index}`, username: index === 0 ? 'Samet' : `Commander ${index + 1}`,
        country: index % 2 === 0 ? 'TR' : 'DE', planetId: `gallery-planet-${index}`, planetName: `World ${index + 1}`,
        skinId: index === 0 ? 'planet-ice' : index === 1 ? 'planet-lava' : null,
        score: 420 - index * 37, clan: index === 1 ? { id: 'c1', name: 'Nova', tag: 'NOVA' } : null,
      })),
      you: { rank: 1, playerId: 'gallery-0', username: 'Samet', country: 'TR', planetId: 'gallery-planet-0', planetName: 'World 1', skinId: 'planet-ice', score: 420, clan: null, isBot: false },
    });
    if (page === 'leaderboard-honor') {
      // The live Honor race (C19): the reader 12th, three rivals close, a prize below full, a season ten days from its end.
      const honorRow = (index: number) => ({
        rank: index + 1, playerId: `gallery-${String(index)}`, username: index === 11 ? 'Samet' : `Commander ${String(index + 1)}`,
        country: index % 2 === 0 ? 'TR' : 'DE', planetId: `gallery-planet-${String(index)}`, planetName: `World ${String(index + 1)}`,
        skinId: index === 11 ? 'planet-ice' : null, score: 98_400_000 - index * 6_300_000, honor: 98_400_000 - index * 6_300_000,
        dominion: 2_400 - index * 150, clan: index === 1 || index === 11 ? { id: 'c1', name: 'Nova', tag: 'NOVA' } : null,
      });
      const ladder = Array.from({ length: 16 }, (_, index) => honorRow(index));
      next.setQueryData(keys.leaderboard, {
        ranking: 'HONOR', honorEnabled: true, honorSoloCredit: false, honorStartsAt: null, ladder, you: { ...ladder[11], isBot: false },
        honorBenefits: galleryHonor(29_100_000),
        honorReward: { rank: 12, honor: 29_100_000, nominal: { alloy: 1_750, crystal: 1_250, deuterium: 250 },
          reward: { alloy: 820, crystal: 590, deuterium: 118 }, fullThreshold: 61_250_000 },
      });
      next.setQueryData(keys.season, {
        seasonId: ARCHIVE_ID, shard: 'EU-1', shardName: 'Vantage', seed: 11, status: 'live',
        startsAt: new Date(NOW - 4 * 24 * 60 * MIN), endsAt: new Date(NOW + 10 * 24 * 60 * MIN), playerCap: 1_000, players: 188,
        rivals: [], shieldUntil: null, shieldKind: null,
      });
    }
    if (page.startsWith('leaderboard-archive')) {
      next.setQueryData(keys.season, {
        seasonId: ARCHIVE_ID,
        shard: 'EU-1',
        shardName: 'Vantage',
        seed: 11,
        status: 'frozen',
        startsAt: new Date(NOW - 14 * 24 * 60 * MIN),
        endsAt: new Date(NOW - 24 * 60 * MIN),
        playerCap: 1_000,
        players: 188,
        rivals: [],
        shieldUntil: null,
        shieldKind: null,
      });
      next.setQueryData(keys.seasonArchive, {
        pages: [{
          cycles: [{
            ordinal: 11,
            startsAt: new Date(NOW - 14 * 24 * 60 * MIN),
            endsAt: new Date(NOW - 24 * 60 * MIN),
            status: 'frozen',
            galaxies: [{ seasonId: ARCHIVE_ID, shard: 'EU-1', shardName: 'Vantage', status: 'frozen' }],
          }],
          nextCursor: null,
        }],
        pageParams: [undefined],
      });
      next.setQueryData(keys.archivedLeaderboard(ARCHIVE_ID), {
        season: {
          seasonId: ARCHIVE_ID,
          ordinal: 11,
          shard: 'EU-1',
          shardName: 'Vantage',
          status: 'frozen',
          startsAt: new Date(NOW - 14 * 24 * 60 * MIN),
          endsAt: new Date(NOW - 24 * 60 * MIN),
          closedAt: new Date(NOW - 24 * 60 * MIN),
          endReason: 'SCHEDULED_END',
        },
        // The galaxy's own record (C20): who won it, the clan podium and the fights it is remembered by.
        record: {
          version: 1,
          champion: { commanderName: 'Samet', dominion: 420 },
          clanPodium: [{ rank: 1, name: 'Nova Pact', tag: 'NOVA', dominion: 1_900 }, { rank: 2, name: 'Iron Choir', tag: 'IRON', dominion: 1_240 }],
          biggestBattle: { attackerName: 'Commander 2', defenderName: 'Samet', planetName: 'Kestrel', totalLossValue: 48_200, occurredAt: new Date(NOW - 3 * 24 * 60 * MIN) },
          sharpestDominionSwing: { attackerName: 'Commander 3', defenderName: 'Commander 5', amount: 186, occurredAt: new Date(NOW - 5 * 24 * 60 * MIN) },
          mostContestedWorld: { planetName: 'Tharsis', events: 14 },
        },
        ladder: Array.from({ length: 8 }, (_, index) => ({
          resultId: `22222222-2222-4222-8222-${String(index + 1).padStart(12, '0')}`,
          rank: index + 1,
          commanderName: index === 0 ? 'Samet' : `Commander ${index + 1}`,
          country: index % 2 === 0 ? 'TR' : 'DE',
          dominion: 420 - index * 37,
          title: index === 0 ? 'The Cartographer' : 'Frontier Hand',
          self: index === 0,
          reward: null,
        })),
      });
      // The first commander's season record (C21): opened from the ladder by the audit's press step.
      const seasonStats = {
        version: 1 as const,
        competition: {
          battles: 31, attacks: 22, defences: 9, damageDealt: 184_000, damageTaken: 61_000,
          playerLoot: { alloy: 42_000, crystal: 17_500, deuterium: 3_100 }, shipsBuilt: 96, shipsLost: 28,
          shipsBuiltByHull: { DART: 48, PIKE: 30, PROSPECTOR: 18 }, shipsLostByHull: { DART: 21, PIKE: 7 },
        },
        economy: { produced: { alloy: 1_250_000, crystal: 610_000, deuterium: 92_000 }, productiveSeconds: 410_000 },
        exploration: {
          asteroidRuns: 14, asteroidMined: { alloy: 88_000, crystal: 31_000, deuterium: 6_200 },
          convoyAttempts: 6, convoySuccesses: 5, convoyDelivered: { alloy: 12_000, crystal: 4_800, deuterium: 900 },
        },
      };
      const firstId = '22222222-2222-4222-8222-000000000001';
      const seasonOf = (ordinal: number, rank: number, resultId: string) => ({
        resultId, seasonId: ARCHIVE_ID, ordinal, shard: 'EU-1', shardName: 'Vantage', status: 'frozen',
        startsAt: new Date(NOW - 14 * 24 * 60 * MIN), endsAt: new Date(NOW - 24 * 60 * MIN),
        commanderName: 'Samet', rank, dominion: 420 - rank * 20, title: rank === 1 ? 'The Cartographer' : 'Frontier Hand', statsAvailable: true,
      });
      next.setQueryData(keys.seasonCommanderProfile(firstId), {
        selected: {
          ...seasonOf(11, 1, firstId), closedAt: new Date(NOW - 24 * 60 * MIN), endReason: 'SCHEDULED_END',
          country: 'TR', planetName: 'Kestrel', commanders: 188, honorScore: null, honorRank: null, dominion: 420,
          recap: {
            commanderName: 'Samet', planetName: 'Kestrel', battles: 31, attacks: 22, defences: 9,
            rival: { commanderName: 'Commander 2', battles: 7 }, biggestRaid: { value: 18_400, opponentName: 'Commander 4' }, clan: null,
          },
          stats: seasonStats,
          averages: {
            cohortSize: 188,
            competition: {
              battles: 12, attacks: 7, defences: 5, damageDealt: 61_000, damageTaken: 58_000,
              playerLoot: { alloy: 14_000, crystal: 6_000, deuterium: 900 }, shipsBuilt: 40, shipsLost: 19,
            },
            economy: { produced: { alloy: 720_000, crystal: 300_000, deuterium: 40_000 }, productiveSeconds: 300_000 },
            exploration: {
              asteroidRuns: 6, asteroidMined: { alloy: 30_000, crystal: 11_000, deuterium: 2_000 },
              convoyAttempts: 3, convoySuccesses: 2, convoyDelivered: { alloy: 5_000, crystal: 2_000, deuterium: 300 },
            },
          },
          reward: null,
        },
        career: {
          completedSeasons: 3, bestRank: 1, championships: 1, podiums: 2, topTen: 3,
          competitionTotals: { seasonsCovered: 3, battles: 64, attacks: 41, defences: 23, damageDealt: 352_000, damageTaken: 140_000 },
          totals: { seasonsCovered: 2, partialSeasons: 1, stats: seasonStats },
          seasons: [seasonOf(11, 1, firstId), seasonOf(10, 3, '22222222-2222-4222-8222-000000000010'), seasonOf(9, 8, '22222222-2222-4222-8222-000000000009')],
        },
      });
    }
    if (page === 'leaderboard' && new URLSearchParams(window.location.search).get('game') === 'v2') {
      next.setQueryData(keys.leaderboard, {
        ranking: 'TROPHIES', honorEnabled: false, honorSoloCredit: false, honorStartsAt: null, honorReward: null, honorBenefits: null,
        you: { playerId: 'me', rank: 2, score: 1_850 },
        ladder: [
          { rank: 1, playerId: 'p1', username: 'ZenithLord', planetId: 'pl1', km: 8, score: 3_120, country: 'TR', clan: { tag: 'STR', name: 'Starborn', tier: 4 } },
          { rank: 2, playerId: 'me', username: 'KestrelSable', planetId: 'pl2', km: 7, score: 1_850, country: 'TR', clan: { tag: 'AST', name: 'Astera', tier: 3 } },
          { rank: 3, playerId: 'p3', username: 'NovaVanguard', planetId: 'pl3', km: 6, score: 1_120, country: 'DE', clan: null },
          { rank: 4, playerId: 'p4', username: 'RaiderOne', planetId: 'pl4', km: 5, score: 620, country: 'US', clan: null },
          { rank: 5, playerId: 'p5', username: 'ScoutZero', planetId: 'pl5', km: 4, score: 210, country: 'FR', clan: null },
          { rank: 6, playerId: 'p6', username: 'Cadet', planetId: 'pl6', km: 2, score: 80, country: 'JP', clan: null },
        ],
      });
      next.setQueryData(keys.v2TrophyRoad, galleryTrophyRoad());
      next.setQueryData(keys.v2Challenge, { open: false, champions: [] });
    }
    return next;
  });
  const [api] = useState(() => new Api());
  const v2Board = page === 'leaderboard' && new URLSearchParams(window.location.search).get('game') === 'v2';
  const menuPage = page === 'menu-settings' ? 'settings' : page === 'menu-academy' ? 'academy' : page === 'menu-community' ? 'community' : 'home';
  return (
    <QueryClientProvider client={client}>
      <ApiProvider api={api}>
        <BaseGameContext.Provider value={v2Board ? GALLERY_BASE_GAME : null}>
        {page.startsWith('menu') ? (
          // Headed as the game heads it (G1-f): the commander's eyebrow, the page's name, a way back from a page.
          <Sheet kit={{ tone: 'self' }} eyebrow={i18n.t('galaxy.panelCommanderEyebrow')} title={i18n.t(menuPage === 'home' ? 'menu.navigation.title' : `menu.navigation.${menuPage}`)}
            {...(menuPage === 'home' ? {} : { onBack: noop })} onClose={noop} detents={['full']} bleed>
            <div className="flex flex-col gap-4 p-3">
              <MenuPanel
                commander="Kestrel Sable" galaxy="Vantage" shard="EU-1" endsAt={new Date(NOW + 11 * 60 * MIN)} country="TR"
                ended={page === 'menu-ended'} hasSeasonResult={page === 'menu-ended'}
                page={menuPage}
                onPageChange={noop} onOpen={noop} onSignOut={noop} onReplayAcademy={noop}
              />
            </div>
          </Sheet>
        ) : page === 'leaderboard' || page === 'leaderboard-honor' ? (
          <Sheet title={i18n.t(v2Board ? 'leaderboard.trophyTitle' : 'leaderboard.title')} headerArt={ATMOSPHERE.season} kit={{ art: v2Board ? V2_ART.trophy : artIconSrc('menu-ranking'), tone: 'self' }} eyebrow={i18n.t('leaderboard.eyebrow')} onClose={noop} detents={['full']} bleed>
            <LeaderboardScreen onFocusPlanet={noop} onOpenTrophyRoad={noop} />
          </Sheet>
        ) : (
          <Sheet title={i18n.t('leaderboard.title')} headerArt={ATMOSPHERE.season} kit={{ art: artIconSrc('menu-ranking'), tone: 'self' }} eyebrow={i18n.t('leaderboard.eyebrow')} onClose={noop} detents={['full']} bleed>
            <SeasonArchiveScreen onFocusPlanet={noop} initialSeasonId={ARCHIVE_ID} />
          </Sheet>
        )}
        </BaseGameContext.Provider>
      </ApiProvider>
    </QueryClientProvider>
  );
}

/**
 * G4-k: THE UNKNOWN SIGNAL — open from a capital with two colonies, with no Courier at home,
 * and three outcomes come home: an ambush, a cosmetic, a derelict warship.
 */
function GallerySignal({ state }: { state: 'open' | 'noship' | 'pirates' | 'skin' | 'derelict' }) {
  const outcome = state === 'pirates' ? { kind: 'PIRATES' as const }
    : state === 'skin' ? { kind: 'SKIN' as const, cosmeticId: 'planet-lava' as const }
    : state === 'derelict' ? { kind: 'DERELICT' as const, hull: 'PIKE' as const, damageBp: 3000 } : null;
  const signal: UnknownSignalView = {
    id: '00000000-0000-4000-8000-000000000001', at: { x: 2000, y: 0, z: 0 }, status: outcome ? 'returning' : 'open',
    appearedAt: new Date(NOW - 12 * MIN), expiresAt: new Date(NOW + 48 * MIN), originPlanetId: null, origin: null,
    fleet: null, damage: null, departAt: null, arriveAt: null, returnDepartAt: null, returnAt: null,
    recalledAt: null, outcome, deliveredAt: null, pirateFree: false,
  };
  const fleet = state === 'noship' ? { DART: 2 } : { DART: 3, PIKE: 1, COURIER: 2 };
  const planet = { ...launchWorld, fleet };
  return (
    <UnknownSignalSheet signal={signal} planet={planet} radar={{ level: 2, range: 3200 }} tier={1} now={NOW}
      origins={state === 'open' ? [{ id: planet.planet.id, name: planet.planet.name }, { id: 'c-2', name: 'Vesta' }, { id: 'c-3', name: 'Hollow' }] : undefined}
      onOrigin={noop} onClose={noop} onSend={noop} onBuild={noop} onSkins={noop} />
  );
}

/**
 * G4-j: THE TWO STRIKES ON THE FOCUS RAIL, OPENED — a probed colony, a Death Star ready on the
 * pad and two radiation bombs in stock, so the camera sees both folds' heads and bodies.
 */
/** `bare`: no weapon on the pad — both folds closed, each saying 0 ready (owner, 2026-11-16). */
function GalleryStrikes({ bare = false }: { bare?: boolean }) {
  const client = useQueryClient();
  useState(() => {
    client.setQueryData(['galaxy'], { you: { planetId: 'p-1', playerId: 'me' }, planets: [], sensors: [], radiation: [] });
    client.setQueryData(['reports'], { reports: [], rivals: [] });
    return null;
  });
  useEffect(() => {
    if (bare) return;
    document.querySelectorAll('details.gk-strike').forEach((fold) => { if (fold instanceof HTMLDetailsElement) fold.open = true; });
  }, [bare]);
  const colony: GalaxyPlanet = { ...rival, kind: 'COLONY' };
  const read = { ...launchIntel.probeReports[0]!, targetPlanetId: colony.id, loyalty: 38, interceptors: 2 };
  const armed: PlanetView = {
    ...launchWorld,
    deathStars: bare ? [] : [{ id: 'ds-1', status: 'READY', readyAt: null, remainingSeconds: 0 }],
    radiationBombsAvailable: true,
    radiationBombs: bare ? [] : [
      { id: 'rb-1', level: 1, status: 'READY', readyAt: null, remainingSeconds: 0 },
      { id: 'rb-3', level: 3, status: 'READY', readyAt: null, remainingSeconds: 0 },
    ],
  };
  return (
    <PlanetFocus target={colony} planet={armed} intel={{ ...launchIntel, probeReports: [read] }} reports={[]} now={NOW}
      onClose={noop} onAttack={noop} onDeathStar={noop} onInstallTelescope={noop} onLaunched={noop} open onToggle={noop} />
  );
}

/**
 * RADYASYON ON THE SURFACES THAT QUOTE IT (plan F10): a cloud seeded into the galaxy the
 * sheets read, so the launch line, its lethal form, the transfer line and the focus
 * sheet's line can be photographed. The sheets say nothing until a ship is picked, so
 * the three sheet views need a press of "More Dart" before the shot; `focus-radiation`
 * is in the camera's list. The 3D haze lives on the disc, not here.
 */
function GalleryRadiation({ surface }: { surface: 'launch' | 'launch-lethal' | 'transfer' | 'focus' }) {
  const client = useQueryClient();
  useState(() => {
    const cloud = surface === 'focus'
      ? { center: rival.position, radius: 60, intensityPctPerMinute: 1.5 }
      : { center: { x: 60, y: 0, z: 40 }, radius: 5_000, intensityPctPerMinute: surface === 'launch-lethal' ? 300 : 20 };
    client.setQueryData(['galaxy'], {
      you: { planetId: 'p-1', playerId: 'me' }, planets: [], sensors: [],
      radiation: [{ id: 'storm', mode: 'EMIT', activeFrom: new Date(0), activeUntil: null, ...cloud }],
    });
    client.setQueryData(['reports'], { reports: [], rivals: [] });
    return null;
  });
  if (surface === 'transfer') {
    return (
      <TransferSheet target={{ id: 'p-9', name: 'Hollow', position: { x: 600, y: 0, z: 200 } }}
        planet={launchWorld} onClose={noop} onLaunched={noop} />
    );
  }
  if (surface === 'focus') {
    return (
      <PlanetFocus target={rival} planet={launchWorld} intel={launchIntel} reports={[]} now={NOW}
        onClose={noop} onAttack={noop} onInstallTelescope={noop} onLaunched={noop} open onToggle={noop} />
    );
  }
  return (
    <LaunchSheet planet={launchWorld} intel={launchIntel} target={{ kind: 'world', world: rival }}
      onClose={noop} onLaunched={noop} />
  );
}

function GalleryCountryPicker() {
  return <CountryPicker value="TR" onSelect={noop} onClose={noop} />;
}

/**
 * THE DEVELOPMENT BAND ON THE FOCUS RAIL (D168, owner report 2026-10-01): a rival
 * commander's tier 6 world against a tier 4 caller holding a ready Death Star. The
 * attack and the strike are both held "too developed", and the dossier's development
 * row sets the caller's own tier beside the world's — its note, one tap deeper, is
 * the rule and the range.
 */
/** A selected monument under bomb radiation: the closed rail must stay short enough to frame it. */
function GalleryMonumentFocus() {
  const client = useQueryClient();
  useState(() => {
    client.setQueryData(['galaxy'], { you: { planetId: 'p-1', playerId: 'me' }, planets: [], sensors: [], radiation: [],
      hpRadiation: [{ id: 'bomb', mode: 'EMIT', center: { x: 0, y: 7000, z: 0 }, radius: 1500, intensityHpPerMinute: 12.5,
        activeFrom: new Date(0), activeUntil: null, target: { kind: 'MONUMENT', id: 'monument-2' } }] });
    return null;
  });
  return <MonumentFocus monument={{ id: 'monument-2', ordinal: 2, difficulty: 'HARD', position: { x: 0, y: 7000, z: 0 },
    controller: { kind: 'NEUTRAL' }, capacity: 7270, used: 0, productionPerMinute: 8, radiationHpPerMinute: 12.5,
    emptySince: null, respawnAt: null }} onInspect={noop} onClose={noop} />;
}

/** The convoy and the merchant every gallery view of them shares: one crossing, one window. */
const GALLERY_CONVOY: IntergalacticConvoyEvent = {
  id: '2f0a2e0e-6e64-4b1e-9c0e-3b3a5f6f4d11', kind: 'INTERGALACTIC_CONVOY',
  // The live route: across the whole galaxy in the event's own window (d6b7f46d).
  startsAt: new Date(NOW - 10 * MIN), endsAt: new Date(NOW + (INTERGALACTIC_CONVOY.durationMinutes - 10) * MIN),
  appearsAtMinute: 1140, expiresAtMinute: 1140 + INTERGALACTIC_CONVOY.durationMinutes,
  route: { from: { x: -GALAXY.radius, y: 0, z: 0 }, to: { x: GALAXY.radius, y: 0, z: 0 },
    velocity: { x: 2 * GALAXY.radius / INTERGALACTIC_CONVOY.durationMinutes, y: 0, z: 0 }, speed: 2 * GALAXY.radius / INTERGALACTIC_CONVOY.durationMinutes },
  visual: { formationVersion: 1 },
  rewardPolicy: { resourceCapHours: 4, fullRewardForceRatio: 1, shipDropFullFirepower: 5780, shipDropChanceAtFullQuality: 0.15, maxAwardedShips: 3 },
};
const GALLERY_MERCHANT: TradeShipEvent = {
  id: '2f0a2e0e-6e64-4b1e-9c0e-3b3a5f6f4d11', kind: 'TRADE_SHIP',
  startsAt: new Date(NOW - 30 * MIN), endsAt: new Date(NOW + 150 * MIN),
  rate: TRADE.rate, appearsAtMinute: 570, expiresAtMinute: 750,
  orbit: { radius: 1_100, period: (2 * Math.PI * 1_100) / TRADE.speed, phase: 0.7, inclination: 0.4, ascendingNode: 1.9, speed: TRADE.speed },
};

/**
 * G4-h1: the two mining cards as a player meets them. The rock: an isotope-rich one, a craft already
 * out on it and one resting, the Derrick still to buy. The wreck: a haul whose crystal will not
 * fit, with something waiting to collect.
 */
function GalleryMining({ kind }: { kind: 'asteroid' | 'debris' }) {
  const rest = [{ runId: 'rest-1', craft: 1, readyAt: new Date(NOW + 7 * MIN) }];
  if (kind === 'asteroid') {
    return (
      <AsteroidFocus
        rock={{ id: 'rock-7', level: 3, ore: 40_000, oreRemaining: 31_500, crystalShare: 0.35, radius: 400, period: 30, phase: 0.2,
          inclination: 1, ascendingNode: 0.8, speed: 9.2, appearsAt: 0, expiresAt: 999, active: true, isotopeRich: true, deuteriumShare: 0.2 }}
        isotopeAccess craftAvailable={3} craftHold={300} derrick={false} derrickHold={780} minutesLeft={140} reachMinutes={12}
        atHome={() => ({ room: 12_000, lost: { alloy: 0, crystal: 0, deuterium: 0 } })}
        run={{ id: 'run-1', targetKind: 'asteroid', asteroidId: 'rock-7', debrisFieldId: null, status: 'outbound', craft: 1,
          departAt: new Date(NOW - 4 * MIN), arriveAt: new Date(NOW + 5 * MIN), homeAt: null, intercept: { x: 0, y: 0, z: 0 },
          minedAlloy: 0, minedCrystal: 0, minedDeuterium: 0 }}
        craftReadyAt={null} craftCooldowns={rest}
        onClose={noop} onSend={noop} busy={false} open onToggle={noop}
      />
    );
  }
  return (
    <DebrisFocus
      field={{ id: 'wreck-2', alloy: 9_000, crystal: 3_400, deuterium: 600, minutesLeft: 24 }}
      planetName="Grimhold" craftAvailable={2} craftHold={300} reachMinutes={9}
      atHome={() => ({ room: 420, lost: { alloy: 0, crystal: 63, deuterium: 0 } })} onCollect={noop}
      run={undefined} craftReadyAt={null} onSend={noop} onClose={noop} busy={false} open onToggle={noop}
    />
  );
}

/** G2-k: the queue sheet, and a cancel opened in its row as a player opens it. */
function GalleryQueue({ ask }: { ask: boolean }) {
  useEffect(() => {
    if (!ask) return undefined;
    const timer = window.setTimeout(() => {
      const first = document.querySelector('.gk-qrow__ask');
      if (first instanceof HTMLElement) first.click();
    }, 300);
    return () => { window.clearTimeout(timer); };
  }, [ask]);
  return <QueueSheet queues={{ CONSTRUCTION: construction, YARD: yard }} now={NOW} onCancel={noop} onClose={noop} />;
}

/** G4-a: the focus frame closed, over a rival's world and over one of mine; G4-c opens mine. */
function GalleryFocusClosed({ own, open = false }: { own: boolean; open?: boolean }) {
  const client = useQueryClient();
  useState(() => {
    client.setQueryData(['galaxy'], { you: { planetId: 'p-1', playerId: 'me' }, planets: [], sensors: [], radiation: [] });
    client.setQueryData(['reports'], { reports: [], rivals: [] });
    return null;
  });
  const target: GalaxyPlanet = own ? { ...rival, name: 'Haven', kind: 'COLONY', isOwned: true } : rival;
  return (
    <PlanetFocus target={target} planet={launchWorld} intel={launchIntel} reports={[]} now={NOW}
      onClose={noop} onAttack={noop} onTransfer={noop} onInstallTelescope={noop} onLaunched={noop} open={open} onToggle={noop} />
  );
}

/** G4-b3: a neutral world in its claim window, the route open on its third step. */
/** `focus-neutral-locked` (owner 2026-11-17): no claim yet and the colony slot shut behind the Core — the long requirement line. */
function GalleryFocusNeutral({ locked = false }: { locked?: boolean }) {
  const client = useQueryClient();
  useState(() => {
    client.setQueryData(['galaxy'], { you: { planetId: 'p-1', playerId: 'me' }, planets: [], sensors: [], radiation: [] });
    client.setQueryData(['reports'], { reports: [], rivals: [] });
    return null;
  });
  return (
    <PlanetFocus target={locked ? { ...claimWorld(true), neutral: { tier: 1, threat: 'UNGUARDED', reserve: 'RICH', nextReinforcementAt: null, claimUntil: null } }
      : claimWorld(true)} planet={{ ...launchWorld, colonies: locked ? { capitalCore: 3, colonies: 0, reservations: 0, capacity: 0 } : { capitalCore: 4, colonies: 0, reservations: 0, capacity: 1 } }}
      intel={launchIntel} reports={[]} now={NOW} onSettle={noop}
      onClose={noop} onAttack={noop} onInstallTelescope={noop} onLaunched={noop} open onToggle={noop} />
  );
}

function GalleryBand() {
  const client = useQueryClient();
  useState(() => {
    client.setQueryData(['galaxy'], { you: { planetId: 'p-1', playerId: 'me' }, planets: [], sensors: [], radiation: [] });
    client.setQueryData(['reports'], { reports: [], rivals: [] });
    return null;
  });
  const commander: GalaxyPlanet = {
    ...rival, kind: 'CAPITAL', coreTier: 6, coreLevel: 16,
    controller: { kind: 'PLAYER', playerId: 'sable', displayName: 'Sable' },
  };
  const armed: PlanetView = {
    ...launchWorld,
    deathStars: [{ id: 'ds-1', status: 'READY', readyAt: null, remainingSeconds: 0 }],
  };
  return (
    <PlanetFocus target={commander} planet={armed} intel={launchIntel} reports={[]} now={NOW}
      outOfBand ownPeakCore={12} onDeathStar={noop}
      onClose={noop} onAttack={noop} onInstallTelescope={noop} onLaunched={noop} open onToggle={noop} />
  );
}

/**
 * THE RAIDER'S FIRST HOUR ON THE COLONY ROUTE (owner, 2026-10-07): one live claim, seen by
 * the raider who opened it and by a rival who has to wait for a launch to land as it ends.
 */
const claimWorld = (mine: boolean): GalaxyPlanet => ({
  ...rival, kind: 'NEUTRAL', owner: '', name: 'Neutral T1-50', controller: { kind: 'NEUTRAL', tier: 1 },
  neutral: {
    tier: 1, threat: 'UNGUARDED', reserve: 'RICH', nextReinforcementAt: null,
    claimUntil: new Date(NOW + 72 * MIN), claimPriorityUntil: new Date(NOW + 42 * MIN),
  },
  ...(mine ? { claimPriorityMine: true } : {}),
});

function GalleryClaim({ mine }: { mine: boolean }) {
  const client = useQueryClient();
  useState(() => {
    client.setQueryData(['galaxy'], { you: { planetId: 'p-1', playerId: 'me' }, planets: [], sensors: [], radiation: [] });
    client.setQueryData(['reports'], { reports: [], rivals: [] });
    return null;
  });
  const settler: PlanetView = { ...launchWorld, colonies: { capitalCore: 9, colonies: 0, reservations: 0, capacity: 1 } };
  return (
    <PlanetFocus target={claimWorld(mine)} planet={settler} intel={launchIntel} reports={[]} now={NOW}
      onClose={noop} onAttack={noop} onSettle={noop} onInstallTelescope={noop} onLaunched={noop} open onToggle={noop} />
  );
}

const GALLERY_BASE_GAME: BaseGame = {
  raids: [], attack: noop, abort: noop, aborting: null, watch: noop, openBase: noop, toGalaxy: noop, showWorld: noop, onBase: false, openStore: noop, openShop: noop,
  handsOn: false, ordersFor: null, openOrders: noop, closeOrders: noop,
};

/** A server that opens the welcome boxes and keeps the look put on, for the moment a look is won. */
function welcomeApi(): Api {
  const api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
  const other = new URLSearchParams(window.location.search).get('worn') === 'other';
  let next = galleryWelcome().welcome?.box ?? 1;
  let bag: Awaited<ReturnType<Api['skins']>> = {
    ownedSkinIds: [], ownedCosmeticIds: [], equipment: other ? { RING: 'ring-aurora', ENGINE: 'engine-ion' } : {},
    planets: [{ id: 'home', name: 'Astera', skinId: null }],
  };
  const holds = (box: number) => {
    const reward = v2WelcomeBox(box);
    return { ...reward, gems: reward.gems ?? 0 };
  };
  api.openWelcome = () => {
    const box = next;
    const granted = holds(box);
    const last = box === WELCOME_WEEK.boxes;
    next = box + 1;
    if (granted.cosmeticId) bag = { ...bag, ownedCosmeticIds: [granted.cosmeticId], equipment: { [granted.cosmeticId.startsWith('ring') ? 'RING' : 'ENGINE']: granted.cosmeticId, ...bag.equipment } };
    return Promise.resolve({ granted, welcome: { opened: box, box: last ? null : next, readyAt: last ? null : new Date(Date.now() + WELCOME_WEEK.gapHours * 3_600_000), preview: last ? null : holds(next) } });
  };
  api.skins = () => Promise.resolve(bag);
  api.equipCosmetic = (category, cosmeticId) => {
    bag = { ...bag, equipment: { ...bag.equipment, [category]: cosmeticId ?? undefined } };
    return Promise.resolve({ category, cosmeticId });
  };
  return api;
}

/** A base two hours into its day, its refinery rising for another fifty minutes: what the ads' shelf reads. */
function galleryBase() {
  const now = Date.now();
  const doc = settleDoc(starterBase(now - 2 * 3_600_000), now);
  const buildings = [...doc.econ.buildings, { id: 'ref1', type: 'ALLOY_REFINERY', level: 1, upgradeEndsAt: now + 50 * 60_000 }, { id: 'ext1', type: 'CRYSTAL_EXTRACTOR', level: 3 }];
  return { km: 4, trophies: 120, shieldUntil: null, guardUntil: null, empUntil: null, planetId: 'p1', version: 1, serverNow: now, doc: { ...doc, econ: { ...doc.econ, buildings, resources: { ALLOY: 400, CRYSTAL: 300, DEUTERIUM: 0 } }, placed: { ...doc.placed, ref1: { x: 24, y: 16 }, ext1: { x: 24, y: 22 } } } };
}

function GalleryRewards({ state }: { state: string }) {
  const { t } = useTranslation();
  const v2 = new URLSearchParams(window.location.search).get('game') === 'v2';
  const device = useApi();
  const [api] = useState(() => Object.assign(welcomeApi(), { ads: device.ads }));
  const [client] = useState(() => {
    const next = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const chains = (v2 ? V2_REWARD_CHAINS : REWARD_CHAINS).map((chain) => {
      const progress = state === 'complete' ? 999 : state === 'none' ? 0 : chain.id === 'PROBE' ? 3 : chain.id === 'CORE' ? 4 : chain.id === 'SOCIAL' ? 0 : 1;
      return { ...chain, progress, tiers: chain.tiers.map((tier, index) => ({
        id: `${chain.id}:${String(tier.goal)}`, goal: tier.goal, alloy: tier.reward.alloy, crystal: tier.reward.crystal, deuterium: tier.reward.deuterium, gems: 'gems' in tier ? tier.gems : 0,
        state: state === 'complete' ? 'claimed' : state === 'ready' && chain.id === 'SOCIAL' ? 'claimable'
          : chain.id !== 'SOCIAL' && progress >= tier.goal ? index === 0 && chain.id === 'CORE' ? 'claimed' : 'claimable' : 'locked',
      })) };
    });
    next.setQueryData(keys.rewards, { chains: state === 'empty' ? [] : chains, claimable: chains.reduce((sum, chain) => sum + chain.tiers.filter((tier) => tier.state === 'claimable').length, 0) });
    next.setQueryData(keys.planet, planetView({}, { alloy: 5500, crystal: 2500 }));
    next.setQueryData(keys.welcome, galleryWelcome());
    next.setQueryData(keys.dailyQuests, galleryDailyQuests());
    if (v2) {
      next.setQueryData(keys.v2Base, galleryBase());
      next.setQueryData(keys.authCapabilities, { engineMode: 'v2', referrals: true });
      next.setQueryData(keys.referrals, { code: 'KH7PQ2XM', taken: 0, claimable: 0, canAccept: false, friends: [], invite: null });
      next.setQueryData(keys.v2TrophyRoad, galleryTrophyRoad());
      next.setQueryData(keys.v2VictoryChest, galleryVictoryChest());
    }
    return next;
  });
  // `?view=rewards-welcome&game=v2`: the board as the base opens it, in its own dialog.
  if (state === 'welcome') return <QueryClientProvider client={client}><ApiProvider api={api}><BaseGameContext.Provider value={GALLERY_BASE_GAME}>
    <Sheet kit={{ tone: 'self', art: V2_ART.gem }} eyebrow={t('base2.tutorial.welcomeEyebrow')} title={t('base2.tutorial.welcomeTitle')} detents={['fit']} placement="dialog" onClose={noop}><WelcomeWeek titled={false} /></Sheet>
  </BaseGameContext.Provider></ApiProvider></QueryClientProvider>;
  const room = (['today', 'trophy', 'boxes', 'goals', 'friends', 'watch'] as const).find((id) => id === new URLSearchParams(window.location.search).get('tab'));
  const panel = <QueryClientProvider client={client}><BaseGameContext.Provider value={v2 ? GALLERY_BASE_GAME : null}><div className="[--v2-top-h:3rem]"><Sheet detents={['full']} bleed kit={{ art: artIconSrc('gift') }} title={t('rewards.title')} eyebrow={t('rewards.eyebrow')} onClose={noop}>
    <AdWatchProvider><RewardsScreen commander="Samet_The_Long_Commander_Name" onGo={noop} {...(room ? { initialTab: room } : {})} /></AdWatchProvider>
  </Sheet></div></BaseGameContext.Provider></QueryClientProvider>;
  return v2 ? <ApiProvider api={api}>{panel}</ApiProvider> : panel;
}

/** `?view=hud-tools&ads=1`: the round keys of the base's corner, the ads' own among them (`&waiting=3` rewards ready). */
function GalleryHudTools() {
  const device = useApi();
  const [client] = useState(() => { const next = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } }); next.setQueryData(keys.v2Base, galleryBase()); return next; });
  return <QueryClientProvider client={client}><ApiProvider api={device}><BaseGameContext.Provider value={GALLERY_BASE_GAME}>
    <div className="relative h-dvh bg-v2-void"><div data-hud-tour="tools" className="absolute right-2 top-16"><HudTools label="tools">
      <ShopChip onOpen={noop} /><GiftChip waiting={Number(new URLSearchParams(window.location.search).get('waiting') ?? 0)} onOpen={noop} /><WatchChip onOpen={noop} /><SignalBell unseen={2} urgent={false} onOpen={noop} />
    </HudTools></div></div>
  </BaseGameContext.Provider></ApiProvider></QueryClientProvider>;
}

function galleryTrophyRoad() {
  const trophies = 1_720;
  const peakTrophies = 1_850;
  const claimed = new Set([50, 150, 300, 500, 750, 1_000, 1_400]);
  const rank = [...TROPHY_RANKS].reverse().find((r) => trophies >= r.minTrophies) ?? TROPHY_RANKS[0];
  const nextRank = TROPHY_RANKS.find((r) => r.minTrophies > trophies) ?? null;
  const stops = TROPHY_ROAD_STOPS.map((s) => ({
    trophies: s.trophies,
    rank: s.rank ?? null,
    alloy: s.alloy,
    crystal: s.crystal,
    deuterium: s.deuterium,
    gems: s.gems,
    capsules: s.capsules ?? null,
    cosmeticId: s.cosmeticId ?? null,
    state: claimed.has(s.trophies)
      ? ('claimed' as const)
      : peakTrophies >= s.trophies
        ? ('claimable' as const)
        : ('locked' as const),
  }));
  return { trophies, peakTrophies, rank, nextRank, claimable: stops.filter((s) => s.state === 'claimable').length, stops };
}

function galleryVictoryChest() {
  const at = new URLSearchParams(window.location.search).get('chest') ?? 'ready';
  const state = at === 'locked' ? ('locked' as const) : at === 'claimed' ? ('claimed' as const) : ('claimable' as const);
  return {
    day: '2027-01-02',
    stars: state === 'locked' ? 2 : VICTORY_CHEST.starsGoal,
    goal: VICTORY_CHEST.starsGoal,
    rank: 'STAR_ADMIRAL' as const,
    state,
    pity: state === 'claimed' ? 0 : 12,
    pityMax: VICTORY_CHEST.jackpotPity,
    preview: { alloy: 38_800, crystal: 38_800, deuterium: 60, gems: 12, adGems: 8 },
    odds: [...VICTORY_CHEST_ODDS],
    claimed: state === 'claimed' ? {
      guaranteed: { alloy: 38_800, crystal: 38_800, deuterium: 60, gems: 12 },
      surprise: { kind: 'JACKPOT' as const, alloy: 77_600, crystal: 77_600, deuterium: 120, gems: 24, capsules: null, commanderXp: null },
      total: { alloy: 116_400, crystal: 116_400, deuterium: 180, gems: 36 },
      adGems: 8,
    } : null,
    adClaimed: false,
    resetsAt: new Date(Date.now() + 6 * 3_600_000),
  };
}

/** `&daily=mixed|fresh|done`: the day's four quests — one ready, one taken, two to do; none done; all taken. With `&game=v2` the day's three jobs. */
function galleryDailyQuests() {
  const at = new URLSearchParams(window.location.search).get('daily');
  const v2 = new URLSearchParams(window.location.search).get('game') === 'v2';
  const row = (id: string, goal: number, progress: number, state: 'locked' | 'claimable' | 'claimed', alloy: number, crystal: number, deuterium = 0) => ({ id, goal, progress, state, alloy, crystal, deuterium, honor: v2 ? 0 : 250_000 });
  const jobs = (raid: 0 | 1, mine: 0 | 1 | 2, probe: 0 | 1, taken: boolean) => [
    row('RAID', 1, raid, raid === 0 ? 'locked' : 'claimed', 3_900, 3_900),
    row('MINE', 2, mine, mine < 2 ? 'locked' : 'claimed', 3_600, 3_600),
    row('PROBE', 1, probe, probe === 0 ? 'locked' : taken ? 'claimed' : 'claimable', 0, 0, 15)];
  const quests = v2 ? (at === 'fresh' ? jobs(0, 0, 0, false) : at === 'done' ? jobs(1, 2, 1, true) : jobs(1, 1, 1, false)) : at === 'fresh'
    ? [row('PROBES', 3, 0, 'locked', 480, 210), row('RIFT', 1, 0, 'locked', 770, 330), row('PIRATE', 1, 0, 'locked', 960, 410), row('ASTEROID', 1, 0, 'locked', 480, 210)]
    : at === 'done'
      ? [row('PROBES', 3, 3, 'claimed', 480, 210), row('RIFT', 1, 1, 'claimed', 770, 330), row('PIRATE', 1, 1, 'claimed', 960, 410), row('ASTEROID', 1, 1, 'claimed', 480, 210)]
      : [row('PROBES', 3, 2, 'locked', 480, 210), row('RIFT', 1, 1, 'claimable', 770, 330), row('PIRATE', 1, 0, 'locked', 960, 410), row('ASTEROID', 1, 1, 'claimed', 480, 210)];
  return { day: '2026-11-24', resetsAt: new Date(Date.now() + 5 * 3_600_000), quests, claimable: quests.filter((quest) => quest.state === 'claimable').length };
}

/**
 * `&welcome=first|ready|wait|last`: New Commander 7 Days on the reward panel and the landing's moment
 * (owner 2026-11-18): the first box on landing, the third ready, the third's wait, the big seventh.
 * `&game=v2` on the reward panel: the base game's boxes, with their gems, and a server that opens them
 * (`&worn=other`: another look is already on).
 */
function galleryWelcome(): { welcome: { opened: number; box: number | null; readyAt: Date | null; preview: WelcomeBoxReward | null } | null } {
  const query = new URLSearchParams(window.location.search);
  const at = query.get('welcome');
  const box = query.get('game') === 'v2' ? v2WelcomeBox : welcomeBox;
  const now = Date.now();
  // What the server serves: each box's fixed reward (owner 2026-11-23).
  if (at === 'first') return { welcome: { opened: 0, box: 1, readyAt: new Date(now - 1000), preview: box(1) } };
  if (at === 'ready') return { welcome: { opened: 2, box: 3, readyAt: new Date(now - 1000), preview: box(3) } };
  if (at === 'wait') return { welcome: { opened: 3, box: 4, readyAt: new Date(now + 14 * 3_600_000 + 20 * 60_000), preview: box(4) } };
  if (at === 'last') return { welcome: { opened: 6, box: 7, readyAt: new Date(now - 1000), preview: box(7) } };
  return { welcome: null };
}

/** The landing's reward moment with the first of the seven boxes (`?view=landing-rewards&welcome=first`). */
function GalleryLandingRewards({ tiers }: { tiers: boolean }) {
  const [client] = useState(() => {
    const next = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const chains = tiers ? [{ ...REWARD_CHAINS[0]!, progress: 3, tiers: REWARD_CHAINS[0]!.tiers.map((tier, index) => ({
      id: `T:${String(tier.goal)}`, goal: tier.goal, alloy: tier.reward.alloy, crystal: tier.reward.crystal, state: index < 3 ? 'claimable' : 'locked',
    })) }] : [];
    next.setQueryData(keys.rewards, { chains, claimable: tiers ? 3 : 0 });
    next.setQueryData(keys.welcome, galleryWelcome());
    return next;
  });
  return <QueryClientProvider client={client}><div className="relative h-dvh bg-v2-void"><LandingRewards onDone={noop} /></div></QueryClientProvider>;
}

/** `?escort=ready|repair`: the commander ship the raid sheet may take along (Y9); absent, none. */
function GalleryEscort() {
  const client = useQueryClient();
  useState(() => {
    const escort = new URLSearchParams(window.location.search).get('escort');
    if (escort !== 'ready' && escort !== 'repair') return null;
    client.setQueryData(keys.commanderShip, { capitalPlanetId: '00000000-0000-4000-8000-000000000001', rulesetVersion: 19,
      ship: { class: 'kilavuz', level: 6, status: escort, readyAt: escort === 'repair' ? new Date(Date.now() + 38 * MIN).toISOString() : null } });
    return null;
  });
  return null;
}

/** THE WORLDS PANEL (G2-j): a capital and two colonies, or a commander with one world. */
function GalleryWorlds({ one = false }: { one?: boolean }) {
  const capital = planetView({ fleet: { DART: 14, COURIER: 2 }, ground: { THORN: 6 }, flight: { used: 1, total: 3 } },
    { id: 'capital-1', name: 'Kestrel-12', alloy: 38_400, crystal: 12_100, deuterium: 2_060, alloyCap: 60_000, crystalCap: 30_000, deuteriumCap: 8_000, alloyPerHour: 2_200, crystalPerHour: 860, deuteriumPerHour: 40 });
  const haven = planetView({ fleet: { DART: 4 }, ground: {}, flight: { used: 0, total: 2 } },
    { id: 'colony-1', name: 'Haven', alloy: 3_300, crystal: 980, deuterium: 0, alloyCap: 20_000, crystalCap: 10_000, deuteriumCap: 4_000, alloyPerHour: 640, crystalPerHour: 210 });
  const orlo = planetView({ fleet: {}, ground: { THORN: 2 }, flight: { used: 2, total: 2 } },
    { id: 'colony-2', name: 'Orlo Prime', alloy: 18_000, crystal: 400, deuterium: 120, alloyCap: 18_000, crystalCap: 10_000, deuteriumCap: 4_000, alloyPerHour: 420, crystalPerHour: 160 });
  const worlds = one ? [capital] : [capital, haven, orlo];
  return <WorldsPanel worlds={worlds} activePlanetId="capital-1" capitalPlanetId="capital-1" onSelect={noop} onTransfer={noop} onClose={noop} />;
}

/**
 * RESEARCH (G2-i): the map with the card; `sheet` opens Ship Armor's Details, `locked` shows a
 * card whose door is a missing prerequisite, `paused` a lane stopped by a vacation.
 */
function GalleryResearch({ variant = 'map' }: { variant?: 'map' | 'sheet' | 'locked' | 'paused' | 'moon' }) {
  const client = useQueryClient();
  useState(() => {
    const fixture = planetView({ academyStep: null, buildings: { CORE: 15, SHIPYARD: 9, HANGAR: 6 } },
      { alloy: 90_000, crystal: 40_000, deuterium: 15_000 });
    const research = fixture.research.map((project) => ({
      ...project, discovered: true, available: true, availableAt: new Date('2026-01-01'), level: 1,
      maxLevel: RESEARCH_PROJECTS[project.id].maxLevel,
      completed: RESEARCH_PROJECTS[project.id].maxLevel === 1,
    }));
    const shut = variant === 'locked'
      ? research.map((project) => project.id === 'ISOTOPE_SPECTROMETRY'
        ? { ...project, level: 0, completed: false }
        : project.id === 'DENSE_FUEL_CELLS'
          ? { ...project, level: 0, completed: false, discovered: false, queueDiscovered: false, available: false, queueAvailable: false, prerequisiteMet: false, queuePrerequisiteMet: false }
          : project)
      // Ay S7: Lunar Capture still to buy, in a galaxy with moons.
      : variant === 'moon'
        ? research.map((project) => project.id === 'LUNAR_CAPTURE' ? { ...project, level: 0, completed: false } : project)
        : research;
    const paused = new Date(Date.now() - 40 * MIN);
    client.setQueryData(keys.planet, {
      ...fixture,
      research: shut,
      ...(variant === 'paused' ? { researchQueue: [{
        id: 'research-0', slot: 0, projectId: 'SHIP_ARMOR' as const, level: 2, cost: RESEARCH_PROJECTS.SHIP_ARMOR.costAt(2),
        startedAt: new Date(Date.now() - 80 * MIN), finishesAt: new Date(Date.now() + 70 * MIN), pausedAt: paused,
      }] } : {}),
    });
    return null;
  });
  useEffect(() => {
    if (variant !== 'sheet') return undefined;
    // the Details press, as a player makes it
    const timer = window.setTimeout(() => {
      const details = [...document.querySelectorAll('[data-constellation-card] button')].find((button) => button.textContent === 'Ayrıntılar');
      if (details instanceof HTMLElement) details.click();
    }, 300);
    return () => { window.clearTimeout(timer); };
  }, [variant]);
  const focus = variant === 'locked' ? 'DENSE_FUEL_CELLS' : variant === 'moon' ? 'LUNAR_CAPTURE' : variant === 'map' ? undefined : 'SHIP_ARMOR';
  return (
    <Sheet bleed title={i18n.t('research.title')} headerArt={ATMOSPHERE.research} kit={{ art: artIconSrc('nav-research'), tone: 'self' }} eyebrow={i18n.t('research.eyebrow')} onClose={noop} detents={['full']}>
      <BaseSwitch value="research" onChange={noop} arenaAvailable />
      <div className="gk-sheet__pad"><ResearchPanel {...(focus ? { focus } : {})} /></div>
    </Sheet>
  );
}

/** The question before the phone's own (owner 2026-12-24), over the base. A browser has no phone to ask: photograph it with `pushAvailable` and the permission patched. */
function GalleryPushAsk({ moment }: { moment: string }) {
  const [client] = useState(() => {
    const made = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    made.setQueryData(keys.welcome, { welcome: { opened: 1, box: 2, readyAt: new Date(Date.now() + 20 * 3_600_000 - 5_000), preview: null } });
    return made;
  });
  const [api] = useState(() => new Api());
  const asked = (['welcome', 'job', 'fleet', 'raided'] as const).find((id) => id === moment) ?? null;
  return <QueryClientProvider client={client}><ApiProvider api={api}><div className="h-dvh bg-v2-void"><PushAsk moment={asked} /></div></ApiProvider></QueryClientProvider>;
}

/** Bildirim Merkezi (owner 2026-10-30): built with a ledger, and not yet built. */
function GalleryNotificationCenter({ state, v2 = false }: { state: 'built' | 'new'; v2?: boolean }) {
  const client = useQueryClient();
  useState(() => {
    const prices = { T3: 20, T5: 30, T15: 60, RADAR: 100 };
    client.setQueryData(['planet'], planetView({}, { id: 'p-1', name: 'Thistle', alloy: 4_200, crystal: 900, deuterium: 640 }));
    client.setQueryData(keys.notificationCenter, {
      built: state === 'built', wallet: 95, timing: 'T5', muted: ['incoming_strategic'],
      buildCost: { alloy: 1510, crystal: 1133, deuterium: 0 }, deuteriumPerHour: 12.4,
      prices: { incoming_attack: prices, incoming_strategic: { T3: 30, T5: 45, T15: 90, RADAR: 150 }, probe_detected: 20 },
      unfunded: 1,
      recent: state !== 'built' ? [] : [
        { kind: 'incoming_attack', status: 'SENT', price: 30, sendAt: new Date(NOW - 40 * MIN), payload: { targetPlanetName: 'Thistle' } },
        { kind: 'probe_detected', status: 'UNFUNDED', price: 20, sendAt: new Date(NOW - 180 * MIN), payload: { targetPlanetName: 'Vela' } },
        { kind: 'incoming_attack', status: 'CANCELLED', price: null, sendAt: new Date(NOW - 600 * MIN), payload: { targetPlanetName: 'Thistle' } },
      ],
    });
    return null;
  });
  return <NotificationCenterSheet v2={v2} onClose={noop} />;
}

/**
 * The bell as a mid-game commander opens it: a clanmate's raid in the air, a fleet on the
 * way in, and the history under it, grouped (owner 2026-11-13: measure the real feed, not a
 * stand-in). `empty` is the first evening, before anything has happened.
 */
function GalleryBell({ empty = false }: { empty?: boolean }) {
  const [api] = useState(() => new Api());
  const [client] = useState(() => {
    const next = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const at = (minutes: number) => new Date(NOW - minutes * MIN);
    const news = (id: string, kind: string, minutes: number, payload: Record<string, unknown>, seen = true): NotificationView => ({ id, kind, payload, refId: null, seen, at: at(minutes) });
    const notifications: NotificationView[] = empty ? [] : [
      news('n-alarm', 'clan_alarm', 2, { arriveAt: new Date(NOW + 14 * MIN).toISOString(), etaMinutes: 14, targetPlanetName: 'Kuzgun', alarmId: '00000000-0000-4000-8000-0000000000a1', hostPlayerId: 'ayse', hostPlanetId: 'kuzgun', hostName: 'Ayşe' }, false),
      news('n-incoming', 'incoming_fleet', 4, { arriveAt: new Date(NOW + 9 * MIN).toISOString(), etaMinutes: 13, targetPlanetName: 'Thistle' }, false),
      news('n-raided', 'raided', 35, { grade: 'PARTIAL', lootAlloy: 900, lootCrystal: 240, unitsLost: 3, targetPlanetName: 'Thistle', originPlanetId: 'p-sable', originUsername: 'Sable', originPlanetName: 'Corvid' }, false),
      news('n-won', 'raid_result', 80, { grade: 'DECISIVE', lootAlloy: 3_100, lootCrystal: 1_000, unitsLost: 2, shipsHome: 28, targetPlanetName: 'Kestrel-12' }),
      news('n-probe-1', 'probe_report', 140, { targetPlanetId: 'p-kestrel', targetPlanetName: 'Kestrel-12' }),
      news('n-probe-2', 'probe_report', 150, { targetPlanetId: 'p-kestrel', targetPlanetName: 'Kestrel-12' }),
      news('n-home', 'fleet_returned', 190, { trip: 'raid', ships: 26, lootAlloy: 3_100, lootCrystal: 1_000 }),
      news('n-scan', 'scan_detected', 260, {}),
      news('n-unlock', 'unlock', 420, { unlock: 'RADAR' }),
    ];
    next.setQueryData(keys.notifications, { notifications });
    next.setQueryData(keys.planet, planetView({}, { id: 'p-1', name: 'Thistle', alloy: 4_200, crystal: 900, deuterium: 640, alloyCap: 40_000, crystalCap: 30_000, deuteriumCap: 20_000 }));
    return next;
  });
  return (
    <QueryClientProvider client={client}>
      <ApiProvider api={api}>
        <BellSheet
          tab="signals"
          onTab={noop}
          onClose={noop}
          unseen={empty ? 0 : 3}
          signals={<SignalsFeed justRead={new Set()} onGo={noop} onFocusPlanet={noop} onFocusMonument={noop} />}
          chronicle={null}
        />
      </ApiProvider>
    </QueryClientProvider>
  );
}

/**
 * The bell's chronicle tab as a galaxy a few days in reads it (C10): a raid run folded into
 * one row, a Death Star strike, the merchant arriving, a world's Core tier and the Dominion
 * lead, a spent rock and the season's turn. `empty` is a galaxy where nothing public has
 * happened yet.
 */
function GalleryChronicle({ empty = false }: { empty?: boolean }) {
  const [api] = useState(() => new Api());
  const [client] = useState(() => {
    const next = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const at = (minutes: number) => new Date(NOW - minutes * MIN);
    const events: GalaxyEvent[] = empty ? [] : [
      { id: 'c-raid-1', kind: 'bombardment', subjectPlanetId: 'p-kestrel', occurredAt: at(12), payload: { planetName: 'Kestrel-12', commanderName: 'Vex' } },
      { id: 'c-raid-2', kind: 'bombardment', subjectPlanetId: 'p-kestrel', occurredAt: at(16), payload: { planetName: 'Kestrel-12', commanderName: 'Vex' } },
      { id: 'c-ds', kind: 'death_star_impact', subjectPlanetId: 'p-vela', occurredAt: at(55), payload: { planetName: 'Vela-3', outcome: 'FIRST_STRIKE', capturable: true } },
      { id: 'c-trade', kind: 'galaxy_event_started', subjectPlanetId: null, occurredAt: at(90), payload: { eventKind: 'TRADE_SHIP', startsAt: at(90).toISOString(), endsAt: at(-90).toISOString(), rate: { alloy: 1, crystal: 2, deuterium: 32 } } },
      { id: 'c-core', kind: 'core_tier', subjectPlanetId: 'p-thistle', occurredAt: at(180), payload: { planetName: 'Thistle', commanderName: 'Mimar', tier: 3 } },
      { id: 'c-lead', kind: 'dominion_leader', subjectPlanetId: 'p-thistle', occurredAt: at(240), payload: { planetName: 'Thistle', commanderName: 'Mimar' } },
      { id: 'c-iso', kind: 'isotope_exhausted', subjectPlanetId: null, occurredAt: at(400), payload: {} },
      { id: 'c-act', kind: 'season_act', subjectPlanetId: null, occurredAt: at(1440), payload: { act: 'war' } },
    ];
    next.setQueryData(keys.chronicle, { pages: [{ events, nextBefore: empty ? null : 'older' }], pageParams: [null] });
    return next;
  });
  return (
    <QueryClientProvider client={client}>
      <ApiProvider api={api}>
        <BellSheet tab="chronicle" onTab={noop} onClose={noop} unseen={0} signals={null} chronicle={<ChronicleScreen onFocusPlanet={noop} />} />
      </ApiProvider>
    </QueryClientProvider>
  );
}

/** The galaxy events guide with the next shower 42 minutes out (C10). */
function GalleryEventsGuide({ timeZone }: { timeZone?: string }) {
  const client = useQueryClient();
  useState(() => {
    client.setQueryData(keys.galaxyEvents, { events: [], next: { kind: 'ASTEROID_SHOWER', startsAt: new Date(Date.now() + 42 * MIN) } });
    return null;
  });
  return <GalaxyEventsGuide onClose={noop} {...(timeZone ? { timeZone } : {})} />;
}

/**
 * One toast, said once the page is up: what every action answers with (G1-d3, 2026-11-14) —
 * the works collected, the store full and some left behind, and a refusal.
 */
function GalleryToast({ tone }: { tone: 'info' | 'warn' | 'error' }) {
  const say = useToast();
  useEffect(() => {
    say({
      info: i18n.t('statusBar.works.collected', { amount: '4,2K' }),
      warn: i18n.t('statusBar.works.collectedPartly', { moved: '1,2K', held: '3K' }),
      error: i18n.t('convoy.cannotReach'),
    }[tone], tone);
  }, [say, tone]);
  return null;
}

function Views({ view }: { view: string }) {
  const { t } = useTranslation();
  if (view === 'wiki') return <div className="wiki-gallery"><Sheet detents={['full']} bleed headerArt={ATMOSPHERE.intel} kit={{ tone: 'self' }} eyebrow="Astera Online" title="Wiki" onClose={noop}><WikiScreen language={i18n.resolvedLanguage} /></Sheet></div>;
  if (view.startsWith('support-')) return <GallerySupport view={view} />;
  if (view.startsWith('report-sheet')) return <GalleryReports view={view} />;
  if (view.startsWith('monument-sheet')) return <GalleryMonument capsules={view === 'monument-sheet-capsules'} />;
  if (view === 'abandon-colony') return <GalleryAbandon />;
  if (view === 'battle-log') return <GalleryBattleLog />;
  if (view === 'challenge') return <GalleryChallenge state={new URLSearchParams(window.location.search).get('state') ?? 'attack'} />;
  if (view === 'friendly') return <GalleryFriendly state={new URLSearchParams(window.location.search).get('state') ?? 'sheet'} />;
  if (view.startsWith('replay-')) return <GalleryReplay view={view} />;
  if (view === 'chat' || view.startsWith('chat-')) return <GalleryChat view={view} />;
  if (view.startsWith('invites')) return <GalleryInvites view={view} />;
  if (view === 'feedback' || view.startsWith('announcements')) return <GalleryCommunity view={view} />;
  if (view === 'hud-tools') return <GalleryHudTools />;
  if (view.startsWith('rewards')) return <GalleryRewards state={view.replace('rewards-', '')} />;
  if (view === 'landing-rewards' || view === 'landing-rewards-box') return <GalleryLandingRewards tiers={view === 'landing-rewards'} />;
  // The Komutan gemisi hangar; the camera mocks `/arena/hangar` with each state it photographs.
  if (view === 'arena-hangar') return <Sheet bleed detents={['full']} headerArt={ATMOSPHERE.commanderShip} kit={{ art: artIconSrc('cos-ship'), tone: 'self' }} eyebrow="Samet" title="Komutan gemisi" onClose={noop}>
    <BaseSwitch value="ship" onChange={noop} arenaAvailable /><HangarPanel credential={() => Promise.resolve('dev')} onEnter={noop} />
  </Sheet>;
  if (view === 'arena-team') return <Sheet detents={['full']} title="Yarık" onClose={noop}>
    <div className="p-3"><TeamPanel credential={() => Promise.resolve('dev')} onEnter={noop} /></div>
  </Sheet>;
  if (view === 'legacy-award') return <LegacyAwardGallery />;
  if (view === 'legacy-shelf-new') return <LegacyShelfGallery set="new" />;
  if (view === 'legacy-shelf' || view === 'legacy-shelf-b' || view === 'legacy-shelf-c') return <LegacyShelfGallery set={view === 'legacy-shelf' ? 'a' : view === 'legacy-shelf-b' ? 'b' : 'c'} />;
  if (view === 'legacy-reveal') return <LegacyRevealGallery />;
  if (view === 'legacy-peek' || view === 'legacy-profile') return <LegacyPeekGallery page={view === 'legacy-peek' ? 'peek' : 'profile'} />;
  if (view === 'intel') return <GalleryIntel />;
  if (view === 'intel-blind') return <GalleryIntel blind />;
  if (view === 'intel-probes') return <GalleryIntel shelf="probes" />;
  if (view === 'intel-radar') return <GalleryIntel shelf="radar" />;
  if (view === 'intel-battles') return <GalleryIntel shelf="battles" />;
  if (view === 'intel-radar-named') return <GalleryIntel shelf="radar" named />;
  if (view === 'intel-blind-probes') return <GalleryIntel blind shelf="probes" />;
  if (view === 'intel-blind-radar') return <GalleryIntel blind shelf="radar" />;
  if (view === 'notification-center') return <GalleryNotificationCenter state="built" />;
  if (view === 'notification-center-new') return <GalleryNotificationCenter state="new" />;
  if (view === 'notification-center-v2') return <GalleryNotificationCenter state="new" v2 />;
  if (view.startsWith('push-ask-')) return <GalleryPushAsk moment={view.slice('push-ask-'.length)} />;
  if (view === 'rate-ask') return <div className="h-dvh bg-v2-void"><RateDialog wins={7} loot={214_300} onStore={noop} onLater={noop} /></div>;
  if (view === 'notification-center-late') return <Sheet placement="dialog" title="Bildirim Merkezi" headerArt={ATMOSPHERE.notificationCenter} onClose={noop} detents={['full']}><div className="pb-3"><LateAlerts /></div></Sheet>;
  if (view === 'base-fleet') return <GalleryBase />;
  if (view === 'base-production') return <GalleryBase production />;
  if (view === 'base-faults') return <GalleryBase production faults />;
  if (view === 'fault-sheet') return <GalleryFault />;
  if (view === 'fault-sheet-running') return <GalleryFault running />;
  if (view === 'fault-sheet-short') return <GalleryFault short />;
  if (view === 'build-sheet') return <GalleryBuild hull="TALON" />;
  if (view === 'build-sheet-short') return <GalleryBuild hull="STRONGHOLD" variant="short" />;
  if (view === 'build-sheet-locked') return <GalleryBuild hull="TEMPEST" variant="locked" />;
  if (view === 'build-sheet-full') return <GalleryBuild hull="DART" variant="full" />;
  if (view === 'build-sheet-special') return <GalleryBuild hull="NULLIFIER" />;
  if (view === 'build-sheet-gun') return <GalleryBuild hull="THORN" />;
  if (view === 'base-research') return <GalleryResearch />;
  if (view === 'worlds') return <GalleryWorlds />;
  if (view === 'worlds-one') return <GalleryWorlds one />;
  if (view === 'base-research-sheet') return <GalleryResearch variant="sheet" />;
  if (view === 'base-research-locked') return <GalleryResearch variant="locked" />;
  if (view === 'base-research-paused') return <GalleryResearch variant="paused" />;
  if (view === 'base-research-moon') return <GalleryResearch variant="moon" />;
  if (view === 'moon-locked') return <GalleryMoon state="locked" />;
  if (view === 'moon-none') return <GalleryMoon state="none" />;
  if (view === 'moon-dock') return <GalleryMoon state="dock" />;
  if (view === 'moon-gate') return <GalleryMoon state="gate" />;
  if (view === 'moon-scan') return <GalleryMoon state="scan" />;
  if (view === 'base-fleet-empty') return <GalleryBase empty />;
  if (view === 'repair-station') return <GalleryBase open />;
  if (view === 'repair-station-hangar') return <GalleryBase open hangar />;
  if (view === 'repair-station-queue') return <GalleryBase open working />;
  if (view === 'repair-station-radiation') return <GalleryBase open radiation />;
  if (view === 'strategic-forge') return <GalleryStrategic tab="tactical" />;
  if (view === 'strategic-battery') return <GalleryStrategic tab="defend" />;
  if (view === 'probe-battery-new') return <GalleryStrategic tab="defend" variant="probe-new" />;
  if (view === 'probe-battery-upgrade') return <GalleryStrategic tab="defend" variant="probe-upgrade" />;
  if (view === 'strategic-radiation') return <GalleryStrategic tab="tactical" variant="radiation" />;
  if (view === 'strategic-locked') return <GalleryStrategic tab="tactical" variant="locked" />;
  if (view === 'repair-station-empty') return <GalleryBase empty open />;
  if (view === 'launch-radiation') return <GalleryRadiation surface="launch" />;
  if (view === 'launch-radiation-lethal') return <GalleryRadiation surface="launch-lethal" />;
  if (view === 'transfer-radiation') return <GalleryRadiation surface="transfer" />;
  if (view === 'focus-radiation') return <GalleryRadiation surface="focus" />;
  if (view === 'focus-strike') return <GalleryStrikes />;
  if (view === 'focus-strike-bare') return <GalleryStrikes bare />;
  if (view === 'signal' || view === 'signal-noship' || view === 'signal-pirates' || view === 'signal-skin' || view === 'signal-derelict') {
    return <GallerySignal state={view === 'signal' ? 'open' : view === 'signal-noship' ? 'noship' : view === 'signal-pirates' ? 'pirates' : view === 'signal-skin' ? 'skin' : 'derelict'} />;
  }
  if (view === 'focus-band') return <GalleryBand />;
  if (view === 'focus-closed') return <GalleryFocusClosed own={false} />;
  if (view === 'focus-own') return <GalleryFocusClosed own />;
  if (view === 'focus-own-open') return <GalleryFocusClosed own open />;
  if (view === 'focus-neutral') return <GalleryFocusNeutral />;
  if (view === 'focus-neutral-locked') return <GalleryFocusNeutral locked />;
  if (view === 'focus-monument') return <GalleryMonumentFocus />;
  if (view === 'focus-asteroid' || view === 'focus-debris') return <GalleryMining kind={view === 'focus-asteroid' ? 'asteroid' : 'debris'} />;
  // G4-h2: a pirate seen by the eye; a contact read by Radar coming at me; one in full sight; my Prospectors coming home.
  if (view === 'focus-pirate') {
    return (
      <PirateFocus pirate={{ id: 'pirate-9', callsign: 'mJtQ', zone: 'IDENTIFIED', at: { x: 100, y: 0, z: 0 }, expiresInMinutes: 96,
        reachMinutes: 12, reach: [{ hull: 'DART', minutes: 12, distance: 900, at: { x: 900, y: 0, z: 0 } }], level: 3,
        fleet: { TEMPEST: 1, DART: 4, COURIER: 2 }, damageMult: PIRATE.damageMult[3], mass: 'MEDIUM', remembered: true }}
        fleetAtHome={{ DART: 12, PIKE: 3 }} onClose={noop} onAttack={noop} raiding={false} open onToggle={noop} />
    );
  }
  if (view === 'focus-contact' || view === 'focus-contact-fleet') {
    const radar = view === 'focus-contact';
    return (
      <ContactFocus open onToggle={noop} onClose={noop} contact={{ id: 'c-1', kind: radar ? 'unknown' : 'fleet',
        from: { x: 0, y: 0, z: 0 }, to: { x: 100, y: 0, z: 0 }, startAt: new Date(NOW - MIN), endAt: new Date(NOW + 9 * MIN),
        ...(radar ? { mass: 'HEAVY' as const, silhouette: 'fleet' as const, inbound: true } : { fleet: { DART: 8, TEMPEST: 2, COURIER: 3 } }) }} />
    );
  }
  // G4-i2: the merchant and the convoy as the focus card shows them, before the sheet opens.
  if (view === 'focus-trade') {
    return <TradeFocus merchant={GALLERY_MERCHANT} fleetAtHome={{ ATLAS: 12, DART: 4 }} fleetAway={{}} minutesLeft={150} reachMinutes={10}
      onClose={noop} onTrade={noop} open onToggle={noop} />;
  }
  if (view === 'focus-convoy') {
    return <IntergalacticConvoyFocus convoy={GALLERY_CONVOY} minutesLeft={INTERGALACTIC_CONVOY.durationMinutes - 10} reachMinutes={14} hasCombatCraft launchLocked={false}
      occurrenceSpent={false} onClose={noop} onRaid={noop} open onToggle={noop} />;
  }
  if (view === 'focus-run') {
    return (
      <RunFocus run={{ id: 'run-2', targetKind: 'asteroid', asteroidId: 'rock-7', debrisFieldId: null, status: 'returning', craft: 2,
        departAt: new Date(NOW - 20 * MIN), arriveAt: new Date(NOW - 8 * MIN), recalledAt: null, homeAt: new Date(NOW + 6 * MIN),
        intercept: { x: 0, y: 0, z: 0 }, minedAlloy: 380, minedCrystal: 160, minedDeuterium: 60 }}
        rock={undefined} wreck={undefined} minutesRemaining={6} onClose={noop} open onToggle={noop} />
    );
  }
  if (view === 'clan') return <GalleryClan tab="overview" />;
  if (view === 'clan-strength') return <GalleryClan tab="strength" />;
  if (view === 'clan-members') return <GalleryClan tab="members" />;
  if (view === 'clan-aid') return <GalleryClan tab="aid" />;
  if (view === 'clan-aid-quote') return <GalleryClan tab="aid" quote />;
  if (view === 'clan-war') return <GalleryClan tab="war" />;
  if (view === 'clan-donate') return <GalleryClan tab="war" donate />;
  if (view === 'clan-outside') return <GalleryClan tab="overview" outside />;
  if (view === 'clan-pact') return <GalleryClan tab="overview" outside pact />;
  // G12-a: the Yarık team over the clan's overview, as the leader's lobby (the audit answers `/arena/team`).
  if (view === 'clan-arena') return <GalleryClan tab="overview" arena />;
  const adPlace = AD_PLACE_VIEWS.find((v) => v === view);
  if (adPlace) return <AdPlacesGallery view={adPlace} />;
  // The Android app's first-launch notice, as the app shows it; Agree here starts nothing.
  if (view === 'app-notice') return <AppNotice deps={{ available: () => true, consent: () => Promise.resolve({ canRequestAds: false }), start: () => Promise.resolve() }} />;
  if (view === 'menu' || view === 'menu-settings' || view === 'menu-academy' || view === 'menu-community' || view === 'menu-ended') return <GalleryCommander page={view} />;
  if (view === 'leaderboard') return <GalleryCommander page="leaderboard" />;
  if (view === 'leaderboard-archive') return <GalleryCommander page="leaderboard-archive" />;
  if (view === 'leaderboard-archive-profile') return <GalleryCommander page="leaderboard-archive-profile" />;
  if (view === 'leaderboard-archive-career') return <GalleryCommander page="leaderboard-archive-career" />;
  if (view === 'leaderboard-honor') return <GalleryCommander page="leaderboard-honor" />;
  if (view === 'country-picker') return <GalleryCountryPicker />;
  if (isProfileView(view)) return <ProfileGallery view={view} />;
  if (view === 'cosmetic-fleet') return <CosmeticFleetGallery />;
  if (view === 'ufo-probe-flight') return <UfoProbeGallery />;
  if (view === 'cosmetic-fleet-titan') return <CosmeticFleetGallery engineId="engine-titan" />;
  if (view.startsWith('cosmetic-fleet:')) {
    const [engineId, flagId] = view.slice('cosmetic-fleet:'.length).split(':');
    return <CosmeticFleetGallery engineId={engineId} flagId={flagId} />;
  }
  if (view === 'ship-skin-fleet') return <CosmeticFleetGallery shipSkins={{ SNIPER: 'ship-red-dragon', CITADEL: 'ship-shark', VIPER: 'ship-scorpion', LEVIATHAN: 'ship-stingray' }} />;
  if (view === 'ship-skin-inventory') return <Sheet detents={['full']} bleed kit={{ art: artIconSrc('cos-planet'), tone: 'self' }} eyebrow={t('skins.collection')} title={t('menu.skinsInventoryLabel')} onClose={noop}>
    <SkinInventoryContent onEquip={noop} onEquipCosmetic={noop} onOpenShop={noop} pending={null} failure={null}
      collection={{ ownedSkinIds: [], ownedCosmeticIds: ['ship-red-dragon', 'ship-shark', 'ship-scorpion', 'ship-stingray'], planets: [],
        equipment: { SHIP: { SNIPER: 'ship-red-dragon', CITADEL: 'ship-shark', VIPER: 'ship-scorpion', LEVIATHAN: 'ship-stingray' } } }} />
  </Sheet>;
  if (view.startsWith('cosmetic-card:')) {
    const [id = '', angle] = view.slice('cosmetic-card:'.length).split(':');
    const inspectionView = angle === 'top' || angle === 'side' || angle === 'right' || angle === 'rear' ? angle : undefined;
    const item = cosmeticById(id);
    return item ? <div className="bg-v2-void" style={{ width: 600 }}><CosmeticPreview id={id} still inspectionView={inspectionView} productCard={!inspectionView} /></div> : null;
  }
  if (view === 'skin-shop') {
    return (
      <Sheet detents={['full']} bleed kit={{ art: artIconSrc('menu-shop'), tone: 'self' }} eyebrow={t('skins.collection')} title={t('menu.skinsShopLabel')} onClose={noop}>
        <SkinShopContent collection={{ ownedSkinIds: [], planets: [] }} commander="Samet" onOpenInventory={noop} />
      </Sheet>
    );
  }
  // `-app`: the Android shop, paid through Google Play. `-short`: a purse that cannot pay for the look in gems (owner 2026-12-24).
  if (view === 'skin-shop-live' || view === 'skin-shop-tr' || view === 'skin-shop-short' || view === 'skin-shop-app' || view === 'skin-shop-app-short') {
    const inApp = view.startsWith('skin-shop-app');
    const lira: Record<string, number> = { ...Object.fromEntries([...PLANET_SKIN_IDS, ...EXTRA_COSMETIC_IDS].map((id) => [id, cosmeticTryKurus(id)])), bundle: BUNDLE_TRY_KURUS };
    return (
      <Sheet detents={['full']} bleed kit={{ art: artIconSrc('menu-shop'), tone: 'self' }} eyebrow={t('skins.collection')} title={t('menu.skinsShopLabel')} onClose={noop}>
        <DeliveringShop commander="Samet" onOpenInventory={noop} onTry={noop} enabled
          {...(view === 'skin-shop-tr' ? { shopier: { prices: lira, requestCheckout: () => Promise.resolve({ url: 'https://shopier.example' }) } } : {})}
          onPurchase={noop} countryCode="TR" gems={view.endsWith('-short') ? 130 : 1240} storePrices={inApp} showGemsTab
          prices={Object.fromEntries(Object.entries(lira).map(([id, amount]) => [id, { formatted: `₺${amount / 100}`, currencyCode: 'TRY', amount }]))} />
      </Sheet>
    );
  }
  // The gem store's CoC shelf (owner 2026-12-19): Play prices, or Turkey on the web (Shopier in lira).
  if (view === 'gem-shop' || view === 'gem-shop-tr') {
    const tr = view === 'gem-shop-tr';
    const euro = Object.fromEntries(GEM_PACKS.map((p) => [p.id, { formatted: `€${(p.eurCents / 100).toFixed(2)}`, currencyCode: 'EUR' }]));
    return (
      <Sheet detents={['full']} bleed kit={{ art: artIconSrc('menu-shop'), tone: 'self' }} eyebrow={t('skins.collection')} title={t('menu.skinsShopLabel')} onClose={noop}>
        <SkinShopContent collection={{ ownedSkinIds: [], planets: [] }} commander="Samet" onOpenInventory={noop} enabled onPurchase={noop}
          showGemsTab initialSection="gems" gems={1240} prices={euro} {...(tr ? {
            countryCode: 'TR',
            shopier: { prices: Object.fromEntries(GEM_PACKS.map((p) => [p.id, p.tryKurus])), requestCheckout: () => Promise.resolve({ url: 'https://shopier.example' }) },
          } : {})} />
      </Sheet>
    );
  }
  if (view === 'skin-inventory' || view === 'skin-inventory-empty') {
    const owned = view === 'skin-inventory' ? (['planet-lava', 'planet-ice', 'planet-turkey'] as const) : [];
    return (
      <Sheet detents={['full']} bleed kit={{ art: artIconSrc('cos-planet'), tone: 'self' }} eyebrow={t('skins.collection')} title={t('menu.skinsInventoryLabel')} onClose={noop}>
        <SkinInventoryContent onEquip={noop} onOpenShop={noop}
          collection={{ ownedSkinIds: [...owned], planets: [
            { id: 'p-home', name: 'Kestrel', skinId: owned.length > 0 ? 'planet-lava' : null },
            { id: 'p-two', name: 'Vega', skinId: null },
            { id: 'p-three', name: 'Orion', skinId: owned.length > 0 ? 'planet-turkey' : null },
          ] }}
          pending={owned.length > 0 ? { planetId: 'p-two', skinId: 'planet-ice' } : null}
          failure={owned.length > 0 ? { planetId: 'p-three', message: t('errors.PLANET_NOT_OWNED') } : null} />
      </Sheet>
    );
  }
  if (view === 'donate') {
    return (
      <Sheet detents={['full']} eyebrow={t('community.donate.eyebrow')} title={t('community.donate.title')} kit={{ art: artIconSrc('star') }} onClose={noop}>
        <DonateScreen />
      </Sheet>
    );
  }
  if (view === 'admin') {
    return (
      <Sheet detents={['full']} contained bleed eyebrow={t('community.admin.eyebrow')} title={t('community.admin.title')} onClose={noop}>
        <AdminPanel />
      </Sheet>
    );
  }
  /* The timers sheet holds the whole queue; only the running order counts down (2026-10-06). */
  if (view === 'timers') {
    const timers = {
      now: NOW, threads: [thread('transfer', 9)], runs: [], research: [], events: [], shieldUntil: null,
      builds: [...construction, building('c3', 'EXTRACTOR', 95, 180)],
    };
    return <NowLine entries={nowEntries(timers)} sheet={nowEntries(timers, 'sheet')} now={NOW} open onOpen={noop} onClose={noop} />;
  }
  /* The line under a flight says what is true of it: a raid may still turn, a pirate raid never. */
  if (view === 'focus-thread') {
    return (
      <ThreadFocus thread={thread('fleet', 12, { id: 'm-1', leg: 'outbound', fleet: { DART: 12 }, recallable: true })}
        minutesRemaining={12} onClose={noop} open onToggle={noop} onRecall={noop} />
    );
  }
  if (view === 'focus-thread-pirate') {
    return (
      <ThreadFocus thread={thread('pirate', 8, { id: 'r-1', leg: 'outbound', fleet: { DART: 6 } })}
        minutesRemaining={8} onClose={noop} open onToggle={noop} />
    );
  }
  if (view === 'queue' || view === 'queue-cancel') return <GalleryQueue ask={view === 'queue-cancel'} />;
  if (view === 'bell' || view === 'bell-empty') return <GalleryBell empty={view === 'bell-empty'} />;
  if (view === 'chronicle' || view === 'chronicle-empty') return <GalleryChronicle empty={view === 'chronicle-empty'} />;
  if (view === 'events-guide') return <GalleryEventsGuide />;
  // a player six hours ahead of the galaxy: the late windows land on the next day (owner 2026-11-14)
  if (view === 'events-guide-tokyo') return <GalleryEventsGuide timeZone="Asia/Tokyo" />;
  if (view === 'toast') return <GalleryToast tone="info" />;
  if (view === 'toast-warn') return <GalleryToast tone="warn" />;
  if (view === 'toast-error') return <GalleryToast tone="error" />;
  if (view === 'readout') {
    // The galaxy's top-right reading in a busy late galaxy; the audit opens the monument list.
    const monument = (n: number, difficulty: 'EASY' | 'HARD', detail: string) => ({ kind: 'monument' as const, id: `m${String(n)}`, label: `Monument ${String(n)}`, detail, difficulty, ordinal: n });
    // The galaxy's two top corners as the game lays them out (G1-d2): the events left, the reading, home and the view right.
    const events = [
      { id: 'e1', kind: 'ASTEROID_SHOWER' as const, startsAt: at(-60), endsAt: at(30), asteroidSpawnMultiplier: 2 },
      {
        id: 'e2', kind: 'TRADE_SHIP' as const, startsAt: at(-20), endsAt: at(90), rate: TRADE.rate, appearsAtMinute: 580, expiresAtMinute: 690,
        orbit: { radius: 1_100, period: (2 * Math.PI * 1_100) / TRADE.speed, phase: 0.7, inclination: 0.4, ascendingNode: 1.9, speed: TRADE.speed },
      },
    ];
    return (
      <div className="flex items-start justify-between px-[var(--gk-gutter)] pt-3">
        <EventChips events={events} now={NOW} onOpen={noop} />
        <div className="flex flex-col items-end">
          <GalaxyReadout
            onlineToday={42}
            counts={{ worlds: 177, fleetsAway: 4, rocks: 12, pirates: 3, wrecks: 30, monuments: 8 }}
            targets={[monument(1, 'EASY', '2,1K uzaklık'), monument(3, 'EASY', '3,4K uzaklık'), monument(5, 'HARD', '4,0K uzaklık'), monument(7, 'HARD', '6,2K uzaklık'),
              { kind: 'debris', id: 'd1', label: 'Kestrel-12', detail: '+4,1K' }]}
            onFocusTarget={noop}
          />
          <HomeChip onHome={noop} />
          <ViewChip layersOn onOpen={noop} />
        </div>
      </div>
    );
  }
  if (view === 'context-suggestion' || view === 'context-selected') {
    // A suggestion (open; folding is remembered on the device), and an attack waiting beside a selection.
    return (
      <div className="relative h-dvh [--v2-dock-h:4rem]">
        {view === 'context-suggestion' ? (
          <ContextSlot
            {...slotBase}
            suggestion={{
              id: 'undefended',
              kind: 'threat',
              title: 'Bu dünyanın yer savunması yok',
              detail: '456 yağmaya açık. Kalıcı savunma için Diken ya da Burç kur.',
              action: { label: 'Savunma kur', screen: 'planet', group: 'defend' },
              weight: 820,
            }}
          />
        ) : <ContextSlot {...slotBase} selected threats={[thread('incoming', 9), thread('incoming', 20)]} />}
        <div className="absolute inset-x-0 bottom-0"><Dock active="galaxy" badges={quiet} onSelect={noop} /></div>
      </div>
    );
  }
  if (view === 'context-attack' || view === 'context-event' || view === 'context-events') {
    // The card where the game draws it: above the dock, over the galaxy.
    const shower = { id: 'e1', kind: 'ASTEROID_SHOWER' as const, startsAt: at(-60), endsAt: at(30), asteroidSpawnMultiplier: 2 };
    const events = view === 'context-attack' ? [] : view === 'context-event' ? [shower]
      : [shower, {
        id: 'e2', kind: 'TRADE_SHIP' as const, startsAt: at(-20), endsAt: at(90), rate: TRADE.rate, appearsAtMinute: 580, expiresAtMinute: 690,
        orbit: { radius: 1_100, period: (2 * Math.PI * 1_100) / TRADE.speed, phase: 0.7, inclination: 0.4, ascendingNode: 1.9, speed: TRADE.speed },
      }];
    return (
      <div className="relative h-dvh [--v2-dock-h:4rem]">
        <ContextSlot
          {...slotBase}
          // An attack in sight: the galaxy saw it leave three minutes ago, so its ring drains and it can be looked at.
          threats={view === 'context-attack' ? [thread('incoming', 9, { contactId: 'c-1' })] : []}
          contacts={[{ id: 'c-1', kind: 'unknown', from: { x: 0, y: 0, z: 0 }, to: { x: 1, y: 0, z: 1 }, startAt: at(-3), endAt: at(9), inbound: true }]}
          events={events}
        />
        <div className="absolute inset-x-0 bottom-0"><Dock active="galaxy" badges={quiet} onSelect={noop} /></div>
      </div>
    );
  }
  if (view === 'view') {
    return (
      <ViewSheet
        shard="EU-1"
        telescope
        onToggleTelescope={noop}
        radar={false}
        onToggleRadar={noop}
        onOpenEvents={noop}
        onClose={noop}
      />
    );
  }
  if (view === 'launch-honor' || view === 'launch-honor-weak') {
    return <HonorSeed weak={view === 'launch-honor-weak'}>
      <LaunchSheet planet={launchWorld} intel={launchIntel} target={{ kind: 'world', world: rival }} onClose={noop} onLaunched={noop} />
    </HonorSeed>;
  }
  if (view === 'launch' || view === 'launch-pirate') {
    const pirateTech = { SHIP_POWER: 2, SHIP_ARMOR: 2, CARGO_HOLDS: 2, STARSHIP_ENGINEERING: 2 };
    const pirateWorld = planetView({ rulesetVersion: 16,
      fleet: { DART: 1, CATACLYSM: 2, CORSAIR: 2, CITADEL: 2, PALADIN: 2, GARBAGE_COLLECTOR: 1 },
      research: launchWorld.research.map(row => ({ ...row, level:
        row.id === 'SHIP_POWER' || row.id === 'SHIP_ARMOR' || row.id === 'CARGO_HOLDS' || row.id === 'STARSHIP_ENGINEERING'
          ? pirateTech[row.id] : 0 })),
    }, { alloy: 40000, crystal: 20000, deuterium: 12000 });
    return (
      <>
      <GalleryEscort />
      <LaunchSheet
        planet={view === 'launch' ? launchWorld : pirateWorld}
        {...(view === 'launch' ? { intel: launchIntel } : {})}
        target={view === 'launch'
          ? { kind: 'world', world: rival }
          : { kind: 'pirate', pirate: {
              id: 'pirate-1', callsign: 'VEX7', zone: 'IDENTIFIED', at: { x: 400, y: 0, z: 0 },
              expiresInMinutes: 180, reachMinutes: 12,
              reach: (['DART', 'CITADEL', 'GARBAGE_COLLECTOR'] as const).map(hull => ({ hull, minutes: 12, distance: 900, at: { x: 900, y: 0, z: 0 } })),
              level: 4, fleet: { PALADIN: 1, STRONGHOLD: 1, TEMPEST: 1, WARDEN: 1, TALON: 1 }, damageMult: 0.85, mass: 'MEDIUM',
              hoard: { alloy: 3250, crystal: 1750, deuterium: 333 }, lootPaid: { alloy: 0, crystal: 0, deuterium: 0 } } }}
        onClose={noop}
        onLaunched={noop}
      />
      </>
    );
  }
  if (view === 'synthesis' || view === 'synthesis-running') {
    return <GallerySynthesis state={view === 'synthesis' ? 'idle' : 'running'} />;
  }
  if (view === 'transfer-veil') {
    return (
      <SynthesisSeed>
        <TransferSheet
          target={{ id: 'p-9', name: 'Hollow', position: { x: 600, y: 0, z: 200 } }}
          planet={launchWorld}
          onClose={noop}
          onLaunched={noop}
        />
      </SynthesisSeed>
    );
  }
  if (view === 'settlement-veil') {
    return (
      <SettlementSheet
        target={{ ...rival, kind: 'NEUTRAL', owner: '', name: 'Neutral T1-50',
          neutral: { tier: 1, claimUntil: new Date(NOW + 42 * MIN) } } satisfies GalaxyPlanet}
        planet={launchWorld}
        now={NOW}
        pending={false}
        capsuleStock={GALLERY_CAPSULES}
        onClose={noop}
        onConfirm={noop}
      />
    );
  }
  if (view === 'transfer') {
    return (
      <TransferSheet
        target={{ id: 'p-9', name: 'Hollow', position: { x: 600, y: 0, z: 200 } }}
        planet={launchWorld}
        onClose={noop}
        onLaunched={noop}
      />
    );
  }
  if (view === 'convoy') {
    return (
      <IntergalacticConvoySheet
        event={GALLERY_CONVOY}
        seasonStart={new Date(NOW - 1150 * MIN)}
        planet={launchWorld}
        onClose={noop}
        onLaunched={noop}
      />
    );
  }
  if (view === 'planet-models') return <PlanetModelsGallery />;
  if (view === 'away') {
    // The mock's return story: a raid held, a convoy home, a Telescope opening, a world to repair.
    return (
      <AwaySheet
        story={{
          awayMinutes: 432,
          asOf: new Date(NOW),
          entries: [
            { kind: 'raided', params: { grade: 'REPELLED', loot: 0, lost: 3 }, at: new Date(NOW - 90 * MIN) },
            { kind: 'fleet_returned', params: { ships: 6, resources: 5_300 }, at: new Date(NOW - 40 * MIN) },
            { kind: 'scan_detected', params: { count: 2 }, at: new Date(NOW - 20 * MIN) },
          ],
          pending: [],
          newUnlocks: [],
        }}
        sightings={[{ planetId: 'p-orin', planetName: 'Orin', owner: 'NOVA', etaMinutes: 72 }]}
        care={{ planetId: 'p-88', name: 'Thistle-88', faults: 2, loyalty: 50 }}
        onDoor={noop}
        onAll={noop}
        onDismiss={noop}
      />
    );
  }
  if (view === 'report-full' || view === 'report-full-defend') return <GalleryReportDoor defending={view === 'report-full-defend'} />;
  if (view === 'report' || view === 'report-defend') {
    const defending = view === 'report-defend';
    const word = i18n.t(defending ? 'reports.verdict.title.defending.PARTIAL' : 'reports.verdict.title.attacking.PARTIAL');
    return (
      <Sheet title={word} quietTitle onClose={noop} detents={['full']}>
        <ReportScene
          word={word}
          colonyTarget
          rivalSlot={0}
          onAttackAgain={noop}
          onWatch={noop}
          onShare={noop}
          report={{
            id: 'b1', missionId: 'm1', at: new Date(NOW - 20 * MIN), grade: 'PARTIAL', attacking: !defending,
            opponentName: 'VEX', opponentPlanet: 'Kestrel', opponentPlanetId: 'p-kestrel', neutral: false, yourPlanet: 'Bellwether',
            rounds: [
              { round: 1, attackerDamage: 800, defenderDamage: 300, shieldAbsorbed: 0, shieldBreakerDamage: 0, attackerLosses: { DART: 6 }, defenderLosses: { PIKE: 10 } },
              { round: 2, attackerDamage: 640, defenderDamage: 120, shieldAbsorbed: 0, shieldBreakerDamage: 0, attackerLosses: { DART: 3, TALON: 1 }, defenderLosses: { PIKE: 8, RAMPART: 8 } },
              { round: 3, attackerDamage: 90, defenderDamage: 40, shieldAbsorbed: 0, shieldBreakerDamage: 0, attackerLosses: {}, defenderLosses: { BASTION: 2 } },
            ],
            yourLosses: { DART: 9, TALON: 1 },
            theirLosses: { PIKE: 18, RAMPART: 8, BASTION: 2 },
            yourFleet: { DART: 23, TALON: 19, RAMPART: 10, COURIER: 8 },
            theirFleet: {},
            lootAlloy: 3_100, lootCrystal: 1_000, lootDeuterium: 240,
            dominion: 120, dominionBreakdown: null, shieldAbsorbed: 0, cargoLimited: true,
            defenceSalvage: {}, disruptedMinutes: 0, wreckValue: 0, fuelPaid: 320,
            // Kalıcı gemi hasarı: a raider's are judged on landing, a defender's on the spot.
            yourDamage: defending
              ? [{ hull: 'RAMPART', count: 1, damageBp: 6400 }, { hull: 'TALON', count: 1, damageBp: 1200 }]
              : [{ hull: 'TALON', count: 1, damageBp: 3400 }, { hull: 'DART', count: 1, damageBp: 900 }],
          }}
        />
      </Sheet>
    );
  }
  if (view === 'season-recap' || view === 'season-recap-quiet') {
    // The season's last screen (C18): a podium Honor place with a clan seal, or a quiet frontier.
    const quiet = view === 'season-recap-quiet';
    return (
      <SeasonRecap
        galaxy="Vantage"
        players={50}
        endsAt={new Date(NOW - 2 * MIN)}
        onClose={noop}
        result={{
          seasonId: 'season-86', accountId: 'account-7', finalRank: quiet ? 41 : 4, dominion: quiet ? 0 : 1_840,
          ...(quiet ? {} : { honorRank: 2, honorScore: 120_500_000 }),
          damageDealt: quiet ? 0 : 124_500, damageTaken: quiet ? 0 : 82_000, rivalName: null, biggestRaid: 0, title: 'Vanguard',
          recap: quiet
            ? { commanderName: 'İzci', planetName: 'Kestrel-12', battles: 0, attacks: 0, defences: 0, rival: null, biggestRaid: null }
            : {
              commanderName: 'İzci', planetName: 'Kestrel-12', battles: 38, attacks: 24, defences: 14,
              rival: { commanderName: 'VEX', battles: 9 }, biggestRaid: { value: 48_000, opponentName: 'Rook' },
              support: { stood: 7, held: 3 },
              clan: { tag: 'NOVA', name: 'Nova Pact', finalRank: 3, dominion: 9_200, topThree: true },
            },
          createdAt: new Date(NOW - 2 * MIN),
        }}
      />
    );
  }
  if (view === 'report-strike-colony') {
    return (
      <StrategicReportSheet
        onClose={noop}
        report={{
          kind: 'STRATEGIC', id: 's-colony', missionId: 'm-colony', at: new Date(NOW - 5 * MIN), attacking: true,
          opponentName: 'Sable', opponentPlanet: 'Tharsis', opponentPlanetId: 'p2', yourPlanet: 'Thistle', yourPlanetId: 'p-1',
          outcome: 'FIRST_STRIKE', damage: 0, destroyedFleet: {}, destroyedResources: { alloy: 0, crystal: 0, deuterium: 0 },
          levelChanges: [], destroyedOrders: [], shieldDestroyed: 1_800, trigger: null, loyalty: { before: 18, after: 0 },
        }}
      />
    );
  }
  if (view === 'strike') {
    // A colony read by a probe: the two readings the hit is decided by (owner, 2026-10-01).
    const colony: GalaxyPlanet = { ...rival, kind: 'COLONY' };
    const read = { ...launchIntel.probeReports[0]!, targetPlanetId: colony.id, loyalty: 38, interceptors: 2 };
    // Two weapons on the pad that fires, so the origin row reads a real stock.
    const origin = { ...launchWorld, deathStars: [0, 1].map((n) => ({ id: `ds-${String(n)}`, status: 'READY' as const, readyAt: null, remainingSeconds: 0 })) };
    return <StrikeSheet target={colony} origin={origin} report={read} onConfirm={noop} onClose={noop} />;
  }
  if (view === 'wave' || view === 'wave-critical') {
    const critical = view === 'wave-critical';
    const war = clanWarSchema.parse({
      available: true, level: 2, maxLevel: false,
      treasury: { alloy: 1200, crystal: 800, deuterium: 90 },
      nextCost: { alloy: 4000, crystal: 3000, deuterium: 300 },
      room: { alloy: 2800, crystal: 2200, deuterium: 210 }, canUpgrade: false,
      hangar: { used: 184, reserved: 40, total: 360 },
      serverNow: new Date(NOW).toISOString(),
      operation: {
        id: 'op', status: 'ASSEMBLING', closeReason: null, leaderPlayerId: critical ? 'p1' : 'leader',
        target: { playerId: 'enemy', username: 'VEX', planetId: 'target', planetName: 'Kestrel', position: { x: 1, y: 2, z: 3 } },
        staging: { planetId: 'home', name: 'Mira', position: { x: 0, y: 0, z: 0 } },
        createdAt: new Date(NOW - 60 * MIN).toISOString(), expiresAt: new Date(NOW + 23 * 60 * MIN).toISOString(),
        startedAt: null, resolvedAt: null, completedAt: null,
        contributions: [{ id: 'w1', playerId: 'p1', username: 'Orin', originPlanetId: 'o1', originPlanetName: 'Orin', sourceKind: 'PHYSICAL',
          status: 'STAGED', fleet: { DART: 22 }, bulk: 22, fuelPaid: 40, sentAt: new Date(NOW - 30 * MIN).toISOString(), arrivesAt: null, mine: critical, canRecall: critical,
          damage: critical ? [{ hull: 'DART', count: 2, damageBp: 9500 }, { hull: 'DART', count: 4, damageBp: 4000 }] : [] }],
        pool: { combatHulls: 22, waves: 1, participants: 1 },
      },
    });
    return <div className="mx-auto max-w-[378px] p-3"><ClanWarPanel war={war} role={critical ? "LEADER" : "MEMBER"} mature worlds={[launchWorld]} selfPlayerId={critical ? "p1" : undefined} /></div>;
  }
  if (view === 'trade') {
    return (
      <TradeSheet
        merchant={GALLERY_MERCHANT}
        seasonStart={new Date(NOW - 600 * MIN)}
        // G9-a: a commander in the first penalty tier, so the commission's receipt is on the page.
        planet={{ ...planetView({ fleet: { ATLAS: 12, COURIER: 3, DART: 4 } }, { alloy: 5_000, crystal: 5_000, deuterium: 5_000 }), honorBenefits: galleryHonor(-30_000_000) }}
        onClose={noop}
        onLaunched={noop}
      />
    );
  }
  if (view === 'claim-mine' || view === 'claim-other') return <GalleryClaim mine={view === 'claim-mine'} />;
  if (view === 'settlement-priority') {
    return (
      <SettlementSheet target={claimWorld(true)} planet={launchWorld} now={NOW} pending={false}
        onClose={noop} onConfirm={noop} />
    );
  }
  if (view === 'settlement') {
    return (
      <SettlementSheet
        target={{ ...rival, kind: 'NEUTRAL', owner: '', name: 'Neutral T1-50',
          neutral: { tier: 1, claimUntil: new Date(NOW + 42 * MIN) } } satisfies GalaxyPlanet}
        planet={launchWorld}
        now={NOW}
        pending={false}
        onClose={noop}
        onConfirm={noop}
      />
    );
  }
  if (view === 'fleet' || view === 'fleet-home' || view === 'fleet-room') {
    const first: FleetTab = view === 'fleet-home' ? 'home'
      : view === 'fleet-room' ? 'room' : 'air';
    return <GalleryFleet first={first} />;
  }
  if (view === 'peek') {
    return (
      <Sheet title="Kestrel" eyebrow="VEX · rival" onClose={noop} detents={['peek', 'half', 'full']}>
        <p className="text-caption text-v2-ink-2">The context card sits here at peek; the galaxy stays undimmed.</p>
      </Sheet>
    );
  }
  return null;
}

/** C38: the Shopier step in each of its states: the press, the wait, the page made, the refusal. */
function ShopierCheckoutGallery() {
  const { t } = useTranslation();
  const url = 'https://www.shopier.com/61000001';
  return (
    <Sheet detents={['full']} eyebrow={t('menu.asteraHeading')} title={t('menu.skinsShopLabel')} kit={{ art: artIconSrc('menu-shop') }} onClose={noop}>
      <div className="gk grid gap-4 pb-4">
        <ShopierPayButton amount={9900} state={null} onPress={noop} wide />
        <ShopierPayButton amount={9900} state={{ itemId: 'planet-toxic', status: 'loading' }} onPress={noop} wide />
        <div>
          <ShopierPayButton amount={9900} state={{ itemId: 'planet-toxic', status: 'ready', url }} onPress={noop} wide />
          <ShopierProgress state={{ itemId: 'planet-toxic', status: 'ready', url }} />
        </div>
        <ShopierProgress state={{ itemId: 'planet-toxic', status: 'error', message: t('skins.shopierCheckoutError') }} />
      </div>
    </Sheet>
  );
}

/** The shop with a purse that delivers, so the camera sees a look and the set become the commander's. */
function DeliveringShop(props: Omit<Parameters<typeof SkinShopContent>[0], 'collection'>) {
  const [owned, setOwned] = useState<CosmeticId[]>([]);
  return <SkinShopContent {...props} collection={{ ownedSkinIds: PLANET_SKIN_IDS.filter((id) => owned.includes(id)), ownedCosmeticIds: owned, planets: [] }}
    onGemPurchase={(id) => { setOwned((have) => [...have, ...(id === 'bundle' ? SKIN_COLLECTIONS.elemental.ids : [id])]); return Promise.resolve(); }} />;
}

export function Gallery({ view }: { view: string | null }) {
  useSoundEffects();
  if (view !== null && isKitView(view)) return <GameKitGallery view={view} />;
  if (view === 'asset-lab') return <AssetLab />;
  if (view === 'ship-lab') return <ShipLab />;
  if (view === 'rocket-lab') return <RocketLab />;
  if (view === 'fx-lab') return <FxLab />;
  if (view === 'd1-draft') return <D1DraftGallery />;
  if (view === 'commander-presence') return <CommanderPresenceGallery />;
  if (view === 'fleet-towing') return <FleetTowingGallery />;
  if (view === 'premium-space') return <PremiumSpaceGallery />;
  if (view === 'fleet-status') return <FleetStatusGallery />;
  if (view === 'store-discovery') return <StoreDiscoveryGallery />;
  if (view === 'hud-protected' || view === 'hud-vacation') return <StoreDiscoveryGallery hud={view === 'hud-protected' ? 'protected' : 'vacation'} />;
  if (view === 'hud-everything' || view === 'hud-everything-calm') return <StoreDiscoveryGallery hud={view === 'hud-everything' ? 'everything' : 'everything-calm'} />;
  if (view === 'cosmetic-trial') return <CosmeticTrialGallery />;
  // C39: the trial bar itself, as it stands on the dock over a world of mine, with two worlds to choose from.
  if (view === 'cosmetic-trial-bar') {
    return <div className="relative h-dvh overflow-hidden bg-v2-void">
      <CosmeticTrialBar trial={{ planetId: 'home', cosmeticId: 'ring-aurora', enabled: true }}
        worlds={[{ id: 'home', name: 'Kestrel' }, { id: 'colony', name: 'Vega' }]} onSelect={noop} onCompare={noop} onEnd={noop} onShop={noop} />
    </div>;
  }
  if (view === 'shopier-checkout') return <ShopierCheckoutGallery />;
  if (view === 'planet-selection') return <PlanetSelectionGallery />;
  if (view === 'monument-models') return <MonumentModelsGallery />;
  if (view?.startsWith('skin-card:')) {
    const skinId = view.slice('skin-card:'.length);
    if (!PLANET_SKIN_IDS.includes(skinId as PlanetSkinId)) return null;
    const look = PLANET_SKIN_CATALOG[skinId as PlanetSkinId];
    return (
      <div data-skin-card className="relative h-[288px] w-[360px] overflow-hidden bg-v2-deep" style={{ '--look': look.accent, '--look-glow': look.glow } as CSSProperties}>
        <div aria-hidden className="v2-store-aura absolute inset-[3%] rounded-full" />
        <SkinPreview skinId={skinId} status="NORMAL" className="h-[288px]" still
          {...(new URLSearchParams(window.location.search).has('offset')
            ? { phaseOffset: Number(new URLSearchParams(window.location.search).get('offset')) }
            : {})} />
      </div>
    );
  }
  if (view) {
    return (
      <div className="min-h-dvh bg-v2-void [--v2-top-h:3.25rem] [--v2-dock-h:0px]">
        <TopBar {...topBar} />
        <Views view={view} />
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 bg-v2-void pb-10 text-v2-ink">
      <Section title="B1 · top bar">
        <TopBar {...topBar} />
        <TopBar {...topBar} works={works({ alloy: 60, crystal: 12, deuterium: 0 }, { ripe: false })} />
        <TopBar {...topBar} works={works({ alloy: 0, crystal: 0, deuterium: 0 }, { ripe: false })} />
        <TopBar
          {...topBar}
          stock={{ ...topBar.stock, alloy: { value: 20_000, cap: 20_000, safe: 6_000 }, crystal: { value: 184_000, cap: 250_000, safe: 60_000 } }}
          works={works({ alloy: 4_000, crystal: 9_000, deuterium: 0 }, { stopped: ['crystal'], noRoom: ['alloy'] })}
        />
        {/* The bell and the chat, low on the galaxy's right (owner, 2026-11-14). */}
        <div className="flex justify-end gap-2 px-3">
          <SignalBell unseen={0} urgent={false} onOpen={noop} />
          <ChatChip unread={0} onOpen={noop} />
        </div>
        <div className="flex justify-end gap-2 px-3">
          <SignalBell unseen={12} urgent onOpen={noop} />
          <ChatChip unread={3} onOpen={noop} />
        </div>
        <StatusLine {...statusLine} shield={{ until: NOW + 7 * 60 * MIN, kind: 'NEWCOMER' }} />
        <StatusLine {...statusLine} world={{ capital: false, name: 'Hollow' }} shield={{ until: NOW + 50 * 60 * MIN, kind: 'RECOVERY' }} recoveryUntil={NOW + 50 * 60 * MIN} />
        <StatusLine {...statusLine} world={{ capital: true, name: 'Kestrel-12' }} signalUntil={NOW + 95 * MIN} vacationUntil={NOW + 40 * 60 * MIN} />
        <StatusLine {...statusLine} newcomerUntil={NOW + 47 * MIN + 12_000} shield={{ until: NOW + 72 * 60 * MIN, kind: 'NEWCOMER' }} />
        <StatusLine {...statusLine} newcomerUntil={NOW + 8 * MIN + 30_000} signalUntil={NOW + 50 * MIN} />
      </Section>

      <Section title="B2 · now line">
        <GalleryNow entries={nowEntries({ now: NOW, threads: [thread('incoming', 4.2), thread('transfer', 9)], runs: [], builds: [], research: [], events: [], shieldUntil: null })} now={NOW} />
        <GalleryNow entries={nowEntries({ now: NOW, threads: [thread('fleet', 18, { leg: 'outbound', fleet: { DART: 12 } })], runs: [], builds: construction, research: [], events: [], shieldUntil: null })} now={NOW} />
        {/* F0.9: a planned maintenance window in its last three hours, then while under way. */}
        <GalleryNow entries={nowEntries({ now: NOW, threads: [thread('fleet', 18, { leg: 'outbound', fleet: { DART: 12 } })], runs: [], builds: [], research: [], events: [], shieldUntil: null,
          maintenance: { startsAt: new Date(NOW + 134 * 60_000), endsAt: new Date(NOW + 179 * 60_000) } })} now={NOW} />
        <GalleryNow entries={nowEntries({ now: NOW, threads: [], runs: [], builds: [], research: [], events: [], shieldUntil: null,
          maintenance: { startsAt: new Date(NOW - 10 * 60_000), endsAt: new Date(NOW + 35 * 60_000) } })} now={NOW} />
      </Section>

      <div className="flex flex-col gap-5 px-3">
        <Section title="B12 · queue lanes">
          <QueueLane label="Construction" orders={construction} now={NOW} onOpen={noop} />
          <QueueLane label="Yard" orders={yard} now={NOW} onOpen={noop} />
        </Section>

        <Section title="B5 · force ruler + B6 matchup">
          <ForceRuler power={powerOf([30_000, 32_000], [17_000, 26_000])} theirs={reading} escape={{ verdict: 'STAND' }}>
            <MatchupLine wing={{ DART: 40 }} reading={{ kind: 'RANGES', shares: { LANCE: { low: 50, high: 70 }, BULWARK: { low: 20, high: 40 }, SKIRMISHER: { low: 0, high: 20 } } }} />
          </ForceRuler>
          <ForceRuler power={powerOf([60_000, 64_000], [14_000, 19_000])} theirs={reading} escape={{ verdict: 'RUN' }} />
          <ForceRuler power={powerOf([14_000, 15_000], [12_000, 22_000])} theirs={reading} escape={{ verdict: 'STAND' }} />
          <ForceRuler power={powerOf([9_000, 9_000], [21_000, 21_000])} theirs={{ source: 'Telescope', ageMinutes: null }} />
          <ForceRuler power={powerOf([30_000, 30_000], [1, 1])} theirs={null} onProbe={noop} />
          <ForceRuler power={null} theirs={reading} />
        </Section>

        <Section title="B6 · matchup readings">
          <MatchupLine wing={{}} reading={{ kind: 'SHARES', shares: { LANCE: 60, BULWARK: 30, SKIRMISHER: 10 } }} />
          <MatchupLine wing={{}} reading={{ kind: 'EVEN' }} />
          <MatchupLine wing={{}} reading={{ kind: 'UNREAD' }} />
        </Section>

        <Section title="B7 · clarity and age">
          <div className="flex flex-wrap gap-3">
            {(['FULL', 'CLEAR', 'INTERMITTENT', 'DEGRADED', 'BLIND'] as const).map((state) => (
              <ClarityMark key={state} state={state} />
            ))}
          </div>
          <div className="flex items-end gap-3">
            {[5, 120, 600, 3_000].map((minutes) => (
              <div key={minutes} className="flex flex-col items-center gap-1">
                <AgedThumb src={PLANET} alt="Kestrel" ageMinutes={minutes} className="size-14" />
                <AgeStamp minutes={minutes} />
              </div>
            ))}
            <div className="flex flex-col items-center gap-1">
              <AgedThumb src={PLANET} alt="Hollow" clarity="BLIND" className="size-14" />
              <ClarityMark state="BLIND" />
            </div>
          </div>
        </Section>

        <Section title="B8 · class emblems · B9 hold">
          <div className="flex items-center gap-3 text-v2-ink-2">
            {(['SKIRMISHER', 'BULWARK', 'LANCE', 'SUPPORT'] as const).map((cls) => (
              <ClassEmblem key={cls} cls={cls} className="size-5" />
            ))}
          </div>
          <HoldButton label="Launch 74 ships" onCommit={noop} />
          <HoldButton label="Fire the Death Star" onCommit={noop} tone="hostile" />
          <HoldButton label="Launch" onCommit={noop} disabledReason="Not enough Deuterium: 240 short" />
        </Section>

        <Section title="segmented">
          <Segmented
            label="Bell"
            value="signals"
            onChange={noop}
            options={[
              { id: 'signals', label: 'Signals' },
              { id: 'chronicle', label: 'Chronicle' },
              { id: 'chat', label: 'Chat', dot: true, dotLabel: '4 unread' },
            ]}
          />
        </Section>
      </div>

      <Section title="B3 · context slot">
        <div className="relative h-44">
          <ContextSlot {...slotBase} threats={[thread('incoming', 9)]} />
        </div>
        <div className="relative h-40">
          <ContextSlot
            {...slotBase}
            events={[{ id: 'e1', kind: 'ASTEROID_SHOWER', startsAt: at(-60), endsAt: at(30), asteroidSpawnMultiplier: 2 }]}
          />
        </div>
        <div className="relative h-52">
          <ContextSlot
            {...slotBase}
            suggestion={{
              id: 'undefended',
              kind: 'threat',
              title: 'This world has no ground defence',
              detail: '456 is exposed to raids. Build Thorns or Bastions for permanent defence.',
              action: { label: 'Build defence', screen: 'planet', group: 'defend' },
              weight: 820,
            }}
          />
        </div>
        <div className="relative h-14">
          <ContextSlot {...slotBase} selected threats={[thread('incoming', 9), thread('incoming', 20)]} />
        </div>
      </Section>

      <Section title="view chip">
        <div className="flex gap-2 px-3">
          <ViewChip layersOn onOpen={noop} />
          <ViewChip layersOn={false} onOpen={noop} />
        </div>
      </Section>

      <Section title="B4 · dock">
        <Dock active="galaxy" badges={quiet} onSelect={noop} />
        <Dock active="fleet" badges={{ base: true, raided: 2, signals: 1, fleet: { airborne: 3, progress: 0.4 }, intel: 2, clan: 12 }} onSelect={noop} />
      </Section>
    </div>
  );
}

/** The whole battle report as a reader opens it (O6): the scene, then everything under it. */
function GalleryReportDoor({ defending }: { defending: boolean }) {
  const [client] = useState(() => {
    const next = new QueryClient();
    const round = (n: number, over: Record<string, unknown> = {}) => ({
      round: n, attackerDamage: 800, defenderDamage: 300, shieldAbsorbed: 0, shieldBreakerDamage: 0,
      attackerLosses: { DART: 3 }, defenderLosses: { PIKE: 6 }, ...over,
    });
    next.setQueryData(keys.reports, reportsSchema.parse({ rivals: [], reports: [{
      kind: 'BATTLE', id: 'r-raid', missionId: 'm-raid', at: new Date(NOW - 20 * MIN).toISOString(),
      grade: 'PARTIAL', attacking: !defending, opponentName: 'VEX', opponentPlanet: 'Kestrel', opponentPlanetId: 'p-kestrel',
      yourPlanet: 'Bellwether', yourPlanetId: 'p-1', neutral: false, rounds: [round(1), round(2), round(3, { attackerLosses: {}, defenderLosses: { BASTION: 2 } })],
      yourFleet: { DART: 23, TALON: 19, RAMPART: 10, COURIER: 8 }, yourLosses: { DART: 6, TALON: 1 },
      theirFleet: defending ? { VIPER: 22 } : {}, theirLosses: { PIKE: 12, BASTION: 2 },
      lootAlloy: 3_100, lootCrystal: 1_000, lootDeuterium: 240, dominion: 120,
      dominionBreakdown: { ruleVersion: 7, lootValue: 4_580, enemyPermanentLossValue: 9_200, ownPermanentLossValue: 4_100, rawExchange: 9_680 },
      shieldAbsorbed: 0, cargoLimited: true, defenceSalvage: {}, disruptedMinutes: 0, wreckValue: 5_200, fuelPaid: 320,
      yourDamage: [{ hull: 'TALON', count: 1, damageBp: 3400 }],
      salvage: { alloy: 600, crystal: 240, deuterium: 0 },
      attackerClan: { id: 'c-1', name: 'Halo Watch', tag: 'HALO' }, defenderClan: { id: 'c-2', name: 'Nova Pact', tag: 'NOVA' },
    }] }));
    return next;
  });
  return (
    <QueryClientProvider client={client}>
      <BattleReportDoor missionId="m-raid" onClose={noop} onUnavailable={noop} onAttackAgain={noop} onFocusPlanet={noop} />
    </QueryClientProvider>
  );
}
