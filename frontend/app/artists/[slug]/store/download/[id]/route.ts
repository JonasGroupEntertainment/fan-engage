import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {reconcile} from "@/lib/store-stripe";
import {NextResponse} from "next/server";

export async function GET(_request:Request,{params}:{params:Promise<{slug:string;id:string}>}){
  const {slug,id}=await params;
  const {data:{user}}=await (await createClient()).auth.getUser();
  const denied=()=>new Response("Unavailable",{status:404});
  if(!user)return denied();
  const db=createAdminClient();
  const find=()=>db.from("store_orders").select("offer_id,session_id").eq("id",id)
    .eq("state","fulfilled").eq("fan_id",user.id).eq("community_id",slug).maybeSingle();
  const {data:r}=await find();
  if(!r?.session_id)return denied();
  try{await reconcile(r.session_id);}catch{return new Response("Try again later",{status:503});}
  if(!(await find()).data)return denied();
  const {data:p}=await db.from("store_editions").select("delivery").eq("offer_id",r.offer_id)
    .eq("community_id",slug).eq("kind","digital").maybeSingle();
  if(!p?.delivery.startsWith(slug+"/"))return denied();
  const {data}=await db.storage.from("fan-paid-assets").createSignedUrl(p.delivery,60,{download:true});
  if(!data?.signedUrl)return denied();
  return NextResponse.redirect(data.signedUrl,{headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
}
