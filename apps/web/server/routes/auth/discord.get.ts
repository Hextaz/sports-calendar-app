import type { H3Event } from 'h3';
import { upsertUserFromIdentity } from '@sc/db';

export default defineOAuthDiscordEventHandler({
  config: { scope: ['identify'] },
  async onSuccess(requestEvent, { user }) {
    // nuxt-auth-utils 0.6 types the callback event as nuxt/server's RequestEvent while its own
    // setUserSession() expects an h3 v1 H3Event. On Nuxt 4 / Nitro 2 the runtime object is an H3Event.
    const event = requestEvent as unknown as H3Event;
    const avatarUrl = user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=96` : null;
    const account = await upsertUserFromIdentity(useDb(), {
      provider: 'discord',
      providerUserId: String(user.id),
      displayName: user.global_name || user.username,
      avatarUrl,
    });
    await setUserSession(event, { user: { ...account, provider: 'discord' } });
    return sendRedirect(event, '/?login=1');
  },
  onError(requestEvent, error) {
    const event = requestEvent as unknown as H3Event;
    console.error('discord oauth error', error);
    return sendRedirect(event, '/?login=error');
  },
});
