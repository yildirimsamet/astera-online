import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { MEYDAN, MIND_SCENARIOS } from '@astera/rules/siege2d';
import { frameAt, notesFor, recordScenario, shipCounters } from './fieldAiRecord.js';
import { SHIP_CODE, drawLab, labView, shipAt, type LabOverlay } from './fieldAiRenderer.js';
import './fieldAiLab.css';

/**
 * THE FIELD AI LAB (dev only, `?fieldai=1`; docs/savas-zekasi-plani-2026-12-16.md F0b). Plays the fleet mind's scenarios
 * on the real field engine and shows, ship by ship, what it is doing and why: target and ward lines, ranges, taunt
 * reach, barriers, shots, heals, wells and pulses, and the trace of every choice with its reason.
 */
const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;
const T = MEYDAN.tickRate;

export function FieldAiLab(): ReactElement {
  const [scenarioId, setScenarioId] = useState(MIND_SCENARIOS[0]!.id);
  const [seed, setSeed] = useState(1);
  const scenario = MIND_SCENARIOS.find((s) => s.id === scenarioId) ?? MIND_SCENARIOS[0]!;
  const record = useMemo(() => recordScenario(scenario, seed), [scenario, seed]);
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [selected, setSelected] = useState(-1);
  const [overlay, setOverlay] = useState<LabOverlay>({ targets: true, ranges: true, taunts: false, events: true });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 360, h: 480 });

  useEffect(() => { setTick(0); setSelected(-1); setPlaying(true); }, [record]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const watch = new ResizeObserver(() => { setSize({ w: box.clientWidth, h: box.clientHeight }); });
    watch.observe(box);
    return () => { watch.disconnect(); };
  }, []);

  // play: the clock moves the tick at the chosen speed
  useEffect(() => {
    if (!playing) return;
    let last = performance.now(), raf = 0, acc = 0;
    const step = (now: number): void => {
      acc += ((now - last) / 1000) * T * speed;
      last = now;
      if (acc >= 1) {
        const n = Math.floor(acc);
        acc -= n;
        setTick((t) => {
          const next = Math.min(record.ticks, t + n);
          if (next >= record.ticks) setPlaying(false);
          return next;
        });
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); };
  }, [playing, speed, record]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawLab(ctx, record, tick, selected, overlay, size.w, size.h);
  }, [record, tick, selected, overlay, size]);

  const stepBy = useCallback((d: number) => { setPlaying(false); setTick((t) => Math.max(0, Math.min(record.ticks, t + d))); }, [record]);

  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.key === ' ') { e.preventDefault(); setPlaying((p) => !p); }
      else if (e.key === 'ArrowRight') stepBy(e.shiftKey ? T : 1);
      else if (e.key === 'ArrowLeft') stepBy(e.shiftKey ? -T : -1);
    };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); };
  }, [stepBy]);

  const onCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>): void => {
    const rect = e.currentTarget.getBoundingClientRect();
    const v = labView(size.w, size.h);
    const fx = (e.clientX - rect.left - v.ox) / v.scale, fy = (e.clientY - rect.top - v.oy) / v.scale;
    setSelected(shipAt(record, tick, fx, fy));
  };

  const frame = frameAt(record, tick);
  const sel = selected >= 0 ? record.ships[selected] : undefined;
  const selFrame = selected >= 0 ? frame.ships[selected] : undefined;
  const selNotes = selected >= 0 ? notesFor(record, selected, tick).slice(-14).reverse() : [];
  const counters = selected >= 0 ? shipCounters(record, selected, tick) : undefined;
  const feed = record.notes.filter((n) => n.tick <= tick).slice(-12).reverse();
  const name = (i: number): string => (i < 0 ? '—' : `${SHIP_CODE[record.ships[i]!.ship] ?? '?'}#${String(i)}${record.ships[i]!.team === 'ATTACK' ? '↑' : '↓'}`);

  return (
    <div className="fai-root">
      <header className="fai-bar">
        <select value={scenarioId} onChange={(e) => { setScenarioId(e.target.value); }} aria-label="Senaryo">
          {MIND_SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
        <label className="fai-seed">seed <input type="number" min={1} value={seed} onChange={(e) => { setSeed(Math.max(1, Number(e.target.value) || 1)); }} /></label>
        <button type="button" onClick={() => { setPlaying((p) => !p); }}>{playing ? '❚❚' : '▶'}</button>
        <button type="button" onClick={() => { stepBy(-T); }}>−1 sn</button>
        <button type="button" onClick={() => { stepBy(-1); }}>−1</button>
        <button type="button" onClick={() => { stepBy(1); }}>+1</button>
        <button type="button" onClick={() => { stepBy(T); }}>+1 sn</button>
        <span className="fai-speeds">{SPEEDS.map((s) => (
          <button type="button" key={s} className={s === speed ? 'on' : ''} onClick={() => { setSpeed(s); }}>{s}×</button>
        ))}</span>
        <span className="fai-toggles">{(Object.keys(overlay) as (keyof LabOverlay)[]).map((k) => (
          <label key={k}><input type="checkbox" checked={overlay[k]} onChange={() => { setOverlay({ ...overlay, [k]: !overlay[k] }); }} />{k}</label>
        ))}</span>
      </header>
      <p className="fai-watch"><b>{scenario.title}:</b> {scenario.watch}</p>
      <input className="fai-scrub" type="range" min={0} max={record.ticks} value={tick} onChange={(e) => { setPlaying(false); setTick(Number(e.target.value)); }} aria-label="Zaman" />
      <div className="fai-time">{(tick / T).toFixed(2)} / {(record.ticks / T).toFixed(1)} sn · tik {tick} · sonuç {record.winner ?? 'berabere'}</div>
      <main className="fai-main">
        <div className="fai-field" ref={boxRef}>
          <canvas ref={canvasRef} style={{ width: size.w, height: size.h }} onClick={onCanvasClick} />
        </div>
        <aside className="fai-side">
          {sel && selFrame ? (
            <section>
              <h3>{name(selected)} {sel.ship}</h3>
              <dl>
                <dt>can</dt><dd>{selFrame.hp.toFixed(0)} / {selFrame.maxHp.toFixed(0)}{selFrame.barrier > 0 ? ` · bariyer ${selFrame.barrier.toFixed(0)}` : ''}</dd>
                <dt>rol</dt><dd>{sel.move} · {sel.pick} · menzil {sel.range}{sel.near > 0 ? ` (yakın ${String(sel.near)})` : ''}</dd>
                <dt>hedef</dt><dd>{name(selFrame.target)}</dd>
                <dt>koruduğu</dt><dd>{name(selFrame.ward)}</dd>
                <dt>durum</dt><dd>{[selFrame.jammed > 0 ? 'susturuldu' : '', selFrame.stealth > 0 ? 'görünmez' : '', selFrame.shredded > 0 ? `zırh −${String(selFrame.shredded)}` : ''].filter(Boolean).join(' · ') || '—'}</dd>
                <dt>titreme</dt><dd>burun dönüşü {counters?.noseFlips ?? 0} · seçim değişimi {counters?.choices ?? 0} ({((counters?.noseFlips ?? 0) / Math.max(1 / 60, tick / T / 60)).toFixed(0)}/dk)</dd>
              </dl>
              <h4>Kararları (yeniden eskiye)</h4>
              <ol className="fai-notes">{selNotes.map((n, k) => (
                <li key={k}><span>{(n.tick / T).toFixed(1)}s</span> {n.kind} → {name(n.to)} <em>{n.why}</em></li>
              ))}</ol>
            </section>
          ) : <p className="fai-hint">Bir gemiye dokun: ne yaptığını ve neden yaptığını gösterir. Boşluk: oynat/durdur, ←/→: tik, Shift: saniye.</p>}
          <h4>Son kararlar</h4>
          <ol className="fai-notes">{feed.map((n, k) => (
            <li key={k}><span>{(n.tick / T).toFixed(1)}s</span> {name(n.ship)} {n.kind} → {name(n.to)} <em>{n.why}</em></li>
          ))}</ol>
        </aside>
      </main>
    </div>
  );
}
