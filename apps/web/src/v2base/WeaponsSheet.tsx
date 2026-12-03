import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BASE_EMP_MINUTES, BASE_WEAPONS, BOMB_WOUND, WEAPONS_WORKSHOP_LEVELS, weaponsOf, type BaseWeapon } from '@astera/rules/base2d';
import { keys } from '../api/keys.js';
import { useBuildDeathStar, useBuildRadiationBomb, usePlanet } from '../api/queries.js';
import type { PlanetView } from '../api/schemas.js';
import { CostLine, GameHold, Glyph, Lever } from '../game-ui/index.js';
import { describeError } from '../i18n/errors.js';
import { percent } from '../lib/format.js';
import { deathStarsOf } from '../lib/strategic.js';
import { countdown } from '../lib/time.js';
import { ArmCard, ArmSpecs, ArmStatus, ArmStock } from '../ui/ArmCard.js';
import { ATMOSPHERE } from '../ui/atmosphere.js';
import { useToast } from '../ui/Toast.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { itemArt } from './art.js';

/**
 * THE WEAPONS WORKSHOP'S SHEET (owner 2026-12-03, G7b). One bay and a lever for the four weapons, as the old game's
 * forge reads: what it does, how many stand, its time or its price, and a hold. A weapon the workshop cannot make yet
 * names the level that makes it.
 */
const WEAPONS = ['RADIATION_BOMB_L1', 'RADIATION_BOMB_L2', 'RADIATION_BOMB_L3', 'DEATH_STAR'] as const satisfies readonly BaseWeapon[];
const BOMB = { RADIATION_BOMB_L1: 1, RADIATION_BOMB_L2: 2, RADIATION_BOMB_L3: 3, DEATH_STAR: null } as const;

/** How many of it a workshop of that level may hold. */
const holds = (weapon: BaseWeapon, level: number): number => {
  const bomb = BOMB[weapon];
  return bomb === null ? weaponsOf(level).deathStars : weaponsOf(level).bomb >= bomb ? 1 : 0;
};

export function WeaponsSheet({ level, planet, held, now, pending, onBuild, onClose }: {
  level: number;
  planet: PlanetView;
  held: { alloy: number; crystal: number; deuterium: number };
  now: number;
  pending: boolean;
  onBuild: (weapon: BaseWeapon) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [weapon, setWeapon] = useState<BaseWeapon>('RADIATION_BOMB_L1');
  const bomb = BOMB[weapon];
  const standing = bomb === null ? deathStarsOf(planet) : planet.radiationBombs.filter((b) => b.level === bomb);
  const count = (status: string) => standing.filter((a) => a.status === status).length;
  const total = holds(weapon, level);
  const needs = WEAPONS_WORKSHOP_LEVELS.find((l) => holds(weapon, l.level) > 0)?.level ?? 1;
  const locked = total === 0;
  const { cost, seconds } = BASE_WEAPONS[weapon];
  const short = held.alloy < cost.alloy || held.crystal < cost.crystal || held.deuterium < cost.deuterium;
  const building = standing.filter((a) => a.status === 'BUILDING');
  const lead = building[0];
  const left = lead?.readyAt ? Math.max(0, lead.readyAt.getTime() - now) : 0;
  return (
    <Sheet kit={{ tone: 'self', art: itemArt('WEAPONS_WORKSHOP', level) }} title={t('base2.items.WEAPONS_WORKSHOP')} detents={['fit']} placement="page" onClose={onClose}>
      <div className="grid gap-3">
        <Lever label={t('base2.weapons.open')} value={weapon}
          options={WEAPONS.map((id) => ({ id, label: BOMB[id] === null ? t('focus.planet.deathStar') : t('base2.weapons.bomb', { level: BOMB[id] }) }))}
          onChange={(id) => { setWeapon(WEAPONS.find((w) => w === id) ?? 'RADIATION_BOMB_L1'); }} />
        <ArmCard key={weapon} glyph={bomb === null ? 'target' : 'radiation'} locked={locked && standing.length === 0} working={building.length > 0}
          art={bomb === null ? { ...ATMOSPHERE.strategic, position: '50% 20%' } : { src: `/assets/images/tactical/radiation-bomb-forge-l${String(bomb)}.webp`, position: '50% 50%' }}
          name={bomb === null ? t('focus.planet.deathStar') : <>{t('planet.radiationBomb.title')}<span className="gk-arm__level">{Array.from({ length: bomb }, (_, i) => <Glyph key={i} id="radiation" />)}</span></>}
          stock={<ArmStock ready={count('READY')} loading={count('BUILDING')} paused={count('PAUSED')} inFlight={count('LAUNCHED')} total={Math.max(1, total)} />}
          marks={{ 'data-weapon': weapon, 'data-locked-weapon': locked }}>
          {count('READY') > 0 && <ArmStatus tone="good" text={t('planet.radiationBomb.ready')} />}
          {count('LAUNCHED') > 0 && <ArmStatus tone="quiet" text={t('planet.radiationBomb.flying')} />}
          {lead && <ArmStatus tone="self" text={t('planet.radiationBomb.building', { time: countdown(left) })}
            progress={{ share: 100 * (1 - left / (seconds * 1000)), mark: 'data-bomb-progress' }} />}
          <ArmSpecs items={[bomb === null
            ? { glyph: 'clock', label: t('base2.weapons.silence'), value: countdown(BASE_EMP_MINUTES * 60_000) }
            : { glyph: 'attack', label: t('base2.weapons.wound'), value: percent(BOMB_WOUND[bomb]) }]} />
          <p className="gk-sub">{bomb === null ? t('base2.weapons.starEffect', { minutes: BASE_EMP_MINUTES }) : t('base2.weapons.bombEffect')}</p>
          {standing.length < Math.max(1, total) && <>
            <CostLine cost={cost} held={held} time={<span className="gk-cost__time"><Glyph id="clock" />{countdown(seconds * 1000)}</span>} />
            <div data-act=""><GameHold label={t('base2.weapons.build')} weight="spends" glyph={bomb === null ? 'target' : 'radiation'} commitSound="ignite"
              disabledReason={locked ? t('base2.weapons.needs', { level: needs }) : pending ? t('planet.radiationBomb.building', { time: '…' }) : short ? t('errors.INSUFFICIENT_RESOURCES') : null}
              onCommit={() => { onBuild(weapon); }} /></div>
          </>}
        </ArmCard>
      </div>
    </Sheet>
  );
}

/** The sheet over the world its base stands on: the weapons are the world's, the price is the base's stores'. */
export function WeaponsHost({ level, planetId, held, now, onClose }: {
  level: number; planetId: string; held: { alloy: number; crystal: number; deuterium: number }; now: number; onClose: () => void;
}) {
  const { t } = useTranslation();
  const say = useToast();
  const client = useQueryClient();
  const { data: planet, refetch } = usePlanet();
  const bomb = useBuildRadiationBomb(planetId);
  const star = useBuildDeathStar();
  const next = planet ? Math.min(...[...deathStarsOf(planet), ...planet.radiationBombs].flatMap((a) => (a.status === 'BUILDING' && a.readyAt ? [a.readyAt.getTime()] : []))) : Infinity;
  const due = Number.isFinite(next) && next + 1500 <= now;
  // A weapon done since the world was read: read it again.
  useEffect(() => { if (due) void refetch(); }, [due, refetch]);
  if (!planet) return null;
  const done = {
    onSuccess: () => { say(t('base2.site.working')); void client.invalidateQueries({ queryKey: keys.v2Base }); },
    onError: (error: Error) => { say(describeError(error), 'error'); },
  };
  return (
    <WeaponsSheet level={level} planet={planet} held={held} now={now} pending={bomb.isPending || star.isPending} onClose={onClose}
      onBuild={(weapon) => { const at = BOMB[weapon]; if (at === null) star.mutate(undefined, done); else bomb.mutate(at, done); }} />
  );
}
