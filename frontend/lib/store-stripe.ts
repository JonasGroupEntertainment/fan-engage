import "server-only";
import type Stripe from "stripe";
import {getStripe} from "@/lib/stripe";
import {transition} from "@/lib/store-data";
import {createAdminClient} from "@/lib/supabase/admin";

export async function settle(session:Stripe.Checkout.Session){
  const meta=session.metadata;
  if(!meta?.store_order||!meta.community_id||session.mode!=="payment")throw Error("Missing store metadata");
  const {data:r,error}=await createAdminClient().from("store_orders").select("id,amount,fan_id,session_id")
    .eq("id",meta.store_order).eq("community_id",meta.community_id).maybeSingle();
  if(error||!r||r.fan_id!==meta.fan_id||(r.session_id&&session.id!==r.session_id))throw Error("Unmatched checkout");
  if(session.status==="expired")return transition(meta.community_id,r.id,"expire",session.id);
  if(session.status!=="complete"||session.payment_status!=="paid")return;
  const intent=typeof session.payment_intent==="string"?session.payment_intent:session.payment_intent?.id;
  if(session.currency!=="usd"||session.amount_total!==r.amount||!intent)throw Error("Unexpected store payment");
  await transition(meta.community_id,r.id,"pay",session.id,intent,r.amount);
}
export async function applyRefund(charge:Stripe.Charge){
  const m=charge.metadata;
  if(!m?.store_order||!m.community_id)return;
  const intent=typeof charge.payment_intent==="string"?charge.payment_intent:charge.payment_intent?.id;
  if(!intent||charge.currency!=="usd")throw Error("Unmatched refund");
  await transition(m.community_id,m.store_order,"refund",null,intent,charge.amount_refunded);
}
export async function reconcile(id:string){
  const session=await getStripe().checkout.sessions.retrieve(id,{expand:["payment_intent.latest_charge"]});
  await settle(session);
  const pi=session.payment_intent;
  if(pi&&typeof pi!=="string"&&pi.latest_charge&&typeof pi.latest_charge!=="string"&&pi.latest_charge.amount_refunded>0){
    await applyRefund(pi.latest_charge);
  }
  return session;
}
