// The single definition of an active participant for every dashboard.
// A fan is active in a period when they cast a daily vote or earned positive
// points from one of the sources below. Bulk awards such as badges and signup
// bonuses, and purchases, are not participation.
// The SQL reports repeat this list (artist_growth_snapshot, artist_sales_report);
// active-participant.test.ts fails if the two drift apart.
export const ACTIVE_POINT_SOURCES = [
  "daily_checkin",
  "challenge",
  "event_rsvp",
  "daily_drop",
  "referral",
  "social_share",
] as const;

// Daily votes live in artist_daily_votes, not the points ledger. Loaders tag
// them with this source so votes and points flow through one filter.
export const DAILY_VOTE_SOURCE = "fan_vote";

const activeSources = new Set<string>([...ACTIVE_POINT_SOURCES, DAILY_VOTE_SOURCE]);

export function isActiveSource(source: string | null | undefined): boolean {
  return typeof source === "string" && activeSources.has(source);
}

export function withVoteSource<T extends object>(votes: readonly T[]): (T & { source: string })[] {
  return votes.map((vote) => ({ ...vote, source: DAILY_VOTE_SOURCE }));
}

// Staff accounts and suspended fans never count. Unknown flags are treated as
// excluded so a partial profile cannot inflate a total.
export function isCountedFan(fan: { is_internal: boolean | null; suspended: boolean | null }): boolean {
  return fan.is_internal === false && fan.suspended === false;
}
