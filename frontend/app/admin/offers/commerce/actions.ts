"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {assertAdmin} from "@/lib/admin-guard";
import {createAdminClient} from "@/lib/supabase/admin";
import {draft} from "@/lib/store";
import {enabled,transition} from "@/lib/store-data";
import {reconcile} from "@/lib/store-stripe";
import {isUnpublishedArtistSlug} from "@/lib/artists";

const path="/admin/offers/commerce";
function finish(slug:string,status:string):never{
  revalidatePath(path);
  revalidatePath("/artists/"+slug+"/store");
  redirect(path+"?status="+status);
}
export async function createDrop(slug:string,form:FormData){
  await assertAdmin({communityId:slug,minRole:"admin"});
  const item=draft(form,Date.now());
  if(!item)finish(slug,"invalid");
  const db=createAdminClient();
  if(item.kind==="digital"){
    const file=form.get("asset");
    if(!(file instanceof File)||!file.size||file.size>750000||file.type!=="application/pdf"||
      !((await file.slice(0,5).text())==="%PDF-"))finish(slug,"asset");
    item.delivery=slug+"/"+crypto.randomUUID()+".pdf";
    const {error}=await db.storage.from("fan-paid-assets").upload(item.delivery,file,{contentType:"application/pdf",upsert:false});
    if(error)finish(slug,"asset");
  }
  const {error}=await db.rpc("store_draft",{artist:slug,item});
  if(error)finish(slug,"error");
  finish(slug,"draft");
}
export async function publication(slug:string,id:string,active:boolean){
  await assertAdmin({communityId:slug,minRole:"admin"});
  const db=createAdminClient();
  if(active&&(!enabled()||isUnpublishedArtistSlug(slug)))finish(slug,"closed");
  const {data:item}=await db.from("store_editions").select("offer_id").eq("community_id",slug).eq("offer_id",id).maybeSingle();
  if(!item)finish(slug,"error");
  const q=db.from("offers").update({active}).eq("community_id",slug).eq("id",id);
  if(active)q.gt("ends_at",new Date().toISOString()).gt("inventory",0);
  const {data,error}=await q.select("id").single();
  finish(slug,data&&!error?"updated":"error");
}
export async function reviewOrder(slug:string,id:string,form:FormData){
  await assertAdmin({communityId:slug,minRole:"admin"});
  const {data:r}=await createAdminClient().from("store_orders").select("session_id").eq("community_id",slug).eq("id",id).maybeSingle();
  if(!r?.session_id)finish(slug,"error");
  if(form.get("operation")==="deliver"&&form.get("confirm")!=="on")finish(slug,"confirm");
  try{
    await reconcile(r.session_id);
    if(form.get("operation")==="deliver"&&form.get("confirm")==="on")await transition(slug,id,"deliver");

  }catch{finish(slug,"error");}
  finish(slug,"updated");
}
