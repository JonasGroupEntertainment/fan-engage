import { createAdminClient } from "@/lib/supabase/admin";
import { sendNotification } from "@/lib/notifications/send";
import { inboxDedupKey } from "@/lib/notifications/inbox-mirror";
import { awardPoints } from "@/lib/points/award";
import { inBatches } from "@/lib/notifications/fan-out";
import { pageAll, pageAllIn } from "@/lib/supabase/page-all";
import { followWindow, fansWhoUsedTheApp, type FanActivityRow } from "./due";
import { ANNIVERSARY_MILESTONES, type AnniversaryMilestone } from "./milestones";

const UNIQUE_VIOLATION = "23505";
const CELEBRATIONS_AT_ONCE = 10;

/**
 * Celebrate a single fan-artist anniversary.
 *
 * Idempotent via the `fan_anniversary_log` (fan_id, artist_slug,
 * anniversary_marker) unique constraint. Re-runs are no-ops at the
 * dedupe row insert step.
 *
 * Steps:
 *   1. INSERT dedupe row (catches re-runs early)
 *   2. award points via apply_points_award (ledger row + totals sync)
 *   3. push notification with templated message
 *
 * Failure mode: if the points award fails, the dedupe row is released and
 * the error is thrown so the scan counts it. A push failure is logged only.
 */
export async function celebrateAnniversary(opts: {
  fanId: string;
  artistSlug: string;
  artistName: string;
  milestone: AnniversaryMilestone;
}): Promise<{ celebrated: boolean }> {
  const admin = createAdminClient();
  const today = new Date();
  const todayDate = today.toISOString().slice(0, 10);

  const message = buildMessage(opts.artistName, opts.milestone);

  // 1. Try-insert dedupe row
  const { error: dedupeErr } = await admin
    .from("fan_anniversary_log")
    .insert({
      fan_id: opts.fanId,
      artist_slug: opts.artistSlug,
      anniversary_marker: opts.milestone.marker,
      anniversary_date: todayDate,
      points_awarded: opts.milestone.points,
      message,
    });
  if (dedupeErr) {
    if (dedupeErr.code === UNIQUE_VIOLATION) return { celebrated: false };
    throw new Error(`fan_anniversary_log: ${dedupeErr.message}`);
  }

  // 2. Award points through the single ledger writer. It writes the ledger
  //    row, applies the Founding Fan multiplier, and syncs totals, so the
  //    points survive the next resync. The ref is per fan: the RPC dedupes
  //    on source_ref across the whole ledger.
  if (opts.milestone.points > 0) {
    try {
      await awardPoints(admin, {
        fanId: opts.fanId,
        delta: opts.milestone.points,
        source: "anniversary",
        sourceRef: anniversaryAwardRef(opts.fanId, opts.artistSlug, opts.milestone.marker),
        note: `${opts.artistName} ${opts.milestone.label} anniversary`,
        communityId: opts.artistSlug,
      });
    } catch (err) {
      // Release the dedupe row so a retry can pay out, then surface the
      // failure to the scan instead of reporting a celebration that paid 0.
      console.error("celebrateAnniversary: points award failed", {
        fanId: opts.fanId,
        artistSlug: opts.artistSlug,
        marker: opts.milestone.marker,
        err,
      });
      const { error: releaseErr } = await admin
        .from("fan_anniversary_log")
        .delete()
        .eq("fan_id", opts.fanId)
        .eq("artist_slug", opts.artistSlug)
        .eq("anniversary_marker", opts.milestone.marker);
      if (releaseErr) {
        console.error("celebrateAnniversary: could not release dedupe row", releaseErr);
      }
      throw err;
    }
  }

  // 3. Push notification (best-effort)
  try {
    await sendNotification({
      fanId: opts.fanId,
      type: "drops",   // V1 reuses the drops bucket; dedicated pref column is V2
      smsMessageType: "anniversary",
      payload: {
        title: `🎉 ${opts.milestone.label} with ${opts.artistName}`,
        body:
          opts.milestone.points > 0
            ? `${message} +${opts.milestone.points} pts to celebrate.`
            : message,
        url: `/artists/${opts.artistSlug}`,
        tag: `anniversary:${opts.artistSlug}:${opts.milestone.marker}`,
      },
      inbox: {
        kind: "anniversary",
        dedupKey: inboxDedupKey("anniversary", opts.artistSlug, opts.milestone.marker),
        communityId: opts.artistSlug,
      },
      bypassQuietHours: false,
      bypassSmsTierGate: false,
    });
  } catch (err) {
    console.warn("celebrateAnniversary: push failed", err);
  }

  return { celebrated: true };
}

/** Ledger dedupe key for one fan's anniversary award. Must include fanId. */
export function anniversaryAwardRef(
  fanId: string,
  artistSlug: string,
  marker: number,
): string {
  return `anniversary:${fanId}:${artistSlug}:${marker}`;
}

/**
 * V1 templated message. Holds a slot for V2 AI-generated personalization
 * via the existing lib/drafts module.
 */
function buildMessage(artistName: string, m: AnniversaryMilestone): string {
  switch (m.marker) {
    case 0.083:
      return `One month in. Welcome to the ${artistName} family.`;
    case 0.5:
      return `Six months in. You've been here for the journey.`;
    case 1:
      return `One year as a ${artistName} fan. Thanks for sticking with us.`;
    case 2:
      return `Two years strong. The ${artistName} fam wouldn't be the same without you.`;
    case 3:
      return `Three full years. You're part of the story now.`;
    case 5:
      return `Five years. Founder energy. ${artistName} sees you.`;
    default:
      return `${m.label} with ${artistName}. Cheers to many more.`;
  }
}

interface FollowRow {
  fan_id: string;
  artist_slug: string;
}

type Admin = ReturnType<typeof createAdminClient>;

/** Follows for which `milestone` is due today or was due in the last days. */
async function loadDueFollows(
  admin: Admin,
  milestone: AnniversaryMilestone,
  today: Date,
): Promise<FollowRow[]> {
  const { from, before } = followWindow(milestone, today);
  const res = await pageAll<FollowRow>(() =>
    admin
      .from("fan_artist_following")
      .select("fan_id, artist_slug")
      .gte("followed_at", from)
      .lt("followed_at", before)
      .order("fan_id", { ascending: true })
      .order("artist_slug", { ascending: true }),
  );
  if (res.error) throw new Error(`fan_artist_following: ${res.error.message}`);
  return res.data;
}

/** Null when the account never signed in or no longer exists. */
async function lastSignInAt(admin: Admin, fanId: string): Promise<string | null> {
  const { data, error } = await admin.auth.admin.getUserById(fanId);
  if (error && error.status !== 404) throw new Error(`auth user: ${error.message}`);
  return data?.user?.last_sign_in_at ?? null;
}

async function loadFansWhoUsedTheApp(admin: Admin, follows: FollowRow[]) {
  const ids = [...new Set(follows.map((f) => f.fan_id))];
  const fans = await pageAllIn<FanActivityRow, string>(ids, (part) =>
    admin
      .from("fans")
      .select("id, last_active_date")
      .in("id", part)
      .order("id", { ascending: true }),
  );
  if (fans.error) throw new Error(`fans: ${fans.error.message}`);
  return fansWhoUsedTheApp(fans.data, (id) => lastSignInAt(admin, id));
}

async function loadArtistNames(admin: Admin): Promise<Map<string, string>> {
  const { data, error } = await admin.from("artists").select("slug, name");
  if (error) throw new Error(`artists: ${error.message}`);
  return new Map((data ?? []).map((a) => [a.slug as string, a.name as string]));
}

/**
 * Daily cron entry point. For each milestone, finds the follows it is due
 * for (see ./due.ts for the window), leaves out fans who never used the
 * app, and celebrates the rest a few at a time.
 *
 * One fan's failure is counted and does not stop the others. A failed list
 * read throws, so the run is recorded as failed and the next one retries.
 */
export async function runDailyAnniversaryScan(today: Date = new Date()): Promise<{
  scanned: number;
  celebrated: number;
  skipped: number;
  errors: number;
}> {
  const admin = createAdminClient();
  const artistNames = await loadArtistNames(admin);
  const result = { scanned: 0, celebrated: 0, skipped: 0, errors: 0 };

  for (const milestone of ANNIVERSARY_MILESTONES) {
    const follows = await loadDueFollows(admin, milestone, today);
    if (follows.length === 0) continue;
    const { used, failures: lookupFailures } = await loadFansWhoUsedTheApp(admin, follows);
    const due = new Map(
      follows
        .filter((f) => used.has(f.fan_id))
        .map((f) => [`${f.fan_id}|${f.artist_slug}`, f]),
    );

    let celebrated = 0;
    const celebrateFailures = await inBatches([...due.keys()], CELEBRATIONS_AT_ONCE, async (key) => {
      const follow = due.get(key)!;
      const outcome = await celebrateAnniversary({
        fanId: follow.fan_id,
        artistSlug: follow.artist_slug,
        artistName: artistNames.get(follow.artist_slug) ?? follow.artist_slug,
        milestone,
      });
      if (outcome.celebrated) celebrated += 1;
    });
    const failures = [...lookupFailures, ...celebrateFailures];
    for (const err of failures) console.error("anniversary scan: fan failed", err);

    result.scanned += follows.length;
    result.celebrated += celebrated;
    result.errors += failures.length;
    result.skipped += follows.length - celebrated - failures.length;
  }

  return result;
}
