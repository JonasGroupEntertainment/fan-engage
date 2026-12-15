import {authorizeAdmin} from "@/lib/admin-guard";
import {ANALYTICS_ACTION_MIN_ROLE} from "@/lib/analytics-action-roles";
import {createAdminClient} from "@/lib/supabase/admin";
import {week,type Board} from "@/lib/challenge-week";
import {percent} from "@/lib/artist-intelligence";
import {redirect,notFound} from "next/navigation";
import {revalidatePath} from "next/cache";

async function saveNote(slug:string,form:FormData){
  "use server";
  const guard=await authorizeAdmin({communityId:slug, minRole: ANALYTICS_ACTION_MIN_ROLE.publishChallengeNote});
  if(!guard.ok) notFound();
  const table=createAdminClient().from("artist_challenge_notes");
  const path="/admin/analytics/"+encodeURIComponent(slug)+"/intelligence";
  const body=String(form.get("note")??"").trim();
  const remove=form.get("intent")==="remove";
  const days=form.get("days")==="90"?90:30;
  const url=path+"?days="+days+"&note=";
  if(!remove && (!body||body.length>1500)) redirect(url+"invalid#challenges");
  const {error}=remove?await table.delete().eq("community_id",slug):
    await table.upsert({community_id:slug,body},{onConflict:"community_id"});
  if(error) redirect(url+"error#challenges");
  revalidatePath(path);
  revalidatePath("/artists/"+encodeURIComponent(slug)+"/challenges");
  redirect(url+(remove?"removed":"published")+"#challenges");
}

function NoteReadOnly({body}:{body?:string}){
  return <>
    <p className="whitespace-pre-wrap rounded-xl bg-black/40 p-3">{body||"No note published."}</p>
    <p className="text-xs text-white/75">Your role can view this note. Publishing needs an editor, admin or owner.</p>
  </>;
}

export default async function ChallengeReport({slug,status,days,canPublish}:{slug:string;status?:string;days:number;canPublish:boolean}){
  const db=createAdminClient();
  const {today,start,question,answers}=week(new Date());
  const [report,note]=await Promise.all([
    db.rpc("artist_challenge_report",{artist_key:slug,as_of:today}),
    db.from("artist_challenge_notes").select("body").eq("community_id",slug).maybeSingle()
  ]);
  const b=report.data as Board|null;
  return <section id="challenges" className="space-y-4 rounded-3xl border border-amber-200/25 bg-gradient-to-br from-purple-950 to-slate-950 p-5 text-sm">
    <h2 className="text-xl font-semibold">Fan challenges · Week of {start}</h2>
    <p>Monday through Sunday UTC, independent of the reporting period. Active members excluding staff and suspended accounts.</p>
    {!b?<p>Challenge metrics unavailable.</p>:<>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Voters",b.players+" / "+b.members,percent(b.players,b.members)+" activation"],
          ["Returning voters",b.repeaters,"2+ days"],
          ["Weekly finishers",b.finishers,percent(b.finishers,b.players)+" of voters"],
          ["Referrers",b.referrers,"Credited this week"]
        ].map(([label,value,sub])=><div key={label} className="rounded-xl bg-black/20 p-3">
          <p>{label}</p><strong className="text-xl">{value}</strong><p>{sub}</p>
        </div>)}
      </div>
      <h3 className="font-bold">Today · {question}</h3>
      <p>{answers.map((a,i)=>a+" ("+b.today[i]+")").join(" · ")}</p>
      <h3 className="font-bold">Leading cities · Minimum five voters</h3>
      {!b.cities.length?"No qualifying cities yet.":b.cities.map(c=><p key={c.market}>{c.market} · {c.voters} fans · {c.score} votes</p>)}
    </>}
    <h3 className="border-t border-white/15 pt-4 font-bold">Exclusive artist note</h3>
    <p>Visible immediately to this artist’s weekly finishers and current superfans. Stays available until replaced or removed. Plain text only.</p>
    {status && <p role="status">{status==="published"?"Published.":status==="removed"?"Removed.":status==="invalid"?"Use 1 to 1,500 characters.":"Save failed. Try again."}</p>}
    {note.error?<p>Note unavailable.</p>:!canPublish?<NoteReadOnly body={note.data?.body}/>:<form action={saveNote.bind(null,slug)} className="space-y-3">
      <input type="hidden" name="days" value={days}/>
      <textarea key={note.data?.body??""} name="note" aria-label="Exclusive artist note" rows={4} maxLength={1500}
        className="w-full rounded-xl bg-black/40 p-3" defaultValue={note.data?.body??""}/>
      <button className="rounded-full bg-amber-200 px-4 py-2 text-black" name="intent" value="publish">Publish note</button>
      {note.data && <button className="ml-4 underline" name="intent" value="remove">Remove note</button>}
    </form>}
  </section>;
}
