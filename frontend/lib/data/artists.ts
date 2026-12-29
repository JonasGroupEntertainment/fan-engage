import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { selectWithOptionalEventGeo } from "@/lib/data/event-select";
import { scopedTo, type AdminScope } from "@/lib/admin-scope";
import {
  ARTISTS as FALLBACK_ARTISTS,
  isUnpublishedArtistSlug,
  listFallbackArtists,
  type Artist,
} from "@/lib/artists";

export type { Artist } from "@/lib/artists";

export interface ArtistEvent {
  id: string;
  artist_slug: string;
  title: string;
  detail: string | null;
  event_date: string | null;
  url: string | null;
  location: string | null;
  image_url: string | null;
  capacity: number | null;
  starts_at: string | null;
  ends_at: string | null;
  sort_order: number;
  active: boolean;
  /** Access tier from migration 0015: 'public' (default) | 'premium'. */
  tier: "public" | "premium";
  /** Migration 0079. Absent until that column is applied; null means open now. */
  rsvp_opens_at?: string | null;
  /** Migration 0090 venue coordinates. Absent until applied; null until an admin fills them in. */
  city?: string | null;
  region?: string | null;
  lat?: number | null;
  lng?: number | null;
}

const ARTIST_EVENT_COLUMNS =
  "id, artist_slug, title, detail, event_date, url, location, image_url, capacity, starts_at, ends_at, sort_order, active, tier";

type ArtistRow = {
  slug: string;
  name: string;
  tagline: string | null;
  bio: string | null;
  hero_image: string | null;
  hero_focal_x: number | null;
  hero_focal_y: number | null;
  accent_from: string;
  accent_to: string;
  genres: string[] | null;
  social: Array<{ label: string; href: string }> | null;
  active: boolean;
  sort_order: number;
  merch_url: string | null;
};

/**
 * An event is past once `ends_at ?? starts_at` is behind us, so an event
 * that has started but not ended is still live and still listed. Shared by
 * the artist hub and Fan Home so both surfaces agree.
 *
 * An event with neither timestamp stays listed on purpose: many rows only
 * carry a free-form `event_date` string ("Summer 2026", "TBA") that cannot
 * be compared to a clock, and hiding them would make a real announced show
 * vanish. They leave the list when an admin deactivates them or fills in
 * `starts_at` / `ends_at`.
 */
export function isPastEvent(
  e: { starts_at: string | null; ends_at: string | null },
  now: number,
): boolean {
  const ts = e.ends_at ?? e.starts_at;
  if (!ts) return false;
  const t = Date.parse(ts);
  return Number.isFinite(t) && t < now;
}

function rowToArtist(row: ArtistRow, events: ArtistEvent[]): Artist {
  // Preserve the legacy Artist shape (merch still comes from the fallback
  // for now; future phase moves merch to DB-backed offers-per-artist).
  const fallback = FALLBACK_ARTISTS[row.slug];
  return {
    slug: row.slug,
    name: row.name,
    tagline: row.tagline ?? "",
    bio: row.bio ?? "",
    heroImage: row.hero_image,
    heroFocalX: row.hero_focal_x ?? undefined,
    heroFocalY: row.hero_focal_y ?? undefined,
    accentFrom: row.accent_from,
    accentTo: row.accent_to,
    genres: Array.isArray(row.genres) ? row.genres : [],
    social: Array.isArray(row.social) ? row.social : [],
    upcoming: events
      .filter((e) => e.active && !isPastEvent(e, Date.now()))
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((e) => ({
        id: e.id,
        title: e.title,
        detail: e.detail ?? "",
        date: e.event_date ?? "",
        capacity: e.capacity ?? null,
        location: e.location ?? null,
        url: e.url ?? null,
        tier: (e.tier ?? "public") as "public" | "premium",
        rsvpOpensAt: e.rsvp_opens_at ?? null,
        city: e.city ?? null,
        region: e.region ?? null,
        lat: typeof e.lat === "number" ? e.lat : null,
        lng: typeof e.lng === "number" ? e.lng : null,
      })),
    merch: fallback?.merch ?? [],
    merchUrl: row.merch_url ?? fallback?.merchUrl ?? null,
  };
}

/**
 * Fetch a single artist with their active events. Falls back to the
 * hardcoded ARTISTS map when Supabase is unreachable or the row is missing
 * — so dev previews without DB creds still render. Wrapped in React.cache
 * so one request (hub layout + page + widgets) runs the query once.
 */
export const getArtistFromDb = cache(async function getArtistFromDb(
  slug: string,
): Promise<Artist | null> {
  const normalized = slug.toLowerCase();
  // Unpublished hubs 404. Do not fall through to the placeholder bios.
  if (isUnpublishedArtistSlug(normalized)) return null;
  try {
    const supabase = await createClient();

    const [{ data: artist, error: aErr }, { data: events, error: eErr }] = await Promise.all([
      supabase
        .from("artists")
        .select("slug, name, tagline, bio, hero_image, hero_focal_x, hero_focal_y, accent_from, accent_to, genres, social, active, sort_order, merch_url")
        .eq("slug", normalized)
        .eq("active", true)
        .maybeSingle(),
      selectWithOptionalEventGeo(
        (columns) =>
          supabase
            .from("artist_events")
            .select(columns)
            .eq("artist_slug", normalized)
            .eq("active", true)
            .order("sort_order"),
        ARTIST_EVENT_COLUMNS,
      ),
    ]);

    if (aErr || eErr || !artist) {
      return FALLBACK_ARTISTS[normalized] ?? null;
    }
    return rowToArtist(artist as ArtistRow, (events ?? []) as unknown as ArtistEvent[]);
  } catch {
    return FALLBACK_ARTISTS[normalized] ?? null;
  }
});

/** List every active artist with their events. */
export async function listArtistsFromDb(): Promise<Artist[]> {
  try {
    const supabase = await createClient();
    const { data: artists, error } = await supabase
      .from("artists")
      .select("slug, name, tagline, bio, hero_image, hero_focal_x, hero_focal_y, accent_from, accent_to, genres, social, active, sort_order, merch_url")
      .eq("active", true)
      .order("sort_order");
    if (error || !artists || artists.length === 0) {
      return listFallbackArtists();
    }

    const slugs = artists.map((a) => a.slug as string);
    const { data: events } = await selectWithOptionalEventGeo(
      (columns) =>
        supabase
          .from("artist_events")
          .select(columns)
          .in("artist_slug", slugs)
          .eq("active", true)
          .order("sort_order"),
      ARTIST_EVENT_COLUMNS,
    );

    const byArtist = new Map<string, ArtistEvent[]>();
    for (const e of (events ?? []) as unknown as ArtistEvent[]) {
      const arr = byArtist.get(e.artist_slug) ?? [];
      arr.push(e);
      byArtist.set(e.artist_slug, arr);
    }

    return (artists as ArtistRow[])
      .filter((a) => !isUnpublishedArtistSlug(a.slug))
      .map((a) => rowToArtist(a, byArtist.get(a.slug) ?? []));
  } catch {
    return listFallbackArtists();
  }
}

/**
 * Admin-scoped variant — uses service role so drafts / inactive artists are
 * visible. Use only from /admin/* server components or server actions.
 * Takes the caller's scope (lib/admin-scope.ts): super admins list every
 * artist, a community's team lists its own.
 */
export async function listArtistsForAdmin(scope: AdminScope): Promise<
  Array<ArtistRow & { event_count: number; follower_count: number }>
> {
  if (scope.kind === "none") return [];
  const admin = createAdminClient();
  const [{ data: artists }, { data: events }, { data: follows }] = await Promise.all([
    scopedTo(
      admin
        .from("artists")
        .select("slug, name, tagline, bio, hero_image, hero_focal_x, hero_focal_y, accent_from, accent_to, genres, social, active, sort_order, merch_url"),
      "slug",
      scope,
    ).order("sort_order"),
    scopedTo(admin.from("artist_events").select("artist_slug"), "artist_slug", scope),
    scopedTo(admin.from("fan_artist_following").select("artist_slug"), "artist_slug", scope),
  ]);

  const eventCounts = new Map<string, number>();
  for (const e of events ?? []) {
    eventCounts.set(e.artist_slug as string, (eventCounts.get(e.artist_slug as string) ?? 0) + 1);
  }
  const followCounts = new Map<string, number>();
  for (const f of follows ?? []) {
    followCounts.set(f.artist_slug as string, (followCounts.get(f.artist_slug as string) ?? 0) + 1);
  }

  return (artists ?? []).map((a) => ({
    ...(a as ArtistRow),
    event_count: eventCounts.get(a.slug as string) ?? 0,
    follower_count: followCounts.get(a.slug as string) ?? 0,
  }));
}

/** Admin-scoped: events for a single artist, including inactive. */
export async function listEventsForAdmin(slug: string): Promise<ArtistEvent[]> {
  const admin = createAdminClient();
  const columns =
    "id, artist_slug, title, detail, event_date, url, location, image_url, capacity, starts_at, ends_at, sort_order, active";
  const { data } = await selectWithOptionalEventGeo(
    (cols) =>
      admin.from("artist_events").select(cols).eq("artist_slug", slug).order("sort_order"),
    columns,
  );
  return (data ?? []) as unknown as ArtistEvent[];
}

/** Returns true if the signed-in fan follows the given artist. */
export async function doesFanFollowArtist(artistSlug: string): Promise<boolean> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return false;
    const { data } = await supabase
      .from("fan_artist_following")
      .select("artist_slug")
      .eq("fan_id", user.id)
      .eq("artist_slug", artistSlug)
      .maybeSingle();
    return data !== null;
  } catch {
    return false;
  }
}
