import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RADIATION_BOMB, RADIATION_LEVEL_HP_PER_MINUTE, radiationBombBuildSeconds,
  distance, interceptMotion, travelExact, type MoonRarity, type RadiationBombLevel, type Vec3, type Resources, type WorldBody } from '@astera/rules';
import { BOMB_WOUND } from '@astera/rules/base2d';
import { createIdempotencyKey, ApiError } from '../api/client.js';
import { useBuildRadiationBomb, useHonorTarget, useLaunchRadiationBomb } from '../api/queries.js';
import type { HonorTarget, PlanetView, PublicMonument } from '../api/schemas.js';
import { HonorTargetCard } from '../ui/HonorTargetCard.js';
import { describeError } from '../i18n/errors.js';
import { useMoonT } from '../i18n/moon.js';
import { TargetBodyPicker } from './MoonControls.js';
import { countdown, useNow } from '../lib/time.js';
import { decimal, percent } from '../lib/format.js';
import { useBaseGame } from '../v2base/baseGame.js';
import { useToast } from '../ui/Toast.js';
import { useSeasonLocked } from '../session/seasonLock.js';
import { ArmCard, ArmSpecs, ArmStatus, Cells, type Cell } from '../ui/ArmCard.js';
import { CostLine, GameHold, Glyph, InfoPeek, Lever, StrikeFold, Toggle } from '../game-ui/index.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { haptic } from '../lib/haptics.js';

const LEVELS = [1, 2, 3] as const;
type Asset = PlanetView['radiationBombs'][number];

/** One slot per level, read as the stock cells read it. */
const cellOf = (asset: Asset | undefined): Cell =>
  asset?.status === 'READY' ? 'ready'
  : asset?.status === 'LAUNCHED' ? 'flight'
  : asset?.status === 'PAUSED' ? 'paused'
  : asset ? 'loading' : 'empty';

/** The forge opens on the first level with an empty slot (the one that can be built), else the first ready one. */
const opening = (bombs: readonly Asset[]): RadiationBombLevel =>
  LEVELS.find((level) => !bombs.some((bomb) => bomb.level === level))
  ?? LEVELS.find((level) => bombs.some((bomb) => bomb.level === level && bomb.status === 'READY'))
  ?? 1;

/**
 * THE RADIATION-BOMB FORGE (G2-g, 2026-11-14): ONE BAY, A LEVER FOR THE LEVEL. Three levels build
 * in parallel, one slot each, so the three slots read together in one row of cells beside the
 * lever, and the bay shows the chosen level whole: its picture, its state, what it does and its
 * hold. Three full bays stacked were three screens of scrolling for one decision.
 */
export function RadiationBombForge({ planet, held, now, pending, onBuild, disabledReason = null }: {
  planet: PlanetView; held: Resources; now: number; pending: boolean;
  onBuild: (level: RadiationBombLevel) => void; disabledReason?: string | null;
}) {
  const { t } = useTranslation();
  const [level, setLevel] = useState<RadiationBombLevel>(() => opening(planet.radiationBombs));
  if (!planet.radiationBombsAvailable) return null;
  const gates = (planet.buildings.CORE ?? 0) >= RADIATION_BOMB.requiredCore
    && (planet.buildings.SHIPYARD ?? 0) >= RADIATION_BOMB.requiredShipyard;
  const slotOf = (value: RadiationBombLevel) => planet.radiationBombs.find((item) => item.level === value);
  const product = RADIATION_BOMB.levels[level];
  const asset = slotOf(level);
  const cell = cellOf(asset);
  const total = radiationBombBuildSeconds(level);
  const seconds = asset?.readyAt ? Math.max(0, (asset.readyAt.getTime() - now) / 1000) : asset?.remainingSeconds ?? 0;
  const statusOf = (slot: Asset | undefined): string => {
    const left = slot?.readyAt ? Math.max(0, (slot.readyAt.getTime() - now) / 1000) : slot?.remainingSeconds ?? 0;
    return slot?.status === 'READY' ? t('planet.radiationBomb.ready')
      : slot?.status === 'LAUNCHED' ? t('planet.radiationBomb.flying')
      : slot?.status === 'PAUSED' ? t('planet.radiationBomb.paused')
      : slot ? t('planet.radiationBomb.building', { time: countdown(left * 1000) }) : t('planet.radiationBomb.empty');
  };
  const status = statusOf(asset);
  const canAfford = held.alloy >= product.cost.alloy && held.crystal >= product.cost.crystal && held.deuterium >= product.cost.deuterium;
  const refusal = disabledReason ?? (!gates ? t('planet.radiationBomb.need') : pending
    ? t('planet.radiationBomb.building', { time: '…' }) : !canAfford ? t('errors.INSUFFICIENT_RESOURCES') : null);
  const slots = LEVELS.map((value) => `${t('planet.radiationBomb.level', { level: value })}: ${statusOf(slotOf(value))}`);
  return <section className="gk gk-armory" aria-label={t('planet.radiationBomb.title')}>
    <Lever
      label={t('planet.radiationBomb.title')}
      options={LEVELS.map((value) => ({ id: String(value), label: t('planet.radiationBomb.level', { level: value }) }))}
      value={String(level)}
      onChange={(id) => { setLevel(LEVELS.find((value) => String(value) === id) ?? 1); }}
      note={<span data-testid="radiation-levels"><Cells cells={LEVELS.map((value) => cellOf(slotOf(value)))} label={slots.join(' · ')} /></span>}
    />
    <InfoPeek
      fact={t('planet.radiationBomb.stock')}
      about={t('itemSheet.howItWorks')}
      rule={<ul className="gk-arm__rules">
        <li>{t('planet.radiationBomb.effect')}</li>
        <li>{t('planet.radiationBomb.colonyRules')}</li>
        <li>{t('planet.radiationBomb.workshop')}</li>
        <li data-honor-weapon-rule>{t(planet.honorTacticalCredit ? 'planet.radiationBomb.honor' : 'leaderboard.honorWeaponsInactive')}</li>
      </ul>}
    />
    <ArmCard
      key={level}
      art={{ src: `/assets/images/tactical/radiation-bomb-forge-l${String(level)}.webp`, position: '50% 50%' }}
      locked={!gates && !asset}
      working={asset?.status === 'BUILDING'}
      glyph="radiation"
      name={<>{t('planet.radiationBomb.title')}
        <span className="gk-arm__level" data-radiation-level={level}>
          {LEVELS.slice(0, level).map((value) => <Glyph key={value} id="radiation" />)}
        </span></>}
      stock={<span className="gk-arm__stock"><span className="gk-arm__count">
        <span data-stock-counter className="gk-num">{t('planet.tacticalStock.stock', { used: cell === 'empty' ? 0 : 1, total: RADIATION_BOMB.stockPerLevel })}</span>
        <Cells cells={[cell]} label={status} />
      </span></span>}
      marks={{ 'data-testid': `radiation-product-${String(level)}`, 'data-level': level, 'data-state': asset?.status ?? 'EMPTY' }}
    >
      {/* An empty slot says nothing here: "Stock 0/1" beside the name already does. */}
      {cell !== 'empty' && <ArmStatus
        tone={cell === 'ready' ? 'good' : cell === 'paused' ? 'warn' : 'self'}
        text={status}
        {...(asset?.status === 'BUILDING' ? { progress: { share: total > 0 ? ((total - seconds) / total) * 100 : 0, mark: 'data-bomb-progress' as const } } : {})}
      />}
      <ArmSpecs items={[
        { glyph: 'radiation', label: t('planet.radiationBomb.strengthLabel'), value: t('planet.radiationBomb.rate', { rate: decimal(RADIATION_LEVEL_HP_PER_MINUTE[level]) }) },
        { glyph: 'clock', label: t('planet.radiationBomb.durationLabel'), value: countdown(RADIATION_BOMB.durationMinutes * 60_000) },
      ]} />
      <p className="gk-arm__note" data-colony-payload><Glyph id="colony" />{t('planet.radiationBomb.colonyEffects', {
        loyalty: product.colonyLoyaltyLoss, faults: product.colonyFaults,
      })}</p>
      {!asset && <>
        <CostLine cost={product.cost} held={held} time={<span className="gk-cost__time"><Glyph id="clock" />{countdown(total * 1000)}</span>} />
        <div data-act><GameHold label={t('planet.radiationBomb.build', { level })} weight="spends" glyph="radiation" commitSound="ignite"
          disabledReason={refusal} onCommit={() => { onBuild(level); }} /></div>
      </>}
    </ArmCard>
  </section>;
}


export function RadiationBombForgeHost({ planet, held, disabledReason }: {
  planet: PlanetView; held: Resources; disabledReason?: string | null;
}) {
  const action = useBuildRadiationBomb(planet.planet.id);
  const say = useToast();
  const { t } = useTranslation();
  const now = useNow();
  return <RadiationBombForge planet={planet} held={held} now={now} pending={action.isPending}
    {...(disabledReason === undefined ? {} : { disabledReason })}
    onBuild={level => { action.mutate(level, { onSuccess: () => { say(t('planet.radiationBomb.started')); },
      onError: error => { say(describeError(error), 'error'); } }); }} />;
}

interface Target { kind: 'PLANET' | 'MONUMENT'; id: string; body?: WorldBody }
export function RadiationBombLaunchPanel({ origin, target, targetName, flightMs, pending, onLaunch,
  disabledReason = null, error, collapsible = false, hasMoon = false, moonRarity, honorTarget }: {
  origin: PlanetView; target: Target; targetName: string; flightMs: number | null; pending: boolean;
  onLaunch: (level: RadiationBombLevel, key: string, acknowledgeShieldLoss: boolean, targetBody: WorldBody) => void;
  disabledReason?: string | null; error?: Error | null;
  hasMoon?: boolean;
  moonRarity?: MoonRarity | undefined;
  honorTarget?: HonorTarget | undefined;
  /**
   * An accordion whose header names the strike, its target and the ready bombs. Owner,
   * 2026-10-16: on the focus panel both strike sections fold; a monument's sheet keeps it open.
   */
  collapsible?: boolean;
}) {
  const { t } = useTranslation();
  const tMoon = useMoonT();
  const [level, setLevel] = useState<RadiationBombLevel>(() => origin.radiationBombs.find(asset => asset.status === 'READY')?.level ?? 1);
  const [targetBody, setTargetBody] = useState<WorldBody>('PLANET');
  const effectiveBody: WorldBody = target.kind === 'PLANET' && hasMoon ? targetBody : 'PLANET';
  /** Over a base (owner 2026-12-03) a bomb wounds the fleet at home instead of leaving a cloud. */
  const onBase = useBaseGame() !== null;
  const [shield, setShield] = useState(false);
  const asset = origin.radiationBombs.find(item => item.level === level && item.status === 'READY');
  const shieldRequired = error instanceof ApiError && error.code === 'SHIELD_WOULD_DROP';
  const signature = JSON.stringify([origin.planet.id, target.kind, target.id, effectiveBody, asset?.id, level, shield]);
  const confirmation = useRef({ signature: '', key: '' });
  if (confirmation.current.signature !== signature) confirmation.current = { signature, key: createIdempotencyKey() };
  const refusal = disabledReason ?? (pending ? t('monument.sending') : !asset ? t('planet.radiationBomb.noBomb')
    : flightMs === null ? t('errors.MONUMENT_UNREACHABLE') : shieldRequired && !shield ? t('errors.SHIELD_WOULD_DROP') : null);
  if (!origin.radiationBombsAvailable) return null;
  const title = t('planet.radiationBomb.launchTitle');
  const aimed = t('planet.radiationBomb.target', { target: targetName });
  const body = <>
    {target.kind === 'PLANET' && hasMoon && (
      <TargetBodyPicker
        value={effectiveBody}
        hasMoon={hasMoon}
        knownRarity={moonRarity}
        showAttackHint={false}
        onChange={setTargetBody}
      />
    )}
    <div className="gk-strike__levels" role="radiogroup" aria-label={t('planet.radiationBomb.title')} {...OWN_SOUND}>{LEVELS.map(value => {
      const stocked = origin.radiationBombs.find(item => item.level === value && item.status === 'READY');
      return <button key={value} type="button" role="radio" className="gk-strike__level" aria-checked={value === level} disabled={!stocked || pending}
        onClick={() => { if (value === level) return; playSound('tab'); haptic('tap'); setLevel(value); }}>
        <b className="gk-num">L{value}</b><span className="gk-num">{onBase ? percent(BOMB_WOUND[value]) : t('planet.radiationBomb.rate', { rate: decimal(RADIATION_LEVEL_HP_PER_MINUTE[value]) })}</span>
      </button>;
    })}</div>
    <p className="gk-sub">{effectiveBody === 'MOON' ? tMoon('body.radiationMoonHint') : t(onBase ? 'base2.weapons.bombEffect' : 'planet.radiationBomb.effect')}</p>
    {onBase && <p className="gk-sub">{t('base2.weapons.ownShield')}</p>}
    {/* What a colony loses stays on the face; the rule behind it waits one press away. */}
    {!onBase && target.kind === 'PLANET' && effectiveBody === 'PLANET' && <InfoPeek about={t('itemSheet.howItWorks')} lead={<Glyph id="colony" />}
      fact={<span className="gk-tone-hostile" data-colony-payload>{t('planet.radiationBomb.colonyEffects', {
        loyalty: RADIATION_BOMB.levels[level].colonyLoyaltyLoss, faults: RADIATION_BOMB.levels[level].colonyFaults,
      })}</span>}
      rule={<p className="gk-sub">{t('planet.radiationBomb.colonyRules')}</p>} />}
    {flightMs !== null && <p className="gk-inote" data-tone="self"><Glyph id="clock" />{t('planet.radiationBomb.flight', { time: countdown(flightMs) })}</p>}
    <p className="gk-inote" data-tone="warn">{t('planet.radiationBomb.noRecall')}</p>
    {/* The same Honor box the Death Star's section carries (owner, 2026-10-16), on the season's policy. */}
    {honorTarget ? <HonorTargetCard value={honorTarget} /> : null}
    {!onBase && <section data-honor-weapon-rule className="gk-well gk-honor" data-kind={origin.honorTacticalCredit ? 'credit' : 'none'}>
      <p className="gk-label gk-honor__title"><Glyph id="ranking" />{t('leaderboard.honorTitle')}</p>
      <p className="gk-sub">{t(origin.honorTacticalCredit ? 'planet.radiationBomb.honor' : 'leaderboard.honorWeaponsInactive')}</p>
    </section>}
    {shieldRequired && <Toggle checked={shield} onChange={setShield} label={t('monument.shield')} />}
    {error && <p role="alert" className="gk-inote" data-tone="warn">{describeError(error)}</p>}
    {/* A weapon fired is gone and cannot be called back: the kit's final weight, 1.5 s. */}
    <GameHold weight="final" tone="danger" glyph="radiation" commitSound="impact" label={t('planet.radiationBomb.launch', { level })}
      disabledReason={refusal} onCommit={() => { onLaunch(level, confirmation.current.key, shield, effectiveBody); }} />
  </>;
  if (collapsible) {
    const ready = origin.radiationBombs.filter(item => item.status === 'READY').length;
    return <StrikeFold data-testid="radiation-launch" data-weapon="radiation" glyph="radiation" title={title} target={aimed}
      ready={t('focus.planet.strikeReady', { ready })}>{body}</StrikeFold>;
  }
  return <section className="gk gk-strike gk-strike--open" data-weapon="radiation" data-testid="radiation-launch">
    <h3 className="gk-label gk-strike__title">{title}</h3><p className="gk-sub gk-strike__target">{aimed}</p>
    <div className="gk-strike__body">{body}</div>
  </section>;
}

export function RadiationBombControl({ origin, target, targetName, position, motion, disabledReason, onLaunched, collapsible, hasMoon, moonRarity }: {
  origin: PlanetView; target: Target; targetName: string; position: Vec3; motion?: PublicMonument['motion'];
  disabledReason?: string | null; onLaunched?: () => void;
  hasMoon?: boolean;
  moonRarity?: MoonRarity | undefined;
  /** Folded behind its header, as on the focus panel beside the Death Star's section. */
  collapsible?: boolean;
}) {
  const action = useLaunchRadiationBomb(origin.planet.id);
  const honorTarget = useHonorTarget(target.kind === 'PLANET' ? target.id : null);
  const locked = useSeasonLocked();
  const now = useNow(1000);
  const say = useToast();
  const { t } = useTranslation();
  const meeting = motion ? interceptMotion(origin.planet.position, RADIATION_BOMB.speed, motion, now,
    motion.stopAtMs ?? now + 86400000) : null;
  const flightMs = motion ? meeting ? meeting.arriveAt - now : null
    : travelExact(distance(origin.planet.position, position), RADIATION_BOMB.speed) * 60000;
  return <RadiationBombLaunchPanel key={`${origin.planet.id}:${target.kind}:${target.id}`} origin={origin} target={target}
    targetName={targetName} flightMs={flightMs} pending={action.isPending} error={action.error}
    {...(honorTarget.data ? { honorTarget: honorTarget.data } : {})}
    {...(collapsible === undefined ? {} : { collapsible })}
    {...(hasMoon === undefined ? {} : { hasMoon })}
    {...(moonRarity === undefined ? {} : { moonRarity })}
    disabledReason={locked ? t('errors.SEASON_FROZEN') : disabledReason ?? null}
    onLaunch={(level, key, acknowledgeShieldLoss, body) => {
      const aimedTarget = target.kind === 'PLANET' && body === 'MOON' ? { ...target, body: 'MOON' as const } : target;
      action.mutate({ level, target: aimedTarget, key, acknowledgeShieldLoss }, { onSuccess: () => {
        say(t('planet.radiationBomb.launched')); onLaunched?.();
      } });
    }} />;
}
