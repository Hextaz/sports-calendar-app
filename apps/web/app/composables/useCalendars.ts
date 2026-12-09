import { planMerge, ruleFeedFile, type CalendarViewConfig, type MergePlan } from '@sc/shared';

export interface LocalCalendar {
  slug: string;
  name: string;
  color: string | null;
  config: CalendarViewConfig;
  /** Present for calendars created anonymously on this device. */
  editToken?: string;
  owned?: boolean;
  /** Old calendar merged into the programme (#10): read-only, its feeds are still served. */
  legacy?: boolean;
}

interface ServerView {
  slug: string;
  name: string;
  color: string | null;
  config: CalendarViewConfig;
  legacy: boolean;
}

interface StoredState {
  programme: string | null;
  calendars: LocalCalendar[];
}

const STORAGE_KEY = 'sc:calendars:v2';
/**
 * Before #10: several calendars and the one displayed. Migrated into v2, and
 * still written alongside it: a rollback, an old tab or a cached PWA bundle reads
 * v1, and anonymous edit tokens exist nowhere else (AUD-WEB-02).
 */
const V1_CALENDARS_KEY = 'sc:calendars:v1';
const V1_ACTIVE_KEY = 'sc:active:v1';

export interface AddOutcome extends Pick<MergePlan, 'overflow' | 'alreadyPresent'> {
  added: number;
}

export interface MergeOutcome extends Pick<MergePlan, 'overflow' | 'alreadyPresent'> {
  merged: number;
}

function readStored(): StoredState {
  const v2 = localStorage.getItem(STORAGE_KEY);
  if (v2) return JSON.parse(v2) as StoredState;
  const v1 = localStorage.getItem(V1_CALENDARS_KEY);
  return { programme: localStorage.getItem(V1_ACTIVE_KEY), calendars: v1 ? (JSON.parse(v1) as LocalCalendar[]) : [] };
}

function writeStored(state: StoredState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  localStorage.setItem(V1_CALENDARS_KEY, JSON.stringify(state.calendars));
  if (state.programme) localStorage.setItem(V1_ACTIVE_KEY, state.programme);
}

/**
 * One programme per person (#10). It lives in localStorage (no account needed);
 * with an account, the server is the source of truth and the local list mirrors
 * it on every device. Calendars merged into the programme stay as read-only
 * legacy feeds (their .ics URLs keep working). Several non-legacy calendars
 * (older versions, or a second device after login) wait for the merge screen.
 */
export function useCalendars() {
  const calendars = useState<LocalCalendar[]>('calendars', () => []);
  /** Preferred programme: kept by the merge, so that the calendar on screen stays. */
  const programmeSlug = useState<string | null>('programmeSlug', () => null);
  const ready = useState('calendarsReady', () => false);
  /** Logged in: the local list was mirrored from the account in this session (the merge screen waits for it). */
  const accountSynced = useState('calendarsAccountSynced', () => false);
  const { loggedIn } = useUserSession();

  function persist() {
    if (!import.meta.client) return;
    writeStored({ programme: programmeSlug.value, calendars: calendars.value });
  }

  function load() {
    if (!import.meta.client || ready.value) return;
    try {
      const state = readStored();
      calendars.value = state.calendars;
      programmeSlug.value = state.programme;
    } catch {
      calendars.value = [];
      programmeSlug.value = null;
    }
    ready.value = true;
  }

  const current = computed(() => calendars.value.filter((c) => !c.legacy));
  /** The programme: the preferred calendar if still current, else the first current one. */
  const active = computed(() => current.value.find((c) => c.slug === programmeSlug.value) ?? current.value[0] ?? null);
  const legacyCalendars = computed(() => calendars.value.filter((c) => c.legacy));
  /** Calendars waiting to be merged into the programme (merge screen). */
  /**
   * Calendars waiting to be merged into the programme (merge screen). Logged in,
   * only once the list mirrors the account: a stale list could keep a calendar
   * already merged on another device (AUD-UPS-01).
   */
  const needsMerge = computed(() => current.value.length > 1 && (!loggedIn.value || accountSynced.value));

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
    programmeSlug.value = created.slug;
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
    persist();
  }

  /**
   * Add the rules of a calendar (someone else's shared one, or one of my legacy
   * feeds) to my programme, or start the programme with them. Rules already there
   * are skipped (WEB-08); rules beyond the 30-rule cap are reported (SEC-14).
   */
  async function addToProgramme(view: { slug: string; name: string; color: string | null; config: CalendarViewConfig }): Promise<AddOutcome> {
    const programme = active.value;
    if (!programme) {
      // a new programme: nobody is subscribed to its feed yet, so its titles are prefixed (#14, ICS-12)
      await save({ name: view.name, color: view.color, config: { ...view.config, prefixSummary: true } });
      return { added: view.config.rules.length, overflow: [], alreadyPresent: 0 };
    }
    const plan = planMerge(programme.config, [{ slug: view.slug, config: view.config }]);
    const added = plan.config.rules.length - programme.config.rules.length;
    // nothing new: leave the programme as it is
    if (added) await save({ slug: programme.slug, name: programme.name, color: programme.color, config: plan.config });
    return { added, overflow: plan.overflow, alreadyPresent: plan.alreadyPresent };
  }

  /**
   * Merge every current calendar into the programme, atomically on the server
   * (SEC-13: each one proved by its edit token or owned by the session).
   */
  async function merge(): Promise<MergeOutcome> {
    const programme = active.value;
    const others = current.value.filter((c) => c.slug !== programme?.slug);
    if (!programme || !others.length) return { merged: 0, overflow: [], alreadyPresent: 0 };
    const ref = (c: LocalCalendar) => (c.editToken ? { slug: c.slug, editToken: c.editToken } : { slug: c.slug });
    let res: { view: ServerView; legacy: string[]; skipped: Array<{ slug: string; reason: 'missing' | 'legacy' }> } & Pick<MergePlan, 'overflow' | 'alreadyPresent'>;
    try {
      res = await $fetch('/api/views/merge', { method: 'POST', body: { keep: ref(programme), others: others.map(ref) } });
    } catch (err: unknown) {
      // The list was stale: catch up with the server so that the merge screen does not come back
      // for nothing (AUD-WEB-01). Gone ⇒ dropped; already merged elsewhere ⇒ legacy.
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404) calendars.value = calendars.value.filter((c) => c.slug !== programme.slug);
      else if (status === 409) calendars.value = calendars.value.map((c) => (c.slug === programme.slug ? { ...c, legacy: true } : c));
      if (status === 404 || status === 409) persist();
      throw err;
    }
    const legacy = new Set([...res.legacy, ...res.skipped.filter((s) => s.reason === 'legacy').map((s) => s.slug)]);
    const missing = new Set(res.skipped.filter((s) => s.reason === 'missing').map((s) => s.slug));
    calendars.value = calendars.value
      .filter((c) => !missing.has(c.slug))
      .map((c) => (c.slug === programme.slug ? { ...c, ...res.view, editToken: c.editToken } : legacy.has(c.slug) ? { ...c, legacy: true } : c));
    programmeSlug.value = programme.slug;
    persist();
    return { merged: res.legacy.length, overflow: res.overflow, alreadyPresent: res.alreadyPresent };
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
    accountSynced.value = true;
    persist();
  }

  /**
   * After logout: keep calendars created on this device (edit token), drop the
   * account ones so they do not stay on a shared device (SEC-12).
   */
  function forgetAccountCalendars() {
    calendars.value = calendars.value.filter((c) => !c.owned);
    accountSynced.value = false;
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

  return {
    calendars,
    active,
    legacyCalendars,
    needsMerge,
    ready,
    load,
    save,
    remove,
    addToProgramme,
    merge,
    syncWithAccount,
    forgetAccountCalendars,
    urls,
    ruleUrls,
  };
}
