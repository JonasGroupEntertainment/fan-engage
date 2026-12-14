import "server-only";
import {createAdminClient} from "@/lib/supabase/admin";
import type {Sales,Goals} from "./revenue-performance";

export async function revenue(slug:string,boundary:string){
  const db=createAdminClient();
  const now=new Date().toISOString();
  const [report,target,offers]=await Promise.all([
    db.rpc("artist_sales_report",{artist_key:slug,boundary}),
    db.from("artist_weekly_goals").select("joins,repeats,sales_cents").eq("community_id",slug).maybeSingle(),
    db.from("offers").select("id",{head:true,count:"exact"}).eq("community_id",slug).eq("active",true)
      .gt("price_cents",0).or("inventory.is.null,inventory.gt.0")
      .or("starts_at.is.null,starts_at.lte."+now).or("ends_at.is.null,ends_at.gt."+now)
  ]);
  if(report.error||!report.data||target.error) return null;
  return {sales:{...(report.data as Sales),offers:offers.error?null:offers.count},goals:target.data as Goals|null};
}
