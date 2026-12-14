import "server-only";
import {createAdminClient} from "@/lib/supabase/admin";
import {COPILOT_MODEL} from "@/lib/copilot/generate";
import {parseOrder,period,rankingInput,recommendations,validOrder,validSnapshot,type Snapshot} from "./growth-advisor";

export async function loadAdvisor(slug:string,requestAI=false){
  const db=createAdminClient();
  const dates=period();
  const [snapshot,saved]=await Promise.all([
    db.rpc("artist_growth_snapshot",{artist_key:slug,boundary:dates.boundary}),
    db.from("artist_growth_ranks").select("ranked_ids,ranked_at").eq("community_id",slug)
      .eq("week_start",dates.start).maybeSingle()
  ]);
  const s=snapshot.data as Snapshot|null;
  if(snapshot.error||!validSnapshot(s)) return null;
  const ideas=recommendations(s);
  const ids=ideas.map(i=>i.id);
  const savedIds:unknown=saved.data?.ranked_ids;
  const order=validOrder(savedIds,ids)?savedIds:null;
  let issue=saved.error?"Saved ranking unavailable.":null;
  const key=process.env.ANTHROPIC_API_KEY;
  if(!key && !order) issue="AI ranking is not configured.";
  if(requestAI && !order && ids.length && key && !saved.error){
    try{
      const response=await fetch("https://api.anthropic.com/v1/messages",{
        method:"POST",cache:"no-store",signal:AbortSignal.timeout(12000),
        headers:{"content-type":"application/json","anthropic-version":"2023-06-01","x-api-key":key},
        body:JSON.stringify({model:COPILOT_MODEL,max_tokens:160,
          system:"Prioritize five actions for an artist manager. Return JSON only with one key order, an array containing each ID exactly once: activation (repeat voting), permission (voluntary email enrollment), markets (location coverage or local interest), return (weekly retention), acquisition (tracked invitations). Rank by achievable impact this week. Data is aggregate. Active and previous are distinct participants in consecutive weeks. Retained participated both weeks. Repeat participated twice or more this week. Consent and location are current counts. Visits can repeat and joins can lag. Avoid speculation about tiny markets.",
          messages:[{role:"user",content:JSON.stringify(rankingInput(s))}]})
      });
      if(!response.ok) issue="AI provider returned status "+response.status+".";
      else{
        const result=await response.json();
        const ranked=parseOrder(result.content?.[0]?.text??"",ids);
        if(!ranked) issue="AI returned an incomplete ranking.";
        else{
          const {error}=await db.from("artist_growth_ranks").insert({community_id:slug,week_start:dates.start,ranked_ids:ranked});
          if(!error || error.code==="23505") return loadSaved(slug);
          issue="Ranking could not be saved.";
        }
      }
    }catch{issue="AI ranking timed out or was unavailable.";}
  }
  const ranked=order?order.map(id=>ideas.find(i=>i.id===id)!):ideas;
  return {dates,s,ranked,ai:Boolean(order),issue,configured:Boolean(key)};
}
async function loadSaved(slug:string):Promise<{dates:ReturnType<typeof period>;s:Snapshot;ranked:ReturnType<typeof recommendations>;ai:boolean;issue:string|null;configured:boolean}|null>{
  return loadAdvisor(slug,false);
}
