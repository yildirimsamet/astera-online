/**
 * Coalesces wakeups, with durable rows as the backlog. No request closures or payloads are retained.
 * `minGapMs` spaces out runs: the 30-day recovery scan takes 1.5–3.5 s on prod (2026-12-02), and waking
 * it on every POST kept Postgres busy.
 */
export class AnalyticsRecorder {
  private flight: Promise<void> | null = null;
  private stopped = false;
  private lastStart = -Infinity;
  private readonly timer: ReturnType<typeof setInterval>;
  constructor(private recover: () => Promise<void>, private failed: (error: unknown) => void, private minGapMs = 0) {
    this.timer = setInterval(() => { this.wake(); }, 60_000); this.timer.unref();
  }
  get pending(): number { return this.flight ? 1 : 0; }
  wake(): void {
    if (this.stopped || this.flight || Date.now() - this.lastStart < this.minGapMs) return;
    this.lastStart = Date.now();
    this.flight = Promise.resolve().then(this.recover).catch(this.failed).finally(() => { this.flight = null; });
  }
  async close(): Promise<void> { this.stopped = true; clearInterval(this.timer); await closeAnalyticsWork(this.flight, this.failed); }
}

/** Optional observation work cannot hold application shutdown indefinitely. */
export async function closeAnalyticsWork(flight: Promise<void> | null, failed: (error: unknown) => void): Promise<void> {
  if (!flight) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const finished = await Promise.race([flight.then(() => true), new Promise<boolean>(resolve => {
      timer = setTimeout(() => { resolve(false); }, 5000);
    })]);
    if (!finished) failed(new Error('Optional analytics work did not finish before shutdown deadline'));
  } finally { clearTimeout(timer); }
}
