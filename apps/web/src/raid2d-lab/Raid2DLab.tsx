import { useEffect, useMemo, useRef, useState } from 'react';
import { siegeResult, surrender } from '@astera/rules/siege2d';
import type { ShipType } from '@astera/rules/base2d';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { advanceRaid, createRaidSession, dropAt, screenToTile, selectShip, trayOf, type RaidSession } from './raidSession.js';
import { RaidRenderer, type FieldView } from './raidRenderer.js';
import './raid2dLab.css';

/**
 * `?raid2d=1` (DEV): the v2 live drop prototype (plan step 2.12, DF-09). Pick a ship, tap the
 * open edge of the field, watch the siege run on the same rules the server replays.
 */
const NAMES: Record<ShipType, string> = {
  SWARM: 'Sürü', BULWARK: 'Zırhlı', SNIPER: 'Nişancı', SHIELD: 'Kalkan', REPAIR: 'Tamirci', SHREDDER: 'Aşındırıcı',
  BOMBER: 'Bombacı', HUNTER: 'Avcı', GUARDIAN: 'Muhafız', ASSASSIN: 'Suikastçı', LANCER: 'Mızrakçı', VORTEX: 'Girdap', EMP: 'EMP', HOOK: 'Çengel', MIRROR: 'Ayna', COLOSSUS: 'Kolos',
};
const REFUSAL: Record<string, string> = {
  RED_ZONE: 'Binaların dibine bırakılamaz', NO_SHIP_CHOSEN: 'Önce bir gemi seç', NO_SHIP_LEFT: 'Bu gemiden kalmadı',
  BAD_POSITION: 'Alanın dışı', FINISHED: 'Savaş bitti', BAD_TICK: 'Süre doldu', OUT_OF_ORDER: 'Sıra hatası',
};

function clock(tick: number): string {
  const left = Math.max(0, 180 - Math.floor(tick / 30));
  return `${String(Math.floor(left / 60))}:${String(left % 60).padStart(2, '0')}`;
}

export function Raid2DLab() {
  const [session, setSession] = useState<RaidSession>(() => createRaidSession());
  const [, setFrame] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [showZone, setShowZone] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useMemo(() => new RaidRenderer(), [session]);
  const [size, setSize] = useState(() => Math.min(window.innerWidth, 560) - 8);
  const tilePx = Math.floor(size / 42);
  const view: FieldView = { left: 0, top: 0, tilePx };

  useEffect(() => {
    const onResize = (): void => { setSize(Math.min(window.innerWidth, 560) - 8); };
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('resize', onResize); };
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let hud = 0;
    const loop = (now: number): void => {
      advanceRaid(session, now - last);
      last = now;
      renderer.observe(session.siege);
      const c = canvas.current;
      const ctx = c?.getContext('2d');
      if (c && ctx) {
        const dpr = window.devicePixelRatio || 1;
        const px = 42 * tilePx;
        if (c.width !== px * dpr) { c.width = px * dpr; c.height = px * dpr; c.style.width = `${String(px)}px`; c.style.height = `${String(px)}px`; }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderer.draw(ctx, session.siege, view, session.selected && (showZone || session.drops.length === 0) ? session.mask : null);
      }
      if (now - hud > 100) { hud = now; setFrame((f) => f + 1); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); };
  });

  const onTap = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const rect = e.currentTarget.getBoundingClientRect();
    const p = screenToTile(e.clientX - rect.left, e.clientY - rect.top, view);
    const r = dropAt(session, p.x, p.y);
    if (r.ok) { haptic('tap'); playSound('launch'); setNotice(null); return; }
    haptic('warn');
    playSound('refuse');
    setNotice(REFUSAL[r.code] ?? r.code);
    setShowZone(true);
    window.setTimeout(() => { setShowZone(false); }, 700);
  };

  const s = session.siege;
  const result = siegeResult(s);
  const started = session.drops.length > 0;
  return (
    <div className="r2d">
      <header className="r2d-hud">
        <span className="r2d-clock">{clock(s.tick)}</span>
        <span className="r2d-stars" aria-label={`${String(result.stars)} yıldız`}>
          {[0, 1, 2].map((i) => <i key={i} className={i < result.stars ? 'on' : ''}>★</i>)}
        </span>
        <span className="r2d-pct">%{result.percent}</span>
      </header>
      <p className="r2d-hint">{notice ?? (started ? `${session.selected ? NAMES[session.selected] : 'Gemi'} seçili — açık alana dokun` : 'Gemi seç, üssün dışındaki açık alana dokun. Süre ilk gemiyle başlar.')}</p>
      <canvas ref={canvas} className="r2d-field" onPointerDown={onTap} />
      <nav className="r2d-tray">
        {trayOf(session).map((t) => (
          <button key={t.ship} type="button" disabled={t.left === 0} className={session.selected === t.ship ? 'sel' : ''}
            onClick={() => { selectShip(session, t.ship); haptic('tap'); playSound('tab'); setFrame((f) => f + 1); }}>
            <b>{NAMES[t.ship]}</b><small>×{t.left} · Sv{t.level}</small>
          </button>
        ))}
      </nav>
      <footer className="r2d-foot">
        {started && !s.finished && <button type="button" onClick={() => { surrender(s); }}>Saldırıyı bitir</button>}
      </footer>
      {s.finished && (
        <div className="r2d-end" role="dialog" aria-label="Savaş sonucu">
          <div className="r2d-end-card">
            <div className="r2d-end-stars">{[0, 1, 2].map((i) => <i key={i} className={i < result.stars ? 'on' : ''}>★</i>)}</div>
            <p><b>%{result.percent}</b> yıkım · {Math.round(result.ticks / 30)} sn</p>
            <p>{result.ships.filter((x) => !x.alive).length} / {result.ships.length} gemi düştü · {result.defenders.filter((x) => !x.alive).length} savunan gemi düştü</p>
            <button type="button" onClick={() => { setSession(createRaidSession()); setNotice(null); }}>Yeniden dene</button>
          </div>
        </div>
      )}
    </div>
  );
}
