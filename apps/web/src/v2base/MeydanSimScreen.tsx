import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SHIPS, SHIP_TYPES, type ModuleId, type ShipType } from '@astera/rules/base2d';
import { BATTLE_ENGINE, FORMATIONS, MEYDAN, fieldToWorld, type Formation } from '@astera/rules/siege2d';
import { GameButton } from '../game-ui/index.js';
import { playSound, useSoundEffects } from '../lib/sound.js';
import { BaseScene } from './BaseScene.js';
import type { SceneItem } from './baseView.js';
import { fieldFrame, raidPose } from './battleView.js';
import type { Focus } from './CameraRig.js';
import { shipArt } from './kitModels.js';
import {
  SIM_PRESETS,
  createSimSession,
  housingTotal,
  partsFor,
  presetConfig,
  runBatchBenchmark,
  snapshotFieldStats,
  startSimBattle,
  swapSides,
  withLoadout,
  withPartLevel,
  withShipCount,
  withSideFormation,
  withSideLevel,
  type BatchSummary,
  type SimConfig,
  type SimTeamKey,
} from './meydanSim.js';
import { SiegeLayer } from './SiegeLayer.js';
import { SiegeMotion, fieldItems, fieldKey, type SiegeMoment } from './siegeView.js';
import { usePowerCut } from './usePowerCut.js';
import { FIELD, FIELD_REACH, zoomRange } from './terrain.js';
import { useBattleTouch } from './useBattleTouch.js';
import './meydanSim.css';

const SPEEDS = [0.5, 1, 2, 4] as const;

/** Short part names for the simulator's one-row picker (a DEV tool; the player-facing names come with Faz 4). */
const PART_LABEL: Readonly<Record<ModuleId, string>> = {
  POWER_CORE: 'Güç',
  REINFORCED_HULL: 'Gövde',
  FRACTURE_AMP: 'Çatlak',
  DEATH_SHRAPNEL: 'Şarapnel',
  RICOCHET: 'Sekme',
  REACTIVE_PLATES: 'Plaka',
  RUN_UP: 'Hız',
  TETHER: 'Bağ',
  EVADE: 'Kaçış',
  AVENGER: 'İntikam',
};

const FORMATION_LABEL: Readonly<Record<Formation, string>> = {
  STANDARD: 'Standart',
  PINCER: 'Kıskaç',
  HOOK: 'Kanca',
  FORTRESS: 'Kale',
};

type MobileSheet = 'none' | 'setup' | 'report';

function useIsCompactViewport(): boolean {
  const [compact, setCompact] = useState(() => (typeof window !== 'undefined' ? window.innerWidth <= 760 : true));
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 760px)');
    const onChange = () => { setCompact(mq.matches); };
    onChange();
    mq.addEventListener('change', onChange);
    return () => { mq.removeEventListener('change', onChange); };
  }, []);
  return compact;
}

function defaultMeydanFocus(): Focus {
  const at = fieldToWorld('S', MEYDAN.width / 2, MEYDAN.depth / 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  const range = zoomRange(w, h, FIELD_REACH);
  const factor = w <= 760 ? 1.55 : 1.15;
  return { x: at.x - FIELD, z: at.y - FIELD, zoom: Math.min(range.max, range.min * factor) };
}

/**
 * MEYDAN WYSIWYG 3D SIMULATOR (`?v2base=1&sim=1`, mobile-first).
 *
 * Wraps the production `@astera/rules/siege2d` engine (`LiveRaid`, `createBattle`, `stepBattle`),
 * `BaseScene`, `SiegeLayer`, `Hulls`, `TauntRings`, `SiegeFx`, and `useBattleTouch`.
 * Mobile (`<= 760px`) keeps the full 3D battlefield open on load with a compact top HUD strip,
 * thumb-zone bottom action dock, and single bottom sheet for setup or report.
 */
export function MeydanSimScreen() {
  useSoundEffects();
  const { t } = useTranslation();
  const compact = useIsCompactViewport();

  // `&preset=ID` opens that match-up.
  const [presetId, setPresetId] = useState<string>(() => new URLSearchParams(window.location.search).get('preset') ?? SIM_PRESETS[0]!.id);
  const [config, setConfig] = useState<SimConfig>(() => presetConfig(presetId));
  const [runKey, setRunKey] = useState(1);
  const [live, setLive] = useState(() => createSimSession(presetConfig(presetId)));
  const [, setTickFrame] = useState(0);

  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [editTeam, setEditTeam] = useState<SimTeamKey>('attack');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [telemetryOpen, setTelemetryOpen] = useState(true);
  const [mobileSheet, setMobileSheet] = useState<MobileSheet>('none');
  const [batch, setBatch] = useState<BatchSummary | null>(null);
  const [focus, setFocus] = useState<Focus | null>(() => defaultMeydanFocus());

  const siegeMotion = useMemo(() => new SiegeMotion(), []);
  const fieldDoneSoundPlayed = useRef(false);

  const rebuildSession = useCallback((nextConfig: SimConfig) => {
    fieldDoneSoundPlayed.current = false;
    setConfig(nextConfig);
    setLive(createSimSession(nextConfig));
    setRunKey((k) => k + 1);
    setPaused(false);
    setBatch(null);
  }, []);

  const telemetry = snapshotFieldStats(live.battle, live.tally);
  const stoppedAtFieldEnd = config.fieldOnly && telemetry.fieldFinished;
  const effectiveSpeed = live.phase === 'LIVE' && !paused && !stoppedAtFieldEnd ? speed : 0;

  const siege = live.siege;
  const fieldState = siege ? fieldKey(siege) : '';
  const lights = usePowerCut(siege);
  const items = useMemo(() => fieldItems(live.layout, siege), [live, siege, fieldState]);
  const move = useMemo(() => {
    const of = siegeMotion.of(siege);
    return (item: SceneItem, seconds: number) => of(item, seconds, performance.now());
  }, [siegeMotion, siege]);

  const redraw = useCallback(() => { setTickFrame((n) => n + 1); }, []);

  const onFrame = useCallback((moments: readonly SiegeMoment[]) => {
    const b = live.battle;
    if (b?.field.finished && !fieldDoneSoundPlayed.current) {
      fieldDoneSoundPlayed.current = true;
      playSound('rankup');
      redraw();
      return;
    }
    if (moments.some((m) => m.kind === 'LOSS' || m.kind === 'FALL') || (b?.tick ?? 0) % 6 === 0) {
      redraw();
    }
  }, [live, redraw]);

  const { hands } = useBattleTouch(() => (stoppedAtFieldEnd || (compact && mobileSheet !== 'none') ? null : live), redraw);

  const atkHousing = housingTotal(config.attack.counts);
  const defHousing = housingTotal(config.defense.counts);
  const canStart = atkHousing > 0 && defHousing > 0;

  const handleStart = () => {
    if (!canStart || live.phase !== 'SCOUT') return;
    fieldDoneSoundPlayed.current = false;
    setMobileSheet('none');
    startSimBattle(live, config);
    const frame = live.battle && fieldFrame(live.battle, { width: window.innerWidth, height: window.innerHeight });
    if (frame) setFocus({ x: frame.x - FIELD, z: frame.y - FIELD, zoom: frame.zoom });
    setPaused(false);
    playSound('launch');
    redraw();
  };

  const handleReset = () => {
    rebuildSession(config);
  };

  const handleSwap = () => {
    rebuildSession(swapSides(config));
  };

  const handlePreset = (id: string) => {
    setPresetId(id);
    rebuildSession(presetConfig(id));
    setFocus(defaultMeydanFocus());
  };

  const handleBatch = () => {
    if (!canStart) return;
    setBatch(runBatchBenchmark(config, 10));
    if (compact) setMobileSheet('setup');
  };

  const cycleSpeed = () => {
    const idx = SPEEDS.indexOf(speed as (typeof SPEEDS)[number]);
    setSpeed(SPEEDS[(idx + 1) % SPEEDS.length]!);
  };

  const updateConfig = (next: SimConfig) => {
    rebuildSession(next);
  };

  const activeSide = config[editTeam];
  const currentPreset = SIM_PRESETS.find((p) => p.id === presetId);
  const shipLabel = (ship: ShipType): string => t(`base2.ships.${ship}`);

  const winnerText = telemetry.fieldWinner === 'ATTACK'
    ? 'SALDIRAN KAZANDI'
    : telemetry.fieldWinner === 'DEFENSE'
      ? 'SAVUNAN KAZANDI'
      : 'BERABERE';

  const renderDamageRows = (dealt: Partial<Record<ShipType, number>>) => {
    const entries = (Object.entries(dealt) as [ShipType, number][]).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) return <span className="msim__ship-sub">Henüz hasar yok</span>;
    return entries.map(([ship, amount]) => (
      <div key={ship} className="msim__dmg-row">
        <span>{shipLabel(ship)}</span>
        <b>{amount.toLocaleString('tr-TR')}</b>
      </div>
    ));
  };

  const setupContent = (
    <>
      <div className="msim__section">
        <div className="msim__head">
          <span>Hazır Senaryolar</span>
          <button type="button" className="msim__pill msim__pill--sm" onClick={handleSwap}>Değiştir ⇄</button>
        </div>
        <div className="msim__presets">
          {SIM_PRESETS.map((p) => (
            <button key={p.id} type="button" className="msim__pill" data-active={presetId === p.id} onClick={() => { handlePreset(p.id); }}>
              {p.label}
            </button>
          ))}
        </div>
        {currentPreset && <p className="msim__preset-note">{currentPreset.note}</p>}
      </div>

      <div className="msim__section">
        <div className="msim__tabs">
          <button type="button" className="msim__pill" data-team="attack" data-active={editTeam === 'attack'} onClick={() => { setEditTeam('attack'); }}>
            Saldıran · {atkHousing}h
          </button>
          <button type="button" className="msim__pill" data-team="defense" data-active={editTeam === 'defense'} onClick={() => { setEditTeam('defense'); }}>
            Savunan · {defHousing}h
          </button>
        </div>

        <div className="msim__meta-row">
          <span className="msim__housing" data-team={editTeam}>
            {editTeam === 'attack' ? 'Saldıran (Mavi / Güney)' : 'Savunan (Kırmızı / Kuzey)'}
          </span>
          <div className="msim__stepper">
            <span className="msim__ship-sub">Seviye</span>
            <button type="button" className="msim__step-btn" onClick={() => { updateConfig(withSideLevel(config, editTeam, activeSide.level - 1)); }}>-</button>
            <span className="msim__step-val">Lv{activeSide.level}</span>
            <button type="button" className="msim__step-btn" onClick={() => { updateConfig(withSideLevel(config, editTeam, activeSide.level + 1)); }}>+</button>
          </div>
          <div className="msim__stepper">
            <span className="msim__ship-sub">Parça</span>
            <button type="button" className="msim__step-btn" aria-label="Parça seviyesi azalt" onClick={() => { updateConfig(withPartLevel(config, editTeam, activeSide.partLevel - 1)); }}>-</button>
            <span className="msim__step-val">Lv{activeSide.partLevel}</span>
            <button type="button" className="msim__step-btn" aria-label="Parça seviyesi artır" onClick={() => { updateConfig(withPartLevel(config, editTeam, activeSide.partLevel + 1)); }}>+</button>
          </div>
        </div>

        <div className="msim__speeds" role="group" aria-label="Formasyon">
          {FORMATIONS.map((f) => (
            <button
              key={f}
              type="button"
              className="msim__pill msim__pill--sm"
              data-team={editTeam}
              data-active={activeSide.formation === f}
              onClick={() => { updateConfig(withSideFormation(config, editTeam, f)); }}
            >
              {FORMATION_LABEL[f]}
            </button>
          ))}
        </div>

        <div className="msim__ships">
          {SHIP_TYPES.map((ship) => {
            const count = activeSide.counts[ship] ?? 0;
            const spec = SHIPS[ship];
            return (
              <div key={ship} className="msim__ship-row" data-nonzero={count > 0}>
                <img className="msim__ship-icon" src={shipArt(ship)} alt={shipLabel(ship)} />
                <div className="msim__ship-info">
                  <span className="msim__ship-name">{shipLabel(ship)}</span>
                  <span className="msim__ship-sub">{spec.housing} barınma · KM {spec.unlockKm}</span>
                </div>
                <div className="msim__stepper">
                  <button
                    type="button"
                    className="msim__step-btn"
                    aria-label={`${shipLabel(ship)} azalt`}
                    onClick={() => { updateConfig(withShipCount(config, editTeam, ship, count - 1)); }}
                  >
                    -
                  </button>
                  <span className="msim__step-val">{count}</span>
                  <button
                    type="button"
                    className="msim__step-btn"
                    aria-label={`${shipLabel(ship)} artır`}
                    onClick={() => { updateConfig(withShipCount(config, editTeam, ship, count + 1)); }}
                  >
                    +
                  </button>
                </div>
                {count > 0 && (
                  <div className="msim__parts" role="group" aria-label={`${shipLabel(ship)} parçası`}>
                    {[null, ...partsFor(ship)].map((part) => {
                      const worn = activeSide.loadouts[ship]?.[0] ?? null;
                      return (
                        <button
                          key={part ?? 'none'}
                          type="button"
                          className="msim__pill msim__pill--xs"
                          data-team={editTeam}
                          data-active={worn === part}
                          onClick={() => { updateConfig(withLoadout(config, editTeam, ship, part ? [part] : [])); }}
                        >
                          {part ? PART_LABEL[part] : 'Yok'}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="msim__section">
        <div className="msim__meta-row">
          <div className="msim__stepper">
            <span className="msim__ship-sub">Tohum</span>
            <button type="button" className="msim__step-btn" onClick={() => { updateConfig({ ...config, seed: Math.max(1, config.seed - 1) }); }}>-</button>
            <span className="msim__step-val">#{config.seed}</span>
            <button type="button" className="msim__step-btn" onClick={() => { updateConfig({ ...config, seed: config.seed + 1 }); }}>+</button>
          </div>
          <button
            type="button"
            className="msim__pill msim__pill--sm"
            data-active={config.fieldOnly}
            onClick={() => { setConfig((c) => ({ ...c, fieldOnly: !c.fieldOnly })); }}
          >
            {config.fieldOnly ? 'Sadece Meydan' : 'Meydan + Kuşatma'}
          </button>
        </div>

        <GameButton tone="self" size="sm" wide onPress={handleBatch} disabledReason={canStart ? null : 'Gemi ekle'}>
          20 Maç Hızlı Test (10 Tohum × 2 Yön)
        </GameButton>

        {batch && (
          <div className="msim__bench" data-testid="meydan-sim-batch">
            <div className="msim__head">
              <span>{batch.totalMatches} Maç Sonucu</span>
              <span>{batch.elapsedMs} ms</span>
            </div>
            <div className="msim__bench-grid">
              <div className="msim__bench-stat">
                <b style={{ color: '#78dcff' }}>{batch.attackWins}</b>
                <span>Saldıran</span>
              </div>
              <div className="msim__bench-stat">
                <b style={{ color: '#ffe08a' }}>{batch.draws}</b>
                <span>Berabere</span>
              </div>
              <div className="msim__bench-stat">
                <b style={{ color: '#ff8075' }}>{batch.defenseWins}</b>
                <span>Savunan</span>
              </div>
            </div>
            <div className="msim__bias" data-ok={Math.abs(batch.forwardAtkWins - batch.swappedAtkWins) <= 2}>
              Güneyde: {batch.forwardAtkWins}/10 · Kuzeyde: {batch.swappedAtkWins}/10 · Ort. {batch.avgSeconds.toFixed(1)}s
              {Math.abs(batch.forwardAtkWins - batch.swappedAtkWins) > 2
                ? ' — Dikkat: Harita yönü yanlılığı var!'
                : ' — Taraf simetrisi dengeli.'}
            </div>
          </div>
        )}
      </div>
    </>
  );

  const reportContent = (
    <>
      {telemetry.fieldFinished && (
        <div className="msim__winner" data-winner={telemetry.fieldWinner ?? 'DRAW'}>
          {winnerText} · {telemetry.seconds.toFixed(1)} sn
        </div>
      )}

      <div className="msim__gauge">
        <div className="msim__gauge-head">
          <span style={{ color: '#78dcff' }}>Saldıran ({telemetry.attack.aliveBodies}/{telemetry.attack.totalBodies})</span>
          <span>{telemetry.attack.hpPct.toFixed(0)}%</span>
        </div>
        <div className="msim__track">
          <div className="msim__fill msim__fill--atk" style={{ width: `${telemetry.attack.hpPct.toFixed(1)}%` }} />
        </div>
        {telemetry.attack.hasBarrier && (
          <div className="msim__track" style={{ height: 4 }}>
            <div className="msim__fill msim__fill--bar" style={{ width: `${telemetry.attack.barrierPct.toFixed(1)}%` }} />
          </div>
        )}
        <span className="msim__ship-sub">Blok: {telemetry.attack.blocked} · Aşırı Yük: {telemetry.attack.overloads}</span>
      </div>

      <div className="msim__gauge">
        <div className="msim__gauge-head">
          <span style={{ color: '#ff8075' }}>Savunan ({telemetry.defense.aliveBodies}/{telemetry.defense.totalBodies})</span>
          <span>{telemetry.defense.hpPct.toFixed(0)}%</span>
        </div>
        <div className="msim__track">
          <div className="msim__fill msim__fill--def" style={{ width: `${telemetry.defense.hpPct.toFixed(1)}%` }} />
        </div>
        {telemetry.defense.hasBarrier && (
          <div className="msim__track" style={{ height: 4 }}>
            <div className="msim__fill msim__fill--bar" style={{ width: `${telemetry.defense.barrierPct.toFixed(1)}%` }} />
          </div>
        )}
        <span className="msim__ship-sub">Blok: {telemetry.defense.blocked} · Aşırı Yük: {telemetry.defense.overloads}</span>
      </div>

      <div className="msim__section" style={{ paddingBottom: 6 }}>
        <div className="msim__head"><span style={{ color: '#78dcff' }}>Saldıran Hasarı</span></div>
        <div className="msim__dmg-list">{renderDamageRows(telemetry.attack.dealtByShip)}</div>
      </div>

      <div className="msim__section">
        <div className="msim__head"><span style={{ color: '#ff8075' }}>Savunan Hasarı</span></div>
        <div className="msim__dmg-list">{renderDamageRows(telemetry.defense.dealtByShip)}</div>
      </div>
    </>
  );

  return (
    <div className="msim" data-testid="meydan-sim" data-compact={compact}>
      <BaseScene items={items} live={lights} motion={move} hands={hands} focus={focus} pose={raidPose(live)} reach={FIELD_REACH}>
        <Suspense fallback={null}>
          <SiegeLayer key={runKey} motion={siegeMotion} live={live} speed={effectiveSpeed} onFrame={onFrame} />
        </Suspense>
      </BaseScene>

      {compact ? (
        <>
          {/* Mobile Compact Top HUD Strip */}
          <header className="msim__mtop msim__glass" data-testid="meydan-sim-mobile-top">
            <span className="msim__badge">{BATTLE_ENGINE}</span>
            <div className="msim__score-strip">
              <div className="msim__score-nums">
                <span className="msim__score-atk">
                  {live.phase === 'SCOUT' ? `${atkHousing}h` : `${telemetry.attack.hpPct.toFixed(0)}%`}
                </span>
                <span className="msim__score-mid">
                  {live.phase === 'SCOUT' ? 'HAZIRLIK' : `${telemetry.seconds.toFixed(1)}s`}
                </span>
                <span className="msim__score-def">
                  {live.phase === 'SCOUT' ? `${defHousing}h` : `${telemetry.defense.hpPct.toFixed(0)}%`}
                </span>
              </div>
              <div className="msim__split-bar">
                <div className="msim__split-track msim__split-track--atk">
                  <div className="msim__fill msim__fill--atk" style={{ width: `${telemetry.attack.hpPct.toFixed(1)}%` }} />
                </div>
                <div className="msim__split-track">
                  <div className="msim__fill msim__fill--def" style={{ width: `${telemetry.defense.hpPct.toFixed(1)}%` }} />
                </div>
              </div>
            </div>
            <button type="button" className="msim__icon-btn" onClick={cycleSpeed} aria-label="Hızı değiştir">
              {speed}×
            </button>
            <button type="button" className="msim__icon-btn" onClick={() => { setFocus(defaultMeydanFocus()); }} aria-label="Kamerayı ortala">
              ◎
            </button>
          </header>

          {/* Mobile Winner Banner right above thumb dock */}
          {telemetry.fieldFinished && mobileSheet === 'none' && (
            <div className="msim__mwin msim__glass" data-winner={telemetry.fieldWinner ?? 'DRAW'}>
              <span className="msim__mwin-label">{winnerText} · {telemetry.seconds.toFixed(1)}s</span>
              <div className="msim__mwin-acts">
                <button type="button" className="msim__pill msim__pill--sm" onClick={handleSwap}>⇄</button>
                <button type="button" className="msim__pill msim__pill--sm" data-active="true" onClick={() => { setMobileSheet('report'); }}>
                  Rapor
                </button>
              </div>
            </div>
          )}

          {/* Mobile Thumb-Zone Bottom Dock */}
          {live.phase === 'SCOUT' ? (
            <nav className="msim__mdock msim__glass" data-testid="meydan-sim-mobile-dock" aria-label="Simülatör kontrolleri">
              <button type="button" className="msim__dock-btn" onClick={() => { setMobileSheet('setup'); }}>
                Filo ({atkHousing}/{defHousing})
              </button>
              <button type="button" className="msim__dock-btn msim__dock-btn--primary" disabled={!canStart} onClick={handleStart}>
                ▶ Başlat
              </button>
              <button type="button" className="msim__dock-btn msim__dock-btn--accent" disabled={!canStart} onClick={handleBatch}>
                20 Maç
              </button>
            </nav>
          ) : (
            <nav className="msim__mdock msim__mdock--live msim__glass" data-testid="meydan-sim-mobile-dock" aria-label="Savaş kontrolleri">
              <button type="button" className="msim__dock-btn msim__dock-btn--primary" onClick={() => { setPaused((p) => !p); }}>
                {paused ? '▶ Devam' : '⏸ Duraklat'}
              </button>
              <button type="button" className="msim__dock-btn" onClick={handleReset}>
                ↺ Sıfırla
              </button>
              <button type="button" className="msim__dock-btn msim__dock-btn--accent" onClick={() => { setMobileSheet('report'); }}>
                Rapor
              </button>
              <button type="button" className="msim__dock-btn" onClick={() => { setMobileSheet('setup'); }}>
                Filo
              </button>
            </nav>
          )}

          {/* Mobile Mutual-Exclusion Bottom Sheet */}
          {mobileSheet !== 'none' && (
            <>
              <div className="msim__scrim" onClick={() => { setMobileSheet('none'); }} />
              <section className="msim__sheet msim__glass" data-testid={`meydan-sim-sheet-${mobileSheet}`} aria-label={mobileSheet === 'setup' ? 'Filo Kurulumu' : 'Canlı Rapor'}>
                <div className="msim__sheet-head">
                  <span className="msim__sheet-title">{mobileSheet === 'setup' ? 'Filo & Senaryo' : 'Savaş Raporu'}</span>
                  <button type="button" className="msim__pill msim__pill--sm" onClick={() => { setMobileSheet('none'); }}>
                    Kapat ✕
                  </button>
                </div>
                <div className="msim__sheet-body">
                  {mobileSheet === 'setup' ? setupContent : reportContent}
                </div>
              </section>
            </>
          )}
        </>
      ) : (
        <>
          {/* Desktop Top Control Bar */}
          <div className="msim__top">
            <div className="msim__bar msim__glass">
              <div className="msim__brand">
                <span className="msim__title">Meydan Simülatörü</span>
                <span className="msim__badge">{BATTLE_ENGINE}</span>
              </div>
              <span className="msim__sep" />
              {live.phase === 'SCOUT' ? (
                <GameButton tone="action" size="sm" onPress={handleStart} disabledReason={canStart ? null : 'İki tarafa da gemi ekle'}>
                  Savaşı Başlat
                </GameButton>
              ) : (
                <GameButton tone={paused ? 'action' : 'steel'} size="sm" onPress={() => { setPaused((p) => !p); }}>
                  {paused ? 'Devam' : 'Duraklat'}
                </GameButton>
              )}
              <GameButton tone="steel" size="sm" onPress={handleReset}>
                Sıfırla
              </GameButton>
              <span className="msim__sep" />
              <div className="msim__speeds" role="group" aria-label="Savaş hızı">
                {SPEEDS.map((s) => (
                  <button key={s} type="button" className="msim__pill msim__pill--sm" data-active={speed === s} onClick={() => { setSpeed(s); }}>
                    {s}×
                  </button>
                ))}
              </div>
              <span className="msim__sep" />
              <button
                type="button"
                className="msim__pill msim__pill--sm"
                data-active={config.fieldOnly}
                onClick={() => { setConfig((c) => ({ ...c, fieldOnly: !c.fieldOnly })); }}
              >
                {config.fieldOnly ? 'Sadece Meydan: Açık' : 'Meydan + Kuşatma'}
              </button>
            </div>

            <div className="msim__bar msim__glass">
              <button type="button" className="msim__pill msim__pill--sm" data-active={drawerOpen} onClick={() => { setDrawerOpen((o) => !o); }}>
                {drawerOpen ? 'Kurulumu Gizle' : 'Filo Kurulumu'}
              </button>
              <button type="button" className="msim__pill msim__pill--sm" data-active={telemetryOpen} onClick={() => { setTelemetryOpen((o) => !o); }}>
                {telemetryOpen ? 'Raporu Gizle' : 'Canlı Rapor'}
              </button>
              <button type="button" className="msim__pill msim__pill--sm" onClick={() => { setFocus(defaultMeydanFocus()); }}>
                Kamerayı Ortala
              </button>
            </div>
          </div>

          {drawerOpen && (
            <aside className="msim__drawer msim__glass" aria-label="Filo ve Senaryo Kurulumu">
              {setupContent}
            </aside>
          )}

          {telemetryOpen && (
            <aside className="msim__telemetry msim__glass" aria-label="Canlı Savaş Raporu">
              <div className="msim__head">
                <span>
                  {telemetry.phase === 'PREP' ? 'Hazırlık' : telemetry.phase === 'FIELD' ? 'Meydan Savaşı' : telemetry.phase === 'SIEGE' ? 'Üs Kuşatması' : 'Sonuç'}
                </span>
                <span>{telemetry.seconds.toFixed(1)} sn</span>
              </div>
              {reportContent}
            </aside>
          )}

          {live.phase === 'SCOUT' && (
            <div className="msim__hint">
              İpucu: Sahadaki mavi gemileri sürükleyip elle konumlandırabilir, sonra “Savaşı Başlat”a basabilirsin.
            </div>
          )}
        </>
      )}
    </div>
  );
}
