import {buildInviteLink} from "@/lib/onboarding/artist-param";
import {isUnpublishedArtistSlug} from "@/lib/artists";
import {NextRequest,NextResponse} from "next/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {communitySignupHref} from "@/lib/community-default";
import {validSource,windowSeconds} from "@/lib/fan-growth";
import { authRateLimitSalt } from "@/lib/auth-rate-limit-policy";
import {
  CAMPAIGN_VISIT_RATE_LIMIT,
  VISIT_COOKIE,
  hasCountedVisit,
  type VisitLink,
  isVisitId,
  isWithinVisitBudget,
  shouldRecordVisit,
} from "@/lib/campaign-visit";
import { getClientIp } from "@/lib/rate-limit";
import { checkSharedRateLimit } from "@/lib/shared-rate-limit";

type AdminClient = ReturnType<typeof createAdminClient>;

/** True when this browser's cookie points at a counted visit for this same link. */
async function isBrowserAlreadyCounted(
  db: AdminClient,
  req: NextRequest,
  incoming: VisitLink,
): Promise<boolean> {
  const earlierVisitId = req.cookies.get(VISIT_COOKIE)?.value;
  if (!isVisitId(earlierVisitId)) return false;
  const { data: earlierVisit } = await db
    .from("fan_acquisition_visits")
    .select("community_id,channel,campaign,medium,ambassador_token,visited_at")
    .eq("id", earlierVisitId)
    .maybeSingle();
  return hasCountedVisit(earlierVisit, incoming, Date.now());
}

/** Spends one unit of the caller's hourly visit budget and reports whether any was left. */
async function isAddressWithinBudget(req: NextRequest): Promise<boolean> {
  try {
    const decision = await checkSharedRateLimit({
      ...CAMPAIGN_VISIT_RATE_LIMIT,
      identifier: getClientIp(req.headers),
      salt: authRateLimitSalt(process.env),
    });
    if (!decision.allowed && decision.reason === "backend_unavailable") {
      console.warn("[go] visit budget unavailable, counting the visit");
    }
    return isWithinVisitBudget(decision);
  } catch (error) {
    console.warn("[go] visit budget not configured, counting the visit", error);
    return true;
  }
}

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
    // Count a browser once per link per window. The budget is only spent on visits that would be counted.
    const incoming: VisitLink = { community_id: slug, channel, campaign, medium, ambassador_token: token };
    const alreadyCounted = await isBrowserAlreadyCounted(db, req, incoming);
    const withinBudget = alreadyCounted || (await isAddressWithinBudget(req));
    if (!shouldRecordVisit({ alreadyCounted, withinBudget })) return res;
    const {data}=await db.from("fan_acquisition_visits").insert({community_id:slug,channel,campaign,medium,...(token?{ambassador_token:token}:{})}).select("id").single();
    if(data) res.cookies.set(VISIT_COOKIE,data.id,{httpOnly:true,secure:req.nextUrl.protocol==="https:",sameSite:"lax",path:"/",maxAge:windowSeconds});
  }catch{ /* Signup must remain available if reporting is offline. */ }
  return res;
}
