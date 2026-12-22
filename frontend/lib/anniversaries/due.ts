import { inBatches } from "../notifications/fan-out.ts";
import type { AnniversaryMilestone } from "./milestones.ts";

/**
 * How many days a milestone stays due. The daily run may fail or stop
 * partway, and the next two runs then pick up who is left. The log row per
 * fan, artist and milestone keeps anyone from being celebrated twice.
 */
export const LOOKBACK_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;
const LOOKUPS_AT_ONCE = 20;

/** Follow dates for which `milestone` is due on `today`: from <= x < before. */
export function followWindow(
  milestone: AnniversaryMilestone,
  today: Date,
): { from: string; before: string } {
  const midnight = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );
  const exactDay = midnight - milestone.daysFromFollow * DAY_MS;
  return {
    from: new Date(exactDay - (LOOKBACK_DAYS - 1) * DAY_MS).toISOString(),
    before: new Date(exactDay + DAY_MS).toISOString(),
  };
}

export interface FanActivityRow {
  id: string;
  last_active_date: string | null;
}

/**
 * The fans who have used the app: active on some day, or signed in at least
 * once. Imported fans who never signed in are left out, so they do not
 * collect points or notices they have not seen. A fan whose lookup fails is
 * left out of `used` and counted in `failures`; the next run tries again.
 */
export async function fansWhoUsedTheApp(
  fans: readonly FanActivityRow[],
  lastSignInAt: (fanId: string) => Promise<string | null | undefined>,
): Promise<{ used: Set<string>; failures: unknown[] }> {
  const active = fans.filter((f) => f.last_active_date).map((f) => f.id);
  const unknown = fans.filter((f) => !f.last_active_date).map((f) => f.id);
  const signedIn: string[] = [];
  const failures = await inBatches(unknown, LOOKUPS_AT_ONCE, async (id) => {
    if (await lastSignInAt(id)) signedIn.push(id);
  });
  return { used: new Set([...active, ...signedIn]), failures };
}
