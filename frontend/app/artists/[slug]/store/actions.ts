"use server";
import {phase} from "@/lib/demand";
import {memberAccess} from "@/lib/demand-data";
import {kinds} from "@/lib/store";
import {revalidatePath} from "next/cache";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {APP_URL} from "@/lib/app-url";
import {isUnpublishedArtistSlug} from "@/lib/artists";
import {requirePremiumFeature} from "@/lib/entitlements";
import {getStripe} from "@/lib/stripe";
import {enabled,catalog,transition,releaseHold} from "@/lib/store-data";
import {superfan,buyerAgeBlock} from "@/lib/store-access";
import {restricted,physical} from "@/lib/store";
import {reconcile} from "@/lib/store-stripe";
import {startCheckout} from "@/lib/store-checkout";
import {isSessionRejected} from "@/lib/store-stripe-errors";

export async function buy(slug:string,product:string){
  const path="/artists/"+encodeURIComponent(slug)+"/store";
  const {data:{user}}=await (await createClient()).auth.getUser();
  if(!user)redirect("/login?next="+encodeURIComponent(path));
  if(!enabled()||isUnpublishedArtistSlug(slug))redirect(path+"?status=closed");
  const p=(await catalog(slug)).find(r=>r.offer_id===product);
  if(!p)redirect(path+"?status=closed");
  const state=phase(p,Date.now());
  if(state!=="early"&&state!=="open")redirect(path+"?status=closed");
  if((state==="early"||restricted(p.offer.title))&&!await superfan(slug,user.id).catch(()=>false))redirect(path+"?status=closed");
  const ageBlock = await buyerAgeBlock(user.id);
  if (ageBlock) redirect(path + "?status=" + ageBlock);
  const shipping=physical(p.kind);
  if(shipping&&!(await requirePremiumFeature(user.id,slug,"merch_drops")).allowed)redirect("/premium");
  const db=createAdminClient();
  const {data:id,error}=await db.rpc("store_hold",{artist:slug,product,buyer:user.id});
  if(error||!id)redirect(path+"?status=unavailable");
  const metadata={fan_id:user.id,community_id:slug,store_order:String(id)};
  const buyer = user.id;
  const createSession = () => getStripe().checkout.sessions.create({
      mode:"payment",payment_method_types:["card"],metadata,payment_intent_data:{metadata},
      expires_at:Math.floor(Date.now()/1000)+2100,customer_email:user.email,
      ...(shipping?{shipping_address_collection:{allowed_countries:["US"]}}:{}),
      line_items:[{quantity:1,price_data:{currency:"usd",unit_amount:p.offer.price_cents,
        product_data:{name:p.offer.title,description:p.contents.slice(0,450)}}}],
      success_url:APP_URL+path+"?receipt="+id,
      cancel_url:APP_URL+path+"?status=held"
    },{idempotencyKey:"store-"+id});
  // startCheckout never throws, so both redirects below run outside any try.
  const url = await startCheckout({
    createSession,
    isSessionRejected,
    bindSession: (sessionId) => transition(slug, id, "bind", sessionId),
    expireSession: async (sessionId) => {
      await getStripe().checkout.sessions.expire(sessionId);
    },
    releaseUnbound: () => releaseHold(slug, id, buyer),
    releaseSession: (sessionId) => transition(slug, id, "expire", sessionId),
    report: (message, error) => {
      const detail = error instanceof Error ? error.message : String(error);
      console.error("[store] " + message, { order: id, detail });
    },
  });
  if(!url)redirect(path+"?status=failed");
  redirect(url);
}

export async function resume(slug:string,id:string,release:boolean){
  const path="/artists/"+encodeURIComponent(slug)+"/store";
  const {data:{user}}=await (await createClient()).auth.getUser();
  if(!user)redirect("/login");
  const {data:r}=await createAdminClient().from("store_orders").select("session_id")
    .eq("id",id).eq("community_id",slug).eq("fan_id",user.id).eq("state","held").maybeSingle();
  if(!r?.session_id)redirect(path);
  const ageBlock = release ? null : await buyerAgeBlock(user.id);
  let url:string|null=null;
  let isAgeBlocked = false;
  try{
    const session=await reconcile(r.session_id);
    if(session.status==="open"){
      if(release){
        await getStripe().checkout.sessions.expire(r.session_id);
        await transition(slug,id,"expire",r.session_id);
      } else if (enabled()) {
        if (ageBlock) isAgeBlocked = true;
        else url = session.url;
      }
    }
  }catch{redirect(path+"?status=failed");}
  if (isAgeBlocked) redirect(path + "?status=" + ageBlock);
  redirect(url??path);
}

export async function saveInterest(slug:string,target:string,add:boolean){
 const path="/artists/"+encodeURIComponent(slug)+"/store";
 const {data:{user}}=await (await createClient()).auth.getUser();
 if(!user)redirect("/login");
 if(isUnpublishedArtistSlug(slug)||!await memberAccess(slug,user.id))redirect(path+"?status=closed");
 if(add&&!kinds.some(k=>k===target)){
 const p=(await catalog(slug)).find(p=>p.offer_id===target);
 if(!p||phase(p,Date.now())==="hidden"||(physical(p.kind)&&!(await requirePremiumFeature(user.id,slug,"merch_drops")).allowed))redirect(path+"?status=closed");
 }
 const db=createAdminClient();
 const row={community_id:slug,fan_id:user.id,target};
 const {error}=add?await db.from("store_interest").insert(row):await db.from("store_interest").delete().match(row);
 if(error&&!(add&&error.code==="23505"))redirect(path+"?status=interest");
 revalidatePath(path);
 revalidatePath("/artists/"+encodeURIComponent(slug)+"/rewards");
}
