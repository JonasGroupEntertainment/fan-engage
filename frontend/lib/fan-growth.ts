export const channels = ["instagram","tiktok","youtube","concert","other"];
export function validSource(channel:string,campaign:string,medium:string){
  return channels.includes(channel) && /^[a-z0-9_-]{1,48}$/.test(campaign) && ["link","qr"].includes(medium);
}
export const windowSeconds = 7*86400;
export function qualifies(visit:string,join:string,now:number){
  const start = Date.parse(visit), joined = Date.parse(join);
  return start <= joined && joined <= now && now-start < windowSeconds*1000;
}
export type Visit = {channel:string;campaign:string;medium:string;fan_id:string|null};
export function sources(rows:Visit[]){
  const groups = new Map<string,{label:string;visits:number;joins:number}>();
  for(const row of rows){
    const label=[row.channel,row.campaign,row.medium].join(" / ");
    const g=groups.get(label)??{label,visits:0,joins:0};
    g.visits++;
    if(row.fan_id) g.joins++;
    groups.set(label,g);
  }
  return [...groups.values()].sort((a,b)=>b.joins-a.joins||b.visits-a.visits);
}
