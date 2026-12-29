import Link from "next/link";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { LARGE_PAGE_SIZE, readReport } from "@/lib/read-report";
import {
  exactCount,
  rankPostsByArtist,
  rankReferrers,
  sumPointsIssued,
  type VerifiedReferralRow,
} from "@/lib/analytics-totals";
import { requireAdminPage } from "@/lib/admin-page";
import { adminCommunityScope } from "@/lib/admin-scope";

export const dynamic = "force-dynamic";

const TOP_LIST_LIMIT = 5;
const UNAVAILABLE = "Unavailable";

async function loadAnalytics() {
  const admin = createAdminClient();
  // Paged reads stop at this instant so rows written while paging cannot shift the pages.
  const asOf = new Date().toISOString();
  const since7 = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [
    fansAll, fans7, fans30,
    postsAll, posts7,
    commentsAll, comments7,
    pollVotes, entries,
    issuedLedgerRows,
    verifiedReferralRows,
    postArtistRows,
    actionCompletionsRes,
  ] = await Promise.all([
    admin.from("fans").select("id", { count: "exact", head: true }),
    admin.from("fans").select("id", { count: "exact", head: true }).gte("created_at", since7),
    admin.from("fans").select("id", { count: "exact", head: true }).gte("created_at", since30),
    admin.from("community_posts").select("id", { count: "exact", head: true }),
    admin.from("community_posts").select("id", { count: "exact", head: true }).gte("created_at", since7),
    admin.from("community_comments").select("id", { count: "exact", head: true }),
    admin.from("community_comments").select("id", { count: "exact", head: true }).gte("created_at", since7),
    admin.from("community_poll_votes").select("post_id", { count: "exact", head: true }),
    admin.from("community_challenge_entries").select("id", { count: "exact", head: true }),
    // Only positive entries are issued points, so spends are never transferred.
    readReport<{ delta: number }>((from, to) => admin.from("points_ledger")
      .select("delta", { count: "exact" }).gt("delta", 0).lt("created_at", asOf)
      .order("id").range(from, to), LARGE_PAGE_SIZE),
    readReport<VerifiedReferralRow>((from, to) => admin.from("referrals")
      .select("referrer_id,fans!referrals_referrer_id_fkey(first_name)", { count: "exact" })
      .eq("status", "verified").order("id").range(from, to), LARGE_PAGE_SIZE),
    readReport<{ artist_slug: string }>((from, to) => admin.from("community_posts")
      .select("artist_slug", { count: "exact" }).lt("created_at", asOf)
      .order("id").range(from, to), LARGE_PAGE_SIZE),
    admin.from("fan_action_completions").select("fan_id", { count: "exact", head: true }),
  ]);

  return {
    fansAll: exactCount(fansAll),
    fans7: exactCount(fans7),
    fans30: exactCount(fans30),
    postsAll: exactCount(postsAll),
    posts7: exactCount(posts7),
    commentsAll: exactCount(commentsAll),
    comments7: exactCount(comments7),
    pollVotes: exactCount(pollVotes),
    entries: exactCount(entries),
    pointsIssued: sumPointsIssued(issuedLedgerRows),
    topReferrers: rankReferrers(verifiedReferralRows, TOP_LIST_LIMIT),
    topArtists: rankPostsByArtist(postArtistRows, TOP_LIST_LIMIT),
    actionCompletions: exactCount(actionCompletionsRes),
  };
}

function past7dSub(count: number | null) {
  return count == null ? undefined : `${count} past 7d`;
}

function KpiCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
      <p className="text-xs uppercase tracking-wide text-white/60">{label}</p>
      <p className="mt-1 text-2xl font-semibold">
        {typeof value === "number" ? value.toLocaleString() : value}
      </p>
      {sub && <p className="mt-1 text-xs text-white/50">{sub}</p>}
    </div>
  );
}

export default async function AdminAnalyticsPage() {
  // These totals cover every community. A community's team has its own
  // analytics page.
  const scope = adminCommunityScope(await requireAdminPage());
  if (scope.kind === "community") redirect(`/admin/analytics/${scope.communityId}`);
  if (scope.kind !== "all") redirect("/admin");
  const a = await loadAnalytics();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ fontFamily: "var(--font-display)" }}>
          Analytics
        </h1>
        <Link href="/admin/analytics/executive" className="my-3 inline-block rounded-full bg-cyan-100 px-5 py-3 font-semibold text-slate-950">Executive Intelligence →</Link>
        <p className="mt-1 text-sm text-white/60">
          Quick health check on the fan base. Rollups are live — no cached counts.
        </p>
      </div>

      <section>
        <p className="mb-2 text-xs uppercase tracking-wide text-white/50">Fans</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <KpiCard label="Total fans" value={a.fansAll ?? UNAVAILABLE} />
          <KpiCard label="New · 7d" value={a.fans7 ?? UNAVAILABLE} sub={a.fans7 === 0 ? "No signups yet this week" : undefined} />
          <KpiCard label="New · 30d" value={a.fans30 ?? UNAVAILABLE} />
        </div>
      </section>

      <section>
        <p className="mb-2 text-xs uppercase tracking-wide text-white/50">Community</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard label="Posts total" value={a.postsAll ?? UNAVAILABLE} sub={past7dSub(a.posts7)} />
          <KpiCard label="Comments total" value={a.commentsAll ?? UNAVAILABLE} sub={past7dSub(a.comments7)} />
          <KpiCard label="Poll votes" value={a.pollVotes ?? UNAVAILABLE} />
          <KpiCard label="Challenge entries" value={a.entries ?? UNAVAILABLE} />
        </div>
      </section>

      <section>
        <p className="mb-2 text-xs uppercase tracking-wide text-white/50">Points + CTAs</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <KpiCard
            label="Points issued (all-time)"
            value={a.pointsIssued ?? UNAVAILABLE}
            sub="Points earned. Redemptions are not subtracted."
          />
          <KpiCard label="CTA completions" value={a.actionCompletions ?? UNAVAILABLE} />
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
          <p className="mb-3 text-sm font-semibold">Top referrers</p>
          {!a.topReferrers ? (
            <p className="text-xs text-white/50">{UNAVAILABLE}</p>
          ) : a.topReferrers.length === 0 ? (
            <p className="text-xs text-white/50">No verified referrals yet.</p>
          ) : (
            <div className="divide-y divide-white/5">
              {a.topReferrers.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between py-2 text-sm"
                >
                  <Link
                    href={`/admin/fans/${r.id}`}
                    className="text-white/80 hover:text-white"
                  >
                    {r.name ?? "Anonymous"}
                  </Link>
                  <span className="text-white/70">{r.count} verified</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
          <p className="mb-3 text-sm font-semibold">Most active artists (by post count)</p>
          {!a.topArtists ? (
            <p className="text-xs text-white/50">{UNAVAILABLE}</p>
          ) : a.topArtists.length === 0 ? (
            <p className="text-xs text-white/50">No community activity yet.</p>
          ) : (
            <div className="divide-y divide-white/5">
              {a.topArtists.map((row) => (
                <div
                  key={row.slug}
                  className="flex items-center justify-between py-2 text-sm"
                >
                  <Link
                    href={`/artists/${row.slug}/community`}
                    className="text-white/80 hover:text-white"
                  >
                    /{row.slug}
                  </Link>
                  <span className="text-white/70">{row.count} posts</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
