import {NextRequest,NextResponse} from "next/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {communitySignupHref} from "@/lib/community-default";
import {validSource,windowSeconds} from "@/lib/fan-growth";

export async function GET(req:NextRequest,{params}:{params:Promise<{slug:string}>}){
  const {slug}=await params;
  const q=req.nextUrl.searchParams;
  const channel=q.get("source")??"", campaign=q.get("campaign")??"", medium=q.get("via")??"link";
  const res=NextResponse.redirect(new URL(communitySignupHref(slug),req.url));
  res.headers.set("Cache-Control","private, no-store");
  if(!validSource(channel,campaign,medium)||req.headers.has("next-router-prefetch")||
    /bot|crawler|spider|preview|facebookexternalhit/i.test(req.headers.get("user-agent")??"")) return res;
  try{
    const db=createAdminClient();
    const {data:artist}=await db.from("artists").select("slug").eq("slug",slug).eq("active",true).maybeSingle();
    if(!artist) return res;
    const {data}=await db.from("fan_acquisition_visits").insert({community_id:slug,channel,campaign,medium}).select("id").single();
    if(data) res.cookies.set("fan_source",data.id,{httpOnly:true,secure:req.nextUrl.protocol==="https:",sameSite:"lax",path:"/",maxAge:windowSeconds});
  }catch{ /* Signup must remain available if reporting is offline. */ }
  return res;
}
