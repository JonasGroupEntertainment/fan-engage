import { createAdminClient } from "@/lib/supabase/admin";
import { pageAll, pageAllIn } from "@/lib/supabase/page-all";
import { activeFirst } from "./fan-out";

/**
 * Every follower of an artist: fans who use the app first, then the rest,
 * newest follow first within each group. Throws when a read fails, so a
 * partial list is never mistaken for the whole one.
 */
export async function loadFollowerIds(artistSlug: string): Promise<string[]> {
  const admin = createAdminClient();
  const follows = await pageAll<{ fan_id: string }>(() =>
    admin
      .from("fan_artist_following")
      .select("fan_id")
      .eq("artist_slug", artistSlug)
      .order("followed_at", { ascending: false })
      .order("fan_id", { ascending: true }),
  );
  if (follows.error) throw new Error(`fan_artist_following: ${follows.error.message}`);
  const ids = follows.data.map((r) => r.fan_id);

  const active = await pageAllIn<{ id: string }, string>(ids, (part) =>
    admin
      .from("fans")
      .select("id")
      .in("id", part)
      .not("last_active_date", "is", null)
      .order("id", { ascending: true }),
  );
  if (active.error) throw new Error(`fans: ${active.error.message}`);
  return activeFirst(ids, new Set(active.data.map((r) => r.id)));
}
