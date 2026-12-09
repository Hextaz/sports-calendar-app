/**
 * Request helpers of the web client, kept here so that they are tested (apps/web has no test run).
 */

/**
 * One request per key at a time: a caller arriving while `load(key)` runs gets the same promise
 * (same answer, same failure), never a made-up empty result. Settled results are not kept:
 * the caller caches them.
 */
export function shareInFlight<K, V>(load: (key: K) => Promise<V>): (key: K) => Promise<V> {
  const pending = new Map<K, Promise<V>>();
  return (key) => {
    const known = pending.get(key);
    if (known) return known;
    const promise = load(key).finally(() => pending.delete(key));
    pending.set(key, promise);
    return promise;
  };
}

/**
 * Keeps only the answer to the latest request: each `begin()` returns a check that stays true
 * until the next `begin()` (a slow answer to an older query is dropped).
 */
export function latestGuard(): () => () => boolean {
  let latest = 0;
  return () => {
    const id = ++latest;
    return () => id === latest;
  };
}
