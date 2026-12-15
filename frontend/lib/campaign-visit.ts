import { windowSeconds } from "./fan-growth.ts";
import type { SharedRateLimitDecision } from "./shared-rate-limit.ts";

/**
 * Rules for counting opens of a tracked campaign link (/go/[slug]).
 * No I/O here so the rules can be unit tested directly.
 *
 * A browser is counted once per link per attribution window, where a link
 * is the community, channel, campaign, medium and ambassador together. The
 * cookie holds the id of the browser's latest counted visit, so a repeat
 * open of the same link is recognised by looking the id up again. Opening
 * a different link is counted and becomes the latest visit, which keeps
 * credit with the last tracked invitation.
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

/** The fields that make two opens the same tracked link. */
export type VisitLink = {
  community_id: string;
  channel: string;
  campaign: string;
  medium: string;
  ambassador_token?: string | null;
};

export type EarlierVisit = VisitLink & { visited_at: string };

function isSameLink(earlier: VisitLink, incoming: VisitLink): boolean {
  return (
    earlier.community_id === incoming.community_id &&
    earlier.channel === incoming.channel &&
    earlier.campaign === incoming.campaign &&
    earlier.medium === incoming.medium &&
    (earlier.ambassador_token ?? null) === (incoming.ambassador_token ?? null)
  );
}

/**
 * Has this browser already been counted for the incoming link in the
 * current attribution window? `earlierVisit` is the row its cookie points at.
 */
export function hasCountedVisit(
  earlierVisit: EarlierVisit | null | undefined,
  incoming: VisitLink,
  now: number,
): boolean {
  if (!earlierVisit || !isSameLink(earlierVisit, incoming)) return false;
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
