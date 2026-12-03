import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { BaseDoc } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { GalaxyWorld } from '../api/v2Schemas.js';
import { ActionTile, RoundButton } from '../game-ui/index.js';
import { playSound } from '../lib/sound.js';
import { serverNow } from '../lib/clock.js';
import type { Focus } from '../galaxy/FocusPanel.js';
import { V2_ART } from '../ui/assets.js';
import { contactsOf, nextTarget, planetsOf, probeAt, threadsOf, universeOf } from './galaxyModel.js';
import { PlanetCard } from './PlanetCard.js';
import { FleetSheet } from './RaidSheet.js';
import type { Refusal } from './useBaseCommand.js';

const GalaxyCanvas = lazy(() => import('../galaxy/GalaxyCanvas.js').then((m) => ({ default: m.GalaxyCanvas })));
const NONE: readonly never[] = [];

/**
 * THE GALAXY, AND THE UNIVERSE PAST IT (owner 2026-12-03, item 5: "Evren → Galaksi → Üs"). The galaxy the game
 * already has, drawn from the bases of this commander's galaxy. A tapped planet opens its card; probes and fleets
 * are sent from there. `seek`: opened by Attack, with the first suggested target in hand.
 */
interface Props {
  doc: BaseDoc;
  km: number;
  now: number;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  seek: boolean;
  /** A raid is under way: no second fleet, its own sheet instead. */
  busy: boolean;
  /** The bar, the alarm and the raid's clock, as on the base. */
  children: ReactNode;
  onRaid: () => void;
  onRefused: (r: Refusal) => void;
  onHome: () => void;
}

export function V2GalaxyScreen({ doc, km, now, held, seek, busy, children, onRaid, onRefused, onHome }: Props) {
  const { t } = useTranslation();
  const api = useApi();
  const client = useQueryClient();
  const query = useQuery({ queryKey: keys.v2Galaxy, queryFn: () => api.v2Galaxy(), refetchInterval: 20_000 });
  const targets = useQuery({ queryKey: keys.v2RaidTargets, queryFn: () => api.v2RaidTargets() });
  const view = query.data;
  const [focus, setFocus] = useState<Focus | null>(null);
  const [seeking, setSeeking] = useState(seek);
  const [universe, setUniverse] = useState(false);
  const [atLimit, setAtLimit] = useState(false);
  const [homeSignal, setHomeSignal] = useState(0);
  const [ready, setReady] = useState(false);
  const [sending, setSending] = useState<GalaxyWorld | null>(null);

  // A leg that ends is drawn ended on its own second, not on the next read.
  const ended = view ? [...view.flights.map((f) => f.endAt), ...view.probes.map((p) => p.arrivesAt)].filter((at) => Date.parse(at) <= now).length : 0;
  useEffect(() => { if (ended > 0) void client.invalidateQueries({ queryKey: keys.v2Galaxy }); }, [ended, client]);
  const worlds = view?.worlds;
  const planets = useMemo(() => (view ? planetsOf(view, (level) => t('base2.galaxy.level', { km: level })) : NONE), [worlds, t]);
  const [threads, contacts] = useMemo(() => (view ? [threadsOf(view, serverNow()), contactsOf(view, serverNow())] : [NONE, NONE]), [view?.worlds, view?.flights, view?.probes, ended]);
  const balls = useMemo(() => (view ? universeOf(view) : undefined), [view?.galaxies, view?.ordinal]);
  const home = planets.find((p) => p.isSelf);

  const list = targets.data;
  const focusedId = focus?.kind === 'planet' ? focus.id : null;
  const find = () => {
    const next = nextTarget(list ?? [], focusedId);
    if (next === null) { onRefused({ code: 'NO_TARGET' }); return; }
    setFocus({ kind: 'planet', id: next });
  };
  useEffect(() => {
    if (!seeking || !list || !ready) return;
    setSeeking(false);
    const first = nextTarget(list, null);
    if (first !== null) setFocus({ kind: 'planet', id: first });
  }, [seeking, list, ready]);

  /** A fleet just sent is followed as it leaves. */
  const [leaving, setLeaving] = useState<string | null>(null);
  useEffect(() => {
    if (leaving === null || !threads.some((x) => x.id === leaving)) return;
    setLeaving(null);
    setFocus({ kind: 'thread', key: leaving });
  }, [leaving, threads]);

  const choose = (next: Focus | null) => {
    if (next) playSound('tap');
    if (next?.kind === 'thread') {
      // A probe in flight leads to what it flies at; a fleet is followed, and its orders are a press away.
      const flown = threads.find((x) => x.id === next.key);
      if (flown?.kind === 'probe' && flown.targetPlanetId) { setFocus({ kind: 'planet', id: flown.targetPlanetId }); return; }
      onRaid();
    }
    setFocus(next);
  };
  const probe = useMutation({
    mutationFn: (target: string) => api.v2SendProbe(target),
    onSuccess: () => {
      playSound('launch');
      void client.invalidateQueries({ queryKey: keys.v2Galaxy });
      void client.invalidateQueries({ queryKey: keys.v2Base });
    },
    onError: (error) => { onRefused({ code: error instanceof ApiError ? error.code : 'NETWORK' }); void client.invalidateQueries({ queryKey: keys.v2Galaxy }); },
  });

  const chosen = view && focusedId !== null ? view.worlds.find((w) => w.id === focusedId) ?? null : null;
  const card = chosen && !universe && !sending;
  return (
    <div className="v2-base v2-galaxy">
      <Suspense fallback={null}>
        {view && home && (
          <GalaxyCanvas planets={planets} pending={threads} contacts={contacts} asteroids={NONE} runs={NONE} wrecks={NONE}
            homePosition={home.position} activePlanetId={home.id} aegisLevel={0} seasonStart={undefined} focus={focus} onFocus={choose}
            homeSignal={homeSignal} onReady={() => { setReady(true); }}
            universe={{ view: balls, open: universe, onLimit: setAtLimit, onOpen: () => { setUniverse(true); setFocus(null); }, onClose: () => { setUniverse(false); },
              words: { main: t('base2.galaxy.title', { number: view.ordinal }), you: t('base2.galaxy.you'),
                name: (n) => t('base2.galaxy.title', { number: n }), count: (n) => t('base2.galaxy.bases', { count: n }) } }} />
        )}
      </Suspense>
      <div className="v2-galaxy__cover" data-open={ready} aria-hidden={ready}><span className="gk-spin" role="img" aria-label={t('base2.galaxy.loading')} /></div>
      {children}
      {universe ? (
        <div className="v2-base__left"><ActionTile big art={V2_ART.galaxy} tone="self" label={t('base2.galaxy.open')} spoken={t('base2.galaxy.back')} onPress={() => { setUniverse(false); }} /></div>
      ) : !card && (
        <>
          <div className="v2-base__left">
            <RoundButton art={V2_ART.universe} label={t('base2.galaxy.universe')} lit={atLimit} onPress={() => { setFocus(null); setUniverse(true); }} />
            <ActionTile big art={V2_ART.base} tone="self" label={t('base2.galaxy.base')} onPress={onHome} />
          </div>
          <div className="v2-base__right">
            <RoundButton glyph="target" label={t('base2.galaxy.mine')} onPress={() => { setFocus(home ? { kind: 'planet', id: home.id } : null); setHomeSignal((n) => n + 1); }} />
            <ActionTile big art={V2_ART.attack} tone="danger" label={t('base2.galaxy.find')} onPress={find} />
          </div>
        </>
      )}
      {card && view && (
        <div className="v2-galaxy__card">
          {chosen.block === null && (
            <div className="v2-galaxy__next"><RoundButton glyph="next" label={t('base2.galaxy.find')} onPress={find} /></div>
          )}
          <PlanetCard world={chosen} own={chosen.id === view.me} probe={probeAt(view, chosen.id)} now={now} myKm={km} held={held}
            onEnter={onHome} onAttack={() => { if (busy) onRefused({ code: 'RAID_IN_PROGRESS' }); else setSending(chosen); }}
            onProbe={() => { if (!probe.isPending) probe.mutate(chosen.id); }} onClose={() => { setFocus(null); }} />
        </div>
      )}
      {sending && (
        <FleetSheet doc={doc} target={sending} onRefused={onRefused} onClose={() => { setSending(null); }}
          onLaunched={(id) => { setSending(null); setFocus(null); setLeaving(id); void client.invalidateQueries({ queryKey: keys.v2Galaxy }); }} />
      )}
    </div>
  );
}
