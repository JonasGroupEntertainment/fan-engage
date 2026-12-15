import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {journey,qualifies,validSource,sources,TEST_CAMPAIGN_PREFIX,isTestCampaign,withoutTestCampaigns} from "./fan-growth.ts";
import {chooseFocus} from "./digest/return-focus.ts";
import {buildLapsedEmail} from "./digest/lapsed-email.ts";
const now=Date.parse("2026-12-14T12:00:00Z");
const at=(n:number)=>new Date(now-n*86400000).toISOString();
test("campaign codes and attribution window",()=>{
  assert.ok(validSource("concert","belmont-1","qr"));
  assert.ok(!validSource("instagram","bad@email","link"));
  assert.ok(!validSource("random","show","link"));
  assert.ok(qualifies(at(6),at(2),now));
  assert.ok(!qualifies(at(7),at(1),now));
  assert.ok(!qualifies(at(1),at(2),now));
  const v={channel:"concert",campaign:"one",medium:"qr",fan_id:null};
  assert.deepEqual(sources([v,{...v,fan_id:"a"},{...v,medium:"link"}]).map(r=>[r.visits,r.joins]),[[2,1],[1,0]]);
});
test("distinct fan actions only, rolling window",()=>{
  const rows=[1,1,2,3,4,5,6,99].map(n=>({source:"challenge",created_at:at(n)}));
  assert.equal(journey([...rows,{source:"anniversary",created_at:at(7)}],now).days,6);
  assert.equal(journey([...rows,{source:"daily_checkin",created_at:at(7)}],now).stage,"Superfan");
});
test("public content timing and safe event CTA",()=>{
  const post={title:"New single",created_at:at(3)};
  const shows=[{title:"<Live>",starts_at:at(-4)}];
  assert.equal(chooseFocus([post],shows,now)?.kind,"release");
  assert.equal(chooseFocus([{...post,title:"Exclusive"}],[],now)?.kind,"exclusive");
  assert.equal(chooseFocus([{...post,created_at:at(15)}],[],now),undefined);
  const focus=chooseFocus([{...post,scheduled_for:at(-1)}],shows,now);
  assert.equal(focus?.kind,"show");
  const mail=buildLapsedEmail({focus,artistSlug:"one",artistName:"One",firstName:"Fan",daysSinceActivity:20,baseHref:"https://example.org"});
  assert.match(mail.html,/&lt;Live&gt;/);
  assert.equal(mail.ctaPath,"/artists/one/events");
});
test("test campaigns are left out of acquisition reporting",()=>{
  const visit={channel:"instagram",campaign:"spring",medium:"link",fan_id:"a"};
  const trial={...visit,campaign:TEST_CAMPAIGN_PREFIX+"sample"};
  assert.equal(TEST_CAMPAIGN_PREFIX,"pilot_qa_");
  assert.ok(isTestCampaign(trial.campaign));
  assert.ok(!isTestCampaign("pilot-qa-real"));
  const rows=[visit,trial];
  assert.deepEqual(withoutTestCampaigns(rows),[visit]);
  assert.equal(rows.length,2);
  assert.deepEqual(sources(rows),[{label:"instagram / spring / link",visits:1,joins:1}]);
});
test("the funnel removes test campaigns from the source sales rows",()=>{
  const page=readFileSync(new URL("../app/admin/analytics/[communityId]/intelligence/funnel.tsx",import.meta.url),"utf8");
  assert.match(page,/withoutTestCampaigns\(report\.data/);
});
