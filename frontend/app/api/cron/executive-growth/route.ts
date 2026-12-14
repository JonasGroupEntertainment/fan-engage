import {NextResponse} from "next/server";
import {runCron} from "@/lib/cron-run";
import {createAdminClient} from "@/lib/supabase/admin";
import {mandrillConfigured,sendMandrillBatch} from "@/lib/email/transactional";
import {loadAdvisor} from "@/lib/growth-advisor-load";
import {period} from "@/lib/growth-advisor";
import {isUnpublishedArtistSlug} from "@/lib/artists";
import {renderBrief,type BriefRow} from "@/lib/revenue-performance";
import {revenue} from "@/lib/revenue-load";
import {APP_URL} from "@/lib/app-url";

export const dynamic="force-dynamic";
export const maxDuration=120;
const failure=(error:string)=>NextResponse.json({ok:false,error},{status:503});

export async function GET(request:Request){
  return runCron(request, "executive-growth", async()=>{
    const email=process.env.EXECUTIVE_GROWTH_EMAIL?.trim();
    const slugs=[...new Set((process.env.GROWTH_ADVISOR_ARTISTS??"").split(",").map(s=>s.trim()).filter(Boolean))];
    if(!email||!slugs.length||process.env.VERCEL_ENV!=="production")return NextResponse.json({ok:true,enabled:false});
    if(!mandrillConfigured(process.env)||!/^[-a-z0-9._+]+@[-a-z0-9.]+\.[a-z]{2,}$/i.test(email))return failure("Check executive email configuration");
    const db=createAdminClient();
    const {start,end,boundary}=period();
    const {data,error}=await db.from("artists").select("slug,name").eq("active",true).in("slug",slugs).order("slug");
    if(error||!data||data.length!==slugs.length)return failure("Incomplete executive roster");
    const rows:BriefRow[]=[];
    for(const artist of data){
      if(isUnpublishedArtistSlug(artist.slug))return failure("Check artist availability");
      const [advisor,report]=await Promise.all([loadAdvisor(artist.slug,false),revenue(artist.slug,boundary)]);
      if(!advisor||advisor.dates.start!==start||!report)return failure("Incomplete weekly metrics");
      rows.push({...report,name:artist.name,active:advisor.s.active,joined:advisor.s.joined,repeat:advisor.s.repeat,
        priority:advisor.ranked[0]?.title??"Invite the first members",ai:advisor.ai});
    }
    const content=renderBrief(start,end,rows,APP_URL+"/admin/analytics/executive");
    const log=()=>db.from("executive_brief_runs");
    const {error:claim}=await log().insert({week_start:start,status:"sending"});
    if(claim){
      if(claim.code!=="23505")return failure("Executive delivery lock failed");
      const {data:existing}=await log().select("status").eq("week_start",start).maybeSingle();
      return existing?.status==="accepted"?NextResponse.json({ok:true,duplicate:true}):failure("Check previous delivery before retrying");
    }
    // A timeout may mean the provider already accepted the message. Never resend blindly.
    const batch=await sendMandrillBatch([{id:"executive",name:"",email,...content}],["executive-growth"]).catch(()=>null);
    const accepted=batch?.outcomes.length===1 && batch.outcomes[0].ok && !batch.error;
    const {error:save}=await log().update({status:accepted?"accepted":"review"}).eq("week_start",start);
    if(!accepted||save)return failure("Review executive delivery status");
    return NextResponse.json({ok:true,processed:rows.length,sent:1});
  });
}
