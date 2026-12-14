import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentCommunityId } from "@/lib/community";
import { DEFAULT_COMMUNITY_SLUG } from "@/lib/community-default";
import {
  FOUNDING_FAN_CAP,
  getFoundingFanClaimState,
} from "@/lib/data/founding-fans";

/**
 * Live stats shown on the signed-out landing — used by the
 * <FoundingFanBlock> countdown and the small "proof" tiles row above
 * the existing How-it-works section.
 *
 * First 100 Founding Fan is a persisted membership number, not a date
 * window and not paid Premium. Claimed/remaining/cap come
 * from `getFoundingFanClaimState` — same helper as the artist hub and
 * /premium. Stats are scoped to the hostname community (DEFAULT_COMMUNITY_SLUG
 * on the apex / legacy hosts), and `communityId` says which one so the
 * landing CTAs can link into it.
 */

export const FOUNDING_TARGET = FOUNDING_FAN_CAP;

export type LandingNextEvent = {
  title: string;
  date: string;
  location: string | null;
  /** ISO start time, used for the countdown. Null when not scheduled. */
  startsAt: string | null;
};

export type LandingStats = {
  rewards?: { id: string; title: string; point_cost: number }[];
  /** Community the founding-fan numbers and signup CTAs refer to. */
  communityId: string;
  activeArtists: number;
  activeEvents: number;
  foundingFans: number;
  foundingSpotsRemaining: number;
  foundingTarget: number;
  foundingPctClaimed: number;
  foundingClosed: boolean;
  nextEvent: LandingNextEvent | null;
};

export async function getLandingStats(): Promise<LandingStats> {
  const communityId = await getCurrentCommunityId().catch(() => DEFAULT_COMMUNITY_SLUG);
  const fallback: LandingStats = {
    communityId,
    activeArtists: 0,
    activeEvents: 0,
    foundingFans: 0,
    foundingSpotsRemaining: FOUNDING_TARGET,
    foundingTarget: FOUNDING_TARGET,
    foundingPctClaimed: 0,
    foundingClosed: false,
    nextEvent: null,
  };

  try {
    const admin = createAdminClient();
    const nowIso = new Date().toISOString();
    const [artistsRes, eventsRes, founding, rewards, nextEventRes] = await Promise.all([
      admin
        .from("artists")
        .select("slug", { count: "exact", head: true })
        .eq("active", true),
      admin
        .from("artist_events")
        .select("id", { count: "exact", head: true })
        .eq("active", true)
        .or(`starts_at.gte.${nowIso},ends_at.gte.${nowIso}`),
      getFoundingFanClaimState(communityId),
      publicRewards(communityId),
      admin
        .from("artist_events")
        .select("title, event_date, location, starts_at")
        .eq("active", true)
        .eq("artist_slug", communityId)
        .or(`starts_at.gte.${nowIso},ends_at.gte.${nowIso}`)
        .order("starts_at", { ascending: true, nullsFirst: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const foundingFans = founding.claimed;
    const foundingSpotsRemaining = founding.remaining;
    const foundingPctClaimed = Math.min(
      100,
      Math.round((foundingFans / founding.cap) * 100),
    );
    const nextRow = nextEventRes.data as {
      title: string;
      event_date: string | null;
      location: string | null;
      starts_at: string | null;
    } | null;

    return {
      communityId,
      activeArtists: artistsRes.count ?? 0,
      activeEvents: eventsRes.count ?? 0,
      foundingFans,
      foundingSpotsRemaining,
      foundingTarget: founding.cap,
      foundingPctClaimed,
      foundingClosed: founding.closed,
      rewards,
      nextEvent: nextRow
        ? {
            title: nextRow.title,
            date: nextRow.event_date ?? nextRow.starts_at ?? "Date TBA",
            location: nextRow.location,
            startsAt: nextRow.starts_at,
          }
        : null,
    };
  } catch (err) {
    console.warn("getLandingStats failed", err);
    return fallback;
  }
}

async function publicRewards(communityId: string): Promise<{ id: string; title: string; point_cost: number }[]> {
  try {
    const client = createAdminClient();
    const now = new Date().toISOString();
    const { data, error } = await client.from("rewards_catalog")
      .select("id,title,point_cost")
      .eq("community_id", communityId)
      .eq("active", true)
      .eq("in_app_only", false)
      .is("requires_tier", null)
      .or("stock.is.null,stock.gt.0")
      .or(`drops_at.is.null,drops_at.lte.${now}`)
      .or(`expires_at.is.null,expires_at.gt.${now}`)
      .order("point_cost", { ascending: true })
      .limit(3);
    return error ? [] : data ?? [];
  } catch {
    return [];
  }
}
