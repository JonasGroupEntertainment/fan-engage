import type { SupabaseClient } from "@supabase/supabase-js";
import { artistMetrics, type Member, type Fan, type Earn, type Sale } from "./artist-intelligence.ts";
import { readReport } from "./read-report.ts";
import { withVoteSource } from "./active-participant.ts";

export async function loadArtistIntelligence(db: SupabaseClient, slug: string, days: 30 | 90, now = Date.now()) {
  const until = new Date(now).toISOString();
  const since = (periods: number) => new Date(now - days * periods * 86400000).toISOString();
  const [members, events, votes, purchases] = await Promise.all([
    readReport<Member>((from,to) => db.from("fan_community_memberships")
      .select("fan_id,joined_at",{count:"exact"}).eq("community_id",slug).eq("status","active")
      .order("fan_id").range(from,to)),
    readReport<Earn>((from,to) => db.from("points_ledger").select("fan_id,created_at,source",{count:"exact"})
      .eq("community_id",slug).gt("delta",0).gte("created_at",since(2)).lt("created_at",until)
      .order("id").range(from,to)),
    readReport<Omit<Earn,"source">>((from,to) => db.from("artist_daily_votes").select("fan_id,created_at",{count:"exact"})
      .eq("community_id",slug).gte("created_at",since(2)).lt("created_at",until)
      .order("fan_id").order("vote_day").range(from,to)),
    readReport<Sale>((from,to) => db.from("purchases").select("fan_id,cents_spent,fulfilled_at,offers(category)",{count:"exact"})
      .eq("community_id",slug).eq("status","fulfilled").gte("fulfilled_at",since(1)).lt("fulfilled_at",until)
      .order("id").range(from,to)),
  ]);
  if (!members || !events || !votes || !purchases) return null;
  const profiles: Fan[] = [];
  for (let i=0; i<members.length; i+=100) {
    const ids = members.slice(i,i+100).map(m=>m.fan_id);
    const {data,error} = await db.from("fans").select("id,is_internal,suspended,city,home_region").in("id",ids);
    if (error || !data || data.length !== ids.length) return null;
    profiles.push(...data);
  }
  return artistMetrics(members,profiles,[...events,...withVoteSource(votes)],purchases,now,days);
}
