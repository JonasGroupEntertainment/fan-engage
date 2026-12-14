"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveRaeLynnCity } from "@/app/raelynn-city-action";
import EmailMarketingSwitch from "@/app/me/notifications/email-marketing-switch";

type Props={city:string;region:string;states:string[];publicProfile:boolean;askCity:boolean;emailOn:boolean;askEmail:boolean};

export default function WelcomePanel({city,region,states,publicProfile,askCity,emailOn,askEmail}:Props){
  const [result,action,pending]=useActionState(saveRaeLynnCity,"");
  const [town,setTown]=useState(city);
  const [state,setState]=useState(region);
  const [collapsed,setCollapsed]=useState(false);
  const saved=result==="saved";
  const input="mt-1 w-full rounded-xl border border-white/25 bg-slate-950 px-3 py-3 text-base text-white";
  if(collapsed) return <button type="button" onClick={()=>setCollapsed(false)} className="text-sm text-cyan-200 underline">Show RaeLynn fan options</button>;
  return <section id="raelynn-city" aria-label="RaeLynn fan options" className="relative isolate overflow-hidden rounded-3xl border border-rose-200/25 bg-gradient-to-br from-[#401d45] via-[#211a40] to-[#11172b] p-5 text-white sm:p-7">
    <svg aria-hidden="true" viewBox="0 0 220 150" className="pointer-events-none absolute -right-6 -top-4 -z-10 w-52 opacity-30">
      <path d="M0 130Q65 55 83 102T175 60" fill="none" stroke="#ffc9ab" strokeDasharray="5 6" strokeWidth="2"/>
      <path d="M175 60Q129 12 175 9Q221 12 175 60" fill="#ffc9ab"/><circle cx="175" cy="28" r="8" fill="#401d45"/>
    </svg>
    <p className="text-xs font-bold uppercase tracking-[.2em] text-rose-200">RaeLynn · Fan community</p>
    {askCity && !saved ? <>
      <h2 className="mt-3 max-w-md text-2xl font-bold tracking-tight sm:text-3xl">Bring RaeLynn to My City</h2>
      <p className="mt-2 max-w-xl text-sm text-white/85">Where should RaeLynn play next? Add your US home city to help the team plan future tour stops. Markets appear in the report once five members list the same city and state.</p>
      <form action={action} className="mt-4 space-y-3">
        <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3 text-sm">
          <label>Home city<input className={input} name="city" value={town} onChange={e=>setTown(e.target.value)}
            autoComplete="address-level2" placeholder="Nashville" maxLength={80} required disabled={pending}/></label>
          <label>State<select className={input} name="state" value={state} onChange={e=>setState(e.target.value)} required disabled={pending}>
            <option value="">Select</option>{states.map(s=><option key={s}>{s}</option>)}
          </select></label>
        </div>
        <p className="text-xs leading-5 text-white/80">Optional. This updates your Fan Engage profile across artists and helps show nearby events. {publicProfile && "Your public profile may show your city. "}Email preferences stay unchanged. You can edit or remove your location in <Link className="underline" href="/me/profile">your profile</Link>.</p>
        {result && <p role="alert" className="text-sm text-rose-100">{result}</p>}
        <button disabled={pending} className="rounded-full bg-rose-100 px-5 py-3 text-sm font-bold text-[#35162d] disabled:opacity-60">{pending?"Saving…":"Put my city on the map"}</button>
      </form>
    </> : <>
      <h2 role="status" className="mt-3 text-xl font-semibold">{saved?"Thanks for sharing your home city!":"Your home market"} · {saved?town:city}, {saved?state:region}</h2>
      <Link href="/me/profile" className="text-sm underline">Edit or remove location</Link>
    </>}
    {emailOn && <p role="status" className="mt-4 text-sm text-cyan-100">Fan Engage marketing email is on. Manage it in Email settings.</p>}
    {askEmail && <details className="mt-5 border-t border-white/20 pt-4">
      <summary className="cursor-pointer font-semibold">Want artist news, drops and show alerts by email?</summary>
      <p className="my-3 text-sm text-white/80">Optional Fan Engage Pro emails across artists. Your city and fan status stay the same either way.</p>
      <EmailMarketingSwitch initialOn={false} hasEmail={true}/>
    </details>}
    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm font-medium">
      <Link className="text-cyan-200 underline" href="/artists/raelynn/community">Join the conversation</Link>
      <Link className="text-cyan-200 underline" href="/me/card">My superfan progress</Link>
      <Link className="text-cyan-200 underline" href="/me/notifications">Email settings</Link>
      <button type="button" disabled={pending} className="text-white/80 underline" onClick={()=>setCollapsed(true)}>Hide for now</button>
    </div>
  </section>;
}
