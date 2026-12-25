import { CLIP, FILM, type ClipPlan, type FieldCount } from './clip.js';
import { mixClip, type ClipSounds } from './clipSound.js';
import { filmTitles, type FilmCard } from './filmTitles.js';

const VIDEO_BPS = 5_000_000;
const AUDIO_BPS = 128_000;
/** Frames drawn between two breaths, so the page still answers and shows how far it is. */
const BREATH = 6;

/**
 * FILMS A CLIP (owner 2026-12-25): asks the scene for one frame after another, as fast as the phone can draw them, and
 * writes each with its own time into an MP4 (H.264 and AAC, as X takes them). A slow phone takes longer over the same
 * film; it never drops a frame of it.
 */
export async function filmClip({ draw, count, card, plan, sounds, stop, onProgress, onFrame }: {
  /** Moves the scene to `seconds` on its own clock and gives back the canvas it was drawn on. */
  draw: (seconds: number) => HTMLCanvasElement;
  /** Both fleets as they stood in the frame just drawn. */
  count: () => FieldCount;
  card: FilmCard;
  plan: ClipPlan;
  sounds: ClipSounds;
  /** Nobody waits for the film any more. */
  stop?: AbortSignal;
  onProgress?: (share: number) => void;
  /** The film as it is being made, for whoever waits for it. */
  onFrame?: (film: HTMLCanvasElement) => void;
}): Promise<Blob> {
  const { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, getFirstEncodableAudioCodec } = await import('mediabunny');
  const { canvas: film, pen } = canvas();
  /** The battle's first frame, then its last: what the opening and the close stand on. */
  const still = canvas();
  const titles = await filmTitles(card);
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const video = new CanvasSource(film, { codec: 'avc', bitrate: VIDEO_BPS, keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: CLIP.fps });
  // Every Android writes AAC; Chrome on Linux, where the lab runs, only Opus.
  const codec = await getFirstEncodableAudioCodec(['aac', 'opus']);
  const audio = codec && new AudioBufferSource({ codec, bitrate: AUDIO_BPS });
  if (audio) output.addAudioTrack(audio);
  await output.start();
  const all = FILM.intro + plan.frames + FILM.outro;
  let made = 0;
  const breathe = async (): Promise<void> => {
    stop?.throwIfAborted();
    onProgress?.(made / all);
    onFrame?.(film);
    await new Promise((next) => { requestAnimationFrame(next); });
  };
  const add = async (): Promise<void> => {
    await video.add(made / CLIP.fps, 1 / CLIP.fps);
    made += 1;
    if (made % BREATH === 0) await breathe();
  };
  try {
    for (let i = -CLIP.settle; i < plan.frames; i++) {
      // The battle is heard from where it stands in the film; while the scene settles, not at all.
      sounds.now = i < 0 ? -1 : (FILM.intro + i) / CLIP.fps;
      const scene = draw((i + CLIP.settle + 1) / CLIP.fps);
      if (i < 0) {
        if (i % BREATH === 0) await breathe();
        continue;
      }
      const now = count();
      // Copied in the same task it was drawn in: the scene keeps no picture after it.
      if (i === 0 || i === plan.frames - 1) still.pen.drawImage(scene, 0, 0, film.width, film.height);
      if (i === 0) {
        for (let f = 0; f < FILM.intro; f++) {
          titles.opening(pen, still.canvas, now, f / CLIP.fps);
          await add();
        }
        pen.drawImage(still.canvas, 0, 0);
      } else pen.drawImage(scene, 0, 0, film.width, film.height);
      titles.surround(pen, now, (FILM.intro + i) / CLIP.fps);
      await add();
    }
    const last = count();
    for (let f = 0; f < FILM.outro; f++) {
      titles.close(pen, still.canvas, last, f / CLIP.fps);
      await add();
    }
    titles.sound(sounds, (FILM.intro + plan.frames) / CLIP.fps);
    video.close();
    if (audio) await audio.add(await mixClip(sounds, all / CLIP.fps));
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => undefined);
    throw error;
  }
  if (!target.buffer) throw new Error('The clip came out empty');
  onProgress?.(1);
  return new Blob([target.buffer], { type: 'video/mp4' });
}

function canvas(): { canvas: HTMLCanvasElement; pen: CanvasRenderingContext2D } {
  const made = document.createElement('canvas');
  made.width = CLIP.width;
  made.height = CLIP.height;
  const pen = made.getContext('2d', { alpha: false });
  if (!pen) throw new Error('No 2D canvas to film on');
  return { canvas: made, pen };
}
