export interface WorkerConfig {
  databaseUrl: string;
  /** Minutes between two hot syncs of a connector that has something live/soon. */
  hotIntervalMin: number;
  /** Hours between two full (cold) syncs of a connector. */
  coldIntervalHours: number;
  /** Disciplines with an event within this many hours are "hot". */
  hotHorizonHours: number;
  /** Consecutive failures before a Discord alert. */
  alertAfterFailures: number;
  discordWebhookUrl: string | undefined;
  userAgent: string;
  env: Record<string, string | undefined>;
}

function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): WorkerConfig {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');
  return {
    databaseUrl,
    hotIntervalMin: num(env.SYNC_HOT_INTERVAL_MIN, 20),
    coldIntervalHours: num(env.SYNC_COLD_INTERVAL_HOURS, 12),
    hotHorizonHours: num(env.SYNC_HOT_HORIZON_HOURS, 48),
    alertAfterFailures: num(env.SYNC_ALERT_AFTER_FAILURES, 3),
    discordWebhookUrl: env.DISCORD_ALERT_WEBHOOK_URL || undefined,
    // Keep it plain: ESPN's CDN (Akamai) answers 403 to User-Agents containing a URL (verified 2026-12-07).
    userAgent: env.SYNC_USER_AGENT || 'sports-calendar/0.1',
    env,
  };
}
