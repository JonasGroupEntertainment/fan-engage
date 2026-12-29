"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { cancelRedemption } from "@/lib/rewards/cancel";
import { authorizeAdmin } from "@/lib/admin-guard";
import type { AdminContext } from "@/lib/admin";
import { redirect } from "next/navigation";
import { notifyRedemptionFulfilled } from "@/lib/notifications/triggers/redemption-fulfilled";

/**
 * Fulfilling or refunding a redemption needs editor or above in the
 * community the redemption belongs to (or a super admin). The community
 * is read from the redemption row, never taken from the caller.
 */
const REDEMPTION_ROLE = "editor" as const;
const REDEMPTION_NOT_FOUND = "Redemption not found";

type GuardedRedemption = { ctx: AdminContext; communityId: string };

/**
 * The caller's context and the redemption's community, or null when the
 * redemption does not exist or is not one the caller may act on.
 */
async function guardRedemption(redemptionId: string): Promise<GuardedRedemption | null> {
  if (!redemptionId) return null;
  const { data } = await createAdminClient()
    .from("reward_redemptions")
    .select("community_id")
    .eq("id", redemptionId)
    .maybeSingle();
  const communityId = (data?.community_id as string | null | undefined) ?? null;
  const guard = await authorizeAdmin({ communityId, minRole: REDEMPTION_ROLE });
  if (!guard.ok && guard.reason === "signed_out") redirect("/login");
  if (!guard.ok || !communityId) return null;
  return { ctx: guard.ctx, communityId };
}

/** Tell the fan their reward was fulfilled. Best-effort; never blocks the action. */
async function notifyFulfilled(
  redemption: { id: string; fanId: string; communityId: string },
  fulfillmentNote: string,
): Promise<void> {
  try {
    const { data } = await createAdminClient()
      .from("reward_redemptions")
      .select("rewards_catalog(title)")
      .eq("id", redemption.id)
      .eq("community_id", redemption.communityId)
      .maybeSingle();
    const reward = (data as { rewards_catalog?: { title?: string | null } | null } | null)?.rewards_catalog;
    notifyRedemptionFulfilled({
      fanId: redemption.fanId,
      redemptionId: redemption.id,
      rewardName: reward?.title ?? "Your reward",
      artistSlug: redemption.communityId,
      fulfillmentNote: fulfillmentNote || undefined,
    }).catch(() => {});
  } catch {
    /* no-op */
  }
}

export async function markFulfilledAction(redemptionId: string, fulfillmentNote: string) {
  const guarded = await guardRedemption(redemptionId);
  if (!guarded) return { error: REDEMPTION_NOT_FOUND };

  const supabase = createAdminClient();
  const { data: rows, error } = await supabase
    .from("reward_redemptions")
    .update({
      status: "fulfilled",
      fulfillment_note: fulfillmentNote || null,
      fulfilled_at: new Date().toISOString(),
    })
    .eq("id", redemptionId)
    .eq("community_id", guarded.communityId)
    .eq("status", "pending")
    .select("id, fan_id");

  if (error) {
    return { error: error.message };
  }
  const fulfilled = rows?.[0];
  if (!fulfilled) return { error: REDEMPTION_NOT_FOUND };

  await notifyFulfilled(
    { id: redemptionId, fanId: fulfilled.fan_id as string, communityId: guarded.communityId },
    fulfillmentNote,
  );

  return { success: true };
}

export async function cancelRedemptionAction(redemptionId: string) {
  const guarded = await guardRedemption(redemptionId);
  if (!guarded) return { error: REDEMPTION_NOT_FOUND };

  // Super admins can cancel in any community; everyone else only in theirs.
  // The SQL function re-checks the community inside its row lock.
  const { ctx } = guarded;
  const scope = ctx.isSuperAdmin ? null : ctx.currentCommunityId;

  return cancelRedemption(createAdminClient(), redemptionId, scope);
}
