import { useEffect, useMemo, useRef, useState } from 'react';
import {
  COMBAT2D_CONSTANTS,
  REPLAY_EVENT_KIND,
  createStackInput,
  emptyFleetCounts,
  recordCombatReplay,
  sampleReplayAtTime,
  type CombatReplayV2,
  type CombatSimConfig,
  type FleetCounts,
} from '@astera/rules/combat2d';
import { renderCombat2DReplayFrame, type ReplayCamera } from './replayRenderer.js';
import './combat2dLab.css';

function fleet(partial: Partial<FleetCounts>): FleetCounts {
  return { ...emptyFleetCounts(), ...partial };
}

interface ReplayPreset {
  id: string;
  label: string;
  shortLabel: string;
  desc: string;
  config: CombatSimConfig;
}

const REPLAY_PRESETS: readonly ReplayPreset[] = [
  {
    id: 'siege_aegis',
    label: '🏰 Kuşatma: Aegis + 3 Yer Topu',
    shortLabel: '🏰 Aegis + Taret',
    desc: '1.200p EMP + Bombacı + Nişancı kuşatması vs 1.000p Savunma + THORN/HARPOON/BASTION + 1.000 Aegis duvarı.',
    config: {
      stacks: [
        createStackInput('A', 'raider', 'atk', fleet({ EMP: 3, BOMBER: 4, SNIPER: 3, SHIELD: 1 })),
        createStackInput('B', 'defender', 'def', fleet({ SHIELD: 1, SNIPER: 2, REPAIR: 1, THORN: 2, HARPOON: 2, BASTION: 1 })),
      ],
      aegis: { B: { maxShield: 1000 } },
      seed: 1337,
    },
  },
  {
    id: 'retreat_turrets',
    label: '🏃 %25 Çekilme + Taret Direnişi',
    shortLabel: '🏃 Çekilme',
    desc: 'Savunan hareketli filo %25 kayıpta çekilirken THORN/HARPOON/BASTION taretleri depoyu savunmaya devam eder.',
    config: {
      stacks: [
        createStackInput('A', 'raider', 'atk', fleet({ SHIELD: 2, SNIPER: 4, EMP: 2, BOMBER: 3, ASSASSIN: 3 })),
        createStackInput(
          'B',
          'defender',
          'def',
          fleet({ SHIELD: 2, SNIPER: 3, REPAIR: 2, THORN: 2, HARPOON: 2, BASTION: 1 }),
          { retreatThreshold: 0.25 },
        ),
      ],
      aegis: { B: { maxShield: 600 } },
      seed: 1337,
    },
  },
  {
    id: 'epic_200v200',
    label: '⚔️ 200 vs 200 Dev Replay (400 Gemi)',
    shortLabel: '⚔️ 200v200',
    desc: '400 bireysel gemi + 3.000 Aegis: sunucuda 5 Hz kaydedilip mobilde/masaüstünde 60 FPS interpolasyonla oynatılır.',
    config: {
      stacks: [
        createStackInput('A', 'pA', 'sA', fleet({ SHIELD: 25, SNIPER: 30, ASSASSIN: 25, SWARM: 10, BOMBER: 25, REPAIR: 15, VORTEX: 15, EMP: 15 })),
        createStackInput('B', 'pB', 'sB', fleet({ SHIELD: 22, SNIPER: 32, ASSASSIN: 28, SWARM: 10, BOMBER: 24, REPAIR: 16, VORTEX: 14, EMP: 14 })),
      ],
      aegis: { B: { maxShield: 3000 } },
      seed: 1337,
    },
  },
];

function buildCaption(replay: CombatReplayV2, timeSec: number): string {
  const curTick = timeSec * COMBAT2D_CONSTANTS.tickRate;
  for (let i = replay.events.length - 1; i >= 0; i--) {
    const ev = replay.events[i]!;
    if (ev[0] > curTick) continue;
    const ageSec = (curTick - ev[0]) / COMBAT2D_CONSTANTS.tickRate;
    if (ageSec > 3.2) break;
    const kind = ev[1];
    const teamLabel = ev[2] === 0 ? 'Saldıran' : 'Savunan';
    if (kind === REPLAY_EVENT_KIND.AEGIS_BREAK) return `💥 ${teamLabel} Aegis Kubbesi çöktü — hücum başladı!`;
    if (kind === REPLAY_EVENT_KIND.OVERHEAT_START) return '🔥 60 sn Reaktör Aşırı Isınması — kalkanlar sönüyor!';
    if (kind === REPLAY_EVENT_KIND.ESCAPE) return `🏃 ${teamLabel} filosu çekilme warp'ına girdi!`;
    if (kind === REPLAY_EVENT_KIND.EMP) return `⚡ ${teamLabel} EMP darbesi kalkan ve zırh kırdı.`;
    if (kind === REPLAY_EVENT_KIND.VORTEX) return `🌀 ${teamLabel} Girdap açtı — hedefler merkeze çekiliyor.`;
  }
  if (timeSec <= 0.1) return 'Savaş başlıyor — filolar temas hattında.';
  if (timeSec >= replay.summary.durationSec - 0.05) {
    return replay.summary.winner === 'A'
      ? '🔵 Saldıran kazandı.'
      : replay.summary.winner === 'B'
        ? '🔴 Savunan püskürttü.'
        : '⚖️ Karşılıklı beraberlik.';
  }
  return 'Aktif çatışma — 5 Hz hibrit kayıt 60 FPS oynatılıyor.';
}

function buildWhatHappened(replay: CombatReplayV2): string[] {
  const s = replay.summary;
  const lines: string[] = [];
  if (s.teams.B.aegisMaxShield > 0) {
    lines.push(
      s.teams.B.aegisRemaining <= 0
        ? `Aegis Kubbesi (${s.teams.B.aegisMaxShield}) kırıldı — EMP payı: ${s.teams.B.aegisEmpBurned}.`
        : `Aegis Kubbesi ayakta kaldı (${s.teams.B.aegisRemaining}/${s.teams.B.aegisMaxShield}).`,
    );
  }
  if (s.teams.B.unitsEscaped > 0) {
    lines.push(`Savunan filodan ${s.teams.B.unitsEscaped} gemi çekilme eşiğiyle kaçıp kurtuldu.`);
  }
  const salvaged =
    s.teams.B.defenceSalvage.THORN + s.teams.B.defenceSalvage.HARPOON + s.teams.B.defenceSalvage.BASTION;
  if (salvaged > 0) {
    lines.push(`Yıkılan yer toplarının ${salvaged} adedi %70 ücretsiz enkaz onarımıyla geri kuruldu.`);
  }
  lines.push(
    `Net değer kaybı — Saldıran: ${s.teams.A.valueLost.toLocaleString('tr-TR')} · Savunan: ${s.teams.B.valueLost.toLocaleString('tr-TR')}.`,
  );
  return lines.slice(0, 4);
}

export function Combat2DReplayLab() {
  const [presetId, setPresetId] = useState<string>(REPLAY_PRESETS[0]!.id);
  const [playing, setPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [timeSec, setTimeSec] = useState<number>(0);
  const [showSummary, setShowSummary] = useState<boolean>(false);
  const [camera, setCamera] = useState<ReplayCamera>({ zoom: 1, panX: 0, panY: 0 });
  const [isPortrait, setIsPortrait] = useState<boolean>(() => window.innerHeight > window.innerWidth * 1.08);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  const preset = useMemo(
    () => REPLAY_PRESETS.find((p) => p.id === presetId) ?? REPLAY_PRESETS[0]!,
    [presetId],
  );

  const { replay, payloadKb } = useMemo(() => {
    const rec = recordCombatReplay(preset.config);
    const rawBytes = new TextEncoder().encode(JSON.stringify(rec)).length;
    return { replay: rec, payloadKb: Math.round(rawBytes / 1024) };
  }, [preset]);

  // Reset playback cleanly on preset switch
  useEffect(() => {
    setTimeSec(0);
    setPlaying(true);
    setShowSummary(false);
    setCamera({ zoom: 1, panX: 0, panY: 0 });
  }, [presetId]);

  // Responsive orientation tracking
  useEffect(() => {
    const onResize = () => { setIsPortrait(window.innerHeight > window.innerWidth * 1.08); };
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('resize', onResize); };
  }, []);

  // 60 FPS Playback clock (zero simulation ticks during playback — pure interpolation!)
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      setTimeSec((cur) => {
        const next = cur + dt * speed;
        if (next >= replay.summary.durationSec) {
          setPlaying(false);
          setShowSummary(true);
          return replay.summary.durationSec;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(rafId); };
  }, [playing, speed, replay.summary.durationSec]);

  const frame = useMemo(() => sampleReplayAtTime(replay, timeSec), [replay, timeSec]);
  const caption = useMemo(() => buildCaption(replay, timeSec), [replay, timeSec]);
  const whatHappened = useMemo(() => buildWhatHappened(replay), [replay]);

  // Corridor & team counters (top/mid/bot live ship counts for 350px instant readability!)
  const hud = useMemo(() => {
    let aliveA = 0;
    let aliveB = 0;
    const lanes = [
      { label: 'ÜST', a: 0, b: 0 },
      { label: 'MRK', a: 0, b: 0 },
      { label: 'ALT', a: 0, b: 0 },
    ];
    const h = replay.arenaHeight;
    for (const s of frame.ships) {
      if (!s.alive) continue;
      const laneIdx = s.y < h / 3 ? 0 : s.y > (h * 2) / 3 ? 2 : 1;
      if (s.team === 'A') {
        aliveA++;
        lanes[laneIdx]!.a++;
      } else {
        aliveB++;
        lanes[laneIdx]!.b++;
      }
    }
    return { aliveA, aliveB, lanes };
  }, [frame, replay.arenaHeight]);

  // Render canvas whenever frame, camera, or orientation changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderCombat2DReplayFrame(canvas, replay, frame, camera);
  }, [replay, frame, camera, isPortrait]);

  // Non-passive wheel zoom listener (prevents passive event listener warnings in Chrome/Safari)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      setCamera((c) => ({ ...c, zoom: Math.max(0.85, Math.min(5.5, +(c.zoom * factor).toFixed(2))) }));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => { canvas.removeEventListener('wheel', onWheel); };
  }, []);

  return (
    <div className="c2d-root" data-portrait={isPortrait ? '1' : '0'}>
      <header className="c2d-topbar">
        <div className="c2d-brand">
          <span className="c2d-dot" />
          <strong>ASTERA 2D REPLAY</strong>
          <span className="c2d-badge">
            {replay.sampleHz} Hz · {replay.roster.length} birim · {payloadKb} KB ham
          </span>
        </div>
        <div className="c2d-presets">
          {REPLAY_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`c2d-chip ${p.id === presetId ? 'is-active' : ''}`}
              onClick={() => { setPresetId(p.id); }}
            >
              {isPortrait ? p.shortLabel : p.label}
            </button>
          ))}
        </div>
      </header>

      <div className="c2d-hud-strip">
        <div className="c2d-team-pill is-a">
          <span>🔵 SALDIRAN</span>
          <strong>{hud.aliveA}</strong>
        </div>
        <div className="c2d-lanes">
          {hud.lanes.map((ln) => (
            <span key={ln.label} className="c2d-lane-chip">
              <em>{ln.label}</em> {ln.a}:{ln.b}
            </span>
          ))}
        </div>
        <div className="c2d-team-pill is-b">
          <strong>{hud.aliveB}</strong>
          <span>SAVUNAN 🔴</span>
        </div>
      </div>

      {replay.aegisMaxB > 0 && (
        <div className="c2d-aegis-bar">
          <span>💠 AEGIS</span>
          <div className="c2d-aegis-track">
            <div
              className="c2d-aegis-fill"
              style={{ width: `${Math.max(0, Math.min(100, (frame.aegisB / replay.aegisMaxB) * 100))}%` }}
            />
          </div>
          <strong>
            {Math.round(frame.aegisB)}/{replay.aegisMaxB}
          </strong>
        </div>
      )}

      <main className="c2d-stage">
        <canvas
          ref={canvasRef}
          className="c2d-canvas"
          onPointerDown={(e) => {
            dragRef.current = { active: true, x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!dragRef.current.active) return;
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            dragRef.current.x = e.clientX;
            dragRef.current.y = e.clientY;
            setCamera((c) => ({ ...c, panX: c.panX + dx, panY: c.panY + dy }));
          }}
          onPointerUp={() => {
            dragRef.current.active = false;
          }}
          onPointerLeave={() => {
            dragRef.current.active = false;
          }}
        />
        <div className="c2d-zoom-ctrl">
          <button type="button" onClick={() => { setCamera((c) => ({ ...c, zoom: Math.max(0.85, +(c.zoom / 1.25).toFixed(2)) })); }}>
            −
          </button>
          <button type="button" onClick={() => { setCamera({ zoom: 1, panX: 0, panY: 0 }); }}>
            {Math.round(camera.zoom * 100)}%
          </button>
          <button type="button" onClick={() => { setCamera((c) => ({ ...c, zoom: Math.min(5.5, +(c.zoom * 1.25).toFixed(2)) })); }}>
            +
          </button>
        </div>
        <div className="c2d-caption">{caption}</div>
      </main>

      <footer className="c2d-controls">
        <div className="c2d-scrub-row">
          <span className="c2d-time">{timeSec.toFixed(1)}s</span>
          <input
            type="range"
            min={0}
            max={Math.max(0.1, replay.summary.durationSec)}
            step={0.05}
            value={timeSec}
            onChange={(e) => {
              setPlaying(false);
              setTimeSec(Number(e.target.value));
            }}
          />
          <span className="c2d-time">{replay.summary.durationSec.toFixed(1)}s</span>
        </div>
        <div className="c2d-btn-row">
          <button
            type="button"
            className="c2d-btn is-primary"
            onClick={() => {
              if (timeSec >= replay.summary.durationSec - 0.05) setTimeSec(0);
              setShowSummary(false);
              setPlaying((p) => !p);
            }}
          >
            {playing ? '⏸ Duraklat' : '▶ Oynat'}
          </button>
          <button
            type="button"
            className="c2d-btn"
            onClick={() => { setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1)); }}
          >
            {speed}×
          </button>
          <button
            type="button"
            className="c2d-btn"
            onClick={() => {
              setPlaying(false);
              setTimeSec(replay.summary.durationSec);
              setShowSummary(true);
            }}
          >
            ⏭ Sonuca Atla
          </button>
        </div>
      </footer>

      {showSummary && (
        <div className="c2d-modal-bg" onClick={() => { setShowSummary(false); }}>
          <div className="c2d-modal" onClick={(e) => { e.stopPropagation(); }}>
            <div className="c2d-modal-head">
              <h3>
                {replay.summary.winner === 'A'
                  ? '🔵 SALDIRAN KAZANDI'
                  : replay.summary.winner === 'B'
                    ? '🔴 SAVUNAN PÜSKÜRTTÜ'
                    : '⚖️ BERABERLİK'}
              </h3>
              <button type="button" className="c2d-btn" onClick={() => { setShowSummary(false); }}>
                ×
              </button>
            </div>
            <p className="c2d-modal-meta">
              Süre: {replay.summary.durationSec} sn · {replay.keyframes.length} kare ({replay.sampleHz} Hz) ·{' '}
              {replay.events.length} olay
            </p>
            <div className="c2d-what-happened">
              <strong>Neler Oldu?</strong>
              <ul>
                {whatHappened.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
            <div className="c2d-modal-grid">
              <div className="c2d-card">
                <strong style={{ color: '#7dd3fc' }}>🔵 Saldıran</strong>
                <div>
                  Sağ: {replay.summary.teams.A.unitsSurvived}/{replay.summary.teams.A.unitsInitial}
                </div>
                <div>
                  Kayıp: ⚙️{replay.summary.teams.A.resourcesLost.alloy} 💎{replay.summary.teams.A.resourcesLost.crystal}{' '}
                  ⛽{replay.summary.teams.A.resourcesLost.deuterium}
                </div>
              </div>
              <div className="c2d-card">
                <strong style={{ color: '#fda4af' }}>🔴 Savunan</strong>
                <div>
                  Sağ: {replay.summary.teams.B.unitsSurvived}/{replay.summary.teams.B.unitsInitial} (🚀
                  {replay.summary.teams.B.unitsEscaped})
                </div>
                <div>
                  Kayıp: ⚙️{replay.summary.teams.B.resourcesLost.alloy} 💎{replay.summary.teams.B.resourcesLost.crystal}{' '}
                  ⛽{replay.summary.teams.B.resourcesLost.deuterium}
                </div>
              </div>
            </div>
            <div className="c2d-modal-actions">
              <button
                type="button"
                className="c2d-btn is-primary"
                onClick={() => {
                  setShowSummary(false);
                  setTimeSec(0);
                  setPlaying(true);
                }}
              >
                ↺ Tekrar İzle
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
