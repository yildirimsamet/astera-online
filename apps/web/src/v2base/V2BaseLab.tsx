import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { GameButton } from '../game-ui/index.js';
import { BATTLE_CUES, INTERFACE_CUES, playSound, useSoundEffects, type SoundCue } from '../lib/sound.js';
import type { ShipCosmeticEquipment } from '@astera/rules';
import { SHIP_TYPES, applyCommand, cargoHold, isBaseItemType, layoutOf, settleDoc, starterBase, type BaseDoc, type LootTable, type ShipType } from '@astera/rules/base2d';
import { FORMATIONS, sampleKm3Fleets, sampleKm5Base, sampleKm5Garrisons, sampleShips, type FleetShip, type Formation } from '@astera/rules/siege2d';
import { ArmySheet, type ArmyTab } from './ArmySheet.js';
import { armyView } from './armyModel.js';
import { BaseScene } from './BaseScene.js';
import { BattleClip } from './BattleClip.js';
import type { FilmCard } from './filmTitles.js';
import { HangarFleet } from './HangarFleet.js';
import { InfoSheet } from './InfoSheet.js';
import { UpgradeSheet } from './UpgradeSheet.js';
import { IconShot } from './IconShot.js';
import { ShopSheet } from './ShopSheet.js';
import { SHOP_TABS, type ShopTab } from './shopModel.js';
import { cardOf } from './cardModel.js';
import { itemAt, nearestTile, sceneItems, type SceneItem } from './baseView.js';
import { workMotion } from './machines.js';
import { beginBattle, chooseFormation, commitPlan, confirmSide, scoutSession, type LiveRaid } from './liveRaid.js';
import { MeydanSimScreen } from './MeydanSimScreen.js';
import { PadRocket } from './PadRocket.js';
import { ParkedFleet } from './ParkedFleet.js';
import { PracticeRaidScreen } from './PracticeRaidScreen.js';
import type { RocketHome } from './rocketHome.js';
import type { ArmyCounts, Parked } from './parkedModel.js';
import { OwnSkins } from './shipSkin.js';
import './v2base.css';

/**
 * `?v2base=1` (DEV): the 3D base scene on the starter base or a sample KM 5 base (step 4.2);
 * `&sim=1`: the WYSIWYG 3D Meydan fleet-vs-fleet simulator running the real `@astera/rules/siege2d` engine;
 * `&army=TAB` (SHIPYARD, LAB, REPAIR, CAPSULES, WORKSHOP): the army sheet on a starter base with every army building,
 * six ship types and a part in work, to photograph a tab without a server;
 * `&busy=1` with it: the Lab works on a ship. `&shop=TAB&idle=0`: the build menu with no free drone.
 * `&practice=1`: the practice raid on the pirate outpost, `&practice=km3` the KM 3 playtest (six Early ships, four parts a side), `&practice=km5` a whole fleet on the sample base: a siege
 * without a raid's waits (`&ships=HOOK,MIRROR`: eight of each of those alone, with no fleet at home). `&clip=km3|km5`: that battle filmed as its clip (`BattleClip`), then shown with how long it took. On the scene: `&rocket=land|lift` plays the cargo rocket's landing or liftoff on the sample
 * base's pad 3.5 s after load, `&stage=TYPE&level=N` that thing's information sheet (its 3D stage), `&sounds=1` a page of buttons that play every cue (the sound room), `&fleet=arrive` makes 6 parked ships fly in then (the sample has no pad: the command centre's footprint stands in for a hangar).
 */
export function V2BaseLab() {
  const params = new URLSearchParams(window.location.search);
  const practice = params.get('practice');
  if (params.get('sim') === '1') return <MeydanSimScreen />;
  if (params.get('sounds') === '1') return <SoundRoom />;
  const clip = params.get('clip');
  if (clip !== null) return <ClipLab make={clip === 'km5' ? km5Fought : km3Fought} />;
  const army = params.get('army');
  if (army !== null) return <ArmyLab tab={army as ArmyTab} />;
  const stage = params.get('stage');
  // `&fleet=1` on a Fleet Hangar: its sheet closes with a sample fleet at hand.
  const fleet = params.get('fleet') === '1' ? [...Array.from({ length: 6 }, () => ({ ship: 'SWARM' as const, level: 2, hpLost: 0 })), { ship: 'SNIPER' as const, level: 1, hpLost: 4 }, { ship: 'SNIPER' as const, level: 1, hpLost: 0 }, { ship: 'REPAIR' as const, level: 1, hpLost: 0 }] : [];
  // `?v2base=1&raise=cc`: the starter base's Command Center upgrade, with what it waits for.
  if (params.get('raise') === 'cc') {
    const doc = starterBase(Date.now());
    const card = cardOf(doc, 'cc', Date.now());
    if (card) return <UpgradeSheet type="COMMAND_CENTER" card={card} held={doc.econ.resources} gems={doc.econ.gems} onConfirm={() => undefined} onBuild={() => undefined} onClose={() => undefined} />;
  }
  // `?v2base=1&icon=TYPE&level=N`: one building as the shop's picture (tools/v2-building-icons.mjs).
  const icon = params.get('icon');
  if (icon !== null && isBaseItemType(icon)) return <IconShot type={icon} level={Number(params.get('level') ?? 1)} />;
  // `?v2base=1&shop=TAB`: the build menu on that shelf, on the starter base with resources to spare.
  const shop = params.get('shop');
  if (shop !== null) {
    const doc = starterBase(Date.now());
    return <ShopSheet doc={doc} idle={Number(params.get('idle') ?? 1)} held={{ alloy: 50_000, crystal: 50_000, deuterium: 5_000, gem: 500 }} tab={shop in SHOP_TABS ? shop as ShopTab : 'RESOURCES'} onChoose={() => undefined} onClose={() => undefined} />;
  }
  if (stage !== null && isBaseItemType(stage)) return <InfoSheet type={stage} level={Number(params.get('level') ?? 1)} {...(stage === 'FLEET_HANGAR' && params.has('fleet') ? { foot: <HangarFleet army={fleet} /> } : {})} onClose={() => undefined} />;
  if (practice === '1') return <PracticeRaidScreen onDone={() => undefined} />;
  // `&flag=flag-tiger`: the clan standard planted beside the cargo rocket.
  // `&skin=dragon|skull`: the attackers' Snipers or Bombers in their skin (owner 2026-12-16, 2026-12-24), to judge its look and its fire.
  if (practice === 'km5') return <OwnSkins.Provider value={LAB_SKINS[params.get('skin') ?? ''] ?? {}}><PracticeRaidScreen session={km5Raid} start={km5Battle} clanFlag={params.get('flag')} onDone={() => undefined} /></OwnSkins.Provider>;
  if (practice === 'km3') return <PracticeRaidScreen session={km3Raid} start={km5Battle} onDone={() => undefined} />;
  return <SceneLab />;
}

/** `&ships=HOOK,COLOSSUS`: the kinds a siege is photographed with; empty: every kind. */
const askedShips = (): ShipType[] => { const asked = (new URLSearchParams(window.location.search).get('ships') ?? '').split(','); return SHIP_TYPES.filter((ship) => asked.includes(ship)); };

const LAB_SKINS: Readonly<Record<string, ShipCosmeticEquipment>> = { dragon: { SNIPER: 'ship-red-dragon' }, skull: { BOMBER: 'ship-skull' } };
const ARMY_LAB_T0 = Date.UTC(2026, 11, 14);

/**
 * The army sheet on a sample doc: every army building at level 1, two of each Early ship, one part in work. `&early=1`: a first
 * workshop (one slot a ship), the hangar full, one part not owned yet. Its orders are played on the doc, so a flow can be tried.
 */
function ArmyLab({ tab: first }: { tab: ArmyTab }) {
  const [tab, setTab] = useState(first);
  const [doc, setDoc] = useState((): BaseDoc => {
    if (new URLSearchParams(window.location.search).get('early') === '1') return earlyArmyDoc();
    const d = starterBase(ARMY_LAB_T0);
    const built = (['SHIPYARD', 'FLEET_HANGAR', 'RESEARCH_LAB', 'REPAIR_YARD', 'CAPSULE_LAB', 'MODULE_WORKSHOP'] as const).map((type) => ({ id: type, type, level: type === 'MODULE_WORKSHOP' ? 2 : 1 }));
    return settleDoc({
      ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, ...built] },
      army: SHIP_TYPES.flatMap((ship) => [0, 1].map(() => ({ ship, level: 1, hpLost: 0 }))),
      tree: { ...d.tree, SHIP_GUNS: 4, HULL_PLATE: 3 },
      modules: { POWER_CORE: 1, REINFORCED_HULL: 2, FRACTURE_AMP: 1 }, loadouts: { SWARM: ['REINFORCED_HULL', 'POWER_CORE'], SNIPER: ['FRACTURE_AMP'] },
      moduleQueue: { module: 'DEATH_SHRAPNEL', toLevel: 1, endsAt: ARMY_LAB_T0 + 9 * 60_000 },
    }, ARMY_LAB_T0);
  });
  const shown: BaseDoc = new URLSearchParams(window.location.search).get('busy') === '1' ? { ...doc, researching: { ship: 'SWARM', toLevel: 2, endsAt: ARMY_LAB_T0 + 3_600_000 } } : doc;
  return (
    <ArmySheet view={armyView(shown, ARMY_LAB_T0)} now={ARMY_LAB_T0} tab={tab} held={{ alloy: 20_000, crystal: 9_000, deuterium: 0, gem: 40 }}
      onTab={setTab} onOpenTree={() => undefined} onBuild={() => undefined} onCommand={(cmd) => { const r = applyCommand(doc, cmd, ARMY_LAB_T0); if (r.ok) setDoc(r.doc); }} onClose={() => undefined} />
  );
}

function earlyArmyDoc(): BaseDoc {
  const d = starterBase(ARMY_LAB_T0);
  const built = (['SHIPYARD', 'FLEET_HANGAR', 'RESEARCH_LAB', 'REPAIR_YARD', 'CAPSULE_LAB', 'MODULE_WORKSHOP'] as const).map((type) => ({ id: type, type, level: 1 }));
  const doc = settleDoc({
    ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, ...built] },
    army: (['SWARM', 'SWARM', 'BULWARK', 'SNIPER'] as const).map((ship) => ({ ship, level: 1, hpLost: 0 })),
    modules: { DEATH_SHRAPNEL: 1 },
  }, ARMY_LAB_T0);
  const { used, cap } = armyView(doc, ARMY_LAB_T0).room;
  return { ...doc, army: [...doc.army, ...Array.from({ length: Math.max(0, cap - used) }, () => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 }))] };
}

/** A home fleet near the size of the attack, so the meydan can be judged; `&def=PINCER|HOOK|FORTRESS` lines it up. */
function km5Home(): { garrisons: ReturnType<typeof sampleKm5Garrisons>; formation: Formation } {
  const home = askedShips().length > 0 ? [] : SHIP_TYPES.flatMap((ship) => sampleShips(ship, 1, ship === 'SWARM' ? 8 : 3));
  const def = new URLSearchParams(window.location.search).get('def');
  return { garrisons: [...sampleKm5Garrisons(), { buildingId: 'fh1', ships: home }], formation: FORMATIONS.find((f) => f === def) ?? 'STANDARD' };
}

/** The sample KM 5 base with its held ships, against a fleet of every kind; its home fleet is seen once a field is touched. */
function km5Raid(): LiveRaid {
  const asked = askedShips();
  const fleet = asked.length > 0 ? asked.flatMap((ship) => sampleShips(ship, 1, 8)) : SHIP_TYPES.flatMap((ship) => sampleShips(ship, 1, ship === 'SWARM' ? 12 : 4));
  const { garrisons, formation } = km5Home();
  // One of every capsule, so their beats can be seen (Faz 5 step 5.8b).
  const capsules = { RAGE: 1, MEND: 1, PLASMA: 1, BLIGHT: 1, BREAKER: 1, SMOKE: 1, FIELD_MEND: 1 };
  return scoutSession({ raidId: 'lab', layout: sampleKm5Base(), fleet, capsules, defence: { fleet: garrisons.flatMap((g) => g.ships), formation } });
}

/** The KM 3 playtest (Faz 4): six Early ships and four parts a side on the sample base, its home fleet in the standard line. */
function km3Raid(): LiveRaid {
  const { attack, home } = sampleKm3Fleets();
  return scoutSession({ raidId: 'lab', layout: sampleKm5Base(), fleet: attack, defence: { fleet: home, formation: 'STANDARD' } });
}

/** Attack: the plan goes nowhere; the sample base's held ships meet the fleet in the defender's standard line. */
function km5Battle(s: LiveRaid): void {
  if (!commitPlan(s)) return;
  const layout = s.layout;
  // A loot table by hand, so the icons into the rocket can be seen.
  const perBuilding: LootTable['perBuilding'] = {};
  for (const item of layout) {
    if (item.type.startsWith('ALLOY_')) perBuilding[item.id] = { ALLOY: 30000 };
    else if (item.type.startsWith('CRYSTAL_')) perBuilding[item.id] = { CRYSTAL: 30000 };
    else if (item.type.startsWith('DEUTERIUM_')) perBuilding[item.id] = { DEUTERIUM: 400 };
  }
  const sum = (r: 'ALLOY' | 'CRYSTAL' | 'DEUTERIUM'): number => Object.values(perBuilding).reduce((n, a) => n + (a[r] ?? 0), 0);
  const total = { ALLOY: sum('ALLOY'), CRYSTAL: sum('CRYSTAL'), DEUTERIUM: sum('DEUTERIUM') };
  const { garrisons, formation } = km5Home();
  beginBattle(s, { seed: 7, layout, garrisons, formation, loot: { perBuilding, total, cap: total }, hold: cargoHold(5) });
}

/** A field the raiders win against the home fleet alone, as a shared battle is. */
function fought(s: LiveRaid, home: FleetShip[]): LiveRaid {
  confirmSide(s);
  chooseFormation(s, 'STANDARD');
  commitPlan(s);
  beginBattle(s, { seed: 7, layout: s.layout, garrisons: [{ buildingId: 'fh1', ships: home }], formation: 'STANDARD' });
  return s;
}
const km5Fought = (): LiveRaid => fought(km5Raid(), SHIP_TYPES.flatMap((ship) => sampleShips(ship, 1, ship === 'SWARM' ? 8 : 3)));
const km3Fought = (): LiveRaid => fought(km3Raid(), sampleKm3Fleets().home);

/** A sample battle's clip: filmed at once, then played, with its size and the time from opening the scene to the file. */
const LAB_CARD: FilmCard = { stars: 3, words: { field: 'MEYDAN SAVAŞI', name: 'Kaptan Vega', foe: 'DÜŞMAN', victory: 'ZAFER', destroyed: '%87 YIKIM', turn: 'SIRA SENDE', free: 'Android’de ve tarayıcıda ücretsiz', gift: 'Linkle gel, 100 elmas kazan' } };
function ClipLab({ make }: { make: () => LiveRaid }) {
  const [from] = useState(() => performance.now());
  const [share, setShare] = useState(0);
  const [filming, setFilming] = useState<number | null>(null);
  const [made, setMade] = useState<{ url: string; text: string } | null>(null);
  if (made) return <div style={{ color: '#fff' }}><video src={made.url} controls autoPlay loop muted playsInline width={360} /><p id="clip-done">{made.text}</p></div>;
  return (
    <div style={{ color: '#fff' }}>
      <BattleClip make={make} card={LAB_CARD} onProgress={(s) => { setShare(s); setFilming((was) => was ?? performance.now()); }}
        onDone={(film) => {
          const now = performance.now();
          setMade({ url: film ? URL.createObjectURL(film) : '', text: film ? `${(film.size / 1e6).toFixed(1)} MB · scene ${(((filming ?? now) - from) / 1000).toFixed(1)} s · film ${((now - (filming ?? now)) / 1000).toFixed(1)} s` : 'no clip' });
        }} />
      <p>{Math.round(share * 100)} %</p>
    </div>
  );
}

/** The lab trains nothing: its ships come in from the sky. */
const NO_COUNTS: ArmyCounts = { training: 0, army: 0 };

function SceneLab() {
  const [sample, setSample] = useState<'starter' | 'km5'>(new URLSearchParams(window.location.search).get('base') === 'km5' ? 'km5' : 'starter');
  // `turn=1`: the Fleet Hangars stand turned a quarter (rectangular buildings, owner 2026-12-11).
  const turn = new URLSearchParams(window.location.search).get('turn') === '1';
  const items = useMemo(() => {
    const layout = (sample === 'km5' ? sampleKm5Base() : layoutOf(starterBase(0))).map((i) => (turn && i.kind === 'BUILDING' && i.type === 'FLEET_HANGAR' ? { ...i, turned: true as const } : i));
    return sceneItems(layout).map((i) => (i.id === 'fh1' ? { ...i, type: 'LAUNCH_PAD' as const } : i));
  }, [sample, turn]);
  const params = new URLSearchParams(window.location.search);
  const rocket = params.get('rocket');
  const arrive = params.get('fleet') === 'arrive';
  const [later, setLater] = useState(false);
  useEffect(() => { const id = window.setTimeout(() => { setLater(true); }, 3500); return () => { window.clearTimeout(id); }; }, []);
  const home: RocketHome = rocket === 'land' ? (later ? { kind: 'HOME' } : { kind: 'AWAY' }) : rocket === 'lift' ? (later ? { kind: 'AWAY' } : { kind: 'HOME' }) : { kind: 'HOME' };
  const pad = items.find((i) => i.type === 'LAUNCH_PAD') ?? null;
  const hangar = items.find((i) => i.id === 'cc');
  const parked: Parked[] = !arrive || !later || !hangar ? [] : ([[0.3, 0.3], [0.7, 0.7], [0.7, 0.3], [0.3, 0.7], [0.5, 0.5], [0.15, 0.85]] as const).map(([a, b], n) => (
    { ship: 'SWARM', hangar: hangar.id, wx: hangar.wx + (a - 0.5) * hangar.w, wz: hangar.wz + (b - 0.5) * hangar.h, key: `${hangar.id}:${String(n)}` }));
  const [picked, setPicked] = useState<string>('');
  // `busy=1`: every building is being upgraded, so its builder drone shows.
  const busy = useMemo(() => new Set(params.get('busy') === '1' ? items.filter((i) => i.kind === 'BUILDING').map((i) => i.id) : []), [items, params]);
  // `work=1`: every other building at work, the rest stopped (owner 2026-12-15: the base must read alive at a glance);
  // `work=all`: every one at work.
  const work = params.get('work');
  const working = useMemo(() => new Set(work === '1' || work === 'all' ? items.filter((i, n) => i.kind === 'BUILDING' && (work === 'all' || n % 2 === 0)).map((i) => i.id) : []), [items, work]);
  const live = useMemo(() => new Map(work === '1' || work === 'all' ? items.filter((i) => i.kind === 'BUILDING').map((i) => [i.id, { mode: working.has(i.id) ? 'on' as const : 'off' as const }]) : []), [items, work, working]);
  const motion = useCallback((item: SceneItem, seconds: number) => workMotion(working.has(item.id) ? 'WORKING' : null, seconds), [working]);
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <BaseScene items={items} busy={busy} live={live} motion={motion} hands={{ tap: (at) => {
        const { tx, ty } = nearestTile(at.wx, at.wz);
        const item = itemAt(items, tx, ty);
        setPicked(`${String(tx)},${String(ty)} ${item ? `${item.type} Lv${String(item.level)}` : '—'}`);
      } }}>
        {(rocket !== null || arrive) && <Suspense fallback={null}><PadRocket pad={pad} home={home} /><ParkedFleet parked={parked} counts={NO_COUNTS} yards={[]} /></Suspense>}
      </BaseScene>
      <div data-testid="v2base-pick" style={{ position: 'fixed', left: 8, top: 8, color: '#cfe', font: '12px sans-serif' }}>
        <button type="button" onClick={() => { setSample(sample === 'km5' ? 'starter' : 'km5'); }}>{sample}</button> {picked}
      </div>
    </div>
  );
}

/** The sound room: one button per cue, the raid's own first, so the owner can listen and say which still sound cute. */
function SoundRoom() {
  useSoundEffects();
  const group = (title: string, cues: readonly SoundCue[]) => (
    <section>
      <h2 style={{ margin: '12px 0 6px', fontSize: 14 }}>{title}</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
        {cues.map((cue) => <GameButton key={cue} tone="steel" onPress={() => { playSound(cue, { gain: 1 }); }}>{cue}</GameButton>)}
      </div>
    </section>
  );
  return (
    <div data-testid="sound-room" style={{ position: 'fixed', inset: 0, overflow: 'auto', padding: 12, background: '#0b0f14', color: '#e6edf3' }}>
      {group('Savaş', BATTLE_CUES)}
      {group('Arayüz', INTERFACE_CUES)}
    </div>
  );
}
