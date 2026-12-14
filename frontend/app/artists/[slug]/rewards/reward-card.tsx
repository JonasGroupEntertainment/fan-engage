"use client";

import { useState } from "react";
import DropCountdown from "@/components/drop-countdown";
import RewardCover from "@/components/reward-cover";
import { useRewardWindow } from "@/components/reward-window";
import { useRouter } from "next/navigation";
import { RedeemForm } from "./redeem-form";
import type { RewardShareMessages } from "@/lib/reward-share";
import InlineShareButton from "@/components/inline-share-button";
import type { RewardRow } from "@/lib/data/rewards";
import { isInAppOnlyLaunchReward } from "@/lib/launch-catalog";
import PremiumCta from "@/components/premium-cta";
import { PREMIUM_CTA, isMerchDropReward } from "@/lib/entitlements-core";

interface RewardCardProps {
  reward: RewardRow;
  /** Artist slug — passed through to RedeemForm so its success-state
   *  share button can build a working share URL.  */
  artistSlug: string;
  /** Artist display name — used in the share message body. */
  artistName: string;
  /**
   * What this card's two share buttons send (lib/reward-share.ts). A reward
   * is named outside the app only when it may be shown publicly.
   */
  share: RewardShareMessages;
  /** Current fan's profile handle — used by the redeem success state
   *  to surface a "View your updated profile" link. Optional because
   *  RLS or signup races can briefly leave a fan handle-less. */
  fanHandle?: string | null;
  /** Fan's current point balance for this community — used to gate the
   *  Redeem button and surface a clear "earn X more" message. */
  fanPoints?: number;
  /** v1: redeem is Premium-only. Browse stays visible on Free. */
  canRedeem?: boolean;
}

export default function RewardCardWithForm({
  reward,
  artistSlug,
  artistName,
  share,
  fanHandle,
  fanPoints = 0,
  canRedeem = false,
}: RewardCardProps) {
  const router = useRouter();
  const unavailable = useRewardWindow(reward);
  const [showForm, setShowForm] = useState(false);
  const merchDrop = isMerchDropReward(reward);

  return (
    <>
      <div className="glass-card group overflow-hidden rounded-2xl p-4 transition hover:border-white/20">
        <div className="mb-4">
          <RewardCover title={reward.title} url={reward.image_url} />
        </div>

        <DropCountdown reward={reward} className="mb-2" />
        <h3 className="text-lg leading-snug font-semibold">{reward.title}</h3>

        {reward.description && (
          <p className="mt-1 text-sm text-white/60">{reward.description}</p>
        )}

        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-2xl font-bold text-white">{reward.point_cost.toLocaleString()}</span>
          <span className="text-xs text-white/60">pts</span>
        </div>

        {reward.point_cost > 0 && (
          <div className="mt-3">
            <div className="mb-1.5 flex flex-wrap justify-between gap-1 text-xs text-white/80">
              <span>{fanPoints >= reward.point_cost ? "Points goal met" : "Points toward this reward"}</span>
              <span>{Math.max(0, fanPoints).toLocaleString("en-US")} / {reward.point_cost.toLocaleString("en-US")}</span>
            </div>
            <div role="progressbar" aria-label={`Points toward ${reward.title}`}
              aria-valuemin={0} aria-valuemax={reward.point_cost}
              aria-valuenow={Math.min(reward.point_cost, Math.max(0, fanPoints))}
              className="h-2 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-gradient-to-r from-fuchsia-400 to-orange-300"
                style={{ width: `${Math.min(100, Math.max(0, fanPoints * 100 / reward.point_cost))}%` }} />
            </div>
          </div>
        )}

        {reward.requires_tier && (
          <div className="mt-2 inline-flex rounded-full bg-amber-500/20 px-2 py-1 text-xs uppercase tracking-wide text-amber-300">
            {reward.requires_tier}
          </div>
        )}
        {merchDrop && (
          <div className="mt-2 inline-flex rounded-full bg-aurora/20 px-2 py-1 text-xs uppercase tracking-wide text-aurora">
            {PREMIUM_CTA.available}
          </div>
        )}

        {!unavailable && reward.stock !== null && (
          <p className="mt-2 text-xs text-white/50">Only {reward.stock} left</p>
        )}

        {unavailable ? (
          <p role="status" className="mt-4 rounded-xl bg-white/10 text-white px-4 py-3 text-center text-sm font-semibold">{unavailable}</p>
        ) : !canRedeem ? (
          <div className="mt-4 space-y-2">
            <p className="text-center text-xs text-white/60">
              {PREMIUM_CTA.unlock}
            </p>
            <PremiumCta copy="upgrade" communityId={artistSlug} variant="button" />
          </div>
        ) : fanPoints >= reward.point_cost ? (
          <button
            onClick={() => setShowForm(true)}
            className="mt-4 min-h-11 w-full rounded-xl bg-gradient-to-r from-purple-500 to-blue-500 px-3 py-2 text-xs font-medium text-white hover:opacity-90"
          >
            Redeem →
          </button>
        ) : (
          <div className="mt-4 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-center">
            <p className="text-xs text-white/50">
              Earn{" "}
              <span className="font-semibold text-white/80">
                {(reward.point_cost - fanPoints).toLocaleString()} more pts
              </span>{" "}
              to unlock
            </p>
          </div>
        )}
        {!isInAppOnlyLaunchReward(reward.title) && (
          <div className="mt-2 flex justify-end">
            <InlineShareButton
              title={share.browseTitle}
              text={share.browseText}
              url={share.url}
              label="↗ Share drop"
              className="text-xs text-white/50 hover:text-white/70 transition"
            />
          </div>
        )}
      </div>

      {showForm && canRedeem && (
        <RedeemForm
          rewardId={reward.id}
          rewardTitle={reward.title}
          pointCost={reward.point_cost}
          artistSlug={artistSlug}
          artistName={artistName}
          share={share}
          fanHandle={fanHandle ?? null}
          onSuccess={() => {
            setShowForm(false);
            router.refresh();
          }}
          onClose={() => setShowForm(false)}
        />
      )}
    </>
  );
}
