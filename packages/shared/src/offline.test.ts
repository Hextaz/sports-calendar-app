import { describe, expect, it } from 'vitest';
import { OFFLINE_HEADER, dataTimeFromHeaders, markServedFromCache, offlineDataRoute, offlineLabel, offlinePageRoute } from './offline.ts';

const origin = 'https://sports.example';
const nav = (path: string, sameOrigin = true) => ({ url: new URL(path, origin), request: { mode: 'navigate' }, sameOrigin });
const get = (path: string, sameOrigin = true) => ({ url: new URL(path, origin), request: { mode: 'cors' }, sameOrigin });

/**
 * Workbox copies these functions into the service worker as text (serialize-javascript): they must
 * work without their module, so the tests run the rebuilt copies too.
 */
function rebuilt<T>(fn: T): T {
  return new Function(`return (${String(fn)})`)() as T;
}

describe('PRE-19: what the service worker keeps for offline use (#35)', () => {
  const dataRoutes = [offlineDataRoute, rebuilt(offlineDataRoute)];
  const pageRoutes = [offlinePageRoute, rebuilt(offlinePageRoute)];

  it('PRE-19: keeps the planning data and the catalogue', () => {
    for (const route of dataRoutes) {
      expect(route(get('/api/events?c=abc&from=2026-12-17T00:00:00.000Z&to=2026-12-18T00:00:00.000Z'))).toBe(true);
      expect(route(get('/api/catalog/disciplines'))).toBe(true);
    }
  });

  it('PRE-19: never keeps the account, the views, the session, the OAuth routes or the feeds', () => {
    for (const route of dataRoutes) {
      for (const path of ['/api/me/views', '/api/me/claim', '/api/views/abc', '/api/views', '/api/_auth/session', '/auth/discord', '/ics/abc.ics', '/api/health', '/api/eventsx', '/api/events/extra']) {
        expect(route(get(path)), path).toBe(false);
      }
      expect(route(get('/api/events?c=abc', false))).toBe(false);
    }
  });

  it('PRE-19: keeps the programme page and the shared pages, nothing else', () => {
    for (const route of pageRoutes) {
      expect(route(nav('/'))).toBe(true);
      expect(route(nav('/?login=1'))).toBe(true);
      expect(route(nav('/v/k3j9x'))).toBe(true);
      for (const path of ['/auth/google', '/api/events', '/ics/abc.ics', '/v/k3j9x/extra', '/v/']) expect(route(nav(path)), path).toBe(false);
      expect(route(get('/'))).toBe(false); // not a navigation
      expect(route(nav('/', false))).toBe(false);
    }
  });

  it('PRE-19: a response served from the cache is marked, its body and headers kept', async () => {
    for (const plugin of [markServedFromCache, { cachedResponseWillBeUsed: rebuilt(markServedFromCache.cachedResponseWillBeUsed) }]) {
      const cachedResponse = new Response('[]', { headers: { date: 'Thu, 17 Dec 2026 13:32:00 GMT', 'content-type': 'application/json' } });
      const marked = await plugin.cachedResponseWillBeUsed({ cachedResponse });
      expect(marked?.headers.get(OFFLINE_HEADER)).toBe('1');
      expect(marked?.headers.get('date')).toBe('Thu, 17 Dec 2026 13:32:00 GMT');
      expect(await marked?.text()).toBe('[]');
      expect(await plugin.cachedResponseWillBeUsed({})).toBeUndefined();
    }
  });
});

describe('PRE-19: « Hors ligne — dernières données du … » (#35)', () => {
  it('PRE-19: the data time is the server Date minus the CDN Age, not the device clock', () => {
    expect(dataTimeFromHeaders('Thu, 17 Dec 2026 13:32:00 GMT', null)).toBe(Date.parse('2026-12-17T13:32:00Z'));
    expect(dataTimeFromHeaders('Thu, 17 Dec 2026 13:32:00 GMT', '45')).toBe(Date.parse('2026-12-17T13:31:15Z'));
  });

  it('PRE-19: a missing or invalid header gives no date, never an invented one', () => {
    expect(dataTimeFromHeaders(null, null)).toBeNull();
    expect(dataTimeFromHeaders('pas une date', '10')).toBeNull();
    expect(dataTimeFromHeaders('Thu, 17 Dec 2026 13:32:00 GMT', 'abc')).toBe(Date.parse('2026-12-17T13:32:00Z'));
  });

  it('PRE-19: local date and time, the year only when it is not the current one', () => {
    const now = Date.parse('2026-12-17T15:00:00Z');
    expect(offlineLabel(Date.parse('2026-12-17T13:32:00Z'), now, 'Europe/Paris')).toBe('Hors ligne — dernières données du 17 déc. à 14:32');
    expect(offlineLabel(Date.parse('2025-12-30T08:05:00Z'), now, 'Europe/Paris')).toBe('Hors ligne — dernières données du 30 déc. 2025 à 09:05');
  });

  it('PRE-19: no known time ⇒ « dernières données enregistrées »', () => {
    expect(offlineLabel(null, Date.now())).toBe('Hors ligne — dernières données enregistrées');
  });
});
