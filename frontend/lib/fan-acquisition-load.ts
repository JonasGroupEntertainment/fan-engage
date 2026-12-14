import type { SupabaseClient } from "@supabase/supabase-js";
import { readReport } from "./read-report.ts";
import { sources,type Visit } from "./fan-growth.ts";

export async function loadAcquisition(db:SupabaseClient,slug:string,days:number,now=Date.now()){
  const visits=await readReport<Visit>((from,to)=>db.from("fan_acquisition_visits")
    .select("channel,campaign,medium,fan_id",{count:"exact"}).eq("community_id",slug)
    .gte("visited_at",new Date(now-days*86400000).toISOString()).lt("visited_at",new Date(now).toISOString()).order("id").range(from,to)).catch(()=>null);

  return visits?sources(visits):null;
}
