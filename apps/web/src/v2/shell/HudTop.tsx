import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useCollect,
  useGalaxyEvents,
  useMaintenanceNotice,
  useMining,
  usePending,
  useMonuments,
  usePlanet,
  useSeason,
  useTraffic,
} from '../../api/queries.js';
import { hpRadiationApplies } from '@astera/rules';
import { useWorld } from '../../api/world.js';
import { collectState } from '../../lib/collect.js';
import { compact } from '../../lib/format.js';
import { haptic } from '../../lib/haptics.js';
import { nowEntries } from '../../lib/nowLine.js';
import { monumentPendingThreads } from '../../lib/monumentFlights.js';
import type { FlightFocus } from '../../lib/flights.js';
import { useProjected } from '../../lib/projection.js';
import { useNow } from '../../lib/time.js';
import { describe, useToast } from '../../ui/Toast.js';
import { NowLine } from '../hud/NowLine.js';
import { useBaseGame } from '../../v2base/baseGame.js';
import { nudgeV2Coach } from '../../v2base/V2TutorialCoach.js';
import { STORE, baseStock } from '../../v2base/hudModel.js';
import { useLandedGems } from '../../v2base/gemsLanding.js';
import { useBaseHud } from '../../v2base/useBaseHud.js';
import { FoughtCall, orbitCall } from '../../v2base/OrbitCall.js';
import { raidStatus } from '../../v2base/raidModel.js';
import { StatusLine } from '../hud/StatusLine.js';
import { TopBar, type CollectionTransfer, type TopBarProps } from '../hud/TopBar.js';
import { useLandedStock } from '../../v2base/haul.js';
import { useSchoolPresentation } from '../../onboarding/flightSchool/presentation.js';
import { gateOf } from '../../starter/gate.js';

/** A commander's initials for the medallion: the first letters of two words, or the first two of one. */
export function initials(name: string, language: string): string {
  const words = name.trim().split(/\s+/).filter((word) => word.length > 0);
  const letters = words.length > 1
    ? words.slice(0, 2).map((word) => Array.from(word)[0] ?? '')
    : Array.from(words[0] ?? '').slice(0, 2);
  return letters.join('').toLocaleUpperCase(language);
}

/** The top bar, its figures waiting for a haul on its way down to the base (a frame at a time, so it alone redraws). */
function LandingBar(props: TopBarProps) {
  return <TopBar {...props} stock={useLandedStock(props.stock)} />;
}

export interface HudTopProps {
  commander: string;
  /** The medallion at the end of the top bar: the menu. */
  onCommander: () => void;
  /** The world mark: the Worlds sheet. */
  onWorlds: () => void;
  /** A resource meter: the economy detail. */
  onEconomy: () => void;
  /** The gem pill: open the Gem store (owner 2026-12-18). */
  onGems?: () => void;
  /** The Now line's timers sheet, held by the shell. */
  nowOpen: boolean;
  onNow: (open: boolean) => void;
  onFocusCraft: (focus: FlightFocus) => void;
  /** E11: the desk tab bar, drawn in the top bar (the shell decides when). */
  tabs?: ReactNode;
  /** The galaxy itself is on screen, with the card of a fleet over its target at its foot. */
  galaxy?: boolean;
  /** The base stands under the bar (v2): it tells its own clocks, so the Now line and the marks stand aside. */
  onBase?: boolean;
}

/**
 * THE TOP OF THE v2 SHELL, WIRED. Spec B1, B2 (docs/ui-v2/gozlemevi.md).
 *
 * Reads the active world, the season's shield, the feed, the flights and the
 * galaxy's events, and hands them to the top bar and the Now line — the two
 * presentational pieces never fetch. The stores are projected so the meters move
 * between fetches the way the old header's did.
 */
export function HudTop({ commander, onCommander, onWorlds, onEconomy, onGems, nowOpen, onNow, onFocusCraft, tabs, galaxy = false, onBase = false }: HudTopProps) {
  const { t, i18n } = useTranslation();
  const now = useNow(1_000);
  const school = useSchoolPresentation();
  const { activePlanetId, capitalPlanetId, worlds } = useWorld();
  const planet = usePlanet();
  // Every second: the works fill while the player watches, and the planet query has no poll.
  const held = useProjected(planet.data?.planet, planet.dataUpdatedAt, 1_000);
  const collect = useCollect();
  const [transfer, setTransfer] = useState<(CollectionTransfer & { planetId: string }) | null>(null);
  useEffect(() => {
    if (transfer === null) return;
    const timer = window.setTimeout(() => { setTransfer(null); }, 1_200);
    return () => { window.clearTimeout(timer); };
  }, [transfer]);
  const say = useToast();
  const float = useRef<HTMLDivElement>(null);
  const badges = useRef<HTMLDivElement>(null);
  /*
    How far the Now line floats over the galaxy (`--v2-float-h`), and how tall the status
    column hanging under it on the left is (`--v2-badges-h`, H1): the galaxy's corners start
    under the line, its events under the column, so nothing covers anything.
  */
  useEffect(() => {
    const line = float.current;
    const column = badges.current;
    if (!line || !column || typeof ResizeObserver === 'undefined') return undefined;
    const root = document.documentElement.style;
    const observer = new ResizeObserver(() => {
      root.setProperty('--v2-float-h', `${String(line.offsetHeight)}px`);
      root.setProperty('--v2-badges-h', `${String(column.offsetHeight)}px`);
    });
    observer.observe(line);
    observer.observe(column);
    return () => {
      observer.disconnect();
      root.removeProperty('--v2-float-h');
      root.removeProperty('--v2-badges-h');
    };
  }, []);
  const season = useSeason().data;
  const pending = usePending().data?.pending ?? [];
  const monuments = useMonuments(hpRadiationApplies(planet.data?.rulesetVersion ?? 0)).data;
  const threads = [...pending.map(thread => school?.pausedIncoming && thread.kind === 'incoming'
    ? { ...thread, arriveAt: new Date(now + school.legSeconds * 1000) } : thread), ...monumentPendingThreads(monuments, now)];
  const runs = useMining().data?.runs ?? [];
  const events = useGalaxyEvents().data?.events ?? [];
  const maintenance = useMaintenanceNotice();
  const contacts = useTraffic().data?.contacts ?? [];
  const game = useBaseGame();
  const base = useBaseHud(game !== null);
  const gems = useLandedGems(base?.gems ?? 0);
  const raids = game?.raids;

  const data = planet.data;
  const active = worlds.find((world) => world.planet.id === activePlanetId) ?? null;
  // On a base season the base owns the shield; the season's is the old game's (G-07).
  const shieldUntil = base ? (base.shieldLeftMs > 0 ? new Date(now + base.shieldLeftMs) : null) : season?.shieldUntil ?? null;
  const boostUntil = data?.planet.productionBoostUntil ?? null;
  const signalUntil = data?.planet.signalBoostUntil ?? null;

  /*
    THE WORKS, ON THE TOP BAR (owner, 2026-09-25): the same reading, request and toast the
    collect bubble and the Base's pool used — both gone, this is where the works are read.
  */
  // A base world has no works (v2 G5): its collectors stand in the base.
  const world = game ? undefined : data?.planet;
  const works = world ? {
    state: collectState({
      caps: { alloy: world.bufferAlloyCap, crystal: world.bufferCrystalCap, deuterium: world.bufferDeuteriumCap },
      works: { alloy: held.bufferAlloy, crystal: held.bufferCrystal, deuterium: held.bufferDeuterium },
      store: { alloy: held.alloy, crystal: held.crystal, deuterium: held.deuterium },
      storeCaps: { alloy: world.alloyCap, crystal: world.crystalCap, deuterium: world.deuteriumCap },
    }),
    pending: collect.isPending,
    onCollect: () => {
      haptic('commit');
      collect.mutate(undefined, {
        onSuccess: (result) => {
          setTransfer({
            id: Date.now(),
            planetId: result.planet.planet.id,
            each: {
              alloy: { from: result.planet.planet.alloy - result.moved.alloy, to: result.planet.planet.alloy },
              crystal: { from: result.planet.planet.crystal - result.moved.crystal, to: result.planet.planet.crystal },
              deuterium: { from: result.planet.planet.deuterium - result.moved.deuterium, to: result.planet.planet.deuterium },
            },
          });
          const moved = Math.round(result.moved.alloy + result.moved.crystal + result.moved.deuterium);
          const kept = Math.round(result.blocked.alloy + result.blocked.crystal + result.blocked.deuterium);
          say(
            kept > 0
              ? t('statusBar.works.collectedPartly', { moved: compact(moved), held: compact(kept) })
              : t('statusBar.works.collected', { amount: compact(moved) }),
            kept > 0 ? 'warn' : undefined,
          );
        },
        onError: (error) => { say(describe(error), 'error'); },
      });
    },
  } : undefined;

  const timers = {
    now,
    threads,
    contacts,
    runs,
    builds: data?.vacationUntil ? [] : [...(data?.queues?.CONSTRUCTION ?? []), ...(data?.queues?.YARD ?? [])],
    research: data?.vacationUntil ? [] : data?.researchQueue ?? [],
    events,
    shieldUntil,
    // D212: one figure per commander, published on every world's view.
    silentSpaceAt: data?.silentSpaceAt ?? null,
    maintenance: maintenance.data?.window ?? null,
    ...(raids ? { raids } : {}),
  };
  const called = galaxy && raids ? orbitCall(raids)?.id : undefined;
  const entries = nowEntries(timers).filter((entry) => called === undefined || entry.kind !== 'raid' || entry.raid.view.id !== called);
  // On the base the line's own fleet can be sent in from the line; the galaxy has its card for that (`OrbitCall`).
  const head = entries[0];
  const over = onBase && game && head?.kind === 'raid' ? { view: head.raid.view, ...raidStatus(head.raid.view, now) } : null;
  const waitingRaid = over && (over.canAttack || over.canJoin) ? over : null;
  /** The result of an attack made alone stands in the same place on the base; the galaxy has it at its foot. */
  const fought = onBase && game?.fought && !game.tutorialLocked && !game.handsOn ? game.fought : null;
  // An enemy fighting over the base is watched from the line there (owner 2026-12-25: the base says it nowhere else).
  const overBase = onBase && game && head?.kind === 'raid' && head.raid.view.role === 'DEFENDER' && head.raid.phase === 'FIGHTING' ? head.raid.view : null;
  // The sheet under the line lists the whole work queue (owner, 2026-10-06).
  const sheet = nowEntries(timers, 'sheet');

  return (
    <div className="relative shrink-0">
      {/*
        The brand strip that stood above the bar went (owner, 2026-11-14): the name lives on
        the loading screen and in the menu, and the bar takes the notch inset itself.
      */}
      <LandingBar
        {...(gateOf(data?.vessel).open('deuterium') ? {} : { hidden: ['deuterium'] as const })}
        {...(base ? { gems } : {})}
        stock={base ? baseStock(base) : {
          alloy: { value: held.alloy, cap: data?.planet.alloyCap ?? 0, safe: data?.planet.vaultProtected.alloy ?? 0 },
          crystal: { value: held.crystal, cap: data?.planet.crystalCap ?? 0, safe: data?.planet.vaultProtected.crystal ?? 0 },
          deuterium: { value: held.deuterium, cap: data?.planet.deuteriumCap ?? 0, safe: data?.planet.vaultProtected.deuterium ?? 0 },
        }}
        {...(works ? { works } : {})}
        transfer={transfer?.planetId === data?.planet.id ? transfer : null}
        commander={{ initials: initials(commander, i18n.language), name: commander }}
        onResource={game ? (resource) => { if (game.tutorialLocked) { nudgeV2Coach('refuse'); return; } game.openStore(STORE[resource]); } : onEconomy}
        {...(onGems ? { onGems } : {})}
        onCommander={onCommander}
        {...(tabs === undefined ? {} : { tabs })}
      />
      {/*
        Over the galaxy, under the bar (H1, owner 2026-11-16): the timers first and full width,
        then what holds over your worlds in a tight column on the left. It costs the scene no row.
      */}
      <div ref={float} data-now-float="" className="pointer-events-none absolute inset-x-0 top-full z-20 pt-1">
        <NowLine
          entries={entries}
          sheet={sheet}
          now={now}
          contacts={contacts}
          open={nowOpen}
          onOpen={() => {
            // On the base your own fleet's line opens its orders there; any other line opens the timers board.
            if (onBase && game && head?.kind === 'raid' && head.raid.view.role === 'ATTACKER') game.openOrders(head.raid.view.id);
            else onNow(true);
          }}
          onClose={() => { onNow(false); }}
          onFocus={onFocusCraft}
          {...(waitingRaid ? { call: { label: t(waitingRaid.canJoin ? 'base2.auto.join' : 'base2.live.attack'), onPress: () => { game?.attack(waitingRaid.view); } } } : overBase ? { call: { label: t('base2.log.watch'), onPress: () => { game?.watch(overBase.id); }, watch: true } } : {})}
        />
        {fought && (
          <div data-fought="" className="pointer-events-auto px-[var(--gk-gutter)] pt-1 pb-2">
            <FoughtCall key={fought.id} entry={fought} onOpen={() => { void game?.seeResult?.(fought.id); }} onClose={() => { game?.putAway?.(); }} />
          </div>
        )}
        <div ref={badges} data-hud-badges="" className="gk-hudcol absolute left-0 top-full">
          <StatusLine
            now={now}
            world={worlds.length > 1 && active ? { capital: active.planet.id === capitalPlanetId, name: active.planet.name } : null}
            // The base's own line says it there, beside the trophies and the drones.
            shield={shieldUntil && !onBase ? { until: shieldUntil.getTime(), kind: season?.shieldKind ?? 'NEWCOMER' } : null}
            recoveryUntil={boostUntil?.getTime() ?? null}
            signalUntil={signalUntil?.getTime() ?? null}
            newcomerUntil={data?.planet.newcomerBoostUntil?.getTime() ?? null}
            vacationUntil={data?.vacationUntil?.getTime() ?? null}
            onWorld={onWorlds}
            onHint={(text) => { say(text); }}
          />
        </div>
      </div>
    </div>
  );
}
