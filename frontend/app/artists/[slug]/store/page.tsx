import {SaleWindow} from "./window";
import {EditionArt} from "@/components/edition-art";
import {superfan} from "@/lib/store-access";
import {notFound,redirect} from "next/navigation";
import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {isUnpublishedArtistSlug} from "@/lib/artists";
import {requirePremiumFeature} from "@/lib/entitlements";
import {enabled,catalog,orders} from "@/lib/store-data";
import {restricted,usd,physical,paidState} from "@/lib/store";
import {reconcile} from "@/lib/store-stripe";
import {buy,resume} from "./actions";

export const dynamic="force-dynamic";
const button="rounded-full bg-amber-200 px-5 py-3 font-bold text-black";
export default async function Store({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{receipt?:string;status?:string}>}){
  const {slug}=await params;
  const {receipt,status}=await searchParams;
  if(isUnpublishedArtistSlug(slug))notFound();
  const root="/artists/"+encodeURIComponent(slug);
  const {data:{user}}=await (await createClient()).auth.getUser();
  if(!user)redirect("/login?next="+encodeURIComponent(root+"/store"));
  const db=createAdminClient();
  const {data:artist}=await db.from("artists").select("name,active").eq("slug",slug).maybeSingle();
  if(!artist)notFound();
  const {data:member}=await db.from("fan_community_memberships").select("fan_id").eq("fan_id",user.id).eq("community_id",slug).eq("status","active").maybeSingle();
  const [products,initial,access]=await Promise.all([catalog(slug),orders(slug,user.id),requirePremiumFeature(user.id,slug,"merch_drops")]);
  const pending=initial.find(o=>o.id===receipt&&o.state==="held");
  if(pending?.session_id)await reconcile(pending.session_id).catch(()=>null);
  const mine=pending?await orders(slug,user.id):initial;
  const now=+new Date();
  const available=products.filter(p=>artist.active&&p.offer.active&&Date.parse(p.offer.starts_at)<=now&&Date.parse(p.offer.ends_at)>now&&(!physical(p.kind)||access.allowed));
  const exclusive=available.some(p=>restricted(p.offer.title));
  const unlocked=exclusive&&member?await superfan(slug,user.id).catch(()=>false):false;
  return <main className="mx-auto max-w-4xl space-y-6 px-5 py-10 text-white">
    <Link href={root} className="text-cyan-200">← {artist.name}</Link>
    <header className="rounded-3xl border border-amber-100/20 bg-gradient-to-br from-[#522136] via-[#301b45] to-[#10162a] p-7">
      <p className="text-xs uppercase tracking-[.25em] text-amber-200">{artist.name} · Fan store</p>
      <h1 className="my-3 text-3xl font-bold">Limited editions</h1>
      {enabled()?<p>One per member per edition. Checkout holds your item for up to 35 minutes. All prices in USD.</p>:<p>Checkout is closed. Previous purchases remain below.</p>}
    </header>
    {status&&<p role="status">{status==="held"?"Checkout paused. Resume or release your hold below.":status==="failed"?"Checkout could not be confirmed. Check your orders before retrying. Unlinked holds release automatically.":"This item is unavailable. Check for an existing order below."}</p>}
    {!member&&<Link className="underline" href={root}>Join this artist’s community to shop</Link>}
    {!access.allowed&&<Link className="block underline" href="/premium">Physical merchandise requires Premium</Link>}
    {!available.length&&<p>No editions available to you right now.</p>}
    <div className="grid gap-4 sm:grid-cols-2">{available.map(p=><article key={p.offer_id} className="space-y-3 rounded-3xl border border-white/15 bg-white/5 p-6">
      <EditionArt kind={p.kind}/>
      <progress className="w-full accent-amber-200" aria-label="Units available at page load" value={p.offer.inventory} max={p.units}/>
      {p.offer.inventory>0&&p.offer.inventory<=Math.ceil(p.units/10)&&<p>Final 10% available at last refresh</p>}
      <p className="text-xs uppercase tracking-widest text-amber-200">{p.kind} · {p.offer.inventory} of {p.units} left</p>
      <h2 className="break-words text-xl font-bold">{p.offer.title} · {usd(p.offer.price_cents)}</h2>
      <p className="whitespace-pre-wrap break-words">{p.contents}</p>
      {physical(p.kind)&&<p>US shipping included</p>}
      {p.event_at&&<p>Event · {new Date(p.event_at).toUTCString()}</p>}
      <p className="text-sm text-white/70">Ends {new Date(p.offer.ends_at).toUTCString()}</p>
      <SaleWindow initial={now} end={p.offer.ends_at}>
      {mine.some(o=>o.offer_id===p.offer_id)?"See your orders":!p.offer.inventory?"Sold out":!enabled()||!member?"Checkout unavailable":
        restricted(p.offer.title)&&!unlocked?<Link className="underline" href={root+"/challenges"}>Superfan access · Participate on 7 days in 90 to unlock</Link>:
        <form action={buy.bind(null,slug,p.offer_id)}><button className={button}>Continue to Stripe</button></form>}
      </SaleWindow>
    </article>)}</div>
    <h2 className="text-xl font-bold">Your orders</h2>
    {!mine.length&&<p>No orders yet.</p>}
    {mine.map(o=>{
      const p=products.find(item=>item.offer_id===o.offer_id);
      if(!p)return null;
      return <article key={o.id} className="space-y-3 rounded-2xl border border-white/20 p-5">
        <h3 className="font-semibold">{p.offer.title} · {o.state} · {usd(o.amount-o.refund)}</h3>
        <p className="break-all text-xs">Order {o.id}</p>
        {o.refund>0&&<p>Refunded {usd(o.refund)}</p>}
        {o.state==="held"&&(o.session_id?<div className="flex flex-wrap gap-3">
          <form action={resume.bind(null,slug,o.id,false)}><button className={button}>Check payment or resume</button></form>
          <form action={resume.bind(null,slug,o.id,true)}><button className="py-3 underline">Release hold</button></form>
        </div>:<p>Waiting for checkout confirmation.</p>)}
        {paidState(o)&&p.kind==="digital"&&<a className="inline-block rounded-full bg-cyan-100 px-4 py-2 text-black" href={root+"/store/download/"+o.id}>Download purchase</a>}
        {paidState(o)&&p.kind==="vip"&&<><p>{new Date(p.event_at!).toUTCString()}</p><p className="whitespace-pre-wrap break-words">{p.delivery}</p><p>{o.delivered_at?"Checked in":"Show your order number at check-in."}</p></>}
        {paidState(o)&&physical(p.kind)&&<p>{o.delivered_at?"Shipped":"Preparing for shipment"}</p>}
      </article>;
    })}
  </main>;
}
