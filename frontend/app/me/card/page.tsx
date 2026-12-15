import {createAdminClient} from "@/lib/supabase/admin";
import {journey} from "@/lib/fan-growth";
import {withVoteSource} from "@/lib/active-participant";
import {readReport} from "@/lib/read-report";
import {communityPath} from "@/lib/community-default";
import { Collection, ProfileCode } from "./collection";
import { cardPass } from "@/lib/card-pass";
import { isFoundingFanNumber } from "@/lib/points/economy";
import { isUnpublishedArtistSlug } from "@/lib/artists";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCurrentFan, getCurrentFanKpis } from "@/lib/data/fan";
import { getTiers, tierIcon } from "@/lib/data/tiers";
import ShareButton from "@/components/share-button";
import { getFanProfileSlug } from "@/lib/data/fan-profile";
import { CANONICAL_PRODUCTION_APP_URL } from "@/lib/app-url";
import type { Metadata } from "next";
import { fanPublicName } from "@/lib/format/fan-name";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = { title: "My Fan Card" };

export default async function FanCardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/me/card");

  const [fan, kpis, tiers, profileSlug, memberships, artists] = await Promise.all([
    getCurrentFan(),
    getCurrentFanKpis(),
    getTiers(),
    getFanProfileSlug(user.id).catch(() => null),
    supabase.from("fan_community_memberships").select("community_id,joined_at,founding_fan_number")
      .eq("fan_id", user.id).eq("status", "active").order("joined_at"),
    supabase.from("artists").select("slug,name").eq("active", true),
  ]);
  if (!fan) redirect("/login?next=/me/card");

  const currentTier = fan.current_tier ?? "bronze";
  const currentTierData = tiers.find((t) => t.slug === currentTier);
  const nextTierData = kpis?.next_tier ?? null;
  const totalPoints = kpis?.total_points ?? fan.total_points ?? 0;

  // Preferred name only. The last name is not shown on the card or in the
  // share title (BEP #320).
  const displayName = fanPublicName(fan, "Fan");

  // The public profile lives at /fans/<handle>. The card's share link used
  // the fan id, which that page did not recognise, so every shared link
  // landed on "not found" (BEP #191). The profile page now accepts both.
  const shareUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? CANONICAL_PRODUCTION_APP_URL}/fans/${encodeURIComponent(
    profileSlug || fan.id,
  )}`;

  const today = new Date();
  const base = { preferredName: displayName, tier: currentTierData?.display_name ?? "Bronze", points: totalPoints };
  const activity=await readReport<{community_id:string;source:string;created_at:string}>((from,to)=>
    supabase.from("points_ledger").select("community_id,source,created_at",{count:"exact"})
      .eq("fan_id",user.id).gt("delta",0).gte("created_at",new Date(+today-90*86400000).toISOString())
      .lt("created_at",today.toISOString()).order("id").range(from,to)).catch(()=>null);
  const votes=await readReport<{community_id:string;created_at:string}>((from,to)=>
    createAdminClient().from("artist_daily_votes").select("community_id,created_at",{count:"exact"})
      .eq("fan_id",user.id).gte("created_at",new Date(+today-90*86400000).toISOString())
      .lt("created_at",today.toISOString()).order("community_id").order("vote_day").range(from,to)).catch(()=>null);
  if(activity && votes) activity.push(...withVoteSource(votes));
  const passes = (memberships.data ?? []).flatMap((membership) => {
    const artist = artists.data?.find((a) => a.slug === membership.community_id);
    if (!artist || isUnpublishedArtistSlug(artist.slug)) return [];
    const number = membership.founding_fan_number;
    return [cardPass({ ...base, community: artist.name, joinedAt: membership.joined_at,
      founder: isFoundingFanNumber(number) ? `Founding Fan #${number}` : null }, today)];
  });
  if (!passes.length) passes.push(cardPass({ ...base, community: "My collection", joinedAt: "", founder: null }, today));
  const publicProfile = (fan as { public_profile_enabled?: boolean }).public_profile_enabled === true;
  const span = Math.max(1, (nextTierData?.min_points ?? 0) - (currentTierData?.min_points ?? 0));
  const progress = Math.max(0, Math.min(100, Math.round(100 * (1 - (kpis?.points_to_next_tier ?? 0) / span))));

  return (
    <main className="mx-auto max-w-lg px-4 py-10 sm:py-16 space-y-6">
      <header>
        <p className="text-xs uppercase tracking-widest text-white/60">Your card</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Fan Card</h1>
        <p className="mt-2 text-sm text-white/60">
          Explore your artist editions and track your next tier.
        </p>
      </header>

      <Collection passes={passes}>
        <div className="relative space-y-6">
          {/* Header row */}
          <div className="flex items-start justify-between gap-4">
            <div>

              <p className="mt-2 break-all text-2xl font-semibold">{displayName}</p>
            </div>
            <div className="text-right">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold">
                <span className="text-base">{tierIcon(currentTier)}</span>
                {currentTierData?.display_name ?? "Bronze"}
              </span>
            </div>
          </div>

          {/* Points */}
          <div>
            <p
              className="text-5xl font-semibold tabular-nums"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {totalPoints.toLocaleString()}
            </p>
            <p className="mt-1 text-sm text-white/75">points to spend</p>
          </div>

          {/* Progress to next tier */}
          {nextTierData && kpis?.points_to_next_tier != null && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-white/75">
                <span>{currentTierData?.display_name}</span>
                <span>{nextTierData.display_name}</span>
              </div>
              <div role="progressbar" aria-label="Tier progress" aria-valuenow={progress} className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-aurora to-ember transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-xs text-white/75">
                {kpis.points_to_next_tier.toLocaleString()} pts to{" "}
                {nextTierData.display_name}
              </p>
            </div>
          )}

          <div className="border-t border-white/20 pt-4 text-sm text-white/85">
            {(kpis?.lifetime_points ?? fan.lifetime_points ?? totalPoints).toLocaleString()} lifetime points
          </div>
        </div>
      </Collection>

      {kpis && (
        <div className="flex justify-around rounded-2xl border border-white/15 p-4 text-sm">
          <span>{kpis.badge_count} badges</span>
          <span>{kpis.referral_count} referrals</span>
          <span>{currentTierData?.min_points?.toLocaleString() ?? "0"} tier min pts</span>
        </div>
      )}
      <section className="space-y-4 rounded-3xl border border-white/15 bg-gradient-to-br from-indigo-950 to-black/30 p-5">
        <h2 className="text-xl font-bold">Your superfan journey</h2>
        <p className="text-sm text-white/75">Last 90 days · Each UTC day with a daily fan vote or a check-in, challenge, RSVP, drop, referral or share earning points counts once. This private progress resets gradually and does not change your paid tier or points.</p>
        {!activity || !votes ? <p>Progress temporarily unavailable.</p> : !memberships.data?.length ?
          <Link className="underline" href="/artists">Find your first artist</Link> :
          memberships.data.map(m=>{
            const artist=artists.data?.find(a=>a.slug===m.community_id);
            if(!artist||isUnpublishedArtistSlug(artist.slug)) return null;
            const {stage,days,next}=journey(activity.filter(a=>a.community_id===artist.slug),+today);
            return <div key={artist.slug} className="space-y-2 border-t border-white/15 pt-3">
              <h3 className="font-semibold">{artist.name} · {stage}</h3>
              <progress className="w-full accent-cyan-300" aria-label={artist.name+" participation"} max={7} value={Math.min(days,7)}/>
              <p className="text-sm">{days} active {days===1?"day":"days"} · {next?
                (next.at-days)+" more to reach "+next.name : "Superfan milestone reached! Explore your rewards."}</p>
              <div className="flex flex-wrap gap-4 text-sm text-cyan-200 underline">
                <Link href={communityPath(artist.slug)+"/challenges"}>Play daily challenges</Link>
                <Link href={communityPath(artist.slug,"events")}>See events</Link>
                <Link href={communityPath(artist.slug,"rewards")}>View rewards</Link>
              </div>
            </div>;
          })}
        <Link className="block text-sm text-indigo-200 underline" href="/me/profile">Help artists plan tour stops · Update optional city and state</Link>
      </section>
      {/* Actions */}
      <div className="flex flex-col gap-3">
        {publicProfile && <ProfileCode url={shareUrl} />}
        {publicProfile && <ShareButton
          title={`${displayName} — Fan Engage Pro`}
          text={`I'm a ${currentTierData?.display_name ?? "Bronze"} fan on Fan Engage Pro with ${totalPoints.toLocaleString()} points. Join me!`}
          url={shareUrl}
          variant="primary"
          label="Share my card"
        />}
        <Link
          href="/"
          className="block w-full rounded-full border border-white/15 py-3 text-center text-sm font-medium text-white/70 hover:bg-white/5 transition"
        >
          Back to home
        </Link>
      </div>

      {publicProfile && <a className="block text-center text-sm underline" href={shareUrl}>Preview my public profile</a>}
    </main>
  );
}
