/** Login / account menu, shared by the header and the mobile bottom bar. */
export function useAccount() {
  const { loggedIn, user, clear } = useUserSession();
  const config = useRuntimeConfig();

  const providers = computed(() =>
    String(config.public.authProviders || '')
      .split(',')
      .map((p) => p.trim())
      .filter((p): p is 'discord' | 'google' => p === 'discord' || p === 'google'),
  );

  const loginItems = computed(() =>
    providers.value.map((p) => ({
      label: p === 'discord' ? 'Continuer avec Discord' : 'Continuer avec Google',
      icon: p === 'discord' ? 'i-simple-icons-discord' : 'i-simple-icons-google',
      onSelect: () => navigateTo(`/auth/${p}`, { external: true }),
    })),
  );

  async function logout() {
    await clear();
    // keep calendars that were created on this device, drop the mirrored account ones
    const { calendars, activeSlug } = useCalendars();
    calendars.value = calendars.value.filter((c) => !c.owned);
    activeSlug.value = calendars.value[0]?.slug ?? null;
    localStorage.setItem('sc:calendars:v1', JSON.stringify(calendars.value));
  }

  const userItems = computed(() => [
    [{ label: user.value?.displayName ?? '', type: 'label' as const }],
    [{ label: 'Se déconnecter', icon: 'i-lucide-log-out', onSelect: logout }],
  ]);

  return { loggedIn, user, providers, loginItems, userItems };
}
