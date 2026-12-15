"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {assertAdmin} from "@/lib/admin-guard";
import {createAdminClient} from "@/lib/supabase/admin";
import sharp from "sharp";
import {day} from "@/lib/demand";
import {catalog} from "@/lib/store-data";
import {draft,restricted} from "@/lib/store";
import {enabled,transition} from "@/lib/store-data";
import {reconcile} from "@/lib/store-stripe";
import {isUnpublishedArtistSlug} from "@/lib/artists";
import {isDatabaseUpdatePending} from "@/lib/store-setup";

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
  // A Superfan-only draft needs the flag column. If the database does not have
  // it yet, stop here so the product cannot be saved as open to everyone.
  if(item.superfan_only){
    const {error:probe}=await db.from("store_editions").select("superfan_only").limit(1);
    if(probe)finish(slug,isDatabaseUpdatePending(probe)?"setup":"error");
  }
  const {error}=await db.rpc("store_draft",{artist:slug,item});
  if(error)finish(slug,"error");
  finish(slug,"draft");
}
export async function publication(slug:string,id:string,active:boolean,form:FormData){
  await assertAdmin({communityId:slug,minRole:"admin"});
  const db=createAdminClient();
  if(active&&(!enabled()||isUnpublishedArtistSlug(slug)))finish(slug,"closed");
  // Publishing reads the Superfan-only column, so nothing can go on sale in a
  // database that does not have it yet. Pausing never needs it.
  const {data:item,error:readError}=await db.from("store_editions").select(active?"offer_id,early_access,superfan_only":"offer_id")
    .eq("community_id",slug).eq("offer_id",id).maybeSingle<{offer_id:string;early_access?:boolean}>();
  if(!item)finish(slug,active&&isDatabaseUpdatePending(readError)?"setup":"error");
  if(!active){
    const {data,error}=await db.from("offers").update({active:false}).eq("community_id",slug).eq("id",id).select("id").single();
    finish(slug,data&&!error?"updated":"error");
  }
  if(item.early_access&&form.get("confirm")!=="on")finish(slug,"times");
  // store_publish activates the product and, in the same statement, starts the
  // Superfan window at publish time when the drafted start has already passed.
  const {error}=await db.rpc("store_publish",{artist:slug,product:id});
  if(error)finish(slug,isDatabaseUpdatePending(error)?"setup":"error");
  finish(slug,"updated");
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

export async function displaySettings(slug:string,id:string,form:FormData){
 await assertAdmin({communityId:slug,minRole:"admin"});
 const db=createAdminClient();
 const p=(await catalog(slug)).find(p=>p.offer_id===id);
 if(!p||p.offer.active||isUnpublishedArtistSlug(slug))finish(slug,"error");
 const early_access=form.get("early")==="on",preview_visible=form.get("preview")==="on";
 if(early_access&&(restricted(p)||Date.parse(p.offer.ends_at)-Date.parse(p.offer.starts_at)<=day))finish(slug,"window");
 const photos=form.get("clear")==="on"?[]:[...p.photos];
 const file=form.get("photo");
 let uploaded="";
 if(file instanceof File&&file.size){
 if(photos.length>=4||file.size>750000||!["image/jpeg","image/png","image/webp"].includes(file.type))finish(slug,"photo");
 const input=sharp(Buffer.from(await file.arrayBuffer()),{limitInputPixels:24000000});
 const info=await input.metadata().catch(()=>null);
 if(!info?.format||!["jpeg","png","webp"].includes(info.format))finish(slug,"photo");
 const data=await input.rotate().resize(1400,1400,{fit:"inside",withoutEnlargement:true}).webp({quality:85}).toBuffer().catch(()=>null);
 if(!data)finish(slug,"photo");
 uploaded=slug+"/"+id+"/"+crypto.randomUUID()+".webp";
 const {error}=await db.storage.from("store-gallery").upload(uploaded,data,{contentType:"image/webp"});
 if(error)finish(slug,"photo");
 photos.push(uploaded);
 }
 const {error}=await db.from("store_editions").update({photos,early_access,preview_visible})
   .eq("community_id",slug).eq("offer_id",id).select("offer_id").single();
 if(error){
 if(uploaded)await db.storage.from("store-gallery").remove([uploaded]);
 finish(slug,"error");
 }
 if(form.get("clear")==="on"&&p.photos.length)
   await db.storage.from("store-gallery").remove(p.photos.filter(path=>path.startsWith(slug+"/"+id+"/")));
 finish(slug,"updated");
}
