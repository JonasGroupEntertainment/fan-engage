import { createClient } from "@/lib/supabase/server";
import { campaignOptions } from "@/lib/raelynn-city";
import WelcomePanel from "./raelynn-welcome-panel";
import { US_STATE_CODES } from "@/lib/geo/us-cities";
import { normalizeRegion } from "@/lib/geo/resolve";

export default async function RaeLynnWelcome({fanId}:{fanId:string}){
  const db=await createClient();
  const {data:membership}=await db.from("fan_community_memberships").select("fan_id")
    .eq("fan_id",fanId).eq("community_id","raelynn").eq("status","active").maybeSingle();
  if(!membership) return null;
  const {data:fan}=await db.from("fans").select("city,home_region,email_opted_in,email_consent_at,public_profile_enabled,suspended")
    .eq("id",fanId).maybeSingle();
  if(!fan || fan.suspended) return null;
  const options=campaignOptions(fan);
  const {data:{user}}=await db.auth.getUser();
  if(user?.id!==fanId) return null;
  return <WelcomePanel city={fan.city??""} region={normalizeRegion(fan.home_region)?.toUpperCase()??""}
    states={[...US_STATE_CODES].map(code=>code.toUpperCase()).sort()}
    publicProfile={!!fan.public_profile_enabled} askCity={options.location}
    emailOn={!!fan.email_opted_in && !!fan.email_consent_at} askEmail={options.email && !!user.email}/>;
}
