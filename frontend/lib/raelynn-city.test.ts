import { test } from "node:test";
import assert from "node:assert/strict";
import { cityUpdate,campaignOptions } from "./raelynn-city.ts";

test("city updates write only location and never guess unknown coordinates",()=>{
  const known=cityUpdate(" Nashville ","tn")!;
  assert.equal(known.home_region,"TN");
  assert.ok(known.home_lat && known.home_lng);
  assert.deepEqual(cityUpdate("Quiet  Hollow","NC"),{city:"Quiet Hollow",home_region:"NC",home_lat:null,home_lng:null});
});
test("reject missing, oversized, street address and unrecognized state input",()=>{
  for(const value of ["","   ","x".repeat(81),"123 Test Road","Austin, TX",null]) assert.equal(cityUpdate(value,"TX"),null);
  assert.equal(cityUpdate("Austin","XX"),null);
  assert.equal(cityUpdate("Nashville",null),null);
});
test("city and email are independent, respect recorded opt-outs and legacy flags",()=>{
  const fan={city:"Belmont",home_region:null,email_opted_in:false,email_consent_at:null};
  assert.deepEqual(campaignOptions(fan),{location:true,email:true});
  assert.deepEqual(campaignOptions({...fan,home_region:"NC"}),{location:false,email:true});
  assert.equal(campaignOptions({...fan,email_consent_at:"2026-01-01"}).email,false);
  assert.equal(campaignOptions({...fan,email_opted_in:true}).email,false);
});