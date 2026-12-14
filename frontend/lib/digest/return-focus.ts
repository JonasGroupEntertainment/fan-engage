import type { LapsedClient } from "./lapsed-pass.ts";
import { pageAllIn } from "../supabase/page-all.ts";

export type Focus={kind:"release"|"show"|"exclusive";title:string};
type Row=Record<string,unknown>;
export function chooseFocus(posts:Row[],shows:Row[],now:number):Focus|undefined{
  const day=86400000;
  const stamp=(r:Row)=>Date.parse(String(r.scheduled_for??r.created_at));
  const title=(r:Row)=>String(r.title??"").replace(/\s+/g," ").trim().slice(0,100);
  const recent=posts.filter(r=>stamp(r)<=now && stamp(r)>=now-14*day && title(r))
    .sort((a,b)=>stamp(b)-stamp(a));
  const release=recent.find(r=>/\b(album|single|release|new music|new song|EP)\b/i.test(title(r)));
  if(release) return {kind:"release",title:title(release)};
  const start=(r:Row)=>Date.parse(String(r.starts_at??r.event_date));
  const show=shows.filter(r=>start(r)>now && start(r)<=now+30*day && title(r))
    .sort((a,b)=>start(a)-start(b))[0];
  if(show) return {kind:"show",title:title(show)};
  const exclusive=recent.find(r=>/\b(exclusive|fan.only|behind the scenes|members.only)\b/i.test(title(r)));
  if(exclusive) return {kind:"exclusive",title:title(exclusive)};
}

export async function returnFocus(admin:LapsedClient,slugs:string[],now:Date){
  const [posts,shows]=await Promise.all([
    pageAllIn<Row,string>(slugs,part=>admin.from("community_posts").select("artist_slug,title,created_at,scheduled_for")
      .in("artist_slug",part).eq("visibility","public").eq("moderation_status","safe").eq("kind","announcement")
      .gte("created_at",new Date(+now-14*86400000).toISOString()).order("id")),
    pageAllIn<Row,string>(slugs,part=>admin.from("artist_events").select("artist_slug,title,starts_at,event_date")
      .in("artist_slug",part).eq("active",true).eq("tier","public")
      .gte("event_date",now.toISOString().slice(0,10)).order("id"))
  ]);
  if(posts.error||shows.error) throw Error("Return content unavailable");
  const result=new Map<string,Focus>();
  for(const slug of slugs){
    const matches=(row:Row)=>row.artist_slug===slug;
    const focus=chooseFocus(posts.data.filter(matches),shows.data.filter(matches),+now);
    if(focus) result.set(slug,focus);
  }
  return result;
}
