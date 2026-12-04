import { isSupabaseActive } from '../data/store.js';

interface CacheEntry<T> {
  value: T;
  updatedAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();
const generations = new Map<string, number>();

const DEFAULT_TIMEOUT_MS = 8000;

export const CACHE_TTL = {
  /** Mostly-static reference tables (departements, sections, groupes, modules, salles, users) */
  REFERENCE_MS: 60_000,
  REFERENCE_STALE_MS: 300_000,
  /** Operational tables invalidated immediately on any backend mutation */
  DYNAMIC_MS: 15_000,
  DYNAMIC_STALE_MS: 60_000,
  /** Fast-changing tables (notifications, audit logs) */
  VOLATILE_MS: 5_000,
  VOLATILE_STALE_MS: 20_000,
} as const;

function getGeneration(key: string): number {
  return generations.get(key) ?? 0;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  if (timeoutMs <= 0) return promise;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Cache fetch timeout (${timeoutMs}ms) for ${label}`));
    }, timeoutMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/**
 * Single-flight TTL + stale-while-revalidate cache for Supabase reads.
 * Automatically bypassed in ITTAR_TEST_MODE or memory-only mode.
 */
export async function cachedQuery<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  options: { staleMaxMs?: number; timeoutMs?: number } = {}
): Promise<T> {
  if (process.env.ITTAR_TEST_MODE === '1' || !isSupabaseActive()) {
    return fetcher();
  }

  const now = Date.now();
  const staleMaxMs = options.staleMaxMs ?? ttlMs * 3;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const entry = cache.get(key) as CacheEntry<T> | undefined;

  if (entry) {
    const age = now - entry.updatedAt;
    if (age < ttlMs) {
      return entry.value;
    }
    if (age < staleMaxMs) {
      if (!inFlight.has(key)) {
        void runFetch(key, fetcher, timeoutMs).catch(() => {
          // Keep stale value on background refresh error
        });
      }
      return entry.value;
    }
  }

  const existingFlight = inFlight.get(key) as Promise<T> | undefined;
  if (existingFlight) {
    return existingFlight;
  }

  try {
    return await runFetch(key, fetcher, timeoutMs);
  } catch (err) {
    if (entry) {
      return entry.value;
    }
    throw err;
  }
}

async function runFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  timeoutMs: number
): Promise<T> {
  const startGen = getGeneration(key);
  const flight = withTimeout(fetcher(), timeoutMs, key)
    .then((result) => {
      if (getGeneration(key) === startGen) {
        cache.set(key, { value: result, updatedAt: Date.now() });
      }
      return result;
    })
    .finally(() => {
      if (inFlight.get(key) === flight) {
        inFlight.delete(key);
      }
    });

  inFlight.set(key, flight);
  return flight;
}

/**
 * Invalidates any cached keys matching or prefixed by the given keys,
 * and bumps their generation counter so in-flight reads won't re-seed stale data.
 */
export function invalidateCache(...prefixes: string[]): void {
  if (prefixes.length === 0) return;

  for (const prefix of prefixes) {
    generations.set(prefix, getGeneration(prefix) + 1);
    cache.delete(prefix);
    inFlight.delete(prefix);

    for (const existingKey of Array.from(cache.keys())) {
      if (existingKey === prefix || existingKey.startsWith(`${prefix}:`)) {
        generations.set(existingKey, getGeneration(existingKey) + 1);
        cache.delete(existingKey);
        inFlight.delete(existingKey);
      }
    }
    for (const flightKey of Array.from(inFlight.keys())) {
      if (flightKey === prefix || flightKey.startsWith(`${prefix}:`)) {
        generations.set(flightKey, getGeneration(flightKey) + 1);
        inFlight.delete(flightKey);
      }
    }
  }
}

export function clearAllCache(): void {
  for (const key of cache.keys()) {
    generations.set(key, getGeneration(key) + 1);
  }
  cache.clear();
  inFlight.clear();
}
