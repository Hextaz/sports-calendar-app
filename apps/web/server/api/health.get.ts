import { lastSyncs } from '@sc/db';

export default defineEventHandler(async () => {
  const logs = await lastSyncs(useDb(), 30);
  const latest = new Map<string, (typeof logs)[number]>();
  for (const l of logs) if (!latest.has(l.source)) latest.set(l.source, l);
  return {
    ok: true,
    sources: [...latest.values()].map((l) => ({ source: l.source, ok: l.ok, window: l.window, ranAt: l.ranAt, error: l.error })),
  };
});
