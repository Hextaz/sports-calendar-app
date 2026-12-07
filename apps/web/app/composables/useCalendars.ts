import { ruleFeedFile, type CalendarViewConfig } from '@sc/shared';

export interface LocalCalendar {
  slug: string;
  name: string;
  color: string | null;
  config: CalendarViewConfig;
  /** Present for calendars created anonymously on this device. */
  editToken?: string;
  owned?: boolean;
}

interface ServerView {
  slug: string;
  name: string;
  color: string | null;
  config: CalendarViewConfig;
}

const STORAGE_KEY = 'sc:calendars:v1';
const ACTIVE_KEY = 'sc:active:v1';

/**
 * Calendars live in localStorage (no account needed). With an account, the
 * server becomes the source of truth and the local list mirrors it, so the
 * same calendars show up on every device.
 */
export function useCalendars() {
  const calendars = useState<LocalCalendar[]>('calendars', () => []);
  const activeSlug = useState<string | null>('activeCalendar', () => null);
  const ready = useState('calendarsReady', () => false);
  const { loggedIn } = useUserSession();

  function persist() {
    if (!import.meta.client) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(calendars.value));
    if (activeSlug.value) localStorage.setItem(ACTIVE_KEY, activeSlug.value);
  }

  function load() {
    if (!import.meta.client || ready.value) return;
    try {
      calendars.value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    } catch {
      calendars.value = [];
    }
    const saved = localStorage.getItem(ACTIVE_KEY);
    activeSlug.value = calendars.value.some((c) => c.slug === saved) ? saved : (calendars.value[0]?.slug ?? null);
    ready.value = true;
  }

  const active = computed(() => calendars.value.find((c) => c.slug === activeSlug.value) ?? calendars.value[0] ?? null);

  function headers(cal?: LocalCalendar): Record<string, string> {
    return cal?.editToken ? { 'x-edit-token': cal.editToken } : {};
  }

  async function save(input: { slug?: string; name: string; color: string | null; config: CalendarViewConfig }): Promise<LocalCalendar> {
    if (input.slug) {
      const existing = calendars.value.find((c) => c.slug === input.slug);
      const view = await $fetch<ServerView>(`/api/views/${input.slug}`, {
        method: 'PUT',
        body: { name: input.name, color: input.color, config: input.config },
        headers: headers(existing),
      });
      const updated: LocalCalendar = { ...existing, ...view, editToken: existing?.editToken };
      calendars.value = calendars.value.map((c) => (c.slug === view.slug ? updated : c));
      persist();
      return updated;
    }
    const res = await $fetch<{ view: ServerView; editToken: string }>('/api/views', {
      method: 'POST',
      body: { name: input.name, color: input.color, config: input.config },
    });
    // a logged-in user's calendar belongs to the account: no edit token on the device
    const created: LocalCalendar = loggedIn.value ? { ...res.view, owned: true } : { ...res.view, editToken: res.editToken, owned: false };
    calendars.value = [...calendars.value, created];
    activeSlug.value = created.slug;
    persist();
    return created;
  }

  async function remove(slug: string) {
    const cal = calendars.value.find((c) => c.slug === slug);
    await $fetch(`/api/views/${slug}`, { method: 'DELETE', headers: headers(cal) }).catch((err) => {
      // already gone on the server: still remove locally
      if (err?.statusCode !== 404) throw err;
    });
    calendars.value = calendars.value.filter((c) => c.slug !== slug);
    if (activeSlug.value === slug) activeSlug.value = calendars.value[0]?.slug ?? null;
    persist();
  }

  /** Keep a copy of someone else's shared calendar in my list (new slug, I own it). */
  async function duplicate(view: { name: string; color: string | null; config: CalendarViewConfig }) {
    return save({ name: view.name, color: view.color, config: view.config });
  }

  function select(slug: string) {
    activeSlug.value = slug;
    persist();
  }

  /** After login: attach this device's anonymous calendars, then mirror the account. */
  async function syncWithAccount() {
    if (!loggedIn.value) return;
    const claimable = calendars.value.filter((c) => c.editToken).map((c) => ({ slug: c.slug, editToken: c.editToken! }));
    if (claimable.length) {
      await $fetch('/api/me/claim', { method: 'POST', body: { items: claimable } }).catch((err) => {
        // not fatal: unclaimed calendars stay local with their edit token, retried next login
        console.warn('claiming local calendars failed', err);
      });
    }
    const views = await $fetch<ServerView[]>('/api/me/views');
    const tokens = new Map(calendars.value.map((c) => [c.slug, c.editToken]));
    const owned = views.map<LocalCalendar>((v) => ({ ...v, editToken: tokens.get(v.slug), owned: true }));
    // Keep every local calendar the account did not take over (failed or refused claim):
    // dropping one with an edit token would lose it for good. Account calendars missing
    // from the list were deleted elsewhere and go away.
    const others = calendars.value.filter((c) => !views.some((v) => v.slug === c.slug) && !c.owned);
    calendars.value = [...owned, ...others];
    if (!calendars.value.some((c) => c.slug === activeSlug.value)) activeSlug.value = calendars.value[0]?.slug ?? null;
    persist();
  }

  /**
   * After logout: keep calendars created on this device (edit token), drop the
   * account ones so they do not stay on a shared device (SEC-12).
   */
  function forgetAccountCalendars() {
    calendars.value = calendars.value.filter((c) => !c.owned);
    if (!calendars.value.some((c) => c.slug === activeSlug.value)) activeSlug.value = calendars.value[0]?.slug ?? null;
    persist();
  }

  /** Subscription links of a feed: combined (`/ics/<slug>.ics`) or one rule (`/ics/<slug>/<rule>.ics`, #9). */
  function feedLinks(path: string, name: string) {
    const base = useRuntimeConfig().public.appUrl.replace(/\/$/, '');
    const ics = `${base}${path}`;
    const webcal = ics.replace(/^https?:/, 'webcal:');
    return {
      ics,
      webcal,
      google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
      outlook: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(ics)}&name=${encodeURIComponent(name)}`,
    };
  }

  function urls(slug: string, name: string) {
    const base = useRuntimeConfig().public.appUrl.replace(/\/$/, '');
    return { ...feedLinks(`/ics/${slug}.ics`, name), share: `${base}/v/${slug}` };
  }

  /** The rule id is URL-encoded (any character is allowed in a stored rule id, ICS-09). */
  function ruleUrls(slug: string, ruleId: string, name: string) {
    return feedLinks(`/ics/${slug}/${ruleFeedFile(ruleId)}`, name);
  }

  return { calendars, active, activeSlug, ready, load, save, remove, duplicate, select, syncWithAccount, forgetAccountCalendars, urls, ruleUrls };
}
