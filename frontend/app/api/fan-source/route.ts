import {NextRequest,NextResponse} from "next/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {createClient} from "@/lib/supabase/server";
import {qualifies} from "@/lib/fan-growth";

export async function POST(req:NextRequest){
  const res=new NextResponse(null,{status:204});
  const id=req.cookies.get("fan_source")?.value;
  if(!id || !/^[a-f0-9-]{36}$/.test(id) || req.headers.get("sec-fetch-site")!=="same-origin") return res;
  const {data:{user}}=await (await createClient()).auth.getUser();
  if(!user) return res;
  const db=createAdminClient();
  const {data:v}=await db.from("fan_acquisition_visits").select("community_id,visited_at,ambassador_token").eq("id",id).is("fan_id",null).maybeSingle();
  if(!v) return res;
  const {data:m}=await db.from("fan_community_memberships").select("joined_at").eq("fan_id",user.id)
    .eq("community_id",v.community_id).eq("status","active").maybeSingle();
  if(!m) return res;
  if(qualifies(v.visited_at,m.joined_at,Date.now())){
    if(v.ambassador_token){
      const {data:entry}=await db.from("artist_ambassadors").select("fan_id").eq("community_id",v.community_id).eq("token",v.ambassador_token).maybeSingle();
      if(!entry||entry.fan_id===user.id){res.cookies.delete("fan_source");return res;}
    }
    const {data:fan}=await db.from("fans").select("id").eq("id",user.id).eq("is_internal",false).eq("suspended",false).maybeSingle();
    if(!fan) return res;
    const {error}=await db.from("fan_acquisition_visits").update({fan_id:user.id}).eq("id",id).is("fan_id",null);
    if(error && error.code!=="23505") return res;
  }
  res.cookies.delete("fan_source");
  return res;
}
