import {test} from "node:test";
import assert from "node:assert/strict";
import {week,voteChoice,challengeProgress} from "./challenge-week.ts";
import {journey} from "./fan-growth.ts";
const now=new Date("2026-12-16T10:00:00Z");
const vote=(d:number)=>({vote_day:"2026-12-"+d,choice:0,created_at:"2026-12-"+d+"T08:00:00Z"});
test("reject stale ballots and invalid choices",()=>{
  assert.equal(voteChoice("0","2026-12-16",now),0);
  for(const value of ["3","-1","",null,{}, "00"]) assert.equal(voteChoice(value,"2026-12-16",now),null);
  assert.equal(voteChoice("1","2026-12-15",now),null);
});
test("UTC calendar crosses the year with a Monday start",()=>{
  assert.equal(week(new Date("2027-01-03T23:59:59Z")).start,"2026-12-28");
  assert.equal(week(new Date("2027-01-04T00:00:00Z")).start,"2027-01-04");
});
test("duplicates and prior weeks do not unlock, streaks carry across weeks",()=>{
  const votes=[13,14,15,15].map(vote);
  assert.deepEqual(challengeProgress(votes,now),{count:2,streak:3,complete:false,choice:undefined});
  assert.deepEqual(challengeProgress([...votes,vote(16)],now),{count:3,streak:4,complete:true,choice:0});
  assert.equal(challengeProgress([vote(13)],now).streak,0);
});
test("a poll and check-in on one day count once toward seven",()=>{
  const rows=[10,11,12,13,14,15,16].map(n=>({...vote(n),source:"fan_vote"}));
  assert.equal(journey([...rows,{...vote(10),source:"daily_checkin"}],+now).days,7);
  assert.equal(journey(rows,+now).stage,"Superfan");
});
