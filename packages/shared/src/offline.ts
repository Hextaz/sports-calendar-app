/**
 * Offline planning (#35, PRE-19). The service worker keeps the last answers of `/api/events` and the
 * catalogue, and the programme and shared pages, and serves them when the network is down or too slow.
 *
 * `offlineDataRoute`, `offlinePageRoute` and `markServedFromCache` are copied into the service worker
 * as text by Workbox (serialize-javascript): they must not use anything from their module, imports and
 * constants included (`OFFLINE_HEADER` is written out in `markServedFromCache`).
 */

/** Header added by the service worker to a response it served from its cache. */
export const OFFLINE_HEADER = 'x-sc-offline';

interface RouteMatch {
  url: URL;
  request: { mode: string };
  sameOrigin: boolean;
}

/**
 * Public, read-only data only: the events (whose `?c=` is the view's filters, nothing personal) and
 * the catalogue. Never `/api/me`, `/api/views`, `/api/_auth` (account, edit tokens), `/auth/` or `/ics/`.
 */
export function offlineDataRoute({ url, sameOrigin }: Pick<RouteMatch, 'url' | 'sameOrigin'>): boolean {
  return sameOrigin && (url.pathname === '/api/events' || url.pathname.startsWith('/api/catalog/'));
}

/**
 * The programme (`/`) and shared calendars (`/v/<slug>`), opened as a page. Their HTML holds no account
 * data: the session is loaded by the browser (`auth.loadStrategy: 'client-only'` in nuxt.config.ts).
 */
export function offlinePageRoute({ url, request, sameOrigin }: RouteMatch): boolean {
  return sameOrigin && request.mode === 'navigate' && (url.pathname === '/' || /^\/v\/[^/]+$/.test(url.pathname));
}

/** Workbox plugin: marks a response read from the cache, so the planning can say it is offline. */
export const markServedFromCache = {
  cachedResponseWillBeUsed: async ({ cachedResponse }: { cachedResponse?: Response }): Promise<Response | undefined> => {
    if (!cachedResponse) return undefined;
    const headers = new Headers(cachedResponse.headers);
    headers.set('x-sc-offline', '1');
    return new Response(cachedResponse.body, { status: cachedResponse.status, statusText: cachedResponse.statusText, headers });
  },
};

/**
 * When the server produced the data: its `Date` header minus the CDN's `Age`. The server's clock, not
 * the device's: a wrong device clock does not change it. No valid `Date` ⇒ null, never a guess.
 */
export function dataTimeFromHeaders(date: string | null, age: string | null): number | null {
  const at = date === null ? Number.NaN : Date.parse(date);
  if (Number.isNaN(at)) return null;
  const seconds = age === null ? 0 : Number(age);
  return Number.isFinite(seconds) && seconds > 0 ? at - seconds * 1000 : at;
}

/** « Hors ligne — dernières données du 17 déc. à 14:32 » (the year only when it is not the current one). */
export function offlineLabel(dataAt: number | null, now: number, timeZone?: string): string {
  if (dataAt === null) return 'Hors ligne — dernières données enregistrées';
  const at = new Date(dataAt);
  const year = (t: Date) => t.toLocaleDateString('fr-FR', { year: 'numeric', timeZone });
  const date = at.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    ...(year(at) === year(new Date(now)) ? {} : { year: 'numeric' }),
    timeZone,
  });
  const time = at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone });
  return `Hors ligne — dernières données du ${date} à ${time}`;
}
