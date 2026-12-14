import {buildInviteLink} from "@/lib/onboarding/artist-param";
import {isUnpublishedArtistSlug} from "@/lib/artists";
import {NextRequest,NextResponse} from "next/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {communitySignupHref} from "@/lib/community-default";
import {validSource,windowSeconds} from "@/lib/fan-growth";

export async function GET(req:NextRequest,{params}:{params:Promise<{slug:string}>}){
  const {slug}=await params;
  const q=req.nextUrl.searchParams;
  const token=q.get("crew");
  const channel=token?"other":q.get("source")??"", campaign=token?"ambassadors":q.get("campaign")??"", medium=q.get("via")??"link";
  const res=NextResponse.redirect(new URL(communitySignupHref(slug),req.url));
  res.headers.set("Cache-Control","private, no-store");
  if(isUnpublishedArtistSlug(slug)||(!token&&channel==="other"&&campaign==="ambassadors")||!validSource(channel,campaign,medium)||req.headers.has("next-router-prefetch")||
    /bot|crawler|spider|preview|facebookexternalhit/i.test(req.headers.get("user-agent")??"")) return res;
  try{
    const db=createAdminClient();
    const {data:artist}=await db.from("artists").select("slug").eq("slug",slug).eq("active",true).maybeSingle();
    if(!artist) return res;
    if(token){
      if(!/^[a-f0-9-]{36}$/.test(token))return res;
      const {data:entry}=await db.from("artist_ambassadors").select("fan_id").eq("community_id",slug).eq("token",token).maybeSingle();
      if(!entry)return res;
      const [owner,member]=await Promise.all([
        db.from("fans").select("referral_code").eq("id",entry.fan_id).eq("is_internal",false).eq("suspended",false).maybeSingle(),
        db.from("fan_community_memberships").select("fan_id").eq("community_id",slug).eq("fan_id",entry.fan_id).eq("status","active").maybeSingle()
      ]);
      if(!owner.data?.referral_code||!member.data)return res;
      res.headers.set("Location",buildInviteLink({origin:req.nextUrl.origin,code:owner.data.referral_code,artistSlug:slug}));
    }
    const {data}=await db.from("fan_acquisition_visits").insert({community_id:slug,channel,campaign,medium,...(token?{ambassador_token:token}:{})}).select("id").single();
    if(data) res.cookies.set("fan_source",data.id,{httpOnly:true,secure:req.nextUrl.protocol==="https:",sameSite:"lax",path:"/",maxAge:windowSeconds});
  }catch{ /* Signup must remain available if reporting is offline. */ }
  return res;
}
