import {test} from "node:test";
import assert from "node:assert/strict";
import {checkoutReady,draft,paidState,profit,type Order,type Product} from "./store.ts";
const now=Date.parse("2026-12-14T00:00:00Z");
function setup(){
  const f=new FormData();
  for(const [k,v] of Object.entries({kind:"bundle",title:"Tour",contents:"Poster\nPin",units:"10",price:"15.05",cost:"3",fee:"0.50",fixed:"10",end:"2026-12-20T10:00:00.000Z"}))f.set(k,v);
  return f;
}
test("bundles require components, whole units and bounded USD prices",()=>{
  assert.equal(draft(setup(),now)?.price,1505);
  for(const [k,v] of Object.entries({contents:"One",units:"1.5",price:"15.001",end:"2026-12-01T10:00:00.000Z",fee:"-1"})){
    const f=setup();f.set(k,v);assert.equal(draft(f,now),null);
  }
});
test("VIP dates and instructions required",()=>{
  const f=setup();f.set("kind","vip");assert.equal(draft(f,now),null);
  f.set("instructions","Show order");f.set("event","2026-12-19T10:00:00.000Z");assert.equal(draft(f,now),null);
  f.set("event","2026-12-21T10:00:00.000Z");assert.ok(draft(f,now));
});
test("checkout defaults off and separates environments",()=>{
  assert.equal(checkoutReady(undefined,"sk_live_x","secret","production"),false);
  assert.equal(checkoutReady("test","sk_live_x","secret","preview"),false);
  assert.equal(checkoutReady("live","sk_live_x","secret","preview"),false);
  assert.equal(checkoutReady("live","sk_live_x",undefined,"production"),false);
  assert.ok(checkoutReady("test","sk_test_x","secret","preview"));
  assert.ok(checkoutReady("live","sk_live_x","secret","production"));
});
test("profit excludes holds, separates artists and retains costs on refunds",()=>{
  const p={offer_id:"A",community_id:"one",cost:300,fee:50,fixed_cost:1000} as Product;
  const r={offer_id:"A",community_id:"one",amount:1500,refund:0,state:"fulfilled",paid_at:"today"} as Order;
  const refunded={...r,refund:1500};
  assert.equal(paidState(refunded),false);
  assert.equal(paidState({...r,state:"held"}),false);
  assert.deepEqual(profit(p,[r,refunded,{...r,community_id:"two"},{...r,paid_at:null}]),{gross:3000,refunds:1500,costs:1700,net:-200,count:2});
});

import {restricted} from "./store.ts";
import {channelsForOrders,margin,remaining,collection} from "./pilot.ts";
test("Superfan-only is a flag on the draft and leaves the title as typed", () => {
  const form = setup();
  assert.equal(draft(form, now)?.superfan_only, false);
  form.set("exclusive", "on");
  const item = draft(form, now);
  assert.equal(item?.superfan_only, true);
  assert.equal(item?.title, "Tour");
  for (const title of ["", "x".repeat(101)]) {
    form.set("title", title);
    assert.equal(draft(form, now), null);
  }
});
test("a product is open to everyone only when the flag is exactly false", () => {
  assert.equal(restricted({ superfan_only: false }), false);
  assert.equal(restricted({ superfan_only: true }), true);
  // A missing column or an unexpected value must never open a product up.
  for (const value of [undefined, null, "false", 0, ""]) {
    assert.equal(restricted({ superfan_only: value }), true, String(value));
  }
  assert.equal(restricted({}), true);
});
test("renaming a product does not change who can buy it", () => {
  const renamed = { superfan_only: true, title: "Tour" };
  const prefixed = { superfan_only: false, title: "[Superfan] Tour" };
  assert.equal(restricted(renamed), true);
  assert.equal(restricted(prefixed), false);
});
test("campaign totals exclude holds and other artists, retain refund costs and ignore future visits",()=>{
 const p={community_id:"A",offer_id:"1",cost:200,fee:50,fixed_cost:500} as Product;
 const o={community_id:"A",offer_id:"1",fan_id:"f",paid_at:"2026-01-02",created_at:"2026-01-01",amount:1000,refund:150} as Order;
 const v={fan_id:"f",channel:"concert",campaign:"tour",medium:"qr",visited_at:"2025-12-01"};
 const orders=[o,{...o,fan_id:"g",refund:1000},{...o,paid_at:null},{...o,community_id:"B"}];
 const report=channelsForOrders("A",[p],orders,[v,{...v,fan_id:"g",visited_at:"2026-01-03"}]);
 assert.deepEqual(report,[{label:"concert / tour / qr",count:1,revenue:850,contribution:600},{label:"Unattributed",count:1,revenue:0,contribution:-250}]);
 assert.equal(report.reduce((n,g)=>n+g.contribution,0)-p.fixed_cost,profit(p,orders).net);
 assert.equal(margin(-150,850),"-17.6%");assert.equal(margin(-500,0),"N/A");
});
test("sale closes at deadline and all concepts have positive illustrative contribution",()=>{
 assert.equal(remaining(new Date(now).toISOString(),now),"Closed");
 assert.equal(remaining(new Date(now+1).toISOString(),now),"0h 1m left");
 assert.equal(collection.length,3);
 for(const p of collection)assert.ok((p.price-p.cost-p.fee)*p.units>p.fixed);
});

import {phase,day,priority,outlook,type Edition} from "./demand.ts";
const edition={community_id:"a",offer_id:"id",kind:"digital",cost:100,fee:50,fixed_cost:500,early_access:true,preview_visible:false,offer:{active:true,starts_at:new Date(now).toISOString(),ends_at:new Date(now+2*day).toISOString(),inventory:1,price_cents:1000}} as Edition;
test("preview is opt-in, early sales end exactly at 24h and close at deadline",()=>{
 const draft={...edition,offer:{...edition.offer,active:false}};
 assert.equal(phase(draft,now),"hidden");
 assert.equal(phase({...draft,preview_visible:true},now),"preview");
 assert.equal(phase(edition,now-1),"upcoming");
 assert.equal(phase(edition,now),"early");
 assert.equal(phase(edition,now+day),"open");
 assert.equal(phase({...edition,early_access:false},now),"open");
 assert.equal(phase(edition,now+2*day),"hidden");
});
test("explicit wishlist saves outrank follows, past purchases and inferred interest",()=>{
 const past=new Set(["digital"]);
 assert.equal(priority(edition,new Set(["id"]),past,true),4);
 assert.equal(priority(edition,new Set(["digital"]),past,true),3);
 assert.equal(priority(edition,new Set(),past,true),2);
 assert.equal(priority(edition,new Set(),new Set(),true),1);
 assert.equal(priority(edition,new Set(),new Set(),false),0);
});
test("forecast caps stock, excludes captured and refunded fans, and separates artists",()=>{
 const signals=Array.from({length:10},(_,i)=>({fan_id:String(i),community_id:"a",target:"id"}));
 const paid={offer_id:"id",community_id:"a",paid_at:"now",amount:1000,refund:100,fan_id:"0"} as Order;
 const r=outlook(edition,[...signals,signals[0],{...signals[0],fan_id:"other",community_id:"b"}],[paid,{...paid,fan_id:"1",refund:1000},{...paid,community_id:"b"}],now);
 assert.equal(r.saved,10);
 assert.equal(r.converted,1);
 assert.equal(r.remaining,8);
 assert.equal(r.gross,900);
 assert.equal(r.contribution,100);
 assert.deepEqual(r.scenarios[1],{rate:25,units:1,revenue:1000,gain:850});
 assert.equal(outlook(edition,signals,[],now+2*day).scenarios[1].revenue,0);
});

test("sale times are kept as the exact instants the browser sent", () => {
  const form = setup();
  form.set("start", "2026-12-20T01:00:00.000Z");
  form.set("end", "2026-12-22T01:00:00.000Z");
  const item = draft(form, now);
  assert.equal(item?.start, "2026-12-20T01:00:00.000Z");
  assert.equal(item?.end, "2026-12-22T01:00:00.000Z");
});
test("a blank start means now, and a blank close is refused", () => {
  const form = setup();
  assert.equal(draft(form, now)?.start, new Date(now).toISOString());
  form.set("end", "");
  assert.equal(draft(form, now), null);
});
test("times with no zone or a malformed value are refused, never read as UTC", () => {
  for (const [key, value] of [
    ["end", "2026-12-20T10:00"],
    ["end", "next week"],
    ["start", "2026-12-15T10:00"],
    ["start", "soon"],
  ]) {
    const form = setup();
    form.set(key, value);
    assert.equal(draft(form, now), null, key + " " + value);
  }
  const vip = setup();
  vip.set("kind", "vip");
  vip.set("instructions", "Show order");
  vip.set("event", "2026-12-21T10:00");
  assert.equal(draft(vip, now), null);
});
