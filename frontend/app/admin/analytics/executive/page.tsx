import { canAdminCommunity } from "@/lib/admin-authz";
import { canRunAnalyticsAction } from "@/lib/analytics-action-roles";
import StoreReport from "./store-report";
import { revenue } from "@/lib/revenue-load";
import LaunchBoard from "./launch-board";
import Performance from "./performance";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminContext } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { readReport } from "@/lib/read-report";
import { isUnpublishedArtistSlug } from "@/lib/artists";
import { period } from "@/lib/growth-advisor";
import { loadAdvisor } from "@/lib/growth-advisor-load";
import { allowedArtists, briefing, type Entry } from "@/lib/executive-growth";
import { rate, rateTile } from "@/lib/rate";

export const dynamic = "force-dynamic";
export const metadata = { title: "Executive Intelligence" };
const detail = (slug: string) =>
  "/admin/analytics/" + encodeURIComponent(slug) + "/intelligence#advisor";
const signed = (n: number) => (n > 0 ? "+" : "") + n;

export default async function Executive({
  searchParams,
}: {
  searchParams: Promise<{ target?: string; status?: string }>;
}) {
  const ctx = await getAdminContext();
  if (!ctx) notFound();
  const db = createAdminClient();
  const roster = await readReport<{ slug: string; name: string }>((a, b) => {
    const query = db
      .from("artists")
      .select("slug,name", { count: "exact" })
      .eq("active", true);
    return (ctx.isSuperAdmin ? query : query.in("slug", ctx.communities))
      .order("slug")
      .range(a, b);
  }).catch(() => null);
  if (!roster) return <p>Unable to load the artist roster. Totals withheld.</p>;
  const artists = allowedArtists(roster, ctx).filter(
    (a) => !isUnpublishedArtistSlug(a.slug),
  );
  const dates = period();
  const entries: Entry[] = [],
    unavailable: string[] = [];
  for (let i = 0; i < artists.length; i += 4) {
    const batch = await Promise.all(
      artists.slice(i, i + 4).map(async (artist) => {
        const result = await loadAdvisor(artist.slug, false).catch(() => null);
        if (!result || result.dates.start !== dates.start) return null;
        const first = result.ranked[0];
        return {
          ...artist,
          s: result.s,
          ai: result.ai,
          priority: first?.title ?? "Start with an invitation",
          action: first?.action ?? "Create a tracked link for this artist.",
          measure: first?.measure ?? "Memberships",
          baseline: first?.baseline ?? 0,
        };
      }),
    );
    batch.forEach((row, j) => {
      if (row) entries.push(row);
      else unavailable.push(artists[i + j].name);
    });
  }
  const b = briefing(entries);
  const params = await searchParams;
  const reports = await Promise.all(
    b.sorted.map((r) => revenue(r.slug, dates.boundary).catch(() => null)),
  );
  const totalSales = reports.reduce((sum, r) => sum + (r?.sales.sales ?? 0), 0);
  const delta = b.active - b.previous;
  return (
    <main className="mx-auto max-w-6xl space-y-6 text-white">
      <Link href="/admin/analytics" className="text-sm text-cyan-200 underline">
        Back to analytics
      </Link>{" "}
      <Link
        href="/admin/offers/commerce"
        className="ml-4 text-sm text-amber-100 underline"
      >
        Store profitability · Current admin artist
      </Link>
      <header className="rounded-3xl border border-cyan-300/25 bg-gradient-to-br from-[#103945] via-[#13263e] to-[#241945] p-6 sm:p-8">
        <p className="text-xs uppercase tracking-[.2em] text-cyan-200">
          Artist management · Weekly briefing
        </p>
        <h1 className="mt-2 text-3xl font-bold">Executive Intelligence</h1>
        <p className="mt-2 text-sm text-white/80">
          {dates.start} to {dates.end} UTC · Compared with the week of {dates.prior}
        </p>
        {unavailable.length > 0 ? (
          <p role="alert" className="mt-5 text-amber-200">
            Roster totals withheld. Reports unavailable for {unavailable.join(", ")}.
          </p>
        ) : !entries.length ? (
          <p className="mt-4">No active artists in your scope.</p>
        ) : (
          <>
            <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                ["Memberships", b.members, b.joined + " new"],
                ["Active", b.active, signed(delta) + " vs prior week"],
                [
                  "Weekly retention",
                  ...rateTile(
                    b.retained,
                    b.previous,
                    b.retained + " of " + b.previous + " returned",
                  ),
                ],
                ["AI ranked", b.ai + " / " + entries.length, "Artist reports"],
              ].map(([label, value, note]) => (
                <div className="rounded-xl bg-black/25 p-4" key={label}>
                  <p className="text-sm">{label}</p>
                  <p className="my-1 text-2xl font-bold">{value}</p>
                  <p className="text-xs text-cyan-100">{note}</p>
                </div>
              ))}
            </div>
            <p className="mt-5">
              {b.repeat} of {b.active} active memberships participated on multiple
              days. {b.consent} have recorded email consent and {b.located} have city
              and region across {b.members} memberships.
            </p>
            <p className="mt-2 text-sm text-white/80">
              {b.visits
                ? b.joins +
                  " attributed joins from " +
                  b.visits +
                  " tracked visits (" +
                  rate(b.joins, b.visits, "visits") +
                  ")."
                : "No tracked acquisition visits for this week."} Visits can repeat
              and joins may arrive up to seven days later.
            </p>
            {entries.length === 1 ? (
              <p className="mt-3 text-sm">
                One active artist. Comparisons appear when a second artist
                joins.
              </p>
            ) : (
              <div className="mt-4 space-y-1">
                {b.rise && (
                  <p>
                    Largest participation gain · {b.rise.name} (
                    {signed(b.rise.s.active - b.rise.s.previous)})
                  </p>
                )}
                {b.fall && (
                  <p>
                    Largest participation decline · {b.fall.name} (
                    {signed(b.fall.s.active - b.fall.s.previous)})
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </header>
      {ctx.isSuperAdmin && <LaunchBoard artists={artists} />}
      {!!entries.length && (
        <>
          <h2 className="text-xl font-bold">
            Roster by change in participation
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-white/15">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="bg-white/10">
                <tr>
                  {[
                    "Artist",
                    "Members",
                    "New",
                    "Active",
                    "Change",
                    "Retention",
                    "Email opt-ins",
                    "City + region",
                    "Visits → joins",
                  ].map((h) => (
                    <th key={h} className="p-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.sorted.map(({ slug, name, s }) => (
                  <tr key={slug} className="border-t border-white/10">
                    <th className="p-3">
                      <Link
                        className="text-cyan-200 underline"
                        href={detail(slug)}
                      >
                        {name}
                      </Link>
                    </th>
                    {[
                      s.members,
                      s.joined,
                      s.active,
                      signed(s.active - s.previous),
                      rate(s.retained, s.previous),
                      s.consent,
                      s.located,
                      s.visits + " → " + s.joins,
                    ].map((n, i) => (
                      <td className="p-3" key={i}>
                        {n}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-white/70">
            Counts use current memberships excluding staff and suspended
            accounts. A fan in two communities counts twice. Activity includes
            daily votes and qualifying points. Retention uses prior active
            memberships. N/A means no prior activity. Rates appear once a group
            has at least five. Refreshes each Monday UTC.
          </p>
          {!unavailable.length && reports.every(Boolean) && (
            <h2 className="text-xl font-bold">
              Weekly sales · {(totalSales / 100).toLocaleString("en-US", {
                style: "currency",
                currency: "USD",
                maximumFractionDigits: 2,
                minimumFractionDigits: 2,
              })}
            </h2>
          )}
          {b.sorted.map((row, i) => (
            <Performance
              key={row.slug}
              row={row}
              data={reports[i]}
              canSetGoals={canRunAnalyticsAction(
                ctx,
                row.slug,
                "setWeeklyGoals",
              )}
              status={params.target === row.slug ? params.status : undefined}
            />
          ))}
          <h2 className="text-xl font-bold">This week’s decisions</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {b.sorted.map((r) => (
              <article
                key={r.slug}
                className="space-y-3 rounded-2xl border border-white/15 bg-white/5 p-5"
              >
                <p className="text-sm text-cyan-200">
                  {r.name} · {r.ai ? "AI ranked" : "Rule-based"}
                </p>
                <h3 className="text-lg font-semibold">{r.priority}</h3>
                <p>{r.action}</p>
                <p className="text-sm text-white/75">
                  {r.measure} · Baseline {r.baseline}
                </p>
                {canAdminCommunity(ctx, r.slug, "admin") && (
                  <Link
                    className="block text-sm text-amber-200 underline"
                    href={
                      "/admin/analytics/" +
                      encodeURIComponent(r.slug) +
                      "/value"
                    }
                  >
                    Fan lifetime value & predictions →
                  </Link>
                )}
                <Link
                  href={detail(r.slug)}
                  className="inline-block text-sm text-cyan-100 underline"
                >
                  Review actions and drafts →
                </Link>
              </article>
            ))}
          </div>
        </>
      )}
      {ctx.isSuperAdmin && <StoreReport artists={artists} />}
    </main>
  );
}
