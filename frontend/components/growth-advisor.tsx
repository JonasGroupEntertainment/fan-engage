import {stages} from "@/lib/launch";
import {failureMessage} from "@/lib/advisor-response";
import {loadAdvisor} from "@/lib/growth-advisor-load";
import {authorizeAdmin} from "@/lib/admin-guard";
import {ANALYTICS_ACTION_MIN_ROLE} from "@/lib/analytics-action-roles";
import {getPortalContext,roleAtLeast} from "@/lib/artist-portal/access";
import {notFound,redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {rateTile} from "@/lib/rate";

async function rank(slug:string,portal:boolean,form:FormData){
  "use server";
  if(portal){
    const ctx=await getPortalContext();
    if(!ctx||ctx.communityId!==slug||!roleAtLeast(ctx.role,"editor")) notFound();
  }else{
    const guard=await authorizeAdmin({communityId:slug, minRole: ANALYTICS_ACTION_MIN_ROLE.requestAdvisorRanking});
    if(!guard.ok) notFound();
  }
  const result=await loadAdvisor(slug,true).catch(()=>null);
  const path=portal?"/artist-portal/copilot":"/admin/analytics/"+encodeURIComponent(slug)+"/intelligence";
  revalidatePath(path);
  const params=new URLSearchParams();
  if(!portal&&form.get("days")==="90") params.set("days","90");
  if(!result?.ai) params.set("advisor",result?(result.failure??"storage"):"snapshot");
  redirect(path+"?"+params.toString()+"#advisor");
}

export default async function GrowthAdvisor({slug,portal=false,canRank=true,failed,days=30}:{
  slug:string;portal?:boolean;canRank?:boolean;failed?:string;days?:number
}){
  const result=await loadAdvisor(slug).catch(()=>null);
  if(!result) return <section id="advisor" className="rounded-2xl border border-white/20 p-5">Growth Advisor data unavailable. Rankings withheld.</section>;
  const {dates,s,ranked,ai,issue,configured}=result;
  const change=s.active-s.previous;
  return <section id="advisor" className="space-y-5 rounded-3xl border border-cyan-200/25 bg-gradient-to-br from-[#123342] via-[#141f37] to-[#19152d] p-5 text-sm text-white sm:p-7">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-2xl font-bold">AI Artist Growth Advisor</h2>
      <span className="rounded-full border border-cyan-100/30 px-3 py-1 text-xs text-cyan-100">{ai?"AI ranked":"Rule-based priorities"}</span>
    </div>
    <p className="font-semibold text-amber-200">{stages[result.stage]}{result.stage==="prelaunch"?" · Baseline only. Prepare and review drafts before launch.":""}</p>
    <p className="text-white/80">Completed week · {dates.start} to {dates.end} UTC · Compared with the week of {dates.prior}. Updates every Monday independently of dashboard filters.</p>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[
        ["Active fans",s.active,(change>0?"+":"")+change+" vs. prior week"],
        ["Weekly retention",...rateTile(s.retained,s.previous,s.retained+" of "+s.previous+" returned")],
        ["New memberships",s.joined,s.members+" current members"],
        ["Visit conversion",...rateTile(s.joins,s.visits,s.joins+" joins / "+s.visits+" visits","visits")]
      ].map(([label,n,caption])=><div key={label} className="rounded-xl bg-black/25 p-3">
        <p className="text-xs text-white/75">{label}</p><strong className="text-2xl">{n}</strong><p className="text-xs text-cyan-100">{caption}</p>
      </div>)}
    </div>
    <p className="text-xs leading-5 text-white/75">Current active roster excluding internal and suspended accounts. Participation includes daily votes and points from check-ins, challenges, RSVPs, drops, referrals and shares. Visit counts exclude pilot_qa_ campaigns, count a browser once per link every seven days and can gain joins for seven days. N/A means no denominator. Rates appear once a group has at least five.</p>
    {!ranked.length?<p>No eligible members yet. Start with a tracked invitation.</p>:<>
      <h3 className="text-lg font-semibold">Priorities for this week</h3>
      {ranked.map((idea,index)=><details key={idea.id} open={index===0} className="rounded-2xl border border-white/15 bg-black/15 p-4">
        <summary className="cursor-pointer font-semibold"><span className="mr-2 text-cyan-200">0{index+1}</span>{idea.title}</summary>
        <p className="mt-3 text-white/75">{idea.evidence}</p>
        <p className="my-3">{idea.action}</p>
        <p className="text-cyan-100">Track · {idea.measure} · Baseline {idea.baseline}</p>
        <blockquote className="mt-3 border-l-2 border-cyan-300/60 pl-3 text-white/85"><strong>Draft for review</strong><p>{idea.draft}</p></blockquote>
      </details>)}
      {ai?<p>AI ranked the five actions for this week. Evidence and draft copy come from the app. No messages were sent.</p>:<>
        {issue && <p>{issue}</p>}
        {failed && <p role="alert">{failureMessage(failed)} The rule-based order remains available.</p>}
        {canRank && configured && !issue && <form action={rank.bind(null,slug,portal)} className="space-y-3">
          <input type="hidden" name="days" value={days}/>
          <p className="text-xs text-white/75">Send lifecycle stage and aggregate counts to Anthropic to rank these actions for this week. No identities, market names, drafts or financial data are included. Nothing is published.</p>
          <button className="rounded-full bg-cyan-100 px-5 py-3 font-bold text-slate-950">Rank with AI</button>
        </form>}
      </>}
    </>}
  </section>;
}
