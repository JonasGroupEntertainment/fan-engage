import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { readReport } from "@/lib/read-report";
import {
  day,
  intelligence,
  type Action,
  type Member,
  type Signal,
  type Edition,
  type Sale,
  type Payment,
  type Entry,
} from "./fan-value";
import { withVoteSource } from "./active-participant";
export async function loadValue(artist: string) {
  const db = createAdminClient();
  const now = Date.now(),
    until = new Date(now).toISOString(),
    since = new Date(now - 180 * day).toISOString();
  const [members, events, votes, signals, editions, sales, payments, visits] =
    await Promise.all([
      readReport<Member>((a, b) =>
        db
          .from("fan_community_memberships")
          .select(
            "fan_id,joined_at,fans!inner(first_name,city,home_region,email_opted_in,email_consent_at)",
            { count: "exact" },
          )
          .eq("community_id", artist)
          .eq("status", "active")
          .eq("fans.is_internal", false)
          .eq("fans.suspended", false)
          .lt("joined_at", until)
          .order("fan_id")
          .range(a, b)
          .overrideTypes<Member[], { merge: false }>(),
      ),
      readReport<Action>((a, b) =>
        db
          .from("points_ledger")
          .select("fan_id,created_at,source", { count: "exact" })
          .eq("community_id", artist)
          .gt("delta", 0)
          .gte("created_at", since)
          .lt("created_at", until)
          .order("id")
          .range(a, b),
      ),
      readReport<Omit<Action, "source">>((a, b) =>
        db
          .from("artist_daily_votes")
          .select("fan_id,created_at", { count: "exact" })
          .eq("community_id", artist)
          .gte("created_at", since)
          .lt("created_at", until)
          .order("fan_id")
          .order("vote_day")
          .range(a, b),
      ),
      readReport<Signal>((a, b) =>
        db
          .from("store_interest")
          .select("fan_id,target", { count: "exact" })
          .eq("community_id", artist)
          .order("fan_id")
          .order("target")
          .range(a, b),
      ),
      readReport<Edition>((a, b) =>
        db
          .from("store_editions")
          .select("offer_id,kind", { count: "exact" })
          .eq("community_id", artist)
          .order("offer_id")
          .range(a, b),
      ),
      readReport<Sale>((a, b) =>
        db
          .from("purchases")
          .select(
            "id,fan_id,offer_id,cents_spent,created_at,offers(category)",
            { count: "exact" },
          )
          .eq("community_id", artist)
          .eq("status", "fulfilled")
          .gt("cents_spent", 0)
          .lt("created_at", until)
          .order("id")
          .range(a, b)
          .overrideTypes<Sale[], { merge: false }>(),
      ),
      readReport<Payment>((a, b) =>
        db
          .from("store_orders")
          .select("id,fan_id,offer_id,amount,refund,paid_at,created_at", {
            count: "exact",
          })
          .eq("community_id", artist)
          .lt("paid_at", until)
          .order("id")
          .range(a, b),
      ),
      readReport<Entry>((a, b) =>
        db
          .from("fan_acquisition_visits")
          .select("fan_id,channel,campaign,medium,visited_at", {
            count: "exact",
          })
          .eq("community_id", artist)
          .lt("visited_at", until)
          .order("id")
          .range(a, b),
      ),
    ]);
  if (
    !members ||
    !events ||
    !votes ||
    !signals ||
    !editions ||
    !sales ||
    !payments ||
    !visits
  )
    return null;
  return intelligence(
    {
      members,
      events: [...events, ...withVoteSource(votes)],
      signals,
      editions,
      sales,
      payments,
      visits,
    },
    now,
  );
}
