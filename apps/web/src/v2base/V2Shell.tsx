import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { applyCommand, footprintOf, isBaseItemType, isTrap, layoutOf, settleDoc, type BaseCommand, type BaseItemType, type StoredResource } from '@astera/rules/base2d';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import { Banner, Chip, ContextCard, GameButton, ResourceHud, RoundButton, StatusChip, TimerPlate, type HudResource } from '../game-ui/index.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { full, stock as figure } from '../lib/format.js';
import { countdown } from '../lib/time.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { RESOURCE_ART, V2_ART } from '../ui/assets.js';
import { BaseScene } from './BaseScene.js';
import { BuildingCard } from './BuildingCard.js';
import { ShopSheet } from './ShopSheet.js';
import { ArmySheet, type ArmyTab } from './ArmySheet.js';
import { armyView, readyArmy } from './armyModel.js';
import { readLogSeen, unseenDefences, writeLogSeen } from './replay.js';
import { RaidSheet } from './RaidSheet.js';
import { LiveRaidScreen } from './LiveRaidScreen.js';
import { BattleLogSheet } from './BattleLogSheet.js';
import { ReplayScreen } from './ReplayScreen.js';
import { PracticeRaidScreen } from './PracticeRaidScreen.js';
import { readFlags, tutorialOn, tutorialStep, writeFlags, type TutorialFlags, type TutorialStep } from './tutorial.js';
import { incomingAlarm, myRaid, nextRefresh, raidStatus } from './raidModel.js';
import { PlacementBar } from './PlacementBar.js';
import { fitsAt, freeSpot, ghostItem, ghostOrigin, shopNews, nextWallSpot } from './shopModel.js';
import { pickItem } from './spriteModel.js';
import { maskAt } from './SpriteLayer.js';
import { spriteLive } from './spriteLive.js';
import type { Ghost } from './BaseScene.js';
import { reachOf, sceneItems, type SceneItem } from './baseView.js';
import { cardOf, rowCardOf, wallRow } from './cardModel.js';
import { draftMoves, editedDoc, layoutTrouble, type Draft } from './editModel.js';
import { itemKey, refusalKey } from './names.js';
import { BuilderSheet } from './BuilderSheet.js';
import { suggestionsOf } from './buildersModel.js';
import type { Focus } from './CameraRig.js';
import { ResourceSheet } from './ResourceSheet.js';
import { collectableIds } from './resourceModel.js';
import { marksOf } from './siteModel.js';
import { useBaseCommand, type Refusal } from './useBaseCommand.js';
import { InfoSheet } from './InfoSheet.js';
import { MachineLayer } from './MachineLayer.js';
import { ParkedFleet } from './ParkedFleet.js';
import { parkedShips } from './parkedModel.js';
import { useRaised } from './useRaised.js';
import { machinesOf, popStretch, selectHop, workMotion } from './machines.js';
import { flyResource } from './flyResource.js';
import { busyIds, hudOf, layoutMoment, nextChange, serverClock } from './hudModel.js';
import './v2base.css';

/**
 * THE v2 GAME (notebook §10.7, step 4.3). The commander's base fills the screen; the bar above
 * holds the three stores and gems, and the line under it the Command Center, trophies, free
 * builder drones and the shield. The phone settles the base each second (EN-21).
 */
const PILL = {
  ALLOY: { art: RESOURCE_ART.alloy, tone: 'alloy', label: 'statusBar.alloyLabel' },
  CRYSTAL: { art: RESOURCE_ART.crystal, tone: 'crystal', label: 'statusBar.crystalLabel' },
  DEUTERIUM: { art: RESOURCE_ART.deuterium, tone: 'deut', label: 'statusBar.deuteriumLabel' },
} as const;

const RESOURCE_NAME = { ALLOY: 'alloy', CRYSTAL: 'crystal', DEUTERIUM: 'deuterium' } as const;
/** How many things worth raising wear an arrow at once. */
const ARROWS = 3;

const LESSONS: readonly TutorialStep[] = ['DOCK', 'TOWER', 'COLLECT', 'PRACTICE', 'KM2'];
/** The building a lesson asks the commander to tap, marked on the base. */
const LESSON_MARK: Readonly<Record<TutorialStep, string | null>> = { DOCK: null, TOWER: null, COLLECT: 'ALLOY_REFINERY', PRACTICE: null, KM2: 'COMMAND_CENTER' };

/** The army shelf a building opens from its card. */
const OPENS: Partial<Record<string, ArmyTab>> = { SHIPYARD: 'SHIPYARD', RESEARCH_LAB: 'LAB', GARRISON_BAY: 'GARRISON', FLEET_HANGAR: 'REPAIR' };

export function V2Shell() {
  const api = useApi();
  const { t } = useTranslation();
  const query = useQuery({ queryKey: keys.v2Base, queryFn: () => api.v2Base() });
  const { data, dataUpdatedAt } = query;
  const clock = useMemo(() => (data ? serverClock(data.serverNow, dataUpdatedAt) : null), [data, dataUpdatedAt]);
  const [local, setLocal] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => { setLocal(Date.now()); }, 1000);
    return () => { window.clearInterval(timer); };
  }, []);
  const now = clock ? clock(local) : 0;
  // A job ends on its own second, not on the next whole tick after it: the timer never sits at its end.
  const wake = data ? nextChange(data.doc, now) : null;
  useEffect(() => {
    if (wake === null) return;
    const timer = window.setTimeout(() => { setLocal(Date.now()); }, wake - now + 20);
    return () => { window.clearTimeout(timer); };
  }, [wake, now]);
  const moment = data ? layoutMoment(data.doc, now) : 0;
  const baseItems = useMemo(() => (data ? sceneItems(layoutOf(settleDoc(data.doc, moment))) : []), [data, moment]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** The thing just tapped, and when: it hops. */
  const [picked, setPicked] = useState<{ id: string; at: number } | null>(null);
  const [row, setRow] = useState<{ of: string; ids: string[]; axis: 'x' | 'y' } | null>(null);
  /** The layout editor's moves, on the phone until saved; null while not editing (comparison row 20). */
  const [draft, setDraft] = useState<Draft | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [armyTab, setArmyTab] = useState<ArmyTab | null>(null);
  const [placing, setPlacing] = useState<{ type: BaseItemType; x: number; y: number; moving?: string; level: number; prev?: { x: number; y: number } } | null>(null);
  const [buildersOpen, setBuildersOpen] = useState(false);
  const [story, setStory] = useState<StoredResource | null>(null);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [info, setInfo] = useState<{ type: string; level: number } | null>(null);
  const [raidOpen, setRaidOpen] = useState(false);
  const [fighting, setFighting] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [watching, setWatching] = useState<string | null>(null);
  const [flags, setFlags] = useState<TutorialFlags>(readFlags);
  const [practicing, setPracticing] = useState(false);
  const learn = useCallback((more: TutorialFlags) => {
    setFlags((was) => { const next = { ...was, ...more }; writeFlags(next); return next; });
  }, []);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const client = useQueryClient();
  const raidsQuery = useQuery({ queryKey: keys.v2Raids, queryFn: () => api.v2Raids(), refetchInterval: 30_000 });
  const raids = raidsQuery.data ?? [];
  const nextLeg = clock ? nextRefresh(raids, now) : null;
  useEffect(() => {
    if (nextLeg === null || !clock) return;
    const timer = window.setTimeout(() => {
      void client.invalidateQueries({ queryKey: keys.v2Raids });
      void client.invalidateQueries({ queryKey: keys.v2Base });
      void client.invalidateQueries({ queryKey: keys.v2RaidLog });
    }, Math.max(0, nextLeg - clock(Date.now())) + 400);
    return () => { window.clearTimeout(timer); };
  }, [nextLeg, clock, client]);
  /** Defences fought since the log was last opened: news on its button (comparison row 13). */
  const logQuery = useQuery({ queryKey: keys.v2RaidLog, queryFn: () => api.v2RaidLog(), refetchInterval: 60_000 });
  const [logSeen, setLogSeen] = useState(readLogSeen);
  const unseen = unseenDefences(logQuery.data ?? [], logSeen);
  const openLog = () => { setLogOpen(true); setLogSeen(now); writeLogSeen(now); };
  const alarm = incomingAlarm(raids, now);
  const alarmId = alarm?.id ?? null;
  useEffect(() => {
    if (alarmId === null) return;
    playSound('alert');
    haptic('warn');
  }, [alarmId]);
  const onRefused = useCallback((r: Refusal) => {
    playSound('refuse');
    haptic('warn');
    setRefusal(r);
  }, []);
  const send = useBaseCommand(onRefused);
  const raised = useRaised(data?.doc, moment);
  useEffect(() => {
    if (!refusal) return;
    const timer = window.setTimeout(() => { setRefusal(null); }, 2600);
    return () => { window.clearTimeout(timer); };
  }, [refusal]);

  if (!data) {
    if (!query.isError) return <LoadingScreen caption={t('base2.loading')} />;
    return (
      <div className="v2-shell v2-shell--message">
        <Banner tone="warn" glyph="warn" title={t('base2.unreachable')}
          action={<GameButton tone="action" onPress={() => { void query.refetch(); }}>{t('base2.retry')}</GameButton>} />
      </div>
    );
  }

  const hud = hudOf(data, now);
  const settled = settleDoc(data.doc, Math.max(now, data.doc.econ.settledAt));
  // While editing, the field stands as the draft has it.
  const field = draft ? editedDoc(settled, draft) : settled;
  const items = draft ? sceneItems(layoutOf(field)) : baseItems;
  const trouble = draft ? layoutTrouble(settled, draft) : null;
  const machines = machinesOf(settled, now);
  const marks = new Map(marksOf(settled, machines, now).map((m) => [m.id, m.mark]));
  const news = shopNews(settled);
  const ready = new Set(hud.builders.idle > 0 ? suggestionsOf(settled, now).filter((s) => s.ready && !marks.has(s.id) && !isTrap(s.type) && s.type !== 'ENERGY_WALL').slice(0, ARROWS).map((s) => s.id) : []);
  const stateOf = new Map(machines.map((m) => [m.id, m.state]));
  const motion = (item: SceneItem, seconds: number) => {
    const up = raised.find((r) => r.id === item.id);
    if (up) return { stretch: popStretch(performance.now() - up.at) };
    if (picked?.id === item.id && performance.now() - picked.at < 300) return { stretch: selectHop(performance.now() - picked.at) };
    return workMotion(stateOf.get(item.id) ?? null, seconds);
  };
  /** The stock is the commander's at once, and it is seen going there. */
  const collectAll = (resource: StoredResource, from: DOMRect) => {
    let sent = 0;
    for (const id of collectableIds(machines, resource)) if (send({ kind: 'COLLECT', id })) sent++;
    if (sent === 0) return;
    playSound('cargo');
    haptic('tap');
    learn({ collected: true });
    flyResource(RESOURCE_NAME[resource], from);
  };
  /** Over one roof a press brings in every collector of that resource: one press, not one a machine. */
  const collect = (id: string, from: DOMRect) => {
    const made = machines.find((m) => m.id === id)?.collect;
    if (made) collectAll(made.resource, from);
  };
  const go = (id: string) => {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    setBuildersOpen(false);
    setSelectedId(id);
    setFocus({ x: item.wx, z: item.wz });
  };
  // A row of walls chosen from the tapped wall's card: it stands while that wall stays chosen.
  const rowNow = row?.of === selectedId ? row : null;
  const card = selectedId === null ? null : rowNow ? rowCardOf(settled, selectedId, rowNow.ids, now) : cardOf(settled, selectedId, now);
  const rowItems = rowNow ? items.filter((i) => rowNow.ids.includes(i.id) && i.id !== selectedId) : [];
  // A lone wall has no row; a row turns only onto a line longer than the wall itself.
  const lineOf = selectedId === null ? null : wallRow(settled, selectedId, null);
  const chooseRow = () => {
    if (selectedId === null) return;
    const next = wallRow(settled, selectedId, rowNow ? (rowNow.axis === 'x' ? 'y' : 'x') : null);
    if (next && next.ids.length > 1) { haptic('tap'); setRow({ of: selectedId, ...next }); }
  };
  const selected = card ? items.find((i) => i.id === card.id) ?? null : null;
  const held = placing && ghostItem(placing.type, placing.level, placing.x, placing.y);
  const ghost: Ghost | null = placing && held && { item: held, fits: fitsAt(field, placing.type, placing.x, placing.y, placing.moving), reach: reachOf(placing.type) };
  const pickUp = (item: SceneItem) => {
    if (!isBaseItemType(item.type)) return;
    haptic('tap');
    setPlacing({ type: item.type, x: item.x, y: item.y, moving: item.id, level: item.level });
  };
  const live = spriteLive(settled, machines, now);
  const shown = placing?.moving ? items.filter((i) => i.id !== placing.moving) : items;
  const dragTo = ({ tx, ty }: { tx: number; ty: number }) => {
    if (!placing) return;
    const at = ghostOrigin(tx, ty, footprintOf(placing.type));
    if (at.x === placing.x && at.y === placing.y) return;
    haptic('tap');
    setPlacing({ ...placing, ...at });
  };
  const choose = (type: BaseItemType) => {
    setShopOpen(false);
    const spot = freeSpot(settled, type);
    if (!spot) { onRefused({ code: 'BAD_PLACE' }); return; }
    setSelectedId(null);
    setPlacing({ type, ...spot, level: 1 });
  };
  const confirm = () => {
    if (!placing) return;
    // In the editor a move only goes into the draft; it may overlap until the whole layout is saved.
    if (draft && placing.moving) { setDraft({ ...draft, [placing.moving]: { x: placing.x, y: placing.y } }); setPlacing(null); setSelectedId(null); return; }
    const cmd: BaseCommand = placing.moving ? { kind: 'MOVE', id: placing.moving, x: placing.x, y: placing.y }
      : placing.type === 'BUILDER_DOCK' ? { kind: 'BUY_DOCK', x: placing.x, y: placing.y }
        : { kind: 'PLACE', type: placing.type, x: placing.x, y: placing.y };
    if (!send(cmd)) return;
    playSound('weld');
    // CoC's wall chain: the next wall waits on the same line until the commander stops.
    const placed = cmd.kind === 'PLACE' && cmd.type === 'ENERGY_WALL' ? applyCommand(settled, cmd, now) : null;
    const next = placed?.ok ? nextWallSpot(placed.doc, { x: placing.x, y: placing.y }, placing.prev) : null;
    setPlacing(next ? { type: 'ENERGY_WALL', ...next, level: 1, prev: { x: placing.x, y: placing.y } } : null);
  };
  const saveLayout = () => {
    if (!draft) return;
    const moves = draftMoves(settled, draft);
    if (moves.length > 0 && !send({ kind: 'LAYOUT', moves })) return;
    if (moves.length > 0) playSound('weld');
    setDraft(null);
    setSelectedId(null);
  };
  const mine = myRaid(raids);
  const mineStatus = mine && raidStatus(mine, now);
  if (practicing) return <PracticeRaidScreen onRefused={onRefused} onDone={() => { setPracticing(false); learn({ practiced: true }); }} />;
  if (watching) return <ReplayScreen raidId={watching} onClose={() => { setWatching(null); }} />;
  if (fighting && mine) {
    return <LiveRaidScreen raid={mine} onRefused={onRefused} onDone={() => { setFighting(false); }} />;
  }
  const lesson = tutorialOn() ? tutorialStep(settled, flags) : null;
  const flyable = readyArmy(settled);
  const parked = parkedShips(shown, settled.army, flyable);
  const calm = !draft && !placing && !card && !armyTab && !shopOpen && !raidOpen && !logOpen && !buildersOpen && !story;
  const markType = calm && lesson ? LESSON_MARK[lesson] : null;
  const marked = markType ? items.find((i) => i.type === markType) ?? null : null;
  const have = { alloy: settled.econ.resources.ALLOY, crystal: settled.econ.resources.CRYSTAL, deuterium: settled.econ.resources.DEUTERIUM, gem: settled.econ.gems };
  const pills: HudResource[] = [
    ...hud.resources.map((r): HudResource => ({
      id: r.id, art: PILL[r.id].art, amount: figure(r.amount), tone: PILL[r.id].tone,
      store: r.cap > 0 ? Math.min(1, r.amount / r.cap) : 0,
      label: t(r.amount >= r.cap ? 'meter.full' : 'meter.reading', { resource: t(PILL[r.id].label), value: full(r.amount), cap: full(r.cap) }),
      onPress: () => { setStory(r.id); },
    })),
    { id: 'GEMS', art: V2_ART.gem, amount: full(hud.gems), tone: 'gem', label: t('base2.gems', { value: full(hud.gems) }) },
  ];
  return (
    <div className="v2-shell">
      <BaseScene items={shown} focus={focus} busy={busyIds(settled, now)} live={live} motion={motion} selected={draft ? null : selected ?? marked} alsoSelected={rowItems} flagged={trouble ? items.filter((i) => trouble.has(i.id)) : []} ghost={ghost} onGhostDrag={dragTo}
        onGrab={selected && selected.kind !== 'OBSTACLE' ? () => { pickUp(selected); } : undefined} onTapTile={(tile, at) => {
        if (placing) { dragTo(tile); return; }
        const hit = pickItem(items, at.wx, at.wz, maskAt);
        if (draft) { if (hit && hit.kind !== 'OBSTACLE') { playSound('tap'); pickUp(hit); } return; }
        if (hit) { playSound('tap'); haptic('tap'); setPicked({ id: hit.id, at: performance.now() }); }
        setSelectedId(hit?.id ?? null);
      }}>
        {parked.length > 0 && <Suspense fallback={null}><ParkedFleet parked={parked} /></Suspense>}
        {!ghost && !draft && <Suspense fallback={null}><MachineLayer raised={raised} machines={machines} marks={marks} ready={ready} items={items} now={now} onCollect={collect}
          title={selected ? { item: selected, name: t(`base2.items.${itemKey(selected.type)}`), level: selected.level > 0 ? t('base2.card.level', { level: selected.level }) : null } : null} /></Suspense>}
      </BaseScene>
      <header className="gk-hudbar v2-shell__bar">
        <div className="min-w-0 flex-1"><ResourceHud items={pills} /></div>
      </header>
      <div className="v2-shell__chips">
        <StatusChip glyph="home" tone="self" label={t('base2.km', { level: hud.km })} value={String(hud.km)} />
        <StatusChip glyph="star" tone="info" label={t('base2.trophies', { value: full(hud.trophies) })} value={full(hud.trophies)} />
        <StatusChip glyph="repair" tone={hud.builders.idle > 0 ? 'good' : 'warn'}
          label={t('base2.builders', { idle: hud.builders.idle, total: hud.builders.total })} value={`${String(hud.builders.idle)}/${String(hud.builders.total)}`}
          drop onPress={() => { setBuildersOpen(true); }} />
        {hud.shieldLeftMs > 0 && (
          <StatusChip glyph="shield" tone="good" label={t('base2.shield', { time: countdown(hud.shieldLeftMs) })} value={countdown(hud.shieldLeftMs)} />
        )}
        {calm && (
          <span className="v2-shell__edit">
            <RoundButton small glyph="move" label={t('base2.edit.open')} onPress={() => { setSelectedId(null); setDraft({}); }} />
          </span>
        )}
      </div>
      {refusal && (
        <div className="v2-shell__toast">
          <Banner variant="toast" tone="warn" glyph="warn" title={t(`base2.refuse.${refusalKey(refusal.code)}`, { km: refusal.params?.km ?? '' })} />
        </div>
      )}
      {placing && (
        <div className="v2-shell__card">
          <PlacementBar type={placing.type} moving={placing.moving !== undefined} fits={draft ? true : ghost?.fits ?? false} held={have}
            docks={settled.econ.buildings.filter((b) => b.type === 'BUILDER_DOCK').length}
            onConfirm={confirm} onCancel={() => { setPlacing(null); }} />
        </div>
      )}
      {alarm && (
        <div className="v2-shell__alarm">
          <Banner variant="strip" tone="hostile" glyph="attack" role="alert" title={t(`base2.raid.incoming.${alarm.phase}`)}
            {...(alarm.endsAt !== null ? { body: <span className="gk-num">{countdown(Math.max(0, alarm.endsAt - now))}</span> } : {})}
            {...(alarm.phase === 'FIGHTING' ? { action: <GameButton tone="danger" glyph="history" onPress={() => { setWatching(alarm.id); }}>{t('base2.log.watch')}</GameButton> } : {})} />
        </div>
      )}
      {calm && !alarm && lesson && (
        <div className="v2-shell__alarm">
          <Banner variant="strip" tone="info" glyph="help" title={t(`base2.tutorial.${lesson}`)}
            body={<span className="gk-num">{t('base2.tutorial.step', { n: LESSONS.indexOf(lesson) + 1 })}</span>}
            action={lesson === 'PRACTICE'
              ? <GameButton tone="action" glyph="attack" onPress={() => { setPracticing(true); }}>{t('base2.tutorial.go')}</GameButton>
              : <Chip label={t('base2.tutorial.skip')} onPress={() => { learn({ skipped: true }); }}>{t('base2.tutorial.skip')}</Chip>} />
        </div>
      )}
      {calm && mine && mineStatus && (
        <div className="v2-shell__raid">
          <TimerPlate tone="hostile" glyph="attack" remaining={mineStatus.endsAt === null ? 0 : Math.max(0, mineStatus.endsAt - now)} total={mineStatus.totalMs}
            time={mineStatus.endsAt === null ? '' : countdown(Math.max(0, mineStatus.endsAt - now))} title={t(`base2.raid.phase.${mineStatus.phase}`)}
            label={t('base2.raid.status')} onPress={() => { setRaidOpen(true); }} />
        </div>
      )}
      {calm && (
        <div className="v2-shell__actions v2-shell__actions--left">
          <GameButton tone="danger" glyph="attack" detail={t('base2.raid.army', flyable)} onPress={() => { setRaidOpen(true); }}>{t('base2.raid.open')}</GameButton>
          <RoundButton glyph="rocket" label={t('base2.army.open')} onPress={() => { setArmyTab('SHIPYARD'); }} />
          <RoundButton glyph="history" label={t('base2.log.open')} count={unseen} onPress={openLog} />
        </div>
      )}
      {logOpen && <BattleLogSheet now={now} onWatch={(id) => { setLogOpen(false); setWatching(id); }} onClose={() => { setLogOpen(false); }} />}
      {raidOpen && <RaidSheet doc={settled} raid={mine} now={now} onRefused={onRefused} onAttack={() => { setRaidOpen(false); setFighting(true); }} onClose={() => { setRaidOpen(false); }} />}
      {armyTab && (
        <ArmySheet view={armyView(settled, now)} now={now} tab={armyTab} held={have} onTab={setArmyTab}
          onCommand={(cmd) => { if (send(cmd) && cmd.kind === 'TRAIN') playSound('weld'); }} onClose={() => { setArmyTab(null); }} />
      )}
      {calm && (
        <div className="v2-shell__actions">
          <GameButton tone="action" glyph="crate" onPress={() => { setShopOpen(true); }}
            detail={news > 0 ? t('base2.shop.news', { count: news }) : undefined}>{t('base2.shop.open')}</GameButton>
        </div>
      )}
      {info && isBaseItemType(info.type) && <InfoSheet type={info.type} level={info.level} onClose={() => { setInfo(null); }} />}
      {buildersOpen && <BuilderSheet doc={settled} now={now} idle={hud.builders.idle} held={have} gems={settled.econ.gems} onCommand={send} onGo={go} onClose={() => { setBuildersOpen(false); }} />}
      {story && <ResourceSheet resource={story} doc={settled} machines={machines} onClose={() => { setStory(null); }}
        onCollect={() => { const from = document.querySelector(`[data-pill="${story}"]`)?.getBoundingClientRect(); setStory(null); if (from) collectAll(story, from); }} />}
      {shopOpen && <ShopSheet doc={settled} held={have} onChoose={choose} onClose={() => { setShopOpen(false); }} />}
      {draft && !placing && (
        <div className="v2-shell__card">
          <ContextCard tone="self" glyph="move" eyebrow={t('base2.edit.title')}
            title={trouble && trouble.size > 0 ? t('base2.edit.trouble', { count: trouble.size }) : t('base2.edit.hint')}
            actions={(
              <>
                <GameButton tone="steel" onPress={() => { setDraft(null); }}>{t('base2.edit.cancel')}</GameButton>
                <GameButton tone="action" heavy onPress={saveLayout} disabledReason={trouble && trouble.size > 0 ? t('base2.edit.fix') : null}>
                  {t('base2.edit.save', { count: draftMoves(settled, draft).length })}
                </GameButton>
              </>
            )}
            onDismiss={() => { setDraft(null); }} dismissLabel={t('base2.edit.cancel')} />
        </div>
      )}
      {card && !placing && !draft && (
        <div className="v2-shell__card">
          <BuildingCard card={card} now={now} held={settled.econ.resources} gems={settled.econ.gems}
            open={card.level > 0 && OPENS[card.type] !== undefined ? { label: t(`base2.army.tabs.${OPENS[card.type] ?? 'SHIPYARD'}`), onPress: () => { setArmyTab(OPENS[card.type] ?? 'SHIPYARD'); } } : undefined}
            onCommand={(cmd) => {
              if (send(cmd) && cmd.kind === 'COLLECT') { playSound('cargo'); learn({ collected: true }); }
            }}
            onInfo={card.level > 0 && isBaseItemType(card.type) ? () => { setInfo({ type: card.type, level: card.level }); } : undefined}
            onMove={() => {
              const item = items.find((i) => i.id === card.id);
              if (item) pickUp(item);
            }}
            onRow={card.kind === 'WALL' && lineOf && lineOf.ids.length > 1 ? chooseRow : undefined}
            onClose={() => { setSelectedId(null); }} />
        </div>
      )}
    </div>
  );
}
