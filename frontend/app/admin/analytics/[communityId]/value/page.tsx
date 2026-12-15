import Link from "next/link";
import { notFound } from "next/navigation";
import { authorizeAdmin } from "@/lib/admin-guard";
import { isUnpublishedArtistSlug } from "@/lib/artists";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadValue } from "@/lib/fan-value-load";
import { segments, type Segment } from "@/lib/fan-value";
import { usd } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fan lifetime value" };
const panel =
  "rounded-3xl border border-white/15 bg-slate-950/80 p-5 space-y-4";
const subtitle = "text-sm text-slate-300";
const next: Record<Segment, string> = {
  "Early activity":
    "Invite these fans back to vote in the app. They participated on one or two days in 90, including at least one in the last 30.",
  "Rising Superfans":
    "Feature the weekly challenge for fans with 3–6 active days in 90 and activity in the last 14 days.",
  "Cooling off":
    "Test a return invitation for fans with at least two active days 31–60 days ago and no qualifying activity or retained purchase in the past 30 days.",
  Merchandise:
    "Test a merchandise preview with fans who saved a product, followed the category or bought merchandise.",
  VIP: "Gauge interest in a soundcheck with fans who saved or followed VIP offers or previously purchased an experience.",
  "Repeat buyers":
    "Consider early access for fans with two or more purchases after refunds.",
};
export default async function Value({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ segment?: string; page?: string; consent?: string }>;
}) {
  const { communityId: slug } = await params;
  if (
    !slug ||
    isUnpublishedArtistSlug(slug) ||
    !(await authorizeAdmin({ communityId: slug, minRole: "admin" })).ok
  )
    notFound();
  const { data: artist } = await createAdminClient()
    .from("artists")
    .select("name")
    .eq("slug", slug)
    .eq("active", true)
    .maybeSingle();
  if (!artist) notFound();
  const root = "/admin/analytics/" + encodeURIComponent(slug);
  const data = await loadValue(slug).catch(() => null);
  if (!data)
    return (
      <main className={panel}>
        <h1>Fan value unavailable</h1>
        <p>
          One or more data sources could not be verified. Totals are withheld.
        </p>
        <Link href={root + "/intelligence"}>Back to artist intelligence</Link>
      </main>
    );
  const {
    fans,
    total,
    buyers,
    groups,
    emerging,
    located,
    sources,
    unattributed,
  } = data;
  const q = await searchParams;
  const segment = segments.find((k) => k === q.segment) ?? segments[0];
  const consent = q.consent === "yes";
  const href = (s: Segment, only = consent, page = 1) =>
    root +
    "/value?segment=" +
    encodeURIComponent(s) +
    "&page=" +
    page +
    (only ? "&consent=yes" : "") +
    "#audience";
  const counts = segments.map((key) => ({
    key,
    count: fans.filter((f) => f.labels.has(key) && (!consent || f.consent))
      .length,
  }));
  const matches = fans
    .filter((f) => f.labels.has(segment) && (!consent || f.consent))
    .sort((a, b) => {
      if (segment === "Rising Superfans")
        return b.days - a.days || b.recent - a.recent;
      if (segment === "Cooling off") return b.prior - a.prior;
      if (segment === "Repeat buyers") return b.value - a.value;
      const weight = (label?: string) =>
        label === "Saved edition" ? 3 : label === "Category follow" ? 2 : 1;
      return (
        weight(b.labels.get(segment)) - weight(a.labels.get(segment)) ||
        b.recent - a.recent
      );
    });
  const pages = Math.max(1, Math.ceil(matches.length / 20)),
    page = Math.min(
      pages,
      Math.max(1, Number.parseInt(q.page ?? "1", 10) || 1),
    );
  const replay =
    segment === "Rising Superfans"
      ? data.evidence.rising
      : segment === "Cooling off"
        ? data.evidence.cooling
        : null;
  const ready = sources.find((c) => c.test);
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 text-white">
      <Link className="text-cyan-200 underline" href={root + "/intelligence"}>
        ← Artist intelligence
      </Link>
      <header className="space-y-5 rounded-3xl border border-cyan-200/20 bg-gradient-to-br from-teal-950 via-slate-950 to-indigo-950 p-6">
        <p className="text-xs uppercase tracking-[.2em] text-cyan-200">
          {artist.name} · Active members
        </p>
        <h1 className="text-3xl font-bold">Fan lifetime value</h1>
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
      <section id="audience" className={panel}>
        <h2 className="text-xl font-bold">Fan opportunities</h2>
        <p className={subtitle}>
          Select a group to see why fans qualify. Groups overlap. Engagement
          counts distinct UTC days with eligible check-ins, votes, challenges,
          RSVPs, drops, referrals or shares.
        </p>
        <Link
          className="inline-block text-sm text-cyan-200 underline"
          href={href(segment, !consent)}
        >
          {consent
            ? "Show all eligible members"
            : "Filter to recorded email opt-ins"}
        </Link>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {counts.map(({ key, count }) => (
            <Link
              key={key}
              href={href(key)}
              aria-current={segment === key ? "true" : undefined}
              className={
                "rounded-xl border p-3 text-sm " +
                (segment === key
                  ? "border-amber-200 bg-amber-100 text-black"
                  : "border-white/20")
              }
            >
              <span className="block text-2xl font-bold">{count}</span>
              {key}
            </Link>
          ))}
        </div>
        <p>{next[segment]}</p>
        {replay && (
          <aside className="rounded-xl bg-cyan-950/50 p-4 text-sm">
            <strong>30-day outcome check · </strong>
            {replay.sample < 30
              ? "Fewer than 30 current members matched this rule a month ago. Rate withheld."
              : replay.hits +
                " of " +
                replay.sample +
                " similar current members (" +
                Math.round((100 * replay.hits) / replay.sample) +
                "%) " +
                (segment === "Rising Superfans"
                  ? "are Superfans today."
                  : "remained inactive without a retained purchase.")}{" "}
            This historical comparison uses current refund records.
          </aside>
        )}
        <p className={subtitle}>
          {consent ? "Recorded email opt-ins only. " : ""}Review current
          marketing permissions and suppressions before outreach. Nothing is
          sent here.
        </p>
        {!matches.length ? (
          <p>No matching fans yet.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full whitespace-nowrap text-left text-sm">
                <thead>
                  <tr>
                    {[
                      "Member",
                      "Signal",
                      "30-day activity",
                      "Recorded sales",
                      "Email opt-in",
                    ].map((k) => (
                      <th className="p-3" key={k}>
                        {k}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matches.slice((page - 1) * 20, page * 20).map((f) => (
                    <tr key={f.id} className="border-t border-white/10">
                      <th className="p-3">
                        {f.name} · {f.id.slice(0, 8)}
                      </th>
                      <td>{f.labels.get(segment)}</td>
                      <td>{f.recent} days</td>
                      <td>{usd(f.value)}</td>
                      <td>{f.consent ? "Recorded" : "Unconfirmed"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex gap-4">
              {page > 1 && (
                <Link href={href(segment, consent, page - 1)}>Previous</Link>
              )}
              Page {page} of {pages}
              {page < pages && (
                <Link href={href(segment, consent, page + 1)}>Next</Link>
              )}
            </div>
          </>
        )}
      </section>
      <section id="forecast" className={panel}>
        <h2 className="text-xl font-bold">90-day revenue outlook</h2>
        <p className={subtitle}>
          Members are grouped by active days in the previous 90 days. Quiet
          means 0, Participant 1–2, Regular 3–6 and Superfan 7 or more. The
          scenario applies each group’s historical spend per member to today’s
          group size.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {groups.map((g) => (
            <article
              key={g.name}
              className="space-y-2 rounded-2xl bg-white/5 p-4"
            >
              <p className="font-bold">
                {g.name} · {g.current} now
              </p>
              <progress
                className="w-full accent-cyan-300"
                max={fans.length || 1}
                value={g.current}
              />
              <p className={subtitle}>
                {g.sample} comparable members · {g.buyers} buyers
              </p>
              <p className="text-amber-200">
                {g.benchmark === null
                  ? "Insufficient purchase history"
                  : usd(g.benchmark) +
                    " per member · " +
                    usd(Math.round((g.cents * g.current) / g.sample)) +
                    " scenario"}
              </p>
            </article>
          ))}
        </div>
        <p className={subtitle}>
          Historical groups use the 90 days before the last 90, then measure
          paid revenue during the last 90. Each needs 30 members and 5 buyers.
          Current members only, so departures and changes in inventory can skew
          estimates. No guaranteed return.
        </p>
      </section>
      <section id="markets" className={panel}>
        <h2 className="text-xl font-bold">Emerging markets</h2>
        <p className={subtitle}>
          {located} of {fans.length} members have a city and region. Ranked by
          growth in distinct active fans over consecutive 30-day windows. At
          least five active fans required.
        </p>
        {!emerging.length ? (
          <p>No markets meet the growth and activity thresholds yet.</p>
        ) : (
          emerging.slice(0, 12).map((m) => (
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3"
              key={m.name}
            >
              <strong>{m.name}</strong>
              <span>
                {m.previous} → {m.current} active · +{m.current - m.previous}
              </span>
              <span>
                {m.joins} new members ·{" "}
                {m.intent > 0 && m.intent < 5 ? "<5" : m.intent} merchandise or
                VIP signals
              </span>
            </div>
          ))
        )}
        <Link
          className="block text-cyan-200 underline"
          href={root + "/intelligence#growth"}
        >
          Review tour markets and campaign links
        </Link>
      </section>
      <section id="sources" className={panel}>
        <h2 className="text-xl font-bold">Campaign decisions</h2>
        <p className="text-amber-200">
          {ready
            ? "First candidate for a controlled budget test · " + ready.name
            : "Hold budget increases until a campaign has enough buyer evidence."}
        </p>
        <p className={subtitle}>
          All tracked visits to date, leaving out pilot_qa_ test campaigns.
          A join is a current member who enrolled within seven days of their
          tracked visit. Sales are every store payment less refunds, plus
          fulfilled in-app cash purchases, on orders placed at any time after
          enrollment, with no end date. Repeat engagement
          means at least two active days in the last 30. A budget test requires
          100 visits, 20 joins and 5 buyers. Candidates rank by sales per visit.
          Review campaign cost and margin before increasing spend.
        </p>
        {sources.length ? (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead>
                <tr>
                  {[
                    "Source / campaign / medium",
                    "Visits",
                    "Joins",
                    "Repeat",
                    "Buyers",
                    "Sales",
                    "Per visit",
                    "Next test",
                  ].map((k) => (
                    <th className="p-2" key={k}>
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sources.map((c) => (
                  <tr className="border-t border-white/10" key={c.name}>
                    <th className="p-2">{c.name}</th>
                    <td>{c.visits}</td>
                    <td>{c.joins}</td>
                    <td>{c.repeat}</td>
                    <td>{c.buyers}</td>
                    <td>{usd(c.cents)}</td>
                    <td>{usd(Math.round(c.perVisit))}</td>
                    <td>{c.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No tracked campaigns yet.</p>
        )}
        <p>Sales without a qualifying campaign · {usd(unattributed)}</p>
      </section>
    </main>
  );
}
