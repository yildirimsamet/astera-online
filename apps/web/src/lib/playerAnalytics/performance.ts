/** The bucket 95% of what was counted falls in. */
const p95Bucket = (buckets: Uint32Array, count: number): number => {
  const threshold = Math.ceil(count * 0.95);
  let sum = 0;
  return buckets.findIndex(n => (sum += n) >= threshold);
};
/**
 * How each drawn frame's time compares with the time its scene asked for, in per cent, kept in tens: 100 is on time,
 * 200 took twice as long. The rate travels with the frame, so a galaxy resting at 24 is on time too.
 */
export class PaceObservations {
  private buckets = new Uint32Array(151);
  private previous = -1;
  private count = 0;
  frame(at: number, wantedFps: number, active: boolean): void {
    const took = this.previous < 0 ? 0 : at - this.previous;
    this.previous = active ? at : -1;
    if (!active || took <= 0 || took > 250 || this.count >= 1_000_000) return;
    const index = Math.min(150, Math.round(took * wantedFps / 100));
    this.buckets[index] = (this.buckets[index] ?? 0) + 1; this.count++;
  }
  take(): { count: number; value: number } | null {
    if (!this.count) return null;
    const row = { count: this.count, value: p95Bucket(this.buckets, this.count) * 10 };
    this.buckets.fill(0); this.count = 0;
    return row;
  }
}
/** The one thing told about the hardware: which of four classes, from the memory step the browser gives (GB). Never a name. */
export function phoneClass(memoryGb: unknown): 'low' | 'mid' | 'high' | 'unknown' {
  if (typeof memoryGb !== 'number' || !(memoryGb > 0)) return 'unknown';
  return memoryGb <= 3 ? 'low' : memoryGb <= 6 ? 'mid' : 'high';
}
/** 32 fixed buckets (8 ms each); no frame trace, hardware string or per-frame event leaves the device. */
export class FrameObservations {
  private buckets = new Uint32Array(32);
  private previous: number | null = null;
  private count = 0;
  get size(): number { return this.buckets.length; }
  frame(at: number, active: boolean): void {
    if (!active) { this.previous = null; return; }
    const delta = this.previous === null ? 0 : at - this.previous;
    this.previous = at;
    if (delta <= 0 || delta > 250 || this.count >= 1_000_000) return;
    const index = Math.max(0, Math.min(31, Math.ceil(delta / 8) - 1));
    this.buckets[index] = (this.buckets[index] ?? 0) + 1; this.count++;
  }
  take(): { count: number; value: number } | null {
    if (!this.count) return null;
    const count = this.count, threshold = Math.ceil(count * 0.95);
    let sum = 0, value = 256;
    for (let i = 0; i < this.buckets.length; i++) {
      sum += this.buckets[i] ?? 0;
      if (sum >= threshold) { value = (i + 1) * 8; break; }
    }
    this.buckets.fill(0); this.count = 0;
    return { count, value };
  }
}
