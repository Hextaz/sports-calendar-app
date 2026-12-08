export type PlanningMode = 'week' | 'month' | 'list';

const MODE_KEY = 'sc:planning-view:v1';
const HIDDEN_KEY = 'sc:hidden-rules:v1';
const MODES: readonly PlanningMode[] = ['week', 'month', 'list'];

/**
 * localStorage may be unavailable (blocked storage, some private modes) or full: these preferences
 * then last for the visit only, the state in memory stays right.
 */
function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // not kept for the next visit (see readStorage)
  }
}

function readHidden(): Record<string, string[]> {
  try {
    const raw = readStorage(HIDDEN_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter((e): e is [string, string[]] => Array.isArray(e[1]) && e[1].every((v) => typeof v === 'string')),
    );
  } catch {
    // corrupted value: start again with every rule visible
    return {};
  }
}

/**
 * Week / Month / List view (#11), shared by the header, the bottom bar and the planning.
 * The chosen view and the rules unchecked in the legend stay on this device (localStorage):
 * unchecking a rule hides it in the app only, the calendar and its feeds are unchanged.
 */
export function usePlanningView() {
  /** `null` until `restore()` ran in the browser (the default depends on the screen width). */
  const mode = useState<PlanningMode | null>('planningMode', () => null);
  /** Any instant of the displayed week or month (ms). */
  const anchor = useState<number>('planningAnchor', () => Date.now());
  const hidden = useState<Record<string, string[]>>('planningHiddenRules', () => ({}));

  /** Read the stored view (browser only). Safe to call several times. */
  function restore() {
    if (mode.value !== null) return;
    const stored = readStorage(MODE_KEY);
    mode.value = MODES.find((m) => m === stored) ?? (window.matchMedia('(min-width: 768px)').matches ? 'week' : 'list');
    hidden.value = readHidden();
  }

  function setMode(m: PlanningMode) {
    mode.value = m;
    writeStorage(MODE_KEY, m);
  }

  /** Previous / next week or month. */
  function shift(step: -1 | 1) {
    const d = new Date(anchor.value);
    if (mode.value === 'month') d.setMonth(d.getMonth() + step, 1);
    else d.setDate(d.getDate() + 7 * step);
    anchor.value = d.getTime();
  }

  function goToday() {
    anchor.value = Date.now();
  }

  function showWeekOf(day: Date) {
    anchor.value = day.getTime();
    setMode('week');
  }

  function hiddenRules(slug: string): Set<string> {
    return new Set(hidden.value[slug] ?? []);
  }

  function toggleRule(slug: string, ruleId: string) {
    const set = hiddenRules(slug);
    if (set.has(ruleId)) set.delete(ruleId);
    else set.add(ruleId);
    const next = { ...hidden.value };
    if (set.size) next[slug] = [...set];
    else delete next[slug];
    hidden.value = next;
    writeStorage(HIDDEN_KEY, JSON.stringify(next));
  }

  return { mode, anchor, restore, setMode, shift, goToday, showWeekOf, hiddenRules, toggleRule };
}
