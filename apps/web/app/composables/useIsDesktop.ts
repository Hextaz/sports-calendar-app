let desktop: Ref<boolean> | null = null;

/**
 * `true` from 768 px wide (computer layout), `false` below and during server rendering.
 * One media query listener for the whole app: every event of a month grid asks.
 */
export function useIsDesktop(): Readonly<Ref<boolean>> {
  if (!import.meta.client) return ref(false);
  if (!desktop) {
    const query = window.matchMedia('(min-width: 768px)');
    const value = ref(query.matches);
    query.addEventListener('change', (e) => (value.value = e.matches));
    desktop = value;
  }
  return desktop;
}
