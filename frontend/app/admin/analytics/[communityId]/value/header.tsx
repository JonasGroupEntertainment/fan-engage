import { usd } from "@/lib/store";
import type { Intelligence } from "@/lib/fan-value";
import { subtitle } from "./styles";

type Totals = Pick<Intelligence, "fans" | "total" | "buyers" | "located">;

function Tiles({ fans, total, buyers }: Omit<Totals, "located">) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {[
        ["Members", fans.length],
        ["Recorded sales", usd(total)],
        [
          "Per member",
          fans.length ? usd(Math.round(total / fans.length)) : "N/A",
        ],
        ["Per buyer", buyers ? usd(Math.round(total / buyers)) : "N/A"],
      ].map(([label, value]) => (
        <div key={label} className="rounded-2xl bg-white/5 p-4">
          <p className={subtitle}>{label}</p>
          <p className="mt-2 break-words text-2xl font-bold">{value}</p>
        </div>
      ))}
    </div>
  );
}

export default function Header({
  artistName,
  fans,
  total,
  buyers,
  located,
}: Totals & { artistName: string }) {
  return (
    <header className="space-y-5 rounded-3xl border border-cyan-200/20 bg-gradient-to-br from-teal-950 via-slate-950 to-indigo-950 p-6">
      <p className="text-xs uppercase tracking-[.2em] text-cyan-200">
        {artistName} · Active members
      </p>
      <h1 className="text-3xl font-bold">Fan lifetime value</h1>
      <Tiles fans={fans} total={total} buyers={buyers} />
      <p className={subtitle}>
        {buyers} buyers · All recorded store payments less refunds and other
        fulfilled paid purchases for current active members. Excludes staff,
        suspended accounts, subscription fees and off-platform sales. Amounts
        are revenue before costs.
      </p>
      <p className="rounded-xl border border-white/15 p-3 text-sm">
        {fans.filter((f) => f.recent > 0).length} active in 30 days ·{" "}
        {fans.filter((f) => f.consent).length} recorded email opt-ins ·{" "}
        {located} with city and region
      </p>
      <nav className="flex flex-wrap gap-4 text-sm text-cyan-100 underline">
        <a href="#audience">Fan opportunities</a>
        <a href="#forecast">90-day outlook</a>
        <a href="#markets">Emerging markets</a>
        <a href="#sources">Campaign decisions</a>
      </nav>
    </header>
  );
}
