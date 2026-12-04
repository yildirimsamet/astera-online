import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HULLS, fleetCount, hullFuelRate, partitionCombatFleet, type Fleet, type MissionPace, type Vec3 } from '@astera/rules';
import { CAPSULE_TYPES, ORBIT_MS, SHIP_TYPES, capsulesCount, settleDoc, type CapsuleCounts } from '@astera/rules/base2d';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { PlanetView } from '../api/schemas.js';
import { useLaunch } from '../api/queries.js';
import { EmptyState, GameHold, Glyph, InfoPeek, SectionTag, UnitCard } from '../game-ui/index.js';
import { serverNow } from '../lib/clock.js';
import { compact, decimal } from '../lib/format.js';
import { flightModifiers } from '../lib/navigation.js';
import { clockTime, duration, durationPrecise } from '../lib/time.js';
import { PaceRow } from '../ui/PaceRow.js';
import { SpendBar } from '../ui/SpendBar.js';
import { describe, useToast } from '../ui/Toast.js';
import { Figure, Figures } from '../v2/kit/Figure.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { capsuleArt, itemArt } from './art.js';
import { shipArt } from './kitModels.js';
import { baseLaunchPlan, wholeFleet } from './launchPlan.js';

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
  const { t } = useTranslation();
  const say = useToast();
  const api = useApi();
  const launch = useLaunch();
  const base = useQuery({ queryKey: keys.v2Base, queryFn: () => api.v2Base() }).data;
  const settled = base ? settleDoc(base.doc, Math.max(serverNow(), base.doc.econ.settledAt)) : undefined;
  const techs = settled?.techs;
  const readyCapsules = settled?.capsules ?? {};
  const capsuleTypes = CAPSULE_TYPES.filter((c) => (readyCapsules[c] ?? 0) > 0);
  const ready = planet.fleetCombatReady ?? partitionCombatFleet(planet.fleet, planet.fleetDamage).eligible;
  const [sending, setSending] = useState<Fleet>(() => wholeFleet(ready));
  const [chosenCapsules, setChosenCapsules] = useState<CapsuleCounts>({});
  const [wanted, setWanted] = useState<MissionPace>(1);
  const mods = useMemo(() => flightModifiers(planet), [planet]);
  // The cargo rocket (owner 2026-12-04, L10): no pad on the base, or a raid of ours standing over a target, is known here;
  // a rocket still on its way out or home is the server's to refuse.
  const raids = useQuery({ queryKey: keys.v2Raids, queryFn: () => api.v2Raids() }).data;
  const rocket = settled && !settled.econ.buildings.some((b) => b.type === 'LAUNCH_PAD' && b.level > 0) ? 'NO_PAD' as const
    : raids?.some((r) => r.role === 'ATTACKER' && r.status !== 'RESOLVED' && r.status !== 'TURNED') ? 'CAPSULE_AWAY' as const : null;
  const plan = baseLaunchPlan(
    { position: planet.planet.position, ready, deuterium: planet.planet.deuterium, baysFree: planet.flight.total - planet.flight.used, mods, rocket, ...(techs ? { techs } : {}) },
    target.position, sending, wanted,
  );
  const types = SHIP_TYPES.filter((s) => (ready[s] ?? 0) > 0);
  const total = fleetCount(sending);
  const stays = types.reduce((n, s) => n + (ready[s] ?? 0), 0) - total;
  const flying = plan.minutes > 0;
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
    <Sheet detents={['full']} kit={{ tone: 'hostile' }} title={title} onClose={onClose}
      eyebrow={[t(neutral ? 'base2.neutral.label' : 'base2.launch.title'), planet.planet.name, t('launch.range', { d: plan.distance.toFixed(0) })].join(' · ')}
      footer={(
        <div className="gk gk-launch__commit">
          <div className="gk-launch__price">
            <InfoPeek about={t('base2.launch.about')} lead={<Glyph id="clock" />} fact={<span>{t('base2.launch.orbit', { minutes: ORBIT_MS / 60_000 })}</span>}
              rule={<p className="gk-sub">{t('base2.launch.recall')}</p>} />
          </div>
          <SpendBar inline stock={planet.planet.deuterium} spend={plan.fuel} tone="deuterium" label={t('launch.fuel')} />
          <GameHold weight="spends" glyph="attack" commitSound="impact" label={t('base2.launch.send', { count: total })}
            disabledReason={launch.isPending ? t('launch.launching') : plan.refusal && t(`base2.launch.${plan.refusal}`)} onCommit={commit} />
        </div>
      )}>
      <div className="gk gk-launch">
        {types.length === 0 ? <EmptyState art={itemArt('SHIPYARD', 1)} title={t('base2.raid.noShips')} body="" /> : (
          <div className="gk-unitgrid">
            {types.map((s) => (
              <UnitCard key={s} name={t(`base2.ships.${s}`)} art={shipArt(s)} home={ready[s] ?? 0} chosen={sending[s] ?? 0}
                onChange={(n) => { setSending((was) => ({ ...was, [s]: n })); }}
                stats={[
                  { id: 'speed', glyph: 'speed', label: t('action.statSpeed'), value: compact(HULLS[s].speed) },
                  { id: 'fuel', glyph: 'fuel', label: t('action.statFuelPer'), value: decimal(hullFuelRate(s)) },
                ]} />
            ))}
          </div>
        )}
        {capsuleTypes.length > 0 && (
          <div className="grid gap-2">
            <SectionTag>{t('base2.army.tabs.CAPSULES')}</SectionTag>
            <div className="gk-unitgrid">
              {capsuleTypes.map((c) => (
                <UnitCard key={c} name={t(`base2.capsules.items.${c}.name`)} art={capsuleArt(c)}
                  home={readyCapsules[c] ?? 0} chosen={Math.min(readyCapsules[c] ?? 0, chosenCapsules[c] ?? 0)}
                  onChange={(n) => { setChosenCapsules((was) => ({ ...was, [c]: n })); }} />
              ))}
            </div>
          </div>
        )}
        <PaceRow paces={plan.paces} pace={plan.pace} onChange={setWanted}
          {...(flying ? { comparison: { fuel: plan.fuel, fullFuel: plan.full.fuel, minutes: plan.minutes, fullMinutes: plan.full.minutes } } : {})} />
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
