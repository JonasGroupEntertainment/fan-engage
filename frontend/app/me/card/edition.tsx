"use client";

import { useState } from "react";
import { Award, Star, CalendarDays } from "lucide-react";
import { cardFinish, type cardPass } from "@/lib/card-pass";

type Pass = ReturnType<typeof cardPass>;

export default function Edition({ pass, children }: { pass: Pass; children: React.ReactNode }) {
  const [choice, setChoice] = useState("tier");
  const options = [
    { id: "tier", title: pass.tier, icon: Award, color: cardFinish(pass.tier) },
    ...(pass.founder ? [{ id: "founder", title: pass.founder, icon: Star, color: "#73245f, #311847, #130c2d" }] : []),
    ...(pass.years > 0 ? [{ id: "anniversary", title: pass.years + "-year anniversary", icon: CalendarDays, color: "#145568, #13273c, #241439" }] : []),
  ];
  const active = options.find((o) => o.id === choice) ?? options[0];
  const Icon = active.icon;
  const angle = Array.from(pass.community).reduce((angle, char) => (angle * 31 + char.charCodeAt(0)) % 180, 0);
  const step = 5 + angle % 7;
  return (
    <div className="space-y-3">
      {options.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Card design">
          {options.map((o) => (
            <button key={o.id} type="button" aria-pressed={active.id === o.id}
              className="min-h-11 rounded-full border border-white/25 aria-pressed:bg-white aria-pressed:text-slate-950 px-4 text-sm font-medium"
              onClick={() => setChoice(o.id)}>{o.title}</button>
          ))}
        </div>
      )}
      <div className="relative isolate overflow-hidden rounded-3xl border border-white/20 text-white p-5 shadow-glass sm:p-7"
        style={{ background: "linear-gradient(125deg, " + active.color + ")" }}>
        <div aria-hidden="true" className="pointer-events-none absolute -right-36 -top-24 -z-10 h-[26rem] w-[26rem] rounded-full"
          style={{ background: `repeating-radial-gradient(ellipse at ${30 + angle % 40}% 50%, transparent 0 ${step}px, #ffffff15 ${step + 1}px ${step + 2}px)`, transform: `rotate(${angle}deg)` }} />
        <div className="mb-5 flex items-center justify-between gap-3 border-b border-current/20 pb-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em]">{pass.program}</p>
            <p className="mt-1 break-words text-lg font-semibold">{pass.community}</p>
            {pass.since && <p className="mt-1 text-xs">Fan since {pass.since}</p>}
          </div>
          <div key={active.id} className="shrink-0 rounded-full border border-current/35 p-3 motion-safe:animate-[pulse_850ms_ease-in-out_1]">
            <Icon aria-hidden="true" size={26} />
          </div>
        </div>
        <div aria-live="polite" className="mb-3 flex flex-wrap gap-2 text-xs font-semibold empty:hidden">
          {pass.founder && <span className="rounded-full bg-black/10 px-3 py-1">{pass.founder}</span>}
          {pass.years > 0 && <span className="rounded-full bg-black/10 px-3 py-1">{pass.years} {pass.years === 1 ? "year" : "years"} together</span>}
        </div>
        {children}
      </div>
    </div>
  );
}
