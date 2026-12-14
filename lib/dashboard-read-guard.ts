// Server-process only. No persistent cache, no credentials or personal data in telemetry.
export type GuardedRead<T> = { data: T; readAt: string; stale: boolean };
type Entry<T> = { data: T; readAt: string; at: number };
export function createReadGuard<T>(options: { maxEntries: number; fallbackMs: number; now?: () => number; report?: (event: { outcome: string; duration_ms: number }) => void }) {
  const now = options.now ?? Date.now;
  const lastGood = new Map<string, Entry<T>>();
  const pending = new Map<string, Promise<GuardedRead<T>>>();
  const report = (outcome: string, started: number) => options.report?.({ outcome, duration_ms: now() - started });
  return async function read(key: string, loader: () => Promise<T>): Promise<GuardedRead<T>> {
    const started = now();
    const existing = pending.get(key);
    if (existing) { report("coalesced", started); return existing; }
    const task = (async () => {
      try {
        const data = await loader();
        const at = now(), readAt = new Date(at).toISOString();
        lastGood.delete(key);
        lastGood.set(key, { data, readAt, at });
        while (lastGood.size > options.maxEntries) lastGood.delete(lastGood.keys().next().value!);
        report("ok", started);
        return { data, readAt, stale: false };
      } catch (error) {
        const previous = lastGood.get(key);
        if (previous && now() - previous.at <= options.fallbackMs) {
          report("stale", started);
          return { data: previous.data, readAt: previous.readAt, stale: true };
        }
        report("error", started);
        throw error;
      }
    })();
    pending.set(key, task);
    try { return await task; } finally { if (pending.get(key) === task) pending.delete(key); }
  };
}
