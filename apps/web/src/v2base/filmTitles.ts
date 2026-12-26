import wordmark from '../brand/wordmark.svg?raw';
import { FRONT_DOOR_ART, V2_ART } from '../ui/assets.js';
import { starRate } from '../game-ui/battle.js';
import { CLIP, FILM, type FieldCount } from './clip.js';
import type { ClipSounds } from './clipSound.js';

/** What the film says round the battle, in the commander's language. The rival is only ever `foe`. */
export interface FilmWords {
  field: string; name: string; foe: string;
  victory: string; destroyed: string | null;
  turn: string; free: string; gift: string;
}
export interface FilmCard { words: FilmWords; stars: number }

const { width: W, height: H, fps, dpr } = CLIP;
/** The opening of the painted frame, and the two dark plates in it (film pixels, measured off `clip-frame-v1.webp`). */
const VIEW = { x: CLIP.frame.side * dpr, y: CLIP.frame.top * dpr, w: W - 2 * CLIP.frame.side * dpr, h: H - (CLIP.frame.top + CLIP.frame.bottom) * dpr };
const TOP = { x: 146, y: 42, w: 428, h: 64 }, FOOT = { x: 168, y: 1190, w: 384, h: 60 };
const MID = W / 2;
/** Where the game is found, on every clip (owner 2026-12-25: a clip is how a new player hears of it). */
const ADDRESS = 'asteraonline.space';
const FACE = "'Saira Variable', 'Noto Sans JP', sans-serif";
/** The kit's roles as they stand in `tokens.css`: a film has no stylesheet. */
const INK = { self: '#35e0e0', hostile: '#ff5a4d', action: '#ffb23e', white: '#f4f9ff', soft: '#b9cbe0', night: '#050a14', onAction: '#1c1204' } as const;

type Pen = CanvasRenderingContext2D;
const clamp = (v: number): number => Math.max(0, Math.min(1, v));
/** 0 → 1 between `from` and `to` seconds, arriving gently. */
const eased = (t: number, from: number, to: number): number => 1 - (1 - clamp((t - from) / (to - from))) ** 3;
/** A stamp coming down: large, then a hair under its size, then its size. */
const stamped = (t: number, at: number): number => {
  const k = clamp((t - at) / 0.24);
  return k < 0.7 ? 1.9 - 1.0 * (k / 0.7) : 0.9 + 0.1 * ((k - 0.7) / 0.3);
};

async function picture(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

function say(pen: Pen, text: string, x: number, y: number, { size, weight = 700, color = INK.white, align = 'center', most = VIEW.w - 40, edge = 0 }: {
  size: number; weight?: number; color?: string; align?: CanvasTextAlign; most?: number;
  /** A dark rim round the letters, for words that stand on the battle itself. */
  edge?: number;
}): void {
  pen.textAlign = align;
  pen.textBaseline = 'middle';
  const font = (px: number): string => `${String(weight)} ${String(px)}px ${FACE}`;
  pen.font = font(size);
  // One line in six languages: a long one is drawn smaller, never cut.
  const wide = pen.measureText(text).width;
  if (wide > most) pen.font = font(Math.floor(size * most / wide));
  if (edge > 0) {
    pen.lineJoin = 'round';
    pen.lineWidth = edge;
    pen.strokeStyle = INK.night;
    pen.strokeText(text, x, y);
  }
  pen.fillStyle = color;
  pen.fillText(text, x, y);
}

/** The kit's plate: corners cut, dark metal, one lit edge. */
function plate(pen: Pen, x: number, y: number, w: number, h: number, fill: string, edge: string, cut = 16): void {
  pen.beginPath();
  pen.moveTo(x + cut, y); pen.lineTo(x + w, y); pen.lineTo(x + w, y + h - cut);
  pen.lineTo(x + w - cut, y + h); pen.lineTo(x, y + h); pen.lineTo(x, y + cut);
  pen.closePath();
  pen.fillStyle = fill;
  pen.fill();
  pen.lineWidth = 3;
  pen.strokeStyle = edge;
  pen.stroke();
}

/**
 * WHAT STANDS ROUND THE FILMED BATTLE (owner 2026-12-25). A painted ship's window all the way; in it first the line-up under
 * the two fleets' names, then the fight with what is left of each fleet over it, then the victory stamped on the last frame,
 * then the game itself: its flagship climbing out of the dawn, and where to play. The first frame is what a feed shows of the
 * film before it runs, so it is whole from the start: everything in the opening leaves, nothing arrives.
 */
export async function filmTitles({ words, stars }: FilmCard) {
  const mark = `data:image/svg+xml,${encodeURIComponent(wordmark.replace('<svg ', '<svg width="1212" height="200" ').replaceAll('currentColor', INK.white))}`;
  const [frame, name, crest, star, none, gem, world, flagship, fire] = await Promise.all([
    '/assets/v2base/share/clip-frame-v1.webp', mark, V2_ART.victory, V2_ART.star, V2_ART.starEmpty, V2_ART.gem,
    FRONT_DOOR_ART.world, FRONT_DOOR_ART.flagship, FRONT_DOOR_ART.flagshipFire,
  ].map(picture)) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  // Asked for by its letters: the face comes in parts, and Ş or ß stand in another one.
  const letters = Object.values(words).join('') + ADDRESS;
  await Promise.all([500, 700, 800].map((weight) => document.fonts.load(`${String(weight)} 40px 'Saira Variable'`, letters)));

  let whole: FieldCount | null = null;
  const pop = { ours: { ships: -1, at: -1 }, theirs: { ships: -1, at: -1 } };

  /** The window, the brand in its foot and what is left of both fleets in its head. */
  function surround(pen: Pen, count: FieldCount, t: number): void {
    whole ??= count;
    pen.drawImage(frame, 0, 0, W, H);
    pen.drawImage(name, FOOT.x + 14, FOOT.y + FOOT.h / 2 - 14, 170, 28);
    say(pen, ADDRESS, FOOT.x + FOOT.w - 12, FOOT.y + FOOT.h / 2 + 1, { size: 21, weight: 500, color: INK.soft, align: 'right', most: 176 });
    const bar = { y: TOP.y + 39, h: 15, half: 122 };
    for (const side of ['ours', 'theirs'] as const) {
      const left = side === 'ours' ? -1 : 1, color = side === 'ours' ? INK.self : INK.hostile;
      const { ships, hp } = count[side], was = pop[side];
      if (ships !== was.ships) { was.at = was.ships < 0 ? -1 : t; was.ships = ships; }
      // A loss knocks the number once.
      const knock = was.at < 0 ? 0 : 1 - clamp((t - was.at) / 0.25);
      say(pen, String(ships), MID + left * 172, TOP.y + TOP.h / 2 + 1, { size: 40 + 9 * knock, weight: 800, color: knock > 0.4 ? INK.white : color, most: 78 });
      say(pen, side === 'ours' ? words.name : words.foe, MID + left * bar.half, TOP.y + 18, { size: 19, weight: 700, color: INK.white, align: side === 'ours' ? 'left' : 'right', most: bar.half - 12 });
      pen.fillStyle = 'rgba(255, 255, 255, 0.10)';
      pen.fillRect(side === 'ours' ? MID - bar.half : MID + 2, bar.y, bar.half - 2, bar.h);
      const share = clamp(hp / Math.max(1, whole[side].hp)) * (bar.half - 2);
      pen.fillStyle = color;
      pen.fillRect(side === 'ours' ? MID - 2 - share : MID + 2, bar.y, share, bar.h);
    }
  }

  /** The opening, `t` seconds in, over the line-up `still`: it is whole at once and pulls apart as the battle starts. */
  function opening(pen: Pen, still: CanvasImageSource, count: FieldCount, t: number): void {
    const end = FILM.intro / fps, away = clamp((t - (end - 0.34)) / 0.34) ** 2;
    const near = 1 + 0.07 * (1 - eased(t, 0, end));
    pen.drawImage(still, (W - W * near) / 2, (H - H * near) / 2, W * near, H * near);
    pen.fillStyle = `rgba(4, 8, 16, ${String(0.38 * (1 - away))})`;
    pen.fillRect(0, 0, W, H);
    const off = away * W;
    plate(pen, VIEW.x + 24 + off, VIEW.y + 20, VIEW.w - 48, 92, 'rgba(34, 9, 12, 0.90)', INK.hostile);
    say(pen, words.foe, VIEW.x + 60 + off, VIEW.y + 67, { size: 42, weight: 800, align: 'left', most: 380 });
    say(pen, String(count.theirs.ships), VIEW.x + VIEW.w - 60 + off, VIEW.y + 68, { size: 66, weight: 800, color: INK.hostile, align: 'right', most: 150 });
    const low = VIEW.y + VIEW.h - 112;
    plate(pen, VIEW.x + 24 - off, low, VIEW.w - 48, 92, 'rgba(6, 28, 36, 0.90)', INK.self);
    say(pen, words.name, VIEW.x + 60 - off, low + 47, { size: 42, weight: 800, align: 'left', most: 380 });
    say(pen, String(count.ours.ships), VIEW.x + VIEW.w - 60 - off, low + 48, { size: 66, weight: 800, color: INK.self, align: 'right', most: 150 });
    // The title's band is cut in two along the middle, and the halves leave upward and downward.
    for (const half of [-1, 1] as const) {
      pen.save();
      pen.translate(0, half * away * 420);
      pen.beginPath();
      pen.rect(0, half < 0 ? 0 : H / 2 + 8, W, H / 2 + (half < 0 ? 8 : 0));
      pen.clip();
      pen.globalAlpha = 1 - away;
      pen.fillStyle = 'rgba(5, 10, 20, 0.92)';
      pen.fillRect(VIEW.x, H / 2 - 66, VIEW.w, 148);
      pen.fillStyle = INK.action;
      pen.fillRect(VIEW.x, H / 2 - 66, VIEW.w, 4);
      pen.fillRect(VIEW.x, H / 2 + 78, VIEW.w, 4);
      say(pen, words.field, MID, H / 2 + 10, { size: 84, weight: 800, most: VIEW.w - 56 });
      pen.restore();
    }
    surround(pen, count, t);
  }

  const STAR_AT = [0.5, 0.74, 0.98] as const;
  /** Seconds into the close at which the game itself takes the picture. */
  const GAME_AT = 1.55;
  const place = (i: number) => ({ x: MID + (i - 1) * 138, y: VIEW.y + 640 - (i === 1 ? 22 : 0) });

  function victory(pen: Pen, still: CanvasImageSource, t: number): void {
    const hit = 1 - clamp((t - 0.17) / 0.2);
    const jolt = t < 0.17 ? 0 : hit * 9 * Math.sin(t * 95);
    pen.drawImage(still, jolt, jolt * 0.6, W, H);
    pen.fillStyle = `rgba(4, 8, 16, ${String(0.74 * eased(t, 0, 0.2))})`;
    pen.fillRect(0, 0, W, H);
    const big = stamped(t, 0), tall = 300 * big, wide = tall * crest.width / crest.height;
    pen.drawImage(crest, MID - wide / 2, VIEW.y + 280 - tall / 2, wide, tall);
    if (t > 0.12) {
      pen.save();
      pen.translate(MID, VIEW.y + 500);
      pen.scale(stamped(t, 0.12), stamped(t, 0.12));
      say(pen, words.victory, 0, 0, { size: 118, weight: 800, edge: 14 });
      pen.restore();
    }
    for (let i = 0; i < 3; i++) {
      const { x, y } = place(i), size = 124;
      pen.drawImage(none, x - size / 2, y - size / 2, size, size);
      if (i >= stars || t < STAR_AT[i]!) continue;
      const s = size * stamped(t, STAR_AT[i]!);
      pen.drawImage(star, x - s / 2, y - s / 2, s, s);
    }
    if (words.destroyed !== null && t > 0.3) say(pen, words.destroyed, MID, VIEW.y + 768, { size: 44, weight: 700, color: INK.action, edge: 10 });
  }

  function game(pen: Pen, t: number): void {
    // It comes up over the battle behind a hard lit edge.
    const up = VIEW.y + VIEW.h * (1 - eased(t, 0, 0.3));
    pen.save();
    pen.beginPath();
    pen.rect(0, up, W, H);
    pen.clip();
    const tall = H * (1.1 - 0.04 * clamp(t / 2.4)), wide = tall * world.width / world.height;
    pen.drawImage(world, (W - wide) / 2, H - tall + 40, wide, tall);
    // The flagship climbs in from below, its fire flickering, slowing as it nears its place.
    const rise = eased(t, 0.05, 1.1), size = 430, y = 1240 - 640 * rise - 16 * clamp((t - 1.1) / 1.4);
    pen.drawImage(flagship, MID - size / 2, y, size, size);
    pen.save();
    pen.globalCompositeOperation = 'lighter';
    pen.globalAlpha = 0.75 + 0.25 * Math.sin(t * 61) * Math.sin(t * 37);
    pen.drawImage(fire, MID - size / 2, y, size, size);
    pen.restore();
    const down = eased(t, 0.2, 0.55);
    pen.globalAlpha = down;
    pen.drawImage(name, MID - 235, VIEW.y + 74 - 30 * (1 - down), 470, 78);
    say(pen, words.turn, MID, VIEW.y + 232, { size: 82, weight: 800, color: INK.action });
    say(pen, words.free, MID, VIEW.y + 306, { size: 34, weight: 700, color: INK.white });
    pen.globalAlpha = 1;
    if (t > 0.7) {
      const k = stamped(t, 0.7), low = VIEW.y + VIEW.h - 190;
      pen.save();
      pen.translate(MID, low);
      pen.scale(k, k);
      plate(pen, -262, -50, 524, 100, INK.action, '#ffe0a8', 20);
      say(pen, ADDRESS, 0, 3, { size: 50, weight: 800, color: INK.onAction, most: 480 });
      pen.restore();
    }
    if (t > 0.95) {
      const low = VIEW.y + VIEW.h - 84;
      pen.fillStyle = 'rgba(4, 9, 18, 0.86)';
      pen.fillRect(VIEW.x, low - 34, VIEW.w, 68);
      pen.font = `700 31px ${FACE}`;
      const wideText = Math.min(VIEW.w - 110, pen.measureText(words.gift).width);
      pen.drawImage(gem, MID - wideText / 2 - 52, low - 22, 44, 44);
      say(pen, words.gift, MID + 24, low + 1, { size: 31, weight: 700, most: VIEW.w - 110 });
    }
    pen.restore();
    if (up > VIEW.y + 1) {
      pen.fillStyle = INK.self;
      pen.fillRect(VIEW.x, up - 5, VIEW.w, 5);
    }
  }

  /** The close, `t` seconds in, over the battle's last frame. */
  function close(pen: Pen, still: CanvasImageSource, count: FieldCount, t: number): void {
    victory(pen, still, Math.min(t, GAME_AT + 0.3));
    if (t >= GAME_AT) game(pen, t - GAME_AT);
    surround(pen, count, FILM.intro / fps + 60 + t);
  }

  /** The opening's and the close's sounds, on the frames they belong to (AU-01). `ends`: when the battle's last frame is over. */
  function sound(sounds: ClipSounds, ends: number): void {
    const cue = (at: number, make: () => void): void => { sounds.now = at; make(); };
    cue(FILM.intro / fps - 0.34, () => { sounds.sound('unseal', { gain: 0.8 }); });
    cue(ends, () => { sounds.bed(0); sounds.sound('fieldWon'); });
    for (let i = 0; i < Math.min(3, stars); i++) cue(ends + STAR_AT[i]! + 0.12, () => { sounds.sound('starWon', { rate: starRate(i + 1) }); });
    cue(ends + GAME_AT, () => { sounds.sound('rankup'); });
  }

  return { opening, surround, close, sound };
}
