import {test} from "node:test";
import assert from "node:assert/strict";
import {parseOrder,period,rankingInput,recommendations,validSnapshot} from "./growth-advisor.ts";

const s={members:120,active:9,previous:12,retained:5,repeat:2,voters:3,consent:4,located:0,
  visits:12,joins:1,joined:2,best:null,market:null};

test("previous full Monday to Sunday UTC including year change",()=>{
  assert.deepEqual(period(new Date("2027-01-03T23:59:59Z")),{boundary:"2026-12-28",start:"2026-12-21",end:"2026-12-27",prior:"2026-12-14"});
  assert.equal(period(new Date("2027-01-04T00:00:00Z")).start,"2026-12-28");
});
test("inconsistent and missing counts are withheld",()=>{
  assert.ok(validSnapshot(s));
  for(const bad of [null,{...s,joins:15},{...s,retained:10},{...s,active:NaN},{...s,market:{market:"Test",members:4,engaged:1}}]) assert.equal(validSnapshot(bad),false);
});
test("five evidence-backed actions and specific guidance for sparse data",()=>{
  const ideas=recommendations(s);
  assert.equal(ideas[0].id,"permission");
  assert.equal(ideas.length,5);
  assert.ok(ideas.every(i=>i.evidence&&i.measure&&i.draft));
  assert.match(ideas.find(i=>i.id==="markets")!.action,/voluntarily/);
  assert.equal(recommendations({...s,members:0}).length,0);
});
test("strict provider order, no missing, duplicate or invented action",()=>{
  const ids=recommendations(s).map(i=>i.id);
  assert.deepEqual(parseOrder(JSON.stringify({order:ids}),ids),ids);
  for(const order of [ids.slice(1),[...ids.slice(1),ids[1]],[...ids.slice(1),"publish"]]) assert.equal(parseOrder(JSON.stringify({order}),ids),null);
  assert.equal(parseOrder("not JSON",ids),null);
});
test("only numeric aggregates reach ranking",()=>{
  const data=rankingInput({...s,best:"private",market:{market:"hidden",members:6,engaged:1}});
  assert.ok(Object.values(data).every(n=>typeof n==="number"));
  assert.equal(data.marketMembers,6);
});
