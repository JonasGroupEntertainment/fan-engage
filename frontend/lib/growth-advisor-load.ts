import "server-only";
import {readPlan} from "./launch-data";
import {instructions,stageIdeas} from "./launch-advisor";
import type {Stage} from "./launch";
import {createAdminClient} from "@/lib/supabase/admin";
import {COPILOT_MODEL} from "@/lib/copilot/generate";
import {providerFailure,responseOrder,type Failure} from "./advisor-response";
import {SMALL_SAMPLE_GUIDANCE,period,rankingInput,recommendations,validOrder,validSnapshot,type Snapshot} from "./growth-advisor";

export async function loadAdvisor(slug:string,requestAI=false){
  const db=createAdminClient();
  const dates=period();
  const {stage}=await readPlan(slug);
  const ranks=stage==="growth"?"artist_growth_ranks":"artist_stage_ranks";
  const query=db.from(ranks).select("ranked_ids,ranked_at").eq("community_id",slug).eq("week_start",dates.start);
  const [snapshot,saved]=await Promise.all([
    db.rpc("artist_growth_snapshot",{artist_key:slug,boundary:dates.boundary}),
    (stage==="growth"?query:query.eq("stage",stage)).maybeSingle()
  ]);
  const s=snapshot.data as Snapshot|null;
  if(snapshot.error||!validSnapshot(s)) return null;
  const ideas=stageIdeas(s,stage);
  const ids=ideas.map(i=>i.id);
  const savedIds:unknown=saved.data?.ranked_ids;
  const order=validOrder(savedIds,ids)?savedIds:null;
  let failure:Failure|undefined;
  let issue=saved.error?"Saved ranking unavailable.":null;
  const key=process.env.ANTHROPIC_API_KEY;
  if(!key && !order) issue="AI ranking is not configured.";
  if(requestAI && !order && ids.length && key && !saved.error){
    try{
      const response=await fetch("https://api.anthropic.com/v1/messages",{
        method:"POST",cache:"no-store",signal:AbortSignal.timeout(12000),
        headers:{"content-type":"application/json","anthropic-version":"2023-06-01","x-api-key":key},
        body:JSON.stringify({model:COPILOT_MODEL,max_tokens:512,
          tools:[{name:"rank_actions",description:"Return every action ID in priority order.",
            input_schema:{type:"object",properties:{order:{type:"array",items:{type:"string",enum:ids}}},required:["order"]}}],
          tool_choice:{type:"tool",name:"rank_actions"},
          system:instructions[stage]+" Prioritize five actions for an artist manager. Use rank_actions with one key order, an array containing each ID exactly once: activation (repeat voting), permission (voluntary email enrollment), markets (location coverage or local interest), return (weekly retention), acquisition (tracked invitations). Rank by achievable impact this week. Data is aggregate. Active and previous are distinct participants in consecutive weeks. Retained participated both weeks. Repeat participated twice or more this week. Consent and location are current counts. Visits can repeat and joins can lag. Avoid speculation about tiny markets. "+SMALL_SAMPLE_GUIDANCE,
          messages:[{role:"user",content:JSON.stringify(rankingInput(s))}]})
      });
      const result=await response.json().catch(()=>null);
      if(!response.ok){
        failure=providerFailure(response.status,String(result?.error?.message??""));
        console.warn("Artist ranking provider failure",response.status,failure);
      }else{
        const ranked=responseOrder(result,ids);
        if(!ranked) failure="response";
        else{
          const {error}=await db.from(ranks).insert({...(stage==="growth"?{}:{stage}),community_id:slug,week_start:dates.start,ranked_ids:ranked});
          if(!error || error.code==="23505") return loadSaved(slug);
          failure="storage";
        }
      }
    }catch{failure="network";}
  }
  const ranked=order?order.map(id=>ideas.find(i=>i.id===id)!):ideas;
  return {dates,s,stage,ranked,ai:Boolean(order),issue,failure,configured:Boolean(key)};
}
async function loadSaved(slug:string):Promise<{stage:Stage;dates:ReturnType<typeof period>;s:Snapshot;ranked:ReturnType<typeof recommendations>;ai:boolean;issue:string|null;failure?:Failure;configured:boolean}|null>{
  return loadAdvisor(slug,false);
}
