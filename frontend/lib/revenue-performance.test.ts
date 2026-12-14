import {test} from "node:test";
import assert from "node:assert/strict";
import {money,offerStatus,demand,goals,renderBrief,nextTest,type Sales} from "./revenue-performance.ts";
const s:Sales={offers:1,sales:1250,previous:0,merch:0,tickets:1250,buyers:1,campaigns:[],markets:[]};
test("whole USD goals are bounded and stored as cents",()=>{
  assert.deepEqual(goals(["2","3","125"]),{joins:2,repeats:3,sales_cents:12500});
  for(const v of ["0","-1","2.5","1e5","100000001",null])assert.equal(goals(["2","3",v]),null);
  assert.equal(money(1250),"$12.50");
});
test("sparse markets suppressed and private buyers do not affect rankings",()=>{
  const m={market:"A",members:5,active:1,buyers:null};
  const result=demand([m,{...m,market:"B",members:4},{...m,market:"C",buyers:5}]);
  assert.deepEqual(result.map(r=>r.score),[32,7]);
});
test("do not promote provisional sales as proven performance",()=>{
  const c={channel:"concert",medium:"qr",campaign:"show",visits:2,joins:1,cents:1250,buyers:1,provisional:true};
  assert.match(nextTest(s),/two tracked/);
  assert.match(nextTest({...s,campaigns:[c]}),/30 days/);
  assert.match(nextTest({...s,campaigns:[{...c,provisional:false}]}),/Repeat show/);
});
test("brief describes source and escapes markup without combining attribution and weekly sales",()=>{
  const msg=renderBrief("2026-12-07","2026-12-13",[{name:"<Artist>",joined:2,active:3,repeat:1,priority:"Invite",ai:false,goals:null,sales:s}],"https://example.org");
  assert.match(msg.text,/Rule-based priority/);
  assert.match(msg.text,/Fulfilled sales \$12.50/);
  assert.ok(msg.html.includes("&lt;Artist&gt;")&&!msg.html.includes("<Artist>"));
});
test("no offer is distinguished from lack of demand",()=>{
  assert.match(offerStatus({...s,offers:0}),/No active paid offer/);
  assert.match(nextTest({...s,offers:0}),/after launch/);
  assert.match(offerStatus({...s,offers:null}),/could not be verified/);
});