import "server-only";

// Límite de intentos en memoria: suficiente para un solo servidor. Si algún día hay varios, pasarlo a la base o a Redis.
type Bucket = { count: number; resetAt: number };
const g = globalThis as unknown as { __rateBuckets?: Map<string, Bucket> };
const buckets = (g.__rateBuckets ??= new Map());

/** true si todavía se permite; cuenta el intento. */
export function hit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  b.count++;
  return b.count <= max;
}

export function reset(key: string) {
  buckets.delete(key);
}
