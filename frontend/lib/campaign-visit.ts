import { windowSeconds } from "./fan-growth.ts";
import type { SharedRateLimitDecision } from "./shared-rate-limit.ts";

/**
 * Rules for counting opens of a tracked campaign link (/go/[slug]).
 * No I/O here so the rules can be unit tested directly.
 *
 * A browser is counted once per community per attribution window. The
 * cookie set on the first counted visit holds that visit's id, so a repeat
 * open is recognised by looking the id up again.
 */

/** Cookie holding the id of the browser's counted visit. */
export const VISIT_COOKIE = "fan_source";

/**
 * Counted visits allowed per network address per hour. Set high because
 * fans scanning a poster at a show can share one venue address.
 */
export const CAMPAIGN_VISIT_RATE_LIMIT = {
  scope: "campaign-visit",
  limit: 300,
  windowSeconds: 60 * 60,
} as const;

const VISIT_ID_PATTERN = /^[a-f0-9-]{36}$/;

export function isVisitId(value: string | null | undefined): value is string {
  return typeof value === "string" && VISIT_ID_PATTERN.test(value);
}

export type EarlierVisit = { community_id: string; visited_at: string };

/**
 * Has this browser already been counted for `communityId` in the current
 * attribution window? `earlierVisit` is the row its cookie points at.
 */
export function hasCountedVisit(
  earlierVisit: EarlierVisit | null | undefined,
  communityId: string,
  now: number,
): boolean {
  if (!earlierVisit || earlierVisit.community_id !== communityId) return false;
  const visitedAt = Date.parse(earlierVisit.visited_at);
  if (Number.isNaN(visitedAt) || visitedAt > now) return false;
  return now - visitedAt < windowSeconds * 1000;
}

/**
 * May this address add another counted visit? Only a used-up budget stops
 * counting. When the limiter cannot be reached the visit is still counted,
 * so campaign reporting does not depend on the limiter being available.
 */
export function isWithinVisitBudget(decision: SharedRateLimitDecision): boolean {
  return decision.allowed || decision.reason !== "exhausted";
}

export function shouldRecordVisit(visit: {
  alreadyCounted: boolean;
  withinBudget: boolean;
}): boolean {
  return !visit.alreadyCounted && visit.withinBudget;
}
