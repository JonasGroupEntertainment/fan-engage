import {NextResponse} from "next/server";
import {runCron} from "@/lib/cron-run";
import {createAdminClient} from "@/lib/supabase/admin";
import {loadAdvisor} from "@/lib/growth-advisor-load";
export const dynamic="force-dynamic";
export const maxDuration=120;

// Only explicitly configured artist slugs receive automatic weekly AI rankings.
export async function GET(request:Request){
  return runCron(request, "weekly-growth-advisor", async()=>{
    const slugs=[...new Set((process.env.GROWTH_ADVISOR_ARTISTS??"").split(",").map(s=>s.trim()).filter(Boolean))];
    if(!slugs.length) return NextResponse.json({ok:true,processed:0,enabled:false});
    const {data,error}=await createAdminClient().from("artists").select("slug").eq("active",true).in("slug",slugs);
    if(error||!data) return NextResponse.json({ok:false,error:"Artist lookup failed"},{status:503});
    let processed=0,failed=slugs.length-data.length,skipped=0;
    for(let i=0;i<data.length;i+=3){
      await Promise.all(data.slice(i,i+3).map(async row=>{
        const result=await loadAdvisor(row.slug,true).catch(()=>null);
        if(result?.ai) processed++;
        else if(result && !result.s.members) skipped++;
        else failed++;
      }));
    }
    return NextResponse.json({ok:!failed,processed,failed,skipped},{status:failed?503:200});
  });
}
