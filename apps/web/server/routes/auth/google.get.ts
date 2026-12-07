import type { H3Event } from 'h3';
import { upsertUserFromIdentity } from '@sc/db';

export default defineOAuthGoogleEventHandler({
  config: { scope: ['openid', 'profile'] },
  async onSuccess(requestEvent, { user }) {
    // nuxt-auth-utils 0.6 types the callback event as nuxt/server's RequestEvent while its own
    // setUserSession() expects an h3 v1 H3Event. On Nuxt 4 / Nitro 2 the runtime object is an H3Event.
    const event = requestEvent as unknown as H3Event;
    const account = await upsertUserFromIdentity(useDb(), {
      provider: 'google',
      providerUserId: String(user.sub),
      displayName: user.name || user.given_name || 'Utilisateur',
      avatarUrl: user.picture ?? null,
    });
    await setUserSession(event, { user: { ...account, provider: 'google' } });
    return sendRedirect(event, '/?login=1');
  },
  onError(requestEvent, error) {
    const event = requestEvent as unknown as H3Event;
    console.error('google oauth error', error);
    return sendRedirect(event, '/?login=error');
  },
});
