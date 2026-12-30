import { useEffect, useRef, useState, type RefObject } from 'react';
import { full } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import { playSound, type SoundCue } from '../lib/sound.js';
import { useTranslation } from 'react-i18next';
import { RESOURCE_ART, V2_ART } from '../ui/assets.js';
import { GameButton } from './buttons.js';
import { COUNT_UP_S, countUp } from './haulCount.js';
import { DROP_MS, FLY_LAST_MS, MOUTH, OPEN_MS, RATTLE_MS, flownAt, gemAt, gemsFor, knockAt, podAt, pour, takenFrom, type GemPlace, type PouredGem } from './gemDelivery.js';
import { POD_ART } from './RewardPod.js';
import { Dialog } from './surfaces.js';

/*
  VFX brief (owner 2026-12-23):
  - What happens: a cargo pod falls onto the hangar pad and blows dust off it, strains at its clamps, and its lid is blown
    open with sparks off the seam; the gems it carried shoot out, fall, bounce and pile up on the pad.
  - From the library: `pod-closed/open.webp`, `gem.webp`, the kit's `plinth.webp` and `stage-back.webp`, dust `sck-smoke-8x8`, sparks `impact-spark-3x3`.
  - Why it tells this event: the pack that was paid for is cargo, and here it arrives. The gems on the pad are the ones that fly to the counter.
  A reward of metal (design audit 2026-12-30) comes in the same pod: `alloy.webp` and `crystal.webp` pour, and each flies to its own counter.
*/
const SMOKE = { src: '/assets/vfx/library/sck-smoke-8x8.webp', grid: 8 } as const;
const SPARK = { src: '/assets/vfx/library/impact-spark-3x3.webp', grid: 3 } as const;

/** The stage's own units across its width, the pod's size in them, and where the pad's top lies over the stage's foot. */
const STAGE_UNITS = 270;
const POD_UNITS = 158;
const PAD_UP = 47;
/** The pod and its gems never hold the show longer than this; the dust and the sparks never hold it. */
const PICTURES_MS = 2_500;
/** A phone that stutters slows the show instead of skipping it. */
const FRAME_MAX_MS = 50;
/** What can pour. */
export type PourKind = 'gem' | 'alloy' | 'crystal';
const PIECE = { gem: V2_ART.gem, alloy: RESOURCE_ART.alloy, crystal: RESOURCE_ART.crystal } as const;
/** Pieces of each kind where metal pours. */
const CARGO_PIECES = 9;
type Piece = PouredGem & { kind: PourKind };
/** The gem is this big on the counter. */
const ON_COUNTER_PX = 18;
/** A press ends the dialog this fast; the gems fly on without it. */
const LEAVE_MS = 180;
/** The dust off the pad: how long, how many puffs to a side. */
const DUST_MS = 640;
const DUST = [0.5, 0.78, 1];
const FLASH_MS = 230;
const SPARKS = Array.from({ length: 14 }, (_, i) => ({ out: (i % 2 ? 1 : -1) * (90 + ((i * 53) % 150)), up: 110 + ((i * 71) % 190), ms: 300 + ((i * 37) % 200) }));
const GLINT_EVERY_MS = 330;
const GLINT_MS = 300;

/** What sounds when; the gems ring higher as the pile grows (AU-04). */
const BEATS: readonly { at: number; cue: SoundCue; rate?: number; touch?: 'thunk' | 'commit' | 'tap' }[] = [
  { at: DROP_MS, cue: 'landHeavy', touch: 'thunk' },
  { at: RATTLE_MS, cue: 'rattle', touch: 'tap' },
  { at: OPEN_MS, cue: 'unseal', touch: 'commit' },
  ...Array.from({ length: 6 }, (_, i) => ({ at: OPEN_MS + 20 + i * 130, cue: 'loot' as const, rate: 1 + i * 0.12 })),
  { at: OPEN_MS + COUNT_UP_S * 1000, cue: 'rankup' },
];

type Pictures = Record<'closed' | 'open' | 'smoke' | 'spark' | PourKind, HTMLImageElement>;

function picture(src: string): HTMLImageElement {
  const img = new Image();
  img.src = src;
  return img;
}
/** A picture that does not come is left out: the words and the figure tell the purchase. */
async function ready(img: HTMLImageElement): Promise<void> {
  try { await img.decode(); } catch { /* the show goes on */ }
}

export interface GemDeliveryProps {
  gems: number;
  /** Metal that comes with the gems, or instead of them. */
  cargo?: { alloy: number; crystal: number };
  title: string;
  /** The pack as the shop names it. */
  pack?: string;
  /** That it is paid and theirs. */
  line?: string;
  /** "Gems". */
  unit: string;
  action: string;
  /** Each kind's place on the counter; without one it flies up off the screen. */
  counter?: (kind: PourKind) => Element | undefined;
  /** The press: the purchase has been seen. */
  onCollect: () => void;
  /** The first gem has reached the counter. */
  onLand: () => void;
  onDone: () => void;
}

/**
 * A PAID GEM PACK IS DELIVERED (owner 2026-12-23; UI-07 build-up, release, what changed; UI-08 certainty first): the words say at once
 * that it is paid and how much it is, while the pod lands, opens and pours. A press before the lid goes opens it; the next
 * sends the gems on the pad to the counter in the top bar. The more was bought, the more gems pour.
 */
export function GemDelivery({ gems, cargo, title, pack, line, unit, action, counter, onCollect, onLand, onDone }: GemDeliveryProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const { t } = useTranslation();
  /** Seconds into the count. */
  const [counted, setCounted] = useState(0);
  const [collected, setCollected] = useState(false);
  const sums: { kind: PourKind; sum: number; unit: string }[] = [
    { kind: 'gem' as const, sum: gems, unit },
    { kind: 'alloy' as const, sum: cargo?.alloy ?? 0, unit: t('statusBar.alloyLabel') },
    { kind: 'crystal' as const, sum: cargo?.crystal ?? 0, unit: t('statusBar.crystalLabel') },
  ].filter(({ sum }) => sum > 0);
  const show = useShow({ gems, kinds: sums.map(({ kind }) => kind).join(' '), canvas, stage, counter, setCounted, onLand, onDone });
  const press = () => {
    if (collected || show.hurry()) return;
    setCollected(true);
    show.collect();
    playSound('cargo');
    onCollect();
  };
  return (
    <div className="gk-gemdrop" data-leaving={collected || undefined} onClick={(e) => { if (!(e.target instanceof Element && e.target.closest('button'))) show.hurry(); }}>
      <Dialog ribbon={title} tone="good" onBack={press} actions={<GameButton tone="action" heavy wide glyph="check" onPress={press}>{action}</GameButton>}>
        <div ref={stage} className="gk-gemdrop__stage" aria-hidden="true"><span className="gk-gemdrop__pad" /></div>
        <div className="gk-gemdrop__told">
          {pack !== undefined && <p className="gk-label">{pack}</p>}
          <div className="gk-gemdrop__sums" data-many={sums.length > 1 || undefined}>
            {sums.map(({ kind, sum, unit: of }) => (
              <p key={kind} className="gk-gemdrop__sum gk-display gk-num" data-shut={counted === 0 || undefined} role="img" aria-label={`+${full(sum)} ${of}`}>
                <img src={PIECE[kind]} alt="" draggable={false} />+{full(countUp(0, sum, counted))}
              </p>
            ))}
          </div>
          {line !== undefined && <p className="gk-gemdrop__line">{line}</p>}
        </div>
      </Dialog>
      <canvas ref={canvas} className="gk-gemdrop__canvas" aria-hidden="true" />
    </div>
  );
}

/** The show's own clock and pen. It starts with the first frame that is really seen, so a purchase made in another tab waits for the player. */
function useShow({ gems, kinds, canvas, stage, counter, setCounted, onLand, onDone }: {
  gems: number; /** What pours, by a space. */ kinds: string; canvas: RefObject<HTMLCanvasElement | null>; stage: RefObject<HTMLDivElement | null>; counter: GemDeliveryProps['counter'];
  setCounted: (seconds: number) => void; onLand: () => void; onDone: () => void;
}) {
  /** `at`: the time in the show; `sent`: how long the gems have been flying to the counter, null while they lie. */
  const clock = useRef<{ at: number; sent: number | null }>({ at: 0, sent: null });
  const told = useRef({ onLand, onDone, counter });
  told.current = { onLand, onDone, counter };
  useEffect(() => {
    const kindsOf = kinds.split(' ') as PourKind[];
    const poured = pour(kinds === 'gem' ? gemsFor(gems) : kindsOf.length * CARGO_PIECES).map((g, i): Piece => ({ ...g, kind: kindsOf[i % kindsOf.length] ?? 'gem' }))
      .sort((a, b) => a.ground - b.ground || b.y - a.y);
    const pictures: Pictures = { closed: picture(POD_ART.closed), open: picture(POD_ART.open), gem: picture(PIECE.gem), alloy: picture(PIECE.alloy), crystal: picture(PIECE.crystal), smoke: picture(SMOKE.src), spark: picture(SPARK.src) };
    let frame = 0;
    let last: number | null = null;
    let heard = 0;
    let landed = 0;
    let alive = true;
    const step = (now: number): void => {
      if (!alive) return;
      const past = Math.min(FRAME_MAX_MS, now - (last ?? now));
      last = now;
      const time = clock.current;
      if (time.sent === null) {
        time.at += past;
        for (const beat of BEATS) if (beat.at > heard && beat.at <= time.at) {
          // Hurried on: what was jumped over stays silent.
          if (time.at - beat.at > 2 * FRAME_MAX_MS) continue;
          playSound(beat.cue, beat.rate === undefined ? {} : { rate: beat.rate });
          if (beat.touch) haptic(beat.touch);
        }
        heard = time.at;
      } else {
        time.sent += past;
      }
      setCounted(time.sent === null ? Math.min(COUNT_UP_S, Math.max(0, time.at - OPEN_MS) / 1000) : COUNT_UP_S);
      const slots = new Map(kindsOf.map((kind) => [kind, told.current.counter?.(kind)]));
      if (canvas.current && stage.current) draw(canvas.current, stage.current.getBoundingClientRect(), slots, poured, time, pictures);
      if (time.sent !== null) {
        const { sent } = time;
        const home = poured.filter((_, i) => flownAt(i, poured.length, sent) >= 1).length;
        if (home > landed) {
          if (landed === 0) told.current.onLand();
          for (const kind of new Set(poured.slice(landed, home).map((p) => p.kind))) slots.get(kind)?.animate({ scale: ['1', '1.28', '1'] }, { duration: 160 });
          landed = home;
          playSound('tick', { rate: 1 + 0.9 * (home / poured.length) });
        }
        if (sent >= FLY_LAST_MS) { haptic('tap'); told.current.onDone(); return; }
      }
      frame = requestAnimationFrame(step);
    };
    const start = () => { if (alive && frame === 0) frame = requestAnimationFrame(step); };
    const limit = window.setTimeout(start, PICTURES_MS);
    void Promise.all([pictures.closed, pictures.open, ...kindsOf.map((kind) => pictures[kind])].map(ready)).then(start);
    return () => { alive = false; window.clearTimeout(limit); cancelAnimationFrame(frame); };
  }, [gems, kinds, canvas, stage, setCounted]);
  return {
    /** Before the lid goes: opens it now. False once it is open. */
    hurry: (): boolean => {
      if (clock.current.at >= OPEN_MS) return false;
      clock.current.at = OPEN_MS;
      return true;
    },
    collect: () => { clock.current.sent = 0; },
  };
}

const drawn = (img: HTMLImageElement): boolean => img.naturalWidth > 0;

/** One frame: the dust and the pod, the gems behind it and before it, and the way to the counter. */
function draw(el: HTMLCanvasElement, box: DOMRect, slots: ReadonlyMap<PourKind, Element | undefined>, poured: readonly Piece[], time: { at: number; sent: number | null }, art: Pictures): void {
  const pen = el.getContext('2d');
  if (!pen) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const [w, h] = [el.clientWidth, el.clientHeight];
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
  const { at, sent } = time;
  const unit = box.width / STAGE_UNITS;
  const [px, py] = [box.left + box.width / 2, box.bottom - PAD_UP * unit + knockAt(at)];
  const style = getComputedStyle(el);
  const inkOf = (name: string): string => style.getPropertyValue(name).trim();
  const boxes = new Map(sent === null ? [] : [...slots].map(([kind, slot]) => [kind, slot?.getBoundingClientRect()] as const));
  pen.setTransform(dpr, 0, 0, dpr, 0, 0);
  pen.clearRect(0, 0, w, h);
  const fading = sent === null ? 1 : Math.max(0, 1 - sent / LEAVE_MS);

  const sheet = (img: HTMLImageElement, grid: number, k: number, x: number, y: number, size: number, alpha: number): void => {
    if (!drawn(img) || k < 0 || k >= 1) return;
    const cell = img.naturalWidth / grid;
    const n = Math.floor(k * grid * grid);
    pen.globalAlpha = alpha * fading;
    pen.drawImage(img, (n % grid) * cell, Math.floor(n / grid) * cell, cell, cell, x - size / 2, y - size / 2, size, size);
    pen.globalAlpha = 1;
  };
  const place = (p: GemPlace, { size, kind }: Piece, i: number): void => {
    const face = art[kind], slotBox = boxes.get(kind);
    if (!drawn(face)) return;
    const k = sent === null ? 0 : flownAt(i, poured.length, sent);
    if (k >= 1) return;
    const [x0, y0] = [px + p.x * unit, py + p.y * unit];
    const [x1, y1] = slotBox ? [slotBox.left + slotBox.width / 2, slotBox.top + slotBox.height / 2] : [w / 2, -40];
    // It lifts off the pad to its own side before the counter draws it in.
    const [xb, yb] = [x0 + (x0 - px) * 0.5, y0 - 70];
    const x = (1 - k) ** 2 * x0 + 2 * k * (1 - k) * xb + k * k * x1;
    const y = (1 - k) ** 2 * y0 + 2 * k * (1 - k) * yb + k * k * y1;
    const wide = size * unit + (ON_COUNTER_PX - size * unit) * k;
    pen.save();
    pen.translate(x, y);
    pen.rotate(p.angle + k * 5);
    pen.scale(Math.max(0.12, Math.abs(p.flip)), 1);
    // The gem's own point is at the foot of its picture: it lies on it.
    pen.drawImage(face, -wide / 2, -wide * 0.78 * (1 - k) - (wide / 2) * k, wide, wide);
    pen.restore();
  };

  // The pod's shadow draws together as it comes down.
  const pod = podAt(at);
  const near = Math.max(0, 1 + pod.y / 460);
  pen.globalAlpha = 0.55 * near * fading;
  pen.fillStyle = inkOf('--gk-metal-shadow');
  pen.beginPath();
  pen.ellipse(px, py + 3 * unit, (92 - 28 * near) * unit, (15 - 4 * near) * unit, 0, 0, Math.PI * 2);
  pen.fill();
  pen.globalAlpha = 1;

  const gems = poured.map((g, i) => ({ g, i, p: sent === null ? gemAt(g, at) : takenFrom(g, at) }));
  for (const { g, i, p } of gems) if (p && g.ground < 0) place(p, g, i);

  // The dust stays in the bay; only the pod and its gems leave the picture.
  const dust = (at - DROP_MS) / DUST_MS;
  pen.save();
  pen.beginPath();
  pen.rect(box.left, box.top, box.width, box.height);
  pen.clip();
  for (const [n, reach] of DUST.entries()) for (const side of [-1, 1]) {
    const out = 1 - (1 - Math.min(1, Math.max(0, dust))) ** 3;
    sheet(art.smoke, SMOKE.grid, dust * (0.8 + 0.2 * reach), px + side * (30 + 112 * reach * out) * unit, py - (4 + 12 * out * (1 - reach / 2)) * unit, (54 + 40 * out - n * 6) * unit, 0.8 * (1 - out * 0.5));
  }
  pen.restore();

  const face = pod.open ? art.open : art.closed;
  if (drawn(face)) {
    const size = POD_UNITS * unit;
    pen.save();
    pen.globalAlpha = fading;
    pen.translate(px, py + (pod.y + 8) * unit);
    pen.rotate(pod.tilt);
    pen.scale(pod.sx, pod.sy);
    pen.drawImage(face, -size / 2, -size * 0.95, size, size);
    pen.restore();
  }

  const since = at - OPEN_MS;
  if (since >= 0) {
    pen.globalCompositeOperation = 'lighter';
    sheet(art.spark, SPARK.grid, since / FLASH_MS, px, py - MOUTH * unit, 125 * unit, 0.9);
    pen.globalCompositeOperation = 'source-over';
    pen.lineCap = 'round';
    pen.strokeStyle = inkOf('--gk-action-hi');
    for (const s of SPARKS) {
      if (since > s.ms) continue;
      const to = (ms: number): [number, number] => [px + ((Math.sign(s.out) * 34) + (s.out * ms) / 1000) * unit, py - (MOUTH + (s.up * ms) / 1000 - 0.00045 * ms * ms) * unit];
      pen.globalAlpha = (1 - since / s.ms) * fading;
      pen.lineWidth = 2;
      pen.beginPath();
      pen.moveTo(...to(Math.max(0, since - 45)));
      pen.lineTo(...to(since));
      pen.stroke();
    }
    pen.globalAlpha = 1;
  }

  for (const { g, i, p } of gems) if (p && g.ground >= 0) place(p, g, i);

  // A cut stone catches the light now and then: a hard four-pointed glint on one facet.
  const turn = Math.floor(since / GLINT_EVERY_MS);
  const lit = gems[(turn * 7 + 3) % gems.length];
  const bright = Math.sin(Math.min(1, (since - turn * GLINT_EVERY_MS) / GLINT_MS) * Math.PI);
  if (since > 900 && sent === null && lit?.p && lit.g.kind !== 'alloy' && bright > 0) {
    const [x, y, r] = [px + lit.p.x * unit - 3, py + lit.p.y * unit - lit.g.size * unit * 0.5, 9 * bright];
    pen.fillStyle = inkOf('--gk-ink');
    pen.beginPath();
    for (let n = 0; n < 8; n++) {
      const reach = n % 2 ? r * 0.16 : r;
      pen.lineTo(x + Math.cos((n * Math.PI) / 4) * reach, y + Math.sin((n * Math.PI) / 4) * reach);
    }
    pen.fill();
  }
}
