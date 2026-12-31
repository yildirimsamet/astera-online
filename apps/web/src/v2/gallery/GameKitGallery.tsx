/**
 * THE GAME KIT GALLERY (direction B, owner 2026-11-11). Development only.
 *
 * `?view=ui-kit` lays every part out; the other views compose them into the screens a
 * player meets, so the kit is judged as a whole UI and not as loose parts:
 * `ui-kit-launch` (`&layout=bay` for the slider row), `ui-kit-base`, `ui-kit-hud`,
 * `ui-kit-list`, `ui-kit-report`, `ui-kit-gems` (`&gems=80` for another pack). `ui-kit-standard` holds the standard's open decisions.
 * Colours only through `--gk-*` tokens (test/game-ui/tokens.test.ts).
 */
import '../../game-ui/game-ui.css';
import type { HonorBenefitTier, HullClass } from '@astera/rules';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActionRow, ActionTile, Banner, BottomNav, CLAN_LEVEL_ART, LevelStars, MenuTile, ShopTile, SiteRow, SiteTag, TileGrid, CargoBar, Chip, ClanEmblem, ClanLevelBadge, CoachMark, ContextCard, ContextStrip, CostLine, CountBadge, CutPlate, DropGroup, DropPanel, PickRow, Tally, NewsList, NewsRow, Dialog, Dot, Emblem, EmptyState, GainStat, GameButton, GameHold,
  FLAG_IDS, FreeSlot, GameTabs, Glyph, HonorBadge, InfoPeek, LanguagePicker, LevelBadge, Lever, ListRow, LockBadge, Medallion, MultiplierBadge, Plate, ProgressBar, QueueSlot, RangeBars,
  BattleBanner, BattleResult, BattleScore, DeployBand, DustCurtain, FloatWord, HaulList, PickLine, TroopCard, ResourceHud, SkillBar, SkillButton, SkillPick, RewardPod, RoundButton, SectionTag, StatusChip, SheetFrame, Slider, SpendBar, StatPlaque, StoreGauge, TextField, Timer, TimerPlate, TimerRow, Toggle, UnitBay, UnitCard, WorldCard,
  BayCard, GemDelivery, GOAL_STAMP_MS, RewardTrack, GoalCard, POD_ART, Well, ART_ICONS, ArtIcon, DOCK_ART, GLYPH_IDS, artIconSrc, type FlagId, type HudResource, FactGrid, FitCard, FitStage, ForceBalance, PartCard, PartRow, PortraitTile, ShipCard, StatBar, UnitStage,
} from '../../game-ui/index.js';
import type { Language } from '../../i18n/languages.js';
import { full } from '../../lib/format.js';
import { haptic } from '../../lib/haptics.js';
import { playSound } from '../../lib/sound.js';
import { countdown } from '../../lib/time.js';
import { CAPSULE_ART, PART_ART, PART_TINT, itemArt } from '../../v2base/art.js';
import { pillIcon } from '../../v2base/flyResource.js';
import { holdGems, releaseGems, useLandedGems } from '../../v2base/gemsLanding.js';
import { shipArt } from '../../v2base/kitModels.js';
import { BUILDING_ART, HULL_ART, RESOURCE_ART, STAT_ART, V2_ART, planetArt } from '../../ui/assets.js';
import { ATMOSPHERE } from '../../ui/atmosphere.js';
import type { BuildOrderView } from '../../api/schemas.js';
import { Outline } from '../hud/Outline.js';
import { TopBar } from '../hud/TopBar.js';
import { UpgradeRow } from '../../ui/UpgradeRow.js';
import { StarField } from '../kit/StarField.js';
import { Unreachable, Waiting } from '../../ui/kit/Surface.js';
import { StandardGallery } from './StandardGallery.js';

export const KIT_VIEWS = ['ui-kit', 'ui-kit-launch', 'ui-kit-base', 'ui-kit-hud', 'ui-kit-list', 'ui-kit-report', 'ui-kit-gems', 'ui-kit-standard'] as const;
export type KitView = typeof KIT_VIEWS[number];
export const isKitView = (view: string): view is KitView => (KIT_VIEWS as readonly string[]).includes(view);

const query = (name: string): string | null => new URLSearchParams(window.location.search).get(name);

const number = new Intl.NumberFormat('tr', { maximumFractionDigits: 1 });
const fmt = (value: number): string => number.format(value);
const art = (path: string | null): string => path ?? '';
const HAND = '/assets/images/general/tutorial-hand-icon.png';
const TARGET_ART = planetArt('tharsis');
const HOME_ART = planetArt('kestrel-12');

/** A phone-width page over the galaxy: every composed screen sits on the same ground. */
function Screen({ children, sky = true }: { children: ReactNode; sky?: boolean }) {
  return (
    <div className="gk gk-screen">
      {sky && <StarField className="absolute inset-0" />}
      {children}
    </div>
  );
}

export function GameKitGallery({ view, layout }: { view: KitView; layout?: 'cards' | 'bay' }) {
  const chosenLayout = layout ?? (query('layout') === 'bay' ? 'bay' : 'cards');
  if (view === 'ui-kit') return <Catalog />;
  if (view === 'ui-kit-standard') return <Screen sky={false}><StandardGallery /></Screen>;
  return (
    <Screen>
      {view === 'ui-kit-launch' && <LaunchScreen layout={chosenLayout} />}
      {view === 'ui-kit-base' && <BaseScreen />}
      {view === 'ui-kit-hud' && <HudScreen />}
      {view === 'ui-kit-list' && <ListScreen />}
      {view === 'ui-kit-report' && <ReportScreen />}
      {view === 'ui-kit-gems' && <GemsScreen />}
    </Screen>
  );
}

/* ── the launch: the moment the kit is built around ─────────────────────────── */

interface Ship {
  id: 'DART' | 'PIKE' | 'RAMPART' | 'COURIER';
  name: string;
  cls: HullClass;
  home: number;
  start: number;
  /** Against the target's main class (Lance); null for a ship that does not fight. */
  mult: number | null;
  power: number;
  cargo: number;
  fuel: number;
}

const SHIPS: readonly Ship[] = [
  { id: 'DART', name: 'Ok', cls: 'SKIRMISHER', home: 52, start: 24, mult: 0.625, power: 0.5, cargo: 0.5, fuel: 2.8 },
  { id: 'PIKE', name: 'Kargı', cls: 'LANCE', home: 20, start: 8, mult: 1, power: 1.4, cargo: 0.25, fuel: 3.4 },
  { id: 'RAMPART', name: 'Sur', cls: 'BULWARK', home: 12, start: 4, mult: 1.6, power: 1.2, cargo: 0.15, fuel: 4.2 },
  { id: 'COURIER', name: 'Kurye', cls: 'SUPPORT', home: 17, start: 3, mult: null, power: 0, cargo: 0.7, fuel: 3 },
];
const PACES = [
  { id: 'full', label: 'Tam hız', minutes: 12, fuel: 1 },
  { id: '75', label: '%75', minutes: 16, fuel: 0.7 },
  { id: '50', label: '%50', minutes: 24, fuel: 0.45 },
] as const;
const FUEL_STOCK = 860;
const LOOT = { low: 13, high: 17 };
const NOW_MINUTES = 12 * 60 + 28;
const clock = (minutes: number): string =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

type Fleet = Record<Ship['id'], number>;
const START: Fleet = { DART: 24, PIKE: 8, RAMPART: 4, COURIER: 3 };

function LaunchScreen({ layout }: { layout: 'cards' | 'bay' }) {
  const [fleet, setFleet] = useState<Fleet>(START);
  const [pace, setPace] = useState<string>('full');
  const [escort, setEscort] = useState(true);
  const [picked, setPicked] = useState<Ship['id']>('DART');
  const [sent, setSent] = useState(0);
  const setShip = (id: Ship['id'], value: number): void => { setFleet((now) => ({ ...now, [id]: value })); };

  const total = SHIPS.reduce((sum, ship) => sum + fleet[ship.id], 0);
  const homeTotal = SHIPS.reduce((sum, ship) => sum + ship.home, 0);
  const power = SHIPS.reduce((sum, ship) => sum + fleet[ship.id] * ship.power * (ship.mult ?? 0), 0);
  const cargo = SHIPS.reduce((sum, ship) => sum + fleet[ship.id] * ship.cargo, 0);
  const speed = PACES.find((item) => item.id === pace) ?? PACES[0];
  const fuel = Math.round(SHIPS.reduce((sum, ship) => sum + fleet[ship.id] * ship.fuel, 0) * speed.fuel);
  const out = speed.minutes * 2 + 1;
  const covers = cargo >= LOOT.high;
  const pickedShip = SHIPS.find((ship) => ship.id === picked);

  useEffect(() => {
    if (sent === 0) return undefined;
    const done = window.setTimeout(() => { setSent(0); }, 2600);
    return () => { window.clearTimeout(done); };
  }, [sent]);

  return (
    <>
      <img className="gk-scene__target" src={TARGET_ART} alt="" />
      {sent > 0 && (
        <div className="gk-scene__toast">
          <Banner variant="toast" tone="good" glyph="rocket" title={`Filo yolda · ${fmt(total)} gemi`} body={`Tharsis’e varış ${clock(NOW_MINUTES + speed.minutes)}`} />
        </div>
      )}
      <SheetFrame
        className="gk-scene__sheet"
        tone="hostile"
        art={TARGET_ART}
        eyebrow="Akın · Sable’ın kolonisi"
        title="Tharsis"
        meta={<><span className="gk-pill gk-pill--warn">Denk hedef</span><span className="gk-sub inline-flex items-center gap-1"><Glyph id="clock" />3 sa önce görüldü</span></>}
        onClose={() => undefined}
        footer={(
          <GameHold weight="reversible"
            label="SALDIR"
            detail={`${fmt(total)} gemi`}
            glyph="attack"
            commitSound="launch"
            disabledReason={total === 0 ? 'En az bir gemi seç' : null}
            onCommit={() => { haptic('warp'); setSent((n) => n + 1); }}
          />
        )}
      >
        <Plate className="grid gap-2 p-2.5">
          <SectionTag aside={<span className="gk-sub">son keşif 3 sa önce</span>}>Güç</SectionTag>
          <RangeBars
            mine={{ low: power * 0.92, high: power * 1.08 }}
            theirs={{ low: 21, high: null }}
            mineLabel="Sen"
            theirsLabel="Onlar"
            mineText={`${fmt(Math.round(power * 0.92))}–${fmt(Math.round(power * 1.08))}K`}
            theirsText="21K+"
          />
          <InfoPeek
            lead={<Emblem cls="LANCE" hostile />}
            fact="Hedef Mızrak ağırlıklı"
            rule="Sur, Mızrak’ı ×1,6 vurur. Akıncı (Ok) Mızrak’a karşı ×0,625 kalır. Kargı denk vurur."
          />
        </Plate>

        <div className="mt-3">
          <SectionTag aside={<span className="gk-display gk-num">{fmt(total)}<span className="gk-sub"> / {fmt(homeTotal)}</span></span>}>Filo</SectionTag>
        </div>
        {layout === 'cards' ? (
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {SHIPS.map((ship) => (
              <UnitCard
                key={ship.id}
                name={ship.name}
                art={art(HULL_ART[ship.id])}
                cls={ship.cls}
                {...(ship.mult === null ? {} : { badge: <MultiplierBadge value={ship.mult} /> })}
                home={ship.home}
                chosen={fleet[ship.id]}
                onChange={(next) => { setShip(ship.id, next); }}
                {...(ship.id === 'COURIER' ? { extra: `+${fmt(fleet.COURIER * ship.cargo)}K kargo` } : {})}
              />
            ))}
          </div>
        ) : (
          <Plate className="mt-1.5 grid gap-2 p-2">
            <div className="grid grid-cols-4 gap-1.5">
              {SHIPS.map((ship) => (
                <UnitBay
                  key={ship.id}
                  name={ship.name}
                  art={art(HULL_ART[ship.id])}
                  cls={ship.cls}
                  multiplier={ship.mult}
                  home={ship.home}
                  chosen={fleet[ship.id]}
                  selected={picked === ship.id}
                  onSelect={() => { setPicked(ship.id); }}
                />
              ))}
            </div>
            {pickedShip && <Slider label={pickedShip.name} value={fleet[pickedShip.id]} max={pickedShip.home} onChange={(next) => { setShip(pickedShip.id, next); }} />}
          </Plate>
        )}

        <Plate className="mt-3 grid gap-2.5 p-2.5">
          <Lever label="Hız" options={PACES.map(({ id, label }) => ({ id, label }))} value={pace} onChange={setPace} note="Yavaş uçuş yakıt kazandırır, dönüşü geciktirir" />
          <Toggle checked={escort} onChange={setEscort} label="Komutan eşliği" sub="Komutan gemin filoya eşlik eder, savaşa girmez" />
          <SpendBar spend={fuel} stock={FUEL_STOCK} label="Yakıt" art={RESOURCE_ART.deuterium} text={`−${fmt(fuel)} / ${fmt(FUEL_STOCK)}`} />
        </Plate>

        <div className="mt-3 grid grid-cols-2 gap-1.5">
          <StatPlaque glyph="clock" label="Varış" value={`${String(speed.minutes)} dk`} sub={clock(NOW_MINUTES + speed.minutes)} />
          <StatPlaque glyph="back_home" label="Dönüş" value={clock(NOW_MINUTES + out)} sub={`dışarıda ${String(out)} dk`} />
          <div className="col-span-2">
            <StatPlaque glyph="crate" label="Kargo" value={`${fmt(cargo)}K`} sub={covers ? `ganimetin tamamı sığar · ~${String(LOOT.low)}–${String(LOOT.high)}K` : `ganimet ~${String(LOOT.low)}–${String(LOOT.high)}K · bir kısmı kalabilir`} tone={covers ? 'good' : 'warn'}>
              <CargoBar capacity={cargo} loot={LOOT} />
            </StatPlaque>
          </div>
          <StatPlaque glyph="bay" label="Uçuş yuvası" value="2 / 3" sub="bu sefer 1" />
          <StatPlaque glyph="shield" label="Evde kalan" value={fmt(homeTotal - total)} sub="gemi üssü korur" />
        </div>

        <div className="mt-3">
          <Banner variant="strip" tone="warn" title={`Kestrel-12 ${String(out)} dk savunmasız`} body="Filo dönene kadar evde yalnız kalan gemiler savunur." />
        </div>
      </SheetFrame>
    </>
  );
}

/* ── the base: a building that is worth raising ─────────────────────────────── */

const UNLOCKS = [
  { id: 'VIPER', name: 'Engerek', cls: 'SKIRMISHER' },
  { id: 'TALON', name: 'Pençe', cls: 'LANCE' },
  { id: 'STRONGHOLD', name: 'Hisar', cls: 'BULWARK' },
  { id: 'SENTINEL', name: 'Nöbetçi', cls: 'BULWARK' },
  { id: 'WAYFARER', name: 'Seyyah', cls: 'SUPPORT' },
] as const;

function BaseScreen() {
  const [building, setBuilding] = useState(false);
  return (
    <>
      <img className="gk-scene__target" src={HOME_ART} alt="" />
      <SheetFrame
        className="gk-scene__sheet gk-scene__sheet--short"
        tone="self"
        art={art(BUILDING_ART.SHIPYARD)}
        eyebrow="Kestrel-12 · Üs"
        title="Tersane"
        meta={<><LevelBadge level={1} /><Glyph id="next" /><LevelBadge level={2} /><span className="gk-sub">Yeni gemileri açar</span></>}
        onClose={() => undefined}
        footer={building ? (
          <div className="grid grid-cols-[1fr_auto] items-center gap-2">
            <div className="grid gap-1">
              <span className="gk-label">Tersane 2 yapılıyor</span>
              <ProgressBar value={12} max={160} tone="good" text="2 sa 28 dk" label="Tersane 2" />
            </div>
            <GameButton tone="self" size="sm" glyph="speed" onPress={() => undefined}>Hızlandır</GameButton>
          </div>
        ) : (
          <GameButton tone="action" size="lg" wide glyph="up" detail="2 sa 40 dk" onPress={() => { playSound('weld'); haptic('commit'); setBuilding(true); }}>
            YÜKSELT
          </GameButton>
        )}
      >
        <CutPlate tone="self" className="grid gap-2 p-2.5">
          <SectionTag aside={<span className="gk-sub">Tersane 2</span>}>Açılacak gemiler</SectionTag>
          <div className="grid grid-cols-5 gap-1">
            {UNLOCKS.map((ship) => (
              <div key={ship.id} className="gk-unlock gk-well">
                <span className="gk-unlock__class"><Emblem cls={ship.cls} /></span>
                <img className="gk-unlock__art" src={art(HULL_ART[ship.id])} alt="" />
                <span className="gk-unlock__name">{ship.name}</span>
              </div>
            ))}
          </div>
          <p className="gk-sub">Bu gemiler Tersane 2 ile senin olur: daha hızlı akıncılar, daha ağır kalkanlar.</p>
        </CutPlate>
        <Plate className="mt-3 grid gap-2.5 p-2.5">
          <SectionTag>Bedel</SectionTag>
          <SpendBar spend={2400} stock={9800} label="Alaşım" art={RESOURCE_ART.alloy} text="2,4K / 9,8K" />
          <SpendBar spend={900} stock={2100} label="Kristal" art={RESOURCE_ART.crystal} text="900 / 2,1K" />
        </Plate>
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          <StatPlaque glyph="clock" label="Süre" value="2 sa 40 dk" sub="inşaat yuvası 1 / 1" />
          <StatPlaque glyph="star" label="Sonraki" value="Tersane 3" sub="Kristal yetmiyor" tone="warn" />
        </div>
      </SheetFrame>
    </>
  );
}

/* ── the HUD: the world a player opens the game into ────────────────────────── */

const HUD: readonly HudResource[] = [
  { id: 'alloy', art: RESOURCE_ART.alloy, amount: '9,8K', rate: '+2,2K', store: 0.62, tone: 'alloy', label: 'Alaşım 9.840 / 16.000' },
  { id: 'crystal', art: RESOURCE_ART.crystal, amount: '2,1K', rate: '+640', store: 1, tone: 'crystal', label: 'Kristal 2.140 / 2.140' },
  { id: 'deut', art: RESOURCE_ART.deuterium, amount: '860', rate: '+180', store: 0.3, tone: 'deut', label: 'Döteryum 860 / 2.800' },
];

/**
 * THE TOP BAR'S PARTS (G1-b): each pill the press for its store — green waiting to be
 * collected and breathing, yellow a gap to close, quiet while little waits — the share a
 * raid cannot take as a notch, a place kept for a resource not in use yet; the commander's
 * medallion at the end of the bar (owner 2026-11-14); the bell and the chat as they sit
 * together on the galaxy — a press on the bell here brings news, and it swings; the gift's
 * painting; effects that answer a press.
 */
function TopBarParts() {
  const [flight, setFlight] = useState<number | undefined>(undefined);
  const [news, setNews] = useState(3);
  const collect = (): void => { setFlight(Date.now()); window.setTimeout(() => { setFlight(undefined); }, 1_200); };
  const alloy: HudResource = { id: 'alloy', art: RESOURCE_ART.alloy, amount: '12.400', store: 0.62, safe: 0.25, pool: { text: '+2,2K', tone: 'good' }, ripe: true, tone: 'alloy', label: 'Alaşım 12.400 / 20.000 · atölyede +2.200 · Topla', onPress: collect, ...(flight === undefined ? {} : { flight }) };
  const crystal: HudResource = { id: 'crystal', art: RESOURCE_ART.crystal, amount: '2.140', store: 1, safe: 0.25, pool: { text: '+640', tone: 'warn' }, tone: 'crystal', label: 'Kristal dolu 2.140 / 2.140 · atölyede +640 · Depoda yer yok', onPress: () => undefined };
  const deut: HudResource = { id: 'deut', art: RESOURCE_ART.deuterium, amount: '860', store: 0.3, pool: { text: '+12', tone: 'quiet' }, tone: 'deut', label: 'Döteryum 860 / 2.800 · atölyede +12', onPress: () => undefined };
  const medal = <Medallion initials="YI" label="Komutan Yıldırım · menü" onPress={() => undefined} />;
  return (
    <>
      <div className="gk-hudbar"><div className="min-w-0 flex-1"><ResourceHud items={[alloy, crystal, deut]} /></div>{medal}</div>
      <div className="gk-hudbar"><div className="min-w-0 flex-1"><ResourceHud items={[alloy, crystal, { ...deut, hidden: true }]} /></div>{medal}</div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <RoundButton art={artIconSrc('hud-bell')} label={`Sinyaller · ${String(news)} okunmamış`} count={news} onPress={() => { setNews((n) => n + 1); }} />
        <RoundButton art={artIconSrc('hud-chat')} label="Sohbet · 2 okunmamış" count={2} onPress={() => undefined} />
        <RoundButton art={artIconSrc('hud-bell')} label="Sinyaller · saldırı geliyor" count={1} urgent onPress={() => undefined} />
        <RoundButton art={artIconSrc('hud-chat')} label="Sohbet" onPress={() => undefined} />
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <RoundButton art={artIconSrc('gift')} label="Ödüller · 7 hazır" count={7} onPress={() => undefined} />
        <RoundButton art={artIconSrc('menu-shop')} label="Mağaza" onPress={() => undefined} />
        <StatusChip glyph="shield" tone="info" label="Yeni komutan kalkanı" value="2 g 6 sa" onPress={() => undefined} />
        <StatusChip glyph="up" tone="info" label="Toparlanma üretimi" value="×1,5" until="5 sa" onPress={() => undefined} />
        <StatusChip glyph="up" tone="good" label="Sinyal üretimi" value="×2" until="3 sa" onPress={() => undefined} />
        <StatusChip glyph="timed" tone="info" label="Tatil" value="Tatil" until="18.11 21:00" onPress={() => undefined} />
      </div>
    </>
  );
}

/**
 * THE TIMERS (G1-c, 2026-11-14): the one timer that matters most as a plate under the top
 * bar — an enemy's in red, yours in your colour, a warning in amber, a ring with no arc where
 * the whole is not known — and the rows of the board one tap under it.
 */
function TimerParts() {
  const noop = (): undefined => undefined;
  return (
    <>
      <div className="grid justify-items-start gap-2">
        <TimerPlate tone="hostile" glyph="siren" remaining={252} total={1_800} time="4:12" title="Saldırı → Kestrel" detail="Görüşte · 39 gemi" more={3} live label="En acil sayaç" onPress={noop} />
        <TimerPlate tone="self" glyph="rocket" remaining={1_500} total={3_600} time="25 dk" title="Filon → Tharsis" detail="12 gemi" label="En acil sayaç" onPress={noop} />
        <TimerPlate tone="warn" glyph="warn" remaining={0} total={0} time="6 sa 40 dk" title="Sessiz Uzay’a geçiş" detail="Bir yapım, araştırma ya da saldırı başlat" label="En acil sayaç" onPress={noop} />
        <TimerPlate tone="self" glyph="up" remaining={110} total={3_600} time="1:50" title="Alaşım Rafinerisi 12 · çok uzun bir yapı adı" detail="İş bitiyor" more={1} label="En acil sayaç" onPress={noop} />
      </div>
      <ul className="gk-tlist">
        <li><TimerRow tone="hostile" glyph="siren" remaining={252} total={1_800} title="Saldırı → Kestrel" detail="Görüşte · 39 gemi" time="4 dk 12 sn" at="12:44’te" onPress={noop} /></li>
        <li><TimerRow tone="self" glyph="rocket" remaining={1_500} total={3_600} title="Filon → Tharsis" detail="12 gemi" time="25 dk" at="13:05’te" onPress={noop} /></li>
        <li><TimerRow tone="self" glyph="mine" remaining={300} total={1_200} title="Sondaların → Göktaşı" detail="2 sonda" time="5 dk" at="12:45’te" onPress={noop} /></li>
        <li><TimerRow tone="self" glyph="up" remaining={110} total={3_600} title="Alaşım Rafinerisi 12" detail="İş bitiyor" time="1 dk 50 sn" at="12:42’de" /></li>
        <li><TimerRow tone="self" glyph="up" remaining={0} total={0} title="Depo 4" detail="Öndeki bitince başlar" waiting="Sırada" /></li>
        <li><TimerRow tone="warn" glyph="settings" remaining={0} total={0} title="Bakım 03:00–03:30" detail="Bu sırada saldırı inmez" time="14 sa 20 dk" at="03:00’te" /></li>
      </ul>
    </>
  );
}

/** The card at the foot of the galaxy (G1-d): an attack, an event, a suggestion, and the suggestion folded. */
function ContextParts() {
  const noop = (): undefined => undefined;
  return (
    <div className="grid gap-2">
      <ContextCard
        tone="hostile" glyph="siren" eyebrow="Gelen saldırı" title="Geliyor → Kestrel"
        timer={{ remaining: 540, total: 600, text: '9 dk 00 sn sonra iner' }}
        actions={<GameButton tone="danger" size="sm" glyph="shield" onPress={noop}>Savunmayı hazırla</GameButton>}
        tools={<RoundButton small glyph="eye" label="Ona bak" onPress={noop} />}
        dismissLabel="Kapat" onDismiss={noop}
      >
        Görüşte · 39 gemi
      </ContextCard>
      <ContextCard
        tone="hostile" inline glyph="attack" eyebrow="Filon hedefin üstünde" title="Thistle-263"
        timer={{ remaining: 265, total: 300, text: '4 dk 25 sn' }}
        actions={<GameButton tone="action" size="sm" heavy glyph="attack" onPress={noop}>Saldır</GameButton>}
        tools={<RoundButton small glyph="eye" label="Bak" onPress={noop} />}
        dismissLabel="Kapat" onDismiss={noop}
      />
      <ContextCard tone="self" inline glyph="attack" art={TARGET_ART} eyebrow="Filon kendisi saldırdı" title="Thistle-263"
        actions={<GameButton tone="action" size="sm" heavy onPress={noop}>Sonuca bak</GameButton>} dismissLabel="Kapat" onDismiss={noop}
      >
        <span className="gk-ccard__outcome" data-won="true"><LevelStars level={2} max={3} /><b className="gk-num">%64</b></span>
      </ContextCard>
      <ContextCard tone="self" glyph="asteroid" eyebrow="Galaksi olayı" title="Asteroid yağmuru" timer={{ remaining: 1_800, total: 5_400 }} dismissLabel="Kapat" onDismiss={noop}>
        Oluşma ×2 · 30 dk 00 sn kaldı
      </ContextCard>
      <ContextCard
        tone="self" glyph="target" eyebrow="Fırsat" title="456 toplanamıyor"
        actions={<GameButton tone="self" size="sm" onPress={noop}>Harca</GameButton>}
        dismissLabel="Kapat" onDismiss={noop} foldLabel="Gizle" onFold={noop}
      >
        456 işlikte bekliyor; depo dolu.
      </ContextCard>
      <ContextStrip tone="hostile" glyph="warn" eyebrow="Tehdit" title="Bu dünyanın yer savunması yok" label="Göster" onPress={noop} />
    </div>
  );
}

/** The finder at the galaxy's top right (G1-d2): counts in their colours, the list one drops, the lit view. */
function FinderParts() {
  const [open, setOpen] = useState(true);
  const noop = (): undefined => undefined;
  return (
    <div className="grid justify-items-end gap-1">
      <div className="flex flex-wrap justify-end gap-x-1">
        <Tally glyph="asteroid" paint="crystal" value="12" label="12 kaya" />
        <Tally glyph="pirate" paint="hostile" value="3" label="3 korsan" />
        <Tally glyph="debris" paint="alloy" value="30" label="30 enkaz" onPress={noop} />
        <Tally glyph="colony" paint="warn" value="2" label="2 karakol" onPress={noop} />
        <Tally glyph="star" paint="deut" value="8" label="8 anıt" expanded={open} onPress={() => { setOpen((now) => !now); }} />
      </div>
      <div className="relative h-[234px] w-full">
        {/* A zero-high anchor: the panel drops from the counts' foot, as it does in the game. */}
        <div className="absolute inset-x-0 top-0 h-0">
        {open && (
          <DropPanel id="kit-finder" label="8 anıt" title="8 anıt" paint="deut">
            <li><DropGroup tone="hostile">Zor</DropGroup><PickRow glyph="target" tone="hostile" index="05" title="Kadim Gözlemevi" detail="4,0K uzaklık" onPress={noop} /></li>
            <li><PickRow glyph="attack" tone="hostile" art="/assets/v2base/icons/COMMAND_CENTER_2.webp" title="Kaptan" detail="Komuta Merkezi 5 · 0 kupa" onPress={noop} /></li>
            <li><PickRow glyph="target" tone="hostile" index="07" title="Terk Edilmiş İstasyon" detail="6,2K uzaklık" onPress={noop} /></li>
            <li><DropGroup tone="self">Kolay</DropGroup><PickRow glyph="target" tone="self" index="01" title="Parçalanmış Dünya Gemisi" detail="2,1K uzaklık" onPress={noop} /></li>
          </DropPanel>
        )}
        </div>
        <div className="absolute left-0 top-0 grid gap-1">
          <RoundButton art={artIconSrc('hud-home')} label="Dünyana uç" onPress={noop} />
          <RoundButton art={artIconSrc('hud-view')} label="Görünüm" lit onPress={noop} />
        </div>
      </div>
    </div>
  );
}

/** The news (G1-e): what is true now, then what happened; lit while new, ground by outcome. */
function NewsParts() {
  const noop = (): undefined => undefined;
  const open = { label: 'İlgili raporu aç', onPress: noop };
  return (
    <div className="grid gap-1">
      <NewsList title="Şu anda">
        <li><NewsRow glyph="timed" tone="alloy" fresh open={{ label: 'Atölye durdu', onPress: noop }}><strong>Atölye durdu</strong> · Atölye dolu. Toplayana dek üretim saatte 1,2K'da duruyor.</NewsRow></li>
      </NewsList>
      <NewsList title="Neler oldu">
        <li><NewsRow glyph="attack" tone="hostile" outcome="loss" fresh age="35 dk önce" open={open}
          tool={<RoundButton small glyph="target" label="Haritada göster: Sable" onPress={noop} />}><strong>Sable</strong> · Akın yedin · −1,1K gitti · 3 birlik kayıp</NewsRow></li>
        <li><NewsRow glyph="attack" tone="good" outcome="win" age="1 sa 20 dk önce" open={open}><strong>Kestrel-12</strong> üzerinde KESİN · +3,1K alaşım · 2 gemi kayıp</NewsRow></li>
        <li><NewsRow glyph="star" tone="info" banner="Galaksi olayı" age="3 sa önce" open={open}>Galakside asteroid yağmuru başladı.</NewsRow></li>
        <li><NewsRow glyph="zoom" tone="warn" age="4 sa 20 dk önce" open={open}>Tarama yakalandı <span className="gk-num">×3</span></NewsRow></li>
      </NewsList>
    </div>
  );
}

/** The menu's tiles (G1-f2): a call across the row, a place with news, the store, a warning. */
function MenuParts() {
  const noop = (): undefined => undefined;
  return (
    <div className="grid gap-2">
      <TileGrid>
        <MenuTile tile="return" wide tone="self" glyph="recall" art={ATMOSPHERE.galaxyAccount.src} artAt={ATMOSPHERE.galaxyAccount.position}
          label="Galaksiye dön" hint="Sessiz Uzay’dan çık" status="Sessiz Uzay’dan çık, eski yerine dön" onPress={noop} />
      </TileGrid>
      <TileGrid>
        <MenuTile tile="leaderboard" glyph="ranking" art={ATMOSPHERE.commander.src} artAt={ATMOSPHERE.commander.position} label="Liderlik tablosu" hint="Dominion ve Onur" onPress={noop} />
        <MenuTile tile="rewards" glyph="crate" art={ATMOSPHERE.rewards.src} artAt={ATMOSPHERE.rewards.position} label="Ödüller" hint="Topla" news={{ count: 3, said: '3 ödül hazır' }} onPress={noop} />
        <MenuTile tile="shop" tone="premium" glyph="star" art="/assets/images/cosmetics/shop-showcase-static.webp" artAt="60% 45%" label="Mağaza" hint="Görünümler" onPress={noop} />
        <MenuTile tile="inventory" glyph="bay" art={ATMOSPHERE.inventory.src} artAt={ATMOSPHERE.inventory.position} label="Envanter" hint="Sahip oldukların" onPress={noop} />
        <MenuTile tile="center" wide tone="warn" glyph="bell" art={ATMOSPHERE.notificationCenter.src} artAt={ATMOSPHERE.notificationCenter.position}
          label="Bildirim Merkezi" hint="Saldırı uyarısı" status="Saldırı uyarısı gitmez: döteryum ekle." badge="Kasa boş" onPress={noop} />
      </TileGrid>
      {/* v2 base shop (4.4c): a tile to buy, and one the Command Center has not unlocked. */}
      <TileGrid>
        <SiteRow art="/assets/v2base/icons/COMMAND_CENTER_1.webp" title="Komuta Merkezi" sub="Seviye 4 → 5" progress={0.4} time="2 sa 10 dk" action={<GameButton tone="self" size="sm" onPress={noop}>Bitir</GameButton>} onPress={noop} />
        <SiteRow art="/assets/v2base/icons/ALLOY_REFINERY_2.webp" title="Alaşım Rafinerisi" sub="Seviye 4 → 5" count={5} price={<CostLine cost={{ alloy: 0, crystal: 5000 }} />} onPress={noop} />
        <SiteTag kind="collect" resource="alloy" label="Topla: 500 alaşım" onPress={noop} />
        <SiteTag kind="collect" resource="crystal" full label="Topla: 1.000 kristal, Dolu" onPress={noop} />
        <SiteTag kind="note" text="Seviye 5!" />
        <SiteTag kind="gain" resource="gem" amount="+3" label="+3 elmas" />
        <SiteTag kind="blocked" resource="alloy" text="Depo dolu" />
        <SiteTag kind="alert" text="Dolu" />
        <SiteTag kind="idle" glyph="rocket" text="Boşta" />
        <SiteTag kind="boost" text="Üretim +%10" />
        <SiteTag kind="title" name="Tabya Kulesi" level="Seviye 4" />
        <SiteTag kind="job" progress={0.4} time="5 sa 59 dk" label="Yükseltiliyor" />
        <SiteTag kind="job" progress={0.7} time="2 dk" label="Araştırılıyor" glyph="flask" />
<ShopTile tile="SWARM" art={shipArt('SWARM')} name="Sürü · Sv 1" count="Orduda 5" facts={[{ glyph: 'shield', label: 'Dayanıklılık', value: '225', gain: '+45' }, { glyph: 'attack', label: 'Saniyede hasar', value: '45' }]}
          info={{ label: 'Bilgi: Sürü', onPress: noop }} cost={<CostLine cost={{ alloy: 0, crystal: 200 }} />} onPress={noop} />
        <ShopTile tile="ALLOY_STORAGE" art="/assets/v2base/icons/ALLOY_STORAGE.webp" name="Alaşım Deposu" count="0/1"
          cost={<CostLine cost={{ alloy: 300, crystal: 0 }} />} onPress={noop} />
        <ShopTile tile="gems-1200" family="gem" scene art="/assets/v2base/ui/gems/gems-1200.webp" name="Elmas kesesi" facts={[{ art: V2_ART.gem, label: 'Elmas', value: '1.200' }]}
          cost={<span className="gk-num">₺159</span>} costLabel="₺159" onPress={noop} />
        <ActionRow title="Tershane (5. seviye)">
          <ActionTile art={V2_ART.info} label="Bilgi" onPress={noop} />
          <ActionTile art={V2_ART.upgrade} label="Yükselt" cost={<CostLine cost={{ alloy: 250000, crystal: 0 }} />} onPress={noop} />
          <ActionTile art={V2_ART.army} label="Ordu" news={2} onPress={noop} />
        </ActionRow>
        <div className="flex gap-2">
          <ActionTile size="corner" art={artIconSrc(DOCK_ART.galaxy)} tone="self" label="Galaksi" onPress={noop} />
          <ActionTile size="corner" art={V2_ART.build} tone="action" label="İnşa Et" news={7} onPress={noop} />
          <StatusChip glyph="star" art={V2_ART.trophy} tone="info" label="Kupa" value="1.240" />
        </div>
        <GoalParts />
        <ActionRow title="Tabya Kulesi (2. seviye)" note="Komuta Merkezi 3 gerekir" timer={{ remaining: 40, total: 100, text: '4 sa 10 dk' }}>
          <ActionTile glyph="speed" tone="good" label="Bitir" cost={<CostLine cost={{ alloy: 0, crystal: 0, gem: 42 }} />} onPress={noop} />
          <ActionTile glyph="row" label="Sırayı seç" lit onPress={noop} />
        </ActionRow>
        <WorldCard tone="hostile" art="/assets/v2base/icons/COMMAND_CENTER.webp" title="Kestrel" sub="5. seviye üs" onDismiss={noop} dismissLabel="Kapat"
          facts={[{ art: V2_ART.trophy, label: 'Kupa 1.240', value: '1.240' }, { glyph: 'clock', label: 'Uçuş 5 dk', value: '5 dk' }]}
          actions={<><GameButton tone="steel" glyph="eye" onPress={noop}>Sonda</GameButton><GameButton tone="danger" heavy glyph="attack" onPress={noop}>Saldır</GameButton></>}>
          <p>Sonda gönder: ganimetini ve silahlarını gör</p>
        </WorldCard>
        <BattleDemo />
        <GainStat glyph="shield" label="Dayanıklılık" now="4.600" gain="+900" from={0.45} to={0.55} />
        <ShopTile tile="MORTAR" art="/assets/v2base/icons/MORTAR.webp" name="Plazma Havanı" count="0/0"
          cost={<CostLine cost={{ alloy: 8000, crystal: 0 }} />} locked="Komuta Merkezi 3" onPress={noop} />
      </TileGrid>
    </div>
  );
}

/** The base's next goal in every state, at the width the 350 px base leaves it; a press on the first one stamps it. */
function GoalParts() {
  const { t } = useTranslation();
  const [stamped, setStamped] = useState(false);
  const noop = (): undefined => undefined;
  const tag = t('base2.goal.tag');
  const site = (type: 'LAUNCH_PAD' | 'ALLOY_STORAGE' | 'CRYSTAL_STORAGE') => ({ tag, art: itemArt(type), title: t('base2.goal.build', { name: t(`base2.items.${type}`) }) });
  const spoken = (title: string): string => `${tag}: ${title}`;
  return (
    <div className="col-span-full grid gap-2" data-goal-parts style={{ width: 218 }}>
      <GoalCard {...site('LAUNCH_PAD')} line={t('base2.goal.why.LAUNCH_PAD')} stamped={stamped} spoken={spoken(site('LAUNCH_PAD').title)}
        onPress={() => { setStamped(true); window.setTimeout(() => { setStamped(false); }, GOAL_STAMP_MS); }} />
      {/* A title on two lines, as German has them: the card grows, nothing is cut. */}
      <div lang="de"><GoalCard tag="Nächstes Ziel" art={itemArt('ALLOY_REFINERY')} title="Legierungsraffinerie bauen" line="Produziert Legierung" spoken="Nächstes Ziel: Legierungsraffinerie bauen" onPress={noop} /></div>
      <GoalCard {...site('ALLOY_STORAGE')} fill={0.64} spoken={spoken(site('ALLOY_STORAGE').title)} onPress={noop}
        line={<span className="gk-goal__part"><img src={RESOURCE_ART.crystal} alt="" /><span><b>640</b> / 1.000</span></span>} />
      <GoalCard {...site('LAUNCH_PAD')} line={t('base2.goal.drones', { time: countdown(45_000) })} spoken={spoken(site('LAUNCH_PAD').title)} onPress={noop} />
      <GoalCard {...site('CRYSTAL_STORAGE')} title={t('base2.items.CRYSTAL_STORAGE')} line={`${t('base2.builder.first')}: ${countdown(45_000)}`} fill={0.4} spoken={spoken(t('base2.items.CRYSTAL_STORAGE'))} onPress={noop} />
      <GoalCard tag={tag} title={t('base2.goal.reward')} tone="action" art={POD_ART.closed} line={<CostLine cost={{ alloy: 1500, crystal: 1500, gem: 5 }} />} spoken={spoken(t('base2.goal.reward'))} onPress={noop} />
      {/* The day's jobs: one half done, and one finished whose reward waits. */}
      <GoalCard tag={t('base2.goal.today')} title={t('rewards.daily.quests.MINE')} art="/assets/ui/icons/cos-miner.webp" fill={0.5} spoken={t('rewards.daily.quests.MINE')} onPress={noop}
        line={<><span className="gk-goal__part">{t('rewards.progressCount', { have: 1, need: 2 })}</span><CostLine cost={{ alloy: 3600, crystal: 3600 }} /></>} />
      <GoalCard tag={t('base2.goal.today')} title={t('base2.goal.reward')} tone="action" art={POD_ART.closed} line={<CostLine cost={{ alloy: 0, crystal: 0, deuterium: 15 }} />} spoken={t('base2.goal.reward')} onPress={noop} />
      <GoalCard tone="hostile" tag={t('base2.revenge.tag')} title={t('base2.revenge.took', { name: 'Kerem', amount: full(12_400) })} line={t('base2.revenge.left', { time: countdown(34_800_000) })} art={planetArt('gallery')}
        spoken={t('base2.revenge.tag')} onPress={noop} />
      <GoalCard {...site('LAUNCH_PAD')} line={t('base2.goal.why.LAUNCH_PAD')} stamped spoken={spoken(site('LAUNCH_PAD').title)} onPress={noop} />
    </div>
  );
}

/** The return story's lines (C1): what happened, what it came to, and the door each row is. */
function ReturnParts() {
  const noop = (): undefined => undefined;
  return (
    <div className="grid gap-3">
      <NewsList label="Sen yokken">
        <li><NewsRow glyph="target" tone="hostile" fresh detail="Biri senin resmini çıkarıyor." open={{ label: 'Radarı aç', onPress: noop, shown: true }}><strong>2 tarama seni buldu</strong></NewsRow></li>
        <li><NewsRow glyph="shield" tone="good" outcome="win" fresh detail="Hattı tutarken 3 birlik kayıp" open={{ label: 'Raporu aç', onPress: noop, shown: true }}><strong>Savunma tuttu</strong></NewsRow></li>
        <li><NewsRow glyph="eye" tone="info" fresh detail="NOVA · Dönüş ~12:20 · Teleskop gördü" open={{ label: 'Dosyayı aç', onPress: noop, shown: true }}><strong>Orin filosu dışarıda</strong></NewsRow></li>
      </NewsList>
      <Banner variant="strip" tone="warn" glyph="repair" role={null} title="Thistle-88" body="Sadakat %50 · 2 arıza duruyor"
        action={<GameButton tone="steel" size="sm" glyph="repair" onPress={noop}>Onar</GameButton>} />
    </div>
  );
}

/** The desk outline (G1-g2) full: an attack coming, flights both ways, a lane at work and idle ones. */
function DeskParts() {
  const noop = (): undefined => undefined;
  const now = Date.parse('2026-11-14T12:00:00Z');
  const min = 60_000;
  const order = (id: string, subject: string, from: number, to: number): BuildOrderView => ({
    id, queue: 'CONSTRUCTION', slot: 0, kind: 'BUILDING', subject, count: 1,
    startedAt: new Date(now + from * min), finishesAt: new Date(now + to * min), cost: { alloy: 300, crystal: 100, deuterium: 0 },
  });
  return (
    <div className="h-[684px]">
      <Outline
        now={now}
        worlds={[
          { id: 'p-1', name: 'Kestrel', capital: true, active: true, ships: 39, away: 12, threats: 1 },
          { id: 'p-2', name: 'Vega', capital: false, active: false, ships: 0, away: 0, threats: 0 },
        ]}
        flights={[
          { key: 'a', title: 'Saldırı → Kestrel', detail: 'Sable · 24 gemi', arrival: now + 4 * min + 12_000, incoming: true, engages: false, mark: 'incoming', span: { from: now - 8 * min, to: now + 4 * min } },
          { key: 'b', title: 'Filon → Tharsis', detail: '12 gemi', arrival: now + 25 * min, leg: 'outbound', incoming: false, engages: true, mark: 'fleet', span: { from: now - 5 * min, to: now + 25 * min }, focus: { kind: 'thread', key: 'b' } },
          { key: 'c', title: 'Sondaların dönüyor', detail: '2 sonda', arrival: now + 40 * min, leg: 'return', incoming: false, engages: false, mark: 'mining', span: { from: now - 10 * min, to: now + 40 * min } },
        ]}
        queues={[
          { worldId: null, world: null, lane: 'research', orders: [] },
          { worldId: 'p-1', world: 'Kestrel', lane: 'construction', orders: [order('o-1', 'REFINERY', -10, 12), order('o-2', 'EXTRACTOR', 12, 40)] },
          { worldId: 'p-1', world: 'Kestrel', lane: 'yard', orders: [] },
          { worldId: 'p-2', world: 'Vega', lane: 'construction', orders: [] },
          { worldId: 'p-2', world: 'Vega', lane: 'yard', orders: [] },
        ]}
        onWorld={noop}
        onFlight={noop}
        onQueue={noop}
      />
    </div>
  );
}

function HudScreen() {
  const [tab, setTab] = useState('galaxy');
  return (
    <div className="gk-scene">
      <ResourceHud items={HUD} end={<Medallion initials="YI" label="Komutan · menü" onPress={() => undefined} />} />
      <div className="gk-scene__rail">
        <TimerPlate tone="hostile" glyph="siren" remaining={7 * 60} total={12 * 60} time="7:00" title="Akın · Tharsis" detail="39 gemi · varış 12:40" more={1} live label="En acil sayaç" onPress={() => undefined} />
      </div>
      <div className="gk-scene__world">
        <img className="gk-scene__planet" src={HOME_ART} alt="" />
        <span className="gk-scene__name gk-display gk-outlined">KESTREL-12</span>
        <span className="gk-pill gk-pill--self"><Glyph id="shield" />Başkent · korunuyor</span>
      </div>
      <div className="gk-scene__toast gk-scene__toast--low">
        <Banner variant="toast" tone="good" glyph="crate" title="Filo döndü" body="+15,2K ganimet ambara indi" />
      </div>
      <div className="gk-scene__nav">
        <CoachMark x={50} y={10} hand={HAND} step="2/3" text="Filon hazır: hedef seçmek için Filo’ya dokun" />
        {/* Over the galaxy the game's bar lets the scene through (owner, 2026-09-24). */}
        <BottomNav
          label="Ana menü"
          value={tab}
          onChange={setTab}
          clear
          items={[
            { id: 'galaxy', label: 'Galaksi', art: artIconSrc(DOCK_ART.galaxy) },
            { id: 'base', label: 'Üs', art: artIconSrc(DOCK_ART.base), warn: true },
            { id: 'fleet', label: 'Filo', art: artIconSrc(DOCK_ART.fleet), tally: 2, progress: 0.4 },
            { id: 'intel', label: 'İstihbarat', art: artIconSrc(DOCK_ART.intel), badge: 3 },
            { id: 'clan', label: 'Klan', art: artIconSrc(DOCK_ART.clan), locked: 'Tersane 2 ile açılır' },
          ]}
        />
      </div>
    </div>
  );
}

/* ── a paid gem pack arrives (owner 2026-12-23) ─────────────────────────────── */

function GemsScreen() {
  const { t } = useTranslation();
  const gems = Number(query('gems') ?? 2_500);
  const [round, setRound] = useState(1);
  const [open, setOpen] = useState(true);
  const held = useLandedGems(297 + round * gems);
  useEffect(() => { if (open) holdGems(gems); }, [open, gems]);
  return (
    <div className="gk-scene">
      <TopBar stock={{ alloy: { value: 8_200, cap: 40_000 }, crystal: { value: 3_100, cap: 20_000 }, deuterium: { value: 240, cap: 2_000 } }}
        gems={held} commander={{ initials: 'YI', name: 'Yıldırım' }} onGems={() => undefined} onResource={() => undefined} onCommander={() => undefined} />
      <div className="gk-scene__world">
        <GameButton tone="steel" glyph="refresh" onPress={() => { setRound((n) => n + 1); setOpen(true); }}>Yeniden getir</GameButton>
      </div>
      {open && (
        <GemDelivery gems={gems} title={t('skins.boughtTitle')} pack={t('skins.pack-gems-2500')} line={t('skins.boughtLine')} unit={t('skins.gemsTab')} action={t('skins.boughtCollect')}
          counter={() => pillIcon('gem')} onCollect={() => undefined} onLand={releaseGems} onDone={() => { setOpen(false); }} />
      )}
    </div>
  );
}

/* ── the ladder ─────────────────────────────────────────────────────────────── */

const LADDER = [
  { name: 'Vargas', crest: 'VG', sub: 'Kızıl Kanat · 3 koloni', value: '48.210' },
  { name: 'Ilyra', crest: 'IL', sub: 'Kuzey Yayı · 3 koloni', value: '41.905' },
  { name: 'Okan', crest: 'OK', sub: 'Kızıl Kanat · 2 koloni', value: '39.660' },
  { name: 'Mirae', crest: 'MI', sub: 'Yalnız · 2 koloni', value: '31.004' },
  { name: 'Sable', crest: 'SA', sub: 'Kuzey Yayı · 2 koloni', value: '28.740' },
  { name: 'Teodor', crest: 'TE', sub: 'Yalnız · 1 koloni', value: '22.118' },
  { name: 'Sen', crest: 'SN', sub: 'Kestrel-12 · 1 koloni', value: '19.552', me: true },
  { name: 'Hale', crest: 'HA', sub: 'Kızıl Kanat · 1 koloni', value: '17.230' },
];

function ListScreen() {
  const [tab, setTab] = useState('honor');
  return (
    <SheetFrame
      className="gk-scene__sheet gk-scene__sheet--tall"
      art="/assets/images/clan/perk-banner.webp"
      eyebrow="Sezon 18 · 4 gün kaldı"
      title="Sıralama"
      meta={<span className="gk-sub">İlk üç sezon sonunda anıta yazılır</span>}
      onClose={() => undefined}
      footer={<ListRow rank={7} crest="SN" name="Sen" sub="6. sıraya 2.566 Onur" value="19.552" me onPress={() => undefined} />}
    >
      <GameTabs
        label="Sıralama türü"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'honor', label: 'Onur' },
          { id: 'dominion', label: 'Hakimiyet', badge: 1 },
          { id: 'clan', label: 'Klan', locked: 'Bir klana katıl' },
        ]}
      />
      <div className="mt-2 grid gap-1">
        {LADDER.map((row, index) => (
          <ListRow key={row.name} rank={index + 1} crest={row.crest} name={row.name} sub={row.sub} value={row.value} me={row.me === true} onPress={() => undefined} />
        ))}
      </div>
    </SheetFrame>
  );
}

/* ── the report: the outcome a player comes back for ────────────────────────── */

function ReportScreen() {
  const [claimed, setClaimed] = useState(false);
  return (
    <>
      <img className="gk-scene__target gk-scene__target--centre" src={TARGET_ART} alt="" />
      <Dialog
        ribbon="ZAFER"
        tone="good"
        rays
        actions={claimed ? (
          <Banner variant="block" tone="good" title="Ganimet ambara indi" body="Kestrel-12 · +15,2K" />
        ) : (
          <>
            <GameButton tone="action" size="lg" wide glyph="crate" onPress={() => { playSound('crate'); haptic('commit'); setClaimed(true); }}>GANİMETİ AL</GameButton>
            <GameButton tone="ghost" size="sm" wide onPress={() => undefined}>Savaş raporunu aç</GameButton>
          </>
        )}
      >
        <div className="grid justify-items-center gap-1 text-center">
          <span className="gk-display gk-outlined" style={{ fontSize: 'var(--gk-t-title)' }}>Tharsis düştü</span>
          <span className="gk-sub">Sable’ın filosu geri çekildi · 12:40</span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          <Loot art={RESOURCE_ART.alloy} value="+8,4K" label="Alaşım" />
          <Loot art={RESOURCE_ART.crystal} value="+4,1K" label="Kristal" />
          <Loot art={RESOURCE_ART.deuterium} value="+2,7K" label="Döteryum" />
        </div>
        <Well className="mt-2 grid grid-cols-[auto_1fr_auto] items-center gap-2 px-2 py-1.5">
          <Emblem cls="SKIRMISHER" />
          <span className="gk-sub">Kayıp: 6 Ok · 1 Kargı</span>
          <span className="gk-display gk-num gk-tone-hostile">−7</span>
        </Well>
        <div className="mt-2">
          <Banner variant="strip" tone="info" glyph="star" title="Yeni istihbarat" body="Sable’ın iki kolonisi haritada belirdi" />
        </div>
      </Dialog>
    </>
  );
}

function Loot({ art: src, value, label }: { art: string; value: string; label: string }) {
  return (
    <div className="gk-loot gk-well" role="group" aria-label={`${label} ${value}`}>
      <img className="gk-loot__art" src={src} alt="" />
      <span className="gk-display gk-num gk-outlined gk-tone-good">{value}</span>
    </div>
  );
}

/** The arrival curtain inside a box (its transform holds the fixed layer); press to land again. */
function CurtainDemo() {
  const [round, setRound] = useState(0);
  return (
    <div className="grid gap-2">
      <div className="gk-well relative h-[240px] overflow-hidden" style={{ transform: 'translateZ(0)', background: 'url(/assets/v2base/art/GROUND_FIELD.webp) center / 240px' }}>
        <DustCurtain key={round} ready />
      </div>
      <div className="flex justify-center">
        <GameButton tone="steel" size="sm" glyph="refresh" onPress={() => { setRound((n) => n + 1); }}>Yeniden in</GameButton>
      </div>
    </div>
  );
}

/** The battle's readouts: the rack (one spent), the score, the haul, and the word that says why not. */
function BattleDemo() {
  const [chosen, setChosen] = useState<number | null>(0);
  const [word, setWord] = useState<{ id: number; text: string } | null>(null);
  const [power, setPower] = useState<string | null>(null);
  const [taken, setTaken] = useState(1);
  return (
    <div className="gk-well grid gap-2 p-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {[0, 0.4, 1].map((fill) => (
          <HaulList key={fill} title={fill === 0 ? 'Alınabilecek' : 'Kargo'} cargo={{ fill, label: `Kargo roketi %${String(fill * 100)} dolu` }}
            rows={[{ art: RESOURCE_ART.alloy, label: 'Alaşım', value: '128.400' }, { art: RESOURCE_ART.crystal, label: 'Kristal', value: '96.250' }, { art: RESOURCE_ART.deuterium, label: 'Döteryum', value: '19' }]} />
        ))}
        <BattleScore percent={66} stars={2} caption="Yıkım" label="%66 yıkım, 3 yıldızdan 2" />
      </div>
      <FloatWord word={word} />
      <BattleBanner banner={{ id: 1, text: 'Meydan kazanıldı' }} />
      <BattleBanner banner={{ id: 2, text: 'Komuta Merkezi yıkıldı', star: 2 }} />
      <PickLine text={chosen === null ? null : `${SHIP_ROW[chosen]!.name} · Seviye ${String(chosen + 1)} · ×${String(SHIP_ROW[chosen]!.left)} kaldı`} />
      <SkillBar label="Kapsüller">
        {CAPSULE_ROW.map((cap) => (
          <SkillButton key={cap.name} name={cap.name} art={CAPSULE_ART[cap.type].art} accent={CAPSULE_ART[cap.type].color} left={cap.left}
            selected={power === cap.type} onSelect={() => { setPower((was) => (was === cap.type ? null : cap.type)); }} />
        ))}
      </SkillBar>
      <DeployBand groups={[
        SHIP_ROW.map((ship, i) => (
          <TroopCard key={ship.name} name={ship.name} art={shipArt(ship.type)} left={ship.left} level={i + 1} levelLabel={`Seviye ${String(i + 1)}`} selected={chosen === i}
            onSelect={() => { setChosen(i); setWord((w) => ({ id: (w?.id ?? 0) + 1, text: 'Binaya bu kadar yakına inilmez' })); }} />
        )),
      ]} />
      <SkillPick name="Öfke" effect="Alandaki gemiler 10 sn daha hızlı ve sert vurur" art={CAPSULE_ART.RAGE.art} accent={CAPSULE_ART.RAGE.color}
        have={3} chosen={taken} onChange={setTaken} />
    </div>
  );
}

/** The band's demo row: five ships (the third is spent), then two capsules (owner 2026-12-06). */
const SHIP_ROW = [
  { name: 'Sürü', type: 'SWARM', left: 12 },
  { name: 'Nişancı', type: 'SNIPER', left: 4 },
  { name: 'EMP', type: 'EMP', left: 0 },
  { name: 'Kalkan', type: 'SHIELD', left: 4 },
  { name: 'Bombacı', type: 'BOMBER', left: 4 },
] as const;
const CAPSULE_ROW = [{ name: 'Öfke', type: 'RAGE', left: 1 }, { name: 'Tamir', type: 'MEND', left: 1 }] as const;

/** The end of a battle, held inside a box (its own transform keeps the fixed overlay in it); press to replay. */
function ResultDemo() {
  const [round, setRound] = useState(0);
  const [win, setWin] = useState(true);
  const tr = (n: number) => n.toLocaleString('tr-TR');
  return (
    <div className="grid gap-2">
      <div className="gk-well relative h-[640px] overflow-hidden" style={{ transform: 'translateZ(0)' }}>
        <BattleResult key={round} tone={win ? 'win' : 'loss'} title={win ? 'Zafer' : 'Yenilgi'} stars={win ? 2 : 0} starsLabel={win ? '3 yıldızdan 2' : '3 yıldızdan 0'}
          detail={win ? '%66 yıkım' : '%31 yıkım'}
          rows={win ? [
            { art: RESOURCE_ART.alloy, label: 'Alaşım', value: 128_400, format: tr, warn: 'Depo dolu. Ganimet üste inmeden yer açmazsan kaybolur.', of: { value: 200_000, text: tr(200_000), tone: 'alloy' } },
            { art: RESOURCE_ART.crystal, label: 'Kristal', value: 96_250, format: tr, of: { value: 200_000, text: tr(200_000), tone: 'crystal' } },
            { art: RESOURCE_ART.deuterium, label: 'Döteryum', value: 19, format: tr, warn: 'Depoya 10 sığar. Ganimet üste inmeden yer açmazsan gerisi kaybolur.', of: { value: 150, text: '150', tone: 'deut' } },
            { art: V2_ART.trophy, label: 'Kupa', value: 14, format: (n) => `+${String(n)}`, tone: 'good' },
          ] : [{ art: V2_ART.trophy, label: 'Kupa', value: 9, format: (n) => `−${String(n)}`, tone: 'bad' }]} cargo="Kargo"
          {...(win ? { note: 'Filo ganimetle 2 dk 10 sn sonra üste' } : {})}
          ships={{ title: 'Filo', hint: 'Gemiye dokun: ne yaptığını gör', list: [{ art: shipArt('SWARM'), label: 'Sürü: 12 gönderildi, 5 kayıp', used: 12, lost: 5, best: true, onOpen: () => undefined }, { art: shipArt('SNIPER'), label: 'Nişancı: 4 gönderildi, 0 kayıp', used: 4, lost: 0, onOpen: () => undefined }] }}
          action={{ label: 'Üsse dön', onPress: () => { setRound((n) => n + 1); } }} />
      </div>
      <div className="flex justify-center gap-2">
        <GameButton tone="steel" size="sm" glyph="refresh" onPress={() => { setRound((n) => n + 1); }}>Yeniden</GameButton>
        <GameButton tone="steel" size="sm" onPress={() => { setWin(!win); setRound((n) => n + 1); }}>{win ? 'Yenilgi' : 'Zafer'}</GameButton>
      </div>
    </div>
  );
}

/** The pod as a reward screen would hold it; "close again" plays the moment once more. */
function PodDemo() {
  const [round, setRound] = useState(0);
  const [opened, setOpened] = useState(false);
  return (
    <div className="gk-well grid gap-2 pb-3">
      <RewardPod key={round} label="Kapsülü aç" onOpen={() => { setOpened(true); }}>
        <div className="grid w-full grid-cols-3 gap-1.5 px-2.5">
          <Loot art={RESOURCE_ART.alloy} value="+500" label="Alaşım" />
          <Loot art={RESOURCE_ART.crystal} value="+250" label="Kristal" />
          <Loot art={RESOURCE_ART.deuterium} value="+120" label="Döteryum" />
        </div>
      </RewardPod>
      {opened && (
        <div className="flex justify-center">
          <GameButton tone="steel" size="sm" glyph="refresh" onPress={() => { setOpened(false); setRound((n) => n + 1); }}>Yeniden kapat</GameButton>
        </div>
      )}
    </div>
  );
}

/* ── the catalogue: every part, side by side ────────────────────────────────── */

const SWATCHES = [
  ['action', 'Eylem · tek ana hamle'], ['self', 'Sen · seçili'], ['hostile', 'Düşman · kayıp'], ['good', 'Kazanç'],
  ['warn', 'Risk (ikonla)'], ['info', 'Bilgi'], ['alloy', 'Alaşım'], ['crystal', 'Kristal'], ['deut', 'Döteryum'], ['gold', 'Altın · 1.'],
] as const;
const TYPE = [
  ['hero', 'Kahraman 30'], ['head', 'Başlık 24'], ['title', 'Unvan 19'], ['number', 'Sayı 18'],
  ['lead', 'Öne çıkan 16'], ['body', 'Gövde 14'], ['small', 'Küçük 13'], ['floor', 'Taban 12'],
] as const;
const HONOR_TIERS: readonly HonorBenefitTier[] = [-2, -1, 0, 1, 2];
const tierText = (tier: HonorBenefitTier): string => (tier > 0 ? `+${String(tier)}` : tier < 0 ? `−${String(-tier)}` : '0');
const CLAN_ROWS: readonly { rank: number; flag: FlagId | null; tag: string; name: string; members: number; level: number; honor: HonorBenefitTier }[] = [
  { rank: 1, flag: 'flag-sovereign', tag: 'ALT', name: 'Altın Taht', members: 28, level: 10, honor: 2 },
  { rank: 2, flag: 'flag-kraken', tag: 'DRN', name: 'Derin Kraken', members: 21, level: 7, honor: 1 },
  { rank: 3, flag: null, tag: 'KZL', name: 'Kızıl Kanat', members: 6, level: 2, honor: -1 },
];
const MENU_SAMPLES = [
  ['menu-reports', 'Raporlar'], ['menu-missions', 'Görevler'], ['menu-ranking', 'Sıralama'], ['menu-shop', 'Mağaza'],
] as const;
const GLYPH_SAMPLES = { eye: 'Keşif', colony: 'Koloni', recall: 'Geri çağır', escape: 'Kaçış', support: 'Destek', repair: 'Onarım' } as const;

function Catalog() {
  const [toggle, setToggle] = useState(true);
  const [lever, setLever] = useState('75');
  const [slider, setSlider] = useState(24);
  const [chosen, setChosen] = useState(8);
  const [tab, setTab] = useState('a');
  const [nav, setNav] = useState('base');
  const [name, setName] = useState('Kızıl Kanat');
  const [count, setCount] = useState(3);
  const [language, setLanguage] = useState<Language>('tr');
  const [rankUp, setRankUp] = useState(false);
  return (
    <Screen sky={false}>
      <div className="gk-catalog">
        <header className="grid gap-2">
          <h1 className="gk-display gk-outlined" style={{ fontSize: 'var(--gk-t-head)' }}>OYUN ARAYÜZ KİTİ</h1>
        </header>

        <Section title="Renk rolleri">
          <div className="grid grid-cols-2 gap-1.5">
            {SWATCHES.map(([id, label]) => (
              <span key={id} className="gk-swatch gk-well">
                <span className="gk-swatch__chip" style={{ background: `var(--gk-${id})` }} />
                <span className="gk-sub">{label}</span>
              </span>
            ))}
          </div>
        </Section>

        <Section title="Yazı ölçeği">
          {TYPE.map(([id, label]) => (
            <div key={id} className="flex items-baseline justify-between gap-2">
              <span className={id === 'body' || id === 'small' || id === 'floor' ? '' : 'gk-display gk-outlined'} style={{ fontSize: `var(--gk-t-${id})` }}>Filo yolda 39</span>
              <span className="gk-sub">{label}</span>
            </div>
          ))}
        </Section>

        <Section title="Butonlar">
          <GameButton tone="action" size="lg" wide glyph="rocket" detail="39 gemi · 12 dk" onPress={() => undefined}>GÖNDER</GameButton>
          <div className="grid grid-cols-2 gap-1.5">
            <GameButton tone="steel" onPress={() => undefined}>İptal</GameButton>
            <GameButton tone="self" glyph="check" onPress={() => undefined}>Seç</GameButton>
            <GameButton tone="danger" glyph="close" onPress={() => undefined}>Geri çağır</GameButton>
            <GameButton tone="ghost" onPress={() => undefined}>Sonra</GameButton>
            <GameButton tone="action" size="sm" cost={<><img src={RESOURCE_ART.alloy} alt="" className="size-4" />2,4K</>} onPress={() => undefined}>Kur</GameButton>
            <GameButton tone="steel" pending onPress={() => undefined}>Gönderiliyor</GameButton>
          </div>
          <GameButton tone="action" wide disabledReason="Kristal yetmiyor · 2,6K gerek" onPress={() => undefined}>Yükselt</GameButton>
          <div className="flex flex-wrap items-center gap-1">
            <RoundButton glyph="close" label="Kapat" onPress={() => undefined} />
            <RoundButton glyph="back" label="Geri" onPress={() => undefined} />
            <RoundButton glyph="help" label="Yardım" tone="self" onPress={() => undefined} />
            <RoundButton glyph="close" label="Sil" tone="danger" small onPress={() => undefined} />
            <Chip on onPress={() => undefined}>Tümü</Chip>
            <Chip onPress={() => undefined}>Akın</Chip>
          </div>
        </Section>

        <Section title="Basılı tut · kritik hamle">
          <GameHold weight="reversible" label="SALDIR" detail="39 gemi" glyph="attack" commitSound="launch" onCommit={() => undefined} />
          <GameHold weight="reversible" label="GERİ ÇAĞIR" detail={'dönüş 8\u00a0dk'} tone="danger" glyph="back_home" onCommit={() => undefined} />
          <GameHold weight="reversible" label="SALDIR" onCommit={() => undefined} disabledReason="Uçuş yuvası dolu · 12:40’ta açılır" />
        </Section>

        <Section title="Plakalar">
          <Plate bolts className="p-3"><span className="gk-sub">Metal plaka · cıvatalı</span></Plate>
          <div className="grid grid-cols-2 gap-1.5">
            <Plate edge="self" className="p-2.5"><span className="gk-sub">Seçili kenar</span></Plate>
            <Plate edge="hostile" className="p-2.5"><span className="gk-sub">Düşman kenarı</span></Plate>
            <CutPlate tone="self" className="p-2.5"><span className="gk-sub">Kesik köşe · sen</span></CutPlate>
            <CutPlate tone="hostile" className="p-2.5"><span className="gk-sub">Kesik köşe · düşman</span></CutPlate>
          </div>
          <Well className="p-2.5"><span className="gk-sub">Cam yuva: plakaya gömülü değer alanı</span></Well>
        </Section>

        <Section title="Bilgi parçaları · D1 (tam taslak: ?view=d1-draft)">
          <StatBar hue="hp" art={STAT_ART.hp} label="Dayanıklılık" value="90" gain="+18" now={90} next={108} max={180} />
          <StatBar hue="dps" art={STAT_ART.dps} label="Saniyede hasar" value="70" gain="+20" now={70} next={90} max={160} />
          <StatBar hue="time" art={STAT_ART.time} label="Süre" value="4 sa" now={1} next={null} max={1} maxed="Azami" />
          <UnitStage art={shipArt('BOMBER')} label="Bombacı"><LevelBadge level={2} /></UnitStage>
          <FactGrid facts={[{ label: 'Menzil', value: '3 kare' }, { label: 'Hangar yeri', value: '4' }, { label: 'Özellik', value: 'Bariyere 4 kat hasar verir', wide: true }]} />
          <div className="grid grid-cols-3 gap-1">
            <PortraitTile family="ships" art={shipArt('HUNTER')} name="Avcı" level={1} price={{ art: RESOURCE_ART.crystal, amount: '120K' }} onPress={() => undefined} />
            <PortraitTile family="ships" art={shipArt('BOMBER')} name="Bombacı" level={2} running="3 sa 12 dk" onPress={() => undefined} />
            <PortraitTile family="ships" art={shipArt('EMP')} name="EMP" locked="Komuta Merkezi 8" onPress={() => undefined} />
          </div>
          <div className="grid gap-2">
            <ForceBalance ours={0.5} theirs={0.5} label="Filon %50 · Savunma %50" />
            <ForceBalance ours={0.9} theirs={0.3} label="Filon %90 · Savunma %30" />
            <ForceBalance ours={0.2} theirs={0.8} label="Filon %20 · Savunma %80" />
          </div>
          <div className="gk-army-grid gk-army-grid--cards">
            <ShipCard ship="HUNTER" art={shipArt('HUNTER')} name="Avcı" role={{ label: 'Gemi avcısı', family: 'offence' }} overWalls={true} overWallsLabel="Surların üstünden uçar" level={3} levelLabel="Sv 3" count={2}
              stats={[{ glyph: 'hull', value: '120', label: 'Dayanıklılık' }, { glyph: 'attack', value: '14', label: 'Saniyede hasar', gain: '+2' }]} time={{ value: '0:30', label: 'Eğitim süresi' }}
              footer={{ kind: 'price', prices: [{ art: RESOURCE_ART.alloy, amount: '1.1K', short: false }, { art: RESOURCE_ART.crystal, amount: '1.1K', short: false }, { art: RESOURCE_ART.deuterium, amount: '4', short: false }], room: { value: '2', label: 'Hangar yeri 2' } }} state="ready" info={{ label: 'Bilgi', onPress: () => undefined }} onPress={() => undefined} />
            <ShipCard ship="BOMBER" art={shipArt('BOMBER')} name="Bombacı" role={{ label: 'Savunma avcısı', family: 'offence' }} overWalls={false} overWallsLabel="Surların üstünden uçar" level={3} levelLabel="Sv 3" count={2}
              stats={[{ glyph: 'hull', value: '120', label: 'Dayanıklılık' }, { glyph: 'attack', value: '14', label: 'Saniyede hasar', gain: '+2' }]} time={{ value: '0:30', label: 'Eğitim süresi' }}
              footer={{ kind: 'price', prices: [{ art: RESOURCE_ART.alloy, amount: '1.1K', short: false }, { art: RESOURCE_ART.crystal, amount: '1.1K', short: true }, { art: RESOURCE_ART.deuterium, amount: '4', short: false }], room: { value: '4', label: 'Hangar yeri 4' } }} state="short" info={{ label: 'Bilgi', onPress: () => undefined }} onPress={() => undefined} />
            <ShipCard ship="SHIELD" art={shipArt('SHIELD')} name="Kalkan" role={{ label: 'Ağır zırh', family: 'armour' }} overWalls={false} overWallsLabel="Surların üstünden uçar" level={3} levelLabel="Sv 3" count={2}
              stats={[{ glyph: 'hull', value: '120', label: 'Dayanıklılık' }, { glyph: 'attack', value: '14', label: 'Saniyede hasar', gain: '+2' }]} time={{ value: '0:30', label: 'Eğitim süresi' }}
              footer={{ kind: 'note', text: 'Yer yok', spoken: 'Hangarda yer yok', room: { value: '4', label: 'Hangar yeri 4' } }} state="full" parts={[{ kind: 'empty', label: 'Boş yuva', text: 'Parça tak', onPress: () => undefined }]} info={{ label: 'Bilgi', onPress: () => undefined }} onPress={() => undefined} />
            <ShipCard ship="EMP" art={shipArt('EMP')} name="EMP" role={{ label: 'Savunmayı susturur', family: 'control' }} overWalls={false} overWallsLabel="Surların üstünden uçar" level={3} levelLabel="Sv 3" count={0}
              stats={[{ glyph: 'hull', value: '120', label: 'Dayanıklılık' }, { glyph: 'attack', value: '14', label: 'Saniyede hasar', gain: '+2' }]} time={{ value: '0:30', label: 'Eğitim süresi' }}
              footer={{ kind: 'price', prices: [{ art: RESOURCE_ART.alloy, amount: '1.1K', short: false }, { art: RESOURCE_ART.crystal, amount: '1.1K', short: false }, { art: RESOURCE_ART.deuterium, amount: '4', short: false }], room: { value: '3', label: 'Hangar yeri 3' } }} state="locked" lock="Tersane 8" info={{ label: 'Bilgi', onPress: () => undefined }} onPress={() => undefined} />
            <ShipCard ship="REPAIR" art={shipArt('REPAIR')} name="Tamirci" role={{ label: 'Onarır', family: 'support' }} overWalls={false} overWallsLabel="Surların üstünden uçar" level={3} levelLabel="Sv 3" count={2}
              stats={[{ glyph: 'hull', value: '120', label: 'Dayanıklılık' }, { glyph: 'attack', value: '14', label: 'Saniyede hasar', gain: '+2' }]} time={{ value: '0:30', label: 'Eğitim süresi' }}
              footer={{ kind: 'running', text: '3:12' }} state="ready" info={{ label: 'Bilgi', onPress: () => undefined }} onPress={() => undefined} />
          </div>
          <div className="gk-part-grid">
            <PartCard part="POWER_CORE" art={PART_ART.POWER_CORE} tint={PART_TINT.POWER_CORE} name="Güç Çekirdeği" level={1} maxLevel={3} levelLabel="Sv 1" missing="Üretilmedi" effect="+%8 hasar" gain="%11"
              footer={{ kind: 'price', verb: 'Yükselt', art: RESOURCE_ART.crystal, amount: '12K', short: false }} time="30 dk" info={{ label: 'Bilgi', onPress: () => undefined }} onPress={() => undefined} />
            <PartCard part="FRACTURE_AMP" art={PART_ART.FRACTURE_AMP} tint={PART_TINT.FRACTURE_AMP} name="Çatlak Yükseltici" level={0} maxLevel={3} levelLabel="" missing="Üretilmedi" effect="Zırhı kırık hedefe +%18 hasar"
              footer={{ kind: 'price', verb: 'Üret', art: RESOURCE_ART.crystal, amount: '8K', short: false }} time="15 dk" info={{ label: 'Bilgi', onPress: () => undefined }} onPress={() => undefined} />
            <FitCard ship="BOMBER" art={shipArt('BOMBER')} name="Bombacı" count={2} label="Parça tak: Bombacı" onPress={() => undefined} slots={[{ kind: 'empty', label: 'Boş yuva', text: 'Parça tak', onPress: () => undefined }]} />
            <FitCard ship="HUNTER" art={shipArt('HUNTER')} name="Avcı" count={3} label="Parça tak: Avcı" onPress={() => undefined} slots={[{ kind: 'part', art: PART_ART.POWER_CORE, tint: PART_TINT.POWER_CORE, level: 2, label: 'Güç Çekirdeği, 2. seviye', text: 'Güç Çekirdeği', onPress: () => undefined }]} />
          </div>
          <FitStage art={shipArt('HUNTER')} chosen={1} stats={[{ glyph: 'heart', value: '272', label: 'Can', lit: true }, { glyph: 'attack', value: '53', label: 'Saniyede hasar' }]}
            slots={[{ kind: 'part', art: PART_ART.REINFORCED_HULL, tint: PART_TINT.REINFORCED_HULL, level: 1, label: 'Takviyeli Gövde, 1. seviye', onPress: () => undefined }, { kind: 'empty', label: 'Boş yuva', onPress: () => undefined }]} />
          <PartRow part="REINFORCED_HULL" art={PART_ART.REINFORCED_HULL} tint={PART_TINT.REINFORCED_HULL} name="Takviyeli Gövde" level={1} maxLevel={3} levelLabel="Sv 1" effect="+%10 can" worn="Takılı" info={{ label: 'Takviyeli Gövde bilgisi', onPress: () => undefined }} action={<GameButton size="sm" onPress={() => undefined}>Çıkar</GameButton>} />
          <PartRow part="DEATH_SHRAPNEL" art={PART_ART.DEATH_SHRAPNEL} name="Ölüm Şarapneli" level={0} maxLevel={3} levelLabel="" effect="Yok olurken yakındaki düşmanlara canının %12 kadarı şok hasarı" missing="Atölyede üretilir" />
        </Section>

        <Section title="Rozetler">
          <div className="flex flex-wrap items-center gap-2">
            <span className="relative inline-block size-10"><CountBadge value={count} /></span>
            <span className="relative inline-block size-10"><CountBadge value={0} /></span>
            <MultiplierBadge value={1.6} />
            <MultiplierBadge value={1} />
            <MultiplierBadge value={0.625} />
            <LevelBadge level={7} />
            <LockBadge reason="Tersane 2" />
            <span className="relative inline-block size-6"><Dot count={3} /></span>
            <GameButton tone="steel" size="sm" glyph="plus" onPress={() => { setCount((n) => n + 1); }}>Say</GameButton>
          </div>
          <div className="flex items-center gap-2">
            <Emblem cls="SKIRMISHER" /><Emblem cls="LANCE" /><Emblem cls="BULWARK" /><Emblem cls="SUPPORT" />
            <Emblem cls="SKIRMISHER" hostile /><Emblem cls="LANCE" hostile /><Emblem cls="BULWARK" hostile />
          </div>
        </Section>

        <Section title="Resimli ikonlar · 40 px ve üstü">
          <div role="group" aria-label="Resimli ikonlar" className="gk-well grid grid-cols-5 justify-items-center gap-x-1 gap-y-2 p-2.5">
            {ART_ICONS.map((id) => <span key={id} title={id} className="grid place-items-center"><ArtIcon id={id} size={48} /></span>)}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {MENU_SAMPLES.map(([id, label]) => (
              <span key={id} className="gk-well grid justify-items-center gap-1 px-1 py-2">
                <ArtIcon id={id} size={56} />
                <span className="gk-display gk-outlined" style={{ fontSize: 'var(--gk-t-small)' }}>{label}</span>
              </span>
            ))}
          </div>
        </Section>

        <Section title="Dil">
          <LanguagePicker label="Dil" value={language} onChange={setLanguage} />
        </Section>

        <Section title="Durum etkileri">
          <div className="flex flex-wrap gap-1.5">
            <StatusChip glyph="speed_up" tone="good" label="Hız artışı" value="+20%" until="1 sa" />
            <StatusChip glyph="attack_up" tone="good" label="Saldırı artışı" value="+10%" />
            <StatusChip glyph="repair" tone="good" label="Onarım" value="Onarılıyor" until="12 dk" />
            <StatusChip glyph="defense_down" tone="hostile" label="Savunma düşüşü" value="−15%" until="40 dk" />
            <StatusChip glyph="damaged" tone="hostile" label="Gövde" value="%62" />
            <StatusChip glyph="radiation" tone="warn" label="Radyasyon" value="Bölgede" until="2 sa 10 dk" />
            <StatusChip glyph="timed" tone="info" label="Kalkan" value="Kalkan" until="45 dk" />
          </div>
        </Section>

        <Section title="Şeref · klan seviyesi, amblem">
          <div role="group" aria-label="Şeref ve klan" className="grid gap-2">
            <div className="gk-well flex items-end justify-around gap-1 px-2 py-2.5">
              {HONOR_TIERS.map((tier) => <HonorBadge key={tier} tier={tier} label={`Şeref ${tierText(tier)}`} height={40} />)}
            </div>
            <GameButton size="sm" glyph="up" onPress={() => { setRankUp(true); }}>Kademe atla</GameButton>
            {rankUp && (
              // the catalogue is a long page: pin the moment to the screen the player is looking at
              <div className="fixed inset-0 z-50">
                <Dialog ribbon="KADEME ATLADIN" tone="good" rays sound="rankup" actions={<GameButton tone="action" wide onPress={() => { setRankUp(false); }}>TAMAM</GameButton>}>
                  <div className="grid justify-items-center gap-1 text-center">
                    <HonorBadge tier={1} label="Şeref +1" height={64} />
                    <span className="gk-display gk-outlined" style={{ fontSize: 'var(--gk-t-title)' }}>Şeref +1</span>
                  </div>
                </Dialog>
              </div>
            )}
            <div className="gk-well flex flex-wrap items-end justify-around gap-x-1.5 gap-y-2 px-2 py-2.5">
              {CLAN_LEVEL_ART.map((art, i) => <ClanLevelBadge key={art.src} level={i + 1} label={`Klan seviyesi ${String(i + 1)}`} height={34} />)}
            </div>
            <div className="gk-well grid grid-cols-6 justify-items-center gap-2 p-2.5">
              {FLAG_IDS.map((id) => <ClanEmblem key={id} flag={id} tag="" label={id} />)}
              <ClanEmblem flag={null} tag="KZL" label="Bayraksız klan" />
            </div>
            <div className="gk-well grid gap-1 p-1.5">
              {CLAN_ROWS.map((row) => (
                <div key={row.name} className="flex items-center gap-2 px-1 py-1">
                  <span className="gk-display gk-num gk-outlined w-5 text-center" style={{ fontSize: 'var(--gk-t-lead)' }}>{row.rank}</span>
                  <ClanEmblem flag={row.flag} tag={row.tag} label={row.name} size={36} />
                  <span className="grid min-w-0 flex-1">
                    <span className="gk-display truncate" style={{ fontSize: 'var(--gk-t-body)' }}>{row.name}</span>
                    <span className="gk-sub">{row.tag} · {row.members} üye</span>
                  </span>
                  <ClanLevelBadge level={row.level} label={`Klan seviyesi ${String(row.level)}`} height={26} />
                  <HonorBadge tier={row.honor} label={`Lider Şerefi ${tierText(row.honor)}`} height={26} />
                </div>
              ))}
            </div>
          </div>
        </Section>

        <Section title="Ödül kapsülü · dokun, aç">
          <PodDemo />
        </Section>

        <Section title="Savaş sonu · yıldızlar, kazanılanlar">
          <ResultDemo />
        </Section>

        <Section title="Varış perdesi · toz açılır">
          <CurtainDemo />
        </Section>

        <Section title="Glifler · 32 px ve altı">
          <div role="group" aria-label="Glifler" className="gk-well grid grid-cols-10 gap-x-1 gap-y-2 p-2.5" style={{ fontSize: 22 }}>
            {GLYPH_IDS.map((id) => <span key={id} title={id} className="grid place-items-center"><Glyph id={id} /></span>)}
          </div>
          <div className="flex flex-wrap items-center gap-1.5" style={{ fontSize: 16 }}>
            {(['eye', 'colony', 'recall', 'escape', 'support', 'repair'] as const).map((id) => (
              <span key={id} className="gk-pill gk-pill--self"><Glyph id={id} />{GLYPH_SAMPLES[id]}</span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <RoundButton glyph="settings" label="Ayarlar" onPress={() => undefined} />
            <RoundButton glyph="mail" label="Posta" onPress={() => undefined} />
            <RoundButton glyph="share" label="Paylaş" tone="self" onPress={() => undefined} />
            <GameButton tone="action" size="sm" glyph="eye" onPress={() => undefined}>Sonda</GameButton>
            <GameButton tone="steel" size="sm" glyph="refresh" onPress={() => undefined}>Yenile</GameButton>
          </div>
        </Section>

        <Section title="Depo · korunan dilim">
          <div className="grid gap-2">
            <StoreGauge resource="alloy" held={40_000} cap={40_000} safe={6_000} rate={900} label="Alaşım deposu" />
            <StoreGauge resource="crystal" held={300} cap={600} safe={120} rate={300} label="Kristal deposu" />
            <StoreGauge resource="deuterium" held={0} cap={300} safe={0} rate={0} label="Döteryum deposu" />
          </div>
        </Section>

        <Section title="Kuyruk · iş yuvaları">
          <div className="grid gap-2">
            <div className="grid gap-1">
              <span className="gk-label">İnşaat</span>
              <div className="grid grid-cols-3 gap-1.5">
                <QueueSlot art={art(BUILDING_ART.REFINERY)} name="Alaşım Rafinerisi" progress={0.62} left="1 sa 12 dk" state="running" label="Alaşım Rafinerisi · 1 sa 12 dk" onPress={() => undefined} />
                <QueueSlot art={art(BUILDING_ART.SHIPYARD)} name="Tersane" progress={0} left="Sırada" state="waiting" label="Tersane · Sırada" onPress={() => undefined} />
                <FreeSlot text="boş" />
              </div>
            </div>
            <div className="grid gap-1">
              <span className="gk-label">Tersane</span>
              <div className="grid grid-cols-3 gap-1.5">
                <QueueSlot art={art(HULL_ART.PIKE)} name="Kargı" count={12} progress={0.18} left="42 dk" state="running" label="Kargı ×12 · 42 dk" onPress={() => undefined} />
                <QueueSlot art={art(HULL_ART.RAMPART)} name="Sur" count={4} progress={0} left="Sırada" state="waiting" label="Sur ×4 · Sırada" onPress={() => undefined} />
                <QueueSlot art={art(HULL_ART.DART)} name="Ok" count={30} progress={0} left="Sırada" state="waiting" label="Ok ×30 · Sırada" onPress={() => undefined} />
              </div>
            </div>
            <div className="grid gap-1">
              <span className="gk-label">Tatilde · sahiplenmeden önce</span>
              <div className="grid grid-cols-3 gap-1.5">
                <QueueSlot art={art(BUILDING_ART.CORE)} name="Komuta Çekirdeği" progress={0.4} left="Duraklatıldı — tatil modu" state="paused" label="Komuta Çekirdeği · Duraklatıldı" onPress={() => undefined} />
                <QueueSlot art={art(BUILDING_ART.VAULT)} name="Kasa" progress={0} left="sahiplenince başlar" state="staged" label="Kasa · sahiplenince başlar" onPress={() => undefined} />
                <FreeSlot text="boş" />
              </div>
            </div>
          </div>
        </Section>

        <Section title="Bina kartı · durumlar">
          <BuildingCards />
        </Section>

        <Section title="Sayfa durumları · yükleniyor, okunamadı">
          <Waiting>Gezegen okunuyor</Waiting>
          <Unreachable what="Gezegenin" onRetry={() => undefined} />
        </Section>

        {/* owner 2026-11-12: Core 9 → 10 opens the vacation lock for good, so its consent is the final hold */}
        <Section title="Kesin onay · Çekirdek 10, 1,5 sn basılı tut">
          <SheetFrame tone="self" eyebrow="Komuta Çekirdeği · Seviye 10" title="Bir üst mücadeleye hazır mısın?" onClose={() => undefined}
            footer={(
              <div className="grid gap-2">
                <GameHold label="10. seviyeye çıkar" glyph="up" weight="final" onCommit={() => undefined} />
                <GameButton tone="ghost" wide onPress={() => undefined}>Şimdilik bekle</GameButton>
              </div>
            )}>
            <p className="gk-copy">Bu gezegenin Komuta Çekirdeği 10. seviyeye ulaştığında gelişmişliği Tier 4 olur. Bu seviyedeki komutanlar daha gelişmiş rakiplerle karşılaşabilir. Devam etmeden önce filonu, savunmanı ve geliştirmelerini hazırlayabilirsin.</p>
          </SheetFrame>
        </Section>

        <Section title="Çubuklar">
          <ProgressBar value={18} max={24} text="18 / 24" label="İnşaat" />
          <ProgressBar value={3} max={5} segments={5} tone="good" label="Görev" />
          <ProgressBar value={1} max={1} tone="warn" text="Depo dolu" label="Depo" />
          <RangeBars mine={{ low: 24, high: 28 }} theirs={{ low: 21, high: null }} mineLabel="Sen" theirsLabel="Onlar" mineText="24–28K" theirsText="21K+" />
          <SpendBar spend={120} stock={860} label="Yakıt" art={RESOURCE_ART.deuterium} text="−120 / 860" />
          <div className="grid gap-1"><span className="gk-label">Kargo · ganimet</span><CargoBar capacity={16.7} loot={LOOT} /></div>
        </Section>

        <Section title="Üst bar · kaynak hapları, zil, komutan, etkiler">
          <TopBarParts />
        </Section>

        <Section title="Sayaçlar · en acil sayaç, sayaç listesi">
          <TimerParts />
        </Section>

        <Section title="Bağlam kartı · saldırı, olay, öneri, katlanmış öneri">
          <ContextParts />
        </Section>

        <Section title="Bulucu · sayımlar, açılan liste, ev ve görünüm">
          <FinderParts />
        </Section>

        <Section title="Haberler · şu anda, neler oldu, galaksi olayı">
          <NewsParts />
        </Section>

        <Section title="Menü karoları · çağrı, haber, mağaza, uyarı">
          <MenuParts />
        </Section>

        <Section title="Dönüş hikâyesi · ne oldu, neye vardı, kapısı">
          <ReturnParts />
        </Section>

        <Section title="Masaüstü özeti · dünyalar, havada, kuyruklar">
          <DeskParts />
        </Section>

        <Section title="Okumalar">
          <ResourceHud items={HUD} />
          <div className="grid grid-cols-2 gap-1.5">
            <StatPlaque glyph="clock" label="Varış" value="12 dk" sub="12:40" />
            <StatPlaque glyph="shield" label="Risk" value="25 dk" sub="üs savunmasız" tone="warn" />
          </div>
          <div className="flex items-center gap-3">
            <Timer remaining={420} total={720} text="7:00" />
            <Timer remaining={60} total={720} text="1:00" glyph="attack" />
          </div>
        </Section>

        <Section title="Kontroller">
          <Toggle checked={toggle} onChange={setToggle} label="Komutan eşliği" sub="Filoya eşlik eder, savaşa girmez" />
          <Lever label="Hız" options={PACES.map(({ id, label }) => ({ id, label }))} value={lever} onChange={setLever} note="Yavaş uçuş yakıt kazandırır" />
          <Slider label="Ok" value={slider} max={52} onChange={setSlider} />
          <GameTabs label="Klan" value={tab} onChange={setTab} tabs={[{ id: 'a', label: 'Genel' }, { id: 'b', label: 'Üyeler', badge: 2 }, { id: 'c', label: 'Savaş', locked: 'Klan seviyesi 2' }]} />
          <TextField label="Klan adı" value={name} onChange={setName} placeholder="En fazla 24 harf" />
          <InfoPeek lead={<Emblem cls="LANCE" hostile />} fact="Hedef Mızrak ağırlıklı" rule="Sur, Mızrak’ı ×1,6 vurur." />
        </Section>

        <Section title="Ödül odaları">
          <GameTabs rail label="Ödül odaları" value={tab} onChange={setTab} tabs={[{ id: 'a', label: 'Bugün', art: artIconSrc('hud-daily'), badge: 1 }, { id: 'b', label: 'Hedefler', art: artIconSrc('menu-missions') }, { id: 'c', label: 'Davet', art: artIconSrc('menu-friends') }]} />
          <div className="grid grid-cols-3 gap-1.5">
            <BayCard art={artIconSrc('gift')} look="var(--gk-info)" title="Gidilecek iş" spoken="Gidilecek iş" onPress={() => undefined} foot={<><b>1 / 2</b><Glyph id="next" /></>} />
            <BayCard art={artIconSrc('gift')} look="var(--gk-info)" title="Alınacak ödül" tone="take" spoken="Alınacak ödül" onPress={() => undefined} foot={<b>Al</b>} />
            <BayCard art={artIconSrc('gift')} look="var(--gk-info)" title="Biten iş" tone="taken" foot={<b>Alındı</b>} />
          </div>
          <BayCard art={V2_ART.gem} look="var(--gk-gem)" title="İzlenecek reklam" size="wide" tone="watch" spoken="İzlenecek reklam" onPress={() => undefined} foot={<><Glyph id="play" /><b>İzle</b></>} />
          <RewardTrack label="Alındı 1 / 4" progress={7} takeWord="Al" onTake={() => undefined} stops={[
            { id: 'a', goal: 1, mark: '×1', prize: '5', state: 'claimed', spoken: '×1' }, { id: 'b', goal: 5, mark: '×5', prize: '8', state: 'claimable', spoken: '×5: Al' },
            { id: 'c', goal: 20, mark: '×20', prize: '12', state: 'locked', spoken: '×20' }, { id: 'd', goal: 50, mark: '×50', prize: '20', state: 'locked', spoken: '×50' },
          ]} />
        </Section>

        <Section title="Geri bildirim">
          <Banner tone="good" title="Filo döndü" body="+15,2K ganimet ambara indi" />
          <Banner tone="warn" variant="strip" title="Kestrel-12 25 dk savunmasız" />
          <Banner tone="hostile" title="Saldırı geliyor" body="Sable · 8 dk sonra" action={<GameButton tone="danger" size="sm" onPress={() => undefined}>Gör</GameButton>} />
          <Banner tone="info" variant="toast" title="İstihbarat güncellendi" />
          <EmptyState art={art(HULL_ART.PIKE)} title="Hangar boş" body="Tersane’de ilk gemini üret; filo burada toplanır." action={<GameButton tone="action" onPress={() => undefined}>Tersane’ye git</GameButton>} />
        </Section>

        <Section title="Liste">
          <div className="grid gap-1">
            <ListRow rank={1} crest="VG" name="Vargas" sub="Kızıl Kanat" value="48.210" onPress={() => undefined} />
            <ListRow rank={2} crest="IL" name="Ilyra" sub="Kuzey Yayı" value="41.905" onPress={() => undefined} />
            <ListRow rank={3} crest="OK" name="Okan" sub="Kızıl Kanat" value="39.660" onPress={() => undefined} />
            <ListRow rank={7} crest="SN" name="Sen" sub="Kestrel-12" value="19.552" me onPress={() => undefined} />
          </div>
        </Section>

        <Section title="Gemi kartı · bölme">
          <div className="grid grid-cols-2 gap-2">
            <UnitCard name="Kargı" art={art(HULL_ART.PIKE)} cls="LANCE" badge={<MultiplierBadge value={1} />} home={20} chosen={chosen} onChange={setChosen} />
            <UnitCard name="Sur" art={art(HULL_ART.RAMPART)} cls="BULWARK" badge={<MultiplierBadge value={1.6} />} home={12} chosen={0} onChange={() => undefined} />
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            <UnitBay name="Ok" art={art(HULL_ART.DART)} cls="SKIRMISHER" multiplier={0.625} home={52} chosen={24} selected onSelect={() => undefined} />
            <UnitBay name="Kargı" art={art(HULL_ART.PIKE)} cls="LANCE" multiplier={1} home={20} chosen={chosen} selected={false} onSelect={() => undefined} />
            <UnitBay name="Sur" art={art(HULL_ART.RAMPART)} cls="BULWARK" multiplier={1.6} home={12} chosen={4} selected={false} onSelect={() => undefined} />
            <UnitBay name="Kurye" art={art(HULL_ART.COURIER)} cls="SUPPORT" multiplier={null} home={17} chosen={3} selected={false} onSelect={() => undefined} />
          </div>
        </Section>

        <Section title="Alt menü">
          <BottomNav
            label="Örnek menü"
            value={nav}
            onChange={setNav}
            items={[
              { id: 'galaxy', label: 'Galaksi', art: artIconSrc(DOCK_ART.galaxy) },
              { id: 'base', label: 'Üs', art: artIconSrc(DOCK_ART.base), badge: 1 },
              { id: 'fleet', label: 'Filo', art: artIconSrc(DOCK_ART.fleet) },
              { id: 'clan', label: 'Klan', art: artIconSrc(DOCK_ART.clan), locked: 'Tersane 2' },
            ]}
          />
          {/* What waits behind each place: a gap (warning dot), a state (steel count + landing ring), news (red), a place just opened. */}
          <BottomNav
            label="Durumlar"
            value={null}
            onChange={() => undefined}
            items={[
              { id: 'galaxy', label: 'Galaksi', art: artIconSrc(DOCK_ART.galaxy) },
              { id: 'base', label: 'Üs', art: artIconSrc(DOCK_ART.base), warn: true },
              { id: 'fleet', label: 'Filo', art: artIconSrc(DOCK_ART.fleet), tally: 2, progress: 0.65 },
              { id: 'intel', label: 'İstihbarat', art: artIconSrc(DOCK_ART.intel), badge: 12 },
              { id: 'clan', label: 'Klan', art: artIconSrc(DOCK_ART.clan), fresh: 'Yeni' },
            ]}
          />
          {/* A season with no clan layer: the place stays, inert. */}
          <BottomNav
            label="Klansız sezon"
            value="base"
            onChange={() => undefined}
            items={[
              { id: 'galaxy', label: 'Galaksi', art: artIconSrc(DOCK_ART.galaxy) },
              { id: 'base', label: 'Üs', art: artIconSrc(DOCK_ART.base) },
              { id: 'fleet', label: 'Filo', art: artIconSrc(DOCK_ART.fleet) },
              { id: 'intel', label: 'İstihbarat', art: artIconSrc(DOCK_ART.intel) },
              { id: 'clan', label: 'Klan', art: artIconSrc(DOCK_ART.clan), disabled: true },
            ]}
          />
          {/* On a desk: the same places in the top bar, each with its key. */}
          <div className="h-14 overflow-x-auto">
            <BottomNav
              label="Masaüstü"
              value="galaxy"
              onChange={() => undefined}
              bar
              items={[
                { id: 'galaxy', label: 'Galaksi', art: artIconSrc(DOCK_ART.galaxy), shortcut: '1' },
                { id: 'base', label: 'Üs', art: artIconSrc(DOCK_ART.base), warn: true, shortcut: '2' },
                { id: 'fleet', label: 'Filo', art: artIconSrc(DOCK_ART.fleet), tally: 2, progress: 0.4, shortcut: '3' },
                { id: 'intel', label: 'İstihbarat', art: artIconSrc(DOCK_ART.intel), badge: 3, shortcut: '4' },
                { id: 'clan', label: 'Klan', art: artIconSrc(DOCK_ART.clan), shortcut: '5' },
              ]}
            />
          </div>
        </Section>
      </div>
    </Screen>
  );
}

/** A tag names the part in one or two words; what follows a "·" is its note, in plain case. */
/* ── the building card in every state the base screen draws: one skeleton (owner note 4, G2-b) ── */

const CARD = {
  layout: 'card' as const,
  verb: 'raise' as const,
  onAct: () => undefined,
  onOpen: () => undefined,
  held: { alloy: 12_400, crystal: 3_105, deuterium: 860 },
  income: { alloyPerHour: 2_200, crystalPerHour: 862 },
  role: 'Alaşım üretir',
};

function BuildingCards() {
  const refinery = { ...CARD, art: art(BUILDING_ART.REFINERY), name: 'Alaşım Rafinerisi', tag: 'Alaşım üretir', level: 5 };
  const gain = { label: 'Saatlik alaşım', now: '482/sa', next: '611/sa' };
  return (
    <div className="grid grid-cols-2 gap-2">
      <UpgradeRow {...refinery} gain={gain} cost={{ alloy: 1_400, crystal: 177 }} takes={13} />
      <UpgradeRow {...CARD} art={art(BUILDING_ART.CORE)} name="Komuta Çekirdeği" tag="Seviye sınırını açar" level={6}
        gain={{ label: 'Bina seviye sınırı', now: 'Sv. 6', next: 'Sv. 7' }} cost={{ alloy: 1_400, crystal: 3_900 }} takes={18} />
      <UpgradeRow {...CARD} art={art(BUILDING_ART.DEUTERIUM_PLANT)} name="Döteryum Rafinerisi" tag="Döteryum üretir" level={0} unowned
        gain={{ label: 'Saatlik döteryum', now: '0/sa', next: '2/sa' }}
        blocked={{ reason: 'Önce şunlar gerekli: Döteryum Sentezi I', short: 'Döteryum Sentezi I', onFix: () => undefined }} cost={{ alloy: 30, crystal: 30 }} takes={3} />
      <UpgradeRow {...CARD} art={art(BUILDING_ART.EXTRACTOR)} name="Kristal Ocağı" tag="Kristal üretir" level={5} queued="1 sipariş sırada" queuedActionable
        gain={{ label: 'Saatlik kristal', now: '244/sa', next: '310/sa' }} cost={{ alloy: 900, crystal: 640 }} takes={21} flash />
      <UpgradeRow {...CARD} art={art(BUILDING_ART.VAULT)} name="Depo" tag="Depoyu büyütür" level={4} faulty
        gain={{ label: 'Depo derinliği', now: '39 sa depo · 4 sa korumalı', next: '46 sa depo · 5 sa korumalı', brief: { now: '39 sa', next: '46 sa' } }} cost={{ alloy: 154, crystal: 77 }} takes={5} />
      <UpgradeRow {...refinery} gain={gain} cost={{ alloy: 1_400, crystal: 177 }} takes={13} highlighted />
      <UpgradeRow {...CARD} art={art(BUILDING_ART.DEUTERIUM_PLANT)} name="Döteryum Rafinerisi" tag="Döteryum üretir" level={9} completed="en üst seviyede" cost={{ alloy: 0, crystal: 0 }} />
      <UpgradeRow {...CARD} art={art(BUILDING_ART.HANGAR)} name="Hangar" tag="Filo alanını büyütür" level={0} unowned
        gain={{ label: 'Filo alanı', now: 'Hangar yok', next: '80 alan', brief: { now: '0', next: '80 alan' } }} cost={{ alloy: 600, crystal: 400, deuterium: 1_200 }} takes={40} />
      {/* the construction queue is full: time lifts it, so it wears the hourglass and has no fix to press */}
      <UpgradeRow {...refinery} name="Alaşım Rafinerisi" gain={gain} cost={{ alloy: 1_400, crystal: 177 }} takes={13}
        blocked={{ reason: 'Sırada zaten 3 sipariş var. Bunu eklemek için biri bitsin veya birini iptal et.', short: 'Sıra dolu', waits: true }} />
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const [name = title, ...note] = title.split(' · ');
  return (
    <section className="grid gap-2">
      <SectionTag aside={note.length > 0 ? <span className="gk-sub">{note.join(' · ')}</span> : undefined}>{name}</SectionTag>
      {children}
    </section>
  );
}
