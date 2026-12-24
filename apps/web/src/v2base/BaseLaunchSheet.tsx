import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HULLS, fleetCount, hullFuelRate, partitionCombatFleet, type Fleet, type MissionPace, type Vec3 } from '@astera/rules';
import {
  CAPSULE_TYPES, NEUTRAL_HAULS, RAID_CAPSULE_KINDS, SHIP_TYPES, applyWideHold, capsulesCount, cargoHold, researchLevel, settleDoc, type CapsuleCounts, type CapsuleType,
} from '@astera/rules/base2d';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { PlanetView } from '../api/schemas.js';
import { useLaunch, usePending } from '../api/queries.js';
import { EmptyState, GameHold, Glyph, SectionTag, SkillPick, UnitCard } from '../game-ui/index.js';
import { serverNow } from '../lib/clock.js';
import { useV2Base } from './baseQuery.js';
import { compact, decimal } from '../lib/format.js';
import { flightModifiers } from '../lib/navigation.js';
import { clockTime, countdown, duration, durationPrecise } from '../lib/time.js';
import { RESOURCE_ART } from '../ui/assets.js';
import { PaceRow } from '../ui/PaceRow.js';
import { SpendBar } from '../ui/SpendBar.js';
import { describe, useToast } from '../ui/Toast.js';
import { Figure, Figures } from '../v2/kit/Figure.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { CAPSULE_ART, itemArt } from './art.js';
import { useShipArt } from './shipSkin.js';
import { baseLaunchPlan, wholeFleet } from './launchPlan.js';
import { shieldCost, shieldLine } from './ownShield.js';
import { neutralDay } from './raidModel.js';
import { rocketHome, rocketRefusal } from './rocketHome.js';
import { capsuleEffect, shipLiftOf } from './armyModel.js';
import { shipStats } from './shipInfo.js';

/**
 * THE FLEET LEAVES FOR A BASE (owner 2026-12-03: "uçuşlar eskisi gibi"; notebook §11 G5). The ships, how fast, the
 * fuel, when it arrives and is home; then one held press. What it meets is not weighed here: the battle is fought by
 * hand from orbit.
 */
export function BaseLaunchSheet({ planet, target, title, neutral = false, onLaunched, onClose }: {
  planet: PlanetView;
  target: { id: string; position: Vec3 };
  title: string;
  neutral?: boolean;
  onLaunched: () => void;
  onClose: () => void;
}) {
  const shipArt = useShipArt();
  const { t } = useTranslation();
  const say = useToast();
  const api = useApi();
  const launch = useLaunch();
  const base = useV2Base().data;
  const settled = base ? settleDoc(base.doc, Math.max(serverNow(), base.doc.econ.settledAt)) : undefined;
  const tree = settled?.tree;
  const readyCapsules = settled?.capsules ?? {};
  const capsuleTypes = CAPSULE_TYPES.filter((c) => (readyCapsules[c] ?? 0) > 0);
  const ready = planet.fleetCombatReady ?? partitionCombatFleet(planet.fleet, planet.fleetDamage).eligible;
  const [sending, setSending] = useState<Fleet>(() => wholeFleet(ready));
  const [chosenCapsules, setChosenCapsules] = useState<CapsuleCounts>({});
  const going = (c: CapsuleType) => (chosenCapsules[c] ?? 0) > 0;
  const kindsGoing = capsuleTypes.filter(going).length;
  const [wanted, setWanted] = useState<MissionPace>(1);
  const mods = useMemo(() => flightModifiers(planet), [planet]);
  // The cargo rocket (owner 2026-12-04, L10): `rocketHome` is the one rule for where it is.
  const raids = useQuery({ queryKey: keys.v2Raids, queryFn: () => api.v2Raids() }).data;
  const flights = usePending().data?.pending;
  const hasPad = settled?.econ.buildings.some((b) => b.type === 'LAUNCH_PAD' && b.level > 0) ?? true;
  const padLevel = Math.max(0, ...(settled?.econ.buildings ?? []).map((b) => (b.type === 'LAUNCH_PAD' ? b.level : 0)));
  // What it brings home at most, Wide Hold's extra included, as the server pays it.
  const hold = padLevel > 0 ? applyWideHold(cargoHold(padLevel), tree) : null;
  const rocket = rocketRefusal(rocketHome(hasPad, raids ?? [], Date.now(), flights ?? []));
  const plan = baseLaunchPlan(
    { position: planet.planet.position, ready, deuterium: planet.planet.deuterium, baysFree: planet.flight.total - planet.flight.used, mods, rocket, ...(tree ? { tree } : {}) },
    target.position, sending, wanted,
  );
  const types = SHIP_TYPES.filter((s) => (ready[s] ?? 0) > 0);
  const total = fleetCount(sending);
  const stays = types.reduce((n, s) => n + (ready[s] ?? 0), 0) - total;
  const flying = plan.minutes > 0;
  // A neutral base costs no shield; a shield over before the fleet arrives has nothing to lose.
  const shield = neutral ? null : shieldCost(base?.shieldUntil, serverNow(), serverNow() + plan.minutes * 60_000);
  const log = useQuery({ queryKey: keys.v2RaidLog, queryFn: () => api.v2RaidLog(), enabled: neutral, staleTime: 60_000 }).data;
  const day = neutral ? neutralDay(log ?? [], serverNow() + plan.minutes * 60_000) : null;
  const at = (minutes: number) => clockTime(new Date(serverNow() + minutes * 60_000));
  const commit = () => {
    const caps: CapsuleCounts = {};
    for (const c of capsuleTypes) {
      const n = Math.min(readyCapsules[c] ?? 0, chosenCapsules[c] ?? 0);
      if (n > 0) caps[c] = n;
    }
    launch.mutate({
      targetPlanetId: target.id, fleet: sending, pace: plan.pace,
      ...(capsulesCount(caps) > 0 ? { capsules: caps } : {}),
      ...(planet.honorBenefits ? { expectedHonorTier: planet.honorBenefits.tier } : {}),
    }, {
      onSuccess: () => { say(t('base2.launch.sent', { time: duration(plan.minutes) })); onLaunched(); },
      onError: (error) => { say(describe(error), 'error'); },
    });
  };
  return (
    <Sheet detents={['full']} kit={{ tone: 'hostile' }} title={title} {...(neutral ? { titleLang: 'en' } : {})} onClose={onClose}
      eyebrow={[t('base2.launch.title'), planet.planet.name, t('launch.range', { d: plan.distance.toFixed(0) })].join(' · ')}
      footer={(
        <div className="gk gk-launch__commit">
          {shield && <p data-own-shield className="gk-inote" data-tone="warn"><Glyph id="shield" />{shieldLine(shield, t)}</p>}
          {day?.fullAt && (
            <p data-neutral-day className="gk-inote" data-tone="warn">
              <Glyph id="crate" />{t('base2.neutral.day', { count: NEUTRAL_HAULS.full, pct: day.pct, time: countdown(day.fullAt - serverNow()) })}
            </p>
          )}
          <SpendBar inline stock={planet.planet.deuterium} spend={plan.fuel} tone="deuterium" label={t('launch.fuel')} />
          <GameHold weight="spends" glyph="attack" commitSound="impact" label={t('base2.launch.send', { count: total })}
            disabledReason={launch.isPending ? t('launch.launching') : plan.refusal && t(`base2.launch.${plan.refusal}`)} onCommit={commit} />
        </div>
      )}>
      <div className="gk gk-launch">
        {types.length === 0 ? <EmptyState art={itemArt('SHIPYARD')} title={t('base2.raid.noShips')} body="" /> : (
          <div className="gk-unitgrid">
            {types.map((s) => {
              // What it hits (or mends) and how much it holds, at its researched level with research and parts (owner 2026-12-18, 12-24), then speed and fuel.
              const figures = settled ? shipStats(s, researchLevel(settled, s), shipLiftOf(settled, s)) : shipStats(s, 1);
              const hits = figures.find((f) => f.id === 'dps') ?? figures.find((f) => f.id === 'heal');
              const hull = figures.find((f) => f.id === 'hp');
              return (
                <UnitCard key={s} name={t(`base2.ships.${s}`)} art={shipArt(s)} home={ready[s] ?? 0} chosen={sending[s] ?? 0}
                  onChange={(n) => { setSending((was) => ({ ...was, [s]: n })); }}
                  stats={[
                    ...(hits ? [{ id: 'attack', glyph: hits.glyph, label: t(`base2.shipInfo.stats.${hits.id}`), short: t(`base2.launch.card.${hits.id === 'heal' ? 'heal' : 'dps'}`), value: compact(hits.now) }] : []),
                    ...(hull ? [{ id: 'hull', glyph: hull.glyph, label: t('base2.shipInfo.stats.hp'), short: t('base2.launch.card.hp'), value: compact(hull.now) }] : []),
                    { id: 'speed', glyph: 'speed', label: t('action.statSpeed'), short: t('base2.launch.card.speed'), value: compact(HULLS[s].speed) },
                    { id: 'fuel', glyph: 'fuel', label: t('action.statFuelPer'), short: t('base2.launch.card.fuel'), value: decimal(hullFuelRate(s)) },
                  ]} />
              );
            })}
          </div>
        )}
        {capsuleTypes.length > 0 && (
          <div className="grid gap-2">
            <SectionTag {...(capsuleTypes.length > RAID_CAPSULE_KINDS ? { aside: <span className="gk-num">{`${String(kindsGoing)}/${String(RAID_CAPSULE_KINDS)}`}</span> } : {})}>{t('base2.army.tabs.CAPSULES')}</SectionTag>
            {/* Said only to who has more kinds than may go, and from the start: the rows never move under the finger. */}
            {capsuleTypes.length > RAID_CAPSULE_KINDS && <p className="gk-sub">{t('base2.launch.capsuleKinds', { max: RAID_CAPSULE_KINDS })}</p>}
            {/* A capsule is a power to throw in the battle, not a ship (owner 2026-12-18): its orb, what it does, how many. */}
            <div className="grid gap-1.5">
              {capsuleTypes.map((c) => (
                <SkillPick key={c} data-capsule={c} name={t(`base2.capsules.items.${c}.name`)} effect={capsuleEffect(t, c, tree)}
                  art={CAPSULE_ART[c].art} accent={CAPSULE_ART[c].color}
                  have={readyCapsules[c] ?? 0} most={kindsGoing >= RAID_CAPSULE_KINDS && !going(c) ? 0 : readyCapsules[c] ?? 0} chosen={Math.min(readyCapsules[c] ?? 0, chosenCapsules[c] ?? 0)}
                  onChange={(n) => { setChosenCapsules((was) => ({ ...was, [c]: n })); }} />
              ))}
            </div>
          </div>
        )}
        {/* At full speed the fuel is in the footer and the time just below: the row speaks only of what another speed changes. */}
        <PaceRow paces={plan.paces} pace={plan.pace} onChange={setWanted}
          {...(flying && plan.pace !== 1 ? { comparison: { fuel: plan.fuel, fullFuel: plan.full.fuel, minutes: plan.minutes, fullMinutes: plan.full.minutes } } : {})} />
        {hold && (
          <p data-rocket-hold className="gk-rockethold">
            <Glyph id="crate" /><span className="gk-label">{t('base2.launch.hold')}</span>
            {([['ALLOY', 'alloy'], ['CRYSTAL', 'crystal'], ['DEUTERIUM', 'deuterium']] as const).map(([r, word]) => (
              <span key={r} className="gk-rockethold__n gk-num"><img src={RESOURCE_ART[word]} alt={t(`vocabulary.resource.${word}`)} />{compact(hold[r])}</span>
            ))}
          </p>
        )}
        <Figures>
          <Figure label={t('launch.arrive')} value={flying ? durationPrecise(plan.minutes) : t('launch.oneWayUnknown')} {...(flying ? { sub: t('now.at', { time: at(plan.minutes) }) } : {})} />
          <Figure label={t('launch.homeLabel')} value={flying ? at(plan.minutes * 2) : t('launch.oneWayUnknown')} {...(flying ? { sub: t('launch.exposedShort', { duration: duration(plan.minutes * 2) }) } : {})} />
          <Figure label={t('launch.bay')} value={`${String(planet.flight.used)} / ${String(planet.flight.total)}`} {...(planet.flight.used >= planet.flight.total ? { tone: 'threat' as const } : {})} />
        </Figures>
        <p className="gk-sub">{stays > 0 ? t('base2.launch.home', { count: stays }) : t('base2.launch.homeNone')}</p>
      </div>
    </Sheet>
  );
}
