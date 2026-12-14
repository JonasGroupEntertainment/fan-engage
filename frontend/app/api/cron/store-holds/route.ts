import {NextResponse} from "next/server";
import {runCron} from "@/lib/cron-run";
import {createAdminClient} from "@/lib/supabase/admin";
import {reconcile} from "@/lib/store-stripe";
import {transition} from "@/lib/store-data";

export const dynamic="force-dynamic";
export const maxDuration=120;
export async function GET(request:Request){
  return runCron(request, "store-holds", async()=>{
    const db=createAdminClient();
    const {data,error}=await db.from("store_orders").select("id,community_id,session_id,created_at")
      .eq("state","held").lt("created_at",new Date(Date.now()-40*60000).toISOString()).order("created_at").limit(50);
    if(error||!data)return NextResponse.json({ok:false,error:"Cannot load holds"},{status:503});
    let failed=0,processed=0;
    for(let i=0;i<data.length;i+=5){
      await Promise.all(data.slice(i,i+5).map(async row=>{
        try{
          if(row.session_id)await reconcile(row.session_id);
          else if(Date.parse(row.created_at)<Date.now()-7200000)await transition(row.community_id,row.id,"abandon");
          else return;
          processed++;
        }catch{failed++;}
      }));
    }
    return NextResponse.json({ok:!failed,failed,processed},{status:failed?503:200});
  });
}
