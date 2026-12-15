import {MIN_RATE_SAMPLE,hasRateSample,tooFewNote} from "./rate.ts";

// Sent with the ranking request so the model applies the same floor as the rule-based order.
export const SMALL_SAMPLE_GUIDANCE="Treat any ratio with fewer than "+MIN_RATE_SAMPLE+" in its denominator as too small to judge.";
// Added to an idea's evidence when its counts are too small to support a rate.
function smallSampleNote(total:number,unit="fans"){
  return total>0&&!hasRateSample(total)?" "+tooFewNote(unit)+".":"";
}
export type Snapshot={
  members:number;consent:number;located:number;joined:number;active:number;previous:number;
  retained:number;repeat:number;visits:number;joins:number;voters:number;best:string|null;
  market:{market:string;members:number;engaged:number}|null;
};
export function period(now=new Date()){
  const monday=+now-((now.getUTCDay()+6)%7)*86400000;
  const date=(days:number)=>new Date(monday-days*86400000).toISOString().slice(0,10);
  return {boundary:date(0),start:date(7),end:date(1),prior:date(14)};
}
export function validSnapshot(s:Snapshot|null):s is Snapshot{
  if(!s) return false;
  const values=[s.members,s.consent,s.located,s.joined,s.active,s.previous,s.retained,s.repeat,s.visits,s.joins,s.voters];
  return values.every(n=>Number.isSafeInteger(n)&&n>=0)
    && Math.max(s.consent,s.located,s.joined,s.active,s.previous)<=s.members
    && s.retained<=Math.min(s.active,s.previous) && s.repeat<=s.active && s.voters<=s.active
    && s.joins<=s.visits && (!s.market || (s.market.members>=5 && s.market.members<=s.located && s.market.engaged<=s.market.members));
}
export function recommendations(s:Snapshot){
  if(!s.members) return [];
  const lost=s.previous-s.retained;
  const market=s.market;
  const ideas=[
    {id:"activation",score:s.active===0?100:hasRateSample(s.active)&&s.repeat*2<s.active?90:46,
      title:"Turn one visit into a weekly habit",evidence:s.repeat+" of "+s.active+" active members participated on multiple days. "+s.voters+" voted."+smallSampleNote(s.active),
      action:"Feature the daily vote on Monday and remind fans in the community on Wednesday. Preview the three-day collectible.",
      draft:"What should we play next? Make your pick in the daily vote. Vote on three days this week to unlock your collectible.",
      measure:"Members active on two or more days",baseline:s.repeat},
    {id:"permission",score:hasRateSample(s.members)&&s.consent*10<s.members?94:38,
      title:"Invite fans to choose artist emails",evidence:s.consent+" of "+s.members+" current members have a recorded email opt-in."+smallSampleNote(s.members),
      action:"Explain the benefits in the community and link to Email settings. Keep enrollment optional and separate from rewards.",
      draft:"Want artist news and show updates in your inbox? Choose marketing email in your notification settings whenever you like.",
      measure:"Current recorded opt-ins",baseline:s.consent},
    {id:"markets",score:!market?82:market.engaged>=5?78:44,
      title:market?"Test interest in "+market.market:"Build a clearer tour map",
      evidence:market?market.members+" members in this market, "+market.engaged+" active last week.":s.located+" complete locations. No market has five members with a matching city and region.",
      action:market?"Ask about interest in a local show before making routing decisions. Compare participation with other markets.":"Ask fans in the app to add city and state voluntarily. Avoid booking decisions until markets have enough participation.",
      draft:market?"Would you come to a show in "+market.market+"? Tell us which night works best.":"Where should we play next? Add your home city and state in Edit profile to help us plan future stops.",
      measure:"Members with city and region",baseline:s.located},
    {id:"return",score:hasRateSample(s.previous)&&lost*2>=s.previous?86:35,
      title:"Give returning fans a reason to come back",evidence:s.retained+" of "+s.previous+" previous active members returned. "+lost+" did not."+smallSampleNote(s.previous),
      action:"Post a behind-the-scenes question in the community. Follow up with the answer later in the week.",
      draft:"Which part of putting on a show would you like to see up close? Leave your question here.",
      measure:"Members active in consecutive weeks",baseline:s.retained},
    {id:"acquisition",score:s.visits===0?75:hasRateSample(s.visits)&&s.joins===0?89:55,
      title:s.best?"Repeat the leading placement":"Test two tracked invitations",
      evidence:s.visits+" tracked visits and "+s.joins+" attributed joins from those visits."+(s.best?" Most joins from "+s.best+".":"")+smallSampleNote(s.visits,"visits"),
      action:"Compare two channel links with the same invitation. Allow seven days for joins before comparing conversion.",
      draft:"Join the fan community and cast your first daily vote. Which song belongs in the encore?",
      measure:"Attributed joins by visit week",baseline:s.joins}
  ];
  return ideas.sort((a,b)=>b.score-a.score);
}
export function rankingInput(s:Snapshot){
  const {members,consent,located,joined,active,previous,retained,repeat,visits,joins,voters}=s;
  return {members,consent,located,joined,active,previous,retained,repeat,visits,joins,voters,
    marketMembers:s.market?.members??0,marketActive:s.market?.engaged??0};
}
export function validOrder(order:unknown,allowed:string[]):order is string[]{
  return Array.isArray(order)&&order.length===allowed.length&&new Set(order).size===allowed.length&&
    order.every(id=>typeof id==="string"&&allowed.includes(id));
}
export function parseOrder(text:string,ids:string[]){
  try{
    const order=JSON.parse(text.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi,"")).order;
    return validOrder(order,ids)?order:null;
  }catch{return null;}
}
