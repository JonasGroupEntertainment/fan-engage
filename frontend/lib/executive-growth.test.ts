import {test} from "node:test";
import assert from "node:assert/strict";
import {allowedArtists,briefing} from "./executive-growth.ts";
import {responseOrder,providerFailure,failureMessage} from "./advisor-response.ts";
const s={members:40,consent:1,located:0,joined:2,active:3,previous:4,retained:2,repeat:0,visits:2,joins:1,voters:0,best:null,market:null};
const entry={slug:"a",name:"One",s,ai:true,priority:"Test",action:"Test",measure:"Test",baseline:0};
test("only authorized artists enter the briefing",()=>{
  const rows=[entry,{...entry,slug:"b"}];
  assert.deepEqual(allowedArtists(rows,{isSuperAdmin:false,communities:["a"]}),[entry]);
  assert.equal(allowedArtists(rows,{isSuperAdmin:false,communities:[]}).length,0);
  assert.equal(allowedArtists(rows,{isSuperAdmin:true,communities:[]}).length,2);
});
test("roster totals preserve denominators and direction",()=>{
  const b=briefing([entry,{...entry,slug:"b",ai:false,s:{...s,previous:1,retained:1}}]);
  assert.deepEqual([b.rise?.slug,b.fall?.slug,b.ai,b.previous,b.retained,b.members],["b","a",1,5,3,80]);
  assert.equal(briefing([]).rise,undefined);
});
test("accept constrained ranking and reject invented or duplicate IDs",()=>{
  const ids=["activation","permission","acquisition","return","markets"];
  const body=(order:string[])=>({content:[{type:"tool_use",name:"rank_actions",input:{order}}]});
  assert.deepEqual(responseOrder(body(ids),ids),ids);
  assert.equal(responseOrder(body([...ids.slice(1),"return"]),ids),null);
  assert.equal(responseOrder(body([...ids.slice(1),"bogus"]),ids),null);
  assert.deepEqual(responseOrder({content:[{type:"text",text:JSON.stringify({order:ids})}]},ids),ids);
});
test("errors expose safe categories only",()=>{
  assert.equal(providerFailure(400,"Your credit balance is too low"),"credits");
  assert.equal(providerFailure(401,""),"auth");
  assert.equal(providerFailure(429,""),"busy");
  assert.equal(failureMessage("__proto__"),failureMessage("junk"));
});
