import {test} from "node:test";
import assert from "node:assert/strict";
import {parseOrder,period,rankingInput,recommendations,validSnapshot,SMALL_SAMPLE_GUIDANCE} from "./growth-advisor.ts";
import {MIN_RATE_SAMPLE} from "./rate.ts";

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
const quiet={members:40,consent:10,located:0,joined:0,active:20,previous:20,retained:20,repeat:20,voters:20,
  visits:20,joins:5,best:null,market:null};
const scoreOf=(snapshot:typeof quiet,id:string)=>recommendations(snapshot).find(i=>i.id===id)!.score;
test("one of two fans not returning does not push the return idea to the top",()=>{
  const tiny={...quiet,previous:2,retained:1};
  assert.equal(scoreOf(tiny,"return"),scoreOf(quiet,"return"));
  assert.notEqual(recommendations(tiny)[0].id,"return");
  assert.match(recommendations(tiny).find(i=>i.id==="return")!.evidence,/1 of 2 .*Too few fans for a rate yet/);
  assert.equal(scoreOf({...quiet,previous:MIN_RATE_SAMPLE,retained:2},"return"),86);
});
test("a tiny roster does not trigger the low-consent priority",()=>{
  const tiny={...quiet,members:3,consent:0,active:3,previous:3,retained:3,repeat:3,voters:3};
  assert.equal(scoreOf(tiny,"permission"),scoreOf(quiet,"permission"));
  assert.equal(scoreOf({...quiet,consent:3},"permission"),94);
});
test("activation and acquisition rates also wait for the floor",()=>{
  assert.equal(scoreOf({...quiet,active:2,previous:2,retained:2,repeat:0,voters:2},"activation"),scoreOf(quiet,"activation"));
  assert.equal(scoreOf({...quiet,repeat:5},"activation"),90);
  assert.equal(scoreOf({...quiet,active:0,previous:0,retained:0,repeat:0,voters:0},"activation"),100);
  assert.equal(scoreOf({...quiet,visits:3,joins:0},"acquisition"),scoreOf(quiet,"acquisition"));
  assert.equal(scoreOf({...quiet,visits:20,joins:0},"acquisition"),89);
});
test("ranking guidance names the same floor",()=>{
  assert.match(SMALL_SAMPLE_GUIDANCE,new RegExp("fewer than "+MIN_RATE_SAMPLE+"\\b"));
});
