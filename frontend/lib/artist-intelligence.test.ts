import { test } from "node:test";
import assert from "node:assert/strict";
import { artistMetrics, percent, type Sale } from "./artist-intelligence.ts";
const now = Date.parse("2026-12-14T00:00:00Z");
const at = (days:number)=>new Date(now-days*86400000).toISOString();
const fans = Array.from({length:7},(_,i)=>({id:String(i),city:i===5?"Small":"  Belmont ",home_region:"nc",is_internal:i===6,suspended:false}));
const members = fans.map(f=>({fan_id:f.id,joined_at:at(f.id==="0"?30:60)}));
const events = [1,2,31,39].map(n=>({fan_id:"0",created_at:at(n)})).concat([{fan_id:"1",created_at:at(60)},{fan_id:"6",created_at:at(3)}]).map(e => ({...e,source:"daily_checkin"}));
const sale:Sale={fan_id:"0",cents_spent:3000,offers:{category:"merch"},fulfilled_at:at(2)};
test("unique earners, internal exclusion, and adjacent time windows",()=>{
  const s=artistMetrics(members,fans,events,[],now,30)!;
  assert.deepEqual([s.members,s.joins,s.earlierJoins,s.active,s.previous,s.retained,s.dormant],[6,1,5,1,2,1,1]);
  assert.equal(artistMetrics(members,fans,events,[],now,90)?.joins,6);
});
test("distinct paid buyers, excluding other members, points and out-of-window orders",()=>{
  const s=artistMetrics(members,fans,events,[sale,sale,{...sale,cents_spent:0,fan_id:"1"},
    {...sale,fan_id:"99"},{...sale,fulfilled_at:at(31)},{...sale,offers:[{category:"ticket"}]}],now,30)!;
  assert.deepEqual([s.merchCents,s.merchBuyers,s.ticketCents,s.ticketBuyers],[6000,1,3000,1]);
});
test("markets suppress fewer than five members",()=>{
  assert.deepEqual(artistMetrics(members,fans,events,[],now,30)?.markets,[{name:"BELMONT, NC",members:5,active:1}]);
});
test("unknown denominator and partial reads",()=>{
  assert.equal(percent(0,0),"N/A");
  assert.equal(artistMetrics(members,[],events,[],now,30),null);
  assert.equal(artistMetrics([...members,members[0]],fans,events,[],now,30),null);
});

test("bulk awards cannot manufacture retention or a dormant audience",()=>{
  const awards = fans.flatMap(f=>[
    {fan_id:f.id,created_at:at(31),source:"badge"},
    {fan_id:f.id,created_at:at(1),source:"signup_bonus"},
  ]);
  const s=artistMetrics(members,fans,[...events,...awards],[],now,30)!;
  assert.deepEqual([s.active,s.previous,s.retained,s.dormant],[1,2,1,1]);
});
test("city-only profiles add to coverage diagnostics without inventing markets",()=>{
  const s=artistMetrics(members,fans.map(f=>({...f,home_region:null})),[],[],now,30)!;
  assert.deepEqual([s.located,s.cityOnly,s.markets.length],[0,6,0]);
});

test("tour markets conceal sparse buyers",()=>{
  const stats=artistMetrics(members,fans,events,[sale],now,30)!;
  assert.deepEqual(stats.tour,[{name:"BELMONT, NC",members:5,active:1,merch:null,ticket:0}]);
});

test("a fan who only votes is active, not dormant",()=>{
  const votes=[{fan_id:"2",created_at:at(40),source:"fan_vote"},{fan_id:"2",created_at:at(4),source:"fan_vote"}];
  const s=artistMetrics(members,fans,[...events,...votes],[],now,30)!;
  assert.deepEqual([s.active,s.previous,s.retained,s.dormant],[2,3,2,1]);
});
test("points outside the shared activity list do not count as activity",()=>{
  const other=["purchase","anniversary","admin_adjustment"].map(source=>({fan_id:"3",created_at:at(2),source}));
  assert.equal(artistMetrics(members,fans,[...events,...other],[],now,30)!.active,1);
});
test("suspended fans leave the roster, activity and markets",()=>{
  const roster=fans.map(f=>f.id==="0"?{...f,suspended:true}:f);
  const s=artistMetrics(members,roster,events,[sale],now,30)!;
  assert.deepEqual([s.members,s.active,s.previous,s.merchBuyers,s.markets.length],[5,0,1,0,0]);
});
