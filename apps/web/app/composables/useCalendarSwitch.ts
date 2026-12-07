/** Calendar picker (left column on desktop, page header on mobile): items + v-model. */
export function useCalendarSwitch() {
  const { calendars, active, select } = useCalendars();
  const items = computed(() => calendars.value.map((c) => ({ label: c.name, value: c.slug })));
  const selected = computed({
    get: () => active.value?.slug,
    set: (v) => v && select(String(v)),
  });
  return { items, selected };
}
