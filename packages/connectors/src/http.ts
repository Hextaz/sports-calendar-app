import type { ConnectorContext } from '@sc/shared';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly url: string,
    public readonly body: string,
  ) {
    super(`HTTP ${status} for ${redact(url)}: ${body.slice(0, 200)}`);
  }
}

function redact(url: string): string {
  return url.replace(/(token|key|api_key)=[^&]+/gi, '$1=***');
}

export interface HttpClientOptions {
  userAgent: string;
  timeoutMs?: number;
  retries?: number;
  /** Minimum delay between two requests to the same host (simple politeness / rate limit). */
  minIntervalMsByHost?: Record<string, number>;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * fetch wrapper used by every connector:
 *  - identifies itself with a User-Agent (required by Liquipedia / good manners)
 *  - per-host minimum interval (football-data free plan = 10 req/min)
 *  - retries 429/5xx/network errors with exponential backoff, honouring Retry-After
 *  - hard timeout
 */
export function createFetchJson(opts: HttpClientOptions): ConnectorContext['fetchJson'] {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? defaultSleep;
  const lastCall = new Map<string, number>();
  const queues = new Map<string, Promise<unknown>>();

  async function throttle(host: string): Promise<void> {
    const interval = opts.minIntervalMsByHost?.[host] ?? 0;
    if (!interval) return;
    const prev = queues.get(host) ?? Promise.resolve();
    const next = prev.then(async () => {
      const wait = (lastCall.get(host) ?? 0) + interval - Date.now();
      if (wait > 0) await sleep(wait);
      lastCall.set(host, Date.now());
    });
    queues.set(host, next.catch(() => {}));
    await next;
  }

  return async function fetchJson<T>(url: string, init?: { headers?: Record<string, string> }): Promise<T> {
    const host = new URL(url).host;
    const retries = opts.retries ?? 3;
    let attempt = 0;
    for (;;) {
      await throttle(host);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 20_000);
      try {
        const res = await fetchImpl(url, {
          headers: { 'User-Agent': opts.userAgent, Accept: 'application/json', 'Accept-Encoding': 'gzip', ...init?.headers },
          signal: controller.signal,
        });
        if (res.ok) return (await res.json()) as T;
        const body = await res.text().catch(() => '');
        const retryable = res.status === 429 || res.status >= 500;
        if (!retryable || attempt >= retries) throw new HttpError(res.status, url, body);
        const retryAfter = Number(res.headers.get('retry-after'));
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 120) * 1000 : 1000 * 2 ** attempt);
      } catch (err) {
        if (err instanceof HttpError) throw err;
        if (attempt >= retries) throw err instanceof Error ? err : new Error(String(err));
        await sleep(1000 * 2 ** attempt);
      } finally {
        clearTimeout(timer);
      }
      attempt++;
    }
  };
}

/** Build a ConnectorContext whose fetchJson serves local fixtures (tests). */
export function fixtureContext(routes: Record<string, unknown>, now: Date, env: Record<string, string> = {}): ConnectorContext {
  return {
    now,
    env,
    log: () => {},
    fetchJson: async <T>(url: string) => {
      const match = Object.keys(routes)
        .filter((k) => url.includes(k))
        .sort((a, b) => b.length - a.length)[0];
      if (!match) throw new HttpError(404, url, 'no fixture');
      const value = routes[match];
      if (value instanceof Error) throw value;
      return value as T;
    },
  };
}
