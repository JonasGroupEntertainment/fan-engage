import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { journey } from "@/lib/fan-growth";
import { withVoteSource } from "@/lib/active-participant";
import { readReport } from "@/lib/read-report";
import { ageBlock, type AgeBlock } from "@/lib/store-checkout";

export async function superfan(slug: string, id: string) {
  const db = createAdminClient(),
    now = Date.now(),
    cutoff = new Date(now - 90 * 86400000).toISOString();
  const [votes, ledger] = await Promise.all([
    readReport<{ created_at: string }>((a, b) =>
      db
        .from("artist_daily_votes")
        .select("created_at", { count: "exact" })
        .eq("community_id", slug)
        .eq("fan_id", id)
        .gte("created_at", cutoff)
        .order("vote_day")
        .range(a, b),
    ),
    readReport<{ source: string; created_at: string }>((a, b) =>
      db
        .from("points_ledger")
        .select("source,created_at", { count: "exact" })
        .eq("community_id", slug)
        .eq("fan_id", id)
        .gt("delta", 0)
        .gte("created_at", cutoff)
        .order("id")
        .range(a, b),
    ),
  ]);
  return (
    !!votes &&
    !!ledger &&
    journey(
      [...ledger, ...withVoteSource(votes)],
      now,
    ).stage === "Superfan"
  );
}

/**
 * Why this fan cannot buy from the store on age grounds, or null when the
 * fan is 18 or older. "error" means the birth date could not be read.
 */
export async function buyerAgeBlock(
  fanId: string,
): Promise<AgeBlock | "error" | null> {
  const { data, error } = await createAdminClient()
    .from("fans")
    .select("birth_date")
    .eq("id", fanId)
    .maybeSingle();
  if (error) {
    console.error("[store] birth date read failed", {
      fanId,
      code: error.code,
    });
    return "error";
  }
  return ageBlock(data?.birth_date);
}
