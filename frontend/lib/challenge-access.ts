import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUnpublishedArtistSlug } from "@/lib/artists";
import { notFound, redirect } from "next/navigation";

export async function challengeAccess(slug:string){
  if(!slug || isUnpublishedArtistSlug(slug)) notFound();
  const {data:{user}}=await (await createClient()).auth.getUser();
  const root="/artists/"+encodeURIComponent(slug);
  if(!user) redirect("/login?next="+encodeURIComponent(root+"/challenges"));
  const db=createAdminClient();
  const [artist,member,fan]=await Promise.all([
    db.from("artists").select("name").eq("slug",slug).eq("active",true).maybeSingle(),
    db.from("fan_community_memberships").select("fan_id").eq("fan_id",user.id)
      .eq("community_id",slug).eq("status","active").maybeSingle(),
    db.from("fans").select("referral_code,is_internal").eq("id",user.id).eq("suspended",false).maybeSingle()
  ]);
  if(!artist.data||!fan.data) notFound();
  if(!member.data) redirect(root);
  return {db,fan:fan.data,id:user.id,name:artist.data.name,root};
}
