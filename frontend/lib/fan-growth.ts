import { isActiveSource } from "./active-participant.ts";

export const channels = ["instagram","tiktok","youtube","concert","other"];
export function validSource(channel:string,campaign:string,medium:string){
  return channels.includes(channel) && /^[a-z0-9_-]{1,48}$/.test(campaign) && ["link","qr"].includes(medium);
}
export const windowSeconds = 7*86400;
export function qualifies(visit:string,join:string,now:number){
  const start = Date.parse(visit), joined = Date.parse(join);
  return start <= joined && joined <= now && now-start < windowSeconds*1000;
}
// Staff rehearsals use campaign codes with this prefix. They are never real fan traffic.
export const TEST_CAMPAIGN_PREFIX = "pilot_qa_";
export function isTestCampaign(campaign: string): boolean {
  return campaign.startsWith(TEST_CAMPAIGN_PREFIX);
}
export function withoutTestCampaigns<T extends { campaign: string }>(rows: readonly T[]): T[] {
  return rows.filter((row) => !isTestCampaign(row.campaign));
}
export type Visit = {channel:string;campaign:string;medium:string;fan_id:string|null};
export function sources(rows:Visit[]){
  const groups = new Map<string,{label:string;visits:number;joins:number}>();
  for(const row of withoutTestCampaigns(rows)){
    const label=[row.channel,row.campaign,row.medium].join(" / ");
    const g=groups.get(label)??{label,visits:0,joins:0};
    g.visits++;
    if(row.fan_id) g.joins++;
    groups.set(label,g);
  }
  return [...groups.values()].sort((a,b)=>b.joins-a.joins||b.visits-a.visits);
}

export function journey(events:{source:string;created_at:string}[],now:number){
  const dates=new Set<string>();
  for(const e of events){
    const time=Date.parse(e.created_at);
    if(isActiveSource(e.source) && time>=now-90*86400000 && time<now)
      dates.add(new Date(time).toISOString().slice(0,10));
  }
  const days=dates.size;
  const steps=[{at:0,name:"Newcomer"},{at:1,name:"Participant"},{at:3,name:"Regular"},{at:7,name:"Superfan"}];
  const next=steps.find(s=>s.at>days);
  const stage=steps.filter(s=>s.at<=days).pop()!.name;
  return {days,stage,next};
}
