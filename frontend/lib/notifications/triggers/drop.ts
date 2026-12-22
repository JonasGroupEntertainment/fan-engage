import { createAdminClient } from "@/lib/supabase/admin";
import { pageAll } from "@/lib/supabase/page-all";
import { FANS_AT_ONCE, inBatches } from "../fan-out";
import { loadFollowerIds } from "../followers";
import { sendNotification } from "../send";
import { inboxDedupKey } from "../inbox-mirror";
import { dropExpiringCopy, dropLaunchedCopy } from "../reminder-copy";

/**
 * Notify followers of an artist when a limited-time reward drop goes
 * live. Uses the existing `notify_drops` preference flag from Phase 2 —
 * fans who opted out of drop pushes won't be paged.
 *
 * Caller (the drops-notifier cron) is responsible for:
 *   - Selecting rewards where drops_at just crossed
 *   - Inserting the (reward_id, kind='launched') dedupe row
 *
 * This function is the per-reward fan-out only. It throws when the fans
 * could not be read, which is before anything is sent, so the caller can
 * take the dedupe row back and let the next run try.
 */
export async function notifyDropLaunched(opts: {
  rewardId: string;
  artistSlug: string;
  rewardTitle: string;
  rewardDescription?: string | null;
  expiresAt?: string | null;
}): Promise<void> {
  const admin = createAdminClient();

  const { data: artist } = await admin
    .from("artists")
    .select("name")
    .eq("slug", opts.artistSlug)
    .maybeSingle();
  if (!artist) return;

  const fanIds = await loadFollowerIds(opts.artistSlug);
  if (fanIds.length === 0) return;

  const copy = dropLaunchedCopy({
    artistName: artist.name as string,
    artistSlug: opts.artistSlug,
    rewardTitle: opts.rewardTitle,
    rewardDescription: opts.rewardDescription,
  });

  await inBatches(fanIds, FANS_AT_ONCE, (fanId) =>
    sendNotification({
      fanId,
      type: "drops",
      smsMessageType: "drop_launched",
      payload: {
        title: copy.title,
        body: copy.body,
        url: copy.url,
        tag: `drop_launched:${opts.rewardId}`,
      },
      inbox: {
        kind: "drop_launched",
        dedupKey: inboxDedupKey("drop_launched", opts.rewardId),
        body: copy.inboxBody,
        url: copy.url,
        communityId: opts.artistSlug,
      },
    }),
  );
}

/**
 * Notify followers ~1 hour before a drop expires. Same fan-out pattern
 * as notifyDropLaunched. Skips fans who already redeemed this reward.
 */
export async function notifyDropExpiring(opts: {
  rewardId: string;
  artistSlug: string;
  rewardTitle: string;
  expiresAt: string;
}): Promise<void> {
  const admin = createAdminClient();

  const [{ data: artist }, followerIds, redemptions] =
    await Promise.all([
      admin
        .from("artists")
        .select("name")
        .eq("slug", opts.artistSlug)
        .maybeSingle(),
      loadFollowerIds(opts.artistSlug),
      pageAll<{ fan_id: string }>(() =>
        admin
          .from("reward_redemptions")
          .select("fan_id")
          .eq("reward_id", opts.rewardId)
          .neq("status", "cancelled")
          .order("id", { ascending: true }),
      ),
    ]);

  if (!artist) return;
  if (redemptions.error) throw new Error(`reward_redemptions: ${redemptions.error.message}`);

  const alreadyRedeemed = new Set(redemptions.data.map((r) => r.fan_id));
  const targets = followerIds.filter((id) => !alreadyRedeemed.has(id));
  if (targets.length === 0) return;

  const expiresMs = new Date(opts.expiresAt).getTime();
  const copy = dropExpiringCopy({
    artistSlug: opts.artistSlug,
    rewardTitle: opts.rewardTitle,
    minutesLeft: (expiresMs - Date.now()) / 60000,
  });

  await inBatches(targets, FANS_AT_ONCE, (fanId) =>
    sendNotification({
      fanId,
      type: "drops",
      smsMessageType: "drop_expiring",
      payload: {
        title: copy.title,
        body: copy.body,
        url: copy.url,
        tag: `drop_expiring:${opts.rewardId}`,
      },
      inbox: {
        kind: "drop_expiring",
        dedupKey: inboxDedupKey("drop_expiring", opts.rewardId),
        body: copy.inboxBody,
        url: copy.url,
        communityId: opts.artistSlug,
      },
    }),
  );
}
