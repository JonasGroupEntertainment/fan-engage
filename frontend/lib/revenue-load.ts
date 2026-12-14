import "server-only";
import {createAdminClient} from "@/lib/supabase/admin";
import type {Sales,Goals} from "./revenue-performance";

export async function revenue(slug:string,boundary:string){
  const db=createAdminClient();
  const [report,target]=await Promise.all([
    db.rpc("artist_sales_report",{artist_key:slug,boundary}),
    db.from("artist_weekly_goals").select("joins,repeats,sales_cents").eq("community_id",slug).maybeSingle()
  ]);
  if(report.error||!report.data||target.error) return null;
  return {sales:report.data as Sales,goals:target.data as Goals|null};
}
