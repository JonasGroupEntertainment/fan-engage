import Ambassador from "./ambassador";
import {crewLink,type Board as CrewBoard} from "@/lib/artist-invites";
import Link from "next/link";
import { APP_URL } from "@/lib/app-url";
import { buildInviteLink } from "@/lib/onboarding/artist-param";
import { readReport } from "@/lib/read-report";
import { journey } from "@/lib/fan-growth";
import { withVoteSource } from "@/lib/active-participant";
import { challengeAccess } from "@/lib/challenge-access";
import { challengeProgress,week,type Board,type Vote } from "@/lib/challenge-week";
import Collectible from "./collectible";
import { vote } from "./actions";

export const dynamic="force-dynamic";
export const metadata={title:"Daily fan challenges"};
const panel="rounded-3xl border border-white/15 bg-white/5 p-5 space-y-3";
export default async function Challenges({params,searchParams}:{
  params:Promise<{slug:string}>;searchParams:Promise<{status?:string}>
}){
  const {slug}=await params;
  const {status}=await searchParams;
  const {db,id,fan,name,root}=await challengeAccess(slug);
  const now=new Date();
  const {today,start,question,answers,index}=week(now);
  const cutoff=new Date(+now-90*86400000).toISOString();
  const [history,ledger,report]=await Promise.all([
    readReport<Vote>((a,b)=>db.from("artist_daily_votes").select("vote_day,choice,created_at",{count:"exact"})
      .eq("community_id",slug).eq("fan_id",id).lte("vote_day",today).order("vote_day").range(a,b)),
    readReport<{created_at:string;source:string}>((a,b)=>db.from("points_ledger").select("created_at,source",{count:"exact"})
      .eq("community_id",slug).eq("fan_id",id).gt("delta",0).gte("created_at",cutoff).lt("created_at",now.toISOString()).order("id").range(a,b)),
    db.rpc("artist_challenge_report",{artist_key:slug,as_of:today})
  ]);
  if(!history||!ledger) return <main className="p-8">Progress unavailable. Please refresh before voting.</main>;
  const board=report.data as Board|null;
  const {count,streak,choice,complete}=challengeProgress(history,now);
  const {days,stage}=journey([...ledger,...withVoteSource(history)],+now);
  const referral=ledger.some(e=>e.source==="referral" && e.created_at.slice(0,10)>=start);
  const unlocked=complete||days>=7;
  const note=unlocked?await db.from("artist_challenge_notes").select("body").eq("community_id",slug).maybeSingle():null;
  const invites=fan.referral_code?buildInviteLink({origin:APP_URL,code:fan.referral_code,artistSlug:slug}):null;
  const eligible=!!fan.referral_code&&!fan.is_internal;
  const crew=eligible?await db.from("artist_ambassadors").select("token").eq("community_id",slug).eq("fan_id",id).maybeSingle():null;
  const token=crew?.data?.token;
  const rank=token?await db.rpc("artist_ambassador_rank",{artist_key:slug,viewer:id}):null;
  const shareUrl=token?crewLink(APP_URL,slug,token):APP_URL+root;
  const total=board?.today.reduce((a,b)=>a+b,0)??0;
  return <main className="mx-auto max-w-2xl space-y-5 px-4 py-10 text-white">
    <Link className="text-sm text-cyan-200" href={root+"/community"}>← {name} community</Link>
    <section className="space-y-5 rounded-3xl border border-rose-200/25 bg-gradient-to-br from-[#51234d] via-[#281944] to-[#101932] p-6">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-200">{name} · Daily fan vote</p>
      <h1 className="text-3xl font-bold">{question}</h1>
      {status==="error" && <p role="alert">Your vote couldn’t be saved. Please try again.</p>}
      {status==="refresh" && <p role="status">The question changed. Choose again below.</p>}
      {choice===undefined?<form action={vote.bind(null,slug)} className="grid gap-3">
        <input type="hidden" name="day" value={today}/>
        {answers.map((answer,i)=><button key={answer} name="choice" value={i}
          className="rounded-2xl border border-white/25 bg-white/10 p-4 text-left font-semibold hover:bg-white/20">
          <span className="mr-3 text-amber-200">{String.fromCharCode(65+i)}</span>{answer}</button>)}
      </form>:<div role="status" className="space-y-2">
        <p className="font-bold text-amber-200">Your pick · {answers[choice]}</p>
        {board && total>=5?answers.map((answer,i)=><div key={answer}>
          <p>{answer} · {Math.round(100*board.today[i]/total)}%</p>
          <progress className="w-full accent-amber-200" max={total} value={board.today[i]}/>
        </div>):<p>{board?"Results appear after five eligible votes.":"Results temporarily unavailable."}</p>}
      </div>}
      <p className="text-sm text-white/80">One final pick per UTC day. Counts toward superfan progress without awarding points. {fan.is_internal?"Staff votes are excluded from group results.":""}</p>
    </section>
    <section className={panel}>
      <h2 className="text-xl font-bold">Three days this week</h2>
      <p>{count} of 3 days {complete?"· Completed":""} · {streak} day streak · {stage}</p>
      <div className="grid grid-cols-7 gap-1">{["Mo","Tu","We","Th","Fr","Sa","Su"].map((label,i)=>{
        const hit=history.some(v=>v.vote_day===new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10));
        return <div key={label} className={"rounded-xl py-3 text-center text-sm "+(hit?"bg-amber-200 text-black":i===index?"border border-amber-200":"bg-white/10")}>{label}<br/>{hit?"✓":"·"}</div>;
      })}</div>
      <p className="text-sm text-white/75">New edition every Monday at 00:00 UTC. Vote on three days in a week or reach seven active days in 90 days to unlock the current edition. Save it before the week changes.</p>
      {unlocked?<><Collectible url={shareUrl} artist={name} start={start} edition={days>=7?"Superfan":"Weekly fan"}/>
        {note?.error?<p>Couldn’t load the artist note. Try again later.</p>:note?.data && <aside className="whitespace-pre-wrap break-words rounded-xl bg-white/10 p-4"><h3 className="font-semibold">From the {name} team</h3>{note.data.body}</aside>}</>:
        <p className="text-amber-200">{count+6-index+(choice===undefined?1:0)<3?"Start a fresh weekly run on Monday.":"Weekly collectible locked"} · {days}/7 superfan days</p>}
      <Link className="inline-block text-cyan-200 underline" href="/me/card">View my fan card</Link>
    </section>
    {(status==="crew"||crew?.error)&&<p role="alert">Ambassador enrollment unavailable. Please try again later.</p>}
    {eligible&&!crew?.error&&<Ambassador slug={slug} name={name} token={token??null} board={(rank?.data??null) as CrewBoard|null}/>}
    <section className={panel}>
      <h2 className="text-xl font-bold">Bring a friend</h2>
      <p>{referral?"Referral milestone reached this week!":"Earn a referral credit for "+name+" this week when a friend joins through your invite."}</p>
      {invites?<label className="block text-sm">Standard invite · Separate from the ambassador contest<input className="mt-2 w-full rounded-xl bg-black/40 p-3" readOnly value={invites}/></label>:<Link href="/referrals" className="underline">See referral options</Link>}
    </section>
    <section className={panel}>
      <h2 className="text-xl font-bold">City challenge · This week</h2>
      <p className="text-sm text-white/75">Each daily vote adds one to your current home market. Top ten markets with five or more distinct participating fans appear here.</p>
      {!board?<p>Standings unavailable.</p>:!board.cities.length?<p>No qualifying cities yet.</p>:board.cities.map(c=>
        <p key={c.market} className="flex justify-between gap-3 border-t border-white/10 pt-2"><strong className="break-all">{c.market}</strong><span>{c.score} votes</span></p>)}
      <Link href="/me/profile" className="inline-block text-cyan-200 underline">Update optional city and state</Link>
    </section>
  </main>;
}
