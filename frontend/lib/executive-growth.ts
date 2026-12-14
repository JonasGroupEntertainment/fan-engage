import type {Snapshot} from "./growth-advisor.ts";
export type Entry={slug:string;name:string;s:Snapshot;ai:boolean;priority:string;action:string;measure:string;baseline:number};
export function allowedArtists<T extends {slug:string}>(artists:T[],scope:{isSuperAdmin:boolean;communities:string[]}){
  return artists.filter(a=>scope.isSuperAdmin||scope.communities.includes(a.slug));
}
export function briefing(rows:Entry[]){
  const total=(key:"members"|"active"|"previous"|"retained"|"joined"|"repeat"|"consent"|"located"|"visits"|"joins")=>
    rows.reduce((sum,r)=>sum+r.s[key],0);
  const delta=(r:Entry)=>r.s.active-r.s.previous;
  const sorted=[...rows].sort((a,b)=>delta(b)-delta(a)||a.name.localeCompare(b.name));
  const rise=sorted.find(r=>delta(r)>0);
  const fall=[...sorted].reverse().find(r=>delta(r)<0);
  return {sorted,rise,fall,members:total("members"),active:total("active"),previous:total("previous"),
    retained:total("retained"),joined:total("joined"),repeat:total("repeat"),consent:total("consent"),
    located:total("located"),visits:total("visits"),joins:total("joins"),ai:rows.filter(r=>r.ai).length};
}
