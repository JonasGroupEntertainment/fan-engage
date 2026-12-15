import { canAdminCommunity } from "@/lib/admin-authz";
import { canRunAnalyticsAction } from "@/lib/analytics-action-roles";
import Concert from "./concert";
import Funnel from "./funnel";
import GrowthAdvisor from "@/components/growth-advisor";
import ChallengeReport from "./challenge-report";
import Growth from "./growth";
import { readPlan } from "@/lib/launch-data";
import { canAdminCommunity as canPlanLaunch } from "@/lib/admin-authz";
import { APP_URL } from "@/lib/app-url";
import { resolveCityCoords } from "@/lib/geo/resolve";
import { loadAcquisition } from "@/lib/fan-acquisition-load";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminContext } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSuperFanRadarSummary } from "@/lib/data/superfan-radar";
import { getLatestBrief } from "@/lib/copilot/generate";
import { loadArtistIntelligence } from "@/lib/artist-intelligence-load";
import { rate, rateTile } from "@/lib/rate";

export const dynamic = "force-dynamic";
const usd = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

export default async function ArtistIntelligence({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ days?: string; note?: string; advisor?: string }>;
}) {
  const ctx = await getAdminContext();
  const { communityId: slug } = await params;
  if (!ctx || (!ctx.isSuperAdmin && !ctx.communities.includes(slug)))
    notFound();
  const db = createAdminClient();
  const { data: artist } = await db
    .from("communities")
    .select("display_name")
    .eq("slug", slug)
    .maybeSingle();
  if (!artist) notFound();
  const days = (await searchParams).days === "90" ? 90 : 30;
  const launch = await readPlan(slug).catch(() => null);
  const acquisition = await loadAcquisition(db, slug, days);
  const root = "/admin/analytics/" + encodeURIComponent(slug);
  const [stats, radar, brief] = await Promise.all([
    loadArtistIntelligence(db, slug, days).catch(() => null),
    getSuperFanRadarSummary(slug).catch(() => null),
    getLatestBrief(slug).catch(() => null),
  ]);
  const panel = "rounded-2xl border border-white/15 bg-white/5 p-5";
  return (
    <div className="space-y-5 text-white">
      <Link className="text-sm underline" href={root}>
        Back to analytics
      </Link>{" "}
      <Link
        className="ml-4 text-sm text-cyan-200 underline"
        href="/admin/analytics/executive"
      >
        Executive Intelligence →
      </Link>
      <header className="rounded-3xl border border-white/15 bg-gradient-to-br from-indigo-950 to-slate-950 p-6">
        <p className="text-sm font-semibold uppercase tracking-widest text-indigo-200">
          {artist.display_name}
        </p>
        <h1 className="mt-2 text-3xl font-bold">Artist Intelligence Center</h1>
        <a className="text-sm text-indigo-200 underline" href="#growth">
          Campaign links and tour markets ↓
        </a>{" "}
        <a className="ml-3 text-sm text-amber-200 underline" href="#challenges">
          Fan challenges ↓
        </a>
        {canAdminCommunity(ctx, slug, "admin") && (
          <Link
            className="mt-4 block w-fit rounded-full bg-amber-100 px-4 py-2 font-semibold text-black"
            href={root + "/value"}
          >
            Fan lifetime value & predictions →
          </Link>
        )}
        <nav className="my-4 flex gap-3" aria-label="Reporting period">
          {[30, 90].map((n) => (
            <Link
              key={n}
              href={root + "/intelligence?days=" + n}
              aria-current={days === n ? "page" : undefined}
              className={
                days === n
                  ? "rounded-full bg-white px-4 py-2 text-sm text-black"
                  : "rounded-full border border-white/30 px-4 py-2 text-sm"
              }
            >
              {n} days
            </Link>
          ))}
        </nav>
        <p className="text-sm text-white/75">
          Current active memberships, excluding internal and suspended accounts.
          Compared with the preceding {days} days. Active fans cast a daily vote
          or earned points from check-ins, challenges, RSVPs, drops, referrals
          or shares. Badge, signup and purchase points do not count. New members
          reflect roster join dates, which may include bulk enrollments.
        </p>
        {!stats ? (
          <p className="mt-3">Incomplete artist data. Comparisons withheld.</p>
        ) : (
          <dl className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Active memberships", stats.members, "Current roster"],
              [
                "New members",
                stats.joins,
                stats.earlierJoins + " in prior period",
              ],
              [
                "Active fans",
                stats.active,
                stats.previous + " in prior period",
              ],
              [
                "Returning fans",
                ...rateTile(
                  stats.retained,
                  stats.previous,
                  stats.retained +
                    " of " +
                    stats.previous +
                    " previously active fans",
                ),
              ],
            ].map(([label, n, note]) => (
              <div className="rounded-xl bg-white/10 p-4" key={label}>
                <dt className="text-sm">{label}</dt>
                <dd className="my-2 text-2xl font-semibold">{n}</dd>
                <dd className="text-xs text-white/75">{note}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>
      {canPlanLaunch(ctx, slug, "admin") && (
        <Link
          className="block rounded-2xl border border-amber-100/30 bg-amber-100/10 p-4 font-semibold text-amber-100"
          href={root + "/launch"}
        >
          Artist Launch Command Center →
        </Link>
      )}
      <GrowthAdvisor
        slug={slug}
        days={days}
        canRank={canRunAnalyticsAction(ctx, slug, "requestAdvisorRanking")}
        failed={(await searchParams).advisor}
      />
      {stats && (
        <>
          {launch && launch.stage !== "prelaunch" && (
            <section className={panel}>
              <h2 className="font-semibold">Retention opportunities</h2>
              <p className="mt-2 text-sm">
                {stats.dormant} previously active fans had no votes or qualifying
                points this period. {stats.dormant
                  ? "Review an opt-in return invitation around a release or a live event."
                  : "Track returning fans after the next release."}
              </p>
              <p className="mt-2 text-sm">
                {stats.joins < stats.earlierJoins
                  ? "New member count fell. Compare signup links across artist channels."
                  : "Review the first reward experience for new members."}
              </p>
            </section>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <section className={panel}>
              <h2 className="font-semibold">
                Member purchases · Last {days} days
              </h2>
              {(
                [
                  ["Merchandise", stats.merchBuyers, stats.merchCents],
                  ["Tickets", stats.ticketBuyers, stats.ticketCents],
                ] as const
              ).map(([label, buyers, cents]) => (
                <div key={label} className="mt-4 border-t border-white/15 pt-3">
                  <p className="flex justify-between gap-2">
                    {label} <strong>{usd(cents)}</strong>
                  </p>
                  <p className="text-sm text-white/75">
                    {buyers} unique buyers · {rate(buyers, stats.members, "members", " of members")}
                  </p>
                </div>
              ))}
              <p className="mt-4 text-xs text-white/70">
                Fulfilled cash purchases recorded here. Excludes points-only
                orders, outside stores and external box offices.
              </p>
            </section>
            <section className={panel}>
              <h2 className="font-semibold">Audience markets</h2>
              <p className="mt-2 text-sm text-white/75">
                {stats.located} of {stats.members} members have a city and
                region. {stats.cityOnly} have a city without a region. Ranking
                requires both fields and at least five members per market.
              </p>
              {!stats.markets.length && (
                <p className="mt-4">No qualifying markets yet.</p>
              )}
              {stats.markets.map((m) => (
                <div className="mt-4" key={m.name}>
                  <p className="flex flex-wrap justify-between gap-2 text-sm">
                    <strong>{m.name}</strong>
                    {m.active} active / {m.members} members
                  </p>
                  <progress
                    aria-label={m.name + " active share"}
                    className="w-full accent-indigo-300"
                    max={m.members}
                    value={m.active}
                  />
                </div>
              ))}
              <p className="mt-3 text-xs text-white/70">
                Compare with ticketing records before drawing conclusions about
                tour demand.
              </p>
            </section>
          </div>
        </>
      )}
      <section className={panel}>
        <h2 className="font-semibold">Super Fan Radar · Latest available</h2>
        <p className="mt-2 text-sm">
          {radar?.connected
            ? [
                radar.candidateCount + " candidates",
                radar.coreCount + " core",
                radar.eliteCount + " elite",
                radar.inviteReadyCount + " invite-ready",
              ].join(" · ")
            : "No connected radar data available."}
        </p>
      </section>
      <section className={panel}>
        <h2 className="font-semibold">Artist Copilot · Latest saved brief</h2>
        {brief ? (
          <>
            <p className="my-2 text-xs text-white/75">
              {brief.fallback ? "Rule-based" : "AI-generated"} · {new Date(brief.generatedAt).toLocaleDateString("en-US")} ·
              Separate from the period selector
            </p>
            <h3>{brief.headline}</h3>
            <ol className="list-decimal space-y-3 pl-5">
              {brief.actions?.slice(0, 3).map((action, i) => (
                <li key={i} className="mt-3 text-sm">
                  <strong>{action.title}</strong>
                  <p>{action.why}</p>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p className="mt-2 text-sm">
            No saved artist brief available. No new requests or messages were
            sent.
          </p>
        )}
      </section>
      <ChallengeReport
        slug={slug}
        status={(await searchParams).note}
        days={days}
        canPublish={canRunAnalyticsAction(ctx, slug, "publishChallengeNote")}
      />
      <Concert
        slug={slug}
        base={APP_URL}
        artist={artist.display_name || slug}
      />
      {ctx.isSuperAdmin && <Funnel slug={slug} days={days} />}
      <Growth
        slug={slug}
        base={APP_URL}
        days={days}
        rows={acquisition}
        markets={
          stats?.tour.map((m) => {
            const i = m.name.lastIndexOf(", ");
            const point = resolveCityCoords(
              m.name.slice(0, i),
              m.name.slice(i + 2),
            );
            return { ...m, lat: point?.lat, lng: point?.lng };
          }) ?? null
        }
      />
    </div>
  );
}
