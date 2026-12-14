import {test} from "node:test";
import assert from "node:assert/strict";
import {checkoutReady,draft,paidState,profit,type Order,type Product} from "./store.ts";
const now=Date.parse("2026-12-14T00:00:00Z");
function setup(){
  const f=new FormData();
  for(const [k,v] of Object.entries({kind:"bundle",title:"Tour",contents:"Poster\nPin",units:"10",price:"15.05",cost:"3",fee:"0.50",fixed:"10",end:"2026-12-20T10:00"}))f.set(k,v);
  return f;
}
test("bundles require components, whole units and bounded USD prices",()=>{
  assert.equal(draft(setup(),now)?.price,1505);
  for(const [k,v] of Object.entries({contents:"One",units:"1.5",price:"15.001",end:"2026-12-01T10:00",fee:"-1"})){
    const f=setup();f.set(k,v);assert.equal(draft(f,now),null);
  }
});
test("VIP dates and instructions required",()=>{
  const f=setup();f.set("kind","vip");assert.equal(draft(f,now),null);
  f.set("instructions","Show order");f.set("event","2026-12-19T10:00");assert.equal(draft(f,now),null);
  f.set("event","2026-12-21T10:00");assert.ok(draft(f,now));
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
test("exclusive drafts carry a reserved badge and reject empty or manually tagged titles",()=>{
 const f=setup();assert.equal(restricted(draft(f,now)!.title),false);
 f.set("exclusive","on");assert.ok(restricted(draft(f,now)!.title));
 for(const title of ["","[superfan] Tour","x".repeat(90)]){f.set("title",title);assert.equal(draft(f,now),null)}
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
