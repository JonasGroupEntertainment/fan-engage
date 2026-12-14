import RaeLynnWelcome from "@/components/raelynn-welcome";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import FanHomeDashboard from "@/components/fan-home-dashboard";
import InviteQRCode from "@/components/invite-qr";
import SignedOutLanding from "@/components/signed-out-landing";
import { listArtistsFromDb } from "@/lib/data/artists";
import { getLandingStats } from "@/lib/data/landing-stats";
import { getCurrentFan, getCurrentFanKpis } from "@/lib/data/fan";
import { createClient } from "@/lib/supabase/server";
import { getFanHomeData } from "@/lib/data/fan-home";
import { getFeaturedOffers } from "@/lib/data/offers";
import { getTiers, tierIcon } from "@/lib/data/tiers";
import { tierJourneyState } from "@/lib/tier-thresholds";
import type { TierSlug } from "@/lib/data/types";

import { touchStreak } from "@/lib/streaks/touch";
import { gatherWeeklyRecap } from "@/lib/personal-recap/gather";
import { isMarketplaceLive } from "@/lib/marketplace-live";
import { first72hFromFanState } from "@/lib/first-72h";
import FirstSessionChecklist from "@/components/first-session-checklist";
import { sanitizeNextPath } from "@/lib/app-url";
import { REFERRAL_JOIN_POINTS } from "@/lib/launch-catalog";
import { buildInviteLink } from "@/lib/onboarding/artist-param";
// ─── Signed-in dashboard content ──────────────────────────────────────────
// Signed-out visitors render <SignedOutLanding/> earlier and never see any
// of this.

// Real award amounts only. A community post is +5 (award_community_post_points)
// plus the +25 First post badge; a daily check-in is +25 (lib/data/checkins.ts);
// a verified referral pays the referrer REFERRAL_JOIN_POINTS.referrer.
// Following an artist awards nothing, so it is not listed here.
const journeyCards = [
  { title: "Share your first community post", points: "+5 pts, +25 badge" },
  { title: "Check in today", points: "+25 pts" },
  { title: "Invite one friend in", points: `+${REFERRAL_JOIN_POINTS.referrer} pts` },
];

// One action per destination — "Share referral link" and "Invite a friend"
// both went to /referrals, so only the invite remains.
const quickActions: { label: string; href: string }[] = [
  { label: "Invite a friend", href: "/referrals" },
  {
    label: isMarketplaceLive() ? "Browse marketplace" : "Unlocks — coming soon",
    href: "/marketplace",
  },
  { label: "Check rewards", href: "/rewards" },
];

function formatPts(n: number | null | undefined) {
  if (n == null) return "—";
  return new Intl.NumberFormat("en-US").format(n) + " pts";
}

// The homepage is the only page whose canonical address is "/". Other pages
// set their own, so none of them claims to be a copy of this one.
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{
    code?: string;
    next?: string;
    token_hash?: string;
    type?: string;
  }>;
}) {
  // Supabase's default email templates point the confirmation link at
  // `{SITE_URL}?code=...` — i.e., the root — instead of `/auth/callback`.
  // Token-hash templates can land here the same way. Forward both to the
  // real callback so sessions actually complete. Preserve an explicit
  // ?next= when present; otherwise default to "/" so returning fans aren't
  // forced through onboarding.
  const params = await searchParams;
  if (params.code || params.token_hash) {
    const next = sanitizeNextPath(params.next);
    const forwarded = new URLSearchParams();
    if (params.code) forwarded.set("code", params.code);
    if (params.token_hash) forwarded.set("token_hash", params.token_hash);
    if (params.type) forwarded.set("type", params.type);
    forwarded.set("next", next);
    redirect(`/auth/callback?${forwarded.toString()}`);
  }

  // First pass: just fetch the fan. If signed-out, render the marketing
  // landing and skip all the signed-in data queries (they're noise here).
  // A valid session with a missing fan row must stay in the signed-in
  // path (onboarding) — never the marketing landing while the header
  // shows signed-in.
  const fan = await getCurrentFan();
  if (!fan) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) redirect("/onboarding");
    } catch {
      /* unconfigured supabase — fall through to marketing */
    }
  }
  const isSignedIn = fan !== null;

  if (!isSignedIn) {
    const [artists, stats] = await Promise.all([
      listArtistsFromDb(),
      getLandingStats(),
    ]);
    return <SignedOutLanding artists={artists} stats={stats} />;
  }

  // Signed-in path. The streak touch writes points, so it must finish
  // BEFORE the balance reads (KPIs, fan-home) start — running them in the
  // same Promise.all showed the pre-award balance on this render while
  // every other page showed the post-award one.
  const streak = await (fan?.id ? touchStreak(fan.id) : Promise.resolve(null)).catch(() => null);

  // Then parallel-fetch everything else the dashboard needs. Each
  // gracefully returns null / empty on error so the page never breaks.
  const [kpis, featured, tiers, recap, fanHome] = await Promise.all([
    getCurrentFanKpis().catch((err) => { console.error("[home] getCurrentFanKpis failed:", err); return null; }),
    getFeaturedOffers(3).catch((err) => { console.error("[home] getFeaturedOffers failed:", err); return []; }),
    getTiers().catch((err) => { console.error("[home] getTiers failed:", err); return []; }),
    // Compute the past-7-day recap for the "Your week" tile. Returns a
    // benign empty recap on error so Fan Home never blocks.
    (fan?.id ? gatherWeeklyRecap(fan.id) : Promise.resolve(null)).catch(() => null),
    getFanHomeData().catch((err) => { console.error("[home] getFanHomeData failed:", err); return null; }),
  ]);

  // KPI grid — real data from Supabase. If kpis is null (DB hiccup), we
  // render zeros rather than fake marketing numbers so nothing ever lies.
  const kpiCards = [
    {
      label: "Total Points",
      value: kpis
        ? new Intl.NumberFormat("en-US").format(kpis.total_points)
        : "0",
      delta: "",
    },
    {
      label: "Referrals",
      value: String(kpis?.referral_count ?? 0),
      delta: "",
    },
    {
      label: "Badges",
      value: String(kpis?.badge_count ?? 0),
      delta: "",
    },
    {
      // This is the next tier on the points ladder, not a reward.
      label: "Next tier",
      value: kpis?.next_tier?.display_name ?? "Max tier",
      delta:
        kpis?.points_to_next_tier != null
          ? `${formatPts(kpis.points_to_next_tier)} to go`
          : "",
    },
  ];

  // Show a "Finish profile" nudge when signed-in users have no first_name yet.
  const needsProfile = !fan.first_name;
  const showsDashboard = !needsProfile && fanHome !== null;
  const first72h = first72hFromFanState({
    hasProfile: Boolean(fan.first_name),
    followCount: fanHome?.followedArtists.length ?? 0,
    badgeCount: kpis?.badge_count ?? fanHome?.totalEarnedBadges ?? 0,
    referralCount: kpis?.referral_count ?? 0,
    joinedCommunity: (fanHome?.followedArtists.length ?? 0) > 0,
  });

  // Featured offers: DB only — no more fallback/lie content now that this
  // branch is signed-in-only.
  const offers = featured.map((o) => ({
    slug: o.slug,
    title: o.title,
    tier: `${o.min_tier[0].toUpperCase() + o.min_tier.slice(1)}`,
    points: o.price_points ? formatPts(o.price_points) : `$${(o.price_cents ?? 0) / 100}`,
    imageUrl: o.image_url,
  }));

  // Tier journey — lock/unlock from the same points ladder as /rewards.
  const currentTier = (fan?.current_tier ?? "bronze") as TierSlug;
  const journey = tierJourneyState(
    kpis == null ? null : kpis.total_points,
    tiers,
    currentTier,
  );

  // Build the invite URL for signed-in fans (used by the QR card).
  const headerList = await headers();
  const host =
    process.env.NEXT_PUBLIC_APP_URL ??
    (headerList.get("x-forwarded-host") ?? headerList.get("host"));
  const proto = headerList.get("x-forwarded-proto") ?? "https";
  const origin = host?.startsWith("http") ? host : `${proto}://${host}`;
  // When the fan's community context is unambiguous (exactly one followed
  // artist), carry it so the invitee lands in that artist at onboarding.
  const followed = fanHome?.followedArtists ?? [];
  const inviteArtistSlug = followed.length === 1 ? followed[0].slug : null;
  const inviteUrl = fan?.referral_code
    ? buildInviteLink({ origin, code: fan.referral_code, artistSlug: inviteArtistSlug })
    : null;

  return (
    <div className="min-h-screen bg-midnight">
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-12 lg:flex-row">
        <div className="flex-1 space-y-6">
          <RaeLynnWelcome fanId={fan.id} />
          <FirstSessionChecklist progress={first72h} />
          {/* Personalized Fan Home dashboard — only for fans past
              onboarding. Still signed-in, so the marketing landing never
              appears here. */}
          {showsDashboard && fanHome && <FanHomeDashboard data={fanHome} streak={streak} recap={recap} totalPoints={kpis?.total_points ?? null} lifetimePoints={kpis?.lifetime_points ?? null} />}
          <section className="glass-card p-6">
            <p className="flex items-center gap-2 text-sm uppercase tracking-wide text-white/60">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 text-amber-300">
                ★
              </span>
              {/* The dashboard header already says "Welcome back, <name>";
                  only greet here when that header is not rendered. */}
              {!showsDashboard && fan?.first_name ? `Welcome back, ${fan.first_name}` : "Fan Momentum"}
            </p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {kpiCards.map((kpi) => (
                <div key={kpi.label} className="rounded-2xl border border-white/10 bg-black/30 p-4">
                  <p className="text-xs uppercase tracking-wide text-white/50">{kpi.label}</p>
                  <p className="mt-2 text-2xl font-semibold">{kpi.value}</p>
                  {kpi.delta && <p className="text-sm text-emerald-300">{kpi.delta}</p>}
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-purple-800/30 via-slate-900 to-midnight p-6 shadow-glass">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-wide text-white/60">Continue Your Journey</p>
                <h2 className="text-2xl font-semibold" style={{ fontFamily: "var(--font-display)" }}>
                  Keep the momentum going
                </h2>
              </div>
              <Link
                href="/rewards"
                className="inline-flex items-center gap-2 rounded-full border border-white/30 px-4 py-2 text-sm font-medium text-white/80 hover:bg-white/10"
              >
                View Missions <span>➜</span>
              </Link>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {journeyCards.map((card) => (
                <article key={card.title} className="rounded-2xl bg-white/10 p-4">
                  <p className="text-sm text-white/70">{card.title}</p>
                  <p className="mt-3 text-lg font-semibold text-emerald-300">{card.points}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="grid gap-6">
            <div className="glass-card space-y-4 p-6">
              <p className="flex items-center gap-2 text-sm uppercase tracking-wide text-white/60">
                <span>🎁</span> Recommended Offers
              </p>
              {offers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 bg-black/20 p-6 text-center text-xs text-white/60">
                  No offers right now. Check back — new drops appear here automatically.
                </div>
              ) : (
                offers.map((offer) => (
                  <Link
                    key={offer.slug ?? offer.title}
                    href="/marketplace"
                    className="group block overflow-hidden rounded-2xl bg-black/30 transition hover:bg-black/40"
                  >
                    {offer.imageUrl ? (
                      <div className="aspect-[16/9] w-full overflow-hidden bg-black/60">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={offer.imageUrl}
                          alt=""
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                      </div>
                    ) : (
                      <div className="flex aspect-[16/9] w-full items-center justify-center bg-gradient-to-br from-amber-500/20 via-aurora/10 to-ember/20 text-5xl">
                        🎁
                      </div>
                    )}
                    <div className="p-5">
                      <p className="text-base font-semibold">{offer.title}</p>
                      <p className="mt-1 text-xs uppercase tracking-wide text-white/50">
                        {offer.tier}
                      </p>
                      <div className="mt-4 flex items-center justify-between">
                        <span className="text-xl font-bold text-emerald-300">
                          {offer.points}
                        </span>
                        <span className="rounded-full bg-white/10 px-4 py-1.5 text-sm font-medium transition group-hover:bg-white/20">
                          View →
                        </span>
                      </div>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </section>

          <section className="glass-card p-6">
            <p className="flex items-center gap-2 text-sm uppercase tracking-wide text-white/60">
              <span>🏆</span> Quick Actions
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {quickActions.map((action) => (
                <Link
                  key={action.label}
                  href={action.href}
                  className="rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-sm font-medium text-white/80 transition hover:border-white/30 hover:bg-white/10"
                >
                  {action.label}
                </Link>
              ))}
            </div>
          </section>
        </div>

        <aside className="w-full max-w-sm space-y-6">
          <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-amber-400/30 via-black to-aurora/30 p-6 text-white shadow-glass">
            <p className="text-sm uppercase tracking-wide text-white/70">Tier Journey</p>
            <h3 className="mt-2 text-xl font-semibold">
              {kpis?.next_tier
                ? `${journey.find((t) => t.isCurrent)?.display_name ?? "Bronze"} · ${formatPts(
                    kpis.points_to_next_tier,
                  )} to ${kpis.next_tier.display_name}`
                : "Your tier at a glance"}
            </h3>
            <div className="mt-6 space-y-3">
              {journey.map((tier) => (
                  <div
                    key={tier.slug}
                    className={`flex items-center justify-between rounded-2xl px-5 py-4 ${
                      tier.isCurrent
                        ? "bg-white/15 ring-1 ring-white/25"
                        : "bg-black/30"
                    }`}
                  >
                    <span className="flex items-center gap-3 text-base font-semibold">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-2xl">
                        {tierIcon(tier.slug)}
                      </span>
                      {tier.display_name}
                    </span>
                    <span className="text-sm uppercase tracking-wide text-white/60">
                      {tier.lockLabel}
                    </span>
                  </div>
              ))}
            </div>
          </section>

          {inviteUrl && (
            <section className="glass-card p-6">
              <p className="text-sm uppercase tracking-wide text-white/60">Your invite</p>
              <p className="mt-2 text-xs text-white/60">
                Share the QR for instant sign-ups. Every verified join earns you 150 pts.
              </p>
              <div className="mt-4">
                <InviteQRCode url={inviteUrl} />
              </div>
              <Link
                href="/referrals"
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/20 px-4 py-2 text-sm text-white/80 hover:bg-white/10"
              >
                Open referrals →
              </Link>
            </section>
          )}
        </aside>
      </main>
    </div>
  );
}
